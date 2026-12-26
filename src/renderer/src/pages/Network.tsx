import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "react-toastify"
import { Page, reason, Row, Rows, Section, Tag } from "@/components/page"
import Button from "@/components/ui/button"
import { invoke } from "@/lib/electron"

const ms = (value: number | null) => (value == null ? "no answer" : `${Math.round(value)} ms`)
const mbps = (bits: number) => `${(bits / 1e6).toFixed(bits < 1e7 ? 1 : 0)} Mbps`
const names = { router: "Your router", "1.1.1.1": "Cloudflare", "8.8.8.8": "Google" }

/** The first weak link, from the router outwards. */
function verdict(results: any[]): string {
  const [router, ...internet] = results
  const lossy = (r: any) => r.lost / r.sent > 0.02
  if (internet.every((r) => r.average == null))
    return "The internet doesn't answer. Check the router."
  if (router.average != null && (lossy(router) || router.jitter > 10)) {
    return "The weak spot is between this PC and your router. Try a cable, or move closer to it."
  }
  if (internet.every(lossy))
    return "Data gets lost after your router. Restart it, then ask your provider."
  if (internet.every((r) => r.jitter > 15))
    return "Your ping jumps around. Something may be using the connection."
  return "Your connection is steady."
}

function Network() {
  const [busy, setBusy] = useState<string | null>(null)
  const [pings, setPings] = useState<any[] | null>(null)
  const [speed, setSpeed] = useState<any>(null)
  const [dns, setDns] = useState<any[] | null>(null)
  const navigate = useNavigate()

  const run = async (channel: string, done: (result: any) => void) => {
    setBusy(channel)
    try {
      done(await invoke({ channel }))
    } catch (err) {
      toast.error(reason(err))
    } finally {
      setBusy(null)
    }
  }

  const rise = speed?.idle != null && Math.max(speed.busyDown ?? 0, speed.busyUp ?? 0) - speed.idle

  return (
    <Page
      title="Network"
      about="Find out where lag comes from. These tests only measure and change nothing."
    >
      <Section
        title="Connection check"
        about={pings ? verdict(pings) : "Ping, jitter and lost data for 10 seconds."}
        action={
          <Button disabled={!!busy} onClick={() => run("network:check", setPings)}>
            {busy === "network:check" ? "Checking..." : "Check"}
          </Button>
        }
      >
        {pings && (
          <Rows>
            {pings.map((p) => (
              <Row
                key={p.target}
                title={names[p.target]}
                detail={
                  p.average == null
                    ? "Doesn't answer. Some routers never do."
                    : `Jitter ${ms(p.jitter)}, worst ${ms(p.worst)}, ${p.lost} of ${p.sent} lost`
                }
              >
                <span className="text-lg font-semibold text-sparkle-primary tabular-nums">
                  {ms(p.average)}
                </span>
              </Row>
            ))}
          </Rows>
        )}
      </Section>

      <Section
        title="Speed and lag under load"
        about="Uses Cloudflare's speed test and can use several hundred MB on a fast connection."
        action={
          <Button disabled={!!busy} onClick={() => run("network:speed", setSpeed)}>
            {busy === "network:speed" ? "Testing, about 20 seconds..." : "Test"}
          </Button>
        }
      >
        {speed && (
          <Rows>
            <Row title="Download" detail={`Ping while downloading: ${ms(speed.busyDown)}`}>
              <span className="text-lg font-semibold text-sparkle-primary">
                {mbps(speed.download)}
              </span>
            </Row>
            <Row title="Upload" detail={`Ping while uploading: ${ms(speed.busyUp)}`}>
              <span className="text-lg font-semibold text-sparkle-primary">
                {mbps(speed.upload)}
              </span>
            </Row>
            {rise !== false && (
              <Row
                title={`Ping rises by ${Math.max(0, Math.round(rise))} ms when the connection is busy`}
                detail={
                  rise > 60
                    ? `This causes lag when someone downloads. Look for "QoS" or "SQM" in your router's settings.`
                    : "That's fine. Downloads won't cause much lag."
                }
              >
                <Tag tone={rise > 60 ? "bad" : rise > 30 ? "warn" : "good"}>
                  {rise > 60 ? "High" : rise > 30 ? "Medium" : "Low"}
                </Tag>
              </Row>
            )}
          </Rows>
        )}
      </Section>

      <Section
        title="DNS speed"
        about="How fast each service looks up website names. It makes sites open sooner, but doesn't lower ping in games."
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => navigate("/dns")}>
              Change DNS
            </Button>
            <Button disabled={!!busy} onClick={() => run("network:dns", setDns)}>
              {busy === "network:dns" ? "Testing..." : "Test"}
            </Button>
          </div>
        }
      >
        {dns && (
          <Rows>
            {dns.map((d) => (
              <Row
                key={d.server}
                title={d.name}
                detail={d.failed ? `${d.server}, ${d.failed} lookups failed` : d.server}
              >
                <span className="font-semibold text-sparkle-primary tabular-nums">
                  {ms(d.time)}
                </span>
              </Row>
            ))}
          </Rows>
        )}
      </Section>
    </Page>
  )
}

export default Network
