import { useNavigate } from "react-router";
import { Screen } from "../components/Shell.tsx";
import { Button, Problem, TextLink } from "../components/ui.tsx";
import { post } from "../lib/api.ts";
import { useLogin } from "../lib/login.tsx";
import { useSubmit } from "../lib/useSubmit.ts";

export function Account() {
  const { user, end } = useLogin();
  const navigate = useNavigate();
  const { busy, error, run } = useSubmit();
  if (!user) return null;
  const read = new Date(user.noticeAcceptedAt!).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  return (
    <Screen title={`Hello, ${user.name}`} text={<p>Your account is ready. Two checks are still being built: a speech check, where you describe a picture aloud, and an MRI check, where you enter numbers from a brain scan report.</p>}>
      <dl className="divide-y-2 divide-sky border-y-2 border-sky">
        {[["Name", user.name], ["Email", user.email], ["You read the notice on", read]].map(([k, v]) => (
          <div key={k} className="py-3"><dt className="text-quiet">{k}</dt><dd className="font-bold wrap-anywhere">{v}</dd></div>
        ))}
      </dl>
      <Problem error={error} />
      <Button look="second" busy={busy} onClick={() => run(async () => { await post("/logout"); end(); navigate("/", { replace: true, state: { message: "You are logged out on this device." } }); })}>Log out</Button>
      <p><TextLink to="/delete-account">Delete my account</TextLink></p>
    </Screen>
  );
}
