import { Schema, model, type InferSchemaType } from "mongoose";

// FR-29: who did what, and when. Never the content of a check: no inputs, no results, no recordings.
export const AUDIT_ACTIONS = [
  "register", "login", "login_failed", "login_blocked", "logout", "password_reset", "account_deleted",
  "check_created", "check_deleted", "admin_blocked_user", "admin_unblocked_user", "admin_chose_model",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const auditSchema = new Schema(
  {
    /** Who did it. Empty for a failed login with an unknown email. */
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    /** What it was done to: a check, a user or a model */
    targetId: { type: String, default: "" },
    /** A few plain words, such as "speech" or "mri-lr-1.0.0" */
    detail: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
// Kept for one year, then MongoDB removes it by itself
auditSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 86_400 });
auditSchema.index({ action: 1, createdAt: -1 });
export type AuditLog = InferSchemaType<typeof auditSchema>;
export const AuditLogModel = model("AuditLog", auditSchema);
