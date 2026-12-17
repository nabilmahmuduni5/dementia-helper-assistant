import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { post, setAccessToken, type Session, type User } from "./api.ts";

interface Login { user: User | null; ready: boolean; start: (s: Session) => void; update: (u: User) => void; end: () => void }
const Context = createContext<Login | null>(null);

/** Knows who is logged in. On opening the app it asks the server, so people stay logged in. */
export function LoginProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const start = (s: Session) => { setAccessToken(s.accessToken); setUser(s.user); };
  // Finishes before the next line runs, so a page can then go on to its own message
  const end = () => { setAccessToken(null); flushSync(() => setUser(null)); };
  useEffect(() => {
    post<Session>("/refresh").then(start, () => undefined).finally(() => setReady(true));
  }, []);
  return <Context value={{ user, ready, start, update: setUser, end }}>{children}</Context>;
}
export const useLogin = () => useContext(Context)!;
