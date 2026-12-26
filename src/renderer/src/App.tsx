import { useState, useEffect } from "react"
import { Routes, Route, Navigate } from "react-router-dom"
import TitleBar from "./components/titlebar"
import Nav from "./components/nav"
import "./App.css"
import { ToastContainer, Slide } from "react-toastify"
import Home from "./pages/Home"
import Tweaks from "./pages/Tweaks"
import Clean from "./pages/Clean"
import Apps from "./pages/Apps"
import Utilities from "./pages/Utilities"
import DNS from "./pages/DNS"
import Checkup from "./pages/Checkup"
import Processes from "./pages/Processes"
import Settings from "./pages/Settings"
import Backup from "./pages/Backup"
import Library from "./pages/Library"
import Games from "./pages/Games"
import Network from "./pages/Network"
import Hardware from "./pages/Hardware"
import Services from "./pages/Services"
import Drivers from "./pages/Drivers"
import Repair from "./pages/Repair"
import History from "./pages/History"
import Ai from "./pages/Ai"
import Optimizer from "./pages/Optimizer"
import Tools from "./pages/Tools"
import Telemetry from "./pages/Telemetry"
import PageHeader from "./components/pageheader"
import { load } from "./components/page"
import FirstTime from "./components/firsttime"
import UpdateManager from "./components/updatemanager"

// shows everyone the new look once; after that their choice in Settings stays
if (!localStorage.getItem("titanium-shown")) {
  localStorage.setItem("titanium-shown", "true")
  localStorage.setItem("theme", "titanium")
}
document.body.dataset.accent = localStorage.getItem("accent") || "purple"

function App() {
  const [theme, setTheme] = useState(localStorage.getItem("theme") || "titanium")
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    localStorage.getItem("sidebarCollapsed") === "true",
  )
  useEffect(() => {
    const applyTheme = (theme) => {
      document.body.classList.remove("titanium", "light", "purple", "dark", "gray", "classic")
      if (theme === "system" || !theme) {
        const systemTheme = window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        document.body.classList.add(systemTheme)
        document.body.setAttribute("data-theme", systemTheme)
      } else {
        document.body.classList.add(theme)
        document.body.setAttribute("data-theme", theme)
      }
    }

    applyTheme(theme)

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)")
    const handleSystemThemeChange = () => {
      if ((localStorage.getItem("theme") || "system") === "system") applyTheme("system")
    }

    const handleStorageChange = (e) => {
      if (e.key === "theme") setTheme(e.newValue || "system")
    }

    mediaQuery.addEventListener("change", handleSystemThemeChange)
    window.addEventListener("storage", handleStorageChange)

    if (localStorage.getItem("posthogDisabled") === "true") {
      document.body.classList.add("ph-no-capture")
    } else {
      document.body.classList.remove("ph-no-capture")
    }

    return () => {
      mediaQuery.removeEventListener("change", handleSystemThemeChange)
      window.removeEventListener("storage", handleStorageChange)
    }
  }, [theme])

  // gets the slow answers ready once the first page has settled
  useEffect(() => {
    const timer = setTimeout(() => load("library:list").catch(() => {}), 3000)
    return () => clearTimeout(timer)
  }, [])

  const toggleSidebar = () => {
    const newCollapsed = !sidebarCollapsed
    setSidebarCollapsed(newCollapsed)
    localStorage.setItem("sidebarCollapsed", newCollapsed.toString())
  }

  return (
    <div className="app-shell flex flex-col h-screen bg-sparkle-bg text-sparkle-text overflow-hidden">
      <FirstTime />
      <TitleBar onToggleSidebar={toggleSidebar} />
      <Nav collapsed={sidebarCollapsed} />
      <div className="flex flex-1 min-h-0 pt-[54px]">
        <main
          className={`flex-1 min-w-0 flex flex-col px-5 pb-3 pt-1 transition-[margin] duration-300 ${sidebarCollapsed ? "ml-[68px]" : "ml-[220px]"}`}
        >
          <PageHeader />
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/tweaks" element={<Tweaks />} />
            <Route path="/clean" element={<Clean />} />
            <Route path="/backup" element={<Backup />} />
            <Route path="/utilities" element={<Utilities />} />
            <Route path="/checkup" element={<Checkup />} />
            <Route path="/processes" element={<Processes />} />
            <Route path="/dns" element={<DNS />} />
            <Route path="/apps" element={<Apps />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/library" element={<Library />} />
            <Route path="/games" element={<Games />} />
            <Route path="/network" element={<Network />} />
            <Route path="/hardware" element={<Hardware />} />
            <Route path="/services" element={<Services />} />
            <Route path="/drivers" element={<Drivers />} />
            <Route path="/repair" element={<Repair />} />
            <Route path="/history" element={<History />} />
            <Route path="/ai" element={<Ai />} />
            <Route path="/optimizer" element={<Optimizer />} />
            <Route path="/tools" element={<Tools />} />
            <Route path="/telemetry" element={<Telemetry />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      <UpdateManager />
      <ToastContainer
        stacked
        limit={5}
        position="bottom-right"
        theme="dark"
        transition={Slide}
        hideProgressBar
        pauseOnFocusLoss={false}
      />
    </div>
  )
}

export default App
