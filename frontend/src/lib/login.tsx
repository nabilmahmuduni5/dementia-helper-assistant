import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ApiError, post, setAccessToken, type Session, type User } from "./api.ts";

interface Login { user: User | null; ready: boolean; waiting: boolean; blocked: boolean; start: (s: Session) => void; update: (u: User) => void; end: () => void }
const Context = createContext<Login | null>(null);

/** Knows who is logged in. On opening the app it asks the server, so people stay logged in. */
export function LoginProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const start = (s: Session) => { setAccessToken(s.accessToken); setUser(s.user); };
  // Finishes before the next line runs, so a page can then go on to its own message
  const end = () => { setAccessToken(null); flushSync(() => setUser(null)); };
  useEffect(() => {
    let timer = 0;
    let open = true;
    const ask = () =>
      post<Session>("/refresh").then(
        (s) => { if (open) { start(s); setReady(true); } },
        (e) => {
          if (!open) return;
          // The server or its database is not there yet: say so, and ask again until it is
          if (e instanceof ApiError && e.code === "BLOCKED") setBlocked(true);
          if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) {
            setWaiting(true);
            timer = window.setTimeout(ask, 2000);
          } else setReady(true);
        },
      );
    ask();
    return () => { open = false; clearTimeout(timer); };
  }, []);
  return <Context value={{ user, ready, waiting, blocked, start, update: setUser, end }}>{children}</Context>;
}
export const useLogin = () => useContext(Context)!;
