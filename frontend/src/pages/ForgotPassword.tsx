import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Screen } from "../components/Shell.tsx";
import { Button, ButtonLink, Field, Form, passwordHint, TextLink } from "../components/ui.tsx";
import { post } from "../lib/api.ts";
import { useLogin } from "../lib/login.tsx";
import { useSubmit } from "../lib/useSubmit.ts";

// FR-04, first step
export function ForgotPassword() {
  const { busy, error, fields, run } = useSubmit();
  const [sentTo, setSentTo] = useState("");
  if (sentTo) {
    return (
      <Screen title="Look in your email" text={<><p>If <b className="wrap-anywhere">{sentTo}</b> has an account, a message is on its way. Open the link in it to choose a new password.</p><p>The link works for 30 minutes. Nothing there? Look in the spam folder.</p></>}>
        <ButtonLink to="/login">Back to log in</ButtonLink>
        <p><button type="button" onClick={() => setSentTo("")} className="py-1 font-bold text-action underline underline-offset-4">Use a different email</button></p>
      </Screen>
    );
  }
  return (
    <Screen title="Forgot your password?" text={<p>That happens. Type your email and we send you a link to choose a new one.</p>}>
      <Form error={error} onSend={(v) => run(async () => { await post("/forgot-password", v); setSentTo(v.email!.trim()); })}>
        <Field label="Email" name="email" type="email" autoComplete="email" error={fields.email} />
        <Button type="submit" busy={busy}>Send the link</Button>
      </Form>
      <p><TextLink to="/login">Back to log in</TextLink></p>
    </Screen>
  );
}

// FR-04, second step: opened from the email
export function NewPassword() {
  const token = useLocation().hash.slice(1);
  const { end } = useLogin();
  const navigate = useNavigate();
  const { busy, error, fields, run } = useSubmit();
  const [password, setPassword] = useState("");
  if (!token || error?.code === "LINK_EXPIRED") {
    return <Screen title="This link no longer works" text={<p>A link works once and for 30 minutes. You can ask for a new one.</p>} petals={0}><ButtonLink to="/forgot-password">Send me a new link</ButtonLink></Screen>;
  }
  return (
    <Screen title="Choose a new password" text={<p>For your safety, this logs you out on all your devices.</p>} petals={Math.min(5, Math.floor(password.length / 2))}>
      <Form error={error} onSend={(v) => run(async () => { await post("/reset-password", { token, password: v.password }); end(); navigate("/login", { replace: true, state: { message: "Your new password is saved. Log in with it now." } }); })}>
        <Field label="New password" name="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint={passwordHint(password)} error={password.length >= 10 ? undefined : fields.password} />
        <Button type="submit" busy={busy}>Save new password</Button>
      </Form>
    </Screen>
  );
}
