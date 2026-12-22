import { level } from './wilderness'
import * as T from 'three'
import type { View } from '../shared/protocol'
import { danger, type Hazard } from '../shared/field'

// Canvas rows run towards positive Z after rotating the plane onto the ground.
function paint(canvas: HTMLCanvasElement, h: Hazard) {
  const ctx = canvas.getContext('2d')!,
    size = canvas.width,
    scale = 22 / size
  const pixels = ctx.createImageData(size, size)
  const inside = (x: number, z: number) => danger(h, { x, z })
  for (let j = 0; j < size; j++) {
    const z = h.z + (j + 0.5 - size / 2) * scale
    for (let i = 0; i < size; i++) {
      const x = h.x + (i + 0.5 - size / 2) * scale
      const warning = inside(x, z)
      const safe = h.shape === 'safe' && Math.hypot(x - h.x, z - h.z) <= h.radius
      if (!warning && !safe) continue
      const edge = [inside(x + 0.14, z), inside(x - 0.14, z), inside(x, z + 0.14), inside(x, z - 0.14)].some(
        (k) => k !== warning,
      )
      const p = (j * size + i) * 4,
        c = pixels.data
      c[p] = safe ? 35 : 255
      c[p + 1] = safe ? 221 : edge ? 187 : 46
      c[p + 2] = safe ? 255 : edge ? 75 : 14
      c[p + 3] = edge ? 255 : (i + j) % 14 < 3 ? 176 : 105
    }
  }
  ctx.putImageData(pixels, 0, 0)
}
export function dangerLayer(scene: T.Scene) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const material = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map, side: T.DoubleSide })
  const plane = new T.Mesh(new T.PlaneGeometry(22, 22), material)
  plane.rotation.x = -Math.PI / 2
  plane.visible = false
  plane.renderOrder = 2
  scene.add(plane)
  let last = -1
  return {
    sync(v: View) {
      const h = v.mobs.find((b) => b.hazard)?.hazard
      if (!h || h.until <= v.now) {
        plane.visible = false
        return
      }
      if (h.start !== last) {
        last = h.start
        paint(canvas, h)
        map.needsUpdate = true
        plane.position.set(h.x, level(v.me.zone, h.x, h.z) + 0.14, h.z)
      }
      plane.visible = true
      material.opacity = 0.73 + (0.27 * (v.now - h.start)) / (h.until - h.start)
    },
    dispose() {
      plane.removeFromParent()
      plane.geometry.dispose()
      material.dispose()
      map.dispose()
    },
  }
}
