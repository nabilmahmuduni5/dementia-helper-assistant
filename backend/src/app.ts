import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { config } from "./config.ts";
import { errorHandler, notFound } from "./middleware/errors.ts";
import { authRoutes } from "./routes/auth.ts";

export function createApp() {
  const app = express();
  app.set("trust proxy", config.TRUST_PROXY);
  app.use(helmet());
  app.use(express.json({ limit: "10kb" }));
  app.use(cookieParser());
  app.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.get("/api/health", (_req, res) => void res.json({ status: "ok" }));
  app.use("/api/auth", authRoutes());
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
