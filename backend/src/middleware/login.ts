import type { NextFunction, Request, Response } from "express";
import { UserModel, type UserDocument } from "@app/database";
import { readAccessToken } from "../services/tokens.ts";
import { AppError } from "./errors.ts";

declare global {
  namespace Express {
    interface Request {
      user?: UserDocument;
    }
  }
}

/** The user is read from the database on every request, so a deleted account stops working at once. */
export async function requireLogin(req: Request, _res: Response, next: NextFunction) {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  const userId = token && (await readAccessToken(token));
  const user = userId ? await UserModel.findById(userId) : null;
  if (!user) throw new AppError(401, "LOGIN_REQUIRED", "Please log in to continue.");
  req.user = user;
  next();
}
export const currentUser = (req: Request) => req.user!;
