// A simple, readable bar chart. Every bar carries its number and a word for its kind, so colour is never the only clue.
export interface Bar { label: string; value: number; kind?: "simple" | "complex" | "plain"; shown?: string }

const FILL = { simple: "bg-petal", complex: "bg-line", plain: "bg-petal" } as const;

export function BarChart({ title, bars, min = 0, max = 1, minLabel, maxLabel, reference, digits = 2 }: {
  title: string; bars: Bar[]; min?: number; max?: number; minLabel?: string; maxLabel?: string; digits?: number;
  /** A line across all bars, such as "guessing" */
  reference?: { value: number; label: string };
}) {
  const pct = (v: number) => `${Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100))}%`;
  return (
    <figure className="rounded-lg border-2 border-sky px-4 py-4">
      <figcaption className="font-bold">{title}</figcaption>
      <ul className="mt-3 space-y-3">
        {bars.map((b) => (
          <li key={b.label}>
            <div className="flex justify-between gap-3 text-[0.95rem]">
              <span>{b.label}{b.kind && b.kind !== "plain" && <span className="text-quiet"> ({b.kind === "simple" ? "simple" : "complex"})</span>}</span>
              <span className="font-bold tabular-nums">{b.shown ?? b.value.toFixed(digits)}</span>
            </div>
            <div className="relative mt-1 h-4 rounded bg-sky/50">
              <div className={`h-full rounded ${FILL[b.kind ?? "plain"]}`} style={{ width: pct(b.value) }} />
              {reference && <div aria-hidden className="absolute -inset-y-1 w-0 border-l-2 border-dashed border-alarm" style={{ left: pct(reference.value) }} />}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-between text-sm text-quiet">
        <span>{minLabel ?? min}</span>
        <span>{maxLabel ?? max}</span>
      </div>
      {reference && <p className="mt-1 text-sm text-quiet"><span className="font-bold text-alarm">Dashed line:</span> {reference.label}</p>}
    </figure>
  );
}
