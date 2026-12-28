import { randomUUID } from "node:crypto";
import express, { Router } from "express";
import { CaseModel, CheckModel, mongoose, UserModel } from "@app/database";
import { combine, judge, type MriInputs, type Outcome } from "@app/shared";
import { z } from "zod";
import { AppError, parse } from "../middleware/errors.ts";
import { currentUser, requireLogin } from "../middleware/login.ts";
import { audit } from "../services/audit.ts";
import { activeVersion } from "../services/models.ts";
import { MRI_MODELS, mriModel, predictMri, type MriModel } from "../services/mri.ts";
import { bothReportContent, renderReport, reportContent, type ReportAbout, type ReportCheck } from "../services/report.ts";
import { followSpeechJob, RecordingProblem, speechStatus, startSpeechJob } from "../services/speech.ts";

const num = z.number().nullable();
const checkSchema = z.object({
  /** An earlier case, to check the same person again. Otherwise a new case is made. */
  caseId: z.string().optional(),
  forWhom: z.enum(["me", "other", "example"]).optional(),
  consent: z.boolean().optional(),
  /** "Both checks": this MRI check starts a session that the speech check joins */
  pair: z.boolean().optional(),
  inputs: z.object({
    intracranialVolume: num, cortexVolume: num, totalGrayVolume: num, whiteMatterVolume: num, hippocampalVolume: num,
    age: num, education: num,
    apoeE4Count: z.union([z.literal(0), z.literal(1), z.literal(2)]).nullable(),
    sex: z.enum(["female", "male"]).nullable(),
  }, { error: "The form could not be read. Reload the page and try again." }),
});

type CaseDoc = NonNullable<Awaited<ReturnType<typeof CaseModel.findOne>>>;
type CheckDoc = NonNullable<Awaited<ReturnType<typeof CheckModel.findOne>>>;

const caseOut = (c: CaseDoc) => ({ id: c.id as string, code: c.code, forWhom: c.forWhom });
const checkOut = (k: CheckDoc, c: CaseDoc) => ({
  id: k.id as string,
  createdAt: k.createdAt,
  type: k.type,
  status: k.status,
  progress: k.progress,
  stage: k.stage,
  failReason: k.failReason,
  case: caseOut(c),
  inputs: k.inputs as Record<string, unknown>,
  filledInputs: k.filledInputs,
  warnings: k.warnings,
  probability: k.probability,
  result: k.result,
  topReasons: k.topReasons,
  modelVersion: k.modelVersion,
  distance: k.distance as null | { tooDifferent: boolean; t2: number; q: number; t2Limit: number; qLimit: number },
  pairId: k.pairId,
});
/** What the result screen says about how well the model did in the thesis tests (FR-21). */
/** What the result screen says about how well an MRI model version did in the thesis tests (FR-21) */
const mriAbout = ({ info }: MriModel) => ({
  version: info.version,
  people: info.training.people,
  visits: info.training.visits,
  adShare: info.training.adShare,
  auc: info.metrics.auc,
  cutoff: info.result.cutoff,
  foundSignsInAD: info.result.foundSignsInAD,
  foundSignsInCN: info.result.foundSignsInCN,
  wrong: info.result.wrong,
});

/** What the report says about the model behind a check (FR-21, FR-23) */
function reportAbout(check: CheckDoc): ReportAbout {
  if (check.type === "mri") {
    const about = mriAbout(mriModel(check.modelVersion));
    return {
      ...about,
      method: "Logistic regression with calibrated probabilities, using brain volumes measured with FreeSurfer, age, years of education, APOE-e4 copies and sex",
      trainedOn: `Trained on ${about.visits.toLocaleString("en-US")} visits of ${about.people} people (OASIS-3).`,
    };
  }
  const a = check.about as { version: string; speakers: number; auc: number; accuracy: number; cutoff: number; foundSignsInAD: number; foundSignsInCN: number; wrong?: number };
  return {
    ...a,
    people: a.speakers,
    wrong: a.wrong ?? 1 - a.accuracy,
    method: "Speech features from WavLM-base-plus (frozen), on pieces of 20 seconds, with logistic regression",
    trainedOn: `Trained on ${a.speakers} English speakers describing the Cookie Theft picture (ADReSSo 2021). This app shows a different picture.`,
  };
}

const notFound = () => new AppError(404, "NOT_FOUND", "This check does not exist, or it belongs to another account.");
const validId = (id: unknown): id is string => typeof id === "string" && mongoose.isValidObjectId(id);

/** FR-06: an earlier person, or a new code. Someone else is checked only after they agreed. */
async function findOrMakeCase(userId: mongoose.Types.ObjectId, body: { caseId?: string; forWhom?: "me" | "other" | "example"; consent?: boolean }) {
  if (body.caseId) {
    const found = validId(body.caseId) ? await CaseModel.findOne({ _id: body.caseId, ownerId: userId }) : null;
    if (!found) throw new AppError(404, "NOT_FOUND", "This person's earlier checks were deleted. Start a new check.");
    return found;
  }
  const forWhom = body.forWhom ?? "me";
  if (forWhom === "other" && body.consent !== true) {
    throw new AppError(400, "CONSENT_NEEDED", "Check someone else only if they agreed to it.", { consent: "Please confirm that this person agreed." });
  }
  const counted = await UserModel.findByIdAndUpdate(userId, { $inc: { caseCount: 1 } }, { returnDocument: "after" });
  if (!counted) throw new AppError(401, "LOGIN_REQUIRED", "Please log in to continue.");
  return CaseModel.create({
    ownerId: userId,
    code: `C-${String(counted.caseCount).padStart(4, "0")}`,
    forWhom,
    consentAt: forWhom === "other" ? new Date() : null,
  });
}

const speechQuery = z.object({
  caseId: z.string().optional(),
  forWhom: z.enum(["me", "other"]).optional(),
  consent: z.literal("yes", { error: "The speaker must agree to the recording." }),
  english: z.literal("yes", { error: "The speech check works only in English." }),
  /** "Both checks": joins the session that an MRI check started */
  pairId: z.uuid().optional(),
});

export function checkRoutes() {
  const r = Router();
  r.use(requireLogin);

  // FR-07: the user's own checks, newest first
  r.get("/", async (req, res) => {
    const userId = currentUser(req)._id;
    const checks = await CheckModel.find({ ownerId: userId }).sort({ createdAt: -1 }).limit(200);
    const cases = new Map((await CaseModel.find({ ownerId: userId })).map((c) => [c.id as string, c]));
    res.json({
      checks: checks.flatMap((k) => {
        const c = cases.get(String(k.caseId));
        return c ? [{ id: k.id as string, createdAt: k.createdAt, type: k.type, status: k.status, result: k.result, pairId: k.pairId, case: caseOut(c) }] : [];
      }),
    });
  });

  // FR-06, FR-10 to FR-14
  r.post("/mri", async (req, res) => {
    const user = currentUser(req);
    const body = parse(checkSchema, req.body);
    const { errors, warnings } = judge(body.inputs);
    if (Object.keys(errors).length) throw new AppError(400, "INVALID_INPUT", "Some values need attention.", errors as Record<string, string>);

    const theCase = await findOrMakeCase(user._id, body);

    const model = mriModel((await activeVersion("mri", MRI_MODELS.map((m) => m.info.version)))!);
    const prediction = predictMri(body.inputs, model);
    const check = await CheckModel.create({
      ownerId: user._id,
      caseId: theCase._id,
      type: "mri",
      inputs: body.inputs,
      warnings: Object.keys(warnings),
      modelVersion: model.info.version,
      pairId: body.pair ? randomUUID() : null,
      ...prediction,
    });
    await audit(user._id, "check_created", check.id as string, "mri");
    res.status(201).json({ check: checkOut(check, theCase), about: mriAbout(model) });
  });

  // All of the owner's checks as a CSV file: for the volunteer test in docs/volunteer-test.md.
  // It holds the raw estimate even when the screen showed no result, so "before" and "after" the
  // "too different" check can be compared on the same recordings.
  r.get("/export.csv", async (req, res) => {
    const userId = currentUser(req)._id;
    const checks = await CheckModel.find({ ownerId: userId }).sort({ createdAt: 1 });
    const cases = new Map((await CaseModel.find({ ownerId: userId })).map((c) => [String(c._id), c]));
    const head = ["date", "code", "for_whom", "check", "status", "result_shown", "raw_estimate", "would_have_said_signs",
      "too_different", "t2", "t2_limit", "q", "q_limit", "recording_seconds", "speech_seconds", "model_version"];
    const rows = checks.map((k) => {
      const c = cases.get(String(k.caseId));
      const d = k.distance as null | { tooDifferent: boolean; t2: number; t2Limit: number; q: number; qLimit: number };
      const i = k.inputs as { seconds?: number; speechSeconds?: number };
      const cutoff = k.type === "mri" ? mriModel(k.modelVersion).info.result.cutoff : ((k.about as { cutoff?: number } | null)?.cutoff ?? 0.5);
      return [
        k.createdAt.toISOString(), c?.code ?? "", c?.forWhom ?? "", k.type, k.status, k.result ?? "",
        k.probability == null ? "" : k.probability.toFixed(4),
        k.probability == null ? "" : k.probability >= cutoff ? "yes" : "no",
        d ? (d.tooDifferent ? "yes" : "no") : "", d?.t2 ?? "", d?.t2Limit ?? "", d?.q ?? "", d?.qLimit ?? "",
        i.seconds ?? "", i.speechSeconds ?? "", k.modelVersion,
      ];
    });
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="my-checks-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader("Cache-Control", "no-store");
    res.send([head, ...rows].map((r) => r.join(",")).join("\n") + "\n");
  });

  // Whether the speech check can be used on this server right now
  r.get("/speech/status", async (_req, res) => void res.json(await speechStatus()));

  // FR-16 to FR-20: the browser sends a 16 kHz WAV. It is checked at once, then worked out in the background.
  r.post("/speech", express.raw({ type: "audio/wav", limit: "12mb" }), async (req, res) => {
    const user = currentUser(req);
    const q = parse(speechQuery, req.query);
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new AppError(400, "NO_RECORDING", "No recording arrived. Please record again.", { recording: "No recording arrived. Please record again." });
    const paired = q.pairId ? await CheckModel.findOne({ pairId: q.pairId, ownerId: user._id, type: "mri" }) : null;
    if (q.pairId && !paired) throw new AppError(404, "NOT_FOUND", "This MRI check was deleted. Start both checks again.");
    const status = await speechStatus();
    if (!status.available) throw new AppError(503, "SPEECH_OFF", "The speech check is not available at the moment. Try again later.");
    let job;
    try {
      job = await startSpeechJob(req.body, status.about.version);
    } catch (e) {
      if (e instanceof RecordingProblem) {
        if (e.code === "SPEECH_OFF") throw new AppError(503, e.code, e.message);
        throw new AppError(400, e.code, e.message, { recording: e.message });
      }
      throw e;
    }
    const theCase = await findOrMakeCase(user._id, paired ? { caseId: String(paired.caseId) } : { caseId: q.caseId, forWhom: q.forWhom, consent: true });
    const check = await CheckModel.create({
      ownerId: user._id,
      caseId: theCase._id,
      type: "speech",
      status: "processing",
      progress: 0.05,
      stage: "Waiting",
      inputs: { seconds: job.facts.seconds, speechSeconds: job.facts.speechSeconds, consentAt: new Date(), english: true },
      about: status.about,
      pairId: paired ? q.pairId : null,
    });
    await audit(user._id, "check_created", check.id as string, "speech");
    void followSpeechJob(check.id as string, job.id, status.about);
    res.status(202).json({ check: checkOut(check, theCase), about: status.about });
  });

  // "Both checks": the MRI check and the newest speech check of one session, side by side, with the rule in shared/src/both.ts
  async function loadPair(userId: mongoose.Types.ObjectId, pairId: string) {
    const checks = await CheckModel.find({ pairId, ownerId: userId }).sort({ createdAt: -1 });
    const mri = checks.find((k) => k.type === "mri");
    const speech = checks.find((k) => k.type === "speech") ?? null;
    const theCase = mri && (await CaseModel.findOne({ _id: mri.caseId, ownerId: userId }));
    if (!mri || !theCase || !mri.result) throw new AppError(404, "NOT_FOUND", "These checks do not exist, or they belong to another account.");
    const outcome: Outcome = !speech ? "notDone" : speech.status === "processing" ? "processing" : speech.status === "failed" ? "failed" : (speech.result as Outcome);
    return { mri, speech, theCase, outcome, summary: combine(mri.result as "signs" | "noClearSigns", outcome) };
  }
  r.get("/pair/:pairId", async (req, res) => {
    const p = await loadPair(currentUser(req)._id, req.params.pairId);
    res.json({
      pairId: req.params.pairId,
      case: caseOut(p.theCase),
      summary: p.summary,
      mri: { check: checkOut(p.mri, p.theCase), about: mriAbout(mriModel(p.mri.modelVersion)) },
      speech: p.speech && { check: checkOut(p.speech, p.theCase), about: p.speech.about },
    });
  });
  r.get("/pair/:pairId/report", async (req, res) => {
    const p = await loadPair(currentUser(req)._id, req.params.pairId);
    if (p.outcome === "processing") throw new AppError(409, "NOT_READY", "The speech check is still listening. Try again in a minute.");
    const asReport = (k: CheckDoc) => ({ ...(checkOut(k, p.theCase) as unknown as ReportCheck), createdAt: k.createdAt });
    const content = bothReportContent(asReport(p.mri), reportAbout(p.mri), p.speech?.status === "done" ? asReport(p.speech) : null, p.speech?.status === "done" ? reportAbout(p.speech) : null, p.summary);
    const { pdf } = await renderReport(content);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="dementia-helper-${p.theCase.code}-both-${p.mri.createdAt.toISOString().slice(0, 10)}.pdf"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(pdf);
  });
  r.delete("/pair/:pairId", async (req, res) => {
    const userId = currentUser(req)._id;
    const p = await loadPair(userId, req.params.pairId);
    const checks = await CheckModel.find({ pairId: req.params.pairId, ownerId: userId });
    await CheckModel.deleteMany({ pairId: req.params.pairId, ownerId: userId });
    for (const k of checks) await audit(userId, "check_deleted", k.id as string, k.type);
    if (!(await CheckModel.exists({ caseId: p.theCase._id }))) await CaseModel.deleteOne({ _id: p.theCase._id, ownerId: userId });
    res.status(204).end();
  });

  // FR-08: only the owner can read or delete a check. Others get the same answer as for a missing one.
  r.get("/:id", async (req, res) => {
    const userId = currentUser(req)._id;
    const check = validId(req.params.id) ? await CheckModel.findOne({ _id: req.params.id, ownerId: userId }) : null;
    const theCase = check && (await CaseModel.findOne({ _id: check.caseId, ownerId: userId }));
    if (!check || !theCase) throw notFound();
    res.json({ check: checkOut(check, theCase), about: check.type === "mri" ? mriAbout(mriModel(check.modelVersion)) : check.about });
  });

  // FR-23: the one-page PDF for the doctor
  r.get("/:id/report", async (req, res) => {
    const userId = currentUser(req)._id;
    const check = validId(req.params.id) ? await CheckModel.findOne({ _id: req.params.id, ownerId: userId }) : null;
    const theCase = check && (await CaseModel.findOne({ _id: check.caseId, ownerId: userId }));
    if (!check || !theCase) throw notFound();
    if (check.status !== "done" || !check.result || check.probability === null) throw new AppError(409, "NOT_READY", "This check has no result yet.");
    if (check.result === "tooDifferent") throw new AppError(409, "NO_RESULT", "This check gave no result, so there is no report.");
    const content = reportContent({ ...(checkOut(check, theCase) as unknown as ReportCheck), createdAt: check.createdAt }, reportAbout(check));
    const { pdf } = await renderReport(content);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="dementia-helper-${theCase.code}-${check.createdAt.toISOString().slice(0, 10)}.pdf"`);
    res.setHeader("Cache-Control", "no-store");
    res.send(pdf);
  });

  r.delete("/:id", async (req, res) => {
    const userId = currentUser(req)._id;
    const check = validId(req.params.id) ? await CheckModel.findOneAndDelete({ _id: req.params.id, ownerId: userId }) : null;
    if (!check) throw notFound();
    // A person with no checks left is removed too, so no empty codes stay behind
    if (!(await CheckModel.exists({ caseId: check.caseId }))) await CaseModel.deleteOne({ _id: check.caseId, ownerId: userId });
    await audit(userId, "check_deleted", check.id as string, check.type);
    res.status(204).end();
  });

  return r;
}
