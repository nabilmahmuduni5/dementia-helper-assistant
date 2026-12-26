import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Screen } from "../components/Shell.tsx";
import { Button, ButtonLink, Card, dateText, Problem, TextLink } from "../components/ui.tsx";
import { download, post, request, type CheckSummary } from "../lib/api.ts";
import { shortText, TYPE_NAME, whoText } from "../lib/checks.ts";
import { useLogin } from "../lib/login.tsx";
import { useSubmit } from "../lib/useSubmit.ts";

export function Account() {
  const { user, end } = useLogin();
  const navigate = useNavigate();
  const { busy, error, run } = useSubmit();
  const [checks, setChecks] = useState<CheckSummary[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // FR-07: earlier checks, newest first
  useEffect(() => {
    request<{ checks: CheckSummary[] }>("GET", "/api/checks").then((r) => setChecks(r.checks), (e: Error) => setLoadError(e.message));
  }, []);

  if (!user) return null;
  return (
    <Screen title={`Hello, ${user.name}`} text={<p>Here you can look for signs of dementia and see your earlier checks.</p>}>
      <ButtonLink to="/check/new">Start a check</ButtonLink>

      <section aria-labelledby="your-checks" className="pt-4">
        <h2 id="your-checks" className="text-xl font-bold">Your checks</h2>
        {loadError && <p role="alert" className="mt-3 font-bold text-alarm">{loadError}</p>}
        {!checks && !loadError && <p className="mt-3 text-quiet">Loading…</p>}
        {checks?.length === 0 && <p className="mt-3">No checks yet. Start one, or first try it with example numbers.</p>}
        {!!checks?.length && (
          <ul className="mt-3 space-y-2.5">
            {checks.map((c) => (
              <li key={c.id}>
                <Card to={`/checks/${c.id}`}>
                  <span className="block font-bold">{shortText(c)}</span>
                  <span className="block text-quiet">{TYPE_NAME[c.type]}, {dateText(c.createdAt)}. {whoText(c.case)}</span>
                </Card>
              </li>
            ))}
          </ul>
        )}
        {!!checks?.length && (
          <p className="mt-3">
            <button type="button" onClick={() => download("/api/checks/export.csv").catch((e: Error) => setLoadError(e.message))} className="py-1 font-bold text-action underline underline-offset-4">Download my checks as a table (CSV)</button>
          </p>
        )}
      </section>

      <section aria-labelledby="your-account" className="pt-4">
        <h2 id="your-account" className="text-xl font-bold">Your account</h2>
        <dl className="mt-2 divide-y-2 divide-sky border-y-2 border-sky">
          {[["Email", user.email], ["You read the notice on", dateText(user.noticeAcceptedAt!)]].map(([k, v]) => (
            <div key={k} className="py-3"><dt className="text-quiet">{k}</dt><dd className="font-bold wrap-anywhere">{v}</dd></div>
          ))}
        </dl>
      </section>
      <Problem error={error} />
      <Button look="second" busy={busy} onClick={() => run(async () => { await post("/logout"); end(); navigate("/", { replace: true, state: { message: "You are logged out on this device." } }); })}>Log out</Button>
      <p><TextLink to="/how-it-works">How the checks work</TextLink></p>
      {user.role === "admin" && <p><TextLink to="/admin">Administration</TextLink></p>}
      <p><TextLink to="/delete-account">Delete my account</TextLink></p>
    </Screen>
  );
}
