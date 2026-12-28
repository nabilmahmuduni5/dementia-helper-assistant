// Reading the MRI check's numbers from a report. The sample texts copy the layout of real reports, with invented numbers.
import { describe, expect, it } from "vitest";
import { readMriReport } from "@app/shared";

const ASEG = `# Title Segmentation Statistics
# Measure BrainSeg, BrainSegVol, Brain Segmentation Volume, 1145678.000000, mm^3
# Measure Cortex, CortexVol, Total cortical gray matter volume, 452311.481623, mm^3
# Measure CerebralWhiteMatter, CerebralWhiteMatterVol, Total cerebral white matter volume, 441200.250000, mm^3
# Measure TotalGray, TotalGrayVol, Total gray matter volume, 601234.481623, mm^3
# Measure EstimatedTotalIntraCranialVol, eTIV, Estimated Total Intracranial Volume, 1563456.789000, mm^3
# ColHeaders  Index SegId NVoxels Volume_mm3 StructName normMean normStdDev normMin normMax normRange
  1   4     7341     7341.2  Left-Lateral-Ventricle       35.3     11.2     11.0    86.0    75.0
 12  17     3720     3720.4  Left-Hippocampus             76.1      9.9     29.0   109.0    80.0
 27  53     3801     3801.3  Right-Hippocampus            76.7     10.0     34.0   113.0    79.0
 31  77     1205     1205.6  WM-hypointensities           88.0     12.0     55.0   122.0    67.0`;

const VOLBRAIN = `volBrain 1.0 Volumetry report
Patient: anonymous   Sex: Female   Age: 71
Tissue        Volume cm3      Volume %
White matter (WM)   433.12 cm3   30.12 %
Grey matter (GM)    590.40 cm3   41.05 %
Cerebrospinal fluid (CSF)   414.70 cm3   28.83 %
Intracranial Cavity (IC)   1438.22 cm3   100.00 %
Cerebrum   Total 1001.3 cm3
Hippocampus  Total 7.21 cm3  Right 3.66 cm3  Left 3.55 cm3`;

const NEUROQUANT = `NeuroQuant Age-Related Atrophy Report
Age: 68  Sex: M
Brain Structure   Volume (cm3)   % of ICV   Normative Percentile
Hippocampi   6.82   0.45   12
Cortical Gray Matter   418.6   27.9   30
Cerebral White Matter   455.2   30.3   55
Intracranial Volume   1501.4   100   -`;

const RADIOLOGY = `MRI BRAIN WITHOUT CONTRAST
Findings: mild generalized cerebral volume loss. Mild bilateral hippocampal atrophy. No acute infarct.
Impression: findings may be related to age.`;

const get = (text: string, name = "") => {
  const r = readMriReport(text, name);
  return { ...r, by: Object.fromEntries(r.found.map((f) => [f.key, f])) };
};

describe("reading numbers from a report", () => {
  it("reads a FreeSurfer aseg.stats file exactly, adding left and right hippocampus", () => {
    const r = get(ASEG, "aseg.stats");
    expect(r.values).toMatchObject({ intracranialVolume: 1563457, cortexVolume: 452311, totalGrayVolume: 601234, whiteMatterVolume: 441200, hippocampalVolume: 7522 });
    expect(r.by.hippocampalVolume?.note).toContain("added");
    expect(r.by.intracranialVolume?.from).toContain("eTIV");
    expect(r.problem).toBeUndefined();
  });

  it("reads a volume report in cm³, with age and sex, and converts to mm³", () => {
    const r = get(VOLBRAIN);
    expect(r.values).toMatchObject({ intracranialVolume: 1438220, totalGrayVolume: 590400, whiteMatterVolume: 433120, hippocampalVolume: 7210, age: 71, sex: "female" });
    expect(r.by.whiteMatterVolume?.note).toContain("cm³");
    expect(r.values.cortexVolume).toBeNull(); // not in this report: the user types it
  });

  it("guesses cm³ from the size when the unit is only in the table header", () => {
    const r = get(NEUROQUANT);
    expect(r.values).toMatchObject({ hippocampalVolume: 6820, cortexVolume: 418600, whiteMatterVolume: 455200, intracranialVolume: 1501400, age: 68, sex: "male" });
    expect(r.values.totalGrayVolume).toBeNull(); // "cortical gray matter" is not all grey matter
  });

  it("never takes ventricles, lesions or percentages as a volume", () => {
    const r = get(ASEG);
    expect(r.found.map((f) => f.from).join()).not.toMatch(/Ventricle|hypointensities/);
  });

  it("says so when a written report has no volumes, or a PDF has no text", () => {
    expect(get(RADIOLOGY).problem).toContain("no brain volumes");
    expect(get("   ").problem).toContain("no text");
  });

  it("still reads CSV files", () => {
    expect(get("eTIV,1600000\nCortexVol,410000\nTotalGrayVol,560000", "my.csv").values.intracranialVolume).toBe(1_600_000);
  });
});
