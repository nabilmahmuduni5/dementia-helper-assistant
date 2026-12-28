# The speech service as a Hugging Face Space (Docker, free "CPU basic": 2 CPUs, 16 GB memory).
# "npm run speech:space" puts this file, the service and your model into the folder speech-space/ to upload.
FROM python:3.12-slim

# soundfile needs libsndfile
RUN apt-get update && apt-get install -y --no-install-recommends libsndfile1 && rm -rf /var/lib/apt/lists/*

# Hugging Face runs Spaces as user 1000
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH PYTHONUNBUFFERED=1
WORKDIR /home/user/app

COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir --user -r requirements.txt

COPY --chown=user . .
# Download WavLM now, so the Space does not download it at every start
RUN python download_encoder.py

EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860", "--log-level", "warning"]
