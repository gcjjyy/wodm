import { land, surface } from './continent.js'
import { villageBlocks } from './town.js'
export interface Point {
  x: number
  z: number
}

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
export const bound = (v: number) => Math.max(-21, Math.min(21, v))

/** Apply a fixed travel budget, sliding along the face of the town altar. */
export function approach(p: Point, to: Point, step: number, zone?: number) {
  const d = distance(p, to)
  if (!d || step <= 0) return
  const t = Math.min(1, step / d)
  let x = p.x + (to.x - p.x) * t,
    z = p.z + (to.z - p.z) * t
  if (zone !== undefined && land(zone)) {
    if (!surface(zone, x, z)) {
      if (surface(zone, x, p.z)) z = p.z
      else if (surface(zone, p.x, z)) x = p.x
      else return
    }
  } else {
    x = bound(x)
    z = bound(z)
  }
  if (zone === 0 && Math.abs(x) < 5.2 && z < -6.5 && z > -22) {
    if (p.z >= -6.5) z = -6.5
    else if (p.z <= -22) z = -22
    else x = Math.sign(p.x) * 5.2
  }
  if (zone === 0)
    for (const [cx, cz, w, h] of villageBlocks) {
      const dx = x - cx,
        dz = z - cz
      if (Math.abs(dx) < w && Math.abs(dz) < h) {
        if (Math.abs(p.x - cx) >= w || (Math.abs(p.z - cz) < h && w - Math.abs(dx) < h - Math.abs(dz)))
          x = cx + Math.sign(dx || 1) * w
        else z = cz + Math.sign(dz || 1) * h
      }
    }
  if (zone)
    for (const c of pillars(zone)) {
      const r = Math.hypot(x - c.x, z - c.z)
      if (r < 1.08) {
        x = c.x + 1.08 * (r ? (x - c.x) / r : 1)
        z = c.z + (r ? (1.08 * (z - c.z)) / r : 0)
      }
    }
  p.x = x
  p.z = z
}

import { races } from './catalog.js'
export function walkSpeed(
  race: number,
  haste: boolean,
  slow: boolean,
  carrying: boolean,
  bonus = 0,
  walking = false,
) {
  return (
    ((walking ? 4.5 : 8) + races[race].speed + bonus) *
    (haste ? 1.35 : 1) *
    (slow ? 0.6 : 1) *
    (carrying ? 0.9 : 1)
  )
}

export const pillars = (zone: number) =>
  isPvP(zone)
    ? [
        { x: 9, z: -3 },
        { x: -9, z: 5 },
      ]
    : []
import { isPvP } from './catalog.js'
export function blockedShot(zone: number, a: Point, b: Point) {
  const x = b.x - a.x,
    z = b.z - a.z
  return pillars(zone).some((p) => {
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1)))
    return Math.hypot(a.x + x * t - p.x, a.z + z * t - p.z) < 0.82
  })
}
