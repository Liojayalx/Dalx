/** `value` and `of` are real counts; without them the ring stays empty. */
export default function Ring({
  value,
  of,
  label,
}: {
  value: number | null
  of: number
  label: string
}): React.ReactElement {
  const part = value == null || !of ? 0 : value / of
  const length = 2 * Math.PI * 52
  return (
    <div
      role="img"
      aria-label={value == null ? `${label}: checking` : `${value} of ${of} ${label}`}
      className="relative size-40 shrink-0"
    >
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle
          cx="60"
          cy="60"
          r="52"
          fill="none"
          strokeWidth="9"
          stroke="var(--color-sparkle-accent)"
        />
        <circle
          cx="60"
          cy="60"
          r="52"
          fill="none"
          strokeWidth="9"
          strokeLinecap={part ? "round" : "butt"}
          stroke="var(--color-sparkle-primary)"
          strokeDasharray={`${part * length} ${length}`}
          className="transition-[stroke-dasharray] duration-700"
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="font-display text-3xl font-bold tabular-nums">
          {value ?? "--"}
          <span className="text-lg text-sparkle-text-secondary">/{of || "--"}</span>
        </span>
        <span className="text-[11px] text-sparkle-text-secondary max-w-24 mx-auto leading-tight">
          {label}
        </span>
      </div>
    </div>
  )
}
