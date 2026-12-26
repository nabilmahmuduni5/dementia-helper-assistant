"""The speech check service. Only the backend talks to it, with the key from .env.

POST /jobs        a 16 kHz WAV in the body -> checks it at once (FR-18), then scores it in the background (FR-19)
GET  /jobs/{id}   progress, then the result
GET  /status      whether the models are loaded, and which versions there are (FR-28)

Recordings are kept in memory only and dropped as soon as their job ends (FR-20). Nothing is written to disk.
"""
import os
import threading
import time
import uuid
from collections import OrderedDict
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Request

from audio import AudioProblem, check_recording, read_wav
from speech_model import OldModel, SpeechModel, model_files

KEY = os.environ.get("SPEECH_SERVICE_KEY", "")
state: dict = {"models": {}, "problem": None, "loading": True}
jobs: "OrderedDict[str, dict]" = OrderedDict()
queue_lock = threading.Lock()   # one recording at a time: WavLM needs the whole processor


def load_model():
    try:
        files = model_files()
        if not files:
            state["problem"] = "NO_MODEL"
            return
        print("Loading the speech model. The first time, WavLM (about 380 MB) is downloaded.", flush=True)
        models = [SpeechModel(f) for f in files]
        # newest first, as in the backend
        models.sort(key=lambda m: (m.info.get("trainedOn", ""), m.info["version"]), reverse=True)
        state["models"] = {m.info["version"]: m for m in models}
        print(f"Speech check ready ({', '.join(state['models'])}).", flush=True)
    except OldModel as e:
        state["problem"] = "OLD_MODEL"
        print(e, flush=True)
    except Exception as e:  # shown on the status page instead of crashing the service
        state["problem"] = "LOAD_FAILED"
        print("The speech model could not be loaded:", e, flush=True)
    finally:
        state["loading"] = False


@asynccontextmanager
async def lifespan(_app):
    threading.Thread(target=load_model, daemon=True).start()
    yield


app = FastAPI(title="Dementia Helper speech service", docs_url=None, redoc_url=None, lifespan=lifespan)


def require_key(x_service_key: str = Header(default="")):
    if not KEY or x_service_key != KEY:
        raise HTTPException(401, "Wrong service key")


@app.get("/status", dependencies=[Depends(require_key)])
def status():
    infos = [m.info for m in state["models"].values()]
    return {"ready": bool(infos), "loading": state["loading"], "problem": state["problem"], "models": infos, "info": infos[0] if infos else None}


def run(job_id: str):
    job = jobs[job_id]
    model: SpeechModel = job["model"]
    try:
        with queue_lock:
            job.update(state="listening", stage="Listening", progress=0.1)

            def step(done, total):
                job.update(progress=0.1 + 0.85 * done / total, stage=f"Listening: part {done} of {total}")

            x = model.embed(job["wave"], step)
            # The estimate is kept for the researcher's export, but the app shows no result when the recording is too different
            job.update(state="done", progress=1.0, stage="Done", result={
                "probability": model.probability(x), "modelVersion": model.info["version"], "distance": model.out_of_range.judge(x)})
    except Exception as e:
        print("A speech check failed:", e, flush=True)
        job.update(state="failed", error="The recording could not be checked. Please try again.")
    finally:
        job["wave"] = None  # FR-20: the recording is gone
        job["finished"] = time.time()


@app.post("/jobs", dependencies=[Depends(require_key)])
async def create_job(request: Request, version: str = ""):
    if not state["models"]:
        raise HTTPException(503, "LOADING" if state["loading"] else state["problem"] or "NOT_READY")
    model = state["models"].get(version) if version else next(iter(state["models"].values()))
    if model is None:
        raise HTTPException(409, "UNKNOWN_MODEL")
    data = await request.body()
    if len(data) > 15_000_000:
        raise HTTPException(413, "TOO_BIG")
    try:
        wave = read_wav(data)
        facts = check_recording(wave)
    except AudioProblem as e:
        raise HTTPException(400, {"code": e.code, "message": e.message})
    finally:
        del data
    # forget finished jobs after 10 minutes
    for jid in [j for j, v in jobs.items() if v.get("finished") and time.time() - v["finished"] > 600]:
        jobs.pop(jid, None)
    job_id = uuid.uuid4().hex
    jobs[job_id] = {"state": "waiting", "stage": "Waiting", "progress": 0.05, "wave": wave, "facts": facts, "model": model}
    threading.Thread(target=run, args=(job_id,), daemon=True).start()
    return {"id": job_id, "facts": facts}


@app.get("/jobs/{job_id}", dependencies=[Depends(require_key)])
def get_job(job_id: str):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(404, "UNKNOWN_JOB")
    return {k: job.get(k) for k in ("state", "stage", "progress", "result", "error", "facts")}
