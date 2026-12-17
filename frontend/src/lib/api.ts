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

export interface User { name: string; email: string; noticeAcceptedAt: string | null }
export interface Session { accessToken: string; user: User }

// The access token lives in memory only. The session cookie, which scripts cannot read, renews it.
let accessToken: string | null = null;
export const setAccessToken = (t: string | null) => void (accessToken = t);

async function send(path: string, body: unknown) {
  try {
    return await fetch("/api/auth" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(accessToken && { Authorization: `Bearer ${accessToken}` }) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "OFFLINE", "There is no connection. Check your internet and try again.");
  }
}

/** Sends one request. If the 15-minute access token has run out, it is renewed once on the way. */
export async function post<T = void>(path: string, body: unknown = {}): Promise<T> {
  let res = await send(path, body);
  if (res.status === 401 && accessToken) {
    const renewed = await send("/refresh", {});
    if (renewed.ok) {
      accessToken = ((await renewed.json()) as Session).accessToken;
      res = await send(path, body);
    }
  }
  if (!res.ok) {
    const e = (await res.json().catch(() => null))?.error;
    throw new ApiError(res.status, e?.code ?? "SERVER_ERROR", e?.message ?? "The app could not be reached. Try again in a moment.", e?.fields);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}
