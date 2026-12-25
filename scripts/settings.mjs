// Creates .env the first time you run "npm run dev", and adds settings that newer versions need.
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const env = new URL("../.env", import.meta.url);
const secret = () => randomBytes(32).toString("hex");
if (!existsSync(env)) {
  const text = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  writeFileSync(env, text.replace(/^JWT_SECRET=\r?$/m, `JWT_SECRET=${secret()}`).replace(/^SPEECH_SERVICE_KEY=\r?$/m, `SPEECH_SERVICE_KEY=${secret()}`));
  console.log("Created .env with new secrets.");
} else if (!/^SPEECH_SERVICE_KEY=./m.test(readFileSync(env, "utf8"))) {
  appendFileSync(env, `\n# Protects the speech service. Only the backend uses it.\nSPEECH_SERVICE_KEY=${secret()}\nSPEECH_SERVICE_URL=http://127.0.0.1:8001\n`);
  console.log("Added the speech service settings to .env.");
}
