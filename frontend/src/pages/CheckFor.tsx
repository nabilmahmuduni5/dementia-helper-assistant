import { useState } from "react";
import { useNavigate } from "react-router";
import { Screen } from "../components/Shell.tsx";
import { Button, ButtonLink, Choices } from "../components/ui.tsx";
import type { CheckType, ForWhom } from "../lib/api.ts";

type Choice = CheckType | "both";

// FR-06 and FR-09: which check, and who it is for. A name is never asked.
export function CheckFor() {
  const navigate = useNavigate();
  const [type, setType] = useState<Choice | null>(null);
  const [forWhom, setForWhom] = useState<ForWhom | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [errors, setErrors] = useState<{ type?: string; forWhom?: string; consent?: string }>({});
  const go = () => {
    const e = {
      type: type ? undefined : "Choose one.",
      forWhom: forWhom ? undefined : "Choose one.",
      consent: forWhom === "other" && !agreed ? "Check someone else only if they agreed to it." : undefined,
    };
    setErrors(e);
    if (e.type || e.forWhom || e.consent) return;
    // "Both checks" starts with the MRI check; the speech check then joins the same session
    navigate(type === "speech" ? "/check/speech" : "/check/mri", { state: { forWhom, consent: forWhom === "other", pair: type === "both" } });
  };
  const people: { value: ForWhom; label: string; text?: string }[] = [
    { value: "me", label: "Me" },
    { value: "other", label: "Someone else", text: "For example a parent you are helping." },
  ];
  if (type === "mri") people.push({ value: "example", label: "Just try it", text: "With invented example numbers that belong to nobody." });
  return (
    <Screen title="Start a check" petals={Number(!!type) * 2 + Number(!!forWhom) * 3} text={<p>We never ask for a name. Each person gets a code, such as C-0001.</p>}>
      <Choices<Choice>
        legend="Which check?"
        value={type}
        onChange={(v) => { setType(v); if (v !== "mri" && forWhom === "example") setForWhom(null); setErrors({ ...errors, type: undefined }); }}
        error={errors.type}
        options={[
          { value: "speech", label: "Speech check", text: "Describe a picture aloud for 1 to 2 minutes. You only need a microphone." },
          { value: "mri", label: "MRI check", text: "Enter numbers from a brain scan report." },
          { value: "both", label: "Both checks", text: "First the MRI numbers, then describe a picture. You see both results side by side." },
        ]}
      />
      <Choices<ForWhom>
        legend="Who is it for?"
        value={forWhom}
        onChange={(v) => { setForWhom(v); setErrors({ ...errors, forWhom: undefined }); }}
        error={errors.forWhom}
        options={people}
      />
      {forWhom === "other" && (
        <div>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border-2 border-line px-4 py-3">
            <input type="checkbox" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); setErrors({ ...errors, consent: undefined }); }} className="mt-1 size-5 shrink-0 accent-action" />
            <span>This person knows about this check and agreed to it.</span>
          </label>
          {errors.consent && <p role="alert" className="mt-1.5 font-bold text-alarm">{errors.consent}</p>}
        </div>
      )}
      <Button onClick={go}>Continue</Button>
      <ButtonLink look="second" to="/account">Back</ButtonLink>
    </Screen>
  );
}
