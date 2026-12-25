// FR-24 and FR-25: the four thesis studies in plain words. All numbers are from the thesis tables.
import type { Bar } from "../components/BarChart.tsx";

export type Outcome = "Worked" | "Did not work" | "Partly" | "No clear gain";
export interface Chart { title: string; bars: Bar[]; min: number; max: number; minLabel: string; maxLabel: string; digits?: number; reference?: { value: number; label: string } }
export interface Study { id: string; number: number; question: string; outcome: Outcome; how: string; found: string; charts: Chart[]; forTheApp: string }

const AUC = { min: 0.5, max: 1, minLabel: "0.5 = guessing", maxLabel: "1 = perfect", digits: 3 };

export const LEAKAGE: Chart = {
  title: "Share of each group recognised (balanced accuracy)",
  min: 0, max: 1, minLabel: "0", maxLabel: "1 = all right",
  bars: [
    { label: "With both mistakes", value: 1.0 },
    { label: "Answer taken out", value: 0.541 },
    { label: "Answer out, and only new patients in the test", value: 0.343 },
  ],
  reference: { value: 0.25, label: "pure guessing between the four groups (0.25)" },
};

export const STUDIES: Study[] = [
  {
    id: "alzheimers",
    number: 1,
    question: "Can a computer spot Alzheimer's disease in brain scan numbers and in speech?",
    outcome: "Worked",
    how: "Seven models learned from brain volumes of 930 people, and five from recordings of 166 people describing a picture. Each was tested on people it had never seen.",
    found: "Yes, well above guessing. The simplest model, a logistic regression, did best with the brain scan numbers. None of five neural networks beat it. For speech, the WavLM model did best.",
    charts: [{
      title: "How well each model told Alzheimer's disease apart from healthy ageing (AUC)",
      ...AUC,
      bars: [
        { label: "Brain scan: logistic regression", value: 0.911, kind: "simple" },
        { label: "Brain scan: best neural network", value: 0.897, kind: "complex" },
        { label: "Speech: WavLM", value: 0.871, kind: "complex" },
        { label: "Speech: written words only", value: 0.786, kind: "complex" },
      ],
    }],
    forTheApp: "The app uses the brain scan logistic regression for the MRI check and the WavLM model for the speech check. Even the best speech model was wrong for about 1 in 5 people.",
  },
  {
    id: "ftd",
    number: 2,
    question: "Can a computer recognise frontotemporal dementia without ever seeing someone who has it?",
    outcome: "Did not work",
    how: "Frontotemporal dementia (FTD) is rarer, so there is little data. A model learned from brain-wave recordings (EEG) of 65 people with Alzheimer's disease or without dementia, plus a written description of FTD. It was then tested on 23 people with FTD.",
    found: "No. It recognised only 8 in 100 people with FTD. A shuffled, meaningless description of FTD worked just as well as the real one, so the medical knowledge did not help.",
    charts: [
      {
        title: "People with FTD that the model recognised",
        min: 0, max: 1, minLabel: "0", maxLabel: "all of them",
        bars: [{ label: "Recognised as FTD", value: 0.083, shown: "8 in 100" }],
      },
      {
        title: "Telling FTD apart from the others (AUC), with the real and with shuffled descriptions",
        ...AUC,
        bars: [
          { label: "Real description of FTD", value: 0.670 },
          { label: "Shuffled descriptions (average of 50)", value: 0.686 },
        ],
      },
    ],
    forTheApp: "This is why the app does not look for FTD or any other kind of dementia.",
  },
  {
    id: "groups",
    number: 3,
    question: "Can a computer find groups of patients without being told who is ill?",
    outcome: "Partly",
    how: "A new method (RAC3) sorted the 930 people into two groups, giving more weight to the more reliable kinds of data. The groups were then compared with the real diagnoses.",
    found: "With normal data, the new method was not better than a simple one. When one kind of data was deliberately damaged, the new method held up much better, because it gave that data less weight.",
    charts: [
      {
        title: "How well the groups matched the diagnoses, with normal data (ARI)",
        min: 0, max: 0.3, minLabel: "0 = random", maxLabel: "0.3",
        bars: [
          { label: "New method", value: 0.159, kind: "complex", shown: "0.16" },
          { label: "Simple method (K-means)", value: 0.184, kind: "simple", shown: "0.18" },
        ],
      },
      {
        title: "The same, when the risk data was badly damaged (ARI)",
        min: 0, max: 0.3, minLabel: "0 = random", maxLabel: "0.3",
        bars: [
          { label: "New method", value: 0.236, kind: "complex", shown: "0.24" },
          { label: "Best earlier method (SNF)", value: 0.066, kind: "complex", shown: "0.07" },
        ],
      },
    ],
    forTheApp: "The app does not use grouping. The matches were weak (1 would be perfect), so groups found this way cannot replace a diagnosis.",
  },
  {
    id: "combining",
    number: 4,
    question: "Does combining several models beat the best single model?",
    outcome: "No clear gain",
    how: "The predictions of all models from study 1 were combined in three ways and compared with the best single model, on the same people.",
    found: "For the brain scan numbers, combining was slightly worse. For speech it was slightly better, but the difference was small enough to be chance.",
    charts: [{
      title: "Best single model against the best combination (AUC)",
      ...AUC,
      bars: [
        { label: "Brain scan: best single model", value: 0.910 },
        { label: "Brain scan: combination", value: 0.905 },
        { label: "Speech: best single model", value: 0.858 },
        { label: "Speech: combination (could be chance)", value: 0.874 },
      ],
    }],
    forTheApp: "The app uses one model for each check and never combines them. The MRI and speech models also learned from different people, so a combined score was never tested.",
  },
];
