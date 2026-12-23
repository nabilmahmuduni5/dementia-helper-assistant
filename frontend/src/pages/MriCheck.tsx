import { useMemo, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { EMPTY_INPUTS, EXAMPLE_INPUTS, fmt, INPUT_LABELS, judge, NUMBER_INPUTS, readMriCsv, type MriInputs, type NumberInput, type NumberKey } from "@app/shared";
import { Screen } from "../components/Shell.tsx";
import { Button, Choices, Field, Note, Problem } from "../components/ui.tsx";
import { request, type CheckAnswer, type ForWhom } from "../lib/api.ts";
import { useSubmit } from "../lib/useSubmit.ts";

interface Start { forWhom?: ForWhom; consent?: boolean; caseId?: string; code?: string }
type Texts = Record<NumberKey, string>;
type Apoe = "0" | "1" | "2" | "unknown";

const STEPS = ["Numbers from the brain scan report", "About the person", "Look it over"] as const;
const brainInputs = NUMBER_INPUTS.filter((i) => i.group === "brain");
const personInputs = NUMBER_INPUTS.filter((i) => i.group === "person");

const toText = (v: MriInputs): Texts => Object.fromEntries(NUMBER_INPUTS.map((i) => [i.key, v[i.key] === null ? "" : String(v[i.key])])) as Texts;
/** "1,474,255" and "1 474 255" are read as one number */
const toNumber = (s: string) => (s.trim() === "" ? null : Number(s.replace(/[,\s]/g, "")));

// FR-10 to FR-15: three short steps, then the result
export function MriCheck() {
  const start = (useLocation().state ?? {}) as Start;
  const navigate = useNavigate();
  const example = start.forWhom === "example";
  const [step, setStep] = useState(0);
  const [texts, setTexts] = useState<Texts>(toText(example ? EXAMPLE_INPUTS : EMPTY_INPUTS));
  const [apoe, setApoe] = useState<Apoe | null>(example ? String(EXAMPLE_INPUTS.apoeE4Count) as Apoe : null);
  const [sex, setSex] = useState<"female" | "male" | null>(example ? EXAMPLE_INPUTS.sex : null);
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [csvNote, setCsvNote] = useState<string>();
  const file = useRef<HTMLInputElement>(null);
  const { busy, error, fields, run } = useSubmit();

  const inputs: MriInputs = useMemo(() => ({
    ...(Object.fromEntries(NUMBER_INPUTS.map((i) => [i.key, toNumber(texts[i.key])])) as Record<NumberKey, number | null>),
    apoeE4Count: apoe === null || apoe === "unknown" ? null : (Number(apoe) as 0 | 1 | 2),
    sex,
  }), [texts, apoe, sex]);
  const { errors, warnings } = judge(inputs);

  if (!start.forWhom && !start.caseId) return <Navigate to="/check/new" replace />;

  const filled = NUMBER_INPUTS.filter((i) => texts[i.key].trim()).length + Number(apoe !== null) + Number(sex !== null);
  const errorOf = (key: string) => fields[key] ?? (shown.has(key) ? errors[key as keyof MriInputs] : undefined);
  const stepKeys = [brainInputs.map((i) => i.key), [...personInputs.map((i) => i.key), "apoeE4Count", "sex"], []][step]!;

  const next = () => {
    setShown(new Set([...shown, ...stepKeys]));
    if (stepKeys.some((k) => errors[k as keyof MriInputs])) return;
    setStep(step + 1);
    window.scrollTo(0, 0);
  };
  const send = () => run(async () => {
    const body = start.caseId ? { caseId: start.caseId, inputs } : { forWhom: start.forWhom, consent: start.consent, inputs };
    const r = await request<CheckAnswer>("POST", "/api/checks/mri", body);
    navigate(`/checks/${r.check.id}`, { replace: true });
  });

  const readCsv = async (f: File) => {
    const r = readMriCsv(await f.text());
    if (r.problem) return setCsvNote(r.problem);
    setTexts((t) => ({ ...t, ...Object.fromEntries(r.found.filter((k) => k in t).map((k) => [k, String(r.values[k])])) }));
    if (r.found.includes("sex")) setSex(r.values.sex);
    if (r.found.includes("apoeE4Count")) setApoe(String(r.values.apoeE4Count) as Apoe);
    setCsvNote(`Filled in from the file: ${r.found.map((k) => INPUT_LABELS[k]).join(", ")}. Check each number.`);
  };

  const field = (i: NumberInput) => (
    <Field
      key={i.key} label={i.label} unit={i.unit} inputMode="decimal" autoComplete="off"
      hint={i.hint}
      value={texts[i.key]}
      onChange={(e) => setTexts({ ...texts, [i.key]: e.target.value })}
      onBlur={() => texts[i.key].trim() && setShown(new Set([...shown, i.key]))}
      error={errorOf(i.key)}
      warning={warnings[i.key]}
    />
  );

  const who = start.code ? `Checking ${start.code.replace("-", "\u2011")} again.` : start.forWhom === "example" ? "Example: the numbers are invented. You can change them." : null;

  return (
    <Screen
      title={STEPS[step]!}
      petals={Math.round((filled / 9) * 5)}
      text={
        <>
          <p className="font-bold text-quiet">Step {step + 1} of 3</p>
          {who && <p>{who}</p>}
          {step === 0 && <p>You need an MRI report that lists brain volumes in mm³, as made by programs such as FreeSurfer. A doctor or scan centre can give you one. The pictures alone are not enough.</p>}
          {step === 1 && <p>Only sex is needed. Leave the rest empty if you don't know it.</p>}
          {step === 2 && <p>Check the numbers once more. Then see the result.</p>}
        </>
      }
    >
      {step === 0 && (
        <>
          <div>
            <Button look="second" onClick={() => file.current?.click()}>Fill in from a CSV file</Button>
            <input ref={file} type="file" accept=".csv,.txt,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void readCsv(f); e.target.value = ""; }} />
            <p className="mt-1.5 text-quiet">Optional. <a href="/example-brain-volumes.csv" download className="font-bold text-action underline underline-offset-4">Download an example file</a> to see the pattern.</p>
            {csvNote && <Note>{csvNote}</Note>}
          </div>
          {brainInputs.map(field)}
        </>
      )}
      {step === 1 && (
        <>
          <Choices<"female" | "male">
            legend="Sex" value={sex} onChange={(v) => { setSex(v); setShown(new Set([...shown, "sex"])); }} error={errorOf("sex")}
            options={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]}
          />
          {personInputs.map(field)}
          <Choices<Apoe>
            legend="APOE-ε4 gene copies" value={apoe} onChange={setApoe} error={errorOf("apoeE4Count")}
            options={[
              { value: "unknown", label: "I don't know", text: "Most people don't. This is fine." },
              { value: "0", label: "0 copies" },
              { value: "1", label: "1 copy" },
              { value: "2", label: "2 copies" },
            ]}
          />
        </>
      )}
      {step === 2 && (
        <>
          <dl className="divide-y-2 divide-sky border-y-2 border-sky">
            {NUMBER_INPUTS.map((i) => (
              <div key={i.key} className="py-2.5">
                <dt className="text-quiet">{i.label}</dt>
                <dd className="font-bold">{inputs[i.key] === null ? "Not given" : `${fmt(inputs[i.key]!)} ${i.unit}`}</dd>
                {warnings[i.key] && <dd><Note>{warnings[i.key]}</Note></dd>}
              </div>
            ))}
            <div className="py-2.5"><dt className="text-quiet">APOE-ε4 gene copies</dt><dd className="font-bold">{inputs.apoeE4Count ?? "Not given"}</dd></div>
            <div className="py-2.5"><dt className="text-quiet">Sex</dt><dd className="font-bold">{sex === "female" ? "Female" : "Male"}</dd></div>
          </dl>
          <Problem error={error} />
          {Object.keys(fields).length > 0 && <p role="alert" className="font-bold text-alarm">Some values need attention. Go back and check them.</p>}
          <Button busy={busy} onClick={send}>See the result</Button>
        </>
      )}
      {step < 2 && <Button onClick={next}>Next</Button>}
      {step > 0
        ? <Button look="second" onClick={() => { setStep(step - 1); window.scrollTo(0, 0); }}>Back</Button>
        : <Button look="second" onClick={() => navigate(-1)}>Back</Button>}
    </Screen>
  );
}
