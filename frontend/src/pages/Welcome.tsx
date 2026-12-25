import { Screen } from "../components/Shell.tsx";
import { ButtonLink, TextLink } from "../components/ui.tsx";
import { useLogin } from "../lib/login.tsx";

export const Welcome = () => <WelcomeScreen blocked={useLogin().blocked} />;

const WelcomeScreen = ({ blocked }: { blocked: boolean }) => (
  <Screen
    title="Worried about memory?"
    text={
      <>
        <p><b>Dementia</b> is an illness of the brain. Over time it makes remembering, thinking and everyday tasks harder.</p>
        <p>This app will help you look for its signs, with a short voice recording and with numbers from a brain scan (MRI). Then it helps you decide what to do next. It cannot replace a doctor.</p>
      </>
    }
  >
    {blocked && <p role="alert" className="rounded-lg border-2 border-alarm px-4 py-3 font-bold text-alarm">This account is blocked. If you think this is a mistake, contact the owner of the app.</p>}
    <div className="space-y-3">
      <ButtonLink to="/register">Create an account</ButtonLink>
      <ButtonLink look="second" to="/login">Log in</ButtonLink>
    </div>
    <p><TextLink to="/how-it-works">How the checks work, and how well they did</TextLink></p>
  </Screen>
);
