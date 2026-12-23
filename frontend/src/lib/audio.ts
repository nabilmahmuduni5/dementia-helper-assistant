// Turns a recording or a file (WAV, MP3, M4A, WebM) into a 16 kHz mono WAV in the browser,
// and runs the checks of FR-18 before anything is sent. The numbers match ml-service/audio.py.
export const RATE = 16_000;
export const MIN_SECONDS = 30;
export const MAX_SECONDS = 5 * 60;
const MIN_SPEECH_SECONDS = 10;
const QUIET_PEAK = 1e-3;
const SPEECH_DB = -35;

export interface Prepared { wav: Blob; seconds: number }
export class AudioProblem extends Error {}

async function toMono16k(data: ArrayBuffer): Promise<Float32Array> {
  const ctx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(data);
  } catch {
    throw new AudioProblem("We could not read this file. Use a WAV, MP3, M4A or WebM file.");
  } finally {
    void ctx.close();
  }
  if (decoded.duration > MAX_SECONDS + 2) throw new AudioProblem("This recording is longer than 5 minutes. Please keep it under 5 minutes.");
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * RATE)), RATE);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}

function speechSeconds(w: Float32Array) {
  const frame = RATE / 40;
  const n = Math.floor(w.length / frame);
  const rms: number[] = [];
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i * frame; j < (i + 1) * frame; j++) s += w[j]! * w[j]!;
    rms.push(Math.sqrt(s / frame) + 1e-12);
  }
  const top = Math.max(...rms, 1e-12);
  return (rms.filter((r) => 20 * Math.log10(r / top) > SPEECH_DB).length * frame) / RATE;
}

function check(w: Float32Array) {
  const seconds = w.length / RATE;
  if (seconds < MIN_SECONDS) throw new AudioProblem(`This recording is ${Math.round(seconds)} seconds long. Please describe the picture for at least ${MIN_SECONDS} seconds.`);
  let peak = 0;
  for (const x of w) peak = Math.max(peak, Math.abs(x));
  if (peak < QUIET_PEAK) throw new AudioProblem("This recording is silent. Check that the microphone is on, then record again.");
  if (speechSeconds(w) < MIN_SPEECH_SECONDS) throw new AudioProblem("We hardly heard any speech. Speak closer to the microphone, in a quiet room, and record again.");
  return seconds;
}

function toWav(w: Float32Array): Blob {
  const buf = new ArrayBuffer(44 + w.length * 2);
  const v = new DataView(buf);
  const text = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF"); v.setUint32(4, 36 + w.length * 2, true); text(8, "WAVE"); text(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, "data"); v.setUint32(40, w.length * 2, true);
  for (let i = 0; i < w.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, w[i]!)) * 0x7fff, true);
  return new Blob([buf], { type: "audio/wav" });
}

export async function prepare(recording: Blob): Promise<Prepared> {
  if (recording.size > 100_000_000) throw new AudioProblem("This file is too large. Use a recording of at most 5 minutes.");
  const w = await toMono16k(await recording.arrayBuffer());
  return { wav: toWav(w), seconds: check(w) };
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
