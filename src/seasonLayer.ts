import { level } from './wilderness'
import * as T from 'three'
import type { View } from '../shared/protocol'
import { seasonPoints } from '../shared/season'

function dispose(group: T.Object3D) {
  group.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.geometry.dispose()
      o.material.dispose()
    }
  })
  group.removeFromParent()
}

/** Local cosmetic attachments never become combat targets. Each survey point has a distinctive silhouette. */
export function seasonLayer(scene: T.Scene) {
  const root = new T.Group(),
    companion = new T.Group(),
    sites = new T.Group()
  scene.add(root)
  root.add(companion, sites)
  function add(
    g: T.Group,
    geometry: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    glow = false,
  ) {
    const mesh = new T.Mesh(
      geometry,
      glow
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshStandardMaterial({ color, roughness: 0.44, metalness: 0.55 }),
    )
    mesh.position.set(x, y, z)
    g.add(mesh)
    return mesh
  }
  const brass = 0xe7ae59,
    steel = 0x30393d,
    glow = 0x7dfcdb
  add(companion, new T.DodecahedronGeometry(0.23), steel, 0, 0, 0)
  const dial = add(companion, new T.TorusGeometry(0.23, 0.036, 6, 16), brass, 0, 0, 0)
  dial.rotation.x = 0.65
  const lens = add(companion, new T.SphereGeometry(0.115, 8, 6), glow, 0, 0.06, 0.17, true)
  for (const side of [-1, 1]) {
    add(companion, new T.BoxGeometry(0.25, 0.038, 0.13), brass, 0.24 * side, 0.02, 0).rotation.z = side * 0.4
    add(companion, new T.OctahedronGeometry(0.065), glow, 0.36 * side, 0.07, 0, true)
  }
  const sky = add(companion, new T.IcosahedronGeometry(0.075), 0xd3adff, 0, 0.44, 0, true)
  let previous = ''
  function sync(v: View) {
    const b = v.me,
      s = b.season,
      f = v.festival
    if (!s || !f) return
    const t = v.now * 0.002
    companion.visible = s.wind
    companion.position.set(b.x + 0.87, level(b.zone, b.x, b.z) + 0.96 + 0.12 * Math.sin(t), b.z + 0.38)
    companion.rotation.y = 0.6 * Math.sin(t * 0.4)
    lens.material.color.setHex(s.designs ? [glow, 0xffb450, 0xd2acff][s.paint] : glow)
    sky.visible = s.sky
    dial.rotation.y = t
    const signature = [
      b.zone,
      f.slot,
      f.alarm,
      f.switches,
      f.harvestUntil > v.now,
      s.task,
      s.checks,
      (s.regrow[b.zone - 1] ?? 0) > v.now,
    ].join('-')
    if (previous !== signature) {
      previous = signature
      for (const child of [...sites.children]) dispose(child)
      for (const site of seasonPoints(b.zone, f)) {
        const dummy = site.id.startsWith('dummy'),
          gather = site.id === 'gather'
        if (dummy && (s.task !== 2 || s.checks & (1 << Number(site.id.slice(-1))))) continue
        const color = dummy ? 0xf29968 : gather ? (s.regrow[b.zone - 1] > v.now ? 0x77a9c6 : glow) : 0xffbe54
        const g = new T.Group()
        g.position.set(site.x, level(b.zone, site.x, site.z) + 0.08, site.z)
        sites.add(g)
        add(g, new T.CylinderGeometry(0.42, 0.55, 0.22, 8), steel, 0, 0.11, 0)
        add(g, new T.TorusGeometry(0.45, 0.032, 6, 20), color, 0, 0.23, 0, true).rotation.x = Math.PI / 2
        if (dummy) {
          add(g, new T.CylinderGeometry(0.2, 0.15, 0.6, 7), brass, 0, 0.53, 0)
          add(g, new T.SphereGeometry(0.17, 8, 6), 0xd99f66, 0, 0.97, 0)
          add(g, new T.BoxGeometry(0.87, 0.12, 0.14), color, 0, 0.71, 0)
        } else if (gather) {
          for (let j = -1; j < 2; j++)
            add(g, new T.OctahedronGeometry(0.2), j ? brass : color, j * 0.21, 0.49, 0.02, j === 0).scale.y =
              j ? 1.25 : 2.3
        } else {
          add(g, new T.CylinderGeometry(0.095, 0.095, 0.55, 8), brass, 0, 0.48, 0)
          add(g, new T.BoxGeometry(0.45, 0.28, 0.16), color, 0, 0.8, 0, true)
        }
        const marker = add(g, new T.OctahedronGeometry(0.14), color, 0, 1.44, 0, true)
        marker.scale.y = 1.5
      }
    }
    for (const g of sites.children) g.children.at(-1)!.position.y = 1.4 + Math.sin(t) * 0.08
  }
  return { sync, dispose: () => dispose(root) }
}
