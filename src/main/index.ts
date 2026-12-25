import { app, shell, BrowserWindow, ipcMain } from "electron"
import path, { join } from "path"
import { electronApp, optimizer, is } from "@electron-toolkit/utils"
import * as Sentry from "@sentry/electron/main"
import { IPCMode } from "@sentry/electron/main"
import log from "electron-log"
import "./system"
import "./powershell"
import "./rpc"
import "./tweakHandler"
import "./dnsHandler"
import "./backup"
import { createTray } from "./tray"
import { setupTweaksHandlers } from "./tweakHandler"
import { setupDNSHandlers } from "./dnsHandler"
import Store from "electron-store"
import { startDiscordRPC, stopDiscordRPC } from "./rpc"
import { initAutoUpdater, triggerAutoUpdateCheck } from "./updates.js"

Sentry.init({
  dsn: "https://d1e8991c715dd717e6b7b44dbc5c43dd@o4509167771648000.ingest.us.sentry.io/4509167772958720",
  ipcMode: IPCMode.Both,
})

console.log = log.log
console.error = log.error
console.warn = log.warn

export const logo = "[Sparkle]:"
log.initialize()

if (!app.requestSingleInstanceLock()) app.exit()

// sparkle.exe asks for admin rights, and on some PCs Windows then refuses to start it as a sandboxed
// helper process, which closes the app. RunAsInvoker lets Chromium's next try through.
let compatTimer: NodeJS.Timeout | undefined
app.on("child-process-gone", (_event, details) => {
  if (details.reason !== "launch-failed") return
  console.warn("(main.js) ", logo, `${details.type} process didn't start, trying RunAsInvoker`)
  process.env.__COMPAT_LAYER = "RunAsInvoker"
  // cleared again so programs started from the app can still ask for admin rights
  clearTimeout(compatTimer)
  compatTimer = setTimeout(() => delete process.env.__COMPAT_LAYER, 15000)
})

const store = new Store()

let trayInstance: any = null
if (store.get("showTray") === undefined) {
  store.set("showTray", true)
}

ipcMain.handle("tray:get", () => {
  return store.get("showTray")
})
ipcMain.handle("tray:set", (_event: Electron.IpcMainInvokeEvent, value: boolean) => {
  store.set("showTray", value)
  if (mainWindow) {
    if (value) {
      if (!trayInstance) {
        trayInstance = createTray(mainWindow)
      }
    } else {
      if (trayInstance) {
        trayInstance.destroy()
        trayInstance = null
      }
    }
  }
  return store.get("showTray")
})

const initDiscordRPC = (): void => {
  if (store.get("discord-rpc") === undefined) {
    store.set("discord-rpc", true)
    console.log("(main.js) ", logo, "Starting Discord RPC")
    startDiscordRPC().catch((err: Error) => {
      console.warn("(main.js) ", "Failed to initialize Discord RPC:", err.message)
    })
  } else if (store.get("discord-rpc") === true) {
    console.log("(main.js) ", logo, "Starting Discord RPC (from settings)")
    startDiscordRPC().catch((err: Error) => {
      console.warn("(main.js) ", "Failed to initialize Discord RPC:", err.message)
    })
  }
}

initDiscordRPC()

ipcMain.handle(
  "discord-rpc:toggle",
  async (_event: Electron.IpcMainInvokeEvent, value: boolean) => {
    try {
      if (value) {
        store.set("discord-rpc", true)
        console.log(logo, "Starting Discord RPC")
        startDiscordRPC().catch((err: Error) => {
          console.warn("(main.js) ", "Failed to start Discord RPC:", err.message)
        })
      } else {
        store.set("discord-rpc", false)
        console.log(logo, "Stopping Discord RPC")
        stopDiscordRPC()
      }
      return { success: true, enabled: store.get("discord-rpc") }
    } catch (error: any) {
      console.error(logo, "Error toggling Discord RPC:", error)
      return {
        success: false,
        error: error.message,
        enabled: store.get("discord-rpc"),
      }
    }
  },
)
ipcMain.handle("discord-rpc:get", () => {
  return store.get("discord-rpc")
})

export let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1380,
    backgroundColor: "#0c121f",
    height: 760,
    // minWidth: 1380,
    // minHeight: 760,
    minWidth: 790,
    center: true,
    frame: false,
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, "../../resources/sparkle2.ico"),
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      devTools: app.isPackaged ? false : true,
      sandbox: false,
    },
  })

  mainWindow.webContents.setWindowOpenHandler((details: Electron.HandlerDetails) => {
    shell.openExternal(details.url)
    return { action: "deny" }
  })

  if (is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"])
  } else {
    mainWindow.loadFile(join(__dirname, "../renderer/index.html"))
  }

  mainWindow.once("ready-to-show", () => {
    mainWindow!.show()
  })
}

app.on("second-instance", () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  }
})

app.whenReady().then(() => {
  createWindow()
  initAutoUpdater(() => mainWindow)
  if (store.get("showTray")) {
    setTimeout(() => {
      trayInstance = createTray(mainWindow!)
    }, 50)
  }
  setTimeout(() => {
    void triggerAutoUpdateCheck()
  }, 1500)

  setTimeout(() => {
    setupTweaksHandlers()
    setupDNSHandlers()
  }, 0)

  electronApp.setAppUserModelId("com.parcoil.sparkle")

  app.on("browser-window-created", (_, window: BrowserWindow) => {
    optimizer.watchWindowShortcuts(window)
  })

  ipcMain.on("window-minimize", () => {
    if (mainWindow) mainWindow.minimize()
  })

  ipcMain.on("window-toggle-maximize", () => {
    if (mainWindow) {
      if (mainWindow.isMaximized()) {
        mainWindow.unmaximize()
      } else {
        mainWindow.maximize()
      }
    }
  })

  ipcMain.on("window-close", () => {
    if (mainWindow) {
      if (store.get("showTray")) {
        mainWindow.hide()
      } else {
        app.quit()
      }
    }
  })

  app.on("activate", function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})
