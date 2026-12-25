// Runs the real API against a real MongoDB. Only the email sending is replaced.
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-1234";
const mails: string[] = [];
vi.mock("../src/services/email.ts", () => ({ sendResetEmail: async (_to: string, link: string) => void mails.push(link) }));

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
  mails.length = 0;
  app = (await import("../src/app.ts")).createApp();
});

const PASSWORD = "a-long-password";
async function join(email: string) {
  const agent = request.agent(app);
  const r = await agent.post("/api/auth/register").send({ name: "Ana", email, password: PASSWORD }).expect(201);
  return { agent, body: r.body, auth: { Authorization: `Bearer ${r.body.accessToken}` } };
}
const login = (email: string, password = PASSWORD) => {
  const agent = request.agent(app);
  return { agent, done: agent.post("/api/auth/login").send({ email, password }) };
};

describe("FR-01 register", () => {
  it("creates an account and never stores or returns the password", async () => {
    const { body } = await join("Ana@Example.com");
    expect(body.user).toEqual({ name: "Ana", email: "ana@example.com", noticeAcceptedAt: null, role: "user" });
    const user = await db.UserModel.findOne().select("+passwordHash");
    expect(user?.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });
  it("needs 10 characters: 9 are refused, 10 are accepted", async () => {
    const send = (password: string) => request(app).post("/api/auth/register").send({ name: "B", email: "b@example.com", password });
    expect((await send("123456789").expect(400)).body.error.fields.password).toContain("10");
    await send("1234567890").expect(201);
  });
  it("names every field that needs attention", async () => {
    const r = await request(app).post("/api/auth/register").send({ name: " ", email: "nope", password: "" }).expect(400);
    expect(Object.keys(r.body.error.fields)).toEqual(["name", "email", "password"]);
  });
  it("allows one account per email, even when two requests arrive together", async () => {
    const send = () => request(app).post("/api/auth/register").send({ name: "B", email: "b@example.com", password: PASSWORD });
    const codes = (await Promise.all([send(), send()])).map((r) => r.status).sort();
    expect(codes).toEqual([201, 409]);
  });
});

describe("FR-02 several devices", () => {
  it("logs out one device and keeps the other logged in", async () => {
    const phone = await join("ana@example.com");
    const laptop = login("ana@example.com");
    await laptop.done.expect(200);
    await phone.agent.post("/api/auth/logout").expect(204);
    await phone.agent.post("/api/auth/refresh").expect(401);
    await laptop.agent.post("/api/auth/refresh").expect(200);
  });
  it("gives the same answer for a wrong password and an unknown email", async () => {
    await join("ana@example.com");
    const a = await login("ana@example.com", "wrong-password").done.expect(401);
    const b = await login("nobody@example.com", "wrong-password").done.expect(401);
    expect(a.body).toEqual(b.body);
  });
  it("does not accept a database query in place of text", async () => {
    await join("ana@example.com");
    await request(app).post("/api/auth/login").send({ email: { $gt: "" }, password: { $gt: "" } }).expect(400);
  });
  it("slows down password guessing", async () => {
    for (let i = 0; i < 20; i++) await login("ana@example.com", "wrong-password").done.expect(401);
    await login("ana@example.com", "wrong-password").done.expect(429);
  });
});

describe("FR-03 notice", () => {
  it("records the date once and shows it on every device", async () => {
    const p = await join("ana@example.com");
    const first = await p.agent.post("/api/auth/accept-notice").set(p.auth).expect(200);
    expect(new Date(first.body.user.noticeAcceptedAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
    const second = await p.agent.post("/api/auth/accept-notice").set(p.auth).expect(200);
    expect(second.body).toEqual(first.body);
    const other = await login("ana@example.com").done.expect(200);
    expect(other.body.user.noticeAcceptedAt).toBe(first.body.user.noticeAcceptedAt);
  });
  it("needs a login", async () => void (await request(app).post("/api/auth/accept-notice").expect(401)));
});

describe("FR-04 forgotten password", () => {
  it("works once, changes the password and logs out every device", async () => {
    const p = await join("ana@example.com");
    const known = await request(app).post("/api/auth/forgot-password").send({ email: "ana@example.com" }).expect(200);
    const unknown = await request(app).post("/api/auth/forgot-password").send({ email: "no@example.com" }).expect(200);
    expect(known.body).toEqual(unknown.body);
    expect(mails).toHaveLength(1);
    const token = mails[0]!.split("#")[1];
    await request(app).post("/api/auth/reset-password").send({ token, password: "short" }).expect(400);
    await request(app).post("/api/auth/reset-password").send({ token, password: "another-password" }).expect(200);
    await request(app).post("/api/auth/reset-password").send({ token, password: "third-password" }).expect(400);
    await p.agent.post("/api/auth/refresh").expect(401);
    await login("ana@example.com").done.expect(401);
    await login("ana@example.com", "another-password").done.expect(200);
  });
  it("refuses a link after 30 minutes", async () => {
    await join("ana@example.com");
    await request(app).post("/api/auth/forgot-password").send({ email: "ana@example.com" }).expect(200);
    await db.PasswordResetModel.updateOne({}, { expiresAt: new Date(Date.now() - 1000) });
    await request(app).post("/api/auth/reset-password").send({ token: mails[0]!.split("#")[1], password: "another-password" }).expect(400);
  });
});

describe("FR-05 delete account", () => {
  it("removes the account with its cases and sessions, and nobody else's", async () => {
    const a = await join("a@example.com");
    await join("b@example.com");
    for (const u of await db.UserModel.find()) await db.CaseModel.create({ ownerId: u._id, code: "C-0001" });
    await a.agent.post("/api/auth/delete-account").set(a.auth).send({ password: "wrong-password" }).expect(400);
    expect(await db.UserModel.countDocuments()).toBe(2);
    await a.agent.post("/api/auth/delete-account").set(a.auth).send({ password: PASSWORD }).expect(204);
    for (const m of [db.UserModel, db.CaseModel, db.SessionModel]) expect(await m.countDocuments()).toBe(1);
    expect((await db.UserModel.findOne())?.email).toBe("b@example.com");
    await a.agent.post("/api/auth/accept-notice").set(a.auth).expect(401);
    await login("a@example.com").done.expect(401);
  });
});
