import { Flower } from "../components/Flower.tsx";
import { Screen } from "../components/Shell.tsx";
import { Button, Problem } from "../components/ui.tsx";
import { post, type User } from "../lib/api.ts";
import { useLogin } from "../lib/login.tsx";
import { useSubmit } from "../lib/useSubmit.ts";

const points = [
  ["It cannot say yes or no.", "Only a doctor can find out whether someone has dementia. The app can be wrong, also when a result looks good."],
  ["Worried? See a doctor.", "Go even if the app finds nothing. If someone is suddenly confused, get medical help at once."],
  ["Ask before you check someone else.", "Add another person's voice or scan numbers only if they agree."],
] as const;

// FR-03
export function Notice() {
  const { update } = useLogin();
  const { busy, error, run } = useSubmit();
  return (
    <Screen title="Please read this first" text={<p>This app looks for signs of dementia. Three things matter:</p>}>
      <ul className="space-y-5">
        {points.map(([title, text]) => (
          <li key={title} className="flex gap-4">
            <Flower className="mt-0.5 size-8 shrink-0" />
            <div><h2 className="text-lg font-bold">{title}</h2><p>{text}</p></div>
          </li>
        ))}
      </ul>
      <Problem error={error} />
      <Button busy={busy} onClick={() => run(async () => update((await post<{ user: User }>("/accept-notice")).user))}>I understand</Button>
    </Screen>
  );
}
