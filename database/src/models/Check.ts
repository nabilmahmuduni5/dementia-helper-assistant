import { Schema, model, type InferSchemaType } from "mongoose";

// One use of a model: an MRI check (release 2) or a speech check (release 3).
const checkSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    caseId: { type: Schema.Types.ObjectId, ref: "Case", required: true, index: true },
    type: { type: String, enum: ["mri", "speech"], required: true },
    /** A speech check is worked out in the background (FR-19). An MRI check is done at once. */
    status: { type: String, enum: ["processing", "done", "failed"], default: "done" },
    progress: { type: Number, default: 1 },
    stage: { type: String, default: "" },
    failReason: { type: String, default: "" },
    /** MRI: the numbers entered. Speech: length of the recording and when consent was given. Never the sound itself. */
    inputs: { type: Schema.Types.Mixed, required: true },
    /** Inputs that were empty and filled in with the middle value of the thesis data (FR-14) */
    filledInputs: { type: [String], default: [] },
    /** Inputs outside the thesis data (FR-11) */
    warnings: { type: [String], default: [] },
    probability: { type: Number, default: null },
    /** signs = "worth showing to a doctor", noClearSigns = "no clear signs" (FR-30).
     *  tooDifferent = no result: the recording is too different from the training recordings. */
    result: { type: String, enum: ["signs", "noClearSigns", "tooDifferent", null], default: null },
    /** Speech: how far the recording is from the training recordings, and the limits (the "too different" check) */
    distance: { type: Schema.Types.Mixed, default: null },
    topReasons: { type: [{ input: String, direction: { type: String, enum: ["raises", "lowers"] }, _id: false }], default: [] },
    modelVersion: { type: String, default: "" },
    /** "Both checks": the MRI check and the speech check of one session share this id */
    pairId: { type: String, default: null, index: true },
    /** For speech checks: how well the model did in the thesis tests, as it was when this check ran */
    about: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true, minimize: false },
);
checkSchema.index({ ownerId: 1, createdAt: -1 });
export type Check = InferSchemaType<typeof checkSchema>;
export const CheckModel = model("Check", checkSchema);
