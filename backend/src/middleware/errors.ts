import type { ErrorRequestHandler, RequestHandler } from "express";
import { z } from "zod";

/** An error the user can act on. Anything else becomes a plain 500 without details. */
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const fields: Record<string, string> = {};
  for (const i of r.error.issues) fields[i.path.join(".") || "form"] ??= i.message;
  throw new AppError(400, "INVALID_INPUT", "Some values need attention.", fields);
}

export const notFound: RequestHandler = (_req, _res, next) => next(new AppError(404, "NOT_FOUND", "This address does not exist."));

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, fields: err.fields } });
    return;
  }
  const status = typeof err?.status === "number" && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error(err);
  res.status(status).json({
    error:
      status === 500
        ? { code: "SERVER_ERROR", message: "Something went wrong on the server. Try again in a moment." }
        : { code: "BAD_REQUEST", message: "The request could not be read." },
  });
};
