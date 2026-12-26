"""The speech model of the thesis (Phase 1, best speech input):

1. the recording is scaled so that its loudest point is 1,
2. cut into pieces of 20 seconds (pieces shorter than 0.5 s are skipped),
3. each piece goes through WavLM (microsoft/wavlm-base-plus, frozen) and is averaged over time,
4. the pieces are averaged into 768 numbers,
5. a logistic regression, trained in the thesis notebook, turns them into a probability.

Step 5 reads model/speech-model.json, which export_speech_model.py writes in the Kaggle notebook.
That file is made from ADReSSo data, so it stays out of GitHub (see .gitignore).
"""
import json
import math
import os
from pathlib import Path
from typing import Callable

import numpy as np

from audio import RATE
from ood import OutOfRange

ROOT = Path(__file__).resolve().parent
MODEL_DIR = ROOT / "model"


def model_files() -> list[Path]:
    """SPEECH_MODEL_FILE names one file (used by the tests). Otherwise every .json file in model/ is a version (FR-28)."""
    one = os.environ.get("SPEECH_MODEL_FILE")
    return [Path(one)] if one else sorted(MODEL_DIR.glob("*.json"))
PIECE = RATE * 20


class WavLMEncoder:
    """Turns one piece of sound into 768 numbers, exactly as in the thesis notebook."""

    def __init__(self, model_id: str):
        import torch
        from transformers import AutoFeatureExtractor, AutoModel

        torch.set_num_threads(max(1, (os.cpu_count() or 2) - 1))
        self.torch = torch
        self.fe = AutoFeatureExtractor.from_pretrained(model_id)
        self.enc = AutoModel.from_pretrained(model_id).eval()

    def __call__(self, piece: np.ndarray) -> np.ndarray:
        with self.torch.no_grad():
            inp = self.fe(piece, sampling_rate=RATE, return_tensors="pt")
            return self.enc(**inp).last_hidden_state.mean(1)[0].numpy()


class FakeEncoder:
    """Only for the automatic tests, which cannot download WavLM. Never used by the app."""

    def __call__(self, piece: np.ndarray) -> np.ndarray:
        v = np.zeros(768, dtype=np.float32)
        v[0] = float(np.abs(piece).mean())
        v[1] = float(len(piece) / PIECE)
        return v


class OldModel(Exception):
    """A model file from before version 1.1, without the "too different" check."""


_encoders: dict[str, Callable[[np.ndarray], np.ndarray]] = {}


def encoder_for(model_id: str) -> Callable[[np.ndarray], np.ndarray]:
    """Versions with the same encoder share it, so WavLM is loaded only once."""
    if model_id not in _encoders:
        _encoders[model_id] = FakeEncoder() if os.environ.get("SPEECH_ENCODER") == "fake" else WavLMEncoder(model_id)
    return _encoders[model_id]


class SpeechModel:
    def __init__(self, path: Path, encoder: Callable[[np.ndarray], np.ndarray] | None = None):
        m = json.loads(Path(path).read_text(encoding="utf-8"))
        self.info, self.p = m["info"], m["parameters"]
        if len(self.p["coef"]) != 768:
            raise ValueError("speech-model.json must hold 768 coefficients")
        if "outOfRange" not in m:
            raise OldModel(f"{Path(path).name} has no \"too different\" check. Run the new export_speech_model.py on Kaggle and replace the file.")
        self.out_of_range = OutOfRange(self.p["mean"], self.p["scale"], m["outOfRange"])
        self.encoder = encoder or encoder_for(self.info["encoder"])

    def pieces(self, wave: np.ndarray) -> list[np.ndarray]:
        wave = wave / (np.abs(wave).max() + 1e-8)
        return [c for c in (wave[i:i + PIECE] for i in range(0, len(wave), PIECE)) if len(c) >= RATE // 2]

    def embed(self, wave: np.ndarray, progress: Callable[[int, int], None] = lambda done, total: None) -> np.ndarray:
        parts = self.pieces(wave)
        vecs = []
        for i, c in enumerate(parts):
            vecs.append(self.encoder(c))
            progress(i + 1, len(parts))
        return np.mean(vecs, axis=0)

    def probability(self, x: np.ndarray) -> float:
        z = self.p["intercept"] + float(np.dot(self.p["coef"], (x - np.array(self.p["mean"])) / np.array(self.p["scale"])))
        return 1 / (1 + math.exp(-max(min(z, 700), -700)))
