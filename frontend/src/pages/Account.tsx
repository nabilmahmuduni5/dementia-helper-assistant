import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { BOTH_TEXT, combine } from "@app/shared";
import { Screen } from "../components/Shell.tsx";
import { Button, ButtonLink, Card, dateText, Problem, TextLink } from "../components/ui.tsx";
import { download, post, request, type CheckSummary } from "../lib/api.ts";
import { shortText, TYPE_NAME, whoText } from "../lib/checks.ts";
import { useLogin } from "../lib/login.tsx";
import { useSubmit } from "../lib/useSubmit.ts";

/** The two checks of one "Both checks" session are shown as one row */
function group(checks: CheckSummary[]) {
  const out: { pairId: string | null; items: CheckSummary[] }[] = [];
  for (const c of checks) {
    const g = c.pairId ? out.find((o) => o.pairId === c.pairId) : undefined;
    if (g) g.items.push(c);
    else out.push({ pairId: c.pairId, items: [c] });
  }
  return out;
}
/** The same either-positive rule as the "Both checks" page, for the list */
function bothShort(items: CheckSummary[]) {
  const mri = items.find((c) => c.type === "mri");
  const speech = items.find((c) => c.type === "speech"); // newest first
  if (speech?.status === "processing") return BOTH_TEXT.short.waiting;
  const outcome = !speech ? "notDone" : speech.status === "failed" ? "failed" : (speech.result as "signs" | "noClearSigns" | "tooDifferent");
  const s = combine(mri!.result as "signs" | "noClearSigns", outcome);
  return s.kind === "mriOnly" ? `${BOTH_TEXT.short.mriOnly}; MRI: ${mri!.result === "signs" ? "signs" : "no clear signs"}` : BOTH_TEXT.short[s.kind];
}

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
            {group(checks).map((g) =>
              g.pairId ? (
                <li key={g.pairId}>
                  <Card to={`/both/${g.pairId}`}>
                    <span className="block font-bold">{bothShort(g.items)}</span>
                    <span className="block text-quiet">Both checks, {dateText(g.items.at(-1)!.createdAt)}. {whoText(g.items[0]!.case)}</span>
                  </Card>
                </li>
              ) : (
                <li key={g.items[0]!.id}>
                  <Card to={`/checks/${g.items[0]!.id}`}>
                    <span className="block font-bold">{shortText(g.items[0]!)}</span>
                    <span className="block text-quiet">{TYPE_NAME[g.items[0]!.type]}, {dateText(g.items[0]!.createdAt)}. {whoText(g.items[0]!.case)}</span>
                  </Card>
                </li>
              ),
            )}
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
