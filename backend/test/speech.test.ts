// Release 3: the speech check. A small stand-in plays the Python service, so these tests need no Python.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-1234";
process.env.SPEECH_SERVICE_KEY = "service-key";

// --- the stand-in service ---
const fake = { ready: true, received: [] as number[], polls: 0, refuse: null as null | { code: string; message: string } };
const info = { version: "speech-test-1", training: { speakers: 166 }, metrics: { auc: 0.87, accuracy: 0.78 }, result: { cutoff: 0.5, foundSignsInAD: 0.8, foundSignsInCN: 0.24 } };
let service: Server;

let app: Express;
let db: typeof import("@app/database");
let stop = async () => {};
beforeAll(async () => {
  service = createServer((req, res) => {
    const send = (status: number, body: unknown) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
    if (req.headers["x-service-key"] !== "service-key") return send(401, {});
    if (req.url === "/status") return send(200, { ready: fake.ready, loading: false, problem: fake.ready ? null : "NO_MODEL", info: fake.ready ? info : null });
    if (req.url?.startsWith("/jobs?version=speech-test-1") && req.method === "POST") {
      const parts: Buffer[] = [];
      req.on("data", (c: Buffer) => parts.push(c));
      req.on("end", () => {
        fake.received.push(Buffer.concat(parts).length);
        if (fake.refuse) return send(400, { detail: fake.refuse });
        send(200, { id: "job1", facts: { seconds: 62, speechSeconds: 40 } });
      });
      return;
    }
    if (req.url === "/jobs/job1") {
      fake.polls++;
      return send(200, fake.polls < 2 ? { state: "listening", stage: "Listening: part 1 of 4", progress: 0.3 } : { state: "done", stage: "Done", progress: 1, result: { probability: 0.71, modelVersion: "speech-test-1" } });
    }
    send(404, {});
  });
  await new Promise<void>((r) => service.listen(0, "127.0.0.1", r));
  process.env.SPEECH_SERVICE_URL = `http://127.0.0.1:${(service.address() as AddressInfo).port}`;

  let uri = process.env.TEST_MONGODB_URI;
  if (!uri) {
    const { MongoMemoryServer } = await import("mongodb-memory-server-core");
    const server = await MongoMemoryServer.create();
    uri = server.getUri("test");
    stop = async () => void (await server.stop());
  }
  db = await import("@app/database");
  await db.connectDatabase(uri);
  app = (await import("../src/app.ts")).createApp();
});
afterAll(async () => {
  await db.mongoose.disconnect();
  await stop();
  service.close();
});
beforeEach(async () => {
  for (const m of db.allModels) await m.collection.deleteMany({});
  Object.assign(fake, { ready: true, received: [], polls: 0, refuse: null });
});

async function join(email: string) {
  const r = await request(app).post("/api/auth/register").send({ name: "Ana", email, password: "a-long-password" }).expect(201);
  return { Authorization: `Bearer ${r.body.accessToken}` };
}
const wav = Buffer.alloc(2000, 1);
const upload = (auth: Record<string, string>, query = "forWhom=me&consent=yes&english=yes", body = wav) =>
  request(app).post(`/api/checks/speech?${query}`).set(auth).set("content-type", "audio/wav").send(body);
const waitDone = async (auth: Record<string, string>, id: string) => {
  for (let i = 0; i < 40; i++) {
    const c = (await request(app).get(`/api/checks/${id}`).set(auth)).body.check;
    if (c.status !== "processing") return c;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("still processing");
};

describe("release 3 speech check", () => {
  it("says whether the speech check is available", async () => {
    const auth = await join("a@example.com");
    expect((await request(app).get("/api/checks/speech/status").set(auth)).body).toMatchObject({ available: true, about: { cutoff: 0.5 } });
    fake.ready = false;
    expect((await request(app).get("/api/checks/speech/status").set(auth)).body).toEqual({ available: false, reason: "NO_MODEL" });
  });

  it("FR-17 needs consent and English", async () => {
    const auth = await join("a@example.com");
    const r = await upload(auth, "forWhom=me&english=yes").expect(400);
    expect(r.body.error.fields.consent).toBeTruthy();
    await upload(auth, "forWhom=me&consent=yes").expect(400);
    expect(fake.received).toEqual([]);
  });

  it("FR-18 passes on the service's reason when a recording is refused, and saves nothing", async () => {
    const auth = await join("a@example.com");
    fake.refuse = { code: "TOO_SHORT", message: "This recording is 9 seconds long." };
    const r = await upload(auth).expect(400);
    expect(r.body.error.fields.recording).toBe("This recording is 9 seconds long.");
    expect(await db.CheckModel.countDocuments()).toBe(0);
    expect(await db.CaseModel.countDocuments()).toBe(0);
  });

  it("FR-19 and FR-20 works in the background, shows progress, and never stores the sound", async () => {
    const auth = await join("a@example.com");
    const r = await upload(auth).expect(202);
    expect(fake.received).toEqual([wav.length]);
    expect(r.body.check).toMatchObject({ type: "speech", status: "processing", case: { code: "C-0001", forWhom: "me" } });
    const done = await waitDone(auth, r.body.check.id);
    expect(done).toMatchObject({ status: "done", result: "signs", modelVersion: "speech-test-1" });
    const stored = JSON.stringify(await db.CheckModel.findById(r.body.check.id).lean());
    expect(stored).not.toMatch(/Binary|audio|wav/i);
    expect(Object.keys((await db.CheckModel.findById(r.body.check.id).lean())!.inputs as object).sort()).toEqual(["consentAt", "english", "seconds", "speechSeconds"]);
    const list = (await request(app).get("/api/checks").set(auth)).body.checks;
    expect(list[0]).toMatchObject({ type: "speech", status: "done" });
  });

  it("FR-23 makes no report before the result is ready, then one", async () => {
    const auth = await join("a@example.com");
    const r = await upload(auth).expect(202);
    await request(app).get(`/api/checks/${r.body.check.id}/report`).set(auth).expect(409);
    await waitDone(auth, r.body.check.id);
    const pdf = await request(app).get(`/api/checks/${r.body.check.id}/report`).set(auth).expect(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
  });

  it("FR-08 keeps speech checks private", async () => {
    const ana = await join("a@example.com");
    const ben = await join("b@example.com");
    const r = await upload(ana).expect(202);
    await request(app).get(`/api/checks/${r.body.check.id}`).set(ben).expect(404);
    await upload(ben, `caseId=${r.body.check.case.id}&consent=yes&english=yes`).expect(404);
    await waitDone(ana, r.body.check.id);
  });

  it("says so when the speech service is not running", async () => {
    const auth = await join("a@example.com");
    fake.ready = false;
    await upload(auth).expect(503);
  });
});
