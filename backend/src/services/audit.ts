// FR-29: writes one line to the activity log. A failing log never stops what the user is doing.
import { AuditLogModel, type AuditAction } from "@app/database";
import type { Types } from "mongoose";

export async function audit(userId: Types.ObjectId | null, action: AuditAction, targetId = "", detail = "") {
  try {
    await AuditLogModel.create({ userId, action, targetId, detail });
  } catch (e) {
    console.error("The activity log could not be written:", (e as Error).message);
  }
}
