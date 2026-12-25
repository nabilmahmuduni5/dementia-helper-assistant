import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, Outlet, useLocation } from "react-router";
import { useLogin } from "../lib/login.tsx";
import { Flower } from "./Flower.tsx";

const Bloom = createContext<(petals: number) => void>(() => {});

/** The frame around every screen: the flower on one side, one task on the other. */
export function Shell() {
  const { ready, waiting } = useLogin();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(5);
  // Pages with charts and lists get a wider column
  const width = /^\/(how-it-works|models|admin)/.test(pathname) ? "max-w-[40rem]" : "max-w-[27rem]";
  return (
    <Bloom value={setOpen}>
      <div className="flex min-h-dvh flex-col lg:flex-row">
        <header className="flex items-center gap-4 bg-sky px-5 py-4 lg:sticky lg:top-0 lg:h-dvh lg:w-[42%] lg:flex-col lg:justify-center lg:gap-8 lg:p-10">
          <Link to="/" className="order-2 text-xl leading-tight font-bold lg:absolute lg:top-8 lg:left-10 lg:text-lg">Dementia Helper Assistant</Link>
          <Flower open={open} className="size-16 shrink-0 lg:size-[min(26rem,70%)]" />
        </header>
        <main className="flex flex-1 justify-center px-5 pt-8 pb-16 lg:items-center lg:p-12">
          {ready && <div key={pathname} className={`settle w-full ${width}`}><Outlet /></div>}
          {!ready && waiting && (
            <div role="status" className="settle w-full max-w-[27rem]">
              <h1>Getting ready</h1>
              <p className="mt-3">The app is starting. This page opens by itself as soon as it is ready.</p>
              <p className="mt-3 text-quiet">The very first start on a computer can take several minutes.</p>
            </div>
          )}
        </main>
      </div>
    </Bloom>
  );
}

/** One screen: a title, a short text and one task. Every screen of the app uses it. */
export function Screen({ title, text, petals = 5, children }: { title: string; text?: ReactNode; petals?: number; children?: ReactNode }) {
  const bloom = useContext(Bloom);
  const message = (useLocation().state as { message?: string } | null)?.message;
  useEffect(() => { document.title = `${title} | Dementia Helper Assistant`; }, [title]);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => bloom(petals), [bloom, petals]);
  return (
    <>
      {message && <p role="status" className="mb-6 rounded-lg bg-sky px-4 py-3 font-semibold">{message}</p>}
      <h1>{title}</h1>
      {text && <div className="mt-3 space-y-3">{text}</div>}
      <div className="mt-7 space-y-5">{children}</div>
    </>
  );
}
