import fs from "fs/promises"
import path from "path"

export interface BigFile {
  path: string
  name: string
  size: number
}

const MIN_SIZE = 50 * 1024 * 1024
const MAX_RESULTS = 30

/** Finds the largest files under a folder. Skips AppData and hidden folders: apps need what is in there. */
export async function findBigFiles(root: string, minSize = MIN_SIZE): Promise<BigFile[]> {
  const files: BigFile[] = []
  const folders = [root]

  while (folders.length) {
    const folder = folders.pop()!
    // folders we aren't allowed to read are skipped
    const entries = await fs.readdir(folder, { withFileTypes: true }).catch(() => [])
    await Promise.all(
      entries.map(async (entry) => {
        const full = path.join(folder, entry.name)
        // links are neither, so a folder is never counted twice
        if (entry.isDirectory()) {
          if (!entry.name.startsWith(".") && full !== path.join(root, "AppData")) folders.push(full)
        } else if (entry.isFile()) {
          const stat = await fs.stat(full).catch(() => null)
          // blocks = space really used, so OneDrive files that are only online count as 0
          const size = stat ? stat.blocks * 512 : 0
          if (size >= minSize) files.push({ path: full, name: entry.name, size })
        }
      }),
    )
  }
  return files.sort((a, b) => b.size - a.size).slice(0, MAX_RESULTS)
}
