import { Link } from "react-router";
import { BarChart } from "../components/BarChart.tsx";
import { Screen } from "../components/Shell.tsx";
import { ButtonLink } from "../components/ui.tsx";
import { LEAKAGE, STUDIES, type Outcome } from "../data/studies.ts";
import { useLogin } from "../lib/login.tsx";

/** FR-25: every outcome gets the same badge, so a result that did not work is as easy to see as one that did */
const OutcomeBadge = ({ outcome }: { outcome: Outcome }) => (
  <p className="inline-block rounded-full border-2 border-ink px-3 py-0.5 font-bold">Result: {outcome}</p>
);

// FR-24: the four thesis studies in plain words, without login
export function HowItWorks() {
  const { user } = useLogin();
  return (
    <Screen
      title="How the checks work"
      text={
        <>
          <p>The checks in this app come from a student thesis. It tested what computers can and cannot do to find dementia, in four studies.</p>
          <p>Every model was tested only on people it had never seen before. Studies that did not work are shown as clearly as the ones that did, because they matter just as much.</p>
        </>
      }
    >
      <section aria-labelledby="strict" className="space-y-3">
        <h2 id="strict" className="text-xl font-bold">Why strict testing matters</h2>
        <p>The first version of this project was right 100% of the time. That was too good to be true. It had been given the answer by mistake (a memory test score), and the same patients were in both the learning and the test data. With these mistakes removed, it was barely better than guessing.</p>
        <BarChart {...LEAKAGE} />
        <p>Many published studies report very high numbers. Some may have made the same mistakes.</p>
      </section>

      <p className="rounded-lg bg-sky/40 px-4 py-3"><b>How to read the charts:</b> most use a score called AUC. It says how often a model ranks a person with the illness above a person without it. 0.5 is pure guessing, 1 is perfect. Above 0.8 is good, above 0.9 very good.</p>

      {STUDIES.map((s) => (
        <section key={s.id} aria-labelledby={s.id} className="space-y-3 border-t-2 border-sky pt-6">
          <p className="font-bold text-quiet">Study {s.number} of 4</p>
          <h2 id={s.id} className="text-xl font-bold">{s.question}</h2>
          <OutcomeBadge outcome={s.outcome} />
          <p><b>What was done:</b> {s.how}</p>
          <p><b>What was found:</b> {s.found}</p>
          {s.charts.map((c) => <BarChart key={c.title} {...c} />)}
          <p><b>What it means for the app:</b> {s.forTheApp}</p>
        </section>
      ))}

      <section aria-labelledby="sum" className="space-y-3 border-t-2 border-sky pt-6">
        <h2 id="sum" className="text-xl font-bold">In short</h2>
        <p>In all four studies, the more complex method was not clearly better than the simple one. Careful testing mattered more than clever models.</p>
        <h2 className="pt-2 text-xl font-bold">The models in the app</h2>
        <ul className="space-y-2.5">
          <li><Link to="/models/mri" className="block rounded-lg border-2 border-sky px-4 py-3 hover:border-action"><b>MRI model</b><span className="block text-quiet">Training data, how well it did, and its limits</span></Link></li>
          <li><Link to="/models/speech" className="block rounded-lg border-2 border-sky px-4 py-3 hover:border-action"><b>Speech model</b><span className="block text-quiet">Training data, how well it did, and its limits</span></Link></li>
        </ul>
      </section>
      <ButtonLink look="second" to={user ? "/account" : "/"}>Back</ButtonLink>
    </Screen>
  );
}
