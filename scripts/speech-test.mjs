// "npm run test:speech": runs the Python service's tests (needs npm run speech:setup first).
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const service = fileURLToPath(new URL("../ml-service", import.meta.url));
const python = [".venv/Scripts/python.exe", ".venv/bin/python"].map((p) => `${service}/${p}`).find(existsSync);
if (!python) { console.error("Run npm run speech:setup first."); process.exit(1); }
process.exit(spawnSync(python, ["-m", "pytest", "-q", "tests"], { cwd: service, stdio: "inherit" }).status ?? 1);
