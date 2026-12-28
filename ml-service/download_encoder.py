"""Used by the Dockerfile: downloads the encoder (WavLM) that each model file in model/ names."""
import json
from pathlib import Path

from transformers import AutoFeatureExtractor, AutoModel

encoders = {json.loads(f.read_text(encoding="utf-8"))["info"]["encoder"] for f in Path("model").glob("*.json")}
if not encoders:
    raise SystemExit("No model file in model/. Put speech-model.json there before you upload.")
for name in sorted(encoders):
    print("Downloading", name)
    AutoFeatureExtractor.from_pretrained(name)
    AutoModel.from_pretrained(name)
