import { Router } from "express";
import { CaseModel, CheckModel, mongoose, UserModel } from "@app/database";
import { judge, type MriInputs } from "@app/shared";
import { z } from "zod";
import { AppError, parse } from "../middleware/errors.ts";
import { currentUser, requireLogin } from "../middleware/login.ts";
import { MODEL_INFO, predictMri } from "../services/mri.ts";

const num = z.number().nullable();
const checkSchema = z.object({
  /** An earlier case, to check the same person again. Otherwise a new case is made. */
  caseId: z.string().optional(),
  forWhom: z.enum(["me", "other", "example"]).optional(),
  consent: z.boolean().optional(),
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
  case: caseOut(c),
  inputs: k.inputs as MriInputs,
  filledInputs: k.filledInputs,
  warnings: k.warnings,
  probability: k.probability,
  result: k.result,
  topReasons: k.topReasons,
  modelVersion: k.modelVersion,
});
/** What the result screen says about how well the model did in the thesis tests (FR-21). */
const about = {
  version: MODEL_INFO.version,
  people: MODEL_INFO.training.people,
  visits: MODEL_INFO.training.visits,
  adShare: MODEL_INFO.training.adShare,
  auc: MODEL_INFO.metrics.auc,
  cutoff: MODEL_INFO.result.cutoff,
  foundSignsInAD: MODEL_INFO.result.foundSignsInAD,
  foundSignsInCN: MODEL_INFO.result.foundSignsInCN,
};

const notFound = () => new AppError(404, "NOT_FOUND", "This check does not exist, or it belongs to another account.");
const validId = (id: unknown): id is string => typeof id === "string" && mongoose.isValidObjectId(id);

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
        return c ? [{ id: k.id as string, createdAt: k.createdAt, type: k.type, result: k.result, case: caseOut(c) }] : [];
      }),
    });
  });

  // FR-06, FR-10 to FR-14
  r.post("/mri", async (req, res) => {
    const user = currentUser(req);
    const body = parse(checkSchema, req.body);
    const { errors, warnings } = judge(body.inputs);
    if (Object.keys(errors).length) throw new AppError(400, "INVALID_INPUT", "Some values need attention.", errors as Record<string, string>);

    let theCase: CaseDoc | null;
    if (body.caseId) {
      theCase = validId(body.caseId) ? await CaseModel.findOne({ _id: body.caseId, ownerId: user._id }) : null;
      if (!theCase) throw new AppError(404, "NOT_FOUND", "This person's earlier checks were deleted. Start a new check.");
    } else {
      const forWhom = body.forWhom ?? "me";
      if (forWhom === "other" && body.consent !== true) {
        throw new AppError(400, "CONSENT_NEEDED", "Check someone else only if they agreed to it.", { consent: "Please confirm that this person agreed." });
      }
      const counted = await UserModel.findByIdAndUpdate(user._id, { $inc: { caseCount: 1 } }, { returnDocument: "after" });
      if (!counted) throw new AppError(401, "LOGIN_REQUIRED", "Please log in to continue.");
      theCase = await CaseModel.create({
        ownerId: user._id,
        code: `C-${String(counted.caseCount).padStart(4, "0")}`,
        forWhom,
        consentAt: forWhom === "other" ? new Date() : null,
      });
    }

    const prediction = predictMri(body.inputs);
    const check = await CheckModel.create({
      ownerId: user._id,
      caseId: theCase._id,
      type: "mri",
      inputs: body.inputs,
      warnings: Object.keys(warnings),
      modelVersion: MODEL_INFO.version,
      ...prediction,
    });
    res.status(201).json({ check: checkOut(check, theCase), about });
  });

  // FR-08: only the owner can read or delete a check. Others get the same answer as for a missing one.
  r.get("/:id", async (req, res) => {
    const userId = currentUser(req)._id;
    const check = validId(req.params.id) ? await CheckModel.findOne({ _id: req.params.id, ownerId: userId }) : null;
    const theCase = check && (await CaseModel.findOne({ _id: check.caseId, ownerId: userId }));
    if (!check || !theCase) throw notFound();
    res.json({ check: checkOut(check, theCase), about });
  });

  r.delete("/:id", async (req, res) => {
    const userId = currentUser(req)._id;
    const check = validId(req.params.id) ? await CheckModel.findOneAndDelete({ _id: req.params.id, ownerId: userId }) : null;
    if (!check) throw notFound();
    // A person with no checks left is removed too, so no empty codes stay behind
    if (!(await CheckModel.exists({ caseId: check.caseId }))) await CaseModel.deleteOne({ _id: check.caseId, ownerId: userId });
    res.status(204).end();
  });

  return r;
}
