// FR-26: the model pages need no login. FR-28: admins choose the active version.
import { Router } from "express";
import { ModelChoiceModel, type mongoose } from "@app/database";
import type { ModelList, ModelVersion } from "@app/shared";
import { activeVersion } from "../services/models.ts";
import { MRI_MODELS } from "../services/mri.ts";
import { speechModels } from "../services/speech.ts";

/** Every version of both models, in one shape, newest first */
export async function listModels(): Promise<ModelList[]> {
  const mriActive = await activeVersion("mri", MRI_MODELS.map((m) => m.info.version));
  const mri: ModelVersion[] = MRI_MODELS.map(({ info }) => ({
    version: info.version, trainedOn: info.trainedOn, people: info.training.people, visits: info.training.visits, adShare: info.training.adShare,
    auc: info.metrics.auc, cutoff: info.result.cutoff, foundSignsInAD: info.result.foundSignsInAD, foundSignsInCN: info.result.foundSignsInCN,
    wrong: info.result.wrong, active: info.version === mriActive,
  }));
  const { models } = await speechModels();
  const speechActive = await activeVersion("speech", models.map((m) => m.version));
  const speech: ModelVersion[] = models.map((i) => ({
    version: i.version, trainedOn: i.trainedOn ?? "", people: i.training.speakers, adShare: (i.training.adSpeakers ?? i.training.speakers / 2) / i.training.speakers,
    auc: i.metrics.auc, cutoff: i.result.cutoff, foundSignsInAD: i.result.foundSignsInAD, foundSignsInCN: i.result.foundSignsInCN,
    wrong: Math.round((1 - i.metrics.accuracy) * 1000) / 1000, active: i.version === speechActive,
  }));
  return [{ type: "mri", running: true, versions: mri }, { type: "speech", running: speech.length > 0, versions: speech }];
}

export async function chooseModel(type: "mri" | "speech", version: string, adminId: mongoose.Types.ObjectId) {
  const list = (await listModels()).find((m) => m.type === type)!;
  if (!list.versions.some((v) => v.version === version)) return false;
  await ModelChoiceModel.updateOne({ type }, { $set: { version, chosenBy: adminId } }, { upsert: true });
  return true;
}

export function modelRoutes() {
  const r = Router();
  r.get("/", async (_req, res) => void res.json({ models: await listModels() }));
  return r;
}
