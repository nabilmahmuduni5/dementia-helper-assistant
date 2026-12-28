import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";
import { Shell } from "./components/Shell.tsx";
import { useLogin } from "./lib/login.tsx";
import { Account } from "./pages/Account.tsx";
import { AdminLog, AdminModels, AdminUsers } from "./pages/Admin.tsx";
import { Both } from "./pages/Both.tsx";
import { CheckFor } from "./pages/CheckFor.tsx";
import { DeleteAccount } from "./pages/DeleteAccount.tsx";
import { ForgotPassword, NewPassword } from "./pages/ForgotPassword.tsx";
import { HowItWorks } from "./pages/HowItWorks.tsx";
import { Login } from "./pages/Login.tsx";
import { ModelPage } from "./pages/ModelPage.tsx";
import { MriCheck } from "./pages/MriCheck.tsx";
import { Notice } from "./pages/Notice.tsx";
import { Register } from "./pages/Register.tsx";
import { Result } from "./pages/Result.tsx";
import { SpeechCheck } from "./pages/SpeechCheck.tsx";
import { Welcome } from "./pages/Welcome.tsx";

/** Sends each person to the right place: visitors to the start, new users to the notice, everyone else to their account. */
function For({ who, children }: { who: "visitor" | "new" | "user" | "admin"; children: ReactNode }) {
  const { user } = useLogin();
  if (who === "admin") return user?.role === "admin" && user.noticeAcceptedAt ? children : <Navigate to={user ? "/account" : "/login"} replace />;
  const now = !user ? "visitor" : user.noticeAcceptedAt ? "user" : "new";
  if (now === who) return children;
  return <Navigate to={{ visitor: "/", new: "/before-you-start", user: "/account" }[now]} replace />;
}

export const App = () => (
  <Routes>
    <Route element={<Shell />}>
      <Route index element={<For who="visitor"><Welcome /></For>} />
      <Route path="register" element={<For who="visitor"><Register /></For>} />
      <Route path="login" element={<For who="visitor"><Login /></For>} />
      <Route path="forgot-password" element={<For who="visitor"><ForgotPassword /></For>} />
      <Route path="new-password" element={<NewPassword />} />
      <Route path="before-you-start" element={<For who="new"><Notice /></For>} />
      <Route path="account" element={<For who="user"><Account /></For>} />
      <Route path="check/new" element={<For who="user"><CheckFor /></For>} />
      <Route path="check/mri" element={<For who="user"><MriCheck /></For>} />
      <Route path="check/speech" element={<For who="user"><SpeechCheck /></For>} />
      <Route path="both/:pairId" element={<For who="user"><Both /></For>} />
      <Route path="checks/:id" element={<For who="user"><Result /></For>} />
      <Route path="delete-account" element={<For who="user"><DeleteAccount /></For>} />
      <Route path="how-it-works" element={<HowItWorks />} />
      <Route path="models/:type" element={<ModelPage />} />
      <Route path="admin" element={<For who="admin"><AdminUsers /></For>} />
      <Route path="admin/models" element={<For who="admin"><AdminModels /></For>} />
      <Route path="admin/log" element={<For who="admin"><AdminLog /></For>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  </Routes>
);
