import bcrypt from "bcryptjs";
import { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { deleteAccount, PasswordResetModel, SessionModel, UserModel, type UserDocument } from "@app/database";
import { config } from "../config.ts";
import { AppError, parse } from "../middleware/errors.ts";
import { blocked, currentUser, requireLogin } from "../middleware/login.ts";
import { audit } from "../services/audit.ts";
import { sendResetEmail } from "../services/email.ts";
import { createAccessToken, hashToken, randomToken } from "../services/tokens.ts";
import { deleteSchema, forgotSchema, loginSchema, registerSchema, resetSchema } from "../validation.ts";

const DAY = 86_400_000;
const COOKIE = "session";
/** The session cookie is https-only whenever the page came over https (online, or through a tunnel). */
const cookieOptions = (req: Request) => ({ httpOnly: true, sameSite: "strict", secure: req.secure, path: "/api" }) as const;

const limit = (max: number) =>
  rateLimit({
    windowMs: 15 * 60_000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: "TOO_MANY", message: "Too many tries. Wait 15 minutes, then try again." } },
  });
const hashPassword = (p: string) => bcrypt.hash(p, 12);
// Compared when the email is unknown, so the answer takes the same time either way.
const dummyHash = hashPassword(randomToken());

const publicUser = (u: UserDocument) => ({ name: u.name, email: u.email, noticeAcceptedAt: u.noticeAcceptedAt, role: u.role });

/** Every device gets its own session, so logging out on one leaves the others logged in. */
async function startSession(user: UserDocument, res: Response) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + 30 * DAY);
  await SessionModel.create({ userId: user._id, tokenHash: hashToken(token), expiresAt });
  res.cookie(COOKIE, token, { ...cookieOptions(res.req), expires: expiresAt });
  return { accessToken: await createAccessToken(user.id), user: publicUser(user) };
}
const sessionHash = (req: Request) => {
  const v: unknown = req.cookies?.[COOKIE];
  return typeof v === "string" ? hashToken(v) : null;
};

export function authRoutes() {
  const r = Router();
  const few = limit(20);

  // FR-01
  r.post("/register", few, async (req, res) => {
    const { name, email, password } = parse(registerSchema, req.body);
    const taken = () => {
      const text = "This email already has an account. Log in instead.";
      return new AppError(409, "EMAIL_TAKEN", text, { email: text });
    };
    if (await UserModel.exists({ email })) throw taken();
    let user: UserDocument;
    try {
      user = await UserModel.create({ name, email, passwordHash: await hashPassword(password), lastLoginAt: new Date() });
    } catch (e) {
      if ((e as { code?: number }).code === 11000) throw taken();
      throw e;
    }
    await audit(user._id, "register");
    res.status(201).json(await startSession(user, res));
  });

  // FR-02
  r.post("/login", limit(20), async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const user = await UserModel.findOne({ email }).select("+passwordHash");
    const ok = await bcrypt.compare(password, user?.passwordHash ?? (await dummyHash));
    if (!user || !ok) {
      await audit(user?._id ?? null, "login_failed");
      throw new AppError(401, "WRONG_LOGIN", "The email or the password is not right. Check both and try again.");
    }
    if (user.status === "blocked") {
      await audit(user._id, "login_blocked");
      throw blocked();
    }
    user.lastLoginAt = new Date();
    await user.save();
    await audit(user._id, "login");
    res.json(await startSession(user, res));
  });
  // Called when the page opens and whenever the 15-minute access token runs out
  r.post("/refresh", async (req, res) => {
    const tokenHash = sessionHash(req);
    const session = tokenHash ? await SessionModel.findOne({ tokenHash, expiresAt: { $gt: new Date() } }) : null;
    const user = session ? await UserModel.findById(session.userId) : null;
    if (!user || user.status === "blocked") {
      if (session) await SessionModel.deleteOne({ _id: session._id });
      res.clearCookie(COOKIE, cookieOptions(req));
      throw user ? blocked() : new AppError(401, "LOGIN_REQUIRED", "Please log in to continue.");
    }
    res.json({ accessToken: await createAccessToken(user.id), user: publicUser(user) });
  });
  r.post("/logout", async (req, res) => {
    const tokenHash = sessionHash(req);
    const session = tokenHash ? await SessionModel.findOneAndDelete({ tokenHash }) : null;
    if (session) await audit(session.userId, "logout");
    res.clearCookie(COOKIE, cookieOptions(req));
    res.status(204).end();
  });

  // FR-03: the first date is kept
  r.post("/accept-notice", requireLogin, async (req, res) => {
    const user = currentUser(req);
    user.noticeAcceptedAt ??= new Date();
    await user.save();
    res.json({ user: publicUser(user) });
  });

  // FR-04: the answer is always the same, so nobody can find out which emails have an account
  r.post("/forgot-password", few, async (req, res) => {
    const { email } = parse(forgotSchema, req.body);
    const user = await UserModel.findOne({ email });
    if (user) {
      const token = randomToken();
      await PasswordResetModel.deleteMany({ userId: user._id });
      await PasswordResetModel.create({ userId: user._id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 30 * 60_000) });
      // Not awaited: waiting would show that the account exists
      sendResetEmail(user.email, `${config.APP_URL}/new-password#${token}`).catch((e) => console.error("The reset email could not be sent:", e.message));
    }
    res.json({});
  });
  r.post("/reset-password", few, async (req, res) => {
    const { token, password } = parse(resetSchema, req.body);
    const passwordHash = await hashPassword(password);
    // findOneAndDelete makes every link work only once
    const reset = await PasswordResetModel.findOneAndDelete({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } });
    if (!reset) throw new AppError(400, "LINK_EXPIRED", "This link no longer works. Ask for a new one.");
    await UserModel.updateOne({ _id: reset.userId }, { $set: { passwordHash } });
    await SessionModel.deleteMany({ userId: reset.userId });
    await audit(reset.userId, "password_reset");
    res.json({});
  });

  // FR-05
  r.post("/delete-account", few, requireLogin, async (req, res) => {
    const { password } = parse(deleteSchema, req.body);
    const user = await UserModel.findById(currentUser(req)._id).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new AppError(400, "WRONG_PASSWORD", "This password is not right.", { password: "This password is not right." });
    }
    await deleteAccount(user._id);
    await audit(user._id, "account_deleted");
    res.clearCookie(COOKIE, cookieOptions(req));
    res.status(204).end();
  });

  return r;
}
