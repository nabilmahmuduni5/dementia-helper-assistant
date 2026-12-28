// Talks to the Python speech service (ml-service). The recording passes through in memory:
// it is never written to disk or to the database (FR-20).
import { CheckModel } from "@app/database";
import { config } from "../config.ts";
import { activeVersion } from "./models.ts";

export interface SpeechAbout {
  version: string; speakers: number; auc: number; accuracy: number; cutoff: number; foundSignsInAD: number; foundSignsInCN: number; wrong: number;
}
export type SpeechStatus = { available: true; about: SpeechAbout } | { available: false; reason: SpeechOff };
export type SpeechOff = "OFF" | "LOADING" | "NO_MODEL" | "OLD_MODEL" | "LOAD_FAILED";
export interface SpeechModelInfo {
  version: string; method?: string; encoder: string; trainedOn?: string;
  training: { speakers: number; adSpeakers?: number; source?: string };
  metrics: { auc: number; accuracy: number };
  result: { cutoff: number; foundSignsInAD: number; foundSignsInCN: number };
}

// Online the service is a private Hugging Face Space, which also needs an access token
const tokenHeader: Record<string, string> = config.SPEECH_SERVICE_TOKEN ? { authorization: `Bearer ${config.SPEECH_SERVICE_TOKEN}` } : {};
const call = (path: string, init: RequestInit = {}) =>
  fetch(config.SPEECH_SERVICE_URL.replace(/\/+$/, "") + path, {
    ...init, headers: { ...init.headers, ...tokenHeader, "x-service-key": config.SPEECH_SERVICE_KEY }, signal: AbortSignal.timeout(20_000),
  });

type ModelInfo = SpeechModelInfo;
export const toAbout = (i: ModelInfo): SpeechAbout => ({
  version: i.version, speakers: i.training.speakers, auc: i.metrics.auc, accuracy: i.metrics.accuracy,
  cutoff: i.result.cutoff, foundSignsInAD: i.result.foundSignsInAD, foundSignsInCN: i.result.foundSignsInCN,
  wrong: Math.round((1 - i.metrics.accuracy) * 1000) / 1000,
});

/** The versions the speech service has loaded, newest first. Empty when it is off. */
export async function speechModels(): Promise<{ models: ModelInfo[]; reason?: SpeechOff }> {
  try {
    const r = await call("/status");
    if (!r.ok) return { models: [], reason: "OFF" };
    const s = (await r.json()) as { ready: boolean; loading: boolean; problem: string | null; models?: ModelInfo[]; info: ModelInfo | null };
    if (s.ready) return { models: s.models ?? (s.info ? [s.info] : []) };
    if (s.loading) return { models: [], reason: "LOADING" };
    return { models: [], reason: s.problem === "NO_MODEL" || s.problem === "OLD_MODEL" ? s.problem : "LOAD_FAILED" };
  } catch {
    return { models: [], reason: "OFF" };
  }
}

/** Whether the speech check can be used now, and with the active version's numbers (FR-28) */
export async function speechStatus(): Promise<SpeechStatus> {
  const { models, reason } = await speechModels();
  if (!models.length) return { available: false, reason: reason ?? "OFF" };
  const version = await activeVersion("speech", models.map((m) => m.version));
  return { available: true, about: toAbout(models.find((m) => m.version === version)!) };
}

export class RecordingProblem extends Error {
  constructor(public code: string, message: string) { super(message); }
}

/** Checks the recording at once (FR-18). Gives back the service's job id. */
export async function startSpeechJob(wav: Buffer, version: string): Promise<{ id: string; facts: { seconds: number; speechSeconds: number } }> {
  let r: Response;
  try {
    r = await call(`/jobs?version=${encodeURIComponent(version)}`, { method: "POST", headers: { "content-type": "audio/wav" }, body: new Uint8Array(wav) });
  } catch {
    throw new RecordingProblem("SPEECH_OFF", "The speech check is not running at the moment. Try again later.");
  }
  if (r.status === 400) {
    const d = ((await r.json()) as { detail: { code: string; message: string } }).detail;
    throw new RecordingProblem(d.code, d.message);
  }
  if (!r.ok) throw new RecordingProblem("SPEECH_OFF", "The speech check is not ready yet. Try again in a few minutes.");
  return (await r.json()) as { id: string; facts: { seconds: number; speechSeconds: number } };
}

/** FR-19: follows the job in the background and writes its progress and result into the check. */
export async function followSpeechJob(checkId: string, jobId: string, about: SpeechAbout) {
  const started = Date.now();
  const fail = (failReason: string) => CheckModel.updateOne({ _id: checkId }, { $set: { status: "failed", failReason } });
  try {
    for (;;) {
      await new Promise((r) => setTimeout(r, 1000));
      if (!(await CheckModel.exists({ _id: checkId }))) return; // deleted while it ran
      if (Date.now() - started > 15 * 60_000) return void (await fail("This took too long. Please try again."));
      const r = await call(`/jobs/${jobId}`);
      if (!r.ok) return void (await fail("The speech check stopped. Please try again."));
      const j = (await r.json()) as {
        state: string; stage: string; progress: number; error?: string;
        result?: { probability: number; modelVersion: string; distance?: { tooDifferent: boolean } };
      };
      if (j.state === "failed") return void (await fail(j.error ?? "The recording could not be checked. Please try again."));
      if (j.state === "done" && j.result) {
        await CheckModel.updateOne({ _id: checkId }, {
          $set: {
            status: "done", progress: 1, stage: "Done",
            probability: j.result.probability,
            // The estimate is stored for the owner's own export, but a recording that is too different gets no result
            result: j.result.distance?.tooDifferent ? "tooDifferent" : j.result.probability >= about.cutoff ? "signs" : "noClearSigns",
            distance: j.result.distance ?? null,
            modelVersion: j.result.modelVersion,
          },
        });
        return;
      }
      await CheckModel.updateOne({ _id: checkId }, { $set: { progress: j.progress, stage: j.stage } });
    }
  } catch (e) {
    console.error("Following a speech check failed:", e);
    await fail("The speech check stopped. Please try again.").catch(() => {});
  }
}

/** After a restart nobody follows the old jobs any more. Their recordings were only in memory, so they are gone. */
export const failInterruptedChecks = () =>
  CheckModel.updateMany({ status: "processing" }, { $set: { status: "failed", failReason: "The app was restarted while this check ran. Please record again." } });
