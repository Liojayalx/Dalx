import { useState } from "react"
import { toast } from "react-toastify"
import { Save } from "lucide-react"
import { Page, reason, Row, Rows, Search, Section, Tag, useLoad } from "@/components/page"
import Button from "@/components/ui/button"
import { invoke } from "@/lib/electron"

// only the makers' own sites
const makers = [
  { test: /nvidia/i, name: "NVIDIA", url: "https://www.nvidia.com/Download/index.aspx" },
  { test: /advanced micro|\bamd\b/i, name: "AMD", url: "https://www.amd.com/en/support" },
  {
    test: /intel/i,
    name: "Intel",
    url: "https://www.intel.com/content/www/us/en/support/detect.html",
  },
  { test: /realtek/i, name: "Realtek", url: "https://www.realtek.com/Download/Index" },
]

function Drivers() {
  const { data, error } = useLoad<any[]>("drivers:list")
  const hardware = useLoad<{ info: any }>("hardware:info")
  const [search, setSearch] = useState("")
  const [saving, setSaving] = useState(false)
  const problems = hardware.data?.info.problems ?? []

  const backup = async () => {
    setSaving(true)
    try {
      const result = await invoke({ channel: "drivers:backup" })
      if (result) toast.success(`Saved ${result.count} drivers in ${result.folder}`)
    } catch (err) {
      toast.error(reason(err))
    } finally {
      setSaving(false)
    }
  }

  const words = search.toLowerCase()
  const shown = (data ?? []).filter((d) =>
    (d.device + d.maker + d.type).toLowerCase().includes(words),
  )
  const links = makers.filter((m) => data?.some((d) => m.test.test(d.maker)))

  return (
    <Page
      title="Drivers"
      about={error ?? (data ? `${data.length} drivers installed.` : "Reading your drivers...")}
      actions={
        <Button variant="outline" className="gap-2" onClick={backup} disabled={saving}>
          <Save size={16} /> {saving ? "Saving..." : "Back up drivers"}
        </Button>
      }
    >
      {problems.length > 0 && (
        <Section title="Devices with a problem" about="Get the driver from the PC or device maker.">
          <Rows>
            {problems.map((p, i) => (
              <Row
                key={i}
                title={p.name || "Unknown device"}
                detail={`Windows error code ${p.code}`}
              >
                <Tag tone="bad">Not working</Tag>
              </Row>
            ))}
          </Rows>
        </Section>
      )}
      <Section
        title="Update drivers"
        about={`Update from the maker or Windows Update. "Driver updater" programs often install the wrong ones.`}
      >
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() =>
              invoke({
                channel: "run-powershell",
                payload: {
                  script: "Start-Process ms-settings:windowsupdate-optionalupdates",
                  name: "optional-updates",
                },
              })
            }
          >
            Windows optional updates
          </Button>
          {links.map((m) => (
            <Button key={m.name} as="a" variant="secondary" href={m.url} target="_blank">
              {m.name}
            </Button>
          ))}
        </div>
      </Section>
      <Search value={search} onChange={setSearch} label="Search drivers" />
      {data && (
        <Section title="Installed drivers">
          <Rows>
            {shown.map((d) => (
              <Row
                key={d.device + d.version}
                title={d.device}
                detail={`${d.maker}, version ${d.version}${d.date ? `, ${d.date}` : ""}`}
              >
                {!d.signed && <Tag tone="warn">Not signed</Tag>}
              </Row>
            ))}
          </Rows>
        </Section>
      )}
    </Page>
  )
}

export default Drivers
