// FR-15: fills the MRI form from a CSV file. Two shapes are read:
//   one header row and one value row, or two columns: name, value.
// Names may be ours (intracranialVolume) or common FreeSurfer names (eTIV, CortexVol, Left-Hippocampus ...).
import { EMPTY_INPUTS, type MriInputs } from "./mri.ts";

const NAMES: Record<string, keyof MriInputs> = {
  intracranialvolume: "intracranialVolume", icv: "intracranialVolume", etiv: "intracranialVolume", estimatedtotalintracranialvol: "intracranialVolume",
  intracranialvol: "intracranialVolume",
  cortexvolume: "cortexVolume", cortexvol: "cortexVolume",
  totalgrayvolume: "totalGrayVolume", totalgrayvol: "totalGrayVolume", totalgreyvolume: "totalGrayVolume",
  whitemattervolume: "whiteMatterVolume", corticalwhitemattervol: "whiteMatterVolume", cerebralwhitemattervol: "whiteMatterVolume",
  hippocampalvolume: "hippocampalVolume", totalhippocampusvolume: "hippocampalVolume", hippocampus: "hippocampalVolume",
  age: "age", education: "education", educ: "education",
  apoee4count: "apoeE4Count", apoe4: "apoeE4Count",
  sex: "sex", gender: "sex", mf: "sex",
};
const LEFT_HIPPO = "lefthippocampus";
const RIGHT_HIPPO = "righthippocampus";
const clean = (s: string) => s.trim().replace(/^"|"$/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

function cells(line: string) {
  const sep = line.includes(";") && !line.includes(",") ? ";" : line.includes("\t") && !line.includes(",") ? "\t" : ",";
  return line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
}

export interface CsvResult { values: MriInputs; found: (keyof MriInputs)[]; problem?: string }

export function readMriCsv(text: string): CsvResult {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { values: { ...EMPTY_INPUTS }, found: [], problem: "The file is empty." };
  let pairs: [string, string][] = [];
  const first = cells(lines[0]!);
  const twoColumns = lines.every((l) => cells(l).length === 2) && lines.length > 2;
  if (twoColumns) pairs = lines.map((l) => cells(l) as [string, string]);
  else if (lines.length >= 2) {
    const second = cells(lines[1]!);
    pairs = first.map((h, i) => [h, second[i] ?? ""]);
  } else return { values: { ...EMPTY_INPUTS }, found: [], problem: "The file needs a row of names and a row of numbers." };

  const values: MriInputs = { ...EMPTY_INPUTS };
  const found = new Set<keyof MriInputs>();
  let left: number | null = null;
  let right: number | null = null;
  for (const [rawName, rawValue] of pairs) {
    const name = clean(rawName);
    const value = rawValue.trim();
    const num = Number(value.replace(/,/g, ""));
    if (name === LEFT_HIPPO && Number.isFinite(num)) left = num;
    if (name === RIGHT_HIPPO && Number.isFinite(num)) right = num;
    const key = NAMES[name];
    if (!key || value === "") continue;
    if (key === "sex") {
      const s = value.toLowerCase();
      if (s.startsWith("f")) values.sex = "female";
      else if (s.startsWith("m")) values.sex = "male";
      else continue;
    } else if (key === "apoeE4Count") {
      if (![0, 1, 2].includes(num)) continue;
      values.apoeE4Count = num as 0 | 1 | 2;
    } else {
      if (!Number.isFinite(num)) continue;
      values[key] = num;
    }
    found.add(key);
  }
  if (values.hippocampalVolume === null && left !== null && right !== null) {
    values.hippocampalVolume = left + right;
    found.add("hippocampalVolume");
  }
  if (!found.size) return { values, found: [], problem: "No known names were found in the file. Use the example file as a pattern." };
  return { values, found: [...found] };
}
