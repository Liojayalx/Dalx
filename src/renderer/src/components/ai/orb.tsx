/** The glowing X. It moves faster while the AI works, listens or talks. */
export default function Orb({ busy }: { busy: boolean }): React.ReactElement {
  return (
    <div className={`ai-orb ${busy ? "busy" : ""}`} aria-hidden>
      <span className="ring" />
      <span className="ring" />
      <span className="ring" />
      <svg viewBox="0 0 34 26">
        <path d="M2 1h8l22 24h-8z" fill="white" opacity=".92" />
        <path d="M24 1h9L21 12l-4-4zM13 14l4 4-7 7H1z" fill="var(--color-sparkle-primary)" />
      </svg>
    </div>
  )
}
