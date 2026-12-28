import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { BOTH_TEXT, bothNextStep, estimateText, NEXT_STEP_TITLE, NOT_A_DIAGNOSIS, performanceText, RESULT_TITLE, TOO_DIFFERENT, URGENT } from "@app/shared";
import { Screen } from "../components/Shell.tsx";
import { Button, ButtonLink, dateText, Problem } from "../components/ui.tsx";
import { download, request, type CheckAnswer, type PairAnswer } from "../lib/api.ts";
import { whoText } from "../lib/checks.ts";
import { useSubmit } from "../lib/useSubmit.ts";

const performanceOf = ({ check, about }: CheckAnswer) => ({
  people: check.type === "speech" ? about.speakers : about.people,
  foundSignsInAD: about.foundSignsInAD, foundSignsInCN: about.foundSignsInCN,
  wrong: about.wrong ?? 1 - about.accuracy, cutoff: about.cutoff, version: check.modelVersion,
});

/** One check's own result, in the same words as its own result page */
function CheckCard({ name, answer, children }: { name: string; answer: CheckAnswer | null; children?: React.ReactNode }) {
  const c = answer?.check;
  const done = c?.status === "done" && (c.result === "signs" || c.result === "noClearSigns");
  return (
    <section className="rounded-lg border-2 border-sky px-4 py-3">
      <h2 className="text-lg font-bold">{name}</h2>
      {done && answer && (
        <>
          <p className="mt-1 font-bold">{RESULT_TITLE[c.result as "signs" | "noClearSigns"]}</p>
          <p className="mt-1">The check's estimate: {estimateText(c.probability!)}. {performanceText(performanceOf(answer), c.type)}</p>
          <p className="mt-1 text-quiet">Model {c.modelVersion}. <Link to={`/checks/${c.id}`} className="font-bold text-action underline underline-offset-4">Full result</Link></p>
        </>
      )}
      {c?.result === "tooDifferent" && <p className="mt-1">No result. {TOO_DIFFERENT.why}</p>}
      {children}
    </section>
  );
}

// "Both checks": the two results side by side, and one next step from the either-positive rule. Not late fusion.
export function Both() {
  const { pairId } = useParams();
  const navigate = useNavigate();
  const [answer, setAnswer] = useState<PairAnswer | null>(null);
  const [loadError, setLoadError] = useState<string>();
  const [asking, setAsking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string>();
  const { busy, error, run } = useSubmit();

  useEffect(() => {
    let timer = 0;
    let open = true;
    const load = () => request<PairAnswer>("GET", `/api/checks/pair/${pairId}`).then(
      (a) => { if (!open) return; setAnswer(a); if (a.summary.kind === "waiting") timer = window.setTimeout(load, 1500); },
      (e: Error) => open && setLoadError(e.message),
    );
    void load();
    return () => { open = false; clearTimeout(timer); };
  }, [pairId]);

  if (loadError) return <Screen title="These checks cannot be opened" text={<p>{loadError}</p>}><ButtonLink to="/account">Back to my checks</ButtonLink></Screen>;
  if (!answer) return <p className="text-quiet">Loading…</p>;

  const { summary, mri, speech } = answer;
  const mriResult = mri.check.result as "signs" | "noClearSigns";
  const speechCheck = speech?.check;
  const againState = { caseId: answer.case.id, code: answer.case.code, pairId: answer.pairId, forWhom: answer.case.forWhom };
  const signs = summary.kind === "signs" || (summary.kind === "mriOnly" && mriResult === "signs");

  const getReport = async () => {
    setDownloading(true);
    setDownloadError(undefined);
    try { await download(`/api/checks/pair/${answer.pairId}/report`); } catch (e) { setDownloadError((e as Error).message); } finally { setDownloading(false); }
  };

  return (
    <Screen title={summary.title} petals={summary.kind === "waiting" ? 3 : 5} text={<p className="text-quiet">Both checks, {dateText(mri.check.createdAt)}. {whoText(answer.case)}</p>}>
      {summary.kind !== "waiting" && (
        <div className={`rounded-lg border-l-4 px-4 py-3 ${signs ? "border-sun bg-sun/15" : "border-petal bg-sky/40"}`}>
          <h2 className="text-lg font-bold">{NEXT_STEP_TITLE}</h2>
          <p>{bothNextStep(summary, mriResult)}</p>
          <p className="mt-2">{URGENT}</p>
        </div>
      )}
      {summary.notes.map((n) => <p key={n} className="rounded-lg border-2 border-sun px-4 py-3 font-bold">{n}</p>)}

      <CheckCard name="MRI check" answer={mri} />
      <CheckCard name="Speech check" answer={speech}>
        {speechCheck?.status === "processing" && (
          <div className="mt-2 space-y-2">
            <div role="progressbar" aria-valuenow={Math.round(speechCheck.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress" className="h-3 overflow-hidden rounded-full bg-sky">
              <div className="h-full bg-petal transition-[width] duration-700" style={{ width: `${Math.round(speechCheck.progress * 100)}%` }} />
            </div>
            <p aria-live="polite">{speechCheck.stage || "Waiting"}</p>
          </div>
        )}
        {speechCheck?.status === "failed" && <p className="mt-1">{speechCheck.failReason}</p>}
        {!speechCheck && <p className="mt-1">Not done yet.</p>}
        {(!speechCheck || speechCheck.status === "failed" || speechCheck.result === "tooDifferent") && (
          <div className="mt-3"><ButtonLink look="second" to="/check/speech" state={againState}>{speechCheck ? "Record again" : "Do the speech check"}</ButtonLink></div>
        )}
      </CheckCard>

      <div>
        <h2 className="text-lg font-bold">{NOT_A_DIAGNOSIS}</h2>
        <p>Only a doctor can find out what causes memory problems. {BOTH_TEXT.notCombined}</p>
      </div>

      {summary.kind !== "waiting" && (
        <div>
          <Button look="second" busy={downloading} onClick={getReport}>Download the report for the doctor (PDF)</Button>
          {downloadError && <p role="alert" className="mt-1.5 font-bold text-alarm">{downloadError}</p>}
          <p className="mt-1.5 text-quiet">One page with both results.</p>
        </div>
      )}
      <ButtonLink look="second" to="/account">Back to my checks</ButtonLink>
      <Problem error={error} />
      {!asking ? (
        <p><button type="button" onClick={() => setAsking(true)} className="py-1 font-bold text-alarm underline underline-offset-4">Delete both checks</button></p>
      ) : (
        <div className="space-y-3 rounded-lg border-2 border-alarm px-4 py-3">
          <p className="font-bold">Delete both checks for good?</p>
          <Button look="danger" busy={busy} onClick={() => run(async () => { await request("DELETE", `/api/checks/pair/${answer.pairId}`); navigate("/account", { replace: true, state: { message: "Both checks are deleted." } }); })}>Delete them</Button>
          <Button look="second" onClick={() => setAsking(false)}>Keep them</Button>
        </div>
      )}
    </Screen>
  );
}
