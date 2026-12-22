import * as T from 'three'
import { fields, land, offset, origin } from '../shared/continent'
import { pillars, type Point } from '../shared/physics'
import { environment, environmentTint } from './environment'
import { sun } from './visual'

// World-space skyline. Leave the playable rectangle clear, including border paths.
function skyline() {
  const group = new T.Group()
  const floor = new T.Mesh(new T.PlaneGeometry(1100, 1100), new T.MeshBasicMaterial({ color: 0x76905d }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(84, -1.4, -21)
  group.add(floor)
  let seed = 712
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const dummy = new T.Object3D()
  function belt(n: number, start: number, depth: number, width: number, height: number, palette: number[]) {
    const mesh = new T.InstancedMesh(
      new T.LatheGeometry(
        [
          new T.Vector2(1, -0.5),
          new T.Vector2(0.51, -0.17),
          new T.Vector2(0.79, -0.19),
          new T.Vector2(0.33, 0.12),
          new T.Vector2(0.52, 0.09),
          new T.Vector2(0, 0.5),
        ],
        5,
      ),
      new T.MeshLambertMaterial({ flatShading: true }),
      n,
    )
    for (let i = 0; i < n; i++) {
      const angle = ((i + random()) * Math.PI * 2) / n,
        dx = Math.cos(angle),
        dz = Math.sin(angle)
      const d = start + depth * random(),
        r = width * (0.4 + random() * 0.6),
        h = height * (0.32 + 0.68 * random())
      const edge = Math.min((105 + d) / Math.abs(dx), (42 + d) / Math.abs(dz))
      dummy.position.set(84 + dx * edge, h / 2 - 1.6, -21 + dz * edge)
      dummy.scale.set(r, h, r * (0.75 + random() * 0.25))
      dummy.rotation.y = angle
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      mesh.setColorAt(i, new T.Color(palette[Math.floor(random() * palette.length)]))
    }
    group.add(mesh)
  }
  const hills = new T.PlaneGeometry(636, 510, 106, 85).rotateX(-Math.PI / 2)
  const verts = hills.getAttribute('position')
  const tints: number[] = []
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i),
      z = verts.getZ(i)
    const d = Math.hypot(Math.max(Math.abs(x) - 105, 0), Math.max(Math.abs(z) - 42, 0))
    const wave =
      Math.sin(0.068 * x + 0.04 * z) * Math.cos(0.091 * z - 0.023 * x) +
      0.54 * Math.sin(0.21 * x + 0.18 * z) +
      0.3 * Math.cos(0.36 * x - 0.14 * z)
    const near = Math.exp(-(((d - 60) / 27) ** 2)) * (14 + wave * 6)
    const high = Math.exp(-(((d - 145) / 43) ** 2)) * (42 + wave * 17 + random() * 10)
    const height = (near + high) * T.MathUtils.smoothstep(d, 9, 39)
    verts.setY(i, height - 2.1)
    const c = new T.Color(0x345539).lerp(new T.Color(0x426461), T.MathUtils.smoothstep(d, 24, 78))
    c.lerp(new T.Color(0x667c99), T.MathUtils.smoothstep(d, 84, 130))
    c.lerp(new T.Color(0xe8f5ff), T.MathUtils.smoothstep(height + random() * 9, 51, 64))
    tints.push(c.r, c.g, c.b)
  }
  hills.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  hills.computeVertexNormals()
  const ridge = new T.Mesh(hills, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
  ridge.position.set(84, 0, -21)
  group.add(ridge)
  belt(1220, 4, 32, 3.7, 10, [0x284b39, 0x395d41, 0x406642])
  return group
}
export function landscape(scene: T.Scene, start: number) {
  const tiles = new Map<number, T.Group>()
  const sky = new T.HemisphereLight(0xd3ecff, 0xe2b08a, 1.6)
  const light = sun(0xffe4bc, 2, -6, 14, 6),
    fill = sun(0xd2ecff, 0, 5, 6, -9)
  scene.add(sky, light, fill)
  const range = land(start) ? skyline() : null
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
    tile.position.set(delta.x, 0, delta.z)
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
    const town = 1 - T.MathUtils.smoothstep(x, 5, 33)
    sky.intensity = 1.6 + town * 0.45
    sky.color.setHex(0xd3ecff).lerp(color.setHex(0xfff8e3), town)
    sky.groundColor.setHex(0xe2b08a).lerp(color.setHex(0xd0b696), town)
    light.intensity = 2 + town * 0.55
    fill.intensity = town * 0.78
    light.color.setHex(0xffe4bc).lerp(color.setHex(0xffedd2), town)
    light.position.set(-6 - town * 2, 14, 6 - town)
    fog.near = 72
    fog.far = 365
    fog.color.setRGB(0, 0, 0)
    let total = 0,
      nearest = Infinity,
      missing: number | undefined
    for (const id of fields) {
      const a = origin(id),
        dx = Math.abs(x - a.x),
        dz = Math.abs(z - a.z)

      const distance = Math.hypot(Math.max(0, dx - 21), Math.max(0, dz - 21))
      const weight = 1 - T.MathUtils.smoothstep(distance, 0, 13)
      fog.color.add(color.copy(colors[id]).multiplyScalar(weight))
      total += weight
      const group = tiles.get(id)
      const ox = a.x - base.x,
        oz = a.z - base.z
      bounds.min.set(ox - 25, -4, oz - 25)
      bounds.max.set(ox + 25, 18, oz + 25)
      const visible = id === current || frustum.intersectsBox(bounds)
      if (group) {
        group.visible = visible
        if (visible && distance < 50) {
          group.userData.update?.(time)
          group.userData.updateExhibits?.(count)
        }
      } else {
        // Prefer visible terrain, but warm the entire range for fast camera turns.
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
