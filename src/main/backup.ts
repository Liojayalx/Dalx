import { exec } from "child_process"
import { ipcMain, IpcMainInvokeEvent } from "electron"
import fs from "fs"
import log from "electron-log"

console.log = log.log
console.error = log.error
console.warn = log.warn

function runPowerShell(cmd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    exec(
      `powershell -NoProfile -ExecutionPolicy Bypass -Command "${cmd}"`,
      { windowsHide: true },
      (err, stdout, stderr) => {
        if (err) return reject(new Error(stderr || err.message))
        resolve(stdout)
      },
    )
  })
}

function changeRestorePointCooldown(): Promise<string> {
  return runPowerShell(
    "New-ItemProperty -Path 'HKLM:\\Software\\Microsoft\\Windows NT\\CurrentVersion\\SystemRestore' -Name 'SystemRestorePointCreationFrequency' -Value 0 -PropertyType DWord -Force",
  )
}

function getTimestamp(): string {
  const date = new Date()
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, "0")
  const dd = String(date.getDate()).padStart(2, "0")
  const hh = String(date.getHours()).padStart(2, "0")
  const mi = String(date.getMinutes()).padStart(2, "0")
  const ss = String(date.getSeconds()).padStart(2, "0")
  return `${yyyy}-${mm}-${dd}_${hh}-${mi}-${ss}`
}

interface BackupResult {
  success: boolean
  label?: string
  message?: string
  error?: string
  points?: any[]
}

export async function createRestorePoint(name: string): Promise<BackupResult> {
  // quotes would end the PowerShell string early
  const label = `${name.replace(/["'‘’“”]/g, "")}-${getTimestamp()}`
  // must come first: Windows silently skips a restore point made within 24h of the last one
  await changeRestorePointCooldown()
  await runPowerShell(`Checkpoint-Computer -Description '${label}' -ErrorAction Stop`)
  return { success: true, label }
}

ipcMain.handle("create-sparkle-restore-point", () => createRestorePoint("NexusXBackup"))

ipcMain.handle("create-restore-point", (_event: IpcMainInvokeEvent, name?: string) =>
  createRestorePoint(name || "ManualRestore"),
)

ipcMain.handle("delete-all-restore-points", async (): Promise<BackupResult> => {
  await runPowerShell(`vssadmin delete shadows /all /quiet`)
  return { success: true }
})

ipcMain.handle("get-restore-points", async (): Promise<BackupResult> => {
  try {
    const output = await runPowerShell(
      "Get-ComputerRestorePoint | Select-Object SequenceNumber, Description, CreationTime, EventType, RestorePointType | ConvertTo-Json",
    )

    let points: any[] = []
    try {
      points = JSON.parse(output)
      if (!Array.isArray(points)) points = [points]
    } catch {
      points = []
    }
    return { success: true, points }
  } catch (error: any) {
    console.error(error)
    return { success: false, error: error.message }
  }
})

ipcMain.handle(
  "restore-restore-point",
  async (_event: IpcMainInvokeEvent, sequenceNumber: number): Promise<BackupResult> => {
    await runPowerShell(`Restore-Computer -RestorePoint ${Number(sequenceNumber)}`)
    return { success: true }
  },
)

ipcMain.handle("delete-old-sparkle-backups", async (): Promise<BackupResult> => {
  return new Promise((resolve, reject) => {
    const sparkleRoot = `C:\\Sparkle`
    if (!fs.existsSync(sparkleRoot)) {
      return resolve({ success: true, message: "NEXUS X folder does not exist" })
    }

    fs.rm(sparkleRoot, { recursive: true, force: true }, (err) => {
      if (err) return reject(err)
      resolve({ success: true, message: "NEXUS X folder deleted" })
    })
  })
})
