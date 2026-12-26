// FR-26: what the model pages say about each model. Numbers of each version come from its model file.

export interface ModelVersion {
  version: string;
  trainedOn: string;
  /** People the model learned from */
  people: number;
  /** For the MRI model: visits, because a person could have several scans */
  visits?: number;
  adShare: number;
  auc: number;
  cutoff: number;
  foundSignsInAD: number;
  foundSignsInCN: number;
  wrong: number;
  active: boolean;
}
export interface ModelList { type: "mri" | "speech"; running: boolean; versions: ModelVersion[] }

export const MODEL_TEXT = {
  mri: {
    name: "MRI model",
    what: "Looks for signs of Alzheimer's disease in numbers from a brain scan report, together with age, years in school, APOE-ε4 gene copies and sex.",
    how: "A logistic regression: each number is weighed, the weights are added up, and the sum becomes an estimate between 0 and 100. It is one of the simplest kinds of model. In the thesis it did better than five neural networks.",
    data: "1,852 visits of 930 people from OASIS-3, a large brain-scan study in the United States. About 2 in 10 visits were of people with Alzheimer's disease; the rest were of people without memory problems. The table of brain volumes was shared by a third party.",
    limits: [
      "It only tells Alzheimer's disease apart from healthy ageing. It knows nothing of other kinds of dementia or other illnesses.",
      "It was never tested on patients from another hospital or another country.",
      "Most people in OASIS-3 are older, white Americans. It may work less well for other people.",
      "It needs brain volumes measured by programs such as FreeSurfer. It cannot read scan pictures.",
      "In the thesis data, 2 in 10 visits were Alzheimer's disease. Among people in general it is much rarer, so its estimates are often too high.",
    ],
  },
  speech: {
    name: "Speech model",
    what: "Looks for signs of Alzheimer's disease in the sound of a person's voice while they describe a picture in English.",
    how: "WavLM, a large speech model by Microsoft, turns each 20 seconds of sound into 768 numbers. A logistic regression then weighs these numbers into an estimate between 0 and 100. It listens to how a person speaks, not to the meaning of the words. Before it gives a result, it checks that the recording is close enough to the ones it learned from; if not, it gives no result. That limit was measured on ADReSSo speakers it had not heard.",
    data: "Recordings of 166 English speakers from ADReSSo 2021, a research challenge. About half had Alzheimer's disease. They all described the same picture, the \"Cookie Theft\" picture.",
    limits: [
      "It learned from only 166 people, so its numbers are uncertain.",
      "It only works in English, and it learned from people describing a different picture from the one in this app.",
      "It only tells Alzheimer's disease apart from healthy ageing.",
      "A noisy room, a poor microphone or a cold can change the result.",
      "It cannot say which part of the speech mattered.",
    ],
    /** Shown when the speech service is not running on this server */
    thesis: { people: 166, auc: 0.871, accuracy: 0.783 },
  },
} as const;
