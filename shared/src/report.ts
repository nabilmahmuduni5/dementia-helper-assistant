// Reads the MRI check's numbers from a report, so they need not be typed.
// Works on text: a FreeSurfer aseg.stats file, the text of a volume report PDF (volBrain, NeuroQuant, icobrain ...),
// or a CSV file. The browser extracts the text; the report itself is never uploaded.
// Every value comes with the line it was read from, so the user can compare it with the report.
import { readMriCsv } from "./csv.ts";
import { EMPTY_INPUTS, NUMBER_INPUTS, type MriInputs, type NumberKey } from "./mri.ts";

export interface FoundValue { key: keyof MriInputs; value: number | string; from: string; note?: string }
export interface ReportReading { values: MriInputs; found: FoundValue[]; problem?: string }

type VolumeKey = "intracranialVolume" | "cortexVolume" | "totalGrayVolume" | "whiteMatterVolume";
/** Words that name each volume, most specific first. Lines are matched in lower case, with symbols turned into spaces. */
const LABELS: [VolumeKey, string[]][] = [
  ["intracranialVolume", ["estimatedtotalintracranialvol", "estimated total intracranial", "total intracranial", "intracranial volume", "intracranial cavity", "intracranial", "etiv", "icv", "tiv"]],
  ["cortexVolume", ["cortexvol", "cortical gray matter", "cortical grey matter", "cortical gray", "cortical grey", "cortical gm", "cerebral cortex", "cortex volume", "cortex"]],
  ["totalGrayVolume", ["totalgrayvol", "total gray matter", "total grey matter", "gray matter", "grey matter"]],
  ["whiteMatterVolume", ["cerebralwhitemattervol", "corticalwhitemattervol", "cerebral white matter", "cortical white matter", "white matter"]],
];
/** Lines that look like a volume but are something else */
const SKIP = /hypointens|lesion|hyperintens|wmh|ventric|csf|percent|z.?score|percentile|normative|asymmetr|ratio/;

const clean = (line: string) => line.toLowerCase().replace(/[_\-()[\]:;,=|]/g, " ").replace(/\s+/g, " ").trim();
/** The first number in a piece of text, and the few characters after it (where a unit would be) */
const numberWithUnit = (s: string) => {
  const m = s.match(/(\d{1,3}(?:[ ,]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(.{0,12})/);
  return m ? { n: Number(m[1]!.replace(/[ ,]/g, "")), unit: m[2]! } : null;
};

/** The unit written after the number, or a guess from the size: reports use mm³, cm³ (= mL) or litres. */
function toMm3(key: NumberKey, raw: number, after: string): { value: number; note?: string } | null {
  const unit = after.slice(0, 12).toLowerCase();
  const range = NUMBER_INPUTS.find((i) => i.key === key)!;
  const plausible = (v: number) => v >= range.low / 3 && v <= range.high * 3;
  if (/mm\s*(3|\^3|³)|mm3/.test(unit)) return plausible(raw) ? { value: raw } : null;
  if (/cm\s*(3|\^3|³)|cc\b|ml\b/.test(unit)) return plausible(raw * 1000) ? { value: raw * 1000, note: "converted from cm³" } : null;
  if (/^\s*l\b|litre|liter/.test(unit)) return plausible(raw * 1e6) ? { value: raw * 1e6, note: "converted from litres" } : null;
  for (const [factor, note] of [[1, undefined], [1000, "read as cm³"], [1e6, "read as litres"]] as const) {
    if (plausible(raw * factor)) return { value: raw * factor, note };
  }
  return null;
}

/** FreeSurfer "# Measure" lines, by their exact short names. Left/right lines (lhCortexVol ...) and ratios are never taken. */
const MEASURES: Record<string, VolumeKey> = {
  eTIV: "intracranialVolume", CortexVol: "cortexVolume", TotalGrayVol: "totalGrayVolume",
  CerebralWhiteMatterVol: "whiteMatterVolume", CorticalWhiteMatterVol: "whiteMatterVolume",
};

function readAseg(text: string): ReportReading {
  const values: MriInputs = { ...EMPTY_INPUTS };
  const found: FoundValue[] = [];
  let left: { v: number; from: string } | null = null;
  let right: { v: number; from: string } | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(/^#\s*Measure\s+([^,]+),\s*([^,]+),\s*[^,]*,\s*([\d.]+)\s*,\s*mm\^3/);
    const key = m && MEASURES[m[2]!.trim()];
    if (m && key && !found.some((f) => f.key === key)) {
      values[key] = Math.round(Number(m[3]));
      found.push({ key, value: values[key]!, from: raw.trim().slice(0, 140) });
    }
    const row = raw.match(/^\s*\d+\s+\d+\s+\d+\s+([\d.]+)\s+(Left|Right)-Hippocampus\b/);
    if (row) {
      if (row[2] === "Left") left ??= { v: Number(row[1]), from: raw.trim() };
      else right ??= { v: Number(row[1]), from: raw.trim() };
    }
  }
  if (left && right) {
    values.hippocampalVolume = Math.round(left.v + right.v);
    found.push({ key: "hippocampalVolume", value: values.hippocampalVolume, from: `${left.from}  +  ${right.from}`, note: "left and right added up" });
  }
  const order = Object.keys(EMPTY_INPUTS);
  found.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  return { values, found };
}

function readText(text: string): ReportReading {
  const values: MriInputs = { ...EMPTY_INPUTS };
  const found: FoundValue[] = [];
  const set = (key: keyof MriInputs, value: number | string, from: string, note?: string) => {
    if (found.some((f) => f.key === key)) return;
    (values as unknown as Record<string, unknown>)[key] = value;
    found.push({ key, value, from: from.trim().slice(0, 140), note });
  };
  const lines = text.split(/\r?\n/);
  let left: { v: number; from: string; note?: string } | null = null;
  let right: { v: number; from: string; note?: string } | null = null;

  for (const raw of lines) {
    // "white matter (including lesions)" is all white matter, so the word "lesions" does not rule it out there
    const line = clean(raw).replace(/including lesions?/, "");
    if (!line) continue;

    // FreeSurfer aseg.stats table: Index SegId NVoxels Volume_mm3 StructName ...
    const aseg = raw.match(/^\s*\d+\s+\d+\s+\d+\s+([\d.]+)\s+(Left|Right)-Hippocampus\b/);
    if (aseg) {
      const v = Number(aseg[1]);
      if (aseg[2] === "Left") left ??= { v, from: raw };
      else right ??= { v, from: raw };
      continue;
    }

    // Hippocampus: a total, or left and right (each about half, so it is judged at twice its size)
    if (/hippocamp/.test(line) && !SKIP.test(line) && !/subfield|tail|head|body|fissure/.test(line)) {
      const total = /\btotal\b/.test(line);
      const side = total ? null : /left|\blh\b/.test(line) ? "left" : /right|\brh\b/.test(line) ? "right" : null;
      const after = total ? line.slice(line.search(/\btotal\b/) + 5) : line.slice(line.search(/hippocamp/)).replace(/^hippocamp\w*/, "");
      const got = numberWithUnit(after);
      const converted = got && toMm3("hippocampalVolume", side ? got.n * 2 : got.n, got.unit);
      if (got && converted) {
        const mm3 = side ? converted.value / 2 : converted.value;
        if (side === "left") left ??= { v: mm3, from: raw, note: converted.note };
        else if (side === "right") right ??= { v: mm3, from: raw, note: converted.note };
        else set("hippocampalVolume", Math.round(mm3), raw, converted.note);
      }
      continue;
    }

    // The four large volumes
    if (!SKIP.test(line)) {
      for (const [key, words] of LABELS) {
        const word = words.find((w) => line.includes(w));
        if (!word || found.some((f) => f.key === key)) continue;
        if (key === "totalGrayVolume" && /cortical|cortex|subcortical|cerebellar|cerebellum/.test(line)) continue;
        if (key === "cortexVolume" && /subcortical|cerebellar|cerebellum/.test(line)) continue;
        if (key === "whiteMatterVolume" && /cerebellum|cerebellar/.test(line)) continue;
        // In aseg.stats "# Measure" lines the number comes after the names; elsewhere right after the label
        const got = numberWithUnit(line.slice(line.indexOf(word) + word.length));
        if (!got) continue;
        const converted = toMm3(key, got.n, got.unit);
        if (converted) set(key, Math.round(converted.value), raw, converted.note);
        break;
      }
    }

    // Age and sex, when the report has them
    const age = raw.match(/\bage\b\s*[:=]?\s*(\d{2,3})\b/i);
    if (age && Number(age[1]) >= 18 && Number(age[1]) <= 120) set("age", Number(age[1]), raw);
    const sex = raw.match(/\b(?:sex|gender)\b\s*[:=]?\s*(female|male|f|m)\b/i);
    if (sex) set("sex", sex[1]!.toLowerCase().startsWith("f") ? "female" : "male", raw);
  }
  if (left && right && !found.some((f) => f.key === "hippocampalVolume")) {
    set("hippocampalVolume", Math.round(left.v + right.v), `${left.from.trim()}  +  ${right.from.trim()}`, ["left and right added up", left.note].filter(Boolean).join(", "));
  }
  // keep the order of the form
  const order = Object.keys(EMPTY_INPUTS);
  found.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  return { values, found };
}

/** Reads a report's text. `name` is the file name, to recognise CSV files. */
export function readMriReport(text: string, name = ""): ReportReading {
  if (!text.trim()) return { values: { ...EMPTY_INPUTS }, found: [], problem: "This file has no text we can read. It may be a scanned picture. Type the numbers instead." };
  if (/\.csv$/i.test(name)) {
    const r = readMriCsv(text);
    return { values: r.values, found: r.found.map((key) => ({ key, value: r.values[key] as number | string, from: "CSV file" })), problem: r.problem };
  }
  // A FreeSurfer stats file is read by its exact names; anything else by the words on each line
  const r = /^#\s*Measure\s/m.test(text) || /Left-Hippocampus/.test(text) ? readAseg(text) : readText(text);
  if (!r.found.some((f) => ["intracranialVolume", "cortexVolume", "totalGrayVolume", "whiteMatterVolume", "hippocampalVolume"].includes(f.key))) {
    return { ...r, problem: "We found no brain volumes in this report. A written report (\"mild atrophy\") has none. Ask the scan centre for a volume report, or type the numbers." };
  }
  return r;
}
