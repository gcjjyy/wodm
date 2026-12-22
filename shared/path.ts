import { land, surface } from './continent.js'
import { distance, pillars, bound, type Point } from './physics.js'
import { villageBlocks } from './town.js'

const townRects = [...villageBlocks, [0, -14.25, 5.2, 7.75]]
// Use expanded corners to leave room for server rounding at each turn.
export function routeTo(zone: number, from: Point, to: Point): Point[] {
  if (zone === 17 || (land(zone) ? !surface(zone, to.x, to.z) : bound(to.x) !== to.x || bound(to.z) !== to.z))
    return []
  const posts = pillars(zone)
  const corners: Point[] = []
  if (!zone) {
    corners.push({ x: -5.6, z: -22.2 }, { x: 5.6, z: -22.2 }, { x: -5.6, z: -6.1 }, { x: 5.6, z: -6.1 })
    for (const [x, z, w, h] of villageBlocks)
      for (const dx of [-w - 0.21, w + 0.21])
        for (const dz of [-h - 0.21, h + 0.21]) corners.push({ x: x + dx, z: z + dz })
  }
  for (const p of posts)
    for (const dx of [-1.4, 1.4]) for (const dz of [-1.4, 1.4]) corners.push({ x: p.x + dx, z: p.z + dz })
  const clear = (x: number, z: number) =>
    zone
      ? posts.every((p) => (x - p.x) ** 2 + (z - p.z) ** 2 >= 1.08 ** 2 - 1e-6)
      : !(Math.abs(x) < 5.2 && z < -6.5 && z > -22) &&
        !villageBlocks.some(([cx, cz, w, h]) => Math.abs(x - cx) < w - 1e-6 && Math.abs(z - cz) < h - 1e-6)
  function visible(a: Point, b: Point) {
    if (!zone) {
      const dx = b.x - a.x,
        dz = b.z - a.z
      for (const [cx, cz, w, h] of townRects) {
        const x = a.x - cx,
          z = a.z - cz
        if (
          Math.abs(x + dx * 0.5) >= w + Math.abs(dx) * 0.5 - 1e-6 ||
          Math.abs(z + dz * 0.5) >= h + Math.abs(dz) * 0.5 - 1e-6
        )
          continue
        if (Math.abs(x * dz - z * dx) < w * Math.abs(dz) + h * Math.abs(dx) - 1e-6) return false
      }
      return true
    }
    const n = Math.ceil(distance(a, b) * 10)
    for (let i = 1; i < n; i++)
      if (!clear(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false
    return true
  }
  const end = { x: to.x, z: to.z }
  if (!clear(end.x, end.z)) return []
  if (visible(from, end)) return [end]
  const nodes = [from, end, ...corners.filter((p) => clear(p.x, p.z))],
    cost = nodes.map(() => Infinity),
    prev: number[] = [],
    done = new Set<number>()
  cost[0] = 0
  for (;;) {
    let k = -1
    for (let i = 0; i < nodes.length; i++) if (!done.has(i) && cost[i] < (cost[k] ?? Infinity)) k = i
    if (k < 0) return []
    if (k === 1) {
      const path: Point[] = []
      while (k) {
        path.unshift(nodes[k])
        k = prev[k]
      }
      return path
    }
    done.add(k)
    nodes.forEach((p, i) => {
      const d = cost[k] + distance(nodes[k], p)
      if (!done.has(i) && d < cost[i] && visible(nodes[k], p)) {
        cost[i] = d
        prev[i] = k
      }
    })
  }
}

import { origin, routeAcross, sign, trail, borders } from './continent.js'
// A leg ends just beyond the pass. The next one is expressed in the receiving frame.
export function itinerary(zone: number, start: Point, goal: number, pin?: Point) {
  const legs: { zone: number; next?: number; steps: Point[] }[] = []
  const line: Point[] = []
  let pos = start
  for (const exit of [...routeAcross(zone, goal), undefined]) {
    const previous = legs.at(-1)?.zone
    const entry = borders[zone]?.find((e) => e.to === previous)
    const incoming = entry ? trail(zone, entry).reverse().slice(1) : []
    const hub = exit ? sign(zone, exit) : { x: 0, z: 4 }
    const approach = routeTo(zone, incoming.at(-1) ?? pos, !exit && !entry && pin ? pin : hub)
    if (!approach.length) return
    const steps = [...incoming, ...approach]
    if (exit) steps.push(...trail(zone, exit))
    else if (pin && entry) {
      const last = routeTo(zone, hub, pin)
      if (!last.length) return
      steps.push(...last)
    }
    const base = origin(zone)
    for (const p of steps) line.push({ x: p.x + base.x, z: p.z + base.z })
    legs.push({ zone, next: exit?.to, steps })
    if (exit) {
      steps.push({ x: exit.x + exit.dx * 3, z: exit.z + exit.dz * 3 })
      zone = exit.to
      pos = { x: -exit.x, z: -exit.z }
    }
  }
  return { legs, line }
}
