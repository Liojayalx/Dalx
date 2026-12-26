# Windows features the app uses

| Purpose | What is used | Where |
|---|---|---|
| Registry | .NET `RegistryKey`, 64-bit view | `src/main/engine.ts` |
| Services | `Win32_Service` to read, `sc.exe config` to change | `engine.ts`, `system-tools.ts` |
| Scheduled tasks | `Get-`, `Enable-` and `Disable-ScheduledTask` | `engine.ts`, `system-tools.ts` |
| Power plan | `powercfg` | `engine.ts` |
| Graphics temperature, fan | `D3DKMTQueryAdapterInfo`, type 62 | `telemetry.ts` |
| Frame times | PresentMon, which reads Windows event tracing (ETW) | `benchmark.ts` |
| Drives | `Get-PhysicalDisk`, `Get-StorageReliabilityCounter`, `fsutil` for TRIM | `hardware.ts` |
| Drivers | `Win32_PnPSignedDriver`, `pnputil /export-driver` | `system-tools.ts` |
| Crashes | `Get-WinEvent`: WER 1001, Kernel-Power 41, Application Error 1000 | `system-tools.ts` |
| Windows health | `Repair-WindowsImage` (DISM) | `system-tools.ts` |
| Ping | .NET `Ping.SendPingAsync` | `network.ts` |
| Background priority | `Process.PriorityClass`, only BelowNormal and Normal | `games.ts` |

Game mode never opens, changes or injects into the game's process beyond reading its path and window handle.
