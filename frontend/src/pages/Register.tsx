import { useState } from "react";
import { Screen } from "../components/Shell.tsx";
import { Button, Field, Form, passwordHint, TextLink } from "../components/ui.tsx";
import { post, type Session } from "../lib/api.ts";
import { useLogin } from "../lib/login.tsx";
import { useSubmit } from "../lib/useSubmit.ts";

// FR-01
export function Register() {
  const { start } = useLogin();
  const { busy, error, fields, run } = useSubmit();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // The flower opens with the form: one petal for the name, one for the email, three for the password
  const petals = Number(name.trim() !== "") + Number(/\S+@\S+\.\S+/.test(email)) + [4, 7, 10].filter((n) => password.length >= n).length;
  return (
    <Screen title="Create an account" text={<p>Three short answers, and you are in.</p>} petals={petals}>
      <Form error={error} onSend={(v) => run(async () => start(await post<Session>("/register", v)))}>
        <Field label="Your name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={fields.name} />
        <Field label="Email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={fields.email} />
        <Field label="Choose a password" name="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint={passwordHint(password)} error={password.length >= 10 ? undefined : fields.password} />
        <Button type="submit" busy={busy}>Create account</Button>
      </Form>
      <p>Already have an account? <TextLink to="/login">Log in</TextLink></p>
    </Screen>
  );
}
