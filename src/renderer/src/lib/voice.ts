import { create } from "zustand"
import { reason } from "@/components/page"
import { invoke } from "@/lib/electron"

const QUIET_MS = 1600 // a pause this long means you're done
const LONGEST_MS = 60_000
const LOUD = 0.015

/** 16-bit mono WAV, the one format every speech service takes. */
export function toWav(samples: Float32Array, rate: number): Uint8Array {
  const bytes = new DataView(new ArrayBuffer(44 + samples.length * 2))
  const write = (at: number, text: string): void =>
    [...text].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)))
  write(0, "RIFF")
  bytes.setUint32(4, 36 + samples.length * 2, true)
  write(8, "WAVEfmt ")
  bytes.setUint32(16, 16, true)
  bytes.setUint16(20, 1, true)
  bytes.setUint16(22, 1, true)
  bytes.setUint32(24, rate, true)
  bytes.setUint32(28, rate * 2, true)
  bytes.setUint16(32, 2, true)
  bytes.setUint16(34, 16, true)
  write(36, "data")
  bytes.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true))
  return new Uint8Array(bytes.buffer)
}

export interface VoiceSettings {
  mic: string
  voice: string
  rate: number
  /** read answers to spoken questions aloud */
  speak: boolean
  /** listen again after an answer was read */
  conversation: boolean
}
const saved: Partial<VoiceSettings> = JSON.parse(localStorage.getItem("ai-voice") ?? "{}")

interface VoiceState extends VoiceSettings {
  state: "idle" | "listening" | "understanding" | "speaking"
  error: string
  change: (change: Partial<VoiceSettings>) => void
}

export const useVoice = create<VoiceState>((set) => ({
  ...{ mic: "", voice: "", rate: 1, speak: true, conversation: false },
  ...saved,
  state: "idle",
  error: "",
  change: (change) => {
    set(change)
    const { mic, voice, rate, speak, conversation } = { ...useVoice.getState(), ...change }
    localStorage.setItem("ai-voice", JSON.stringify({ mic, voice, rate, speak, conversation }))
  },
}))

let finish: ((use: boolean) => void) | null = null

/** Records until you stop talking, and answers what you said; empty when that was nothing. */
export async function listen(): Promise<string> {
  silence()
  useVoice.setState({ state: "listening", error: "" })
  let stream: MediaStream | null = null
  let audio: AudioContext | null = null
  try {
    const { mic } = useVoice.getState()
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { ...(mic && { deviceId: mic }), echoCancellation: true, noiseSuppression: true },
    })
    audio = new AudioContext()
    const meter = audio.createAnalyser()
    audio.createMediaStreamSource(stream).connect(meter)
    const recorder = new MediaRecorder(stream)
    const parts: Blob[] = []
    recorder.ondataavailable = (e) => parts.push(e.data)
    recorder.start()

    const wanted = await new Promise<boolean>((resolve) => {
      const start = Date.now()
      let heard = 0
      const wave = new Float32Array(meter.fftSize)
      const timer = setInterval(() => {
        meter.getFloatTimeDomainData(wave)
        const volume = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length)
        const now = Date.now()
        if (volume > LOUD) heard = now
        const done = heard ? now - heard > QUIET_MS : now - start > 8000
        if (done || now - start > LONGEST_MS) resolve(!!heard)
      }, 100)
      finish = (use) => {
        clearInterval(timer)
        resolve(use)
      }
    })
    finish?.(wanted) // also stops the timer
    finish = null
    await new Promise((resolve) => {
      recorder.onstop = resolve
      recorder.stop()
    })
    if (!wanted) return ""

    useVoice.setState({ state: "understanding" })
    const sound = await audio.decodeAudioData(await new Blob(parts).arrayBuffer())
    const offline = new OfflineAudioContext(1, Math.ceil(sound.duration * 16000), 16000)
    const source = offline.createBufferSource()
    source.buffer = sound
    source.connect(offline.destination)
    source.start()
    const samples = (await offline.startRendering()).getChannelData(0)
    return await invoke({ channel: "ai:transcribe", payload: toWav(samples, 16000) })
  } catch (error: any) {
    const messages = {
      NotFoundError: "No microphone was found.",
      NotAllowedError:
        "Windows doesn't let NEXUS X use the microphone. Allow it in Windows' privacy settings.",
    }
    useVoice.setState({ error: messages[error?.name] ?? reason(error) })
    return ""
  } finally {
    stream?.getTracks().forEach((track) => track.stop())
    audio?.close()
    useVoice.setState({ state: "idle" })
  }
}

/** Ends the recording; `use` false throws it away. */
export const stopListening = (use = true): void => finish?.(use)

const plain = (markdown: string): string =>
  markdown
    .replace(/```[\s\S]*?```/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*[|:-]+\s*$/gm, "")
    .replace(/[*_#`>|]/g, "")

/** Reads something aloud with a voice from Windows; answers true when it wasn't interrupted. */
export function speak(markdown: string): Promise<boolean> {
  silence()
  const { voice, rate } = useVoice.getState()
  const speech = new SpeechSynthesisUtterance(plain(markdown))
  speech.voice = speechSynthesis.getVoices().find((v) => v.name === voice) ?? null
  speech.rate = rate
  useVoice.setState({ state: "speaking" })
  return new Promise((resolve) => {
    const end = (whole: boolean) => () => {
      if (useVoice.getState().state === "speaking") useVoice.setState({ state: "idle" })
      resolve(whole)
    }
    speech.onend = end(true)
    speech.onerror = end(false)
    speechSynthesis.speak(speech)
  })
}

export const silence = (): void => speechSynthesis.cancel()
