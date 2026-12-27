import { connectDatabase, LOCAL_URIS, mongoose } from "@app/database";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { failInterruptedChecks } from "./services/speech.ts";

createApp().listen(config.PORT);

const uris = config.MONGODB_URI ? [config.MONGODB_URI] : LOCAL_URIS;
for (let tries = 0; ; tries++) {
  try {
    await connectDatabase(uris[tries % uris.length]!);
    break;
  } catch (e) {
    await mongoose.disconnect();
    if (config.MONGODB_URI) {
      console.error("Could not connect to MongoDB:", e instanceof Error ? e.message.split("\n")[0] : e);
      console.error("Check MONGODB_URI in .env and the Network Access list in Atlas. Trying again in 10 seconds.");
    } else if (tries === 0) console.log("Waiting for the test database. Do not open the app yet.");
    await new Promise((r) => setTimeout(r, config.MONGODB_URI ? 10_000 : 1_000));
  }
}
await failInterruptedChecks();
console.log(`READY. Open ${config.NODE_ENV === "production" ? config.APP_URL : "http://localhost:5173"}`);
