import { useState } from "react"
import Button from "@/components/ui/button"
import { Input } from "@/components/ui/input"

export default function KeyForm({
  onSave,
  children,
}: {
  onSave: (key: string) => void
  children?: React.ReactNode
}): React.ReactElement {
  const [key, setKey] = useState("")
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (key.trim()) onSave(key.trim())
        setKey("")
      }}
    >
      <p className="text-sm text-sparkle-text-secondary">
        You need your own Gemini API key, which is free to create. Sign in to{" "}
        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noreferrer"
          className="text-sparkle-primary underline"
        >
          Google AI Studio
        </a>
        , create a key and paste it here. It&apos;s stored encrypted on this PC.
      </p>
      <Input
        type="password"
        aria-label="Gemini API key"
        placeholder="Paste your API key"
        value={key}
        onChange={(e) => setKey(e.target.value)}
      />
      <div className="flex justify-end gap-3">
        {children}
        <Button type="submit" disabled={!key.trim()}>
          Save key
        </Button>
      </div>
    </form>
  )
}
