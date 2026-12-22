import { level } from './wilderness'
import * as T from 'three'
import type { Entity } from '../shared/protocol'
import type { Kind } from '../shared/catalog'

const turn = Math.PI * 2
const colors = [
  0xffad34, 0x65ffd7, 0x87a8ff, 0xffe7a1, 0xd979ff, 0xff6824, 0x45baff, 0xffab50, 0x87ef42, 0x86ceff,
]
const up = new T.Vector3(0, 1, 0)
type Animator = (phase: number) => void
interface Effect {
  root: T.Group
  materials: T.MeshBasicMaterial[]
  age: number
  duration: number
  animate: Animator
}

// Bake the three concentric bevels into a single strip. Normalized radiance on the vertices
// gives a white-hot edge and feathered outer halo with no texture or postprocessing.
function strip(shape: 'slash' | 'glyph' | 'flare' | 'rays') {
  const geom = new T.BufferGeometry()
  const positions: number[] = [],
    light: number[] = [],
    indices: number[] = []
  function point(x: number, y: number, z: number, k: number) {
    positions.push(x, y, z)
    light.push(k, k, k)
  }
  function band(a: number, b: number, r: number, w: number, n: number, taper = false) {
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        angle = a + (b - a) * t
      const width = w * (taper ? Math.sin(t * Math.PI) ** 0.74 : 1)
      for (const [step, v] of [
        [-1, 0],
        [-0.17, 0.78],
        [0, 2.1],
        [0.085, 1],
        [0.47, 0],
      ]) {
        const radius = r + step * width
        const k = positions.length / 3
        point(Math.sin(angle) * radius, 0, Math.cos(angle) * radius, v)
        if (i && step > -1) indices.push(k - 6, k - 5, k, k - 6, k, k - 1)
      }
    }
  }
  if (shape === 'slash') {
    band(-1.55, 1.55, 1, 0.38, 40, true)
    band(-1.38, 1.15, 0.72, 0.058, 24, true)
    band(-0.65, 1.34, 1.05, 0.054, 20, true)
  } else if (shape === 'glyph') {
    band(0, turn, 0.98, 0.072, 72)
    band(0, turn, 0.76, 0.03, 72)
    for (let i = 0; i < 12; i++) {
      const a = (i * turn) / 12
      band(a - 0.088, a + 0.088, 0.877, 0.21, 4, true)
      band(a + 0.104, a + 0.39, 0.821, 0.035, 5)
      band(a - 0.044, a + 0.044, 0.68, 0.35, 2, true)
    }
    band(0, turn, 0.723, 0.037, 6)
    band(Math.PI / 6, turn + Math.PI / 6, 0.723, 0.037, 6)
  } else {
    // The weighted radial falloff keeps the core bright without burying the silhouette.
    const burst = shape === 'rays',
      count = burst ? 14 : 48
    for (let i = 0; i < count; i++) {
      const a = (i * turn) / count,
        x = Math.sin(a),
        z = Math.cos(a)
      const k = positions.length / 3
      if (burst) {
        const radius = 0.54 + 0.4 * Math.sin(i * 13)
        point(x * radius, 1 + 0.3 * Math.sin(i * 12), z * radius, 0)
        point(x * 0.24 - z * 0.026, 0.22, z * 0.24 + x * 0.026, 1.3)
        point(0, 0, 0, 1.9)
        point(x * 0.24 + z * 0.026, 0.22, z * 0.24 - x * 0.026, 1.3)
        indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
      } else {
        const spike = i % 12 === 0 ? 1.35 : i % 6 === 0 ? 0.77 : 0.61
        point(0, 0.12, 0, 1.7)
        point(x * 0.166, 0.09, z * 0.166, 0.65)
        point(x * 0.36, 0.05, z * 0.36, 0.15)
        point(x * spike, 0, z * spike, 0)
        const next = (k + 4) % (count * 4)
        for (let j = 1; j <= 3; j++)
          indices.push(k + j - 1, next + j - 1, next + j, k + j - 1, next + j, k + j)
      }
    }
  }
  geom.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geom.setAttribute('color', new T.Float32BufferAttribute(light, 3))
  geom.setIndex(indices)
  return geom
}

export function makeEffects(scene: T.Scene) {
  const active: Effect[] = []
  const slash = strip('slash'),
    glyph = strip('glyph'),
    rays = strip('rays'),
    flare = strip('flare')
  const core = new T.OctahedronGeometry(0.115)
  const trail = new T.ConeGeometry(0.08, 1, 8)
  trail.translate(0, 0.5, 0)
  const release = (i: number) => {
    const [entry] = active.splice(i, 1)
    entry.root.removeFromParent()
    entry.materials.forEach((m) => m.dispose())
  }
  function trigger(b: Entity, target?: Entity, kind?: Kind, zone = -1) {
    // Cap concurrent work even if many monsters strike together in one simulation tick.
    if (active.length >= 32) release(0)
    const job = b.job ?? 0
    const self = !target || kind === 'heal' || kind === 'guard' || kind === 'haste'
    const color =
      kind === 'heal'
        ? 0x6dff9a
        : kind === 'guard'
          ? 0x5adeff
          : kind === 'haste'
            ? 0xd0fc67
            : kind === 'stun'
              ? 0xffc259
              : kind === 'drain'
                ? 0xe45bff
                : kind === 'slow'
                  ? 0x69baff
                  : b.variant != null
                    ? 0xff7038
                    : colors[job]
    const root = new T.Group()
    const materials: T.MeshBasicMaterial[] = []
    function add(g: T.BufferGeometry, c = color) {
      const m = new T.MeshBasicMaterial({
        color: c,
        side: T.DoubleSide,
        vertexColors: !!g.getAttribute('color'),
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        toneMapped: false,
      })
      m.forceSinglePass = true
      materials.push(m)
      const mesh = new T.Mesh(g, m)
      root.add(mesh)
      return mesh
    }
    const recipient = self ? b : target
    const x = recipient.x,
      z = recipient.z
    const dx = x - b.x,
      dz = z - b.z,
      dist = Math.hypot(dx, dz)
    let duration = 0.39,
      animate: Animator
    const spark = add(flare)
    if (self || kind === 'aoe') {
      duration = self ? 0.84 : 0.61
      root.position.set(x, level(zone, x, z) + 0.11, z)
      const sigil = add(glyph),
        sweep = add(slash),
        burst = add(rays)
      const radius = self ? 1.15 : 2.75
      animate = (t) => {
        const ease = 1 - (1 - t) ** 3,
          size = radius * (0.28 + 0.72 * ease)
        sigil.scale.setScalar(size)
        sigil.rotation.y = t * 1.1
        sweep.rotation.y = -t * 7.9
        sweep.position.y = (self ? 1.74 : 0.54) * t
        sweep.scale.setScalar(size * 0.92)
        burst.scale.set(size, (self ? 2.5 : 1.5) * ease, size)
        burst.rotation.y = -t
        spark.scale.setScalar(size * (1 - t))
        spark.position.y = 0.4 * t
      }
    } else if (dist > 2.75 || (b.variant == null && [1, 2, 3, 6, 7, 8].includes(job))) {
      duration = Math.min(0.55, 0.28 + dist * 0.022)
      const bolt = add(core, 0xfff4d6),
        wake = add(trail),
        impact = add(rays)
      const direction = new T.Vector3()
      animate = (t) => {
        const f = Math.min(t / 0.76, 1)
        const lift = Math.min(dist * 0.08, 0.76)
        root.position.set(
          b.x + dx * f,
          level(zone, b.x + dx * f, b.z + dz * f) + 1.13 - 0.23 * f + lift * Math.sin(f * Math.PI),
          b.z + dz * f,
        )
        direction.set(-dx, 0.23 - lift * Math.PI * Math.cos(f * Math.PI), -dz).normalize()
        wake.quaternion.setFromUnitVectors(up, direction)
        wake.scale.set(1.3, Math.min(dist * f, 1.55), 1.3)
        wake.visible = bolt.visible = f < 1
        spark.scale.setScalar(0.51 + 0.39 * f)
        impact.visible = f === 1
        impact.scale.setScalar(Math.max(0, t - 0.76) * 5)
        impact.position.y = -0.32
      }
    } else {
      root.position.set(x, level(zone, x, z) + 0.96, z)
      const heading = dist ? Math.atan2(dx, dz) : b.angle
      const blade = add(slash),
        impact = add(rays)
      const lean = job === 4 ? -0.64 : 0.47
      root.rotation.y = heading
      animate = (t) => {
        blade.rotation.set(0.17, Math.PI + 3.1 * (t - 0.52), lean, 'ZXY')
        blade.scale.setScalar(0.64 + 0.47 * Math.sin(t * Math.PI))
        spark.scale.setScalar(1.12 * Math.sin(Math.PI * t))
        spark.position.z = -0.11
        impact.scale.setScalar(0.85 * t)
        impact.position.y = -0.13
        impact.rotation.y = 2 * t
      }
    }
    scene.add(root)
    animate(0)
    active.push({ root, materials, age: 0, duration, animate })
  }
  function update(dtSeconds: number) {
    for (let i = active.length - 1; i >= 0; i--) {
      const e = active[i]
      e.age += dtSeconds
      if (e.age >= e.duration) {
        release(i)
        continue
      }
      const t = e.age / e.duration
      e.animate(t)
      for (const m of e.materials) m.opacity = Math.min(1, (1 - t) * 2.65)
    }
  }
  function dispose() {
    while (active.length) release(active.length - 1)
    for (const g of [glyph, rays, slash, flare, trail, core]) g.dispose()
  }
  return { trigger, update, dispose }
}
