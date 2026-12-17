import mongoose from "mongoose";
import { CaseModel } from "./models/Case.ts";
import { PasswordResetModel, SessionModel } from "./models/Session.ts";
import { UserModel } from "./models/User.ts";

export * from "./models/Case.ts";
export * from "./models/Session.ts";
export * from "./models/User.ts";
export { mongoose };

export const LOCAL_URI = "mongodb://127.0.0.1:27018/dementia_assistant";
export const allModels = [UserModel, SessionModel, PasswordResetModel, CaseModel];

/** Connects and makes sure every collection and index exists. */
export async function connectDatabase(uri: string) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, autoIndex: false });
  for (const m of allModels) {
    await m.createCollection();
    await m.createIndexes();
  }
}

/** Deletes a user with everything that belongs to the account. The user goes last, so nothing is left without an owner. */
export async function deleteAccount(userId: mongoose.Types.ObjectId) {
  await SessionModel.deleteMany({ userId });
  await PasswordResetModel.deleteMany({ userId });
  await CaseModel.deleteMany({ ownerId: userId });
  await UserModel.deleteOne({ _id: userId });
}
