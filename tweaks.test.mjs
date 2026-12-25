import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null)

for (const { name: dir } of fs
  .readdirSync("tweaks", { withFileTypes: true })
  .filter((entry) => entry.isDirectory())) {
  test(dir, () => {
    const meta = JSON.parse(read(`tweaks/${dir}/meta.json`))
    const apply = read(`tweaks/${dir}/apply.ps1`)
    const unapply = read(`tweaks/${dir}/unapply.ps1`)

    assert.ok(meta.name && meta.title && meta.description && meta.category?.length)
    // the NVIDIA tweak runs an exe instead of a script
    if (dir !== "optimize-nvidia-settings") assert.ok(apply, "apply.ps1 missing")
    if (meta.quick) {
      assert.ok(meta.reversible !== false && !meta.warning && !meta.modal, "too risky for quick")
      assert.doesNotMatch(apply, /winget|Appx|Service|bcdedit|powercfg|netsh|Remove-Item /)
    }
    if (meta.reversible === false) return
    assert.ok(unapply, "reversible tweak without unapply.ps1")

    // every registry value a tweak writes must be handled by its undo
    if (dir === "remove-onedrive") return // undo is a reinstall
    for (const [, value] of apply.matchAll(/Set-ItemProperty.*-Name "?([\w-]+)"?/g)) {
      assert.ok(unapply.includes(value), `unapply.ps1 does not restore ${value}`)
    }
  })
}
