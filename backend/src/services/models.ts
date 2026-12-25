// FR-28: which version of each model is active. An admin can choose; without a choice the newest is used.
import { ModelChoiceModel } from "@app/database";

/** `available` is newest first. A chosen version that is no longer there is ignored. */
export async function activeVersion(type: "mri" | "speech", available: string[]): Promise<string | undefined> {
  const choice = await ModelChoiceModel.findOne({ type });
  return choice && available.includes(choice.version) ? choice.version : available[0];
}
