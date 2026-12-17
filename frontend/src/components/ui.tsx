import { useId, useState, type ButtonHTMLAttributes, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { Link, type LinkProps } from "react-router";
import type { ApiError } from "../lib/api.ts";

const looks = {
  main: "bg-action text-white hover:bg-action-dark",
  second: "border-2 border-action bg-white text-action hover:bg-sky/40",
  danger: "bg-alarm text-white hover:bg-[#82180f]",
};
const box = "flex min-h-13 w-full items-center justify-center rounded-lg px-5 py-3 text-center text-lg font-bold transition-colors disabled:opacity-60";
type Look = { look?: keyof typeof looks };

export function Button({ look = "main", busy, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & Look & { busy?: boolean }) {
  return <button type="button" {...p} disabled={busy} aria-busy={busy} className={`${box} ${looks[look]}`}>{busy ? "One moment…" : children}</button>;
}
export const ButtonLink = ({ look = "main", ...p }: LinkProps & Look) => <Link {...p} className={`${box} ${looks[look]}`} />;
export const TextLink = (p: LinkProps) => <Link {...p} className="inline-block py-1 font-bold text-action underline underline-offset-4 hover:text-action-dark" />;

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> { label: string; hint?: string; error?: string }
export function Field({ label, hint, error, type, ...p }: FieldProps) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const password = type === "password";
  return (
    <div>
      <label htmlFor={id} className="block font-bold">{label}</label>
      <div className="relative mt-1.5">
        <input
          id={id} {...p} type={password && shown ? "text" : type} aria-invalid={Boolean(error)} aria-describedby={error || hint ? id + "t" : undefined}
          className={`min-h-13 w-full rounded-lg border-2 border-line bg-white px-4 text-lg focus:border-action aria-invalid:border-alarm ${password ? "pr-20" : ""}`}
        />
        {password && (
          <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 px-4 font-bold text-action">
            {shown ? "Hide" : "Show"}
          </button>
        )}
      </div>
      {(error || hint) && <p id={id + "t"} role={error ? "alert" : undefined} className={`mt-1.5 ${error ? "font-bold text-alarm" : "text-quiet"}`}>{error || hint}</p>}
    </div>
  );
}

export const Problem = ({ error }: { error: ApiError | null }) =>
  error && !Object.keys(error.fields).length ? <p role="alert" className="rounded-lg border-2 border-alarm px-4 py-3 font-bold text-alarm">{error.message}</p> : null;

export function Form({ error, onSend, children }: { error: ApiError | null; onSend: (values: Record<string, string>) => void; children: ReactNode }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSend(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
  };
  return <form noValidate onSubmit={submit} className="space-y-5"><Problem error={error} />{children}</form>;
}

/** "Use at least 10 characters. You have 4." turns into "Long enough." */
export const passwordHint = (p: string) => (p.length >= 10 ? "Long enough." : p ? `Use at least 10 characters. You have ${p.length}.` : "Use at least 10 characters.");
