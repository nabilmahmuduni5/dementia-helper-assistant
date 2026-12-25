// "npm run speech:setup": installs the Python speech service in ml-service/.venv. Run it once.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const service = fileURLToPath(new URL("../ml-service", import.meta.url));
const run = (cmd, args) => spawnSync(cmd, args, { cwd: service, stdio: "inherit", shell: false }).status === 0;
const windows = process.platform === "win32";

if (!existsSync(`${service}/.venv`)) {
  console.log("Creating a Python environment in ml-service/.venv ...");
  const made = windows ? run("py", ["-3.12", "-m", "venv", ".venv"]) || run("py", ["-3", "-m", "venv", ".venv"]) || run("python", ["-m", "venv", ".venv"]) : run("python3", ["-m", "venv", ".venv"]);
  if (!made) {
    console.error("Python was not found. Install Python 3.12 from https://www.python.org (tick \"Add python.exe to PATH\"), then run this again.");
    process.exit(1);
  }
}
const python = windows ? ".venv\\Scripts\\python.exe" : ".venv/bin/python";
console.log("Installing the speech service. This downloads about 1 GB and can take 10 minutes ...");
if (!run(python, ["-m", "pip", "install", "--upgrade", "pip"]) || !run(python, ["-m", "pip", "install", "-r", "requirements.txt"])) {
  console.error("The installation failed. Check your internet connection and run: npm run speech:setup");
  process.exit(1);
}
console.log("Done. Now put speech-model.json into ml-service/model and run: npm run dev");
