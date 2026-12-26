"""The "recording too different" check.

The speech model learned from 166 ADReSSo speakers (older Americans, old interview recordings, one picture).
A recording far from all of them gets a confident but meaningless estimate, so the app gives no result then.

Two distances, computed on the 768 numbers from WavLM, after the model's own scaling:
  t2 = how unusual the recording is along the 20 main directions of the training recordings
  q  = how much of the recording those directions cannot explain at all
A recording is too different when either is above its limit. The limits are the 99th percentile of the
same distances for ADReSSo speakers that were left out, measured in export_speech_model.py on Kaggle.
This file must compute exactly what fit_reference/distances there compute (a test checks it).
"""
import numpy as np


class OutOfRange:
    def __init__(self, mean, scale, block: dict):
        self.mean, self.scale = np.asarray(mean), np.asarray(scale)
        self.pca_mean = np.asarray(block["pcaMean"])
        self.components = np.asarray(block["components"])
        self.variance = np.asarray(block["variance"])
        self.t2_limit, self.q_limit = float(block["t2Limit"]), float(block["qLimit"])

    def distances(self, x: np.ndarray) -> tuple[float, float]:
        z = (x - self.mean) / self.scale - self.pca_mean
        s = self.components @ z
        t2 = float((s ** 2 / self.variance).sum() / len(s))
        q = float(((z - s @ self.components) ** 2).sum() / len(z))
        return t2, q

    def judge(self, x: np.ndarray) -> dict:
        t2, q = self.distances(x)
        return {"tooDifferent": t2 > self.t2_limit or q > self.q_limit,
                "t2": round(t2, 3), "q": round(q, 4), "t2Limit": round(self.t2_limit, 3), "qLimit": round(self.q_limit, 4)}
