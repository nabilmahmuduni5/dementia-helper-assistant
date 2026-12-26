// FR-30, FR-31, FR-21 and FR-32: every word the app says about a result, in one place.
// The result screen and the PDF report both use this file, so they always say the same.

export type ResultKind = "signs" | "noClearSigns";
export type CheckKind = "mri" | "speech";

/** FR-30: the only two results the app ever shows */
export const RESULT_TITLE: Record<ResultKind, string> = {
  signs: "We found some signs that are worth showing to a doctor",
  noClearSigns: "We found no clear signs. See a doctor if you are worried",
};
export const RESULT_SHORT: Record<ResultKind, string> = { signs: "Signs worth showing to a doctor", noClearSigns: "No clear signs" };
/** No result: the speech recording is too different from the training recordings (the "too different" check) */
export const TOO_DIFFERENT = {
  title: "We could not give a result for this recording",
  short: "No result: recording too different",
  why: "This recording is too different from the recordings the speech check learned from. This can happen because of age, accent, the microphone or the room. A result would not be reliable, so we give none.",
  next: "If you are worried about memory, see a doctor. You can also try the MRI check, or record again in a quiet room, close to the microphone.",
};
export const CHECK_NAME: Record<CheckKind, string> = { mri: "MRI check", speech: "Speech check" };

/** FR-31: the next step, shown with every result */
export function nextStep(result: ResultKind, kind: CheckKind): string {
  return result === "signs"
    ? `Make an appointment with a doctor, such as a family doctor or a neurologist. Take this result${kind === "mri" ? " and the MRI report" : ""} with you.`
    : "See a doctor if you are worried, or if memory problems are getting worse. The check can miss signs.";
}
export const NEXT_STEP_TITLE = "What to do next";
export const URGENT = "If someone is suddenly confused, get medical help at once.";

/** How well a model did in the thesis tests, on people it had not seen */
export interface Performance { people: number; foundSignsInAD: number; foundSignsInCN: number; wrong: number; cutoff: number; version: string }

const inTen = (share: number) => `about ${Math.round(share * 10)} in 10`;
const oneIn = (share: number) => `about 1 in ${Math.round(1 / share)}`;

/** FR-21: "This is not a diagnosis", how often the model was wrong, and the model version */
export const NOT_A_DIAGNOSIS = "This is not a diagnosis";
export function diagnosisNote(result: ResultKind): string {
  return result === "signs"
    ? "Many things besides dementia can cause such signs, and the check can be wrong."
    : "Only a doctor can find out what causes memory problems.";
}
export function performanceText(p: Performance, kind: CheckKind): string {
  return `In the thesis tests on ${p.people.toLocaleString("en-US")} people it had not ${kind === "speech" ? "heard" : "seen"}, `
    + `it was wrong for ${oneIn(p.wrong)} people. It found signs in ${inTen(p.foundSignsInAD)} people with Alzheimer's disease, `
    + `and wrongly found signs in ${oneIn(p.foundSignsInCN)} people without it.`;
}
/** FR-22: results of different checks are never combined */
export const SEPARATE = (kind: CheckKind) => `This result comes from the ${CHECK_NAME[kind].replace("Speech", "speech")} alone. The app never combines the results of different checks.`;

/** "34 in 100", or "less than 1 in 100" */
export const estimateText = (p: number) => (p < 0.005 ? "less than 1 in 100" : `${Math.round(p * 100)} in 100`);

/** FR-32: text that must never appear. Used by the automatic tests. */
export function breaksWordingRule(text: string): boolean {
  return /\byou (do not |don't )?have\b[^.]*\bdementia\b|\bdementia\b[^.]*\byou (do not |don't )?have\b/i.test(text);
}
