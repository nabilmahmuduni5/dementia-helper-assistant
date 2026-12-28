// FR-23: a one-page PDF to take to the doctor. It uses the same words as the result screen (shared/src/results.ts).
import PDFDocument from "pdfkit";
import {
  CHECK_NAME, diagnosisNote, estimateText, fmt, INPUT_LABELS, NEXT_STEP_TITLE, nextStep, NOT_A_DIAGNOSIS, NUMBER_INPUTS,
  performanceText, REASON_LABELS, RESULT_TITLE, SEPARATE, URGENT, BOTH_TEXT, bothNextStep, TOO_DIFFERENT,
  type BothSummary, type CheckKind, type MriInputs, type Performance, type ResultKind,
} from "@app/shared";

export interface ReportCheck {
  type: CheckKind;
  createdAt: Date;
  result: ResultKind;
  probability: number;
  modelVersion: string;
  inputs: Record<string, unknown>;
  filledInputs: string[];
  warnings: string[];
  topReasons: { input: string; direction: "raises" | "lowers" }[];
  case: { code: string; forWhom: "me" | "other" | "example" };
}
export interface ReportAbout extends Performance { auc: number; method: string; trainedOn: string }

export interface ReportSection { heading: string; lines: string[]; rows?: [string, string][] }
export interface ReportContent { title: string; meta: string[]; result: string; sections: ReportSection[]; footer: string }

const date = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const lowerFirst = (t: string) => (/^[A-Z][a-z]/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);
const WHO = { me: "the account holder", other: "someone who agreed to the check", example: "an example with invented numbers that belong to nobody" };

/** What the report says, as plain text. Kept apart from the drawing so that the tests can read it. */
export function reportContent(c: ReportCheck, a: ReportAbout): ReportContent {
  const mri = c.type === "mri";
  const details: ReportSection = { heading: "Details", lines: [`The check's estimate: ${estimateText(c.probability)}. Estimates of ${Math.round(a.cutoff * 100)} in 100 or more count as signs.`] };
  if (mri) {
    const v = c.inputs as unknown as MriInputs;
    details.rows = [
      ...NUMBER_INPUTS.map((i): [string, string] => [i.label, v[i.key] === null ? "Not given" : `${fmt(v[i.key]!)} ${i.unit}`]),
      ["APOE-e4 gene copies", v.apoeE4Count === null ? "Not given" : String(v.apoeE4Count)],
      ["Sex", v.sex === "female" ? "Female" : "Male"],
    ];
    details.lines.push(`What moved the estimate most: ${c.topReasons.map((r) => `${lowerFirst(REASON_LABELS[r.input] ?? r.input)} (${r.direction === "raises" ? "towards" : "away from"} signs)`).join(", ")}.`);
    if (c.filledInputs.length) details.lines.push(`Not given, so the middle value of the training data was used: ${c.filledInputs.map((k) => INPUT_LABELS[k]).join(", ")}.`);
    if (c.warnings.length) details.lines.push(`Outside the training data, so less reliable: ${c.warnings.map((k) => INPUT_LABELS[k]).join(", ")}.`);
  } else {
    const s = c.inputs as { seconds: number; speechSeconds: number };
    details.lines.push(`Recording: ${clock(s.seconds)} long, with about ${clock(s.speechSeconds)} of speech. It was deleted as soon as the result was ready.`);
  }
  return {
    title: `Result of a${mri ? "n" : ""} ${CHECK_NAME[c.type].replace("Speech", "speech")}`,
    meta: [`Date of the check: ${date(c.createdAt)}`, `Person: ${c.case.code}, ${WHO[c.case.forWhom]}`, "Name (written by hand): ______________________________"],
    result: RESULT_TITLE[c.result],
    sections: [
      { heading: NEXT_STEP_TITLE, lines: [nextStep(c.result, c.type), URGENT] },
      { heading: NOT_A_DIAGNOSIS, lines: [`${diagnosisNote(c.result)} ${performanceText(a, c.type)}`] },
      details,
      {
        heading: "For the doctor",
        lines: [
          `${a.method}. ${a.trainedOn} Area under the ROC curve on unseen people: ${a.auc.toFixed(3)}. It compares Alzheimer's disease with cognitively normal people only, and was not tested in another hospital.`,
          `${SEPARATE(c.type)} Model version: ${c.modelVersion}.`,
        ],
      },
    ],
    footer: "Made by the Dementia Helper Assistant, a student thesis project. It is not a medical device and does not replace a doctor.",
  };
}

/** "Both checks": both results side by side, on one page. Never one combined number (FR-22). */
export function bothReportContent(mri: ReportCheck, mriAbout: ReportAbout, speech: ReportCheck | null, speechAbout: ReportAbout | null, summary: BothSummary): ReportContent {
  const line = (c: ReportCheck, a: ReportAbout) =>
    `${RESULT_TITLE[c.result]}. The check's estimate: ${estimateText(c.probability)}; estimates of ${Math.round(a.cutoff * 100)} in 100 or more count as signs. ${performanceText(a, c.type)}`;
  const speechLine = !speech || !speechAbout
    ? summary.notes.join(" ")
    : speech.result === ("tooDifferent" as ResultKind) ? `No result. ${TOO_DIFFERENT.why}` : line(speech, speechAbout);
  const s = speech?.inputs as { seconds?: number; speechSeconds?: number } | undefined;
  return {
    title: "Result of both checks: MRI and speech",
    meta: [`Date of the checks: ${date(mri.createdAt)}`, `Person: ${mri.case.code}, ${WHO[mri.case.forWhom]}`, "Name (written by hand): ______________________________"],
    result: summary.title,
    sections: [
      { heading: NEXT_STEP_TITLE, lines: [bothNextStep(summary, mri.result), URGENT, ...summary.notes.filter((n) => n.startsWith("The checks disagree"))] },
      { heading: "MRI check", lines: [line(mri, mriAbout)] },
      { heading: "Speech check", lines: [speechLine, ...(s?.seconds ? [`Recording: ${clock(s.seconds)} long. It was deleted as soon as the result was ready.`] : [])] },
      { heading: NOT_A_DIAGNOSIS, lines: [`Only a doctor can find out what causes memory problems. ${BOTH_TEXT.notCombined}`] },
      {
        heading: "For the doctor",
        lines: [
          `MRI: ${mriAbout.method}. ${mriAbout.trainedOn} AUC on unseen people: ${mriAbout.auc.toFixed(3)}. Model ${mri.modelVersion}.`,
          ...(speech && speechAbout ? [`Speech: ${speechAbout.method}. ${speechAbout.trainedOn} AUC on unseen people: ${speechAbout.auc.toFixed(3)}. Model ${speech.modelVersion}.`] : []),
          "Both compare Alzheimer's disease with cognitively normal people only, and were not tested in another hospital. Either-positive rule: signs in either check lead to the advice to see a doctor.",
        ],
      },
    ],
    footer: "Made by the Dementia Helper Assistant, a student thesis project. It is not a medical device and does not replace a doctor.",
  };
}

const INK = "#16244d";
const QUIET = "#4a5578";
const SKY = "#bcd3ff";
const ACTION = "#2447a8";
/** The standard PDF fonts know no Greek letters */
const safe = (t: string) => t.replace(/ε/g, "e");

/** Draws the report on one A4 page. Gives back the PDF and how many pages it took (always 1, the tests check). */
export async function renderReport(content: ReportContent, compress = true): Promise<{ pdf: Buffer; pages: number }> {
  const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true, compress, info: { Title: content.title, Author: "Dementia Helper Assistant" } });
  const parts: Buffer[] = [];
  doc.on("data", (b: Buffer) => parts.push(b));
  const done = new Promise<void>((r) => doc.on("end", () => r()));
  const width = doc.page.width - 96;

  doc.rect(0, 0, doc.page.width, 92).fill(SKY);
  doc.fill(INK).font("Helvetica-Bold").fontSize(10).text("Dementia Helper Assistant", 48, 26);
  doc.fontSize(20).text(safe(content.title), 48, 44);
  doc.y = 108;
  doc.font("Helvetica").fontSize(10).fill(QUIET);
  for (const m of content.meta) doc.text(safe(m), { width });

  const top = doc.y + 12;
  doc.font("Helvetica-Bold").fontSize(15);
  const h = doc.heightOfString(safe(content.result), { width: width - 32 }) + 24;
  doc.lineWidth(2).roundedRect(48, top, width, h, 6).stroke(ACTION);
  doc.fill(INK).text(safe(content.result), 64, top + 12, { width: width - 32 });
  doc.y = top + h + 8;

  for (const s of content.sections) {
    doc.moveDown(0.7).font("Helvetica-Bold").fontSize(12).fill(INK).text(safe(s.heading), 48, doc.y, { width });
    doc.font("Helvetica").fontSize(10);
    for (const l of s.lines.slice(0, s.rows ? 1 : undefined)) doc.moveDown(0.25).text(safe(l), { width, lineGap: 1.5 });
    if (s.rows) {
      doc.moveDown(0.4);
      for (const [k, v] of s.rows) {
        const y = doc.y;
        doc.fill(QUIET).text(safe(k), 48, y, { width: width * 0.6 });
        doc.fill(INK).text(safe(v), 48 + width * 0.6, y, { width: width * 0.4, align: "right" });
        doc.moveTo(48, doc.y + 2).lineTo(48 + width, doc.y + 2).lineWidth(0.5).stroke(SKY);
        doc.y += 4;
      }
      for (const l of s.lines.slice(1)) doc.moveDown(0.25).fill(INK).text(safe(l), 48, doc.y, { width, lineGap: 1.5 });
    }
  }
  doc.page.margins.bottom = 0; // the footer sits in the margin, without starting a new page
  doc.font("Helvetica").fontSize(8.5).fill(QUIET).text(safe(content.footer), 48, doc.page.height - 66, { width, align: "center", lineBreak: true, height: 30 });
  const pages = doc.bufferedPageRange().count;
  doc.end();
  await done;
  return { pdf: Buffer.concat(parts), pages };
}
