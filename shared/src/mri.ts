// The inputs of the MRI check (SRS section 6). The form and the server both use this file,
// so a value is judged the same way in the browser and on the server.

export type NumberKey = "intracranialVolume" | "cortexVolume" | "totalGrayVolume" | "whiteMatterVolume" | "hippocampalVolume" | "age" | "education";
export type Sex = "female" | "male";
export interface MriInputs extends Record<NumberKey, number | null> { apoeE4Count: 0 | 1 | 2 | null; sex: Sex | null }

export interface NumberInput {
  key: NumberKey;
  label: string;
  unit: string;
  group: "brain" | "person";
  required: boolean;
  /** Lowest, middle and highest value among the 1,852 visits the model learned from */
  low: number;
  middle: number;
  high: number;
  /** Values outside these are impossible and refused */
  limits: [number, number];
  hint: string;
}

const brain = (key: NumberKey, label: string, low: number, middle: number, high: number, hint: string): NumberInput =>
  ({ key, label, unit: "mm³", group: "brain", required: true, low, middle, high, limits: [1, 3_000_000], hint });

export const NUMBER_INPUTS: NumberInput[] = [
  brain("intracranialVolume", "Space inside the skull", 985_902, 1_474_255, 2_224_500, "Often called intracranial volume, ICV or eTIV."),
  brain("cortexVolume", "Cortex volume", 212_882, 405_931, 582_649, "The outer layer of the brain. Often called CortexVol."),
  brain("totalGrayVolume", "Total grey matter", 374_296, 549_470, 762_363, "Often called TotalGrayVol."),
  brain("whiteMatterVolume", "White matter", 253_829, 424_229, 963_574, "Often called cerebral or cortical white matter volume."),
  brain("hippocampalVolume", "Hippocampus, left and right together", 2_618, 7_487, 11_162, "A small area that helps memory. Add the left and right numbers."),
  { key: "age", label: "Age at the time of the scan", unit: "years", group: "person", required: false, low: 42.7, middle: 70.3, high: 97.1, limits: [18, 120], hint: "Leave empty if you don't know." },
  { key: "education", label: "Years in school and study", unit: "years", group: "person", required: false, low: 7, middle: 16, high: 23, limits: [0, 40], hint: "All years together, for example 12 for school and 4 for university. Leave empty if you don't know." },
];
export const BRAIN_KEYS = NUMBER_INPUTS.filter((i) => i.group === "brain").map((i) => i.key);
export const ALL_KEYS = [...NUMBER_INPUTS.map((i) => i.key), "apoeE4Count", "sex"] as const;

export const EMPTY_INPUTS: MriInputs = {
  intracranialVolume: null, cortexVolume: null, totalGrayVolume: null, whiteMatterVolume: null, hippocampalVolume: null,
  age: null, education: null, apoeE4Count: null, sex: null,
};
/** FR-09: invented values, close to the middle of the thesis data. They belong to nobody. */
export const EXAMPLE_INPUTS: MriInputs = {
  intracranialVolume: 1_510_000, cortexVolume: 395_000, totalGrayVolume: 540_000, whiteMatterVolume: 432_000, hippocampalVolume: 6_400,
  age: 74, education: 14, apoeE4Count: 1, sex: "female",
};

export const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

export interface Judgement {
  /** Refused: the check cannot run until these are fixed */
  errors: Partial<Record<keyof MriInputs, string>>;
  /** Allowed, but the model has never seen such a value */
  warnings: Partial<Record<NumberKey, string>>;
}

/** FR-11: refuses impossible values and warns about values outside the thesis data. */
export function judge(v: MriInputs): Judgement {
  const errors: Judgement["errors"] = {};
  const warnings: Judgement["warnings"] = {};
  for (const i of NUMBER_INPUTS) {
    const x = v[i.key];
    if (x === null) {
      if (i.required) errors[i.key] = "Enter this number from the report.";
      continue;
    }
    if (!Number.isFinite(x)) errors[i.key] = "Enter a number.";
    else if (x <= 0 && i.group === "brain") errors[i.key] = "A volume must be larger than 0.";
    else if (x < i.limits[0] || x > i.limits[1]) errors[i.key] = `Enter a number between ${fmt(i.limits[0])} and ${fmt(i.limits[1])}.`;
    else if (x < i.low || x > i.high)
      warnings[i.key] = `This is outside what the check learned from (${fmt(i.low)} to ${fmt(i.high)} ${i.unit}). Check the number. The result may be less reliable.`;
  }
  const icv = v.intracranialVolume;
  if (icv !== null && !errors.intracranialVolume) {
    for (const k of BRAIN_KEYS) {
      const x = v[k];
      if (k !== "intracranialVolume" && x !== null && !errors[k] && x >= icv) {
        errors[k] = "This cannot be larger than the space inside the skull. Check both numbers.";
        delete warnings[k];
      }
    }
  }
  const { cortexVolume: cx, totalGrayVolume: gm } = v;
  if (cx !== null && gm !== null && !errors.cortexVolume && !errors.totalGrayVolume && cx > gm) {
    errors.cortexVolume = "The cortex is part of the grey matter, so it cannot be larger. Check both numbers.";
  }
  if (v.apoeE4Count !== null && ![0, 1, 2].includes(v.apoeE4Count)) errors.apoeE4Count = "Choose 0, 1, 2 or \"I don't know\".";
  if (v.sex !== "female" && v.sex !== "male") errors.sex = "Choose one.";
  return { errors, warnings };
}

/** Labels for the reasons the server gives. Cortex and grey matter count as one, because they overlap. */
export const REASON_LABELS: Record<string, string> = {
  greyMatter: "Grey matter (cortex and total)",
  intracranialVolume: "Space inside the skull",
  whiteMatterVolume: "White matter",
  hippocampalVolume: "Hippocampus",
  age: "Age",
  education: "Years in school and study",
  apoeE4Count: "APOE-ε4 gene copies",
  sex: "Sex",
};
export const INPUT_LABELS: Record<string, string> = {
  ...Object.fromEntries(NUMBER_INPUTS.map((i) => [i.key, i.label])),
  apoeE4Count: "APOE-ε4 gene copies",
  sex: "Sex",
};
