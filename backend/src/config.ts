import { fileURLToPath } from "node:url";
import { LOCAL_URI } from "@app/database";
import { config as loadEnv } from "dotenv";
import { z } from "zod";

loadEnv({ path: fileURLToPath(new URL("../../.env", import.meta.url)), quiet: true });

const parsed = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().default(4000),
    MONGODB_URI: z.string().default("").transform((v) => v || LOCAL_URI),
    JWT_SECRET: z.string().min(32),
    APP_URL: z.url().default("http://localhost:5173"),
    EMAIL_HOST: z.string().default("smtp.gmail.com"),
    EMAIL_PORT: z.coerce.number().default(465),
    EMAIL_USER: z.string().default(""),
    EMAIL_PASSWORD: z.string().default(""),
    // Number of proxies in front of the server once it is online. Needed for correct login limits.
    TRUST_PROXY: z.coerce.number().default(0),
  })
  .safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Check these settings in .env: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
}
export const config = parsed.data;
