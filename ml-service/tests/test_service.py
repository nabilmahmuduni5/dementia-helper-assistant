"""Tests the speech service without WavLM: a stand-in encoder and an invented model file."""
import io
import json
import os
import time
from pathlib import Path

import numpy as np
import soundfile as sf

HERE = Path(__file__).resolve().parent
MODEL = HERE / "test-speech-model.json"
rng = np.random.default_rng(1)
MODEL.write_text(json.dumps({
    "info": {"version": "test-0", "encoder": "none", "training": {"speakers": 166, "adSpeakers": 87},
             "metrics": {"auc": 0.87, "accuracy": 0.78}, "result": {"cutoff": 0.5, "foundSignsInAD": 0.8, "foundSignsInCN": 0.24}},
    "parameters": {"mean": [0.0] * 768, "scale": [1.0] * 768, "coef": [2.0, 1.0] + [0.0] * 766, "intercept": -0.5},
    # wide limits: every test recording counts as close enough
    "outOfRange": {"pcaMean": [0.0] * 768, "components": [[1.0] + [0.0] * 767, [0.0, 1.0] + [0.0] * 766],
                   "variance": [1.0, 1.0], "t2Limit": 1e9, "qLimit": 1e9},
}))
os.environ.update(SPEECH_MODEL_FILE=str(MODEL), SPEECH_ENCODER="fake", SPEECH_SERVICE_KEY="k")

from fastapi.testclient import TestClient  # noqa: E402

import app as service  # noqa: E402
from audio import RATE  # noqa: E402

KEY = {"x-service-key": "k"}


def wav(seconds: float, loud: float = 0.3, rate: int = RATE) -> bytes:
    t = np.arange(int(seconds * rate)) / rate
    # a voice-like signal: a tone that comes and goes, with quiet gaps
    w = loud * np.sin(2 * np.pi * 220 * t) * (np.sin(2 * np.pi * 0.5 * t) > -0.3)
    b = io.BytesIO()
    sf.write(b, w.astype(np.float32), rate, format="WAV", subtype="PCM_16")
    return b.getvalue()


def client():
    c = TestClient(service.app)
    c.__enter__()
    for _ in range(50):
        if c.get("/status", headers=KEY).json()["ready"]:
            return c
        time.sleep(0.05)
    raise AssertionError("model did not load")


def test_needs_the_key():
    c = client()
    assert c.get("/status").status_code == 401
    assert c.post("/jobs", content=wav(40)).status_code == 401


def test_refuses_bad_recordings_and_says_why():
    c = client()
    cases = [(b"not a wav", "UNREADABLE"), (wav(10), "TOO_SHORT"), (wav(301 + 5), "TOO_LONG"), (wav(40, loud=0.0), "SILENT")]
    for data, code in cases:
        r = c.post("/jobs", content=data, headers=KEY)
        assert r.status_code == 400, code
        assert r.json()["detail"]["code"] == code
        assert r.json()["detail"]["message"]


def test_refuses_a_recording_with_hardly_any_speech():
    w = np.zeros(RATE * 40, dtype=np.float32)
    w[:RATE * 3] = 0.3 * np.sin(np.arange(RATE * 3) / 5)
    b = io.BytesIO(); sf.write(b, w, RATE, format="WAV")
    r = client().post("/jobs", content=b.getvalue(), headers=KEY)
    assert r.json()["detail"]["code"] == "NO_SPEECH"


def test_scores_in_the_background_shows_progress_and_drops_the_recording():
    c = client()
    r = c.post("/jobs", content=wav(65, rate=44_100), headers=KEY)  # other sample rates are converted
    assert r.status_code == 200, r.text
    jid = r.json()["id"]
    assert r.json()["facts"]["seconds"] == 65.0
    for _ in range(100):
        j = c.get(f"/jobs/{jid}", headers=KEY).json()
        if j["state"] == "done":
            break
        time.sleep(0.05)
    assert j["state"] == "done" and j["progress"] == 1.0
    assert 0 < j["result"]["probability"] < 1
    assert j["result"]["distance"]["tooDifferent"] is False
    assert set(j["result"]["distance"]) == {"tooDifferent", "t2", "q", "t2Limit", "qLimit"}
    assert service.jobs[jid]["wave"] is None  # FR-20


def test_lists_versions_and_uses_the_one_asked_for():
    c = client()
    s = c.get("/status", headers=KEY).json()
    assert [m["version"] for m in s["models"]] == ["test-0"]
    assert c.post("/jobs?version=nope", content=wav(40), headers=KEY).status_code == 409
    assert c.post("/jobs?version=test-0", content=wav(40), headers=KEY).status_code == 200


def test_pieces_match_the_thesis_notebook():
    from speech_model import SpeechModel
    m = SpeechModel(MODEL)
    w = np.ones(RATE * 45, dtype=np.float32) * 0.2
    lengths = [len(p) for p in m.pieces(w)]
    assert lengths == [RATE * 20, RATE * 20, RATE * 5]
    assert np.isclose(max(p.max() for p in m.pieces(w)), 1.0)   # scaled to a peak of 1
    assert len(m.pieces(np.ones(RATE * 20 + RATE // 4, dtype=np.float32))) == 1  # a 0.25 s tail is skipped
