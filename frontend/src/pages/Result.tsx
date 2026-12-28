import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { TOO_DIFFERENT, diagnosisNote, fmt, INPUT_LABELS, NEXT_STEP_TITLE, nextStep, NOT_A_DIAGNOSIS, NUMBER_INPUTS, performanceText, REASON_LABELS, SEPARATE, URGENT } from "@app/shared";
import { Screen } from "../components/Shell.tsx";
import { Button, ButtonLink, dateText, Note, Problem } from "../components/ui.tsx";
import { download as fetchFile, request, type CheckAnswer } from "../lib/api.ts";
import { clock } from "../lib/audio.ts";
import { estimateText, RESULT_TITLE, TYPE_NAME, whoText } from "../lib/checks.ts";
import { useSubmit } from "../lib/useSubmit.ts";

// FR-12, FR-13, FR-14 and FR-30 to FR-32: the result in plain words, the next step, and the details below
export function Result() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [answer, setAnswer] = useState<CheckAnswer | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string>();
  const { busy, error, run } = useSubmit();

  // FR-19: while a speech check is worked out, ask every 1.5 seconds how far it is
  useEffect(() => {
    let timer = 0;
    let open = true;
    const load = () =>
      request<CheckAnswer>("GET", `/api/checks/${id}`).then(
        (a) => { if (!open) return; setAnswer(a); if (a.check.status === "processing") timer = window.setTimeout(load, 1500); },
        (e: Error) => open && setLoadError(e.message),
      );
    void load();
    return () => { open = false; clearTimeout(timer); };
  }, [id]);

  if (loadError) return <Screen title="This check cannot be opened" text={<p>{loadError}</p>}><ButtonLink to="/account">Back to my checks</ButtonLink></Screen>;
  if (!answer) return <p className="text-quiet">Loading…</p>;

  const { check, about } = answer;
  const speech = check.type === "speech";
  const againLink = { to: speech ? "/check/speech" : "/check/mri", state: { caseId: check.case.id, code: check.case.code } };

  if (check.status === "processing") {
    const pct = Math.round(check.progress * 100);
    return (
      <Screen title="Listening to the recording" petals={Math.max(1, Math.round(check.progress * 5))} text={<p>This takes about a minute. You can leave this page: the result will be in your checks.</p>}>
        <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress" className="h-4 overflow-hidden rounded-full bg-sky">
          <div className="h-full bg-petal transition-[width] duration-700" style={{ width: `${pct}%` }} />
        </div>
        <p aria-live="polite" className="font-bold">{check.stage || "Waiting"} ({pct}%)</p>
        <ButtonLink look="second" to="/account">Back to my checks</ButtonLink>
      </Screen>
    );
  }
  if (check.status === "failed") {
    return (
      <Screen title="This recording could not be checked" petals={0} text={<p>{check.failReason}</p>}>
        <ButtonLink {...againLink}>Record again</ButtonLink>
        <ButtonLink look="second" to="/account">Back to my checks</ButtonLink>
        <Problem error={error} />
        <Button look="second" busy={busy} onClick={() => run(async () => { await request("DELETE", `/api/checks/${check.id}`); navigate("/account", { replace: true, state: { message: "The check is deleted." } }); })}>Delete it</Button>
      </Screen>
    );
  }

  if (check.result === "tooDifferent") {
    const d = check.distance;
    return (
      <Screen title={TOO_DIFFERENT.title} petals={2} text={<p className="text-quiet">{TYPE_NAME[check.type]}, {dateText(check.createdAt)}. {whoText(check.case)}</p>}>
        <p>{TOO_DIFFERENT.why}</p>
        <div className="rounded-lg border-l-4 border-petal bg-sky/40 px-4 py-3">
          <h2 className="text-lg font-bold">{NEXT_STEP_TITLE}</h2>
          <p>{TOO_DIFFERENT.next}</p>
          <p className="mt-2">{URGENT}</p>
        </div>
        <details className="rounded-lg border-2 border-sky px-4 py-3">
          <summary className="cursor-pointer text-lg font-bold text-action">More details</summary>
          <div className="mt-3 space-y-3">
            <p>The speech check learned from {about.speakers} English speakers, mostly older Americans, in old interview recordings. Before it gives a result, it measures how far a recording is from all of them. The limits were measured on ADReSSo speakers it had not heard, and nearly all of them pass.</p>
            {d && <p className="tabular-nums">Distance along the main patterns: {d.t2} (limit {d.t2Limit}). What those patterns cannot explain: {d.q} (limit {d.qLimit}).</p>}
            <p><b>Recording:</b> {clock(check.inputs.seconds)} long, with about {clock(check.inputs.speechSeconds)} of speech. It was deleted as soon as the check was done.</p>
            <p className="text-quiet">Model {check.modelVersion}. <Link to="/models/speech" className="font-bold text-action underline underline-offset-4">About this model</Link></p>
          </div>
        </details>
        <ButtonLink {...againLink}>Record again</ButtonLink>
        <ButtonLink look="second" to="/account">Back to my checks</ButtonLink>
        <Problem error={error} />
        <Button look="second" busy={busy} onClick={() => run(async () => { await request("DELETE", `/api/checks/${check.id}`); navigate("/account", { replace: true, state: { message: "The check is deleted." } }); })}>Delete this check</Button>
      </Screen>
    );
  }

  const signs = check.result === "signs";
  const performance = {
    people: speech ? about.speakers : about.people,
    foundSignsInAD: about.foundSignsInAD,
    foundSignsInCN: about.foundSignsInCN,
    wrong: about.wrong ?? 1 - about.accuracy,
    cutoff: about.cutoff,
    version: check.modelVersion,
  };
  const download = async () => {
    setDownloading(true);
    setDownloadError(undefined);
    try {
      await fetchFile(`/api/checks/${check.id}/report`);
    } catch (e) {
      setDownloadError((e as Error).message);
    } finally {
      setDownloading(false);
    }
  };
  const remove = () => run(async () => {
    await request("DELETE", `/api/checks/${check.id}`);
    navigate("/account", { replace: true, state: { message: "The check is deleted." } });
  });

  return (
    <Screen title={RESULT_TITLE[check.result as "signs" | "noClearSigns"]} petals={5} text={<p className="text-quiet">{TYPE_NAME[check.type]}, {dateText(check.createdAt)}. {whoText(check.case)}</p>}>
      {check.case.forWhom === "example" && <Note>Example: these numbers are invented and belong to nobody.</Note>}

      <div className={`rounded-lg border-l-4 px-4 py-3 ${signs ? "border-sun bg-sun/15" : "border-petal bg-sky/40"}`}>
        <h2 className="text-lg font-bold">{NEXT_STEP_TITLE}</h2>
        <p>{nextStep(check.result as "signs" | "noClearSigns", check.type)}</p>
        <p className="mt-2">{URGENT}</p>
      </div>

      <div>
        <h2 className="text-lg font-bold">{NOT_A_DIAGNOSIS}</h2>
        <p>{diagnosisNote(check.result as "signs" | "noClearSigns")} {performanceText(performance, check.type)}</p>
        <p className="mt-2 text-quiet">{SEPARATE(check.type)} Model version: {check.modelVersion}. <Link to={`/models/${check.type}`} className="font-bold text-action underline underline-offset-4">About this model</Link></p>
      </div>

      <div>
        <Button look="second" busy={downloading} onClick={download}>Download the report for the doctor (PDF)</Button>
        {downloadError && <p role="alert" className="mt-1.5 font-bold text-alarm">{downloadError}</p>}
        <p className="mt-1.5 text-quiet">One page, with the result and the numbers. Print it or show it on your phone.</p>
      </div>

      <details className="rounded-lg border-2 border-sky px-4 py-3 open:pb-4">
        <summary className="cursor-pointer text-lg font-bold text-action">More details</summary>
{speech ? (
        <div className="mt-3 space-y-4">
          <div>
            <h3 className="font-bold">The check's estimate: {estimateText(check.probability!)}</h3>
            <p>Estimates of {Math.round(about.cutoff * 100)} in 100 or more count as signs.</p>
          </div>
          <p><b>Recording:</b> {clock(check.inputs.seconds)} long, with about {clock(check.inputs.speechSeconds)} of speech. It was deleted as soon as the result was ready.</p>
          <p>This check listens to the sound of the voice. It cannot say which part of the speech mattered.</p>
          <p className="text-quiet">Model {check.modelVersion}, from the thesis: WavLM and logistic regression, trained on {about.speakers} English speakers (ADReSSo). They described a different picture, so results here may be less reliable. It compares Alzheimer's disease with healthy ageing only.</p>
        </div>
        ) : (
        <div className="mt-3 space-y-4">
            <div>
              <h3 className="font-bold">The check's estimate: {estimateText(check.probability!)}</h3>
              <p>Estimates of {Math.round(about.cutoff * 100)} in 100 or more count as signs. The estimate comes from the thesis data, where {Math.round(about.adShare * 10)} in 10 people had Alzheimer's disease. Among people in general it is much rarer, so the real chance is usually lower.</p>
            </div>
            <div>
              <h3 className="font-bold">What moved the estimate most</h3>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {check.topReasons.map((r) => (
                  <li key={r.input}>{REASON_LABELS[r.input] ?? r.input}: {r.direction === "raises" ? "pointed towards signs" : "pointed away from signs"}</li>
                ))}
              </ul>
            </div>
            {check.filledInputs.length > 0 && (
              <p><b>Not given:</b> {check.filledInputs.map((k) => INPUT_LABELS[k]).join(", ")}. The middle value of the thesis data was used instead, so these did not count as reasons.</p>
            )}
            {check.warnings.length > 0 && (
              <p><b>Outside what the check learned from:</b> {check.warnings.map((k) => INPUT_LABELS[k]).join(", ")}. The result may be less reliable.</p>
            )}
            <div>
              <h3 className="font-bold">Numbers entered</h3>
              <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                {NUMBER_INPUTS.map((i) => [
                  <dt key={i.key + "t"} className="text-quiet">{i.label}</dt>,
                  <dd key={i.key + "d"} className="text-right">{check.inputs[i.key] === null ? "Not given" : `${fmt(check.inputs[i.key]!)} ${i.unit}`}</dd>,
                ])}
                <dt className="text-quiet">APOE-ε4 gene copies</dt><dd className="text-right">{check.inputs.apoeE4Count ?? "Not given"}</dd>
                <dt className="text-quiet">Sex</dt><dd className="text-right">{check.inputs.sex === "female" ? "Female" : "Male"}</dd>
              </dl>
            </div>
            <p className="text-quiet">Model {check.modelVersion}, from the thesis: logistic regression trained on {fmt(about.visits)} visits of {fmt(about.people)} people (OASIS-3). It compares Alzheimer's disease with healthy ageing only.</p>
          </div>
        )}
      </details>

      {check.pairId && <ButtonLink to={`/both/${check.pairId}`}>See both checks together</ButtonLink>}
      <ButtonLink look={check.pairId ? "second" : "main"} {...againLink}>Check this person again</ButtonLink>
      <ButtonLink look="second" to="/account">Back to my checks</ButtonLink>
      <Problem error={error} />
      {!asking ? (
        <p><button type="button" onClick={() => setAsking(true)} className="py-1 font-bold text-alarm underline underline-offset-4">Delete this check</button></p>
      ) : (
        <div className="space-y-3 rounded-lg border-2 border-alarm px-4 py-3">
          <p className="font-bold">Delete this check for good?</p>
          <Button look="danger" busy={busy} onClick={remove}>Delete it</Button>
          <Button look="second" onClick={() => setAsking(false)}>Keep it</Button>
        </div>
      )}
    </Screen>
  );
}
