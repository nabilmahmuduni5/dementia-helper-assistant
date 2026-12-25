# ==============================================================================
# Export the speech model for the Dementia Helper app
# ==============================================================================
# Paste this as the LAST cell of Phase1/02_Speech.ipynb on Kaggle and run the
# notebook from the top (it needs EMB, OOF, y, groups and ok from the cells above).
#
# It writes /kaggle/working/speech-model.json: 768 coefficients of a logistic
# regression and a few overall numbers. It holds no audio, transcript,
# embedding or speaker. Still, it is made from ADReSSo data, so keep it out of
# GitHub until the data owner allows it.
import json, datetime
import numpy as np
from sklearn.model_selection import StratifiedGroupKFold, GridSearchCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

NAME = "WavLM"
Xa, ya, ga = EMB[NAME][ok], y[ok], groups[ok]

# Same recipe as the thesis, now fitted on all speakers
pipe = make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000, solver="lbfgs", class_weight="balanced"))
gs = GridSearchCV(pipe, {"logisticregression__C": [0.01, 0.1, 1.0]}, scoring="roc_auc",
                  cv=StratifiedGroupKFold(3, shuffle=True, random_state=SEED))
gs.fit(Xa, ya, groups=ga)
scaler, lr = gs.best_estimator_.named_steps["standardscaler"], gs.best_estimator_.named_steps["logisticregression"]

# How it did on speakers it had not seen (the thesis cross-validation above), at the cut-off 0.5
p = OOF[NAME]
pred = p >= 0.5
info = {
    "version": "speech-wavlm-lr-1.0.0",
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
}
model = {"info": info, "parameters": {"mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist(),
                                      "coef": lr.coef_[0].tolist(), "intercept": float(lr.intercept_[0])}}
with open("/kaggle/working/speech-model.json", "w") as f:
    json.dump(model, f)
print(json.dumps(info, indent=1))
print("Saved /kaggle/working/speech-model.json. Download it from the Output panel on the right.")
