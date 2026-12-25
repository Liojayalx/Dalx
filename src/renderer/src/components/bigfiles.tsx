import { useState } from "react"
import { RefreshCw, Search } from "lucide-react"
import { toast } from "react-toastify"
import log from "electron-log/renderer"
import Button from "@/components/ui/button"
import Card from "@/components/ui/Card"
import { invoke } from "@/lib/electron"

interface BigFile {
  path: string
  name: string
  size: number
}

export default function BigFiles({ formatBytes }: { formatBytes: (bytes: number) => string }) {
  const [files, setFiles] = useState<BigFile[] | null>(null)
  const [scanning, setScanning] = useState(false)

  const scan = async () => {
    setScanning(true)
    try {
      setFiles(await invoke({ channel: "bigfiles:find" }))
    } catch (err) {
      toast.error("Couldn't look for big files")
      log.error("Failed to find big files:", err)
    } finally {
      setScanning(false)
    }
  }

  return (
    <Card className="overflow-hidden divide-y divide-sparkle-border">
      <div className="flex items-center justify-between gap-4 px-6 py-4">
        <div>
          <h3 className="text-base font-semibold text-sparkle-text">Biggest Files</h3>
          <p className="text-xs text-sparkle-text-secondary mt-0.5">
            Finds the largest files in your user folder. Nothing is deleted; you decide in File
            Explorer.
          </p>
        </div>
        <Button variant="outline" className="gap-2 shrink-0" onClick={scan} disabled={scanning}>
          {scanning ? <RefreshCw size={16} className="animate-spin" /> : <Search size={16} />}
          {scanning ? "Searching..." : "Find big files"}
        </Button>
      </div>
      {files?.map((file) => (
        <div key={file.path} className="flex items-center gap-4 px-6 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-sparkle-text truncate">{file.name}</p>
            <p className="text-xs text-sparkle-text-secondary truncate" title={file.path}>
              {file.path}
            </p>
          </div>
          <span className="text-sm text-sparkle-text tabular-nums">{formatBytes(file.size)}</span>
          <Button
            variant="secondary"
            className="shrink-0"
            aria-label={`Show ${file.name} in folder`}
            onClick={() => invoke({ channel: "bigfiles:show", payload: file.path })}
          >
            Show in folder
          </Button>
        </div>
      ))}
      {files?.length === 0 && (
        <p className="p-6 text-center text-sm text-sparkle-text-secondary">
          No files over 50 MB in your user folder
        </p>
      )}
    </Card>
  )
}
