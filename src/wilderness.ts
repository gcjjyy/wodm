import * as T from 'three'
import { origin, borders, nearest, inland, fields, roadPoint } from '../shared/continent'

export const extent = { x: -320, z: -800, w: 1840, h: 1200 }
const smooth = (n: number) => {
  n = Math.min(1, Math.max(0, n))
  return n * n * (3 - 2 * n)
}
const { sin, cos } = Math
const elevations = [0, 4, 13, 0, 10, 21, 36, 17, 28]
const palette = [
  0x97b957, 0x71a54c, 0xb39659, 0x508f76, 0x7894a3, 0xba8f61, 0x98594a, 0x887d99, 0x748eaf,
].map((c) => new T.Color(c))
const sand = new T.Color(0xe2cb90),
  rock = new T.Color(0x82817b),
  snow = new T.Color(0xf2f7ff)
export function sample(x: number, z: number, tint?: T.Color) {
  const id = nearest(x, z),
    c = origin(id),
    d = Math.hypot(x - c.x, z - c.z)
  const coast = inland(x, z, id)
  if (coast < -15) return -7
  let total = 0,
    base = 0
  tint?.setRGB(0, 0, 0)
  for (const i of fields) {
    const a = origin(i),
      r = (x - a.x) ** 2 + (z - a.z) ** 2
    const w = 1 / (r + 400) ** 2
    base += elevations[i] * w
    total += w
    if (tint) {
      const col = palette[i]
      tint.r += col.r * w
      tint.g += col.g * w
      tint.b += col.b * w
    }
  }
  base = elevations[id] + (base / total - elevations[id]) * smooth((d - 36) / 46)
  const wave =
    sin(0.029 * x + 0.021 * z) * cos(0.034 * z - 0.009 * x) +
    0.34 * sin(0.078 * z + 0.062 * x) +
    0.13 * cos(0.145 * x - 0.081 * z)
  const height =
    base +
    smooth((d - 36) / 98) * (17 + 16 * wave + 13 * sin(0.018 * x - 0.009 * z)) +
    smooth((d - 36) / 30) * (2.8 * wave + 2)
  const y = -3 + smooth((coast + 12) / 24) * 4 + smooth(coast / 106) * height
  if (tint) {
    tint.multiplyScalar((0.78 + 0.18 * wave + 0.09 * sin(0.21 * z) * sin(0.28 * x)) / total)
    tint
      .lerp(rock, smooth((y - 33) / 20) * 0.84)
      .lerp(snow, smooth((y + wave * 4 - 57) / 13))
      .lerp(sand, 1 - smooth(coast / 16))
  }
  return y
}
// Same diagonal as the indexed surface, including where a road crosses a slope.
export function heightAt(x: number, z: number) {
  const a = Math.floor(x / 4) * 4,
    b = Math.floor(z / 4) * 4,
    u = (x - a) / 4,
    v = (z - b) / 4
  return u + v <= 1
    ? sample(a, b) * (1 - u - v) + sample(a + 4, b) * u + sample(a, b + 4) * v
    : sample(a + 4, b + 4) * (u + v - 1) + sample(a + 4, b) * (1 - v) + sample(a, b + 4) * (1 - u)
}
export const level = (zone: number, x: number, z: number) =>
  zone >= 0 && zone <= 8 ? heightAt(x + origin(zone).x, z + origin(zone).z) : 0
export const paths = fields.flatMap((id) =>
  borders[id].map((e) =>
    Array.from({ length: 101 }, (_, i) => {
      const p = roadPoint(id, e, i / 100),
        a = origin(id)
      return { x: a.x + p.x, z: a.z + p.z }
    }),
  ),
)
export function chart(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const { x, z, w, h } = extent
  const pic = ctx.createImageData(w / 4, h / 4),
    color = new T.Color()
  for (let i = 0; i < pic.data.length; i += 4) {
    const a = x + (i % w),
      b = z + Math.floor(i / w) * 4
    const y = sample(a, b, color)
    if (y < 0) color.setHex(y < -3 ? 0x265569 : 0x4b9e9a)
    else color.multiplyScalar(0.85 + Math.max(-0.45, Math.min(0.45, (sample(a + 4, b + 4) - y) * 0.13)))
    color.convertLinearToSRGB()
    pic.data.set([color.r * 255, color.g * 255, color.b * 255, 255], i)
  }
  ctx.putImageData(pic, 0, 0)
}
export function wilderness() {
  const group = new T.Group()
  const water = new T.Mesh(
    new T.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0x388b9e }),
  )
  water.position.set(560, -1, -200)
  group.add(water)
  const texture = document.createElement('canvas')
  texture.width = texture.height = 256
  const brush = texture.getContext('2d')!
  let seed = 370
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  brush.fillStyle = '#ededed'
  brush.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 9600; i++) {
    brush.fillStyle = i % 2 ? '#40404025' : '#ffffffbd'
    brush.fillRect(random() * 256, random() * 256, random() * 5 + 1, random() * 2 + 1)
  }
  const map = new T.CanvasTexture(texture)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(8, 8)
  const ground = new T.MeshLambertMaterial({ vertexColors: true, map, flatShading: true })
  const wood = new T.MeshLambertMaterial({ flatShading: true })
  const leaf = new T.LatheGeometry(
      [
        [0, -0.5],
        [1, -0.44],
        [0.62, -0.08],
        [0.83, -0.13],
        [0.32, 0.23],
        [0.46, 0.19],
        [0, 0.5],
      ].map(([x, y]) => new T.Vector2(x, y)),
      7,
    ),
    trunk = new T.CylinderGeometry(0.16, 0.28, 1, 5),
    stone = new T.DodecahedronGeometry(1)
  const dummy = new T.Object3D(),
    tint = new T.Color()
  const tracks = new Set<number>()
  const key = (x: number, z: number) => Math.round(x / 4) * 8192 + Math.round(z / 4)
  // Paint in world coordinates on the terrain itself, so trails cannot clip through slopes.
  const layer = document.createElement('canvas')
  layer.width = extent.w * 2
  layer.height = extent.h * 2
  const ctx = layer.getContext('2d')!
  ctx.scale(2, 2)
  ctx.translate(-extent.x, -extent.z)
  ctx.fillStyle = '#000'
  ctx.fillRect(extent.x, extent.z, extent.w, extent.h)
  ctx.lineCap = 'round'
  for (const path of paths) {
    ctx.beginPath()
    for (const p of path) {
      ctx.lineTo(p.x, p.z)
      tracks.add(key(p.x, p.z))
    }
    for (const [w, c] of [
      [5, '#333'],
      [4, '#777'],
      [3, '#ddd'],
      [2, '#fff'],
    ] as const) {
      ctx.lineWidth = w
      ctx.strokeStyle = c
      ctx.stroke()
    }
  }
  const mask = new T.CanvasTexture(layer)
  mask.flipY = false
  mask.colorSpace = T.NoColorSpace
  ground.alphaMap = mask
  ground.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 trailUv;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntrailUv=(position.xz+vec2(320.,800.))/vec2(1840.,1200.);',
      )
    shader.fragmentShader =
      'varying vec2 trailUv;\n' +
      shader.fragmentShader.replace(
        '#include <alphamap_fragment>',
        `
 vec2 ink=texture2D(alphaMap,trailUv).rg;float track=ink.r;diffuseColor.rgb*=1.-.38*(ink.g-ink.r);
 vec3 grain=texture2D(map,vMapUv*3.4).rgb;
 float wear=smoothstep(.04,.96,track+(grain.r-.91)*1.9);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.61,.396,.186)*grain*grain,wear);
 `,
      )
  }
  const flowers = new T.InstancedMesh(new T.OctahedronGeometry(1), wood, paths.length * 200)
  flowers.count = 0
  for (const path of paths)
    for (let i = 20; i < 100; i++) {
      const p = path[i],
        q = path[i - 1],
        dx = p.x - q.x,
        dz = p.z - q.z
      const scale = ((random() < 0.5 ? -1 : 1) * (2.5 + random() * 2)) / Math.hypot(dx, dz)
      for (let j = 0; j < 2; j++) {
        const x = p.x + scale * dz + random() * 0.5,
          z = p.z - scale * dx + random() * 0.5
        const r = 0.11 + random() * 0.23
        dummy.position.set(x, heightAt(x, z) + r * 0.46, z)
        dummy.scale.set(r, r * (0.5 + random()), r * 0.77)
        dummy.rotation.y = x
        dummy.updateMatrix()
        flowers.setMatrixAt(flowers.count, dummy.matrix)
        flowers.setColorAt(
          flowers.count++,
          tint.setHex(j === 0 ? 0x638332 : i % 4 ? 0x73973a : i % 8 ? 0xffdd69 : 0xece6cc),
        )
      }
    }
  group.add(flowers)
  for (let x = -384; x < 1536; x += 128)
    for (let z = -896; z < 512; z += 128) {
      if (inland(x + 64, z + 64) < -140) continue
      const geo = new T.PlaneGeometry(128, 128, 32, 32).rotateX(-Math.PI / 2).translate(x + 64, 0, z + 64)
      const pos = geo.getAttribute('position'),
        colors = []
      for (let i = 0; i < pos.count; i++) {
        const y = sample(pos.getX(i), pos.getZ(i), tint)
        pos.setY(i, y)
        colors.push(tint.r, tint.g, tint.b)
      }
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      geo.computeVertexNormals()
      group.add(new T.Mesh(geo, ground))
      const broad = new T.InstancedMesh(stone, wood, 400),
        crowns = new T.InstancedMesh(leaf, wood, 400),
        logs = new T.InstancedMesh(trunk, wood, 200),
        rocks = new T.InstancedMesh(stone, wood, 200)
      broad.count = crowns.count = logs.count = rocks.count = 0
      function plant(
        mesh: T.InstancedMesh,
        a: number,
        y: number,
        b: number,
        r: number,
        h: number,
        c: number,
      ) {
        dummy.position.set(a, y, b)
        dummy.scale.set(r, h, r)
        dummy.rotation.y = a
        dummy.updateMatrix()
        mesh.setMatrixAt(mesh.count, dummy.matrix)
        mesh.setColorAt(mesh.count++, tint.setHex(c))
      }
      for (let i = 0; i < 200; i++) {
        const a = x + random() * 128,
          b = z + random() * 128,
          id = nearest(a, b),
          o = origin(id)
        if (Math.hypot(a - o.x, b - o.z) < 32 || inland(a, b, id) < 5) continue
        let clear = true
        for (let j = -1; j <= 1; j++)
          for (let k = -1; k <= 1; k++) if (tracks.has(key(a + j * 4, b + k * 4))) clear = false
        if (!clear) continue
        const y = heightAt(a, b),
          h = 3 + random() * 8
        if (i % 9 === 0 || y > 52) {
          plant(rocks, a, y - 0.3, b, h * 0.28, h * 0.16, y > 52 ? 0xb0b3ba : 0x787569)
          continue
        }
        if (sin(a * 0.05) * sin(b * 0.064) + 0.37 * cos(0.11 * a + 0.08 * b) < random() - 0.7) continue
        ctx.fillStyle = '#00ff00'
        ctx.beginPath()
        ctx.ellipse(a + 1, b - 1, h * 0.36, h * 0.22, -0.6, 0, Math.PI * 2)
        ctx.fill()
        plant(logs, a, y + h * 0.18 - 0.45, b, 1, h * 0.52 + 1.1, 0x614337)
        const golden = (id === 2 || id === 5 || id === 6) && random() < 0.55
        if ((id === 0 || id === 1 || id === 3 || golden) && i % 3 !== 0) {
          plant(broad, a, y + h * 0.59, b, h * 0.35, h * 0.29, golden ? 0xb56924 : 0x467139)
          plant(broad, a + h * 0.09, y + h * 0.77, b, h * 0.31, h * 0.25, golden ? 0xf0ac3f : 0x799f38)
          continue
        }
        plant(crowns, a, y + h * 0.52, b, h * 0.26, h * 0.62, golden ? 0xad5a26 : 0x214e39)
        plant(
          crowns,
          a,
          y + h * 0.76,
          b,
          h * 0.19,
          h * 0.58,
          golden ? 0xe69838 : y > 38 ? 0x698886 : i % 2 ? 0x448050 : 0x356646,
        )
      }
      for (const mesh of [broad, crowns, logs, rocks]) if (mesh.count) group.add(mesh)
    }
  addMills(group)
  return group
}

// The sails provide a moving landmark above the first pass.
function addMills(world: T.Group) {
  const rotors: T.Group[] = []
  const timber = new T.MeshLambertMaterial({ color: 0x563628 }),
    plaster = new T.MeshLambertMaterial({ color: 0xf0d19a }),
    roof = new T.MeshLambertMaterial({ color: 0xa7432c })
  const cube = new T.BoxGeometry()
  for (const [x, z, angle] of [
    [69, -17, -1.1],
    [138, 46, -1.9],
    [334, -43, -0.7],
  ]) {
    const root = new T.Group(),
      rotor = new T.Group()
    root.position.set(x, heightAt(x, z), z)
    root.rotation.y = angle
    world.add(root)
    const tower = new T.Mesh(new T.CylinderGeometry(2.1, 3.8, 13, 10), plaster)
    tower.position.y = 4.5
    root.add(tower)
    const cap = new T.Mesh(new T.ConeGeometry(3.4, 4, 10), roof)
    cap.position.y = 13
    root.add(cap)
    for (const y of [3, 8, 10.9]) {
      const r = 2.26 + (11 - y) * 0.13
      const trim = new T.Mesh(new T.CylinderGeometry(r, r, 0.38, 10), timber)
      trim.position.y = y
      root.add(trim)
    }
    rotor.position.set(0, 9.6, 3)
    root.add(rotor)
    rotors.push(rotor)
    for (let i = 0; i < 4; i++) {
      const wing = new T.Group()
      wing.rotation.z = (i * Math.PI) / 2
      rotor.add(wing)
      const arm = new T.Mesh(cube, timber),
        sail = new T.Mesh(cube, plaster)
      arm.scale.set(0.24, 7.2, 0.3)
      arm.position.y = 3.6
      sail.scale.set(1.23, 4.9, 0.13)
      sail.position.set(0.69, 4.53, 0)
      wing.add(arm, sail)
      const window = new T.Mesh(cube, timber)
      window.scale.set(0.8, 1.55, 0.5)
      window.position.set(Math.sin((i * Math.PI) / 2) * 2.82, 6, Math.cos((i * Math.PI) / 2) * 2.82)
      window.rotation.y = (i * Math.PI) / 2
      root.add(window)
    }
  }
  world.userData.spin = (time: number) => rotors.forEach((r, i) => (r.rotation.z = time * (0.4 + i * 0.06)))
}
