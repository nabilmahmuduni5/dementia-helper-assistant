import type { CaseInfo, Check } from "./api.ts";

/** FR-30: the only two results the app ever shows. Never "you have" or "you do not have" dementia (FR-32). */
export const RESULT_TITLE = {
  signs: "We found some signs that are worth showing to a doctor",
  noClearSigns: "We found no clear signs",
} as const;
export const RESULT_SHORT = { signs: "Signs worth showing to a doctor", noClearSigns: "No clear signs" } as const;

/** The code with a hyphen that never breaks, so "C-0001" stays on one line */
const code = (c: CaseInfo) => c.code.replace("-", "\u2011");
export const whoText = (c: CaseInfo) =>
  c.forWhom === "me" ? "For you" : c.forWhom === "other" ? `${code(c)}, someone who agreed` : `${code(c)}, example with invented numbers`;
/** "34 in 100", or "less than 1 in 100" */
export const estimateText = (p: number) => (p < 0.005 ? "less than 1 in 100" : `${Math.round(p * 100)} in 100`);

/** "About 8 in 10" from 0.83 */
export const inTen = (share: number) => `about ${Math.round(share * 10)} in 10`;
export const oneIn = (share: number) => `about 1 in ${Math.round(1 / share)}`;

export type { Check };

export const TYPE_NAME = { mri: "MRI check", speech: "Speech check" } as const;
/** What a check in the list says about itself */
export const shortText = (c: { status: string; result: "signs" | "noClearSigns" | null }) =>
  c.status === "processing" ? "Being checked…" : c.status === "failed" ? "Could not be checked" : RESULT_SHORT[c.result!];
