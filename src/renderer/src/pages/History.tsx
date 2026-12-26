import { useState } from "react"
import { toast } from "react-toastify"
import { Undo2 } from "lucide-react"
import { Page, reason, report, Row, Rows, Section, useLoad } from "@/components/page"
import Button from "@/components/ui/button"
import { invoke } from "@/lib/electron"

interface State {
  available: boolean
  exists: boolean
  value?: any
}
interface Session {
  id: string
  at: number
  label: string
  changes: {
    id: string
    title: string
    ops: { name: string; value: any }[]
    before: State[]
    undone?: boolean
  }[]
}

const was = (state: State): string => (state.exists ? String(state.value) : "not set")

function History() {
  const { data, error, loading, reload } = useLoad<Session[]>("history:list")
  const [busy, setBusy] = useState(false)

  const undo = async (id: string) => {
    setBusy(true)
    try {
      report(await invoke({ channel: "history:undo", payload: id }), "put back")
    } catch (err) {
      toast.error(reason(err))
    }
    await reload()
    setBusy(false)
  }

  let about = "Reading the history..."
  if (error) about = error
  else if (data?.length) about = "What was changed, and the value it had before."
  else if (data) about = "Nothing has been changed yet."

  return (
    <Page title="History" about={about}>
      {data?.map((session) => {
        const left = session.changes.some((c) => !c.undone)
        return (
          <Section
            key={session.id}
            title={session.label}
            about={new Date(session.at).toLocaleString()}
            action={
              <Button
                variant="outline"
                className="gap-2 shrink-0"
                disabled={!left || busy || loading}
                onClick={() => undo(session.id)}
              >
                <Undo2 size={16} /> {left ? "Undo" : "Undone"}
              </Button>
            }
          >
            <Rows>
              {session.changes.map((c) => (
                <Row
                  key={c.id}
                  title={
                    <span className={c.undone ? "line-through opacity-60" : ""}>{c.title}</span>
                  }
                  detail={c.ops
                    .map((op, i) => [op, c.before[i]] as const)
                    .filter(([, before]) => before.available)
                    .map(([op, before]) => `${op.name}: ${was(before)} → ${op.value}`)
                    .join(", ")}
                />
              ))}
            </Rows>
          </Section>
        )
      })}
    </Page>
  )
}

export default History
