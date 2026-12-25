// FR-12 to FR-14: the MRI-derived model from the thesis as plain arithmetic.
// Each file in model/mri holds the numbers that scikit-learn fitted (logistic regression, then Platt calibration).
// No Python is needed to use them, and anyone can follow how a result is made.
import { readdirSync, readFileSync } from "node:fs";
import type { MriInputs } from "@app/shared";
import first from "../model/mri/mri-lr-1.0.0.json" with { type: "json" };

const FEATURES = ["intracranialVolume", "cortexVolume", "totalGrayVolume", "whiteMatterVolume", "hippocampalVolume", "age", "education", "apoeE4Count", "male"] as const;
export type MriModel = typeof first;
export type MriModelInfo = MriModel["info"];

const folder = new URL("../model/mri/", import.meta.url);
/** FR-28: every version in model/mri, newest first */
export const MRI_MODELS: MriModel[] = readdirSync(folder)
  .filter((f) => f.endsWith(".json"))
  .map((f) => {
    const m = JSON.parse(readFileSync(new URL(f, folder), "utf8")) as MriModel;
    if (m.features.join() !== FEATURES.join()) throw new Error(`${f} does not have the nine inputs of the MRI check`);
    return m;
  })
  .sort((a, b) => b.info.trainedOn.localeCompare(a.info.trainedOn) || b.info.version.localeCompare(a.info.version));
export const mriModel = (version: string) => MRI_MODELS.find((m) => m.info.version === version) ?? MRI_MODELS[0]!;

export interface MriPrediction {
  probability: number;
  result: "signs" | "noClearSigns";
  topReasons: { input: string; direction: "raises" | "lowers" }[];
  filledInputs: string[];
}

export function predictMri(inputs: MriInputs, model: MriModel = MRI_MODELS[0]!): MriPrediction {
  const p = model.parameters;
  const values: Record<(typeof FEATURES)[number], number | null> = {
    ...inputs,
    male: inputs.sex === "male" ? 1 : 0,
  };
  let score = p.intercept;
  const parts: Record<string, number> = {};
  const filledInputs: string[] = [];
  FEATURES.forEach((name, i) => {
    let x = values[name];
    if (x === null || x === undefined) {
      x = p.median[i]!;
      filledInputs.push(name);
    }
    parts[name] = (p.coef[i]! * (x - p.mean[i]!)) / p.scale[i]!;
    score += parts[name];
  });
  const z = p.calibrationA * score + p.calibrationB;
  const probability = 1 / (1 + Math.exp(Math.min(z, 700)));

  // FR-13: how far each input moved the score from that of an average visit in the thesis data.
  // Cortex is part of total grey matter, so the model gives the two opposite signs: shown apart they would mislead.
  // A filled-in value says nothing about this person, so it is never a reason.
  const reasons: [string, number][] = [["greyMatter", parts.cortexVolume! + parts.totalGrayVolume!]];
  for (const [name, v] of Object.entries(parts)) {
    if (name !== "cortexVolume" && name !== "totalGrayVolume" && !filledInputs.includes(name)) reasons.push([name === "male" ? "sex" : name, v]);
  }
  const topReasons = reasons
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 3)
    .map(([input, v]) => ({ input, direction: v > 0 ? ("raises" as const) : ("lowers" as const) }));

  return { probability, result: probability >= model.info.result.cutoff ? "signs" : "noClearSigns", topReasons, filledInputs };
}
