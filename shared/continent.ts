import type { Point } from './physics.js'
import { isPvP } from './catalog.js'

export const span = 42
export const land = (zone: number) => Number.isInteger(zone) && zone >= 0 && zone <= 8
export const layout = [
  [null, 8, 7, 6, 5],
  [0, 1, 2, 3, 4],
] as const
export const origin = (zone: number): Point => ({
  x: span * (zone <= 4 ? zone : 9 - zone),
  z: zone > 4 ? -span : 0,
})
export function offset(base: number, other: number) {
  const a = origin(base),
    b = origin(other)
  return { x: b.x - a.x, z: b.z - a.z }
}
export const fields = Array.from({ length: 9 }, (_, i) => i)
export const borders = fields.map((zone) =>
  fields.flatMap((to) => {
    const { x, z } = offset(zone, to)
    if (Math.abs(x) + Math.abs(z) !== span) return []
    const dx = x / span,
      dz = z / span
    return [
      {
        to,
        dx,
        dz,
        x: dx ? dx * 21 : 6,
        z: dz ? dz * 21 : 4,
        dir: dx > 0 ? '동' : dx < 0 ? '서' : dz > 0 ? '남' : '북',
        warn: isPvP(to) && !isPvP(zone),
      },
    ]
  }),
)
export type Border = (typeof borders)[number][number]
export function crossingAt(zone: number, p: Point, goal: Point) {
  return borders[zone]?.find(
    (edge) => p.x * edge.dx + p.z * edge.dz >= 21 - 1e-6 && goal.x * edge.dx + goal.z * edge.dz > 21,
  )
}
export function nearEdge(zone: number, p: Point, reach = 5) {
  return borders[zone]?.find((edge) => p.x * edge.dx + p.z * edge.dz >= 21 - reach)
}
export function routeAcross(zone: number, target: number): Border[] {
  if (!land(zone) || !land(target) || zone === target) return []
  const queue = [{ id: zone, steps: [] as Border[] }],
    seen = new Set([zone])
  for (const item of queue) {
    for (const exit of borders[item.id]) {
      if (seen.has(exit.to)) continue
      const steps = [...item.steps, exit]
      if (exit.to === target) return steps
      seen.add(exit.to)
      queue.push({ id: exit.to, steps })
    }
  }
  return []
}
