import { useNavigate } from "react-router-dom"
import { RefreshCw } from "lucide-react"
import { Page, Row, Rows, Section, Tag, useLoad } from "@/components/page"
import Button from "@/components/ui/button"

const GB = 1024 ** 3
const size = (bytes?: number | null) =>
  !bytes
    ? "Unknown size"
    : bytes >= 1e12
      ? `${(bytes / 1e12).toFixed(1)} TB`
      : `${Math.round(bytes / 1e9)} GB`
const link = (bits: number) =>
  bits >= 1e9 ? `${bits / 1e9} Gbps` : `${Math.round(bits / 1e6)} Mbps`

function Hardware() {
  const { data, error, loading, reload } = useLoad<{ info: any; advice: any[] }>("hardware:info")
  const navigate = useNavigate()
  const info = data?.info
  const advice = data?.advice ?? []

  let about = "Looking at your hardware..."
  if (error) about = `That didn't work: ${error}`
  else if (info) {
    about = advice.length
      ? `${advice.length} ${advice.length === 1 ? "thing" : "things"} would help this PC.`
      : "Nothing in your hardware needs attention."
  }

  return (
    <Page
      title="Hardware"
      about={about}
      actions={
        <Button variant="outline" className="gap-2" onClick={() => reload(true)} disabled={loading}>
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Check again
        </Button>
      }
    >
      {advice.length > 0 && (
        <Section
          title="Recommended for this PC"
          about="Each one comes from a reading of your own hardware."
        >
          <Rows>
            {advice.map((a) => (
              <div key={a.id} className="flex items-start gap-4 py-3 text-sm">
                <div className="flex-1 min-w-0 text-sparkle-text-secondary">
                  <p className="font-medium text-sparkle-text">{a.title}</p>
                  <p>
                    {a.why} {a.benefit}
                  </p>
                  <p className="text-xs mt-1">Downside: {a.downside}</p>
                </div>
                {a.restart && <Tag>Restart</Tag>}
                <Tag tone={a.confidence === "High" ? "good" : "warn"}>
                  {a.confidence === "High" ? "Sure" : "Likely"}
                </Tag>
                {a.page && (
                  <Button variant="secondary" onClick={() => navigate(a.page)}>
                    Open
                  </Button>
                )}
              </div>
            ))}
          </Rows>
        </Section>
      )}
      {info && (
        <div className="grid lg:grid-cols-2 gap-4">
          <Section title="PC">
            <Rows>
              <Row
                title={info.windows || "Windows"}
                detail={`Build ${info.build}, ${info.laptop ? "laptop" : "desktop"}`}
              />
              <Row
                title={info.board || "Unknown motherboard"}
                detail={`BIOS ${info.bios || "unknown"} ${info.biosDate || ""}`}
              />
              <Row
                title={info.cpu.name || "Unknown CPU"}
                detail={`${info.cpu.cores} cores, ${info.cpu.threads} threads${info.cpu.hybrid ? ", with fast and efficient cores" : ""}`}
              />
            </Rows>
          </Section>
          <Section title="Graphics and displays">
            <Rows>
              {info.gpus.map((g) => (
                <Row
                  key={g.name + g.driver}
                  title={g.name}
                  detail={`Driver ${g.driver}, ${g.driverDate}`}
                />
              ))}
              {info.displays.map((d, i) => (
                <Row
                  key={i}
                  title={d.name}
                  detail={`${d.width} x ${d.height}, ${d.hz} Hz now, up to ${d.maxHz} Hz`}
                />
              ))}
            </Rows>
          </Section>
          <Section title="Memory">
            <Rows>
              {info.memory.map((m, i) => (
                <Row
                  key={i}
                  title={`${m.slot || `Stick ${i + 1}`}: ${Math.round(m.size / GB)} GB`}
                  detail={[
                    m.maker,
                    m.speed && `runs at ${m.speed} MT/s`,
                    m.ratedSpeed && `rated for ${m.ratedSpeed} MT/s`,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                />
              ))}
              {info.commit.limit > 0 && (
                <Row
                  title={`${(info.commit.used / GB).toFixed(1)} of ${(info.commit.limit / GB).toFixed(1)} GB reserved by apps`}
                  detail="Memory plus page file. Apps crash when this is full."
                />
              )}
            </Rows>
          </Section>
          <Section title="Drives">
            <Rows>
              {info.disks.map((d, i) => (
                <Row
                  key={i}
                  title={d.name}
                  detail={[
                    [size(d.size), d.bus, d.type !== "Unspecified" && d.type]
                      .filter(Boolean)
                      .join(" "),
                    d.temperature && `${d.temperature}°C`,
                    d.wear != null && `${d.wear}% worn`,
                    d.hours && `on for ${d.hours.toLocaleString()} hours`,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                >
                  <Tag tone={d.health === "Healthy" ? "good" : d.health ? "warn" : ""}>
                    {d.health || "Unknown"}
                  </Tag>
                </Row>
              ))}
              <Row
                title="SSD TRIM"
                detail={info.trim == null ? "Unknown" : info.trim ? "On, as it should be" : "Off"}
              />
            </Rows>
          </Section>
          <Section title="Network">
            <Rows>
              {info.network.map((n) => (
                <Row
                  key={n.name}
                  title={n.description}
                  detail={`${n.wifi ? "Wi-Fi" : "Cable"}, ${link(n.speed)}, driver ${n.driver}`}
                />
              ))}
              {!info.network.length && <Row title="No connection found" />}
            </Rows>
          </Section>
        </div>
      )}
    </Page>
  )
}

export default Hardware
