import { Schema, model } from "mongoose";

// Cases get their own screens in the next stage. The collection exists already,
// so that deleting an account is sure to remove them too.
const caseSchema = new Schema(
  { ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true }, code: { type: String, required: true } },
  { timestamps: true },
);
export const CaseModel = model("Case", caseSchema);
