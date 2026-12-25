import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router";
import { MODEL_TEXT, type ModelList, type ModelVersion } from "@app/shared";
import { BarChart } from "../components/BarChart.tsx";
import { Screen } from "../components/Shell.tsx";
import { ButtonLink } from "../components/ui.tsx";
import { request } from "../lib/api.ts";

const inTen = (share: number) => `about ${Math.round(share * 10)} in 10`;
const oneIn = (share: number) => `about 1 in ${Math.round(1 / share)}`;

// FR-26: one page per model with its training data, performance and limits
export function ModelPage() {
  const { type } = useParams();
  const [list, setList] = useState<ModelList | null>(null);
  const [error, setError] = useState<string>();
  useEffect(() => {
    request<{ models: ModelList[] }>("GET", "/api/models").then((r) => setList(r.models.find((m) => m.type === type) ?? null), (e: Error) => setError(e.message));
  }, [type]);
  if (type !== "mri" && type !== "speech") return <Navigate to="/how-it-works" replace />;
  const text = MODEL_TEXT[type];
  const active: ModelVersion | undefined = list?.versions.find((v) => v.active);

  return (
    <Screen title={text.name} text={<p>{text.what}</p>}>
      <section className="space-y-2"><h2 className="text-xl font-bold">How it works</h2><p>{text.how}</p></section>
      <section className="space-y-2"><h2 className="text-xl font-bold">What it learned from</h2><p>{text.data}</p></section>

      <section className="space-y-3">
        <h2 className="text-xl font-bold">How well it did</h2>
        {error && <p role="alert" className="font-bold text-alarm">{error}</p>}
        {!list && !error && <p className="text-quiet">Loading…</p>}
        {active && (
          <>
            <p>In the thesis tests on {active.people.toLocaleString("en-US")} people it had not met before, it was wrong for {oneIn(active.wrong)} people. It found signs in {inTen(active.foundSignsInAD)} people with Alzheimer's disease, and wrongly found signs in {oneIn(active.foundSignsInCN)} people without it.</p>
            <BarChart
              title="Tests on people it had not met before"
              min={0} max={1} minLabel="0" maxLabel="all"
              bars={[
                { label: "People with Alzheimer's disease in whom it found signs", value: active.foundSignsInAD, shown: `${Math.round(active.foundSignsInAD * 100)} in 100` },
                { label: "People without it in whom it wrongly found signs", value: active.foundSignsInCN, shown: `${Math.round(active.foundSignsInCN * 100)} in 100` },
              ]}
            />
            <dl className="divide-y-2 divide-sky border-y-2 border-sky">
              {[
                ["Version in use", active.version],
                ["Made on", active.trainedOn || "Not recorded"],
                ["AUC (0.5 = guessing, 1 = perfect)", active.auc.toFixed(3)],
                ["Estimates that count as signs", `${Math.round(active.cutoff * 100)} in 100 or more`],
                ["Learned from", type === "mri" ? `${active.visits?.toLocaleString("en-US")} visits of ${active.people} people` : `${active.people} speakers`],
              ].map(([k, v]) => <div key={k} className="py-2.5"><dt className="text-quiet">{k}</dt><dd className="font-bold">{v}</dd></div>)}
            </dl>
          </>
        )}
        {list && !active && type === "speech" && (
          <p className="rounded-lg bg-sky/40 px-4 py-3">The speech model is not running on this server right now. In the thesis it reached an AUC of {MODEL_TEXT.speech.thesis.auc} and was right for {Math.round(MODEL_TEXT.speech.thesis.accuracy * 100)} in 100 of {MODEL_TEXT.speech.thesis.people} people.</p>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-bold">Limits</h2>
        <ul className="list-disc space-y-1.5 pl-5">{text.limits.map((l) => <li key={l}>{l}</li>)}</ul>
      </section>

      {list && list.versions.length > 1 && (
        <section className="space-y-2">
          <h2 className="text-xl font-bold">Other versions on this server</h2>
          <ul className="list-disc pl-5">{list.versions.filter((v) => !v.active).map((v) => <li key={v.version}>{v.version}, AUC {v.auc.toFixed(3)}</li>)}</ul>
        </section>
      )}
      <ButtonLink look="second" to="/how-it-works">Back to how the checks work</ButtonLink>
    </Screen>
  );
}
