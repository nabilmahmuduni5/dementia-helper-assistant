// FR-27 to FR-29: the admin pages. An admin sees accounts, models and the activity log, never anyone's cases or results.
import { Router } from "express";
import { AUDIT_ACTIONS, AuditLogModel, mongoose, UserModel } from "@app/database";
import { z } from "zod";
import { AppError, parse } from "../middleware/errors.ts";
import { currentUser, requireAdmin, requireLogin } from "../middleware/login.ts";
import { audit } from "../services/audit.ts";
import { chooseModel, listModels } from "./models.ts";

const chooseSchema = z.object({ version: z.string().min(1) });
const logQuery = z.object({ action: z.enum(AUDIT_ACTIONS).optional(), before: z.iso.datetime().optional() });

export function adminRoutes() {
  const r = Router();
  r.use(requireLogin, requireAdmin);

  // FR-27: accounts only. No cases, checks or results are read here.
  r.get("/users", async (_req, res) => {
    const users = await UserModel.find().sort({ createdAt: -1 }).limit(1000);
    res.json({
      users: users.map((u) => ({ id: u.id as string, name: u.name, email: u.email, role: u.role, status: u.status, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt })),
    });
  });

  for (const [path, status, action] of [["block", "blocked", "admin_blocked_user"], ["unblock", "active", "admin_unblocked_user"]] as const) {
    r.post(`/users/:id/${path}`, async (req, res) => {
      const admin = currentUser(req);
      const user = mongoose.isValidObjectId(req.params.id) ? await UserModel.findById(req.params.id) : null;
      if (!user) throw new AppError(404, "NOT_FOUND", "This account does not exist.");
      if (user.role === "admin") throw new AppError(400, "IS_ADMIN", "Admins cannot be blocked here.");
      user.status = status;
      await user.save();
      // A blocked user is refused on every device at once: every request checks the status.
      // Their sessions stay until they next open the app, so it can tell them why (see /refresh).
      await audit(admin._id, action, user.id as string);
      res.json({ user: { id: user.id as string, status: user.status } });
    });
  }

  // FR-28
  r.get("/models", async (_req, res) => void res.json({ models: await listModels() }));
  r.post("/models/:type", async (req, res) => {
    const type = req.params.type;
    if (type !== "mri" && type !== "speech") throw new AppError(404, "NOT_FOUND", "There is no such model.");
    const { version } = parse(chooseSchema, req.body);
    if (!(await chooseModel(type, version, currentUser(req)._id))) throw new AppError(400, "UNKNOWN_VERSION", "This version is not available on the server.");
    await audit(currentUser(req)._id, "admin_chose_model", type, version);
    res.json({ models: await listModels() });
  });

  // FR-29: newest first, 100 at a time
  r.get("/logs", async (req, res) => {
    const q = parse(logQuery, req.query);
    const logs = await AuditLogModel.find({ ...(q.action && { action: q.action }), ...(q.before && { createdAt: { $lt: new Date(q.before) } }) })
      .sort({ createdAt: -1 }).limit(100);
    const ids = [...new Set(logs.flatMap((l) => [String(l.userId ?? ""), l.targetId]).filter((id) => mongoose.isValidObjectId(id)))];
    const emails = new Map((await UserModel.find({ _id: { $in: ids } })).map((u) => [u.id as string, u.email]));
    res.json({
      logs: logs.map((l) => ({
        id: l.id as string,
        createdAt: l.createdAt,
        action: l.action,
        who: l.userId ? emails.get(String(l.userId)) ?? "A deleted account" : "An unknown email",
        target: l.action.startsWith("admin_") && l.action !== "admin_chose_model" ? emails.get(l.targetId) ?? "A deleted account" : l.targetId,
        detail: l.detail,
      })),
    });
  });

  return r;
}
