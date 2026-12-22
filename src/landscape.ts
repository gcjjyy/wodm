import * as T from 'three'
import { fields, land, offset, origin } from '../shared/continent'
import { pillars, type Point } from '../shared/physics'
import { environment, environmentTint } from './environment'
import { sun } from './visual'

import { wilderness, level } from './wilderness'
export function landscape(scene: T.Scene, start: number) {
  const tiles = new Map<number, T.Group>()
  const sky = new T.HemisphereLight(0xd3ecff, 0xe2b08a, 1.6)
  const light = sun(0xffe4bc, 2, -6, 14, 6),
    fill = sun(0xd2ecff, 0, 5, 6, -9)
  scene.add(sky, light, fill)
  const range = land(start) ? wilderness() : null
  if (range) scene.add(range)
  let current = start
  const colors = fields.map((z) => new T.Color(environmentTint(z)))
  const fog = scene.fog as T.Fog
  const color = new T.Color()
  let timer: ReturnType<typeof setTimeout> | undefined
  let waiting: number | undefined
  const load = (z: number) => {
    let tile = tiles.get(z)
    if (!tile) {
      tile = environment(z, land(z))
      for (const p of pillars(z)) {
        const post = new T.Mesh(
          new T.CylinderGeometry(0.84, 0.95, 2.35, 8),
          new T.MeshStandardMaterial({ color: 0x34424a }),
        )
        post.position.set(p.x, 1.18, p.z)
        tile.add(post)
        for (const y of [0.2, 2.15]) {
          const band = new T.Mesh(
            new T.CylinderGeometry(0.97, 0.97, 0.14, 8),
            new T.MeshBasicMaterial({ color: 0xe0a547 }),
          )
          band.position.set(p.x, y, p.z)
          tile.add(band)
        }
      }
      tiles.set(z, tile)
      scene.add(tile)
    }
    const delta = offset(current, z)
    tile.position.set(delta.x, level(z, 0, 0), delta.z)
    tile.getObjectByName('spill')!.visible = !range
    return tile
  }
  function enter(z: number) {
    current = z
    clearTimeout(timer)
    waiting = undefined
    if (range) range.position.set(-origin(z).x, 0, -origin(z).z)
    for (const id of tiles.keys()) load(id)
    return load(z)
  }
  const frustum = new T.Frustum(),
    clip = new T.Matrix4(),
    bounds = new T.Box3()
  function draw(p: Point, time: number, count: number, camera: T.PerspectiveCamera) {
    if (!land(current)) {
      tiles.get(current)!.userData.update?.(time)
      return
    }
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const base = origin(current),
      x = p.x + base.x,
      z = p.z + base.z
    range?.userData.spin(time)
    const town = 1 - T.MathUtils.smoothstep(Math.hypot(x, z), 5, 48)
    sky.intensity = 1.6 + town * 0.45
    sky.color.setHex(0xd3ecff).lerp(color.setHex(0xfff8e3), town)
    sky.groundColor.setHex(0xe2b08a).lerp(color.setHex(0xd0b696), town)
    light.intensity = 2 + town * 0.55
    fill.intensity = town * 0.78
    light.color.setHex(0xffe4bc).lerp(color.setHex(0xffedd2), town)
    light.position.set(-6 - town * 2, 14, 6 - town)
    fog.near = 108
    fog.far = 452
    fog.color.setRGB(0, 0, 0)
    let total = 0,
      nearest = Infinity,
      missing: number | undefined
    for (const id of fields) {
      const a = origin(id),
        dx = Math.abs(x - a.x),
        dz = Math.abs(z - a.z)

      const distance = Math.hypot(Math.max(0, dx - 21), Math.max(0, dz - 21))
      const weight = 1 - T.MathUtils.smoothstep(distance, 0, 340)
      fog.color.add(color.copy(colors[id]).multiplyScalar(weight))
      total += weight
      const group = tiles.get(id)
      const ox = a.x - base.x,
        oz = a.z - base.z
      bounds.min.set(ox - 28, -4, oz - 28)
      bounds.max.set(ox + 28, 65, oz + 28)
      const visible = distance < 420 && frustum.intersectsBox(bounds)
      if (group) {
        group.visible = visible
        if (visible && distance < 50) {
          group.userData.update?.(time)
          group.userData.updateExhibits?.(count)
        }
      } else if (distance < 420) {
        const priority = distance + (visible || distance < 23 ? 0 : 240)
        if (priority < nearest) {
          missing = id
          nearest = priority
        }
      }
    }
    fog.color.multiplyScalar(1 / Math.max(1, total)).lerp(color.setHex(0xbad9e9), 0.68)
    ;(scene.background as T.Color).copy(fog.color)
    if (missing !== undefined && waiting === undefined) {
      const next = missing
      waiting = next
      timer = setTimeout(
        () => {
          load(next)
          waiting = undefined
        },
        nearest < 12 ? 0 : 160,
      )
    }
  }
  return {
    enter,
    draw,
    close() {
      clearTimeout(timer)
    },
  }
}
