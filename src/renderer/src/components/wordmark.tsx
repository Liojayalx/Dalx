export default function Wordmark({ className = "" }: { className?: string }): React.ReactElement {
  return (
    <span
      role="img"
      aria-label="NEXUS X"
      className={`font-display italic font-extrabold leading-none inline-flex items-center ${className}`}
    >
      <span className="bg-linear-to-b from-sparkle-text to-sparkle-text-secondary bg-clip-text text-transparent pr-[0.12em]">
        NEXUS
      </span>
      <svg viewBox="0 0 34 26" className="h-[1.35em] -ml-[0.05em]" aria-hidden>
        <path d="M2 1h8l22 24h-8z" fill="var(--color-sparkle-text)" opacity=".85" />
        <path d="M24 1h9L21 12l-4-4zM13 14l4 4-7 7H1z" fill="var(--color-sparkle-primary)" />
      </svg>
    </span>
  )
}
