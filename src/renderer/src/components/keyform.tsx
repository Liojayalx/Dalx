import { useState } from "react"
import { Check } from "lucide-react"
import Button from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { Service } from "@/lib/usechat"

function KeyRow({
  service,
  onSave,
}: {
  service: Service
  onSave: (id: string, key: string) => Promise<void>
}): React.ReactElement {
  const [key, setKey] = useState("")
  return (
    <form
      className="flex flex-wrap items-center gap-3 py-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (key.trim()) onSave(service.id, key.trim())
        setKey("")
      }}
    >
      <span className="w-32">
        <span className="block text-sm font-medium text-sparkle-text">{service.name}</span>
        <a
          href={service.keys}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-sparkle-primary underline"
        >
          Get a free key
        </a>
      </span>
      {service.connected ? (
        <>
          <span className="flex-1 flex items-center gap-2 text-sm text-green-500">
            <Check size={16} /> Connected
          </span>
          <Button
            type="button"
            variant="secondary"
            aria-label={`Remove the ${service.name} key`}
            onClick={() => onSave(service.id, "")}
          >
            Remove
          </Button>
        </>
      ) : (
        <>
          <div className="flex-1 min-w-40">
            <Input
              type="password"
              aria-label={`${service.name} API key`}
              placeholder="Paste your API key"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </div>
          <Button type="submit" aria-label={`Save the ${service.name} key`} disabled={!key.trim()}>
            Save
          </Button>
        </>
      )}
    </form>
  )
}

export default function KeyForm({
  services,
  onSave,
}: {
  services: Service[]
  onSave: (id: string, key: string) => Promise<void>
}): React.ReactElement {
  return (
    <div>
      <p className="text-sm text-sparkle-text-secondary">
        One key is enough. With more, the AIs can answer together: they check each other&apos;s
        answers and give you one final answer. Keys are stored encrypted on this PC.
      </p>
      <div className="divide-y divide-sparkle-border my-2">
        {services
          .filter((s) => s.keys)
          .map((s) => (
            <KeyRow key={s.id} service={s} onSave={onSave} />
          ))}
      </div>
      <p className="text-xs text-sparkle-text-secondary">
        Every AI that answers gets your questions, and free plans may use them for training.
      </p>
    </div>
  )
}
