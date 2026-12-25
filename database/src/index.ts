import mongoose from "mongoose";
import { AuditLogModel } from "./models/AuditLog.ts";
import { ModelChoiceModel } from "./models/ModelChoice.ts";
import { CaseModel } from "./models/Case.ts";
import { CheckModel } from "./models/Check.ts";
import { PasswordResetModel, SessionModel } from "./models/Session.ts";
import { UserModel } from "./models/User.ts";

export * from "./models/AuditLog.ts";
export * from "./models/Case.ts";
export * from "./models/ModelChoice.ts";
export * from "./models/Check.ts";
export * from "./models/Session.ts";
export * from "./models/User.ts";
export { mongoose };

/** Tried in turn when .env names no database: the test database, then a MongoDB installed on this computer. */
export const LOCAL_URIS = ["mongodb://127.0.0.1:27018/dementia_assistant", "mongodb://127.0.0.1:27017/dementia_assistant"];
export const allModels = [UserModel, SessionModel, PasswordResetModel, CaseModel, CheckModel, AuditLogModel, ModelChoiceModel];

/** Connects and makes sure every collection and index exists. */
export async function connectDatabase(uri: string) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: uri.includes("127.0.0.1") ? 2_000 : 10_000, autoIndex: false });
  for (const m of allModels) {
    await m.createCollection();
    await m.createIndexes();
  }
}

/** Deletes a user with everything that belongs to the account. The user goes last, so nothing is left without an owner. */
export async function deleteAccount(userId: mongoose.Types.ObjectId) {
  await SessionModel.deleteMany({ userId });
  await PasswordResetModel.deleteMany({ userId });
  await CheckModel.deleteMany({ ownerId: userId });
  await CaseModel.deleteMany({ ownerId: userId });
  await UserModel.deleteOne({ _id: userId });
}
