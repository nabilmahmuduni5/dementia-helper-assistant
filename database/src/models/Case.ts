import { Schema, model, type InferSchemaType } from "mongoose";

// FR-06: one person who is checked. Stored under a code such as C-0012, never a name.
const caseSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    code: { type: String, required: true },
    /** me = the user, other = someone who agreed, example = invented values (FR-09) */
    forWhom: { type: String, enum: ["me", "other", "example"], required: true, default: "me" },
    /** When the user confirmed that the other person agreed. Only for "other". */
    consentAt: { type: Date, default: null },
  },
  { timestamps: true },
);
caseSchema.index({ ownerId: 1, code: 1 }, { unique: true });
export type Case = InferSchemaType<typeof caseSchema>;
export const CaseModel = model("Case", caseSchema);
