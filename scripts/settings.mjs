// Creates .env the first time you run "npm run dev".
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const env = new URL("../.env", import.meta.url);
if (!existsSync(env)) {
  const text = readFileSync(new URL("../.env.example", import.meta.url), "utf8");
  writeFileSync(env, text.replace(/^JWT_SECRET=\r?$/m, `JWT_SECRET=${randomBytes(32).toString("hex")}`));
  console.log("Created .env with a new secret.");
}
