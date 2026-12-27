import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { z } from "zod";

loadEnv({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

const parsed = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().default(4000),
    MONGODB_URI: z.string().default(""),
    JWT_SECRET: z.string().min(32),
    /** The address people open. Used in password reset emails. Empty: localhost (5173 in development, PORT in production). */
    APP_URL: z.union([z.url(), z.literal("")]).default(""),
    EMAIL_HOST: z.string().default("smtp.gmail.com"),
    EMAIL_PORT: z.coerce.number().default(465),
    EMAIL_USER: z.string().default(""),
    EMAIL_PASSWORD: z.string().default(""),
    SPEECH_SERVICE_URL: z.url().default("http://127.0.0.1:8001"),
    SPEECH_SERVICE_KEY: z.string().default(""),
    // Number of proxies in front of the server once it is online. Needed for correct login limits.
    TRUST_PROXY: z.coerce.number().default(0),
  })
  .safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Check these settings in .env: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
}
const data = parsed.data;
// In production the screens come from the backend's own port, so the development address would be wrong
if (!data.APP_URL || (data.NODE_ENV === "production" && data.APP_URL === "http://localhost:5173")) {
  data.APP_URL = data.NODE_ENV === "production" ? `http://localhost:${data.PORT}` : "http://localhost:5173";
}
export const config = data;
