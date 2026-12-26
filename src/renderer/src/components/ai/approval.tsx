import { useEffect, useRef } from "react"
import { ShieldCheck } from "lucide-react"
import Button from "@/components/ui/button"
import useAi from "@/store/ai"

/** What a change does, written by NEXUS X itself. Only `reason` comes from the AI. */
export default function Approval(): React.ReactElement | null {
  const { card, answerCard } = useAi()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [card])
  if (!card) return null
  const facts = [
    ["Downside", card.downside],
    ["Undo", card.undo],
    ["Restart", card.restart ? "Needed before it works" : "Not needed"],
  ].filter(([, text]) => text)
  return (
    <div
      ref={box}
      tabIndex={-1}
      role="alertdialog"
      aria-labelledby="ai-card-title"
      className="rounded-xl border border-sparkle-primary bg-sparkle-card p-4 space-y-3 outline-hidden text-sm"
    >
      <h3 id="ai-card-title" className="flex items-center gap-2 font-semibold break-words">
        <ShieldCheck size={18} className="text-sparkle-primary shrink-0" /> {card.title}
      </h3>
      {card.reason && (
        <p className="text-sparkle-text-secondary">
          The AI&apos;s reason: <span className="text-sparkle-text">{card.reason}</span>
        </p>
      )}
      <div className="max-h-48 overflow-y-auto rounded-lg border border-sparkle-border">
        <table className="w-full text-xs text-left">
          <thead className="text-sparkle-text-secondary">
            <tr>
              <th className="p-2 font-medium">Setting</th>
              <th className="p-2 font-medium">Now</th>
              <th className="p-2 font-medium">After</th>
            </tr>
          </thead>
          <tbody>
            {card.changes.map((c, i) => (
              <tr key={i} className="border-t border-sparkle-border align-top">
                <td className="p-2 break-all">{c.setting}</td>
                <td className="p-2 break-all">{c.from}</td>
                <td className="p-2 break-all text-sparkle-primary">{c.to}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
        {facts.map(([name, text]) => (
          <div key={name} className="contents">
            <dt className="text-sparkle-text-secondary">{name}</dt>
            <dd className="whitespace-pre-wrap">{text}</dd>
          </div>
        ))}
      </dl>
      <div className="flex gap-2 justify-end">
        <Button variant="secondary" onClick={() => answerCard(false)}>
          No
        </Button>
        <Button onClick={() => answerCard(true)}>Yes, do it</Button>
      </div>
    </div>
  )
}
