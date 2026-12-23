"""Reads a recording and checks it before the model hears it (FR-18).

The browser already turns every recording into a 16 kHz mono WAV and runs the same checks, so these
are a second line of defence. The numbers below must match frontend/src/lib/audio.ts.
"""
import io

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

RATE = 16_000
MIN_SECONDS = 30          # a picture description needs some time
MAX_SECONDS = 5 * 60      # FR-16
MIN_SPEECH_SECONDS = 10   # seconds in which the voice is clearly louder than the background
QUIET_PEAK = 1e-3         # below this the recording is silent
SPEECH_DB = -35           # a 25 ms frame counts as speech when it is within 35 dB of the loudest frame


class AudioProblem(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message


def read_wav(data: bytes) -> np.ndarray:
    """Bytes of a WAV file -> mono samples at 16 kHz, as float32 between -1 and 1. Never written to disk."""
    try:
        wave, rate = sf.read(io.BytesIO(data), dtype="float32", always_2d=True)
    except Exception:
        raise AudioProblem("UNREADABLE", "We could not read this recording. Record again, or use a WAV, MP3, M4A or WebM file.")
    wave = wave.mean(axis=1)
    if rate != RATE:
        g = np.gcd(int(rate), RATE)
        wave = resample_poly(wave, RATE // g, int(rate) // g).astype(np.float32)
    return wave


def speech_seconds(wave: np.ndarray) -> float:
    frame = RATE // 40  # 25 ms
    n = len(wave) // frame
    if n == 0:
        return 0.0
    rms = np.sqrt(np.mean(wave[: n * frame].reshape(n, frame) ** 2, axis=1)) + 1e-12
    db = 20 * np.log10(rms / rms.max())
    return float((db > SPEECH_DB).sum() * frame / RATE)


def check_recording(wave: np.ndarray) -> dict:
    """Refuses recordings that are too short, too long or silent. Returns facts about a good one."""
    seconds = len(wave) / RATE
    if seconds < MIN_SECONDS:
        raise AudioProblem("TOO_SHORT", f"This recording is {seconds:.0f} seconds long. Please describe the picture for at least {MIN_SECONDS} seconds.")
    if seconds > MAX_SECONDS + 2:
        raise AudioProblem("TOO_LONG", "This recording is longer than 5 minutes. Please keep it under 5 minutes.")
    if np.abs(wave).max() < QUIET_PEAK:
        raise AudioProblem("SILENT", "This recording is silent. Check that the microphone is on, then record again.")
    spoken = speech_seconds(wave)
    if spoken < MIN_SPEECH_SECONDS:
        raise AudioProblem("NO_SPEECH", "We hardly heard any speech. Speak closer to the microphone, in a quiet room, and record again.")
    return {"seconds": round(seconds, 1), "speechSeconds": round(spoken, 1)}
