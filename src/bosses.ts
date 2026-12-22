import * as T from 'three'
import { areas } from '../shared/expedition'

type V = [number, number, number]
type Pose = (t: number, stride: number, attack: number) => void
const pi = Math.PI,
  tau = 2 * pi
const signs = [-1, 1]
const iron = 0x475667,
  steel = 0xa5b6c4,
  ink = 0x131925,
  coal = 0x282734,
  gold = 0xf3bc60,
  bronze = 0xa46235,
  linen = 0xf7e1b0,
  blood = 0x902937,
  jade = -0x5fffd9,
  ember = -0xff6838,
  amber = -0xffdb72
const origin: V = [0, 0, 0]
const around = (a: number, r: number, y = 0, z = 0): V => [r * Math.cos(a), y + r * Math.sin(a), z]

// Each moving assembly has one faceted metal mesh and, for the illuminated
// circuits, one unlit mesh. Geometry is local so the scene can dispose freely.
class Assembly {
  readonly node = new T.Group()
  private layers = [
    { p: [] as number[], c: [] as number[] },
    { p: [] as number[], c: [] as number[] },
  ]
  constructor(name: string, parent: T.Group, position: V) {
    this.node.name = name
    this.node.position.set(...position)
    parent.add(this.node)
  }
  private add(
    color: number,
    g: T.BufferGeometry,
    at: V,
    rot: V | T.Quaternion = origin,
    scale: V = [1, 1, 1],
  ) {
    const { p, c } = this.layers[Number(color < 0)]
    const dye = new T.Color(Math.abs(color))
    const q = rot instanceof T.Quaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...rot))
    const matrix = new T.Matrix4().compose(new T.Vector3(...at), q, new T.Vector3(...scale))
    const pos = g.getAttribute('position'),
      idx = g.getIndex(),
      v = new T.Vector3()
    for (let i = 0; i < (idx?.count ?? pos.count); i++) {
      v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(matrix)
      p.push(v.x, v.y, v.z)
      c.push(dye.r, dye.g, dye.b)
    }
    g.dispose()
  }
  box(dye: number, at: V, size: V, rot: V = origin) {
    this.add(dye, new T.BoxGeometry(...size), at, rot)
  }
  gem(dye: number, at: V, scale: V, rot: V = origin) {
    this.add(dye, new T.OctahedronGeometry(1), at, rot, scale)
  }
  stone(dye: number, at: V, scale: V, rot: V = origin) {
    this.add(dye, new T.IcosahedronGeometry(1), at, rot, scale)
  }
  rod(dye: number, a: V, b: V, base: number, tip = base, n = 7, depth = 1) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b)
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), to.clone().sub(from).normalize())
    this.add(
      dye,
      new T.CylinderGeometry(tip, base, from.distanceTo(to), n),
      from.lerp(to, 0.5).toArray(),
      q,
      [1, 1, depth],
    )
  }
  path(dye: number, r: number, ...points: V[]) {
    for (let i = 1; i < points.length; i++) this.rod(dye, points[i - 1], points[i], r, r, 5)
  }
  rim(dye: number, at: V, r: number, tube = 0.025, rot: V = origin, scale: V = [1, 1, 1], arc = tau) {
    this.add(dye, new T.TorusGeometry(r, tube, 4, 20, arc), at, rot, scale)
  }
  blade(dye: number, from: V, to: V, width: number, depth = 0.04, axis: V = [0, 0, 1]) {
    const a = new T.Vector3(...from),
      b = new T.Vector3(...to)
    const v = b.clone().sub(a).normalize(),
      u = new T.Vector3(...axis).cross(v).normalize(),
      normal = v.clone().cross(u)
    const mid = a.clone().lerp(b, 0.34)
    const edge = [
      mid.clone().addScaledVector(u, width),
      mid.clone().addScaledVector(normal, depth),
      mid.clone().addScaledVector(u, -width),
      mid.clone().addScaledVector(normal, -depth),
    ]
    const raw: number[] = []
    for (let i = 0; i < 4; i++)
      raw.push(
        ...a.toArray(),
        ...edge[(i + 1) % 4].toArray(),
        ...edge[i].toArray(),
        ...b.toArray(),
        ...edge[i].toArray(),
        ...edge[(i + 1) % 4].toArray(),
      )
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(raw, 3))
    this.add(dye, g, origin)
  }
  build() {
    this.layers.forEach(({ p, c }, glow) => {
      if (!p.length) return
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
      geo.setAttribute('color', new T.Float32BufferAttribute(c, 3))
      p.length = c.length = 0
      geo.computeVertexNormals()
      const base = { vertexColors: true, side: T.DoubleSide }
      const mat = glow
        ? new T.MeshBasicMaterial(base)
        : new T.MeshPhongMaterial({ ...base, shininess: 19, specular: 0x454039 })
      this.node.add(new T.Mesh(geo, mat))
    })
  }
}

class Rig {
  root = new T.Group()
  body = new T.Group()
  parts: Assembly[] = []
  motions: Pose[] = []
  constructor() {
    this.root.add(this.body)
  }
  part(name: string, at: V = origin, pose?: Pose) {
    const a = new Assembly(name, this.body, at)
    this.parts.push(a)
    if (pose) this.motions.push(pose)
    return a
  }
}

function eagle(r: Rig) {
  const b = r.part('brass keel')
  b.stone(0x985b30, [0, 0.01, 0], [0.4, 0.41, 0.68], [-0.14, 0, 0])
  b.stone(0x4c3030, [0, -0.12, 0.1], [0.31, 0.32, 0.52])
  for (let j = 0; j < 5; j++) {
    const k = j - 2
    b.blade(
      j % 2 ? gold : bronze,
      [k * 0.04, 0.02, -0.25],
      [k * 0.23, -0.2, -1.21 + Math.abs(k) * 0.08],
      0.155,
      0.047,
      [0, 1, 0],
    )
  }
  for (const s of signs) {
    for (let i = 0; i < 3; i++)
      b.blade(
        i === 1 ? gold : bronze,
        [s * 0.32, 0.03 - i * 0.056, 0.37],
        [0, -0.2 - i * 0.076, 0.58 - i * 0.08],
        0.085,
      )
    b.rod(gold, [s * 0.125, -0.25, 0.03], [s * 0.19, -0.52, 0.22], 0.076, 0.047)
    for (const k of [-1, 0, 1]) {
      const x = s * 0.19 + k * 0.066
      b.rod(gold, [s * 0.19, -0.5, 0.2], [x, -0.52, 0.42], 0.043, 0.026)
      b.rod(iron, [x, -0.52, 0.42], [x, -0.64, 0.375], 0.034, 0)
    }
    const w = r.part('flight feathers', [s * 0.25, 0.09, 0.11], (t, g, a) => {
      w.node.rotation.z = s * (0.23 + Math.sin(t * 5.1) * 0.29 + g * 0.07 - a * 0.26)
      w.node.rotation.y = s * a * 0.36
    })
    w.rod(0xb98248, origin, [s * 0.73, 0.22, 0.09], 0.186, 0.14, 6)
    w.rod(gold, [s * 0.64, 0.22, 0.07], [s * 1.32, 0.21, -0.05], 0.115, 0.025, 5)
    for (let i = 0; i < 9; i++) {
      const x = 1.49 - i * 0.132
      const a: V = [s * (0.18 + 0.074 * (8 - i)), 0.12, 0.21]
      const end: V = [s * x, 0.21 - 0.044 * i, -0.29 - 0.091 * i + 0.009 * i * i]
      end[2] -= 0.15 + Math.sin((i / 8) * pi) * 0.23
      w.blade([0xe7a74c, 0xb27235, 0x714635][i % 3], a, end, 0.178, 0.065, [0, 1, 0])
      w.blade(
        i % 2 ? bronze : linen,
        [a[0], a[1] + 0.038, a[2]],
        [a[0] * 0.28 + end[0] * 0.72, end[1] + 0.097, end[2] * 0.55],
        0.08,
        0.033,
        [0, 1, 0],
      )
    }
    w.gem(jade, [s * 0.66, 0.336, 0.14], [0.11, 0.043, 0.077])
  }
  const h = r.part('reader beak', [0, 0.18, 0.42], (t, _g, a) => {
    h.node.rotation.x = 0.035 * Math.sin(t * 2) + a * 0.42
  })
  h.stone(linen, [0, 0.13, 0.095], [0.246, 0.245, 0.292])
  for (const s of signs) {
    h.blade(gold, [s * 0.03, 0.22, 0.33], [s * 0.29, 0.29, -0.14], 0.08)
    h.rod(ink, [s * 0.04, 0.156, 0.33], [s * 0.2, 0.2, 0.22], 0.047)
    h.rod(jade, [s * 0.074, 0.17, 0.36], [s * 0.183, 0.19, 0.277], 0.023)
    for (let k = 0; k < 3; k++)
      h.blade(
        k === 1 ? gold : linen,
        [s * 0.12, 0.16, 0.13],
        [s * (0.16 + k * 0.052), -0.14, -0.26 + k * 0.081],
        0.08,
        0.06,
      )
  }
  h.rod(gold, [0, 0.13, 0.25], [0, 0.056, 0.515], 0.132, 0.074)
  h.rod(0xffac32, [0, 0.066, 0.493], [0, -0.113, 0.53], 0.083, 0.012)
  h.rod(steel, [0, -0.09, 0.53], [0, -0.29, 0.54], 0.018, 0)
}

function foundry(r: Rig) {
  const b = r.part('blast furnace')
  b.rod(iron, [0, 0.35, 0], [0, 1.24, 0], 0.29, 0.54, 8)
  b.box(coal, [0, 1.24, 0], [0.46, 0.45, 0.44])
  b.box(ember, [0, 1.29, 0.228], [0.345, 0.061, 0.04])
  b.box(steel, [0, 1.425, 0.06], [0.57, 0.1, 0.58])
  for (const s of signs) {
    b.rod(iron, [s * 0.26, 0.94, -0.21], [s * 0.41, 1.57, -0.365], 0.13, 0.11)
    b.rod(bronze, [s * 0.39, 1.5, -0.35], [s * 0.41, 1.61, -0.37], 0.144, 0.144)
    b.rod(ember, [s * 0.41, 1.61, -0.37], [s * 0.41, 1.625, -0.37], 0.097)
    b.box(steel, [s * 0.24, 0.25, 0], [0.31, 0.44, 0.34])
    b.box(iron, [s * 0.24, 0.135, 0.06], [0.37, 0.215, 0.54])
    const p = r.part('steam piston', [s * 0.51, 1.09, 0.01], (t, g, a) => {
      p.node.rotation.x = 0.33 * g * s - 0.11 - 0.91 * a + 0.045 * Math.sin(t * 3)
    })
    p.stone(steel, [s * 0.1, 0.01, 0], [0.36, 0.32, 0.36])
    p.rod(ink, [s * 0.16, -0.1, 0], [s * 0.24, -0.7, 0.17], 0.167, 0.19)
    for (let k = 0; k < 5; k++)
      p.rod(
        k % 2 ? ember : bronze,
        [s * 0.22, -0.27 - k * 0.09, 0.14],
        [s * 0.22, -0.34 - k * 0.09, 0.14],
        0.239,
      )
    p.box(iron, [s * 0.22, -0.69, 0.19], [0.42, 0.29, 0.46])
    for (let j = -1; j <= 1; j++) p.box(steel, [s * 0.22 + 0.114 * j, -0.69, 0.437], [0.089, 0.225, 0.105])
  }
  for (let j = 0; j < 3; j++) b.rod(bronze, [0, 0.38 + j * 0.081, 0], [0, 0.414 + j * 0.081, 0], 0.41)
  b.rod(ink, [0, 0.87, 0.28], [0, 0.87, 0.5], 0.37)
  b.rim(gold, [0, 0.87, 0.518], 0.328, 0.051)
  b.rod(ember, [0, 0.87, 0.5], [0, 0.87, 0.533], 0.281, 0.281, 16)
  for (let k = -2; k <= 2; k++) b.box(coal, [k * 0.1, 0.87, 0.55], [0.041, 0.47 - 0.053 * Math.abs(k), 0.053])
  b.gem(amber, [0, 0.87, 0.61], [0.072, 0.135, 0.034])
}

function robe(b: Assembly, cloth: number, trim: number, eye: number) {
  b.rod(cloth, [0, 0.085, 0], [0, 0.89, 0], 0.44, 0.21, 9, 0.86)
  b.rod(trim, [0, 0.068, 0], [0, 0.107, 0], 0.449, 0.44, 9, 0.86)
  b.rod(cloth, [0, 0.78, 0], [0, 1.245, 0], 0.24, 0.41, 8, 0.82)
  b.rod(trim, [0, 0.76, 0], [0, 0.851, 0], 0.273, 0.251)
  for (const s of signs) {
    b.blade(trim, [s * 0.36, 1.285, 0.127], [0, 0.806, 0.24], 0.065)
    b.blade(trim, [s * 0.092, 0.83, 0.244], [s * 0.19, 0.075, 0.346], 0.045)
    b.blade(cloth, [s * 0.195, 1.25, -0.062], [s * 0.72, 0.088, -0.47], 0.245, 0.1)
  }
  b.gem(eye, [0, 1.014, 0.328], [0.064, 0.097, 0.028])
}
function hood(b: Assembly, c: number, eye: number) {
  b.stone(c, [0, 1.367, 0.03], [0.286, 0.33, 0.268])
  b.rod(c, [0, 1.459, 0.036], [0, 1.76, -0.221], 0.223, 0.012)
  b.stone(ink, [0, 1.364, 0.183], [0.212, 0.219, 0.152])
  for (const s of signs) b.rod(eye, [s * 0.03, 1.366, 0.33], [s * 0.14, 1.407, 0.29], 0.026, 0.011)
}

function ferryman(r: Rig) {
  const dark = 0x18535c
  const b = r.part('keel and cloak')
  robe(b, dark, bronze, jade)
  hood(b, dark, jade)
  b.rod(0x443339, [0, 0.283, -0.89], [0, 0.283, 0.89], 0.212, 0.231, 6)
  for (const s of signs) {
    b.rod(bronze, [s * 0.25, 0.18, -0.688], [s * 0.25, 0.18, 0.72], 0.053)
    b.rod(dark, [0, 0.263, s * 0.57], [0, 0.45, s * 1.11], 0.224, 0.023, 5)
    b.gem(jade, [0, 0.46, s * 1.08], [0.06, 0.11, 0.045])
    b.rod(iron, [s * 0.31, 1.21, 0], [s * 0.53, 0.89, 0.267], 0.148, 0.103)
  }
  for (let k = 0; k < 9; k++) {
    const i = k - 4
    b.rim(
      k % 2 ? bronze : gold,
      [i * 0.135, 0.71 + i * i * 0.013, 0.39],
      0.084,
      0.021,
      [k % 2 ? 1.23 : 0, 0, i * 0.176],
      [1.22, 0.77, 1],
    )
  }
  const a = r.part('mooring anchor', [-0.53, 0.9, 0.24], (t, g, h) => {
    a.node.rotation.z = -0.19 + 0.12 * Math.sin(t * 3) + 0.21 * g
    a.node.rotation.x = -h * 0.89
  })
  a.rim(gold, [0, 0.135, 0], 0.109, 0.032)
  a.rod(steel, origin, [0, -0.59, 0], 0.06)
  a.rod(bronze, [-0.2, -0.06, 0], [0.2, -0.06, 0], 0.045)
  for (const s of signs) {
    a.rod(steel, [0, -0.58, 0], [s * 0.25, -0.49, 0], 0.066, 0.04)
    a.blade(steel, [s * 0.22, -0.56, 0], [s * 0.32, -0.28, 0], 0.082)
  }
  b.rod(gold, [0.385, 0.25, 0.88], [0.71, 1.73, -0.48], 0.039)
  b.blade(steel, [0.401, 0.38, 0.77], [0.29, 0.056, 1.075], 0.135, 0.048, [0, 1, 0])
}

function conductor(r: Rig) {
  const b = r.part('organ and masks')
  robe(b, 0x482865, gold, -0xf9c5ff)
  for (const s of signs) {
    for (let j = 0; j < 4; j++) {
      const x = s * (0.28 + j * 0.127)
      b.rod(bronze, [x, 0.98, -0.24], [x, 1.34 + j * 0.162, -0.28], 0.06)
      b.rod(gold, [x, 1.32 + j * 0.162, -0.28], [x, 1.38 + j * 0.162, -0.28], 0.079)
      b.rod(ink, [x, 1.38 + j * 0.162, -0.28], [x, 1.393 + j * 0.162, -0.28], 0.051)
    }
    const c = s === 1 ? linen : 0x77304d,
      light = s === 1 ? -0xff256a : -0x9dfbff
    b.stone(c, [s * 0.157, 1.426, 0.139], [0.195, 0.266, 0.191], [0, s * 0.33, s * -0.13])
    b.blade(c, [s * 0.108, 1.434, 0.279], [s * 0.162, 1.198, 0.289], 0.107)
    for (const k of signs) {
      b.rod(ink, [s * 0.16 + k * 0.014, 1.46, 0.307], [s * 0.16 + k * 0.114, 1.48, 0.293], 0.037, 0.016)
      b.gem(light, [s * 0.16 + k * 0.063, 1.465, 0.328], [0.039, 0.017, 0.013])
    }
    b.rod(gold, [s * 0.064, 1.53, 0.248], [s * 0.426, 1.784, 0.059], 0.064, 0, 5)
    const hand = r.part('baton', [s * 0.32, 1.16, 0.02], (t, g, a) => {
      hand.node.rotation.z = s * (0.19 * Math.sin(t * 4) * s + 0.14 + 0.34 * a)
      hand.node.rotation.x = 0.28 * Math.sin(t * 4) * s + g * 0.16 + a * 0.54
    })
    hand.rod(0x64408a, origin, [s * 0.326, -0.193, 0.11], 0.145, 0.096)
    hand.rod(0x64408a, [s * 0.326, -0.193, 0.11], [s * 0.524, -0.066, 0.479], 0.107, 0.19)
    hand.stone(linen, [s * 0.524, -0.053, 0.515], [0.113, 0.095, 0.094])
    hand.rod(gold, [s * 0.525, -0.18, 0.487], [s * 0.656, 0.452, 0.731], 0.033, 0.009)
    hand.gem(light, [s * 0.656, 0.452, 0.73], [0.048, 0.085, 0.05])
  }
}

function binder(r: Rig) {
  const b = r.part('seven bindings')
  robe(b, blood, gold, amber)
  for (let k = 0; k < 7; k++) {
    b.box(
      k % 2 ? bronze : linen,
      [0, 0.68 + k * 0.083, 0.11],
      [0.51 + k * 0.02, 0.061, 0.466],
      [0, 0.04 * ((k % 3) - 1), 0],
    )
    b.box(blood, [0, 0.68 + k * 0.083, 0.35], [0.099, 0.079, 0.061])
  }
  b.stone(iron, [0, 1.41, 0.02], [0.246, 0.266, 0.241])
  b.rim(gold, [0, 1.424, 0.232], 0.122, 0.041)
  b.gem(amber, [0, 1.424, 0.24], [0.08, 0.104, 0.036])
  for (const s of signs) {
    b.rod(blood, [s * 0.27, 1.158, 0.07], [s * 0.55, 0.81, 0.416], 0.16, 0.109)
    b.blade(gold, [s * 0.1, 1.52, 0], [s * 0.31, 1.92, -0.17], 0.06)
    const w = r.part('illuminated folio', [s * 0.16, 1.18, -0.183], (t, g, a) => {
      w.node.rotation.y = s * (0.29 + Math.sin(t * 2) * 0.11 + g * 0.11 - a * 0.62)
      w.node.rotation.z = s * 0.29
    })
    w.box(blood, [s * 0.545, 0, 0], [1.11, 1.16, 0.097])
    for (let i = 0; i < 3; i++) {
      const y = i * 0.053
      w.box(
        i === 2 ? linen : 0xcea86e,
        [s * 0.51, 0, 0.067 + y],
        [1.022 - i * 0.054, 1.026, 0.058],
        [0, s * (0.047 - i * 0.069), 0],
      )
    }
    for (let k = 0; k < 6; k++)
      w.box(
        bronze,
        [s * 0.54, 0.32 - k * 0.11, 0.268],
        [0.64 - 0.13 * (k % 3), 0.029, 0.021],
        [0, -s * 0.09, 0],
      )
    for (const k of signs) w.box(gold, [s * 1.023, k * 0.497, 0.075], [0.174, 0.166, 0.065])
    const f = r.part('shears', [0.55, 0.81, 0.478], (t, g, a) => {
      f.node.rotation.z = s * (0.32 + 0.16 * Math.sin(t * 4) - 0.21 * a)
      f.node.rotation.x = g * 0.033 + a * 0.56
    })
    f.rim(gold, [s * 0.05, -0.15, 0], 0.095, 0.028)
    f.blade(steel, [s * 0.04, -0.086, 0], [0, 0.866, 0], 0.083)
  }
  b.rod(gold, [-0.56, 0.576, 0.474], [-0.56, 1.057, 0.474], 0.094)
  b.rod(blood, [-0.56, 0.624, 0.474], [-0.56, 1.006, 0.474], 0.15)
  b.path(amber, 0.015, [-0.56, 0.761, 0.61], [0.01, 0.602, 0.51], [0.55, 0.81, 0.534])
}
function mill(r: Rig) {
  const acid = -0xb4ff4a
  const b = r.part('unreadable sectors')
  b.rod(ink, [0, 0.96, -0.28], [0, 0.96, 0.26], 0.63, 0.63, 16)
  b.rim(acid, [0, 0.96, 0.29], 0.52, 0.035)
  b.rim(iron, [0, 0.96, 0.291], 0.295, 0.072)
  b.stone(ink, [0, 0.96, 0.32], [0.271, 0.271, 0.185])
  b.gem(acid, [0, 0.96, 0.484], [0.15, 0.226, 0.046])
  b.gem(ink, [0, 0.96, 0.518], [0.062, 0.173, 0.031])
  const ring = r.part('millstone', [0, 0.96, 0], (t, g, a) => {
    ring.node.rotation.z = t * 0.81 + g * 0.13 + a * 0.72
  })
  const gear = r.part('feed teeth', [0, 0.96, 0.339], (t, g, a) => {
    gear.node.rotation.z = -t * 1.45 + g * 0.092 - a * 0.41
  })
  for (let j = 0; j < 16; j++) {
    const a = (j * tau) / 16
    gear.blade(j % 2 ? bronze : steel, around(a, 0.541), around(a + 0.23, 0.318), 0.082, 0.063)
    if (j > 13) continue
    ring.box(j % 2 ? iron : 0x7a8183, around(a, 0.683), [0.237, 0.252, 0.656], [0, 0, a])
    ring.box(j % 2 ? gold : bronze, around(a, 0.7, 0, 0.346), [0.11, 0.159, 0.049], [0, 0, a])
    ring.blade(steel, around(a, 0.769), around(a + 0.12, 0.906), 0.114, 0.18)
  }
  for (let j = 0; j < 7; j++)
    ring.box(
      j % 2 ? acid : steel,
      around(-0.84 + j * 0.091, 0.69 + (j % 3) * 0.132, 0, 0.12 * ((j % 4) - 1)),
      [0.094, 0.091, 0.099],
      [0, j, j],
    )
}

function prior(r: Rig) {
  const blue = 0x243562,
    moon = -0x87d7ff
  const b = r.part('calendar')
  robe(b, blue, gold, amber)
  hood(b, linen, moon)
  b.gem(gold, [0, 1.674, 0.1], [0.218, 0.312, 0.14])
  b.gem(blue, [0, 1.699, 0.188], [0.137, 0.235, 0.082])
  const h = r.part('yesterday', [0, 1.19, -0.279], (t, _g, a) => {
    h.node.rotation.z = -0.19 * t - a * 0.3
  })
  h.rim(gold, origin, 0.671, 0.057)
  h.rim(amber, origin, 0.566, 0.017)
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24
    h.blade(j < 12 ? gold : steel, around(a, 0.606), around(a, j % 3 ? 0.798 : 0.924), 0.066)
    h.box(j < 12 ? amber : moon, around(a, 0.61, 0, 0.05), [0.083, 0.025, 0.032], [0, 0, a])
  }
  for (const s of signs) {
    b.path(blue, 0.132, [s * 0.281, 1.16, 0], [s * 0.465, 0.829, 0.18], [s * 0.731, 0.902, 0.369])
    b.stone(gold, [s * 0.731, 0.902, 0.369], [0.156, 0.086, 0.142])
    const o = r.part(s > 0 ? 'moon' : 'sun', [s * 0.747, 1.219, 0.38], (t, g, a) => {
      o.node.position.y = 1.26 + s * 0.052 * Math.sin(t * 3) + g * 0.02
      o.node.position.z = 0.38 + a * 0.38
      o.node.rotation.z = s > 0 ? -0.61 + Math.sin(t * 2) * 0.28 : t * 0.81
    })
    if (s > 0) o.rim(moon, origin, 0.16, 0.058, [0, 0, 0.85], [1, 1, 1], tau - 1.7)
    else {
      o.stone(amber, origin, [0.144, 0.144, 0.144])
      for (let j = 0; j < 10; j++)
        o.blade(gold, around((tau * j) / 10, 0.106), around((tau * j) / 10, 0.223), 0.044)
    }
  }
}

function keeper(r: Rig) {
  const signal = -0xff3168
  const b = r.part('last directory')
  robe(b, ink, 0x832248, signal)
  hood(b, coal, signal)
  b.box(iron, [0, 1.413, 0.245], [0.449, 0.221, 0.157])
  b.box(ink, [0, 1.418, 0.328], [0.394, 0.17, 0.041])
  b.box(signal, [0, 1.41, 0.356], [0.369, 0.041, 0.018])
  for (const s of signs) {
    b.blade(steel, [s * 0.159, 1.496, 0.32], [s * 0.256, 1.92, -0.106], 0.067)
    b.rod(coal, [s * 0.24, 1.17, 0.01], [s * 0.595, 0.868, 0.307], 0.184, 0.122)
    b.stone(iron, [s * 0.598, 0.866, 0.296], [0.146, 0.121, 0.152])
    for (let j = 0; j < 3; j++)
      b.blade(j % 2 ? coal : ink, [s * 0.227, 1.12, 0], [s * (0.48 + j * 0.211), 0.048, -0.32], 0.216, 0.138)
    const w = r.part('directory wings', [s * 0.238, 1.169, -0.213], (t, g, a) => {
      w.node.rotation.y = s * (0.31 + 0.098 * Math.sin(t * 2) + g * 0.1 - 0.62 * a)
    })
    for (let j = 0; j < 4; j++) {
      const d = 0.833 - j * 0.48
      const x = s * Math.cos(d),
        y = Math.sin(d)
      w.blade(0x742849, origin, [x * 1.05, y * 1.05, 0], 0.135, 0.077)
      w.box(coal, [x * 0.863, y * 0.863, 0], [0.446, 0.346, 0.122], [0, 0, s * d])
      w.box(steel, [x * 0.99, y * 0.99, 0.083], [0.124, 0.244, 0.049], [0, 0, s * d])
      w.box(signal, [x * 0.833, y * 0.833, 0.088], [0.056, 0.237, 0.053], [0, 0, s * d])
      w.blade(iron, [x * 0.911, y * 0.911, 0], [x * 1.29, y * 1.29, 0], 0.126)
    }
  }
  const f = r.part('executioner', [0.592, 0.866, 0.347], (t, g, a) => {
    f.node.rotation.z = -0.46 + Math.sin(t * 2) * 0.065 + g * 0.07 + a * 1.29
    f.node.rotation.x = a * 0.62
  })
  f.rod(steel, [0, -0.812, 0], [0, 0.93, 0], 0.046)
  f.gem(signal, [0, 0.829, 0.021], [0.103, 0.178, 0.089])
  f.blade(steel, [0.16, 0.757, 0], [-0.681, 0.836, 0.063], 0.162, 0.064)
  f.blade(iron, [-0.448, 0.912, 0.052], [-1.144, 0.479, 0.123], 0.131, 0.069)
  f.path(signal, 0.023, [0.044, 0.642, 0.056], [-0.479, 0.732, 0.115], [-1.138, 0.477, 0.124])
}

const figures = [eagle, foundry, ferryman, conductor, binder, mill, prior, keeper]
export function bossFigure(index: number): T.Group {
  const i = Number.isInteger(index) ? ((index % figures.length) + figures.length) % figures.length : 0
  const r = new Rig()
  r.root.name = areas[i].boss
  figures[i](r)
  for (const p of r.parts) p.build()
  const update = (t: number, moving = false, attacking = false, dead = false) => {
    const g = moving ? Math.sin(t * 8) : 0,
      a = attacking ? 0.65 + 0.35 * Math.sin(t * 15) : 0
    r.body.position.y = dead
      ? i === 0
        ? 0.13
        : 0
      : i === 0
        ? 1.04 + 0.06 * Math.sin(t * 4) - a * 0.14
        : i === 5
          ? 0.036 * Math.sin(t * 3)
          : 0.017 + 0.017 * Math.sin(t * 3) + Math.abs(g) * 0.048
    r.body.position.z = dead ? 0 : 0.15 * a
    r.body.scale.y = dead ? 0.18 : 1
    r.body.rotation.x = dead ? 0 : (i === 2 ? 0.015 : 0.08) * a + 0.02 * g
    if (!dead) for (const fn of r.motions) fn(t, g, a)
  }
  r.root.userData.update = update
  update(0)
  return r.root
}
