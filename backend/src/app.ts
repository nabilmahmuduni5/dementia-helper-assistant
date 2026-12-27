import { mongoose } from "@app/database";
import cookieParser from "cookie-parser";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import helmet from "helmet";
import { config } from "./config.ts";
import { AppError, errorHandler, notFound } from "./middleware/errors.ts";
import { authRoutes } from "./routes/auth.ts";
import { adminRoutes } from "./routes/admin.ts";
import { checkRoutes } from "./routes/checks.ts";
import { modelRoutes } from "./routes/models.ts";

export function createApp() {
  const app = express();
  app.set("trust proxy", config.TRUST_PROXY);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // blob: lets the recording be played back and the PDF be downloaded
          "img-src": ["'self'", "data:", "blob:"],
          "media-src": ["'self'", "blob:"],
          // a phone on the same Wi-Fi opens the app over http, so requests must not be forced to https
          "upgrade-insecure-requests": null,
        },
      },
      strictTransportSecurity: config.NODE_ENV === "production" && config.TRUST_PROXY > 0,
    }),
  );
  app.use(express.json({ limit: "10kb" }));
  app.use(cookieParser());
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  // The server answers from its first second, and says so while the database is still on its way.
  app.use("/api", (_req, _res, next) => {
    if (mongoose.connection.readyState !== 1) throw new AppError(503, "STARTING", "The app is still getting ready. Wait a moment, then try again.");
    next();
  });
  app.get("/api/health", (_req, res) => void res.json({ status: "ok" }));
  app.use("/api/auth", authRoutes());
  app.use("/api/checks", checkRoutes());
  app.use("/api/models", modelRoutes());
  app.use("/api/admin", adminRoutes());

  // Production ("npm start"): the same server also serves the built screens, so one address does everything
  const dist = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
  if (config.NODE_ENV === "production" && existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: "1y", immutable: true }));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.set("Cache-Control", "no-cache");
      res.sendFile("index.html", { root: dist });
    });
  }
  app.use(notFound);
  app.use(errorHandler);
  return app;
}
