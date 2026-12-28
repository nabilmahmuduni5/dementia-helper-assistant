// "npm run speech:space": makes the folder speech-space/ with everything a Hugging Face Space needs
// to run the speech check online: the service, the Dockerfile and your speech model.
// The folder holds your model, which is made from ADReSSo data: upload it only to a PRIVATE Space,
// and only once the data owner allows it. .gitignore keeps the folder out of GitHub.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const from = new URL("../ml-service/", import.meta.url);
const to = new URL("../speech-space/", import.meta.url);
const models = existsSync(new URL("model/", from)) ? readdirSync(new URL("model/", from)).filter((f) => f.endsWith(".json")) : [];
if (!models.length) {
  console.error("No speech model found. Put speech-model.json in ml-service/model/ first (see README, step \"Speech model\").");
  process.exit(1);
}

rmSync(to, { recursive: true, force: true });
mkdirSync(new URL("model/", to), { recursive: true });
for (const f of ["app.py", "audio.py", "ood.py", "speech_model.py", "download_encoder.py", "Dockerfile"]) cpSync(new URL(f, from), new URL(f, to));
for (const f of models) cpSync(new URL(`model/${f}`, from), new URL(`model/${f}`, to));
// The Space needs no test tools
writeFileSync(new URL("requirements.txt", to), [
  "--extra-index-url https://download.pytorch.org/whl/cpu",
  "torch>=2.3", "transformers>=4.44,<5", "numpy>=1.26", "scipy>=1.11", "soundfile>=0.12", "fastapi>=0.110", "uvicorn>=0.29", "",
].join("\n"));
// Hugging Face reads the settings at the top of README.md
writeFileSync(new URL("README.md", to), `---
title: Dementia Helper speech
emoji: 🎙️
colorFrom: blue
colorTo: green
sdk: docker
app_port: 7860
pinned: false
---

The speech check of the Dementia Helper Assistant. Only its backend can use it: every call needs the service key.
Keep this Space private: model/ holds a model made from ADReSSo data.
`);

console.log(`Made the folder speech-space/ with ${models.length} model file(s): ${models.join(", ")}.
Next: upload everything in it to your PRIVATE Hugging Face Space (README, "Speech check online").`);
