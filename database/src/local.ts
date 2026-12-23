// A small MongoDB for testing on this computer. Not used once MONGODB_URI is set in .env.
import { mkdir, readdir, stat } from "node:fs/promises";
import { connect } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { MongoMemoryServer } from "mongodb-memory-server-core";

config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });
setInterval(() => {}, 60_000); // keeps this window alive next to the others

const installed = () =>
  new Promise<boolean>((done) => {
    const s = connect(27017, "127.0.0.1", () => (s.destroy(), done(true)));
    s.on("error", () => done(false));
  });

if (process.env.MONGODB_URI) {
  console.log("Using the database from .env.");
} else if (await installed()) {
  console.log("Found MongoDB on this computer. Using it.");
} else {
  const folder = fileURLToPath(new URL("../../.localdb", import.meta.url));
  const dbPath = join(folder, "data");
  const downloadDir = join(folder, "program");
  await mkdir(dbPath, { recursive: true });
  await mkdir(downloadDir, { recursive: true });

  // The first start downloads the database program. Say how far it is, so nobody thinks it has stopped.
  let last = -1;
  const progress = setInterval(async () => {
    const file = (await readdir(downloadDir).catch(() => [])).find((f) => f.endsWith(".downloading"));
    if (!file) return;
    const mb = Math.round((await stat(join(downloadDir, file)).catch(() => ({ size: 0 }))).size / 1e6);
    console.log(mb === last ? `Still at ${mb} MB. Check your internet connection.` : `Downloading the test database, only this once: ${mb} MB so far. Please wait.`);
    last = mb;
  }, 10_000);

  const server = await MongoMemoryServer.create({
    binary: { downloadDir },
    instance: { port: 27018, dbPath, storageEngine: "wiredTiger" },
  }).catch((e: Error) => {
    console.error(`The test database could not start: ${e.message.split("\n")[0]}`);
    console.error("Run npm run dev again. If it keeps failing, use a free MongoDB Atlas database (see README).");
    process.exit(1);
  });
  clearInterval(progress);
  console.log("Test database is running. Your test accounts are kept in the folder .localdb.");
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, async () => {
      await server.stop({ doCleanup: false });
      process.exit(0);
    });
  }
}
