// "npm run summarise -- my-checks.csv": the numbers for the volunteer test (docs/volunteer-test.md)
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("Write the CSV file name, for example: npm run summarise -- my-checks-2026-12-26.csv");
  process.exit(1);
}
const [head, ...lines] = readFileSync(file, "utf8").trim().split(/\r?\n/).map((l) => l.split(","));
const col = (row, name) => row[head.indexOf(name)];
const speech = lines.filter((r) => col(r, "check") === "speech" && col(r, "status") === "done" && col(r, "for_whom") !== "example");
if (!speech.length) {
  console.log("There are no finished speech checks in this file.");
  process.exit(0);
}
const n = speech.length;
const count = (f) => speech.filter(f).length;
const before = count((r) => col(r, "would_have_said_signs") === "yes");
const none = count((r) => col(r, "result_shown") === "tooDifferent");
const clear = count((r) => col(r, "result_shown") === "noClearSigns");
const signs = count((r) => col(r, "result_shown") === "signs");
const pct = (k) => `${Math.round((100 * k) / n)}%`;

console.log(`Finished speech checks: ${n}\n`);
console.log(`Without the "too different" check, "signs" would have been shown to ${before} of ${n} (${pct(before)}).`);
console.log("With the check:");
console.log(`  no result (too different): ${none} of ${n} (${pct(none)})`);
console.log(`  "no clear signs":          ${clear} of ${n} (${pct(clear)})`);
console.log(`  "signs":                   ${signs} of ${n} (${pct(signs)})`);
console.log("\nPer check:");
console.log("code     raw estimate  would have said  shown");
for (const r of speech) console.log(`${col(r, "code").padEnd(9)}${Number(col(r, "raw_estimate")).toFixed(2).padEnd(14)}${(col(r, "would_have_said_signs") === "yes" ? "signs" : "no clear signs").padEnd(17)}${col(r, "result_shown")}`);
console.log("\nAdd each person's age group and language from your paper notes.");
