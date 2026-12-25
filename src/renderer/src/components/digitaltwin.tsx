import { useState } from "react"
import scene from "@/assets/pc/layers.json"
import rotor from "@/assets/pc/rotor.webp"

// made by art/pc.py; each part is its own picture, so sliding them apart gives the exploded view
const images = import.meta.glob<string>("../assets/pc/*.webp", { eager: true, import: "default" })
const image = (name: string) => images[`../assets/pc/${name}.webp`]

export type Part =
  | "case"
  | "motherboard"
  | "storage"
  | "cpu"
  | "ram"
  | "cooler"
  | "gpu"
  | "roof"
  | "front"
  | "glass"

const bounds = (moved: boolean) => {
  const boxes = scene.layers.map((l) => {
    const [dx, dy] = moved ? l.move : [0, 0]
    return [l.x + dx, l.y + dy, l.x + dx + l.width, l.y + dy + l.height]
  })
  const [left, top] = [0, 1].map((i) => Math.min(...boxes.map((b) => b[i])))
  const [right, bottom] = [2, 3].map((i) => Math.max(...boxes.map((b) => b[i])))
  return { left, top, width: right - left, height: bottom - top }
}
const wide = bounds(true)
const closed = bounds(false)
// zooms in on the assembled PC, so it fills the same space as the exploded one
const zoom = Math.min(wide.width / closed.width, wide.height / closed.height)
const closedTransform = `scale(${zoom}) translate(${
  ((wide.left + wide.width / 2 - closed.left - closed.width / 2) / wide.width) * 100
}%, ${((wide.top + wide.height / 2 - closed.top - closed.height / 2) / wide.height) * 100}%)`

const percent = (value: number, of: number) => `${(value / of) * 100}%`

interface DigitalTwinProps {
  exploded: boolean
  selected: Part | null
  labels: Record<Part, string>
  /** a glow colour for each part, used to show how busy it is */
  glow: Partial<Record<Part, string>>
  onSelect: (part: Part) => void
}

export default function DigitalTwin({
  exploded,
  selected,
  labels,
  glow,
  onSelect,
}: DigitalTwinProps) {
  const [hovered, setHovered] = useState<Part | null>(null)

  return (
    <div
      className="relative w-full transition-transform duration-700 ease-in-out motion-reduce:transition-none"
      style={{
        aspectRatio: `${wide.width} / ${wide.height}`,
        transform: exploded ? "none" : closedTransform,
      }}
    >
      {scene.layers.map((layer) => {
        const part = layer.part as Part
        const color =
          glow[part] ??
          (part === hovered || part === selected ? "var(--color-sparkle-primary)" : undefined)
        return (
          <div
            key={part}
            className="absolute pointer-events-none transition-transform duration-700 ease-in-out motion-reduce:transition-none"
            style={{
              left: percent(layer.x - wide.left, wide.width),
              top: percent(layer.y - wide.top, wide.height),
              width: percent(layer.width, wide.width),
              height: percent(layer.height, wide.height),
              transform: exploded
                ? `translate(${percent(layer.move[0], layer.width)}, ${percent(layer.move[1], layer.height)})`
                : "none",
            }}
          >
            <img
              src={image(part)}
              alt=""
              draggable={false}
              className="absolute inset-0 size-full"
              style={{ filter: color ? `drop-shadow(0 0 7px ${color})` : undefined }}
            />
            {layer.fans.map(([a, b, c, d, x, y], i) => (
              <div
                key={i}
                className="absolute aspect-square"
                style={{
                  left: percent(x, layer.width),
                  top: percent(y, layer.height),
                  width: percent(100, layer.width),
                  transform: `translate(-50%, -50%) matrix(${a / 50}, ${b / 50}, ${c / 50}, ${d / 50}, 0, 0)`,
                }}
              >
                <img
                  src={rotor}
                  alt=""
                  draggable={false}
                  className="size-full animate-[spin_2.5s_linear_infinite] motion-reduce:animate-none"
                />
              </div>
            ))}
            <div
              className="absolute inset-0 bg-sparkle-primary"
              style={{ mask: `url("${image(`${part}-accent`)}") 0 0 / 100% 100%` }}
            />
            <button
              aria-label={`Inspect ${labels[part]}`}
              aria-pressed={part === selected}
              onClick={() => onSelect(part)}
              onMouseEnter={() => setHovered(part)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(part)}
              onBlur={() => setHovered(null)}
              // closed, the glass covers everything, so clicks go through it to the parts inside
              className={`absolute inset-0 cursor-pointer ${
                part === "glass" && !exploded ? "pointer-events-none" : "pointer-events-auto"
              }`}
              style={{
                clipPath: `polygon(${layer.outline.map(([px, py]) => `${px}% ${py}%`).join(", ")})`,
              }}
            />
          </div>
        )
      })}
    </div>
  )
}
