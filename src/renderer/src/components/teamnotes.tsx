import type { Message } from "@/lib/usechat"

/** Who worked on an answer, and what each of them said. */
export default function TeamNotes({ drafts = [], failed = [] }: Message) {
  return (
    <>
      {drafts.length > 1 && (
        <details className="mt-3 text-xs text-sparkle-text-secondary">
          <summary className="cursor-pointer hover:text-sparkle-text">
            {drafts.map((d) => d.name).join(", ")} worked on this. See what each said
          </summary>
          {drafts.map((d) => (
            <div key={d.name} className="mt-3 pl-3 border-l-2 border-sparkle-border-secondary">
              <h4 className="font-medium text-sparkle-text">{d.name}</h4>
              <p className="whitespace-pre-wrap break-words select-text">{d.text}</p>
              {d.comment && (
                <p className="mt-1.5 whitespace-pre-wrap break-words select-text">
                  <span className="text-sparkle-text">About the others:</span> {d.comment}
                </p>
              )}
            </div>
          ))}
        </details>
      )}
      {failed.map((f) => (
        <p key={f.id} className="mt-2 text-xs text-amber-500">
          {f.name} didn&apos;t help this time: {f.error}
        </p>
      ))}
    </>
  )
}
