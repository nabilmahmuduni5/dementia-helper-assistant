// Started by "npm run dev": runs the Python speech service if it is installed.
// If it is not, it says how to install it and waits, so the rest of the app keeps running.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const service = fileURLToPath(new URL("../ml-service", import.meta.url));
const python = [".venv/Scripts/python.exe", ".venv/bin/python"].map((p) => `${service}/${p}`).find(existsSync);
const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8").split(/\r?\n/).map((l) => l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean).map((m) => [m[1], m[2]]),
);
const stayOpen = () => setInterval(() => {}, 1 << 30);

if (!python) {
  console.log("The speech check is off. To switch it on, stop the app and run: npm run speech:setup");
  stayOpen();
} else if (!existsSync(`${service}/model/speech-model.json`)) {
  console.log("The speech check needs ml-service/model/speech-model.json. See README, step \"Speech model\".");
  stayOpen();
} else {
  const port = new URL(env.SPEECH_SERVICE_URL || "http://127.0.0.1:8001").port || "8001";
  const child = spawn(python, ["-m", "uvicorn", "app:app", "--host", "127.0.0.1", "--port", port, "--log-level", "warning"], {
    cwd: service, stdio: "inherit", env: { ...process.env, SPEECH_SERVICE_KEY: env.SPEECH_SERVICE_KEY ?? "" },
  });
  child.on("exit", (code) => { console.log(`The speech service stopped (code ${code}). The rest of the app keeps running.`); stayOpen(); });
}
