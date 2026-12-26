"""The "recording too different" check: the app must compute exactly what the Kaggle export cell measured."""
import json
from pathlib import Path

import numpy as np
import pytest

from ood import OutOfRange

HERE = Path(__file__).resolve().parent
sklearn = pytest.importorskip("sklearn")


def export_functions():
    """Loads fit_reference and distances from the export cell, without running its Kaggle part."""
    ns: dict = {}
    exec((HERE.parent / "export_speech_model.py").read_text(encoding="utf-8"), ns)
    return ns["fit_reference"], ns["distances"]


def training_like(n, rng, directions):
    """Invented embeddings: a few strong directions plus noise, like real speech features"""
    return rng.normal(size=(n, len(directions))) @ directions + 0.3 * rng.normal(size=(n, 768))


DIRECTIONS = np.random.default_rng(42).normal(size=(5, 768))


def test_app_and_export_compute_the_same_distance():
    fit_reference, distances = export_functions()
    rng = np.random.default_rng(0)
    X = training_like(166, rng, DIRECTIONS)
    ref = fit_reference(X)
    block = {"pcaMean": ref["pcaMean"].tolist(), "components": ref["components"].tolist(), "variance": ref["variance"].tolist(), "t2Limit": 1, "qLimit": 1}
    ood = OutOfRange(ref["mean"], ref["scale"], block)
    new = training_like(10, np.random.default_rng(1), DIRECTIONS)
    t2, q = distances(ref, new)
    for i, x in enumerate(new):
        assert np.allclose(ood.distances(x), (t2[i], q[i]))


def test_limits_from_left_out_speakers_let_similar_recordings_through_and_stop_different_ones():
    from sklearn.model_selection import KFold
    fit_reference, distances = export_functions()
    X = training_like(200, np.random.default_rng(2), DIRECTIONS)
    held_t2, held_q = [], []
    for tr, te in KFold(5, shuffle=True, random_state=0).split(X):
        t2, q = distances(fit_reference(X[tr]), X[te])
        held_t2 += t2.tolist()
        held_q += q.tolist()
    ref = fit_reference(X)
    block = {"pcaMean": ref["pcaMean"].tolist(), "components": ref["components"].tolist(), "variance": ref["variance"].tolist(),
             "t2Limit": float(np.percentile(held_t2, 99)), "qLimit": float(np.percentile(held_q, 99))}
    ood = OutOfRange(ref["mean"], ref["scale"], block)
    # new people recorded the same way: nearly all pass
    similar = training_like(300, np.random.default_rng(3), DIRECTIONS)
    assert np.mean([ood.judge(x)["tooDifferent"] for x in similar]) < 0.06
    # another "microphone, age and accent": other directions of variation
    other = training_like(50, np.random.default_rng(5), np.random.default_rng(7).normal(size=(5, 768)))
    assert np.mean([ood.judge(x)["tooDifferent"] for x in other]) > 0.9


def test_an_old_model_file_without_the_check_is_refused(tmp_path):
    from speech_model import FakeEncoder, OldModel, SpeechModel
    old = json.loads((HERE / "test-speech-model.json").read_text())
    old.pop("outOfRange")
    f = tmp_path / "old.json"
    f.write_text(json.dumps(old))
    with pytest.raises(OldModel):
        SpeechModel(f, encoder=FakeEncoder())


def test_a_recording_outside_the_limits_is_called_too_different(tmp_path):
    from speech_model import FakeEncoder, SpeechModel
    m = json.loads((HERE / "test-speech-model.json").read_text())
    m["outOfRange"]["t2Limit"] = 0.0
    f = tmp_path / "strict.json"
    f.write_text(json.dumps(m))
    model = SpeechModel(f, encoder=FakeEncoder())
    x = model.embed(0.3 * np.sin(np.arange(16_000 * 40) / 7).astype(np.float32))
    assert model.out_of_range.judge(x)["tooDifferent"] is True
