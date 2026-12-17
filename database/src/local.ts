// A small MongoDB for testing on this computer. Not used once MONGODB_URI is set in .env.
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { MongoMemoryServer } from "mongodb-memory-server-core";

config({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });
setInterval(() => {}, 60_000); // keeps this window alive next to the others

if (process.env.MONGODB_URI) {
  console.log("Using the database from .env.");
} else {
  const dbPath = fileURLToPath(new URL("../../.localdb", import.meta.url));
  await mkdir(dbPath, { recursive: true });
  console.log("Starting the test database. The first time it is downloaded, which can take a few minutes.");
  const server = await MongoMemoryServer.create({ instance: { port: 27018, dbPath, storageEngine: "wiredTiger" } }).catch((e: Error) => {
    console.error(`The test database could not start: ${e.message.split("\n")[0]}`);
    console.error("Check your internet connection and run npm run dev again, or put a MongoDB Atlas address in .env (see README).");
    process.exit(1);
  });
  console.log("Test database is running. Your test accounts are kept in the folder .localdb.");
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, async () => {
      await server.stop({ doCleanup: false });
      process.exit(0);
    });
  }
}
