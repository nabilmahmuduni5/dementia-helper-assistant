import { useNavigate } from "react-router";
import { Screen } from "../components/Shell.tsx";
import { Button, ButtonLink, Field, Form } from "../components/ui.tsx";
import { post } from "../lib/api.ts";
import { useLogin } from "../lib/login.tsx";
import { useSubmit } from "../lib/useSubmit.ts";

// FR-05
export function DeleteAccount() {
  const { end } = useLogin();
  const navigate = useNavigate();
  const { busy, error, fields, run } = useSubmit();
  return (
    <Screen title="Delete your account?" petals={0} text={<p>Your account and everything saved in it will be gone for good, on all your devices. Nobody can bring it back.</p>}>
      <Form error={error} onSend={(v) => run(async () => { await post("/delete-account", v); end(); navigate("/", { replace: true, state: { message: "Your account is deleted." } }); })}>
        <Field label="Type your password to confirm" name="password" type="password" autoComplete="current-password" error={fields.password} />
        <Button type="submit" look="danger" busy={busy}>Delete my account</Button>
      </Form>
      <ButtonLink look="second" to="/account">Keep my account</ButtonLink>
    </Screen>
  );
}
