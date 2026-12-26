import { useState } from "react"
import { Check, Zap } from "lucide-react"
import { useLocation, useNavigate } from "react-router-dom"
import { Page, Tabs, Tag } from "@/components/page"
import Ring from "@/components/ring"
import Button from "@/components/ui/button"
import Card from "@/components/ui/Card"
import { type Profile, useLibrary } from "@/lib/library"

function Optimizer() {
  const { data, tweaks, error, busy, change } = useLibrary()
  const imported: Profile | null = useLocation().state?.tweaks ? useLocation().state : null
  const profiles = [...(imported ? [imported] : []), ...(data?.profiles ?? [])]
  const [chosen, setChosen] = useState<string | null>(null)
  const [skipped, setSkipped] = useState<string[]>([])
  const navigate = useNavigate()

  const profile = profiles.find((p) => p.name === chosen) ?? profiles[0]
  const all = tweaks.filter((t) => profile?.tweaks.includes(t.id))
  const todo = all.filter((t) => !t.on)
  const checking = all.some((t) => t.on === null)
  const selected = todo.filter((t) => !skipped.includes(t.id))

  if (!data) {
    return <Page about={error ? `That didn't work: ${error}` : "Loading..."}>{null}</Page>
  }
  return (
    <Page about={error && `That didn't work: ${error}`}>
      <Tabs
        tabs={profiles.map((p) => p.name)}
        active={profile.name}
        onChange={(name) => {
          setChosen(name)
          setSkipped([])
        }}
      />
      <Card className="p-6 flex flex-wrap items-center gap-8">
        <Ring
          value={all.length - todo.length}
          of={all.length}
          label={checking ? "checking..." : "settings already on"}
        />
        <div className="flex-1 min-w-60">
          <h2 className="font-display text-2xl font-bold">
            {checking || todo.length ? `${profile.name} profile` : `${profile.name} is all set`}
          </h2>
          <p className="text-sm text-sparkle-text-secondary mt-1 max-w-prose">{profile.about}</p>
          <p className="text-sm text-sparkle-text-secondary mt-3">
            Only what&apos;s ticked below changes. Each change is checked, and you can undo all of
            it in Change history.
          </p>
        </div>
        <div className="flex flex-col gap-2 min-w-48">
          <Button
            size="lg"
            className="gap-2 justify-center"
            disabled={!selected.length || busy || checking}
            onClick={() =>
              change(
                selected.map((t) => t.id),
                true,
                `${profile.name} profile`,
              )
            }
          >
            <Zap size={19} /> {busy ? "Working..." : `Turn on ${selected.length}`}
          </Button>
          <Button
            variant="secondary"
            className="justify-center"
            onClick={() => navigate("/backup")}
          >
            Make a restore point first
          </Button>
        </div>
      </Card>
      {all.length > 0 && (
        <Card className="divide-y divide-sparkle-border">
          {[...todo, ...all.filter((t) => t.on)].map((t) => (
            <label
              key={t.id}
              className={`flex items-center gap-4 px-5 py-3 ${t.on ? "opacity-60" : "cursor-pointer"}`}
            >
              {t.on ? (
                <Check size={17} className="text-green-500 shrink-0" aria-label="Already on" />
              ) : (
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-(--color-sparkle-primary)"
                  checked={!skipped.includes(t.id)}
                  disabled={busy}
                  onChange={(e) =>
                    setSkipped(
                      e.target.checked ? skipped.filter((id) => id !== t.id) : [...skipped, t.id],
                    )
                  }
                />
              )}
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-medium">{t.title}</span>
                <span className="block text-xs text-sparkle-text-secondary">
                  {t.does} Downside: {t.downside}
                </span>
              </span>
              {t.after === "restart" && <Tag>Restart</Tag>}
              {t.risk === "medium" && <Tag tone="warn">Read first</Tag>}
            </label>
          ))}
        </Card>
      )}
    </Page>
  )
}

export default Optimizer
