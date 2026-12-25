// "npm run make-admin -- you@example.com" makes an existing account an admin (FR-27).
// "npm run make-admin -- you@example.com --remove" makes it a normal account again.
// Run it while "npm run dev" is running in another terminal, so the database is there.
import { LOCAL_URIS, mongoose, UserModel } from "@app/database";
import { config } from "../config.ts";

const email = process.argv.find((a) => a.includes("@"))?.toLowerCase();
const remove = process.argv.includes("--remove");
if (!email) {
  console.error("Write the email of an account, for example: npm run make-admin -- you@example.com");
  process.exit(1);
}
let connected = false;
for (const uri of config.MONGODB_URI ? [config.MONGODB_URI] : LOCAL_URIS) {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 3_000 });
    connected = true;
    break;
  } catch {
    await mongoose.disconnect();
  }
}
if (!connected) {
  console.error("The database was not found. Start the app with \"npm run dev\" in another terminal, then try again.");
  process.exit(1);
}
const user = await UserModel.findOneAndUpdate({ email }, { $set: { role: remove ? "user" : "admin", status: "active" } }, { returnDocument: "after" });
console.log(user ? `${email} is now ${remove ? "a normal account" : "an admin"}. Log out and in again to see the change.` : `There is no account with the email ${email}. Create it in the app first.`);
await mongoose.disconnect();
process.exit(user ? 0 : 1);
