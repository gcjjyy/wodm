import { level } from './wilderness'
import { land, origin } from '../shared/continent'
import type { PerspectiveCamera } from 'three'
import type { Point } from '../shared/protocol'
import { worldDirection } from './movement'
const clip = (a: number, n: number, m: number) => Math.max(n, Math.min(m, a))
export class CameraRig {
  yaw = 0
  pitch = 0
  zoom = 1
  pan = { x: 0, z: 0 }
  reset() {
    this.yaw = this.pitch = this.pan.x = this.pan.z = 0
    this.zoom = 1
  }
  panorama() {
    this.pan.x = this.pan.z = 0
    this.zoom = 2.25
    this.pitch = -0.24
  }
  rotate(dx: number, dy: number) {
    this.yaw -= dx * 0.008
    this.pitch = clip(this.pitch + dy * 0.005, -0.31, 0.67)
  }
  slide(dx: number, dy: number, height: number) {
    const d = worldDirection({ x: -dx, z: -dy * 1.25 }, this.yaw)
    const scale = (Math.hypot(dx, dy) * 16 * this.zoom) / Math.max(220, height)
    this.pan.x += d.x * scale
    this.pan.z += d.z * scale
    const bound = Math.max(1, Math.hypot(this.pan.x, this.pan.z) / 10)
    this.pan.x /= bound
    this.pan.z /= bound
  }
  scale(by: number) {
    this.zoom = clip(this.zoom * by, 0.55, 2.8)
  }
  apply(cam: PerspectiveCamera, p: Point, zone: number) {
    const dist = this.zoom * (cam.aspect < 0.88 ? 1.13 : 1)
    const x = land(zone) ? p.x + this.pan.x : clip(p.x + this.pan.x, -22, 22),
      z = land(zone) ? p.z + this.pan.z : clip(p.z + this.pan.z, -22, 22)
    const focus = land(zone)
      ? 1.35 +
        (3.55 * dist - 1.35) * clip((33 - Math.hypot(origin(zone).x + p.x, origin(zone).z + p.z)) / 25, 0, 1)
      : 1.35
    const eye = focus + level(zone, p.x, p.z)
    const radius = Math.hypot(14 * dist - focus, 15 * dist)
    const elevation =
      (land(zone)
        ? 0.47 - 0.16 * clip((Math.hypot(p.x, p.z) - 18) / 25, 0, 1)
        : Math.atan2(14 * dist - eye, 15 * dist)) + this.pitch
    const away = radius * Math.cos(elevation)
    cam.position.set(
      x + Math.sin(this.yaw) * away,
      eye + Math.sin(elevation) * radius,
      z + Math.cos(this.yaw) * away,
    )
    if (land(zone)) cam.position.y = Math.max(cam.position.y, level(zone, cam.position.x, cam.position.z) + 2)
    cam.lookAt(x, eye, z)
    cam.updateMatrixWorld()
  }
  bind(canvas: HTMLCanvasElement, paused: () => boolean, click: (e: PointerEvent) => void, stop: () => void) {
    const points = new Map<number, Point>()
    let dragging = false,
      startX = 0,
      startY = 0,
      rotate = false,
      button = 0
    const arrows = new Set<string>()
    const key = (e: KeyboardEvent) => {
      if (
        paused() ||
        e.isComposing ||
        e.target instanceof HTMLInputElement ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return
      if (e.key === 'Home') {
        e.preventDefault()
        this.reset()
      }
      if (e.key.startsWith('Arrow')) {
        e.preventDefault()
        arrows.add(e.key)
      }
    }
    const up = (e: KeyboardEvent) => arrows.delete(e.key)
    const blur = () => {
      arrows.clear()
      points.clear()
    }
    const timer = setInterval(() => {
      if (paused()) {
        arrows.clear()
        return
      }
      const x = +arrows.has('ArrowRight') - +arrows.has('ArrowLeft')
      const y = +arrows.has('ArrowDown') - +arrows.has('ArrowUp')
      if (x || y) this.slide(-x * 12, -y * 12, 600)
    }, 25)
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    canvas.oncontextmenu = (e) => e.preventDefault()
    canvas.onpointerdown = (e) => {
      if (paused()) return
      e.preventDefault()
      if (!points.size) {
        startX = e.clientX
        startY = e.clientY
        dragging = false
        button = e.button
        rotate = button === 2 || e.shiftKey
      } else dragging = true
      points.set(e.pointerId, { x: e.clientX, z: e.clientY })
      canvas.setPointerCapture(e.pointerId)
    }
    canvas.onpointermove = (e) => {
      const a = points.get(e.pointerId)
      if (!a || paused()) return
      if (!dragging && Math.hypot(e.clientX - startX, e.clientY - startY) < 5) return
      dragging = true
      const b = [...points.values()].find((s) => s !== a)
      const dx = e.clientX - a.x,
        dy = e.clientY - a.z
      if (b) {
        const before = Math.hypot(a.x - b.x, a.z - b.z),
          after = Math.hypot(e.clientX - b.x, e.clientY - b.z)
        if (after > 5 && before > 5) this.scale(before / after)
        this.rotate(dx / 2, dy / 2)
      } else if (rotate) this.rotate(dx, dy)
      else this.slide(dx, dy, canvas.clientHeight)
      a.x = e.clientX
      a.z = e.clientY
    }
    canvas.onpointerup = (e) => {
      if (!points.delete(e.pointerId) || dragging || paused()) return
      if (button === 2) stop()
      else if (button === 1) this.reset()
      else click(e)
    }
    canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
      points.delete(e.pointerId)
      dragging = true
    }
    canvas.onwheel = (e) => {
      e.preventDefault()
      if (!paused()) this.scale(Math.exp(clip(e.deltaY, -110, 110) * 0.0016))
    }
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }
}
