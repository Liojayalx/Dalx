import dns from "dns"
import { runCommand } from "./processes.ts"

export interface PingResult {
  target: string
  address: string
  sent: number
  lost: number
  average: number | null
  jitter: number | null
  worst: number | null
}

/** Jitter is how much each reply differs from the one before it. */
export function summarize(times: (number | null)[]): Omit<PingResult, "target" | "address"> {
  const replies = times.filter((t): t is number => t !== null)
  const steps = replies.slice(1).map((t, i) => Math.abs(t - replies[i]))
  const average = (v: number[]): number | null =>
    v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
  return {
    sent: times.length,
    lost: times.length - replies.length,
    average: average(replies),
    jitter: average(steps),
    worst: replies.length ? Math.max(...replies) : null,
  }
}

// ping.exe prints its answers in the language of Windows, .NET doesn't
const PING = `
$request = [Console]::In.ReadToEnd() | ConvertFrom-Json
$gateway = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object RouteMetric | Select-Object -First 1).NextHop
$targets = @($request.targets | ForEach-Object { if ($_ -eq 'router') { $gateway } else { $_ } })
$pings = @($targets | ForEach-Object { New-Object Net.NetworkInformation.Ping })
$times = @($targets | ForEach-Object { , (New-Object Collections.ArrayList) })
$end = (Get-Date).AddSeconds($request.seconds)
while ((Get-Date) -lt $end) {
  $tasks = @(for ($i = 0; $i -lt $targets.Count; $i++) { if ($targets[$i]) { $pings[$i].SendPingAsync($targets[$i], 1000) } else { $null } })
  for ($i = 0; $i -lt $targets.Count; $i++) {
    $reply = $null
    if ($tasks[$i]) { try { $reply = $tasks[$i].Result } catch {} ; [void]$times[$i].Add($(if ($reply -and "$($reply.Status)" -eq 'Success') { [int]$reply.RoundtripTime } else { -1 })) }
  }
  Start-Sleep -Milliseconds 200
}
ConvertTo-Json -Compress -Depth 4 -InputObject @(for ($i = 0; $i -lt $targets.Count; $i++) { @{ address = "$($targets[$i])"; times = @($times[$i]) } })`

async function ping(targets: string[], seconds: number): Promise<PingResult[]> {
  const answers = JSON.parse(await runCommand(PING, undefined, { targets, seconds }))
  return answers.map(({ address, times }, i) => ({
    target: targets[i],
    address,
    ...summarize(times.map((t: number) => (t < 0 ? null : t))),
  }))
}

export const checkConnection = (): Promise<PingResult[]> =>
  ping(["router", "1.1.1.1", "8.8.8.8"], 10)

const TEST_SERVER = "https://speed.cloudflare.com"

/** Moves data for a few seconds and returns how fast it went, in bits per second. */
async function load(direction: "down" | "up", seconds: number): Promise<number> {
  const stop = AbortSignal.timeout(seconds * 1000)
  const started = performance.now()
  let bytes = 0
  const chunk = new Uint8Array(1024 * 1024)
  const worker = async (): Promise<void> => {
    while (!stop.aborted) {
      if (direction === "up") {
        const answer = await fetch(`${TEST_SERVER}/__up`, {
          method: "POST",
          body: chunk,
          signal: stop,
        })
        if (!answer.ok) throw new Error("The speed test server is busy. Try again in a while.")
        await answer.arrayBuffer()
        bytes += chunk.length
      } else {
        const answer = await fetch(`${TEST_SERVER}/__down?bytes=25000000`, { signal: stop })
        if (!answer.ok) throw new Error("The speed test server is busy. Try again in a while.")
        for await (const part of answer.body as any) bytes += part.length
      }
    }
  }
  const results = await Promise.allSettled([worker(), worker(), worker(), worker()])
  const failed = results.find((r) => r.status === "rejected" && r.reason?.name !== "TimeoutError")
  if (!bytes) throw failed ? (failed as PromiseRejectedResult).reason : new Error("No connection")
  return (bytes * 8) / ((performance.now() - started) / 1000)
}

export interface SpeedResult {
  download: number
  upload: number
  idle: number | null
  busyDown: number | null
  busyUp: number | null
}

/** Speed, and how much the ping rises while the connection is busy (bufferbloat). */
export async function testSpeed(): Promise<SpeedResult> {
  const [idle] = await ping(["1.1.1.1"], 3)
  const [download, [busyDown]] = await Promise.all([load("down", 8), ping(["1.1.1.1"], 6)])
  const [upload, [busyUp]] = await Promise.all([load("up", 8), ping(["1.1.1.1"], 6)])
  return {
    download,
    upload,
    idle: idle.average,
    busyDown: busyDown.average,
    busyUp: busyUp.average,
  }
}

const DNS_SERVERS = {
  Cloudflare: "1.1.1.1",
  Google: "8.8.8.8",
  Quad9: "9.9.9.9",
  OpenDNS: "208.67.222.222",
  AdGuard: "94.140.14.14",
}
const SITES = ["google.com", "youtube.com", "steampowered.com", "roblox.com", "discord.com"]
SITES.push("microsoft.com", "wikipedia.org", "twitch.tv", "epicgames.com", "amazon.com")

export interface DnsResult {
  name: string
  server: string
  time: number | null
  failed: number
}

/** How long each DNS server takes to look up a name. It has nothing to do with ping in games. */
export async function testDns(): Promise<DnsResult[]> {
  const current = dns.getServers()[0]
  const servers = Object.entries(DNS_SERVERS)
  if (current && !servers.some(([, s]) => s === current))
    servers.unshift(["Your current DNS", current])
  const results = await Promise.all(
    servers.map(async ([name, server]) => {
      const resolver = new dns.promises.Resolver({ timeout: 2000, tries: 1 })
      resolver.setServers([server])
      const times: number[] = []
      let failed = 0
      for (const site of SITES) {
        const started = performance.now()
        await resolver.resolve4(site).then(
          () => times.push(performance.now() - started),
          () => failed++,
        )
      }
      times.sort((a, b) => a - b)
      return {
        name: server === current ? `${name} (in use)`.replace("DNS (in use)", "DNS") : name,
        server,
        time: times.length ? times[times.length >> 1] : null,
        failed,
      }
    }),
  )
  return results.sort((a, b) => (a.time ?? Infinity) - (b.time ?? Infinity))
}
