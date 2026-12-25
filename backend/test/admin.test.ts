// Release 4: model pages (FR-26), administration (FR-27, FR-28) and the activity log (FR-29)
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EXAMPLE_INPUTS } from "@app/shared";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-1234";
process.env.SPEECH_SERVICE_URL = "http://127.0.0.1:9"; // no speech service in these tests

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
  db = await import("@app/database");
  await db.connectDatabase(uri);
  app = (await import("../src/app.ts")).createApp();
});
afterAll(async () => {
  await db.mongoose.disconnect();
  await stop();
});
beforeEach(async () => {
  for (const m of db.allModels) await m.collection.deleteMany({});
});

const PASSWORD = "a-long-password";
async function join(email: string, admin = false) {
  const r = await request(app).post("/api/auth/register").send({ name: "Ana", email, password: PASSWORD }).expect(201);
  if (admin) await db.UserModel.updateOne({ email }, { $set: { role: "admin" } });
  return { auth: { Authorization: `Bearer ${r.body.accessToken}` }, cookie: r.headers["set-cookie"] as unknown as string[] };
}
const login = (email: string) => request(app).post("/api/auth/login").send({ email, password: PASSWORD });

describe("FR-26 model pages", () => {
  it("lists the models and their active versions without login", async () => {
    const r = await request(app).get("/api/models").expect(200);
    const mri = r.body.models.find((m: { type: string }) => m.type === "mri");
    expect(mri.versions[0]).toMatchObject({ version: "mri-lr-1.0.0", people: 930, auc: 0.909, active: true });
    expect(r.body.models.find((m: { type: string }) => m.type === "speech")).toMatchObject({ running: false, versions: [] });
  });
});

describe("FR-27 admins", () => {
  it("only admins open the admin pages", async () => {
    const { auth } = await join("user@example.com");
    await request(app).get("/api/admin/users").set(auth).expect(403);
    await request(app).get("/api/admin/users").expect(401);
  });

  it("see accounts but never cases or results", async () => {
    const admin = await join("admin@example.com", true);
    const user = await join("user@example.com");
    const check = (await request(app).post("/api/checks/mri").set(user.auth).send({ inputs: EXAMPLE_INPUTS, forWhom: "me" }).expect(201)).body.check;
    const r = await request(app).get("/api/admin/users").set(admin.auth).expect(200);
    expect(r.body.users).toHaveLength(2);
    expect(Object.keys(r.body.users[0]).sort()).toEqual(["createdAt", "email", "id", "lastLoginAt", "name", "role", "status"]);
    expect(JSON.stringify(r.body)).not.toContain("C-0001");
    await request(app).get(`/api/checks/${check.id}`).set(admin.auth).expect(404);
    const logs = JSON.stringify((await request(app).get("/api/admin/logs").set(admin.auth)).body);
    expect(logs).not.toMatch(/probability|signs|hippocampal/i);
  });

  it("block a user: refused everywhere at once and cannot log in, until unblocked", async () => {
    const admin = await join("admin@example.com", true);
    const user = await join("user@example.com");
    const id = (await db.UserModel.findOne({ email: "user@example.com" }))!.id as string;
    await request(app).post(`/api/admin/users/${id}/block`).set(admin.auth).expect(200);
    expect((await request(app).get("/api/checks").set(user.auth).expect(403)).body.error.code).toBe("BLOCKED");
    expect((await request(app).post("/api/auth/refresh").set("Cookie", user.cookie).expect(403)).body.error.code).toBe("BLOCKED");
    await request(app).post("/api/auth/refresh").set("Cookie", user.cookie).expect(401); // that session is gone now
    expect((await login("user@example.com").expect(403)).body.error.code).toBe("BLOCKED");
    await request(app).post(`/api/admin/users/${id}/unblock`).set(admin.auth).expect(200);
    await login("user@example.com").expect(200);
  });

  it("cannot block an admin", async () => {
    const admin = await join("admin@example.com", true);
    const id = (await db.UserModel.findOne({ email: "admin@example.com" }))!.id as string;
    await request(app).post(`/api/admin/users/${id}/block`).set(admin.auth).expect(400);
  });
});

describe("FR-28 active model version", () => {
  it("lets an admin choose only a version that exists", async () => {
    const admin = await join("admin@example.com", true);
    await request(app).post("/api/admin/models/mri").set(admin.auth).send({ version: "mri-lr-9.9.9" }).expect(400);
    const r = await request(app).post("/api/admin/models/mri").set(admin.auth).send({ version: "mri-lr-1.0.0" }).expect(200);
    expect(r.body.models[0].versions[0].active).toBe(true);
    const user = await join("user@example.com");
    const check = (await request(app).post("/api/checks/mri").set(user.auth).send({ inputs: EXAMPLE_INPUTS }).expect(201)).body.check;
    expect(check.modelVersion).toBe("mri-lr-1.0.0");
  });
});

describe("FR-29 activity log", () => {
  it("logs logins, checks, deletions and admin actions, newest first", async () => {
    const admin = await join("admin@example.com", true);
    const user = await join("user@example.com");
    await login("user@example.com").expect(200);
    await request(app).post("/api/auth/login").send({ email: "user@example.com", password: "wrong-password" }).expect(401);
    const check = (await request(app).post("/api/checks/mri").set(user.auth).send({ inputs: EXAMPLE_INPUTS }).expect(201)).body.check;
    await request(app).delete(`/api/checks/${check.id}`).set(user.auth).expect(204);
    const id = (await db.UserModel.findOne({ email: "user@example.com" }))!.id as string;
    await request(app).post(`/api/admin/users/${id}/block`).set(admin.auth).expect(200);
    const logs = (await request(app).get("/api/admin/logs").set(admin.auth).expect(200)).body.logs;
    expect(logs.map((l: { action: string }) => l.action)).toEqual(["admin_blocked_user", "check_deleted", "check_created", "login_failed", "login", "register", "register"]);
    expect(logs[0]).toMatchObject({ who: "admin@example.com", target: "user@example.com" });
    const only = (await request(app).get("/api/admin/logs?action=login").set(admin.auth)).body.logs;
    expect(only).toHaveLength(1);
  });

  it("keeps the log line of a deleted account, without its email", async () => {
    const admin = await join("admin@example.com", true);
    const user = await join("user@example.com");
    await request(app).post("/api/auth/delete-account").set(user.auth).send({ password: PASSWORD }).expect(204);
    const logs = (await request(app).get("/api/admin/logs").set(admin.auth)).body.logs;
    expect(logs[0]).toMatchObject({ action: "account_deleted", who: "A deleted account" });
  });
});
