import { Schema, model } from "mongoose";

// FR-28: the model version an admin chose for each kind of check. Without a choice, the newest is used.
const choiceSchema = new Schema(
  {
    type: { type: String, enum: ["mri", "speech"], required: true, unique: true },
    version: { type: String, required: true },
    chosenBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true },
);
export const ModelChoiceModel = model("ModelChoice", choiceSchema);
