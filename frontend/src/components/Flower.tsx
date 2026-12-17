/** A forget-me-not. "open" says how many of its five petals are open. */
export function Flower({ open = 5, className = "" }: { open?: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i} transform={`rotate(${i * 72} 50 50)`}>
          <ellipse cx="50" cy="27" rx="17" ry="20" className="fill-none stroke-petal" strokeWidth="0.8" strokeDasharray="2 2" opacity={i < open ? 0 : 0.8} />
          <ellipse cx="50" cy="27" rx="17" ry="20" className="petal fill-petal" style={{ transformOrigin: "50px 50px", scale: i < open ? "1" : "0.25", opacity: i < open ? 1 : 0 }} />
          <path d="M50 45V32" className="petal stroke-sky" strokeWidth="1.4" strokeLinecap="round" opacity={i < open ? 0.8 : 0} />
        </g>
      ))}
      <circle cx="50" cy="50" r="9" className="fill-sun" />
      <circle cx="50" cy="50" r="3.2" className="fill-ink" />
    </svg>
  );
}
