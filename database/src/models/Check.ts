import { Schema, model, type InferSchemaType } from "mongoose";

// One use of a model. Release 2 has the MRI check; the speech check comes in release 3.
const checkSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    caseId: { type: Schema.Types.ObjectId, ref: "Case", required: true, index: true },
    type: { type: String, enum: ["mri"], required: true },
    inputs: { type: Schema.Types.Mixed, required: true },
    /** Inputs that were empty and filled in with the middle value of the thesis data (FR-14) */
    filledInputs: { type: [String], default: [] },
    /** Inputs outside the thesis data (FR-11) */
    warnings: { type: [String], default: [] },
    probability: { type: Number, required: true },
    /** signs = "worth showing to a doctor", noClearSigns = "no clear signs" (FR-30) */
    result: { type: String, enum: ["signs", "noClearSigns"], required: true },
    topReasons: { type: [{ input: String, direction: { type: String, enum: ["raises", "lowers"] }, _id: false }], default: [] },
    modelVersion: { type: String, required: true },
  },
  { timestamps: true, minimize: false },
);
checkSchema.index({ ownerId: 1, createdAt: -1 });
export type Check = InferSchemaType<typeof checkSchema>;
export const CheckModel = model("Check", checkSchema);
