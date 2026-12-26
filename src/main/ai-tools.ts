import type { Proposal, Schema, Tool } from "./agent.ts"
import { createRestorePoint } from "./backup"
import { runCheckup } from "./checkup.ts"
import type { ApplyResult, LibraryTweak, Op, State } from "./engine.ts"
import { advise, readHardwareInfo } from "./hardware.ts"
import { all, engine, findService, hardware, listBenchmarks, rejected, usable } from "./library"
import { checkConnection } from "./network.ts"
import { endProcess, listProcesses } from "./processes.ts"
import { fits } from "./profiles.ts"
import { listStartupApps, setStartupApp } from "./startup.ts"
import { listCrashes, listDrivers, listServices, listTasks, runRepair } from "./system-tools.ts"
import { readHardware, readTelemetry } from "./telemetry.ts"

const none: Schema = { type: "object", properties: {} }
const text = (description: string, options?: string[]) =>
  ({ type: "string", description, ...(options && { enum: options }) }) as const
const gb = (bytes?: number | null): string | null =>
  bytes == null ? null : `${(bytes / 1024 ** 3).toFixed(1)} GB`
const matches = (words: string, ...texts: string[]): boolean => {
  const all = texts.join(" ").toLowerCase()
  return words
    .toLowerCase()
    .split(/\s+/)
    .some((word) => all.includes(word))
}

const show = (value: State["value"] | undefined): string =>
  value === undefined ? "not set" : typeof value === "boolean" ? (value ? "on" : "off") : `${value}`
const setting = (op: Op): string => (op.type === "registry" ? `${op.path}\\${op.name}` : op.name)
const now = (state: State): string => (state.exists ? show(state.value) : "not set")

/** Every change was read back from Windows, so this is what really happened. */
function outcome({ done, failed }: ApplyResult, tweaks: Pick<LibraryTweak, "after">[]): string {
  const worked = done.length ? `Done and checked: ${done.join(", ")}.` : ""
  if (failed.length) {
    const problems = failed.map((f) => `${f.title}: ${f.error}`).join("; ")
    throw new Error(`${problems}. ${worked}`)
  }
  return `${worked}${tweaks.some((t) => t.after === "restart") ? " It needs a restart." : ""}`
}

async function currently(tweaks: LibraryTweak[]): Promise<Proposal["changes"]> {
  const states = await engine.read(tweaks)
  return tweaks.flatMap((tweak, i) =>
    tweak.ops.map((op, j) => ({
      setting: setting(op),
      from: now(states[i][j]),
      to: show(op.value),
    })),
  )
}

const looking: Tool[] = [
  {
    name: "get_hardware",
    label: "Looking at your hardware",
    description:
      "Parts of this PC: CPU, graphics cards and their driver, memory and its speed, drives with health and temperature, screens with refresh rate, board, devices with problems, and the advice NEXUS X has for them.",
    parameters: none,
    read: async () => {
      const info = await readHardwareInfo()
      return { ...info, advice: advise(info).map(({ title, why, page }) => ({ title, why, page })) }
    },
  },
  {
    name: "get_readings",
    label: "Taking live readings",
    description:
      "Measured right now: CPU, graphics card and memory load, graphics temperature, clock speed, free space, uptime and power plan. The CPU temperature can't be measured. null means this PC doesn't report it.",
    parameters: none,
    read: async () => {
      const slow = await readHardware().catch(() => null)
      const r = { ...(await readTelemetry()), ...slow }
      return {
        ...r,
        cpuLoad: `${Math.round(r.cpuLoad)}%`,
        memoryUsed: gb(r.memoryUsed),
        memoryTotal: gb(r.memoryTotal),
        gpuMemoryUsed: gb(r.gpuMemoryUsed),
        diskUsed: gb(r.diskUsed),
        diskTotal: gb(r.diskTotal),
      }
    },
  },
  {
    name: "list_apps",
    label: "Checking running apps",
    description:
      "The running apps that use the most CPU or memory, measured over two seconds. Apps with system: true belong to Windows and can't be ended.",
    parameters: {
      type: "object",
      properties: { sort: text("What to sort by", ["cpu", "memory"]) },
      required: ["sort"],
    },
    read: async ({ sort }) => {
      await listProcesses() // the CPU use is the difference between two looks
      await new Promise((resolve) => setTimeout(resolve, 2000))
      const apps = await listProcesses()
      return apps
        .sort((a, b) => b[sort] - a[sort])
        .slice(0, 15)
        .map((a) => ({
          name: a.name,
          windows: a.count,
          cpu: `${a.cpu.toFixed(1)}%`,
          memory: `${Math.round(a.memory / 1024 ** 2)} MB`,
          system: a.system,
        }))
    },
  },
  {
    name: "list_startup_apps",
    label: "Checking startup apps",
    description: "Apps that open when Windows starts, and whether each is on.",
    parameters: none,
    read: async () =>
      (await listStartupApps()).map(({ id, name, enabled }) => ({ id, name, on: enabled })),
  },
  {
    name: "run_checkup",
    label: "Running the PC checkup",
    description:
      "A quick check for common problems: drive health and type, free space, memory, startup apps, uptime and power plan.",
    parameters: none,
    read: async () =>
      (await runCheckup()).map(({ status, title, detail }) => ({ status, title, detail })),
  },
  {
    name: "list_crashes",
    label: "Reading the crash history",
    description:
      "Blue screens, sudden power-offs and app crashes from Windows' logs of the last 30 days, newest first.",
    parameters: none,
    read: async () => (await listCrashes()).slice(0, 25),
  },
  {
    name: "test_network",
    label: "Testing your connection",
    description:
      "Pings the router and two internet servers for 10 seconds: loss, average, jitter and worst reply in milliseconds.",
    parameters: none,
    read: checkConnection,
  },
  {
    name: "list_drivers",
    label: "Checking drivers",
    description: "Installed drivers with maker, version and date. Search by device, maker or type.",
    parameters: {
      type: "object",
      properties: { search: text("Words to look for, for example: display nvidia") },
      required: ["search"],
    },
    read: async ({ search }) =>
      (await listDrivers()).filter((d) => matches(search, d.device, d.maker, d.type)).slice(0, 25),
  },
  {
    name: "list_services",
    label: "Checking services",
    description:
      "Windows services and scheduled tasks. locked: true means Windows needs it. Search by name, or use 'other companies' for everything not made by Microsoft.",
    parameters: {
      type: "object",
      properties: { search: text("Words to look for, or: other companies") },
      required: ["search"],
    },
    read: async ({ search }) => {
      const [services, tasks] = await Promise.all([listServices(), listTasks()])
      const others = /other companies/i.test(search)
      return {
        services: services
          .filter((s) => (others ? !s.microsoft : matches(search, s.name, s.title)))
          .slice(0, 25)
          .map(({ about, ...s }) => ({ ...s, about: about.slice(0, 120) })),
        tasks: tasks.filter((t) => others || matches(search, t.name, t.title)).slice(0, 15),
      }
    },
  },
  {
    name: "list_fps_tests",
    label: "Reading your FPS tests",
    description:
      "Saved FPS tests per game, before and after a change. 'change' is in percent and only means something when 'clear' is true.",
    parameters: none,
    read: async () =>
      (await listBenchmarks()).map(({ runs, ...game }) => ({
        ...game,
        runs: runs
          .slice(-10)
          .map(({ group, averageFps, low1, stutters, limit, cpu, gpu, temperature }) => ({
            ...{ group, averageFps, low1, stutters, limit, cpu, gpu, temperature },
          })),
      })),
  },
  {
    name: "list_changes",
    label: "Reading the change history",
    description:
      "What NEXUS X changed on this PC so far, newest first, with the id needed to undo it.",
    parameters: none,
    read: async () =>
      (await engine.history())
        .slice(-15)
        .reverse()
        .map(({ id, at, label, changes }) => ({
          id,
          when: new Date(at).toISOString(),
          label,
          changes: changes.map((c) => `${c.title}${c.undone ? " (undone)" : ""}`),
        })),
  },
]

const changing: Tool[] = [
  {
    name: "change_tweaks",
    label: "Changing tweaks",
    description:
      "Turns tweaks from find_tweaks on, or puts them back to what they were. Only what fits this PC.",
    parameters: {
      type: "object",
      properties: {
        ids: { type: "array", items: { type: "string" }, description: "Ids from find_tweaks" },
        on: { type: "boolean" },
      },
      required: ["ids", "on"],
    },
    propose: async ({ ids, on }) => {
      const mine = (await usable(hardware())).filter((t) => ids.includes(t.id))
      const missing = ids.filter((id) => !mine.some((t) => t.id === id))
      if (missing.length) throw new Error(`Not a tweak for this PC: ${missing.join(", ")}`)
      const todo = mine.filter((t) => t.on !== on)
      if (!todo.length) throw new Error(`Nothing to do, they are already ${on ? "on" : "off"}`)
      const changes = await currently(todo)
      return {
        title: `Turn ${on ? "on" : "off"}: ${todo.map((t) => t.title).join(", ")}`,
        changes: on ? changes : changes.map((c) => ({ ...c, to: "what it was before" })),
        downside: on ? todo.map((t) => `${t.title}: ${t.downside}`).join("\n") : "",
        restart: todo.some((t) => t.after === "restart"),
        undo: "You can undo it in the Tweak Center or in Change history.",
        apply: async () =>
          outcome(on ? await engine.apply(todo, "NEXUS AI") : await engine.undo(todo), todo),
      }
    },
  },
  {
    name: "set_startup_app",
    label: "Changing a startup app",
    description: "Lets an app from list_startup_apps open with Windows, or stops it.",
    parameters: {
      type: "object",
      properties: { id: text("Id from list_startup_apps"), on: { type: "boolean" } },
      required: ["id", "on"],
    },
    propose: async ({ id, on }) => {
      const app = (await listStartupApps()).find((a) => a.id === id)
      if (!app) throw new Error("There is no startup app with that id")
      if (app.enabled === on) throw new Error(`It is already ${on ? "on" : "off"}`)
      return {
        title: `${on ? "Let" : "Stop"} ${app.name} ${on ? "open" : "from opening"} when Windows starts`,
        changes: [{ setting: `Opens with Windows: ${app.name}`, from: show(!on), to: show(on) }],
        downside: on ? "Windows takes a little longer to start." : "You have to open it yourself.",
        restart: false,
        undo: "You can switch it back in Tools, Task Manager, Startup apps.",
        apply: async () => {
          await setStartupApp(null, { id, enabled: on })
          const after = (await listStartupApps()).find((a) => a.id === id)
          if (after?.enabled !== on) throw new Error("Windows didn't keep the change")
          return "Done, and checked."
        },
      }
    },
  },
  {
    name: "end_app",
    label: "Closing an app",
    description: "Closes a running app from list_apps. Only apps that don't belong to Windows.",
    parameters: {
      type: "object",
      properties: { name: text("Name from list_apps") },
      required: ["name"],
    },
    propose: async ({ name }) => {
      const app = (await listProcesses()).find(
        (a) => !a.system && a.name.toLowerCase() === name.toLowerCase(),
      )
      if (!app) throw new Error("No running app with that name, or Windows needs it")
      return {
        title: `Close ${app.name}`,
        changes: [{ setting: app.name, from: `open (${gb(app.memory)} of memory)`, to: "closed" }],
        downside: "Anything you haven't saved in it is lost.",
        restart: false,
        undo: "It can't be undone, but you can open the app again.",
        apply: async () => {
          await endProcess(null, app.id)
          return "It was closed."
        },
      }
    },
  },
  {
    name: "set_service",
    label: "Changing a service",
    description: "Changes when a service from list_services starts. Locked ones can't be changed.",
    parameters: {
      type: "object",
      properties: {
        name: text("Name from list_services"),
        start: text("When it starts", ["auto", "delayed-auto", "demand", "disabled"]),
      },
      required: ["name", "start"],
    },
    propose: async ({ name, start }) => {
      const { service, change } = await findService(name, start)
      return {
        title: `Change the service ${service.title}`,
        changes: await currently([change]),
        downside: service.neededBy.length
          ? `Needed by ${service.neededBy.slice(0, 5).join(", ")}.`
          : "Whatever uses it may stop working. NEXUS X can't know everything that does.",
        restart: false,
        undo: "You can undo it in Change history.",
        apply: async () => outcome(await engine.apply([change], "NEXUS AI"), [change]),
      }
    },
  },
  {
    name: "undo_change",
    label: "Undoing a change",
    description: "Puts back everything from one entry of list_changes.",
    parameters: {
      type: "object",
      properties: { id: text("Id from list_changes") },
      required: ["id"],
    },
    propose: async ({ id }) => {
      const session = (await engine.history()).find((s) => s.id === id)
      const left = session?.changes.filter((c) => !c.undone) ?? []
      if (!left.length) throw new Error("There is nothing left to undo there")
      return {
        title: `Undo "${session!.label}"`,
        changes: left.flatMap((c) =>
          c.ops.map((op, i) => ({
            setting: setting(op),
            from: show(op.value),
            to: now(c.before[i]),
          })),
        ),
        downside: "",
        restart: false,
        undo: "You can turn the tweaks on again in the Tweak Center.",
        apply: async () => outcome(await engine.undoSession(id), []),
      }
    },
  },
  {
    name: "create_restore_point",
    label: "Making a restore point",
    description: "Makes a Windows restore point. A good idea before a bigger change.",
    parameters: none,
    propose: async () => ({
      title: "Make a restore point",
      changes: [{ setting: "Restore points", from: "", to: "one more, called NexusAI" }],
      downside: "It uses some space on your drive.",
      restart: false,
      undo: "You can delete it in Restore, Restore points.",
      apply: async () => {
        await createRestorePoint("NexusAI")
        return "The restore point was made."
      },
    }),
  },
  {
    name: "repair_windows",
    label: "Repairing Windows",
    description:
      "scan: looks for damaged Windows files. repair: also replaces them, with files from Windows Update. trim: keeps an SSD fast. The first two can take 20 minutes.",
    parameters: {
      type: "object",
      properties: { kind: text("Which one", ["scan", "repair", "trim"]) },
      required: ["kind"],
    },
    propose: async ({ kind }) => ({
      title: {
        scan: "Look for damaged Windows files",
        repair: "Repair damaged Windows files",
        trim: "Run TRIM on the Windows drive",
      }[kind as "scan" | "repair" | "trim"],
      changes: [
        {
          setting: kind === "trim" ? "Windows drive" : "Windows files",
          from: "",
          to: { scan: "only checked", repair: "damaged ones replaced", trim: "free space cleaned" }[
            kind
          ],
        },
      ],
      downside: kind === "trim" ? "" : "It can take 20 minutes. Keep the PC on.",
      restart: false,
      undo: "There is nothing to undo.",
      apply: async () => `Windows says: ${await runRepair(kind)}`,
    }),
  },
]

/** The tweaks are in the app itself; only which ones are on has to be read from the PC. */
const findTweaks = (mayLook: boolean): Tool => ({
  name: "find_tweaks",
  label: "Looking up tweaks",
  description:
    "Searches the tweaks in NEXUS X, and the popular ones it leaves out because they don't help or do harm. Use 'on' for the ones that are on, 'recommended' for the ones that suit everyone, or 'harmful' for everything that is left out. Otherwise use a few English words.",
  parameters: {
    type: "object",
    properties: { search: text("For example: game bar, telemetry, memory, on, recommended") },
    required: ["search"],
  },
  read: async ({ search }) => {
    const words = search.trim().toLowerCase()
    const known = all.filter((t) => fits(t, null))
    // when Windows can't be read, it can still explain them
    const tweaks: (LibraryTweak & { on?: boolean })[] = mayLook
      ? await usable(hardware()).catch(() => known)
      : known
    const found = tweaks.filter((t) =>
      words === "on"
        ? t.on
        : words === "recommended"
          ? t.risk === "low" && t.verdict === "proven"
          : matches(words, t.title, t.does, t.category, t.id),
    )
    return {
      tweaks: found.slice(0, 20).map(({ id, title, on, does, downside, verdict }) => ({
        id,
        title,
        on,
        does,
        downside,
        verdict,
      })),
      more: Math.max(0, found.length - 20),
      leftOut: rejected
        .filter((r) => words === "harmful" || matches(words, r.title, r.why))
        .slice(0, words === "harmful" ? 40 : 8)
        .map(({ title, why }) => ({ title, why })),
    }
  },
})

export const makeTools = (mayLook: boolean, remember?: (fact: string) => Promise<void>): Tool[] => [
  findTweaks(mayLook),
  ...(mayLook ? [...looking, ...changing] : []),
  ...(remember
    ? [
        {
          name: "remember",
          label: "Saving to memory",
          description:
            "Saves one short fact about the user or their PC for later conversations. Only when they ask for it or clearly state a lasting preference. Never passwords or keys.",
          parameters: {
            type: "object",
            properties: { fact: text("One short sentence") },
            required: ["fact"],
          },
          read: async ({ fact }) => {
            await remember(fact)
            return "Saved."
          },
        } satisfies Tool,
      ]
    : []),
]
