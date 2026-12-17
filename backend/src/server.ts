import { connectDatabase, LOCAL_URI } from "@app/database";
import { createApp } from "./app.ts";
import { config } from "./config.ts";

// The test database may still be downloading, so keep trying for it.
for (let tries = 0; ; tries++) {
  try {
    await connectDatabase(config.MONGODB_URI);
    break;
  } catch (e) {
    if (config.MONGODB_URI !== LOCAL_URI) {
      console.error("Could not connect to MongoDB:", e instanceof Error ? e.message.split("\n")[0] : e);
      console.error("Check MONGODB_URI in .env and the Network Access list in Atlas.");
      process.exit(1);
    }
    if (tries === 0) console.log("Waiting for the test database...");
  }
}
createApp().listen(config.PORT, () => console.log("Ready. Open http://localhost:5173"));
