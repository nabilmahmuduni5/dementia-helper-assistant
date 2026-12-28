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

// Lines from the public volBrain AssemblyNet example report (anonymous subject "job123456"), published by the volBrain team at LaBRI
const VOLBRAIN_ASSEMBLYNET = `Sex: Male
Age: 35.0
Tissue Volume (cm3/ %)
White Matter (WM) 553.03 / 34.265 [31.670, 35.784]
Grey Matter (GM) 854.66 / 52.954 [51.837, 55.267]
Subcortical GM 53.38 / 3.307 [3.012, 3.474]
Cortical GM 668.01 / 41.389 [40.656, 43.873]
Cerebellar GM 133.27 / 8.257 [7.148, 8.916]
Cerebro Spinal Fluid (CSF) 186.10 / 11.531 [9.013, 14.206]
Brain (WM+GM) 1407.68 / 87.219 [84.551, 89.655]
Intracranial Cavity (IC) 1613.97 / 100.000 [100.000, 100.000]
Subcortical Total Right Left Asymmetry
(cm3/ %) (cm3/ %) (cm3/ %) (%)
Hippocampus 9.03 / 0.560 4.57 / 0.283 4.46 / 0.276 2.5469`;

// The public CSIRO example: head-size-adjusted volumes in a column table, with no intracranial volume
const CSIRO = `AGE: 73.18
GM volume (mL) Vs Age
Hippocampus volume (mL) Vs Age
Gray Matter Hippocampus Lateral Ventricles
Volume (mL)* 525.0 6.0 80.1
normal range [533.6 - 632.2] [6.1 - 8.3] [14.4 - 60.2]`;

// FreeSurfer 6.0 order, with the values of the public ABIDE subject 0050604 (G-Node GIN): left and right lines come first
const ASEG6 = `# Measure BrainSeg, BrainSegVol, Brain Segmentation Volume, 1074810.000000, mm^3
# Measure lhCortex, lhCortexVol, Left hemisphere cortical gray matter volume, 245677.0, mm^3
# Measure rhCortex, rhCortexVol, Right hemisphere cortical gray matter volume, 238601.0, mm^3
# Measure Cortex, CortexVol, Total cortical gray matter volume, 484279.0, mm^3
# Measure lhCerebralWhiteMatter, lhCerebralWhiteMatterVol, Left hemisphere cerebral white matter volume, 190150.0, mm^3
# Measure rhCerebralWhiteMatter, rhCerebralWhiteMatterVol, Right hemisphere cerebral white matter volume, 187582.0, mm^3
# Measure CerebralWhiteMatter, CerebralWhiteMatterVol, Total cerebral white matter volume, 377732.0, mm^3
# Measure SubCortGray, SubCortGrayVol, Subcortical gray matter volume, 59740.000000, mm^3
# Measure TotalGray, TotalGrayVol, Total gray matter volume, 660582.0, mm^3
# Measure MaskVol, MaskVol, Mask Volume, 1485429.000000, mm^3
# Measure BrainSegVol-to-eTIV, BrainSegVol-to-eTIV, Ratio of BrainSegVol to eTIV, 0.759, unitless
# Measure EstimatedTotalIntraCranialVol, eTIV, Estimated Total Intracranial Volume, 1415313.0, mm^3
# ColHeaders  Index SegId NVoxels Volume_mm3 StructName normMean normStdDev normMin normMax normRange
  2   5     243      242.6  Left-Inf-Lat-Vent                22.8      9.2      5.0     54.0     49.0
 12  17    4487     4300.0  Left-Hippocampus                 64.4150   7.5428  23.0000  94.0000  71.0000
 27  53    4509     4363.2  Right-Hippocampus                65.3129   7.5560  21.0000  95.0000  74.0000`;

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

  it("takes FreeSurfer's totals, never the left or right half, a ratio or the mask", () => {
    const r = get(ASEG6, "aseg.stats");
    expect(r.values).toMatchObject({ intracranialVolume: 1415313, cortexVolume: 484279, totalGrayVolume: 660582, whiteMatterVolume: 377732, hippocampalVolume: 8663 });
  });

  it("reads the public volBrain AssemblyNet example, telling cortical from subcortical and cerebellar grey matter", () => {
    const r = get(VOLBRAIN_ASSEMBLYNET);
    expect(r.values).toMatchObject({ intracranialVolume: 1613970, cortexVolume: 668010, totalGrayVolume: 854660, whiteMatterVolume: 553030, hippocampalVolume: 9030, age: 35, sex: "male" });
  });

  it("reads the public volBrain DeepLesionBrain example, where white matter includes lesions", () => {
    const r = get(`Patient ID Sex Age Report Date
job0000 Male 35 15-Oct-2021
Tissues Absolute vol. (cm3) Normalized vol. (%)
Intracranial Cavity (IC) 1424.87 100.00
White matter (including lesions) 571.52 40.11 [33.19 - 45.39]
Grey matter 699.11 49.06 [43.52 - 54.78]
Cerebrospinal fluid 154.23 10.82 [ 6.26 - 16.86]
Total Lesions 55 8.2356 0.5780 1.4410`);
    expect(r.values).toMatchObject({ intracranialVolume: 1424870, whiteMatterVolume: 571520, totalGrayVolume: 699110, cortexVolume: null, hippocampalVolume: null });
  });

  it("finds no usable volumes in the CSIRO example, whose numbers sit on another line than their names", () => {
    expect(get(CSIRO).problem).toContain("no brain volumes");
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
