import type { CaseInfo } from "./api.ts";
export { CHECK_NAME as TYPE_NAME, estimateText, RESULT_SHORT, RESULT_TITLE } from "@app/shared";
import { RESULT_SHORT, TOO_DIFFERENT } from "@app/shared";

/** The code with a hyphen that never breaks, so "C-0001" stays on one line */
const code = (c: CaseInfo) => c.code.replace("-", "\u2011");
export const whoText = (c: CaseInfo) =>
  c.forWhom === "me" ? "For you" : c.forWhom === "other" ? `${code(c)}, someone who agreed` : `${code(c)}, example with invented numbers`;

/** What a check in the list says about itself */
export const shortText = (c: { status: string; result: "signs" | "noClearSigns" | "tooDifferent" | null }) =>
  c.status === "processing" ? "Being checked…" : c.status === "failed" ? "Could not be checked"
    : c.result === "tooDifferent" ? TOO_DIFFERENT.short : RESULT_SHORT[c.result!];
