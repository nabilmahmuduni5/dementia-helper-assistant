// "npm start": the app in production mode, on one address (http://localhost:4000).
// The backend serves the built screens and the API together, so a tunnel or a host needs only this one port.
// Online (MONGODB_URI set), the local test database is not started.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const env = { ...process.env, NODE_ENV: "production" };
const fileEnv = existsSync(new URL("../.env", import.meta.url)) ? readFileSync(new URL("../.env", import.meta.url), "utf8") : "";
const hasDatabase = !!(env.MONGODB_URI || /^MONGODB_URI=\S+/m.test(fileEnv));
if (!existsSync(new URL("../frontend/dist/index.html", import.meta.url))) {
  console.error("The screens are not built yet. Run: npm start  (it builds them first)");
  process.exit(1);
}

const parts = [
  ...(hasDatabase ? [] : [["database", "npm run dev -w database"]]),
  ["backend", "npm run start -w backend"],
  ["speech", "node scripts/speech.mjs"],
];
const children = parts.map(([name, cmd]) => {
  const child = spawn(cmd, { shell: true, env, stdio: ["ignore", "pipe", "pipe"] });
  const say = (data) => data.toString().split(/\r?\n/).filter(Boolean).forEach((line) => console.log(`[${name}] ${line}`));
  child.stdout.on("data", say);
  child.stderr.on("data", say);
  child.on("exit", (code) => {
    if (name !== "speech") {
      console.log(`[${name}] stopped (code ${code}). Stopping the app.`);
      stopAll(code ?? 1);
    }
  });
  return child;
});
function stopAll(code) {
  for (const c of children) if (c.exitCode === null) c.kill();
  setTimeout(() => process.exit(code), 500);
}
process.on("SIGINT", () => stopAll(0));
process.on("SIGTERM", () => stopAll(0));
