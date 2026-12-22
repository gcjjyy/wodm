import { level } from './wilderness'
import * as T from 'three'
import { flags } from '../shared/community'
import type { View } from '../shared/protocol'

// The server uses the same three passages as these brass thresholds.
// This group owns its geometry and survives until the region changes.
export function socialLayer(scene: T.Object3D) {
  const root = new T.Group()
  root.name = '길드 신호 · 부트 성채'
  scene.add(root)
  const boxGeo = new T.BoxGeometry()
  const diamond = new T.OctahedronGeometry(0.38)
  const circle = new T.RingGeometry(2.9, 3, 48)
  const surfaces = new Map<number, T.Material>()
  const material = (color: number) => {
    let m = surfaces.get(color)
    if (!m) {
      m =
        color < 0x800000
          ? new T.MeshStandardMaterial({ color, metalness: 0.47, roughness: 0.52 })
          : new T.MeshBasicMaterial({ color, side: T.DoubleSide })
      surfaces.set(color, m)
    }
    return m
  }
  const build = (parent: T.Group, geo: T.BufferGeometry, color: number, x: number, y: number, z: number) => {
    const mesh = new T.Mesh(geo, material(color))
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  function box(
    parent: T.Group,
    color: number,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
  ) {
    const m = build(parent, boxGeo, color, x, y, z)
    m.scale.set(a, b, c)
    return m
  }
  const group = () => {
    const g = new T.Group()
    root.add(g)
    return g
  }
  const wall = group(),
    gate = group(),
    lamps = group(),
    beacons = group(),
    pin = group(),
    flag = group()
  const gold = 0xffc568,
    jade = 0x87f9dc,
    red = 0xff7e50,
    bronze = 0x735038,
    slate = 0x3c5057
  let built = false
  const icons: T.Mesh[] = []
  const marker = build(pin, diamond, jade, 0, 2.4, 0)
  box(pin, jade, 0, 1.1, 0, 0.04, 2, 0.04)
  const halo = build(pin, circle, jade, 0, 0.18, 0)
  halo.rotation.x = -Math.PI / 2
  halo.scale.setScalar(0.43)
  function fort() {
    const med = build(wall, circle, jade, 0, 0.14, -12)
    med.rotation.x = -Math.PI / 2
    med.scale.setScalar(2.5 / 3)
    box(wall, jade, 0, 0.12, -12, 2, 0.04, 0.54)
    box(wall, jade, 0, 0.12, -12, 0.54, 0.04, 2)
    for (const sign of [-1, 1]) {
      for (const [a, b] of [
        [4, 14],
        [18, 22],
      ]) {
        const x = (sign * (a + b)) / 2
        box(wall, slate, x, 0.67, -7, b - a, 1.34, 0.72)
        box(wall, bronze, x, 1.4, -7, b - a, 0.17, 0.86)
        box(wall, gold, x, 0.92, -6.62, b - a - 0.22, 0.05, 0.05)
        for (const post of [a, b]) {
          box(wall, bronze, post * sign, 1, -7, 0.7, 2, 0.98)
          box(wall, sign > 0 ? red : jade, post * sign, 2.09, -7, 0.38, 0.16, 0.46)
        }
      }
      for (const z of [-7.75, -6.25]) {
        for (const dx of [-1, 1]) {
          const bar = box(wall, sign > 0 ? gold : jade, sign * 16 + dx * 0.4, 0.093, z, 1, 0.04, 0.16)
          bar.rotation.y = dx * sign * 0.72
        }
      }
    }
    for (let i = -6; i <= 6; i++) box(gate, bronze, i * 0.59, 1, -7, 0.16, 2, 0.2)
    for (const y of [0.27, 1.75]) box(gate, red, 0, y, -7, 7.85, 0.1, 0.26)
  }
  const show = (g: T.Group, v: boolean) => {
    g.visible = v
    return v
  }
  function sync(v: View) {
    const { me, now, social: s } = v
    const { war, mark, featured } = s.community
    const f = s.siege.formal
    if (!built) {
      if (me.zone === 17) fort()
      if ([3, 4].includes(me.zone))
        flags.forEach((o, i) => {
          if (o.zone !== me.zone) return
          const m = build(beacons, circle, gold, o.x, 0.16, o.z)
          m.rotation.x = -Math.PI / 2
          icons[i] = m
          box(beacons, bronze, o.x, 1.45, o.z, 0.1, 2.9, 0.1)
          box(beacons, gold, o.x + 0.45, 2.35, o.z, 0.85, 0.54, 0.08)
        })
      if (me.zone === 3)
        for (const x of [-3.1, 3.1])
          for (const z of [-10, -5, 0, 5, 10]) {
            box(lamps, bronze, x, 0.37, z, 0.22, 0.74, 0.22)
            box(lamps, gold, x, 0.83, z, 0.33, 0.2, 0.33)
            const light = build(lamps, circle, gold, x, 0.09, z)
            light.scale.setScalar(0.27)
            light.rotation.x = -Math.PI / 2
          }
      if (me.zone === 0) {
        box(flag, bronze, -4, 2, -4, 0.12, 4, 0.12)
        box(flag, 0x264f52, -3.25, 3.15, -4, 1.5, 1.5, 0.1)
        box(flag, gold, -3.25, 3.15, -3.92, 0.56, 0.56, 0.05).rotation.z = 0.785
      }
      built = true
    }
    show(wall, me.zone === 17 && !!f && f.stage !== 'ready')
    show(gate, wall.visible && !f?.gate)
    show(lamps, me.zone === 3 && s.publicWorks.litUntil > now)
    show(flag, me.zone === 0 && !!featured)
    beacons.position.y = level(me.zone, 0, 0)
    if (show(beacons, !!war && war.starts <= now && now < war.ends) && war) {
      icons.forEach((m, i) => {
        const owner = war.teams[war.points[i]]
        m.material = material(owner ? (owner.id === s.guild?.id ? jade : red) : gold)
      })
    }
    if (show(pin, !!mark && mark.zone === me.zone && mark.until > now) && mark) {
      pin.position.set(mark.x, level(me.zone, mark.x, mark.z), mark.z)
      marker.rotation.y = now / 500
      marker.position.y = 2.5 + 0.18 * Math.sin(now / 210)
    }
  }
  return {
    sync,
    dispose() {
      root.removeFromParent()
      for (const m of surfaces.values()) m.dispose()
      boxGeo.dispose()
      diamond.dispose()
      circle.dispose()
    },
  }
}
