import type { Point } from './physics.js'
import { isPvP } from './catalog.js'

// Origins are local frames for quests and saves. The surface itself uses metres.
const centers = [
  { x: 0, z: 0 },
  { x: 210, z: 32 },
  { x: 510, z: -72 },
  { x: 835, z: 74 },
  { x: 1200, z: 20 },
  { x: 1070, z: -338 },
  { x: 750, z: -490 },
  { x: 435, z: -350 },
  { x: 90, z: -270 },
]
export const fields = centers.map((_, i) => i)
export const land = (zone: number) => Number.isInteger(zone) && !!centers[zone]
export const origin = (zone: number): Point => centers[zone] ?? { x: 0, z: 0 }
export function offset(base: number, other: number) {
  const a = origin(base),
    b = origin(other)
  return { x: b.x - a.x, z: b.z - a.z }
}
export function nearest(x: number, z: number) {
  let best = Infinity,
    id = 0
  for (let i = 0; i < centers.length; i++) {
    const a = centers[i],
      d = (x - a.x) ** 2 + (z - a.z) ** 2
    if (d < best) {
      best = d
      id = i
    }
  }
  return id
}
export function inland(x: number, z: number, id = nearest(x, z)) {
  const a = centers[id]
  return (
    265 -
    Math.hypot(x - a.x, z - a.z) +
    16 * Math.sin(x * 0.027 + z * 0.018) +
    10 * Math.cos(z * 0.052 - x * 0.021) +
    5 * Math.sin(z * 0.12 + x * 0.071)
  )
}
export function surface(zone: number, x: number, z: number) {
  const a = origin(zone)
  return inland(x + a.x, z + a.z) >= 0
}
// Every pair has a bisector for free traversal. Only marked passes have roads.
const links = [
  [0, 1],
  [1, 2],
  [1, 8],
  [2, 3],
  [2, 7],
  [3, 4],
  [3, 5],
  [4, 5],
  [5, 6],
  [6, 7],
  [7, 8],
]
export const passes = fields.map((zone) =>
  fields
    .filter((to) => zone !== to)
    .map((to) => {
      const { x, z } = offset(zone, to),
        length = Math.hypot(x, z),
        dx = x / length,
        dz = z / length
      return {
        to,
        dx,
        dz,
        x: x / 2,
        z: z / 2,
        reach: length / 2,
        dir: ['동', '남동', '남', '남서', '서', '북서', '북', '북동'][
          (Math.round((Math.atan2(dz, dx) * 4) / Math.PI) + 8) % 8
        ],
        warn: isPvP(to) && !isPvP(zone),
      }
    }),
)
export const borders = passes.map((list, id) =>
  list.filter((e) => links.some((pair) => pair.includes(id) && pair.includes(e.to))),
)
export type Border = (typeof passes)[number][number]
export function nearEdge(zone: number, p: Point, reach = 5) {
  let best: Border | undefined
  for (const e of passes[zone] ?? []) {
    const gap = e.reach - e.dx * p.x - e.dz * p.z
    if (gap <= reach) {
      best = e
      reach = gap
    }
  }
  return best
}
export function crossingAt(zone: number, p: Point) {
  const a = origin(zone),
    to = nearest(p.x + a.x, p.z + a.z)
  return passes[zone]?.find((e) => e.to === to)
}
export function routeAcross(zone: number, target: number): Border[] {
  if (!land(zone) || !land(target) || zone === target) return []
  const queue = [{ id: zone, steps: [] as Border[] }],
    seen = new Set([zone])
  for (const item of queue)
    for (const exit of borders[item.id]) {
      if (seen.has(exit.to)) continue
      const steps = [...item.steps, exit]
      if (exit.to === target) return steps
      seen.add(exit.to)
      queue.push({ id: exit.to, steps })
    }
  return []
}
export function roadPoint(zone: number, e: Border, t: number) {
  const bend = Math.sin(t * Math.PI) ** 2 * (Math.sin(t * 5 + zone + e.to) * 0.105 * e.reach)
  return { x: e.x * t - e.dz * bend, z: e.z * t + e.dx * bend }
}
export function sign(zone: number, e: Border) {
  return zone === 0
    ? { x: 18, z: 4 }
    : { x: e.dx * 18, z: Math.abs(e.dx) > 0.88 ? (e.dz < -0.1 ? -9 : 6) : e.dz * 18 }
}
export function trail(zone: number, e: Border) {
  return Array.from({ length: 13 }, (_, i) => roadPoint(zone, e, 0.2 + i / 15))
}
