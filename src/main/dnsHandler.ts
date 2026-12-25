import { ipcMain, app, IpcMainInvokeEvent } from "electron"
import { executePowerShell } from "./powershell"
import path from "path"
import { isIP } from "net"
import log from "electron-log"

console.log = log.log
console.error = log.error
console.warn = log.warn

const getScriptPath = (scriptName: string): string =>
  path.join(
    app.isPackaged ? process.resourcesPath : process.cwd(),
    "scripts",
    "dns-changer",
    scriptName,
  )

interface DNSResult {
  success: boolean
  data?: any
  error?: string
}

interface ApplyDNSProps {
  dnsType: string
  primaryDNS?: string
  secondaryDNS?: string
}

interface TestDNSProps {
  hostname?: string
}

export const setupDNSHandlers = (): void => {
  ipcMain.handle("dns:get-current", async (): Promise<DNSResult> => {
    try {
      const script = `
      Write-Host "Current DNS Settings:"
      
      Get-DnsClientServerAddress |
      Where-Object { $_.ServerAddresses.Count -gt 0 } |
      ForEach-Object {
          $adapter = Get-NetAdapter -InterfaceIndex $_.InterfaceIndex -ErrorAction SilentlyContinue
          if ($adapter) {
              $dnsList = $_.ServerAddresses | Where-Object { $_ -notmatch '^fec0' }
              if ($dnsList) {
                  Write-Host ("{0} | {1}" -f $adapter.Name, ($dnsList -join ', '))
              }
          }
      }
      `

      const result = await executePowerShell(null, { script, name: "Get-DNS" })

      if (result.success) {
        const lines = result
          .output!.trim()
          .split("\n")
          .filter((line) => line.includes("|"))
        const dnsInfo = lines.map((line) => {
          const [adapter, servers] = line.split("|")
          return { adapter: adapter!.trim(), servers: servers!.trim() }
        })
        return { success: true, data: dnsInfo }
      } else {
        return { success: false, error: result.error }
      }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle(
    "dns:apply",
    async (_event: IpcMainInvokeEvent, props: ApplyDNSProps): Promise<any> => {
      try {
        const { dnsType, primaryDNS = "", secondaryDNS = "" } = props
        const dnsScriptPath = getScriptPath("apply.ps1")

        let script
        if (dnsType === "custom") {
          if (!isIP(primaryDNS) || (secondaryDNS && !isIP(secondaryDNS))) {
            return { success: false, error: "Invalid DNS server address" }
          }
          script = `
          . "${dnsScriptPath}" -DNSType "custom" -PrimaryDNS "${primaryDNS}" -SecondaryDNS "${secondaryDNS}"
          exit $LASTEXITCODE
        `
        } else {
          script = `
          . "${dnsScriptPath}" -DNSType "${dnsType}"
          exit $LASTEXITCODE
        `
        }

        const result = await executePowerShell(null, { script, name: "Apply-DNS" })
        return result
      } catch (error: any) {
        return { success: false, error: error.message }
      }
    },
  )

  ipcMain.handle("dns:reset", async (): Promise<any> => {
    try {
      const dnsScriptPath = getScriptPath("unapply.ps1")
      const script = `
        . "${dnsScriptPath}"
        exit $LASTEXITCODE
      `
      const result = await executePowerShell(null, { script, name: "Reset-DNS" })
      return result
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle(
    "dns:test",
    async (_event: IpcMainInvokeEvent, props: TestDNSProps): Promise<any> => {
      try {
        const { hostname = "google.com" } = props
        const script = `
        try {
          $result = nslookup ${hostname} 2>&1
          Write-Host "DNS Test Results for ${hostname}:"
          Write-Host $result
        } catch {
          Write-Host "Error testing DNS: $($_.Exception.Message)"
        }
      `
        const result = await executePowerShell(null, { script, name: "Test-DNS" })
        return result
      } catch (error: any) {
        return { success: false, error: error.message }
      }
    },
  )

  ipcMain.handle("dns:get-adapters", async (): Promise<DNSResult> => {
    try {
      const script = `
        Get-NetAdapter | Where-Object { $_.Status -eq "Up" } | ForEach-Object {
          Write-Host "$($_.Name)|$($_.InterfaceDescription)|$($_.Status)"
        }
      `
      const result = await executePowerShell(null, { script, name: "Get-Adapters" })

      if (result.success) {
        const lines = result
          .output!.trim()
          .split("\n")
          .filter((line) => line.includes("|"))
        const adapters = lines.map((line) => {
          const [name, description, status] = line.split("|")
          return { name: name!.trim(), description: description!.trim(), status: status!.trim() }
        })
        return { success: true, data: adapters }
      } else {
        return { success: false, error: result.error }
      }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle("dns:flush-cache", async (): Promise<any> => {
    try {
      const script = `
        Write-Host "Flushing DNS cache..."
        ipconfig /flushdns
        Write-Host "DNS cache flushed successfully!"
      `
      const result = await executePowerShell(null, { script, name: "Flush-DNS" })
      return result
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })
}

export const cleanupDNSHandlers = (): void => {
  ipcMain.removeHandler("dns:get-current")
  ipcMain.removeHandler("dns:apply")
  ipcMain.removeHandler("dns:reset")
  ipcMain.removeHandler("dns:test")
  ipcMain.removeHandler("dns:get-adapters")
  ipcMain.removeHandler("dns:flush-cache")
}

export default {
  setupDNSHandlers,
  cleanupDNSHandlers,
}
