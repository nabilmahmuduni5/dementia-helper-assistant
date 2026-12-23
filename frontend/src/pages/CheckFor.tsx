import { useState } from "react";
import { useNavigate } from "react-router";
import { Screen } from "../components/Shell.tsx";
import { Button, ButtonLink, Choices } from "../components/ui.tsx";
import type { ForWhom } from "../lib/api.ts";

// FR-06 and FR-09: who the check is for. A name is never asked.
export function CheckFor() {
  const navigate = useNavigate();
  const [forWhom, setForWhom] = useState<ForWhom | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string>();
  const [consentError, setConsentError] = useState<string>();
  const go = () => {
    if (!forWhom) return setError("Choose one.");
    if (forWhom === "other" && !agreed) return setConsentError("Check someone else only if they agreed to it.");
    navigate("/check/mri", { state: { forWhom, consent: forWhom === "other" } });
  };
  return (
    <Screen title="Who is this check for?" petals={forWhom ? 5 : 2} text={<p>We never ask for a name. Each person gets a code, such as C-0001.</p>}>
      <Choices<ForWhom>
        legend="Choose one"
        value={forWhom}
        onChange={(v) => { setForWhom(v); setError(undefined); }}
        error={error}
        options={[
          { value: "me", label: "Me" },
          { value: "other", label: "Someone else", text: "For example a parent you are helping." },
          { value: "example", label: "Just try it", text: "With invented example numbers that belong to nobody." },
        ]}
      />
      {forWhom === "other" && (
        <div>
          <label className="flex cursor-pointer items-start gap-3 rounded-lg border-2 border-line px-4 py-3">
            <input type="checkbox" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); setConsentError(undefined); }} className="mt-1 size-5 shrink-0 accent-action" />
            <span>This person knows about this check and agreed to it.</span>
          </label>
          {consentError && <p role="alert" className="mt-1.5 font-bold text-alarm">{consentError}</p>}
        </div>
      )}
      <Button onClick={go}>Continue</Button>
      <ButtonLink look="second" to="/account">Back</ButtonLink>
    </Screen>
  );
}
