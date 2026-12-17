import { useState } from "react";
import { ApiError } from "./api.ts";

/** Runs one action at a time and keeps its error for the form. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, "UNKNOWN", "Something went wrong. Reload the page and try again."));
      if (!(e instanceof ApiError)) console.error(e);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, fields: error?.fields ?? {}, run, clear: () => setError(null) };
}
