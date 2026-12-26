# ==============================================================================
# Export the speech model for the Dementia Helper app (version 1.1)
# ==============================================================================
# Paste this as the LAST cell of Phase1/02_Speech.ipynb on Kaggle and run the
# notebook from the top (it needs EMB, OOF, y, groups, ok, ENCODERS and SEED).
#
# It writes /kaggle/working/speech-model.json with
#   1. the logistic regression (768 weights), as before, and
#   2. NEW: the "recording too different" check. Its limits are measured on
#      ADReSSo speakers the check had not seen, not guessed.
# The file holds no audio, transcript or speaker, but it is made from ADReSSo
# data, so keep it out of GitHub until the data owner allows it.
import json, datetime, warnings
warnings.filterwarnings("ignore", category=FutureWarning)
import numpy as np
from sklearn.decomposition import PCA
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GridSearchCV, StratifiedGroupKFold, StratifiedKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

K = 20             # number of main directions of variation kept
PERCENTILE = 99    # the limit lets through 99 in 100 unseen ADReSSo speakers
REPEATS = 5        # how often the 5-fold split is repeated to measure the limit


# ---- The distance, exactly as ml-service/ood.py computes it -----------------
def fit_reference(X):
    """Learns what typical training recordings look like: the scaling, then the K main directions."""
    scaler = StandardScaler().fit(X)
    Z = scaler.transform(X)
    pca = PCA(n_components=min(K, len(X) - 1), random_state=0).fit(Z)
    return {"mean": scaler.mean_, "scale": scaler.scale_, "pcaMean": pca.mean_,
            "components": pca.components_, "variance": pca.explained_variance_}


def distances(ref, X):
    """Two distances from typical training recordings:
    t2 = how unusual the recording is along the main directions (Hotelling T², per direction),
    q  = how much of it the main directions cannot explain at all (residual, per number)."""
    Z = (np.atleast_2d(X) - ref["mean"]) / ref["scale"] - ref["pcaMean"]
    S = Z @ np.asarray(ref["components"]).T
    t2 = (S ** 2 / np.asarray(ref["variance"])).sum(1) / S.shape[1]
    q = ((Z - S @ np.asarray(ref["components"])) ** 2).sum(1) / Z.shape[1]
    return t2, q


if "EMB" in globals():
    NAME = "WavLM"
    Xa, ya, ga = EMB[NAME][ok], y[ok], groups[ok]

    # 1. Same model recipe as the thesis, now fitted on all speakers
    pipe = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000, solver="lbfgs", class_weight="balanced"))
    gs = GridSearchCV(pipe, {"logisticregression__C": [0.01, 0.1, 1.0]}, scoring="roc_auc",
                      cv=StratifiedGroupKFold(3, shuffle=True, random_state=SEED))
    gs.fit(Xa, ya, groups=ga)
    scaler, lr = gs.best_estimator_.named_steps["standardscaler"], gs.best_estimator_.named_steps["logisticregression"]

    # 2. The limits, from speakers that were left out: fit on 4/5, measure the other 1/5, many times
    held_t2, held_q = [], []
    for r in range(REPEATS):
        for tr, te in StratifiedKFold(5, shuffle=True, random_state=SEED + r).split(Xa, ya):
            t2, q = distances(fit_reference(Xa[tr]), Xa[te])
            held_t2 += t2.tolist(); held_q += q.tolist()
    held_t2, held_q = np.array(held_t2), np.array(held_q)
    t2_limit, q_limit = np.percentile(held_t2, PERCENTILE), np.percentile(held_q, PERCENTILE)
    either = float(((held_t2 > t2_limit) | (held_q > q_limit)).mean())

    # The reference used by the app is fitted on all speakers, with the model's own scaling
    ref = fit_reference(Xa)
    assert np.allclose(ref["mean"], scaler.mean_) and np.allclose(ref["scale"], scaler.scale_)

    # 3. How the model did on unseen speakers (thesis cross-validation), at the cut-off 0.5
    p = OOF[NAME]
    pred = p >= 0.5
    info = {
        "version": "speech-wavlm-lr-1.1.0",
        "type": "speech",
        "name": "Speech model",
        "method": "WavLM (frozen) + logistic regression",
        "encoder": ENCODERS[NAME],
        "trainedOn": datetime.date.today().isoformat(),
        "training": {"speakers": int(len(ya)), "adSpeakers": int(ya.sum()), "source": "ADReSSo 2021, English picture descriptions"},
        "metrics": {"auc": round(float(roc_auc_score(ya, p)), 3), "accuracy": round(float((pred == ya).mean()), 3)},
        "result": {"cutoff": 0.5,
                   "foundSignsInAD": round(float(pred[ya == 1].mean()), 3),
                   "foundSignsInCN": round(float(pred[ya == 0].mean()), 3)},
        "bestC": float(gs.best_params_["logisticregression__C"]),
        "tooDifferent": {"percentile": PERCENTILE, "directions": int(ref["components"].shape[0]),
                         "heldOutMeasurements": int(len(held_t2)),
                         "unseenAdressoFlagged": round(either, 3)},
    }
    model = {
        "info": info,
        "parameters": {"mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist(),
                       "coef": lr.coef_[0].tolist(), "intercept": float(lr.intercept_[0])},
        "outOfRange": {"pcaMean": ref["pcaMean"].tolist(), "components": ref["components"].tolist(),
                       "variance": ref["variance"].tolist(), "t2Limit": float(t2_limit), "qLimit": float(q_limit)},
    }
    with open("/kaggle/working/speech-model.json", "w") as f:
        json.dump(model, f)
    print(json.dumps(info, indent=1))
    print(f"Limits from {len(held_t2)} measurements of unseen ADReSSo speakers: t2 {t2_limit:.2f}, q {q_limit:.3f}.")
    print(f"Unseen ADReSSo speakers the check calls too different: {either:.1%} (should be about 1 to 2%).")
    print("Saved /kaggle/working/speech-model.json. Download it from the Output panel on the right.")
