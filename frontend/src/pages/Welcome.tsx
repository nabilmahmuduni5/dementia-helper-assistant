import { Screen } from "../components/Shell.tsx";
import { ButtonLink } from "../components/ui.tsx";

export const Welcome = () => (
  <Screen
    title="Worried about memory?"
    text={
      <>
        <p><b>Dementia</b> is an illness of the brain. Over time it makes remembering, thinking and everyday tasks harder.</p>
        <p>This app will help you look for its signs, with a short voice recording and with numbers from a brain scan (MRI). Then it helps you decide what to do next. It cannot replace a doctor.</p>
      </>
    }
  >
    <div className="space-y-3">
      <ButtonLink to="/register">Create an account</ButtonLink>
      <ButtonLink look="second" to="/login">Log in</ButtonLink>
    </div>
  </Screen>
);
