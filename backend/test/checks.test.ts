// Release 2: cases, history and the MRI check, against a real MongoDB.
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EXAMPLE_INPUTS, judge, readMriCsv, type MriInputs } from "@app/shared";
import { predictMri } from "../src/services/mri.ts";
import parity from "./mri-parity-cases.json" with { type: "json" };

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-1234";

let app: Express;
let db: typeof import("@app/database");
let stop = async () => {};
beforeAll(async () => {
  let uri = process.env.TEST_MONGODB_URI;
  if (!uri) {
    const { MongoMemoryServer } = await import("mongodb-memory-server-core");
    const server = await MongoMemoryServer.create();
    uri = server.getUri("test");
    stop = async () => void (await server.stop());
  }
  process.env.MONGODB_URI = uri;
  db = await import("@app/database");
  await db.connectDatabase(uri);
});
afterAll(async () => {
  await db.mongoose.disconnect();
  await stop();
});
beforeEach(async () => {
  for (const m of db.allModels) await m.collection.deleteMany({});
  app = (await import("../src/app.ts")).createApp();
});

async function join(email: string) {
  const r = await request(app).post("/api/auth/register").send({ name: "Ana", email, password: "a-long-password" }).expect(201);
  return { Authorization: `Bearer ${r.body.accessToken}` };
}
const runCheck = (auth: Record<string, string>, body: object) => request(app).post("/api/checks/mri").set(auth).send({ inputs: EXAMPLE_INPUTS, ...body });

describe("NFR-08 the model gives the notebook's probabilities", () => {
  it("matches scikit-learn to 4 decimals on all 20 test cases", () => {
    expect(parity).toHaveLength(20);
    for (const c of parity) expect(predictMri(c.inputs as MriInputs).probability).toBeCloseTo(c.expected, 4);
  });
  it("FR-12 turns the probability into one of the two results at the cut-off of 0.2", () => {
    for (const c of parity) expect(predictMri(c.inputs as MriInputs).result).toBe(c.expected >= 0.2 ? "signs" : "noClearSigns");
  });
  it("FR-13 and FR-14 never give a filled-in value as a reason", () => {
    const p = predictMri({ ...EXAMPLE_INPUTS, age: null, education: null });
    expect(p.filledInputs).toEqual(["age", "education"]);
    expect(p.topReasons).toHaveLength(3);
    expect(p.topReasons.map((r) => r.input)).not.toContain("age");
  });
});

describe("FR-11 input rules", () => {
  it("refuses a hippocampal volume of 0 and warns about one of 20,000 (AT-08)", () => {
    expect(judge({ ...EXAMPLE_INPUTS, hippocampalVolume: 0 }).errors.hippocampalVolume).toBeTruthy();
    const high = judge({ ...EXAMPLE_INPUTS, hippocampalVolume: 20_000 });
    expect(high.errors).toEqual({});
    expect(high.warnings.hippocampalVolume).toBeTruthy();
  });
  it("refuses a volume larger than the skull, and a cortex larger than all grey matter", () => {
    expect(judge({ ...EXAMPLE_INPUTS, whiteMatterVolume: 2_000_000 }).errors.whiteMatterVolume).toBeTruthy();
    expect(judge({ ...EXAMPLE_INPUTS, cortexVolume: 600_000 }).errors.cortexVolume).toBeTruthy();
  });
  it("needs all five volumes and sex, but allows age, education and APOE to be empty", () => {
    const e = judge({ ...EXAMPLE_INPUTS, cortexVolume: null, sex: null, age: null, education: null, apoeE4Count: null }).errors;
    expect(Object.keys(e).sort()).toEqual(["cortexVolume", "sex"]);
  });
  it("the server refuses what the form refuses, and names the field", async () => {
    const auth = await join("a@example.com");
    const r = await runCheck(auth, { inputs: { ...EXAMPLE_INPUTS, hippocampalVolume: -5 } }).expect(400);
    expect(Object.keys(r.body.error.fields)).toEqual(["hippocampalVolume"]);
    expect(await db.CheckModel.countDocuments()).toBe(0);
  });
});

describe("FR-06 to FR-09 cases and history", () => {
  it("stores a check under a code, with no name, and gives each new person the next code", async () => {
    const auth = await join("a@example.com");
    const first = (await runCheck(auth, { forWhom: "me" }).expect(201)).body.check;
    const second = (await runCheck(auth, { forWhom: "other", consent: true }).expect(201)).body.check;
    expect([first.case.code, second.case.code]).toEqual(["C-0001", "C-0002"]);
    expect(Object.keys((await db.CaseModel.findOne())!.toObject()).sort()).toEqual(["__v", "_id", "code", "consentAt", "createdAt", "forWhom", "ownerId", "updatedAt"]);
    expect(["signs", "noClearSigns"]).toContain(first.result);
  });
  it("checks someone else only after they agreed", async () => {
    const auth = await join("a@example.com");
    const r = await runCheck(auth, { forWhom: "other" }).expect(400);
    expect(r.body.error.fields.consent).toBeTruthy();
  });
  it("checks the same person again under the same code", async () => {
    const auth = await join("a@example.com");
    const first = (await runCheck(auth, { forWhom: "example" }).expect(201)).body.check;
    const again = (await runCheck(auth, { caseId: first.case.id }).expect(201)).body.check;
    expect(again.case).toEqual(first.case);
  });
  it("FR-07 lists checks newest first, and deleting the last check removes the person", async () => {
    const auth = await join("a@example.com");
    const a = (await runCheck(auth, {}).expect(201)).body.check;
    const b = (await runCheck(auth, {}).expect(201)).body.check;
    const list = (await request(app).get("/api/checks").set(auth).expect(200)).body.checks;
    expect(list.map((c: { id: string }) => c.id)).toEqual([b.id, a.id]);
    await request(app).delete(`/api/checks/${a.id}`).set(auth).expect(204);
    expect(await db.CaseModel.countDocuments()).toBe(1);
    expect((await request(app).get("/api/checks").set(auth)).body.checks).toHaveLength(1);
  });
  it("FR-08 hides every check from other users (AT-06)", async () => {
    const ana = await join("a@example.com");
    const ben = await join("b@example.com");
    const check = (await runCheck(ana, {}).expect(201)).body.check;
    await request(app).get(`/api/checks/${check.id}`).set(ben).expect(404);
    await request(app).delete(`/api/checks/${check.id}`).set(ben).expect(404);
    await runCheck(ben, { caseId: check.case.id }).expect(404);
    expect((await request(app).get("/api/checks").set(ben)).body.checks).toEqual([]);
    await request(app).get(`/api/checks/${check.id}`).set(ana).expect(200);
    await request(app).get("/api/checks").expect(401);
  });
  it("deleting the account removes its checks", async () => {
    const auth = await join("a@example.com");
    await runCheck(auth, {}).expect(201);
    await request(app).post("/api/auth/delete-account").set(auth).send({ password: "a-long-password" }).expect(204);
    expect(await db.CheckModel.countDocuments()).toBe(0);
    expect(await db.CaseModel.countDocuments()).toBe(0);
  });
});

describe("FR-23 report download", () => {
  it("gives the owner a PDF and refuses everyone else", async () => {
    const ana = await join("a@example.com");
    const ben = await join("b@example.com");
    const check = (await runCheck(ana, {}).expect(201)).body.check;
    const r = await request(app).get(`/api/checks/${check.id}/report`).set(ana).buffer(true).parse((res, cb) => {
      const parts: Buffer[] = [];
      res.on("data", (c: Buffer) => parts.push(c));
      res.on("end", () => cb(null, Buffer.concat(parts)));
    }).expect(200);
    expect(r.headers["content-type"]).toBe("application/pdf");
    expect(r.headers["content-disposition"]).toContain("C-0001");
    expect((r.body as Buffer).subarray(0, 5).toString()).toBe("%PDF-");
    await request(app).get(`/api/checks/${check.id}/report`).set(ben).expect(404);
    await request(app).get(`/api/checks/${check.id}/report`).expect(401);
  });
  it("FR-22 keeps an MRI and a later check of the same person separate", async () => {
    const auth = await join("a@example.com");
    const first = (await runCheck(auth, {}).expect(201)).body.check;
    const second = (await runCheck(auth, { caseId: first.case.id, inputs: { ...EXAMPLE_INPUTS, hippocampalVolume: 9000 } }).expect(201)).body.check;
    expect(second.probability).not.toBe(first.probability);
    expect((await request(app).get(`/api/checks/${first.id}`).set(auth)).body.check.probability).toBe(first.probability);
  });
});

describe("FR-15 CSV files", () => {
  it("reads a header row and a value row with our names", () => {
    const r = readMriCsv("intracranialVolume,cortexVolume,sex\n1500000,400000,F\n");
    expect(r.values).toMatchObject({ intracranialVolume: 1_500_000, cortexVolume: 400_000, sex: "female" });
  });
  it("reads FreeSurfer names in two columns and adds left and right hippocampus", () => {
    const r = readMriCsv("eTIV,1600000\nCortexVol,410000\nTotalGrayVol,560000\nLeft-Hippocampus,3700\nRight-Hippocampus,3800\n");
    expect(r.values).toMatchObject({ intracranialVolume: 1_600_000, cortexVolume: 410_000, totalGrayVolume: 560_000, hippocampalVolume: 7500 });
  });
  it("says so when it finds nothing it knows", () => {
    expect(readMriCsv("a,b\n1,2\n").problem).toBeTruthy();
  });
});
