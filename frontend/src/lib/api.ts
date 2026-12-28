import type { MriInputs } from "@app/shared";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

export interface User { name: string; email: string; noticeAcceptedAt: string | null; role: "user" | "admin" }
export interface Session { accessToken: string; user: User }

// The access token lives in memory only. The session cookie, which scripts cannot read, renews it.
let accessToken: string | null = null;
export const setAccessToken = (t: string | null) => void (accessToken = t);

async function send(method: string, url: string, body?: unknown) {
  try {
    return await fetch(url, {
      method,
      headers: {
        ...(body instanceof Blob ? { "Content-Type": body.type } : body !== undefined && { "Content-Type": "application/json" }),
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "OFFLINE", "There is no connection. Check your internet and try again.");
  }
}

/** Sends one request. If the 15-minute access token has run out, it is renewed once on the way. */
export async function request<T = void>(method: "GET" | "POST" | "DELETE", url: string, body?: unknown): Promise<T> {
  let res = await send(method, url, body);
  if (res.status === 401 && accessToken) {
    const renewed = await send("POST", "/api/auth/refresh", {});
    if (renewed.ok) {
      accessToken = ((await renewed.json()) as Session).accessToken;
      res = await send(method, url, body);
    }
  }
  if (!res.ok) {
    const e = (await res.json().catch(() => null))?.error;
    throw new ApiError(res.status, e?.code ?? "SERVER_ERROR", e?.message ?? "The app is still getting ready, or it has stopped. Wait a moment, then try again.", e?.fields);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** Downloads a file, such as the PDF report, with the login of this tab. The name comes from the server. */
export async function download(url: string): Promise<void> {
  let res = await send("GET", url);
  if (res.status === 401 && accessToken) {
    const renewed = await send("POST", "/api/auth/refresh", {});
    if (renewed.ok) {
      accessToken = ((await renewed.json()) as Session).accessToken;
      res = await send("GET", url);
    }
  }
  if (!res.ok) {
    const e = (await res.json().catch(() => null))?.error;
    throw new ApiError(res.status, e?.code ?? "SERVER_ERROR", e?.message ?? "The report could not be made. Try again in a moment.");
  }
  const name = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "report.pdf";
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await res.blob());
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** Account requests, under /api/auth */
export const post = <T = void>(path: string, body: unknown = {}) => request<T>("POST", "/api/auth" + path, body);

// Release 2: checks
export type ForWhom = "me" | "other" | "example";
export interface CaseInfo { id: string; code: string; forWhom: ForWhom }
export type CheckType = "mri" | "speech";
export type Status = "processing" | "done" | "failed";
export interface CheckSummary { id: string; createdAt: string; type: CheckType; status: Status; result: "signs" | "noClearSigns" | "tooDifferent" | null; pairId: string | null; case: CaseInfo }
export interface SpeechInputs { seconds: number; speechSeconds: number; consentAt: string; english: true }
export interface Check extends CheckSummary {
  progress: number;
  stage: string;
  failReason: string;
  inputs: MriInputs & SpeechInputs;
  filledInputs: string[];
  warnings: string[];
  probability: number | null;
  topReasons: { input: string; direction: "raises" | "lowers" }[];
  modelVersion: string;
  distance: null | { tooDifferent: boolean; t2: number; q: number; t2Limit: number; qLimit: number };
}
export interface About { version: string; people: number; visits: number; adShare: number; auc: number; cutoff: number; foundSignsInAD: number; foundSignsInCN: number; wrong: number }
export interface SpeechAbout { version: string; speakers: number; auc: number; accuracy: number; cutoff: number; foundSignsInAD: number; foundSignsInCN: number; wrong?: number }
export interface CheckAnswer { check: Check; about: About & SpeechAbout }
export type SpeechStatus = { available: true; about: SpeechAbout } | { available: false; reason: "OFF" | "LOADING" | "NO_MODEL" | "OLD_MODEL" | "LOAD_FAILED" };

// "Both checks": an MRI and a speech check of one session, side by side
import type { BothSummary } from "@app/shared";
export interface PairAnswer {
  pairId: string;
  case: CaseInfo;
  summary: BothSummary;
  mri: CheckAnswer;
  speech: CheckAnswer | null;
}
