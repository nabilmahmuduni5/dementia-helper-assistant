import { Screen } from "../components/Shell.tsx";
import { Button, Field, Form, TextLink } from "../components/ui.tsx";
import { post, type Session } from "../lib/api.ts";
import { useLogin } from "../lib/login.tsx";
import { useSubmit } from "../lib/useSubmit.ts";

// FR-02
export function Login() {
  const { start } = useLogin();
  const { busy, error, fields, run } = useSubmit();
  return (
    <Screen title="Log in" text={<p>You can stay logged in on your phone and your laptop at the same time.</p>}>
      <Form error={error} onSend={(v) => run(async () => start(await post<Session>("/login", v)))}>
        <Field label="Email" name="email" type="email" autoComplete="email" error={fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" error={fields.password} />
        <Button type="submit" busy={busy}>Log in</Button>
      </Form>
      <p><TextLink to="/forgot-password">I forgot my password</TextLink><br />New here? <TextLink to="/register">Create an account</TextLink></p>
    </Screen>
  );
}
