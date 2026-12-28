// "Both checks": one MRI check and one speech check of the same person, shown side by side.
// This is NOT late fusion: the two estimates are never averaged or combined into one number (FR-22),
// because no data set had both an MRI and a speech recording of the same people, so a combination was never tested.
// Instead a simple, cautious rule decides the next step: if either check found signs, see a doctor.

export type Outcome = "signs" | "noClearSigns" | "tooDifferent" | "notDone" | "processing" | "failed";
export type BothKind = "signs" | "noClearSigns" | "waiting" | "mriOnly";

export interface BothSummary {
  kind: BothKind;
  title: string;
  /** Short lines under the title, such as a disagreement */
  notes: string[];
}

export const BOTH_TEXT = {
  signs: "At least one check found signs worth showing to a doctor",
  noClearSigns: "Neither check found clear signs. See a doctor if you are worried",
  waiting: "The speech check is still listening",
  short: { signs: "Both checks: signs worth showing to a doctor", noClearSigns: "Both checks: no clear signs", waiting: "Both checks: being checked…", mriOnly: "Both checks: speech check not done" },
  notCombined: "The two results are shown side by side. They are never added up or averaged into one number, because the two checks learned from different people and were never tested together.",
  disagree: (found: "MRI" | "speech") =>
    `The checks disagree: the ${found} check found signs, the other did not. Each check can be wrong, so showing this to a doctor is the safe choice.`,
  speechNoResult: "The speech check gave no result for this recording, so only the MRI check counts.",
  speechFailed: "The speech check could not be done, so only the MRI check counts. You can record again.",
  speechNotDone: "The speech check has not been done yet, so only the MRI check counts.",
};
const MRI_ONLY_TITLE = { signs: "The MRI check found signs worth showing to a doctor", noClearSigns: "The MRI check found no clear signs. See a doctor if you are worried" };

/** The rule. `mri` is always a finished MRI result; `speech` is whatever the speech check reached. */
export function combine(mri: "signs" | "noClearSigns", speech: Outcome): BothSummary {
  if (speech === "processing") return { kind: "waiting", title: BOTH_TEXT.waiting, notes: [] };
  if (speech === "signs" || speech === "noClearSigns") {
    const notes = mri !== speech ? [BOTH_TEXT.disagree(mri === "signs" ? "MRI" : "speech")] : [];
    return { kind: mri === "signs" || speech === "signs" ? "signs" : "noClearSigns", title: mri === "signs" || speech === "signs" ? BOTH_TEXT.signs : BOTH_TEXT.noClearSigns, notes };
  }
  const note = speech === "tooDifferent" ? BOTH_TEXT.speechNoResult : speech === "failed" ? BOTH_TEXT.speechFailed : BOTH_TEXT.speechNotDone;
  return { kind: "mriOnly", title: MRI_ONLY_TITLE[mri], notes: [note] };
}

/** The next step follows the same rule: signs in either check means "see a doctor". */
export const bothNextStep = (s: BothSummary, mri: "signs" | "noClearSigns") =>
  s.kind === "signs" || (s.kind === "mriOnly" && mri === "signs")
    ? "Make an appointment with a doctor, such as a family doctor or a neurologist. Take this result and the MRI report with you."
    : "See a doctor if you are worried, or if memory problems are getting worse. The checks can miss signs.";
