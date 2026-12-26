import { CURRENT_VERSION } from "./version"

/** What a page showed last time, so it can open with that while Windows is asked again. */
export function lastSeen<T>(name: string): T | null {
  try {
    const saved = JSON.parse(localStorage.getItem(`last:${name}`) ?? "null")
    // another version of the app may have saved it in a different shape
    return saved?.version === CURRENT_VERSION ? saved.value : null
  } catch {
    return null
  }
}

export function remember(name: string, value: unknown): void {
  try {
    localStorage.setItem(`last:${name}`, JSON.stringify({ version: CURRENT_VERSION, value }))
  } catch {
    // storage is full: the page just loads the slow way next time
  }
}
