import { useEffect, useState } from "react";
import { NavLink } from "react-router";
import type { ModelList } from "@app/shared";
import { Screen } from "../components/Shell.tsx";
import { Button, ButtonLink, dateText } from "../components/ui.tsx";
import { request } from "../lib/api.ts";

const TABS = [["/admin", "Users"], ["/admin/models", "Models"], ["/admin/log", "Activity"]] as const;
function Tabs() {
  return (
    <nav aria-label="Administration" className="flex gap-2 border-b-2 border-sky">
      {TABS.map(([to, label]) => (
        <NavLink key={to} to={to} end className={({ isActive }) => `-mb-0.5 border-b-4 px-3 py-2 font-bold ${isActive ? "border-action text-action" : "border-transparent text-quiet hover:text-ink"}`}>{label}</NavLink>
      ))}
    </nav>
  );
}
const useLoad = <T,>(url: string) => {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string>();
  const load = () => request<T>("GET", url).then(setData, (e: Error) => setError(e.message));
  useEffect(() => { void load(); }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, setData, load };
};

interface AdminUser { id: string; name: string; email: string; role: "user" | "admin"; status: "active" | "blocked"; createdAt: string; lastLoginAt: string | null }

// FR-27: accounts only. Admins never see anyone's checks or results.
export function AdminUsers() {
  const { data, error, load } = useLoad<{ users: AdminUser[] }>("/api/admin/users");
  const [search, setSearch] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();
  const act = async (u: AdminUser) => {
    setBusy(true);
    setActionError(undefined);
    try {
      await request("POST", `/api/admin/users/${u.id}/${u.status === "active" ? "block" : "unblock"}`, {});
      setAsking(null);
      await load();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const shown = (data?.users ?? []).filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <Screen title="Administration" text={<p>Accounts of the app. You cannot see anyone's checks or results.</p>}>
      <Tabs />
      <label className="block">
        <span className="font-bold">Find an account</span>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or email" className="mt-1.5 min-h-13 w-full rounded-lg border-2 border-line px-4 text-lg focus:border-action" />
      </label>
      {(error || actionError) && <p role="alert" className="font-bold text-alarm">{error || actionError}</p>}
      {!data && !error && <p className="text-quiet">Loading…</p>}
      {data && <p className="text-quiet">{shown.length} of {data.users.length} accounts</p>}
      <ul className="space-y-2.5">
        {shown.map((u) => (
          <li key={u.id} className={`rounded-lg border-2 px-4 py-3 ${u.status === "blocked" ? "border-alarm" : "border-sky"}`}>
            <p className="font-bold wrap-anywhere">{u.name} {u.role === "admin" && <span className="text-quiet">(admin)</span>}</p>
            <p className="wrap-anywhere">{u.email}</p>
            <p className="text-quiet">Joined {dateText(u.createdAt)}. Last login: {u.lastLoginAt ? dateText(u.lastLoginAt) : "never"}.</p>
            {u.status === "blocked" && <p className="font-bold text-alarm">Blocked</p>}
            {u.role !== "admin" && (asking === u.id ? (
              <div className="mt-3 space-y-2">
                <p className="font-bold">{u.status === "active" ? "Block this account? The person is logged out at once and cannot log in." : "Unblock this account?"}</p>
                <Button look={u.status === "active" ? "danger" : "main"} busy={busy} onClick={() => act(u)}>{u.status === "active" ? "Block" : "Unblock"}</Button>
                <Button look="second" onClick={() => setAsking(null)}>Cancel</Button>
              </div>
            ) : (
              <button type="button" onClick={() => setAsking(u.id)} className="mt-2 py-1 font-bold text-action underline underline-offset-4">{u.status === "active" ? "Block" : "Unblock"}</button>
            ))}
          </li>
        ))}
      </ul>
      <ButtonLink look="second" to="/account">Back to my account</ButtonLink>
    </Screen>
  );
}

// FR-28
export function AdminModels() {
  const { data, error, setData } = useLoad<{ models: ModelList[] }>("/api/admin/models");
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string>();
  const choose = async (type: string, version: string) => {
    setBusy(version);
    setActionError(undefined);
    try {
      setData(await request<{ models: ModelList[] }>("POST", `/api/admin/models/${type}`, { version }));
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Screen title="Administration" text={<p>Choose which version of each model the checks use. New checks use it at once; old results keep the version they were made with.</p>}>
      <Tabs />
      {(error || actionError) && <p role="alert" className="font-bold text-alarm">{error || actionError}</p>}
      {!data && !error && <p className="text-quiet">Loading…</p>}
      {data?.models.map((m) => (
        <section key={m.type} className="space-y-2.5">
          <h2 className="text-xl font-bold">{m.type === "mri" ? "MRI model" : "Speech model"}</h2>
          {!m.versions.length && <p className="text-quiet">{m.type === "speech" ? "The speech service is not running, so no versions are known." : "No versions."}</p>}
          {m.versions.map((v) => (
            <div key={v.version} className={`rounded-lg border-2 px-4 py-3 ${v.active ? "border-action bg-sky/30" : "border-sky"}`}>
              <p className="font-bold">{v.version} {v.active && <span className="text-action">(in use)</span>}</p>
              <p className="text-quiet">Made on {v.trainedOn || "an unknown date"}. AUC {v.auc.toFixed(3)}, wrong for {Math.round(v.wrong * 100)} in 100 in the tests.</p>
              {!v.active && <div className="mt-2"><Button look="second" busy={busy === v.version} onClick={() => choose(m.type, v.version)}>Use this version</Button></div>}
            </div>
          ))}
        </section>
      ))}
      <p className="text-quiet">To add a version, put its file into backend/src/model/mri (MRI) or ml-service/model (speech) and start the app again.</p>
    </Screen>
  );
}

interface Log { id: string; createdAt: string; action: string; who: string; target: string; detail: string }
const ACTION_TEXT: Record<string, string> = {
  register: "Created an account", login: "Logged in", login_failed: "Failed to log in", login_blocked: "Tried to log in while blocked", logout: "Logged out",
  password_reset: "Set a new password", account_deleted: "Deleted the account", check_created: "Did a check", check_deleted: "Deleted a check",
  admin_blocked_user: "Blocked an account", admin_unblocked_user: "Unblocked an account", admin_chose_model: "Chose a model version",
};

// FR-29
export function AdminLog() {
  const [action, setAction] = useState("");
  const [logs, setLogs] = useState<Log[] | null>(null);
  const [more, setMore] = useState(true);
  const [error, setError] = useState<string>();
  const load = async (before?: string) => {
    try {
      const q = new URLSearchParams({ ...(action && { action }), ...(before && { before }) });
      const r = await request<{ logs: Log[] }>("GET", `/api/admin/logs?${q}`);
      setLogs((old) => (before ? [...(old ?? []), ...r.logs] : r.logs));
      setMore(r.logs.length === 100);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => { setLogs(null); void load(); }, [action]); // eslint-disable-line react-hooks/exhaustive-deps
  const time = (d: string) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <Screen title="Administration" text={<p>What happened in the app, newest first. It never shows what was entered or found in a check. Lines are kept for one year.</p>}>
      <Tabs />
      <label className="block">
        <span className="font-bold">Show</span>
        <select value={action} onChange={(e) => setAction(e.target.value)} className="mt-1.5 min-h-13 w-full rounded-lg border-2 border-line bg-white px-4 text-lg">
          <option value="">Everything</option>
          {Object.entries(ACTION_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      {error && <p role="alert" className="font-bold text-alarm">{error}</p>}
      {!logs && !error && <p className="text-quiet">Loading…</p>}
      {logs?.length === 0 && <p>Nothing yet.</p>}
      <ul className="divide-y-2 divide-sky border-y-2 border-sky">
        {logs?.map((l) => (
          <li key={l.id} className="py-2.5">
            <p><b>{ACTION_TEXT[l.action] ?? l.action}</b>{l.detail && <span className="text-quiet"> ({l.detail})</span>}</p>
            <p className="text-quiet wrap-anywhere">{time(l.createdAt)}, {l.who}{l.target && l.action.startsWith("admin_") && l.action !== "admin_chose_model" ? `, account: ${l.target}` : ""}</p>
          </li>
        ))}
      </ul>
      {logs && more && <Button look="second" onClick={() => load(logs.at(-1)?.createdAt)}>Show older</Button>}
    </Screen>
  );
}
