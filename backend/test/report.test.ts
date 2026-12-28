// FR-21, FR-23, FR-30 to FR-32: what every result says, and the one-page PDF
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { breaksWordingRule, EXAMPLE_INPUTS, RESULT_TITLE } from "@app/shared";
import { renderReport, reportContent, type ReportAbout, type ReportCheck } from "../src/services/report.ts";

const about: ReportAbout = { people: 930, foundSignsInAD: 0.83, foundSignsInCN: 0.167, wrong: 0.168, cutoff: 0.2, version: "mri-lr-1.0.0", auc: 0.909, method: "Logistic regression", trainedOn: "Trained on 1,852 visits of 930 people (OASIS-3)." };
const mri = (over: Partial<ReportCheck> = {}): ReportCheck => ({
  type: "mri", createdAt: new Date("2026-12-23"), result: "signs", probability: 0.34, modelVersion: "mri-lr-1.0.0",
  inputs: { ...EXAMPLE_INPUTS }, filledInputs: [], warnings: [],
  topReasons: [{ input: "hippocampalVolume", direction: "raises" }, { input: "age", direction: "raises" }, { input: "greyMatter", direction: "lowers" }],
  case: { code: "C-0001", forWhom: "me" }, ...over,
});
const speech: ReportCheck = { ...mri(), type: "speech", result: "noClearSigns", probability: 0.21, modelVersion: "speech-wavlm-lr-1.0.0", inputs: { seconds: 74, speechSeconds: 51 }, topReasons: [], case: { code: "C-0002", forWhom: "other" } };
const allText = (c: ReturnType<typeof reportContent>) => [c.title, ...c.meta, c.result, ...c.sections.flatMap((s) => [s.heading, ...s.lines, ...(s.rows ?? []).flat()]), c.footer].join("\n");

describe("what a report says", () => {
  for (const [name, check] of [["MRI", mri()], ["speech", speech]] as const) {
    it(`${name}: one of the two results, the next step, not a diagnosis, how often wrong, the model version (FR-21, FR-30, FR-31)`, () => {
      const text = allText(reportContent(check, about));
      expect(text).toContain(RESULT_TITLE[check.result]);
      expect(text).toContain("What to do next");
      expect(text).toContain("If someone is suddenly confused, get medical help at once.");
      expect(text).toContain("This is not a diagnosis");
      expect(text).toMatch(/wrong for about 1 in \d+ people/);
      expect(text).toContain(check.modelVersion);
      expect(text).toContain("never combines the results of different checks"); // FR-22
      expect(breaksWordingRule(text)).toBe(false); // FR-32
    });
  }
  it("stores no name: the report has a line to write it by hand", () => {
    expect(reportContent(mri(), about).meta.join()).toContain("written by hand");
  });
});

describe("FR-23 the PDF", () => {
  it("is a PDF of exactly one page, even with every note in it", async () => {
    const worst = mri({ filledInputs: ["age", "education", "apoeE4Count"], warnings: ["intracranialVolume", "cortexVolume", "totalGrayVolume", "whiteMatterVolume", "hippocampalVolume"], case: { code: "C-0123", forWhom: "example" } });
    for (const c of [mri(), worst, speech]) {
      const { pdf, pages } = await renderReport(reportContent(c, about));
      expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
      expect(pages).toBe(1);
    }
  });
});

describe("FR-32 no screen, report or email says 'you have' with dementia", () => {
  it("the rule itself catches the forbidden sentences", () => {
    expect(breaksWordingRule("You have dementia.")).toBe(true);
    expect(breaksWordingRule("You do not have dementia")).toBe(true);
    expect(breaksWordingRule("Dementia: you don't have it.")).toBe(true);
    expect(breaksWordingRule("Many things besides dementia can cause such signs.")).toBe(false);
  });
  it("no source file of the app breaks it", () => {
    const root = join(import.meta.dirname, "../..");
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((n) => {
      const p = join(d, n);
      if (["node_modules", "dist", ".localdb", "test"].includes(n)) return;
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx|html)$/.test(n)) files.push(p);
    });
    for (const d of ["frontend/src", "backend/src", "shared/src"]) walk(join(root, d));
    expect(files.length).toBeGreaterThan(20);
    for (const f of files) {
      const strings = readFileSync(f, "utf8").match(/(["'`])(?:(?!\1).)*\1|>[^<>{}]+</g) ?? [];
      for (const s of strings) expect(breaksWordingRule(s), `${f}: ${s}`).toBe(false);
    }
  });
});

import { BOTH_TEXT, bothNextStep, combine } from "@app/shared";
import { bothReportContent } from "../src/services/report.ts";

describe("Both checks: the either-positive rule (not late fusion)", () => {
  it("signs in either check means signs", () => {
    expect(combine("signs", "noClearSigns").kind).toBe("signs");
    expect(combine("noClearSigns", "signs").kind).toBe("signs");
    expect(combine("signs", "signs").kind).toBe("signs");
    expect(combine("noClearSigns", "noClearSigns")).toEqual({ kind: "noClearSigns", title: BOTH_TEXT.noClearSigns, notes: [] });
  });
  it("says when the checks disagree, and which found signs", () => {
    expect(combine("noClearSigns", "signs").notes[0]).toContain("the speech check found signs");
    expect(combine("signs", "noClearSigns").notes[0]).toContain("the MRI check found signs");
  });
  it("uses the MRI check alone when the speech check gave no result, failed or was not done", () => {
    for (const s of ["tooDifferent", "failed", "notDone"] as const) {
      const r = combine("signs", s);
      expect(r.kind).toBe("mriOnly");
      expect(bothNextStep(r, "signs")).toContain("Make an appointment");
      expect(bothNextStep(combine("noClearSigns", s), "noClearSigns")).toContain("See a doctor if you are worried");
    }
  });
  it("the report holds both results on one page, says they are never combined, and breaks no wording rule", async () => {
    const speechCheck = { ...speech, result: "signs" as const, probability: 0.7 };
    const c = bothReportContent(mri({ result: "noClearSigns", probability: 0.1 }), about, speechCheck, { ...about, method: "WavLM", auc: 0.87 }, combine("noClearSigns", "signs"));
    const text = allText(c);
    expect(text).toContain(BOTH_TEXT.signs);
    expect(text).toContain("never added up or averaged");
    expect(text).toContain("The checks disagree");
    expect(breaksWordingRule(text)).toBe(false);
    expect((await renderReport(c)).pages).toBe(1);
  });
});
