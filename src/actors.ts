import { archives } from '../shared/gear'
import {
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshPhongMaterial,
  Vector3,
  DoubleSide,
} from 'three'

type V = [number, number, number]
// A ring is height, two radii, center X/Z, and optional drop at the central ridge.
type Ring = [number, number, number, number?, number?, number?]
const sides = [-1, 1]
const TAU = Math.PI * 2
const iron = 0x475361,
  steel = 0x8292a0,
  edge = 0xd3d9d9,
  dark = 0x232936,
  ink = 0x0f131b
const bronze = 0x986136,
  gold = 0xe2ae5e,
  bright = 0xf9db95,
  boot = 0x382526,
  leather = 0x735146
const bone = 0xe4cfaa
const palette = [
  // cloak, trim, runestone, breastplate
  [0x962f2c, gold, -0x70eeda, iron],
  [0x1a605b, 0xe8c07e, -0x89ffab, 0x404c4b],
  [0x403485, 0xeac690, -0x81cfff, 0x31335c],
  [0xe8dac0, 0xffda84, -0xffee9c, 0xa8a999],
  [0x522459, 0xb6c5cf, -0xda95ff, 0x242332],
  [0x863527, 0xd59a60, -0xff712b, 0x564548],
  [0x0a847f, 0xeeb75a, -0xa9ffe4, 0x3c424d],
  [0x9b5a1f, 0xe9c67d, -0xfea74a, 0x435468],
  [0x402556, 0xbab0ad, -0x98ff91, 0x272331],
  [0x293e86, 0xf8c875, -0x92d4ff, 0x516478],
]
type Palette = (typeof palette)[number]

/** Accumulate a rigid body part as one indexed mesh. Negative dyes mark luminous inlays. */
class Forge {
  private xyz: number[] = []
  private rgb: number[] = []
  private light: number[] = []
  private indices: number[] = []
  private colors = new Map<number, Color>()
  private m = new Matrix4()
  private p = new Vector3()
  private point(v: V, dye: number, shade = 1) {
    const n = this.xyz.length / 3
    const p = this.p.fromArray(v).applyMatrix4(this.m)
    this.xyz.push(p.x, p.y, p.z)
    let c = this.colors.get(dye)
    if (!c) {
      c = new Color(Math.abs(dye))
      this.colors.set(dye, c)
    }
    this.rgb.push(c.r * shade, c.g * shade, c.b * shade)
    this.light.push(dye < 0 ? 1 : 0)
    return n
  }
  at(p: V, r: V, run: () => void) {
    const hold = this.m
    this.m = hold.clone().multiply(new Matrix4().makeRotationFromEuler(new Euler(...r)).setPosition(...p))
    run()
    this.m = hold
  }
  face(dye: number, a: V, b: V, c: V, d?: V, shade = 1, top = 1) {
    const i = this.point(a, dye, shade)
    this.point(b, dye, shade)
    this.point(c, dye, shade * top)
    this.indices.push(i, i + 1, i + 2)
    if (d) {
      this.point(d, dye, shade * top)
      this.indices.push(i, i + 2, i + 3)
    }
  }
  loft(dye: number | number[], rows: Ring[], segments = 10, offset = 0) {
    const rings = rows.map(([y, w, d, x = 0, z = 0, dip = 0]) =>
      Array.from({ length: segments }, (_, i): V => {
        const a = (TAU * (i + offset)) / segments
        return [x + w * Math.sin(a), y - dip * Math.max(0, Math.cos(a)) ** 3, z + d * Math.cos(a)]
      }),
    )
    for (let j = 0; j < rows.length - 1; j++) {
      const color = typeof dye === 'number' ? dye : dye[j % dye.length]
      const a = rings[j],
        b = rings[j + 1]
      for (let i = 0; i < segments; i++) {
        const k = (i + 1) % segments
        const light = 0.92 - 0.15 * Math.cos(((i + offset + 0.65) * TAU) / segments)
        this.face(color, a[i], a[k], b[k], b[i], light, 1.14)
      }
    }
    for (const j of [0, rows.length - 1]) {
      const color = typeof dye === 'number' ? dye : dye[j === 0 ? 0 : (j - 1) % dye.length]
      const r = rings[j]
      for (let i = 1; i < segments - 1; i++) {
        if (j === 0) this.face(color, r[0], r[i + 1], r[i], undefined, 0.53)
        else this.face(color, r[0], r[i], r[i + 1])
      }
    }
  }
  orb(dye: number, [x, y, z]: V, w: number, h = w, d = w, n = 8) {
    this.loft(
      dye,
      [
        [y - h, 0.002, 0.002, x, z],
        [y - 0.58 * h, 0.8 * w, 0.8 * d, x, z],
        [y, w, d, x, z],
        [y + 0.58 * h, 0.8 * w, 0.8 * d, x, z],
        [y + h, 0.002, 0.002, x, z],
      ],
      n,
    )
  }
  // A tapered rod normal to the supplied path, also used for wiring, rims, horns and spikes.
  rod(dye: number, a: V, b: V, r: number, r2 = r, n = 6) {
    const f = new Vector3(...b).sub(new Vector3(...a)).normalize()
    const x = new Vector3(0, 0, 1)
    if (Math.abs(f.z) > 0.98) x.set(0, 1, 0)
    const u = x.cross(f).normalize(),
      v = f.clone().cross(u)
    let lastA: V = a,
      lastB: V = b
    for (let i = 0; i <= n; i++) {
      const da = Math.cos((i * TAU) / n),
        db = Math.sin((i * TAU) / n)
      const dx = da * u.x + db * v.x,
        dy = da * u.y + db * v.y,
        dz = da * u.z + db * v.z
      const A: V = [a[0] + dx * r, a[1] + dy * r, a[2] + dz * r]
      const B: V = [b[0] + dx * r2, b[1] + dy * r2, b[2] + dz * r2]
      if (i) {
        this.face(dye, lastA, A, B, lastB, 0.92)
        this.face(dye, a, A, lastA)
        this.face(dye, b, lastB, B)
      }
      lastA = A
      lastB = B
    }
  }
  line(dye: number, r: number, ...pts: V[]) {
    for (let i = 1; i < pts.length; i++) this.rod(dye, pts[i - 1], pts[i], r, r, 4)
  }
  slab(dye: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.loft(
      dye,
      [
        [y - h / 2, w * 0.707, d * 0.707, x, z],
        [y + h / 2, w * 0.707, d * 0.707, x, z],
      ],
      4,
      0.5,
    )
  }
  gem(dye: number, x: number, y: number, z: number, w: number, h: number) {
    this.loft(
      dye,
      [
        [y - h, 0.001, 0.001, x, z],
        [y, w, w * 0.62, x, z],
        [y + h, 0.001, 0.001, x, z],
      ],
      4,
    )
  }
  build(parent: Group, material: MeshPhongMaterial) {
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('radiance', new Float32BufferAttribute(this.light, 1))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const part = new Mesh(g, material)
    part.castShadow = true
    part.receiveShadow = true
    parent.add(part)
  }
}

function joint(parent: Group, name: string, x = 0, y = 0, z = 0) {
  const node = new Group()
  node.position.set(x, y, z)
  node.name = name
  parent.add(node)
  return node
}
function actorMaterial() {
  const mat = new MeshPhongMaterial({
    vertexColors: true,
    side: DoubleSide,
    specular: 0x444953,
    shininess: 37,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float radiance; varying float vRadiance;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRadiance = radiance;')
    shader.fragmentShader =
      'varying float vRadiance;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight += vRadiance * diffuseColor.rgb * 2.1;\n#include <opaque_fragment>',
      )
  }
  return mat
}

// Bell-shaped open-front skirts leave space for the leading knee during strides.
function robe(f: Forge, [cloth, trim, gem]: Palette) {
  const steps = [0, 0.28, 0.67, 0.88, 0.91, 0.973, 1]
  for (const s of sides) {
    const rings = steps.map((t) =>
      Array.from({ length: 16 }, (_, i): V => {
        const a = 0.14 + (i / 15) * (Math.PI - 0.14) + 0.29 * t * t * (1 - i / 15)
        const fold = i % 2 === 0 ? 1 : 0.91
        return [
          s * Math.sin(a) * (0.231 + 0.188 * t * t) * fold,
          0.061 - 0.832 * t + 0.083 * t * t * Math.cos(a),
          Math.cos(a) * (0.174 + 0.124 * t) * fold - 0.022 * t,
        ]
      }),
    )
    for (let i = 0; i < 15; i++)
      for (let j = 1; j < steps.length; j++) {
        const a = rings[j - 1],
          b = rings[j]
        const border = j === 4 || j === 6 || i === 0
        f.face(border ? trim : cloth, a[i], a[i + 1], b[i + 1], b[i], i % 2 === 0 ? 0.77 : 0.96, 0.92)
      }
    f.line(trim, 0.006, [s * 0.026, 0.074, 0.187], [s * 0.058, -0.136, 0.222], [s * 0.143, -0.68, 0.252])
    f.gem(gem, s * 0.127, -0.574, 0.252, 0.013, 0.046)
  }
}

// Coordinates in these parts are relative to the pelvis.
function torso(f: Forge, job: number, [cloth, trim, gem, plate]: Palette) {
  const light = [1, 2, 3, 4, 6, 8].includes(job)
  const caster = [2, 3, 8].includes(job)
  if (caster) robe(f, [cloth, trim, gem, plate])
  const leatherwear = job === 1 || job === 4 || job === 6 || job === 7
  const garment = caster ? cloth : leatherwear ? boot : plate
  f.loft(
    [boot, leather, iron, dark, ink],
    [
      [-0.08, 0.172, 0.12],
      [0.02, 0.2, 0.134],
      [0.11, 0.168, 0.123],
      [0.2, 0.158, 0.115],
      [0.47, 0.236, 0.138],
      [0.64, 0.2, 0.116],
    ],
    12,
  )
  // Overlapping ribs curve around the belly. Each has a bright turned edge.
  for (let i = 0; i < 3; i++) {
    const y = 0.155 + 0.062 * i,
      w = 0.179 + i * 0.014,
      d = 0.136 + i * 0.008
    f.loft(
      [caster ? dark : trim, garment],
      [
        [y, w, d, 0, 0, 0.025],
        [y + 0.012, w, d + 0.004, 0, 0, 0.025],
        [y + 0.101, w + 0.01, d - 0.003, 0, 0, 0.025],
      ],
      12,
    )
  }
  f.loft(
    [trim, garment, garment, light ? cloth : plate, steel],
    [
      [0.365, 0.226, 0.17, 0, 0, 0.064],
      [0.38, 0.229, 0.174, 0, 0, 0.066],
      [0.483, 0.256, 0.195],
      [0.556, 0.256, 0.165],
      [0.61, 0.23, 0.13],
      [0.64, 0.116, 0.117],
    ],
    12,
  )
  for (const s of sides) {
    // Gilded wing motif, heraldic rivets and V-shaped gorget.
    for (let i = 0; i < (leatherwear ? 1 : 3); i++) {
      const y = 0.484 - i * 0.036
      f.line(
        i === 0 ? trim : bronze,
        i === 0 ? 0.014 : 0.007,
        [s * 0.029, y - 0.022, 0.198 - i * 0.004],
        [s * 0.115, y + 0.002, 0.174 - i * 0.006],
        [s * 0.197, y + 0.065, 0.117 - i * 0.004],
      )
    }
    f.rod(trim, [s * 0.175, 0.59, 0.095], [s * 0.033, 0.494, 0.189], 0.023, 0.009)
    f.gem(bronze, s * 0.176, 0.578, 0.14, 0.042, 0.045)
    f.gem(trim, s * 0.176, 0.58, 0.151, 0.033, 0.036)
    f.gem(gem, s * 0.176, 0.58, 0.17, 0.013, 0.021)
  }
  f.gem(ink, 0, 0.468, 0.193, 0.061, 0.095)
  f.gem(trim, 0, 0.468, 0.208, 0.054, 0.084)
  f.gem(plate, 0, 0.468, 0.22, 0.037, 0.061)
  f.gem(gem, 0, 0.468, 0.232, 0.024, 0.045)
  f.loft(
    [cloth, cloth, trim],
    [
      [0.543, 0.196, 0.16, 0, 0, 0.034],
      [0.6, 0.227, 0.154],
      [0.668, 0.136, 0.131],
      [0.68, 0.131, 0.124],
    ],
  )
  f.loft(
    [dark, bronze, boot, gold],
    [
      [0.052, 0.207, 0.151],
      [0.069, 0.209, 0.154],
      [0.08, 0.208, 0.155],
      [0.142, 0.194, 0.146],
      [0.149, 0.193, 0.145],
    ],
    12,
  )
  f.slab(trim, 0, 0.105, 0.16, 0.101, 0.079, 0.036)
  f.slab(ink, 0, 0.105, 0.18, 0.078, 0.055, 0.012)
  f.gem(gem, 0, 0.105, 0.193, 0.019, 0.027)
  for (const s of sides) {
    f.slab(boot, s * 0.14, 0.079, 0.125, 0.067, 0.108, 0.064)
    f.slab(leather, s * 0.14, 0.105, 0.156, 0.076, 0.054, 0.014)
    f.orb(trim, [s * 0.14, 0.094, 0.166], 0.009)
    for (let i = 0; i < 3; i++) {
      const x = s * (0.155 + 0.015 * i),
        y = 0.05 - i * 0.082
      if (!caster)
        f.loft(
          [bronze, garment, leatherwear ? leather : steel],
          [
            [y - 0.099, 0.097, 0.158, x, 0, 0.017],
            [y - 0.089, 0.099, 0.157, x, 0, 0.017],
            [y, 0.083, 0.136, x, 0, 0.022],
            [y + 0.012, 0.078, 0.132, x, 0, 0.02],
          ],
          8,
        )
    }
  }
  if (leatherwear) {
    f.line(
      leather,
      0.027,
      [-0.183, 0.56, 0.148],
      [-0.046, 0.4, 0.208],
      [0.09, 0.27, 0.161],
      [0.167, 0.14, 0.106],
    )
    for (let i = 0; i < 4; i++) {
      const x = 0.065 + i * 0.025
      f.rod(
        bronze,
        [x, 0.31 - i * 0.021, 0.164 - i * 0.008],
        [x + 0.037, 0.356 - i * 0.021, 0.164 - i * 0.008],
        0.013,
      )
    }
  }
  const hem = caster ? -0.694 : light ? -0.5 : -0.365
  const front = caster ? 0.289 : 0.19
  f.loft(
    [trim, caster ? plate : cloth, caster ? plate : cloth],
    [
      [hem, 0.103, 0.018, 0, front, 0.038],
      [hem + 0.017, 0.103, 0.018, 0, front, 0.038],
      [-0.04, 0.112, 0.025, 0, 0.173],
      [0.06, 0.079, 0.018, 0, 0.148],
    ],
    8,
  )
  f.gem(bronze, 0, hem + 0.129, front + 0.025, 0.042, 0.092)
  f.gem(cloth, 0, hem + 0.129, front + 0.032, 0.027, 0.067)
  f.gem(trim, 0, hem + 0.13, front + 0.043, 0.009, 0.037)
}

function mantle(f: Forge, job: number, [cloth, trim]: Palette) {
  const length = [2, 3, 8].includes(job) ? 1.496 : 1.432
  const sections: V[][] = []
  const steps = [0, 0.06, 0.31, 0.59, 0.86, 0.956, 0.967, 1]
  for (const t of steps) {
    const pts: V[] = []
    for (let k = 0; k <= 32; k++) {
      const u = (k - 16) / 16
      const pleat = Math.cos(6 * Math.PI * u + t * 2)
      const x = (0.224 + 0.25 * t + 0.17 * t * t) * u + 0.094 * t * t
      const y =
        0.6 -
        length * t +
        t * t * (0.13 * u * u + 0.018 * pleat + 0.035 * (Math.sin(13 * u) + Math.cos(7 * u)))
      const z = -0.139 - 0.42 * t * t + 0.108 * u * u + (0.026 + 0.024 * t) * pleat
      pts.push([x, y, z])
    }
    sections.push(pts)
  }
  for (let j = 1; j < steps.length; j++)
    for (let i = 0; i < 32; i++) {
      const a = sections[j - 1],
        b = sections[j]
      const dye = i === 0 || i === 31 || j === 6 ? trim : cloth
      f.face(dye, a[i], a[i + 1], b[i + 1], b[i], 0.7 + 0.18 * Math.cos(i * 1.2 + j * 0.25), 0.85)
    }
  for (const s of sides)
    f.line(trim, 0.017, [s * 0.114, 0.63, 0.05], [s * 0.185, 0.608, -0.075], [s * 0.225, 0.55, -0.117])
  // Back embroidery stays legible in the overhead camera.
  for (const s of sides) {
    f.line(trim, 0.014, [0, 0.468, -0.218], [s * 0.137, 0.24, -0.267], [0, -0.077, -0.321])
    f.line(trim, 0.009, [s * 0.032, 0.285, -0.25], [s * 0.085, 0.21, -0.28], [0, 0.067, -0.3])
  }
  f.gem(trim, 0, 0.23, -0.278, 0.02, 0.13)
}

// The helmet and facial anatomy differ by race rather than just recoloring the same head.
function head(f: Forge, race: number, job: number, [cloth, trim, gem, plate]: Palette) {
  const drake = race === 6,
    orc = race === 4,
    dwarf = race === 2,
    elf = race === 1 || race === 3,
    ghost = race === 7
  const hood = [2, 3, 4, 6, 8].includes(job)
  f.loft(dark, [
    [-0.054, 0.086, 0.074],
    [0.087, 0.102, 0.087],
  ])
  if (elf || ghost || dwarf || orc || drake) {
    const skin = [bone, 0xf0c9a3, 0xc48763, 0x8983a5, 0x819063, steel, 0x9d4632, bone][race]
    const hair = [bronze, 0xe0b86c, 0x93461f, edge, 0x272024, steel, bronze, bone][race]
    f.loft(
      skin,
      [
        [0.017, 0.056, 0.048, 0, 0.05],
        [0.06, 0.088, 0.09, 0, 0.026],
        [0.12, 0.103, 0.112],
        [0.176, 0.11, 0.105, 0, -0.005],
        [0.222, 0.079, 0.083],
      ],
      10,
    )
    if (drake) {
      f.loft(
        [bone, ink, skin, bronze],
        [
          [0.014, 0.06, 0.081, 0, 0.085],
          [0.04, 0.072, 0.091, 0, 0.091],
          [0.053, 0.078, 0.093, 0, 0.096],
          [0.078, 0.078, 0.094, 0, 0.096],
          [0.122, 0.034, 0.052, 0, 0.089],
        ],
      )
    } else {
      f.gem(ghost ? ink : skin, 0, 0.093, 0.118, 0.02, 0.037)
      f.line(ink, 0.004, [-0.038, 0.053, 0.104], [0, 0.055, 0.122], [0.038, 0.053, 0.104])
    }
    if (dwarf) {
      f.loft(
        [bronze, trim, iron, steel],
        [
          [0.154, 0.143, 0.126],
          [0.174, 0.149, 0.129],
          [0.194, 0.147, 0.135],
          [0.235, 0.116, 0.128],
          [0.291, 0.034, 0.038],
        ],
        10,
      )
      f.line(trim, 0.008, [0, 0.162, 0.134], [0, 0.242, 0.13], [0, 0.299, 0])
    } else if (hood || ghost) {
      f.loft(cloth, [
        [0.043, 0.159, 0.096, 0, -0.084],
        [0.176, 0.146, 0.131, 0, -0.07],
        [0.237, 0.134, 0.143, 0, -0.03],
        [0.282, 0.078, 0.079, 0, -0.012],
        [0.32, 0.006, 0.006, 0, -0.021],
      ])
    } else {
      f.loft(
        hair,
        [
          [-0.043, 0.092, 0.051, 0, -0.088],
          [0.123, 0.12, 0.12, 0, -0.033],
          [0.203, 0.114, 0.118],
          [0.25, 0.056, 0.078, 0, -0.026],
        ],
        10,
      )
    }
    for (const s of sides) {
      f.orb(ink, [s * 0.046, 0.122, 0.096], ghost ? 0.037 : 0.027, ghost ? 0.028 : 0.012, 0.018)
      f.orb(elf ? trim : gem, [s * 0.046, 0.122, 0.114], ghost ? 0.014 : 0.011, 0.007, 0.006)
      f.rod(ghost ? bone : hair, [s * 0.008, 0.139, 0.117], [s * 0.088, 0.155, 0.084], 0.01, 0.014)
      if (elf || orc) {
        f.rod(skin, [s * 0.082, 0.098, 0], [s * (elf ? 0.229 : 0.16), elf ? 0.2 : 0.143, -0.097], 0.04, 0.001)
        f.rod(trim, [s * 0.118, 0.118, -0.026], [s * 0.135, 0.13, -0.035], 0.036, 0.027)
        f.gem(trim, s * 0.12, 0.071, -0.006, 0.009, 0.036)
      }
      if (orc || drake) {
        f.rod(bone, [s * 0.049, 0.024, 0.102], [s * 0.058, 0.099, 0.159], 0.02, 0.001)
      }
      if (drake || dwarf || orc) {
        f.rod(bronze, [s * 0.073, 0.17, -0.043], [s * 0.169, 0.228, -0.089], 0.053, 0.04)
        f.rod(
          drake ? ink : bone,
          [s * 0.169, 0.228, -0.089],
          [s * 0.213, drake ? 0.433 : 0.317, -0.236],
          0.042,
          0.001,
        )
      }
      if (ghost) {
        f.rod(cloth, [s * 0.138, 0.184, -0.014], [s * 0.145, -0.027, 0.092], 0.04, 0.024)
        f.orb(ink, [s * 0.069, 0.071, 0.092], 0.019, 0.016, 0.014)
        f.slab(ink, 0, 0.041, 0.111, 0.111, 0.024, 0.017)
        for (let i = 0; i < 3; i++) f.slab(bone, s * (0.007 + 0.016 * i), 0.043, 0.123, 0.012, 0.02, 0.012)
      }
      if (dwarf)
        for (let k = 0; k < 3; k++) {
          const x = s * (0.02 + 0.026 * k)
          f.rod(
            k === 1 ? 0x6e301c : hair,
            [x, 0.063, 0.101],
            [x * 0.75, -0.19 + 0.036 * k, 0.177],
            0.044,
            0.011,
          )
          f.rod(
            trim,
            [x * 0.8, -0.12 + 0.036 * k, 0.154],
            [x * 0.78, -0.139 + 0.036 * k, 0.162],
            0.021,
            0.019,
          )
        }
      if (elf) {
        f.rod(hood ? cloth : hair, [s * 0.096, 0.18, 0.043], [s * 0.126, -0.053, 0.078], 0.037, 0.018)
        f.rod(hood ? cloth : hair, [s * 0.126, -0.053, 0.078], [s * 0.164, -0.165, 0.11], 0.019, 0)
      }
      f.rod(trim, [0, 0.162, 0.13], [s * 0.115, 0.195, 0.053], 0.009, 0.014)
    }
    f.gem(trim, 0, 0.194, 0.113, 0.033, 0.046)
    f.gem(gem, 0, 0.194, 0.133, 0.015, 0.024)
    return
  }
  if (race === 5) {
    f.loft(
      [bronze, plate, gold],
      [
        [0.01, 0.085, 0.086],
        [0.046, 0.119, 0.113],
        [0.185, 0.128, 0.117],
        [0.233, 0.088, 0.098],
      ],
      8,
      0.5,
    )
    f.rod(ink, [0, 0.126, 0.105], [0, 0.126, 0.154], 0.091, 0.08, 12)
    f.rod(trim, [0, 0.126, 0.154], [0, 0.126, 0.173], 0.08, 0.069, 12)
    f.orb(-0xff7427, [0, 0.126, 0.179], 0.056, 0.056, 0.025)
    f.orb(-0xffda95, [0, 0.126, 0.201], 0.03, 0.03, 0.009)
    for (const s of sides) {
      f.rod(trim, [s * 0.098, 0.12, 0], [s * 0.159, 0.12, 0], 0.072, 0.059, 12)
      f.rod(iron, [s * 0.118, 0.153, 0], [s * 0.145, 0.32, -0.076], 0.022, 0.009)
      f.orb(gem, [s * 0.145, 0.32, -0.076], 0.017)
      for (let k = 0; k < 3; k++) f.slab(ink, s * (0.024 + 0.016 * k), 0.027, 0.102, 0.01, 0.037, 0.01)
    }
    return
  }

  // Gothic great helm: tapered visor, recessed eye slit and fluted cheek guards.
  f.loft(
    [plate, plate, ink, ink, plate, plate],
    [
      [0.006, 0.076, 0.088, 0, 0.018, 0.016],
      [0.064, 0.116, 0.117],
      [0.097, 0.132, 0.14],
      [0.145, 0.133, 0.143],
      [0.212, 0.127, 0.135],
      [0.27, 0.091, 0.106],
      [0.304, 0.023, 0.049],
    ],
    12,
  )
  f.loft(
    [steel, plate, trim],
    [
      [0.003, 0.087, 0.117, 0, 0.015, 0.012],
      [0.041, 0.119, 0.151, 0, 0, 0.023],
      [0.126, 0.14, 0.174, 0, 0, 0.03],
      [0.138, 0.137, 0.176, 0, 0, 0.033],
    ],
    12,
  )
  f.loft(
    [trim, plate, plate],
    [
      [0.161, 0.141, 0.171, 0, 0, 0.029],
      [0.176, 0.141, 0.172, 0, 0, 0.028],
      [0.235, 0.122, 0.133, 0, 0, 0.015],
      [0.273, 0.093, 0.108],
    ],
    12,
  )
  for (const s of sides) {
    f.line(gem, 0.006, [s * 0.018, 0.12, 0.162], [s * 0.061, 0.132, 0.142], [s * 0.113, 0.147, 0.083])
    for (let i = 0; i < 3; i++) {
      const a = 0.21 + 0.185 * i
      f.line(
        ink,
        0.006,
        [s * Math.sin(a) * 0.139, 0.087 + i * 0.003, Math.cos(a) * 0.175],
        [s * Math.sin(a) * 0.114, 0.037 + i * 0.005, Math.cos(a) * 0.159],
      )
    }
    f.rod(trim, [s * 0.122, 0.132, 0], [s * 0.146, 0.132, 0], 0.041, 0.033)
    f.rod(ink, [s * 0.146, 0.132, 0], [s * 0.148, 0.132, 0], 0.021)
    f.orb(gem, [s * 0.15, 0.132, 0], 0.013)
    // Swept metal winglets.
    for (let k = 0; k < 3; k++) {
      const a: V = [s * 0.124, 0.119 + k * 0.019, -0.002]
      const b: V = [s * (0.192 + 0.018 * k), 0.192 + 0.048 * k, -0.102]
      const c: V = [s * (0.166 + 0.018 * k), 0.209 + 0.055 * k, -0.102]
      f.face(bronze, a, b, c)
      f.line(trim, 0.006, a, c)
    }
  }
  f.line(
    trim,
    0.013,
    [0, 0.063, 0.168],
    [0, 0.142, 0.18],
    [0, 0.25, 0.136],
    [0, 0.308, 0.032],
    [0, 0.24, -0.104],
  )
  f.gem(trim, 0, 0.196, 0.162, 0.028, 0.044)
  f.gem(gem, 0, 0.196, 0.177, 0.015, 0.025)
  if (hood)
    f.loft(
      [cloth, trim, cloth],
      [
        [0.214, 0.151, 0.18],
        [0.239, 0.152, 0.172],
        [0.246, 0.145, 0.167],
        [0.354, 0.087, 0.09, 0, -0.042],
        [0.396, 0.006, 0.006, 0, -0.086],
      ],
    )
  else {
    f.rod(trim, [0, 0.291, -0.035], [0, 0.326, -0.05], 0.035, 0.028)
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.02,
        y = 0.403 - 0.023 * Math.abs(i - 2)
      f.loft(
        cloth,
        [
          [0.31, 0.013, 0.017, x * 0.5, -0.041],
          [y, 0.023, 0.096, x, -0.096],
          [y + 0.015, 0.002, 0.024, x, -0.1],
        ],
        6,
      )
      f.rod(cloth, [x, y - 0.018, -0.134], [x * 1.67, 0.285 - i * 0.014, -0.324], 0.029, 0.001)
    }
  }
}

function leg(thigh: Forge, shin: Forge, s: number, [cloth, trim, gem, plate]: Palette) {
  thigh.loft(
    [dark, plate, boot, iron, ink],
    [
      [-0.47, 0.078, 0.076],
      [-0.4, 0.083, 0.087],
      [-0.317, 0.103, 0.097],
      [-0.296, 0.107, 0.097],
      [-0.186, 0.124, 0.112],
      [0.025, 0.107, 0.107],
    ],
    10,
  )
  shin.loft(
    [boot, dark, leather, plate, plate, trim, iron],
    [
      [-0.41, 0.063, 0.091],
      [-0.339, 0.073, 0.073],
      [-0.304, 0.081, 0.078],
      [-0.28, 0.069, 0.076],
      [-0.221, 0.083, 0.096],
      [-0.097, 0.102, 0.099],
      [-0.085, 0.103, 0.1],
      [-0.026, 0.087, 0.091],
    ],
  )
  shin.loft(
    [ink, leather, plate, iron],
    [
      [-0.487, 0.088, 0.17, 0, 0.054],
      [-0.46, 0.091, 0.171, 0, 0.055],
      [-0.445, 0.088, 0.166, 0, 0.057],
      [-0.39, 0.086, 0.151, 0, 0.047],
      [-0.337, 0.074, 0.08],
    ],
    10,
  )
  for (let i = 0; i < 3; i++) {
    shin.rod(
      i === 0 ? trim : steel,
      [-0.078, -0.389 - i * 0.009, 0.089 + i * 0.041],
      [0.078, -0.389 - i * 0.009, 0.089 + i * 0.041],
      0.014,
    )
  }
  shin.loft(
    [trim, plate, steel, trim],
    [
      [-0.081, 0.092, 0.117, 0, 0.028, 0.043],
      [-0.07, 0.092, 0.124, 0, 0.028, 0.043],
      [-0.009, 0.106, 0.139, 0, 0.021],
      [0.061, 0.099, 0.119, 0, 0.019, -0.019],
      [0.072, 0.098, 0.115, 0, 0.019, -0.019],
    ],
    8,
  )
  shin.gem(trim, 0, -0.015, 0.162, 0.032, 0.06)
  shin.gem(cloth, 0, -0.015, 0.176, 0.019, 0.04)
  shin.gem(gem, 0, -0.015, 0.185, 0.009, 0.018)
  shin.line(trim, 0.008, [0, -0.093, 0.12], [0, -0.209, 0.094], [0, -0.296, 0.078])
  shin.rod(steel, [s * 0.07, -0.029, 0.01], [s * 0.155, 0.084, -0.052], 0.038, 0.001)
}

function arm(upper: Forge, lower: Forge, s: number, job: number, [cloth, trim, gem, plate]: Palette) {
  upper.loft(
    [dark, iron, boot],
    [
      [-0.353, 0.079, 0.082],
      [-0.26, 0.099, 0.094],
      [-0.198, 0.104, 0.105],
      [0.07, 0.082, 0.102],
    ],
  )
  const scale = [0, 5, 9].includes(job) ? 1.09 : 0.96
  const caster = [2, 3, 6, 8].includes(job)
  const ranger = [1, 4, 7].includes(job)
  if (caster) {
    upper.loft(
      [trim, cloth, cloth, trim],
      [
        [-0.27, 0.116, 0.124],
        [-0.246, 0.119, 0.133],
        [-0.059, 0.13, 0.14],
        [0.08, 0.128, 0.111],
        [0.114, 0.092, 0.096],
      ],
      12,
    )
    for (const t of sides)
      upper.line(
        trim,
        0.006,
        [t * 0.021, 0.083, 0.109],
        [t * 0.09, -0.093, 0.112],
        [t * 0.013, -0.236, 0.132],
      )
    lower.loft(
      [trim, cloth, plate],
      [
        [-0.243, 0.122, 0.118],
        [-0.217, 0.123, 0.118],
        [-0.087, 0.099, 0.116],
        [0.018, 0.079, 0.09],
      ],
    )
  }
  // Separate scalloped lames flare as they descend from the shoulder.
  for (let i = caster ? 2 : ranger ? 1 : 0; i < 3; i++) {
    const r = (0.125 + 0.013 * i) * scale,
      y = -0.219 + i * 0.078
    upper.loft(
      [bronze, trim, ranger ? leather : plate, i === 2 ? (ranger ? boot : steel) : plate],
      [
        [y, r, 0.145 + i * 0.016, s * 0.024, 0, 0.013],
        [y + 0.009, r + 0.003, 0.15 + i * 0.016, s * 0.024, 0, 0.013],
        [y + 0.023, r, 0.15 + i * 0.016, s * 0.024, 0, 0.013],
        [y + 0.11, r * 0.88, 0.136 + i * 0.008, s * 0.013],
        [y + 0.15, r * 0.55, 0.091],
      ],
      10,
    )
  }
  upper.rod(trim, [s * 0.042, 0.096, -0.081], [s * 0.092, 0.073, 0.064], 0.009)
  upper.gem(trim, s * 0.04, 0.003, 0.183, 0.044, 0.068)
  upper.gem(cloth, s * 0.04, 0.003, 0.204, 0.033, 0.051)
  upper.gem(gem, s * 0.04, 0.003, 0.221, 0.017, 0.024)
  if ([5, 8, 9].includes(job)) {
    for (let i = 0; i < 3; i++)
      upper.rod(
        job === 8 ? bone : steel,
        [s * 0.101, 0.047, 0.097 - i * 0.097],
        [s * (0.175 + 0.036 * i), 0.175 + 0.031 * i, 0.05 - i * 0.093],
        0.041,
        0.001,
      )
  }
  lower.loft(
    [dark, boot, trim, plate, iron, trim, plate],
    [
      [-0.293, 0.065, 0.072],
      [-0.266, 0.073, 0.069],
      [-0.218, 0.072, 0.069],
      [-0.203, 0.078, 0.076],
      [-0.119, 0.102, 0.091],
      [-0.08, 0.101, 0.093],
      [-0.069, 0.103, 0.098],
      [0.038, 0.071, 0.072],
    ],
    8,
  )
  lower.rod(trim, [0, -0.203, 0.075], [0, -0.069, 0.095], 0.009)
  lower.orb(boot, [0, -0.33, 0.013], 0.073, 0.088, 0.068)
  for (let k = 0; k < 4; k++) {
    const x = (k - 1.5) * 0.03
    lower.rod(plate, [x, -0.309, 0.054], [x, -0.369, 0.059], 0.019, 0.016, 5)
    lower.rod(steel, [x, -0.336, 0.058], [x, -0.348, 0.061], 0.02, 0.02, 5)
  }
  lower.rod(leather, [-s * 0.051, -0.3, 0.06], [-s * 0.013, -0.331, 0.077], 0.026, 0.021)
}

function sword(f: Forge, short: boolean, [, trim, gem]: Palette) {
  const h = short ? 0.49 : 0.88,
    w = short ? 0.047 : 0.06
  f.rod(boot, [0, -0.153, 0], [0, 0.166, 0], 0.024)
  f.gem(trim, 0, 0.174, 0, 0.043, 0.071)
  f.gem(gem, 0, 0.174, 0.031, 0.018, 0.034)
  f.loft(
    [edge, steel, edge],
    [
      [-h, 0.0005, 0.001],
      [-h + 0.158, w * 0.86, 0.016],
      [-0.256, w, 0.024],
      [-0.143, w * 0.9, 0.023],
    ],
    4,
  )
  f.rod(ink, [0, -0.152, 0.023], [0, -h + 0.135, 0.017], 0.01, 0.002, 4)
  f.rod(gem, [0, -0.161, 0.033], [0, -h + 0.197, 0.021], 0.004, 0.0001, 4)
  for (const s of sides) {
    f.rod(trim, [0, -0.132, 0], [s * 0.137, -0.149, 0], 0.033, 0.014)
    f.rod(bright, [s * 0.137, -0.149, 0], [s * 0.176, -0.188, 0], 0.023, 0.001)
    f.rod(trim, [s * w, -0.148, 0], [0, -0.258, 0], 0.013, 0.004)
  }
  f.gem(trim, 0, -0.149, 0.016, 0.041, 0.065)
  f.gem(gem, 0, -0.149, 0.042, 0.023, 0.036)
}
function shield(f: Forge, [cloth, trim, gem, plate]: Palette) {
  f.rod(boot, [0, 0, 0], [0, 0, 0.077], 0.044)
  // A convex heater shield with a continuous bevel and driven rivets.
  for (const s of sides) {
    const curve = (k: number, z: number): V[] => [
      [0, 0.457 * k, z + 0.106],
      [s * 0.143 * k, 0.348 * k, z + 0.073],
      [s * 0.302 * k, 0.314 * k, z],
      [s * 0.253 * k, -0.031 * k, z + 0.014],
      [s * 0.164 * k, -0.223 * k, z + 0.053],
      [0, -0.419 * k, z + 0.104],
    ]
    const layers = [
      curve(1, 0.056),
      curve(1, 0.09),
      curve(0.962, 0.115),
      curve(0.909, 0.114),
      curve(0.865, 0.119),
      curve(0.842, 0.125),
    ]
    const dyes = [bronze, bright, trim, plate, trim]
    for (let k = 0; k < layers.length; k++) {
      const a = layers[k],
        b = layers[k + 1]
      for (let i = 0; i < a.length - 1; i++) {
        if (k === 0) f.face(boot, a[i], a[i + 1], [0, 0, 0.096])
        if (b) f.face(dyes[k], a[i], a[i + 1], b[i + 1], b[i])
        else f.face(i === 1 || i === 3 ? dark : plate, a[i], a[i + 1], [0, 0, 0.279])
      }
    }
    for (const [x, y, z] of layers[2]) f.orb(bronze, [x, y, z + 0.009], 0.013, 0.013, 0.009, 6)
    f.line(
      trim,
      0.012,
      [0, 0.36, 0.24],
      [s * 0.151, 0.219, 0.2],
      [s * 0.113, 0.003, 0.229],
      [0, -0.242, 0.249],
    )
    // Art-deco circuit traces echo the museum's central altar.
    for (let i = 0; i < 3; i++) {
      const x = s * (0.099 + i * 0.038),
        y = 0.165 + i * 0.041,
        z = 0.258 - i * 0.016
      f.rod(
        i === 1 ? bright : trim,
        [s * (0.031 + i * 0.018), -0.07 + i * 0.026, 0.28],
        [x, y, z],
        0.013,
        0.005,
      )
      f.gem(bright, x, y, z, 0.014, 0.023)
    }
  }
  f.gem(trim, 0, 0.036, 0.264, 0.072, 0.167)
  f.gem(dark, 0, 0.036, 0.29, 0.057, 0.129)
  f.gem(gem, 0, 0.036, 0.328, 0.037, 0.088)
  f.gem(bright, 0, -0.19, 0.26, 0.013, 0.036)
}

function weapon(f: Forge, s: number, job: number, pal: Palette) {
  const [, trim, gem, plate] = pal
  if (job === 0 && s === 1) {
    f.at([0, 0.013, 0.026], [0, 0.27, -0.075], () => shield(f, pal))
    return
  }
  if (job === 0 || job === 4) {
    f.at([0, 0, 0.021], [-0.235, -s * 0.186, s * (job === 4 ? 0.76 : 0.436)], () => sword(f, job === 4, pal))
    return
  }
  if (s > 0) {
    if (job === 2 || job === 8) {
      f.orb(gem, [0, 0.177, 0.096], 0.061)
      for (let i = 0; i < 5; i++) {
        const a = (i * TAU) / 5
        f.gem(trim, Math.sin(a) * 0.098, 0.177 + Math.cos(a) * 0.098, 0.096, 0.011, 0.024)
      }
    }
    if (job === 3 || job === 6) {
      f.slab(boot, 0, 0, 0.053, 0.213, 0.3, 0.082)
      f.slab(bone, 0, 0, 0.089, 0.204, 0.291, 0.045)
      f.slab(plate, 0, 0, 0.122, 0.213, 0.3, 0.015)
      f.gem(trim, 0, 0, 0.135, 0.056, 0.103)
      f.gem(gem, 0, 0, 0.157, 0.023, 0.043)
    }
    return
  }
  if (job === 1 || job === 7) {
    f.at([0, 0, 0.03], [-0.143, -0.4, 0.422], () => {
      f.slab(leather, 0, 0.055, 0, 0.082, 0.946, 0.073)
      f.slab(iron, 0, 0.199, 0.037, 0.109, 0.646, 0.052)
      for (let i = 0; i < 4; i++) f.slab(trim, 0, 0.13 + i * 0.098, 0.049, 0.12, 0.022, 0.061)
      if (job === 1) {
        for (const e of sides) {
          f.rod(trim, [0, 0.303, 0.05], [e * 0.235, 0.243, 0.053], 0.036, 0.019)
          f.rod(steel, [e * 0.235, 0.243, 0.053], [e * 0.35, 0.104, 0.046], 0.028, 0.001)
          f.line(bone, 0.003, [e * 0.35, 0.104, 0.06], [0, -0.142, 0.071])
        }
        f.rod(gem, [0, -0.155, 0.071], [0, 0.589, 0.071], 0.011, 0.006)
        f.gem(steel, 0, 0.59, 0.071, 0.041, 0.078)
      } else {
        f.rod(plate, [0, 0.098, 0.063], [0, 0.776, 0.063], 0.046)
        f.rod(bronze, [0, 0.648, 0.063], [0, 0.78, 0.063], 0.06, 0.074)
        f.rod(ink, [0, 0.777, 0.063], [0, 0.782, 0.063], 0.052)
        f.rod(trim, [0.074, 0.089, 0.059], [0.074, 0.316, 0.059], 0.038)
        f.orb(gem, [0.074, 0.325, 0.059], 0.034)
      }
    })
    return
  }
  if (job === 6) {
    for (const e of sides) {
      f.rod(trim, [0, 0, 0], [e * 0.198, 0.288, 0], 0.036, 0.027)
      f.rod(trim, [e * 0.198, 0.288, 0], [e * 0.136, 0.566, 0], 0.031, 0.016)
      f.line(bright, 0.019, [e * 0.121, 0.42, 0], [0, 0.361, 0])
      f.orb(gem, [e * 0.136, 0.566, 0], 0.026)
    }
    for (let k = -3; k <= 3; k++)
      f.line(gem, 0.004, [k * 0.028, 0.139, 0], [k * 0.028, 0.362 + 0.011 * Math.abs(k), 0])
    return
  }
  f.at([0, 0, 0.036], [0.012, 0, job === 9 ? 0.067 : 0.144], () => {
    f.rod(boot, [0, -0.771, 0], [0, 0.859, 0], 0.028)
    f.rod(trim, [0, -0.774, 0], [0, -0.618, 0], 0.037, 0.032)
    for (let i = 0; i < 3; i++) f.rod(trim, [0, 0.449 + 0.053 * i, 0], [0, 0.471 + 0.053 * i, 0], 0.037)
    if (job === 9) {
      f.loft(
        [trim, edge, steel],
        [
          [0.693, 0.035, 0.035],
          [0.823, 0.093, 0.043],
          [0.932, 0.071, 0.039],
          [1.252, 0.001, 0.001],
        ],
        4,
      )
      f.gem(gem, 0, 0.894, 0.046, 0.014, 0.144)
      for (const e of sides) f.rod(trim, [0, 0.671, 0], [e * 0.154, 0.791, 0], 0.042, 0.002)
    } else if (job === 5) {
      for (const e of sides) {
        f.face(steel, [0, 0.568, 0.012], [e * 0.271, 0.427, 0], [e * 0.327, 0.815, 0], [0, 0.757, 0.012])
        f.face(
          edge,
          [e * 0.271, 0.427, 0],
          [e * 0.346, 0.386, 0],
          [e * 0.382, 0.873, 0],
          [e * 0.327, 0.815, 0],
        )
        f.line(trim, 0.009, [0, 0.69, 0.019], [e * 0.176, 0.61, 0.02], [e * 0.246, 0.722, 0.02])
      }
      f.gem(trim, 0, 0.663, 0.028, 0.071, 0.167)
      f.gem(gem, 0, 0.663, 0.081, 0.028, 0.088)
    } else if (job === 3) {
      f.line(trim, 0.018, [0, 0.838, 0], [-0.102, 0.956, 0], [-0.243, 0.951, 0], [-0.283, 0.871, 0])
      f.line(boot, 0.006, [-0.283, 0.871, 0], [-0.283, 0.721, 0])
      f.loft(
        [bronze, gem, trim],
        [
          [0.388, 0.023, 0.023, -0.283],
          [0.452, 0.081, 0.081, -0.283],
          [0.647, 0.113, 0.113, -0.283],
          [0.763, 0.011, 0.011, -0.283],
        ],
        6,
      )
      for (let i = 0; i < 6; i++) {
        const x = Math.sin((i * TAU) / 6),
          z = Math.cos((i * TAU) / 6)
        f.line(bronze, 0.013, [-0.283 + 0.081 * x, 0.452, 0.081 * z], [-0.283 + 0.113 * x, 0.647, 0.113 * z])
      }
    } else {
      for (const d of sides) {
        f.rod(trim, [0, 0.653, 0], [d * 0.152, 0.826, 0], 0.037, 0.026)
        f.rod(trim, [d * 0.152, 0.826, 0], [d * 0.094, 1.065, 0], 0.031, 0.001)
      }
      if (job === 8) {
        f.orb(bone, [0, 0.911, 0], 0.119, 0.116, 0.104)
        f.slab(bone, 0, 0.817, 0.05, 0.118, 0.09, 0.071)
        for (const d of sides) {
          f.orb(ink, [d * 0.052, 0.897, 0.094], 0.042, 0.033, 0.015)
          f.orb(gem, [d * 0.052, 0.893, 0.11], 0.019, 0.014, 0.009)
        }
      } else f.gem(gem, 0, 0.927, 0, 0.089, 0.198)
    }
  })
}

interface Rig {
  body: Group
  parts: Group[]
  type: number
  job?: number
}
const rigs = new WeakMap<Group, Rig>()

export function actor(race: number, job: number, dye?: number, outfit = '', look = '000000'): Group {
  const archive = (slot: number) => (/^[A-P]$/.test(outfit[slot] ?? '') ? outfit.charCodeAt(slot) - 65 : -1)
  const value = (slot: number) => (archive(slot) >= 0 ? 4 : parseInt(outfit[slot] || '0', 36))
  const grade = (slot: number) => (value(slot) - 1) & 3
  const metal = (slot: number) =>
    archive(slot) >= 0
      ? archives[archive(slot) % 8].color
      : [0x967153, 0x7297a7, 0xd4ae68, 0xebead8][grade(slot)]
  const inlay = (slot: number) => {
    if (archive(slot) >= 0) return archive(slot) >= 8 ? -0xffed9a : -archives[archive(slot)].color
    const n = value(slot)
    if (n > 16) return -0xffed9a
    return [0x9bc7c1, -0xffb341, -0x86d7ff, -0xf9d784][((n - 1) >> 2) & 3]
  }
  const model = new Group()
  const mat = actorMaterial()
  const body = joint(model, 'body')
  const pel = joint(body, 'hips', 0, 0.962, 0)
  const pal = [...(palette[job] ?? palette[0])]
  if (dye !== undefined) pal[0] = dye
  if (value(3)) {
    pal[3] = metal(3)
    pal[1] = inlay(3)
  }
  if (value(0)) pal[2] = inlay(0)
  const [sx, sy] = [
    [1, 1],
    [0.895, 1.06],
    [1.148, 0.803],
    [0.93, 1.021],
    [1.236, 1.08],
    [1.124, 1.013],
    [1.116, 1.1],
    [0.9, 0.983],
  ][race] ?? [1, 1]
  const width = [1, 0.9, 1.115][+look[2]]
  body.scale.set(sx * width, sy * [1, 1.045, 0.975][+look[2]], sx * width)
  const chest = new Forge(),
    helm = new Forge(),
    cape = new Forge()
  torso(chest, job, pal)
  head(helm, race, job, pal)
  mantle(cape, job, pal)
  if (look[0] === '1') {
    helm.rod(bronze, [-0.145, 0.148, 0.159], [0.145, 0.148, 0.159], 0.019)
    for (const s of sides) helm.rod(-0x63e6ea, [s * 0.066, 0.148, 0.156], [s * 0.066, 0.148, 0.186], 0.041)
  } else if (look[0] === '2') {
    helm.loft(
      [ink, pal[0], pal[1]],
      [
        [0.016, 0.085, 0.038, 0, 0.104],
        [0.052, 0.122, 0.05, 0, 0.117],
        [0.103, 0.132, 0.053, 0, 0.119],
        [0.115, 0.129, 0.051, 0, 0.117],
      ],
    )
  }
  if (look[1] === '1') {
    for (const s of sides)
      for (let k = 0; k < 3; k++)
        helm.rod(
          0x34271f,
          [s * (0.089 + k * 0.018), 0.22, -0.09],
          [s * (0.145 + k * 0.014), -0.123 + k * 0.033, -0.166],
          0.046,
          0.009,
        )
  } else if (look[1] === '2') {
    for (let i = 0; i < 5; i++)
      helm.rod(
        i % 2 ? 0xa9a29e : edge,
        [0, 0.249, -0.035 - i * 0.016],
        [0, 0.45 - i * 0.037, -0.145 - i * 0.069],
        0.042,
        0.014,
      )
  }
  if (value(2)) {
    helm.rod(metal(2), [-0.174, 0.195, 0.02], [0.174, 0.195, 0.02], 0.035)
    for (const s of sides)
      helm.rod(
        metal(2),
        [s * 0.148, 0.18, 0.026],
        [s * 0.218, 0.275 + 0.035 * grade(2), -0.045],
        0.063,
        0.004,
      )
    helm.gem(inlay(2), 0, 0.218, 0.18, 0.039, 0.069)
  }
  if (value(6)) {
    chest.line(metal(6), 0.012, [-0.149, 0.602, 0.102], [0, 0.416, 0.184], [0.149, 0.602, 0.102])
    chest.gem(inlay(6), 0, 0.383, 0.191, 0.039, 0.068)
  }
  if (value(9)) {
    cape.slab(boot, 0, 0.269, -0.261, 0.406, 0.49, 0.21)
    cape.slab(metal(9), 0, 0.35, -0.38, 0.411, 0.178, 0.037)
    for (const s of sides) cape.slab(leather, s * 0.115, 0.26, -0.39, 0.056, 0.42, 0.036)
    cape.gem(inlay(9), 0, 0.29, -0.412, 0.035, 0.049)
    cape.rod(metal(9), [-0.29, 0.53, -0.28], [0.29, 0.53, -0.28], 0.065)
    cape.rod(inlay(9), [-0.302, 0.53, -0.28], [0.302, 0.53, -0.28], 0.032)
  }
  const face = joint(pel, 'helm', 0, 0.655, 0.01)
  face.scale.set([1, 0.945, 1.073][+look[0]], [1, 1.06, 0.972][+look[0]], 1)
  const cloak = joint(pel, 'mantle')
  chest.build(pel, mat)
  helm.build(face, mat)
  cape.build(cloak, mat)
  const parts = [pel, face, cloak]
  for (const s of sides) {
    const thigh = joint(pel, 'hip', s * 0.117, -0.013, -s * 0.046)
    const shin = joint(thigh, 'knee', 0, -0.45, 0.022)
    const a = new Forge(),
      b = new Forge()
    leg(a, b, s, pal)
    if (value(5)) {
      b.loft(
        metal(5),
        [
          [-0.353, 0.1, 0.119],
          [-0.29, 0.092, 0.113],
        ],
        8,
      )
      b.gem(inlay(5), s * 0.078, -0.308, 0.087, 0.024, 0.049)
    }
    a.build(thigh, mat)
    b.build(shin, mat)
    const shoulder = joint(pel, 'shoulder', s * 0.305, 0.531, 0)
    const elbow = joint(shoulder, 'elbow', 0, -0.33, 0)
    const hand = joint(elbow, 'grip', 0, -0.343, 0.026)
    const c = new Forge(),
      d = new Forge(),
      e = new Forge()
    arm(c, d, s, job, pal)
    const slot = s === -1 ? 0 : 1
    weapon(e, s, job, value(slot) ? [pal[0], metal(slot), inlay(slot), pal[3]] : pal)
    if (value(4)) {
      d.loft(
        metal(4),
        [
          [-0.3, 0.087, 0.093],
          [-0.152, 0.095, 0.097],
        ],
        8,
      )
      d.gem(inlay(4), s * 0.086, -0.214, 0, 0.023, 0.064)
    }
    const ring = s === -1 ? 7 : 8
    if (value(ring)) d.rod(inlay(ring), [0, -0.317, 0.022], [0, -0.339, 0.022], 0.078)
    if (value(slot)) {
      c.slab(metal(slot), s * 0.06, -0.02, -0.024, 0.235, 0.122, 0.26)
      for (let i = 0; i <= grade(slot); i++)
        c.gem(inlay(slot), s * 0.176, 0.019, 0.061 - i * 0.048, 0.018, 0.044)
    }
    c.build(shoulder, mat)
    d.build(elbow, mat)
    if (s === -1 || [0, 2, 3, 4, 6, 8].includes(job)) e.build(hand, mat)
    parts.push(thigh, shin, shoulder, elbow, hand)
  }
  rigs.set(model, { body, parts, type: -1, job })
  animate(model, 0, false, false, false)
  return model
}

export function beast(variant: number): Group {
  const type = ((variant % 4) + 4) % 4
  const model = new Group()
  const body = joint(model, 'body')
  const parts: Group[] = []
  const [shell, rune] = [
    [0x685477, -0xfda669],
    [0x3e747a, -0xff7822],
    [iron, -0xff5542],
    [0x512b37, -0x90ff74],
  ][type]
  const mat = actorMaterial(),
    f = new Forge()
  const wolf = type === 2,
    moth = type === 0
  if (wolf) {
    f.orb(iron, [0, 0.64, -0.045], 0.254, 0.285, 0.601)
    f.orb(steel, [0, 0.734, 0.291], 0.309, 0.348, 0.307)
    for (let i = 0; i < 5; i++) {
      const z = 0.436 - i * 0.095
      f.rod(steel, [0, 0.891, z], [0, 1.222 - 0.067 * i, z - 0.188], 0.107, 0.004, 5)
      f.rod(bronze, [0, 0.73, z], [0, 0.921, z - 0.061], 0.301 - i * 0.019, 0.22 - i * 0.019, 8)
    }
    f.orb(iron, [0, 1, 0.492], 0.231, 0.211, 0.243)
    f.orb(dark, [0, 0.91, 0.695], 0.152, 0.132, 0.24)
    f.orb(ink, [0, 0.953, 0.863], 0.102, 0.086, 0.093)
    f.rod(iron, [0, 0.688, -0.457], [0, 0.791, -0.927], 0.119, 0.081)
    f.rod(steel, [0, 0.791, -0.927], [0, 0.457, -1.228], 0.088, 0.007)
    for (const s of sides) {
      f.rod(iron, [s * 0.107, 1.13, 0.486], [s * 0.171, 1.381, 0.389], 0.099, 0.001, 4)
      f.rod(rune, [s * 0.081, 1.024, 0.692], [s * 0.177, 1.075, 0.614], 0.029, 0.011)
      f.rod(bone, [s * 0.088, 0.869, 0.787], [s * 0.093, 0.719, 0.792], 0.032, 0.001)
      for (let k = 0; k < 2; k++) {
        const pivot = joint(body, 'leg', s * 0.199, 0.582, k === 0 ? 0.31 : -0.389)
        const limb = new Forge()
        const knee = k === 0 ? 0.088 : -0.116
        limb.rod(dark, [0, 0, 0], [0, -0.262, knee], 0.11, 0.076)
        limb.rod(steel, [0, -0.277, knee], [0, -0.526, 0], 0.072, 0.058)
        limb.orb(bronze, [0, -0.262, knee], 0.081)
        limb.orb(iron, [0, -0.516, 0.041], 0.092, 0.061, 0.132)
        limb.build(pivot, mat)
        parts.push(pivot)
      }
    }
  } else {
    f.orb(shell, [0, 0, -0.151], moth ? 0.133 : 0.366, moth ? 0.141 : 0.276, 0.472)
    f.orb(ink, [0, 0, 0.268], 0.226, 0.21, 0.206)
    for (let j = 0; j < 3; j++)
      f.slab(j === 1 ? rune : bronze, 0, 0.267 - j * 0.016, -0.008 - j * 0.14, 0.045, 0.02, 0.135)
    for (const s of sides) {
      f.orb(rune, [s * 0.109, 0.043, 0.433], 0.061, 0.044, 0.047)
      f.rod(bone, [s * 0.112, -0.051, 0.399], [s * 0.206, -0.157, 0.631], 0.068, 0.022)
      f.rod(bone, [s * 0.206, -0.157, 0.631], [s * 0.056, -0.183, 0.667], 0.032, 0.001)
      if (moth) {
        const pivot = joint(body, 'wing', s * 0.085, 0, 0)
        const wing = new Forge()
        for (let k = 0; k < 2; k++) {
          const d = k === 0 ? 1 : -1
          const a: V = [0, 0, 0],
            b: V = [s * 1.036, 0.02, d * 0.556],
            c: V = [s * 0.743, 0.021, -0.116],
            e: V = [s * 0.29, 0, d * 0.384]
          wing.face(k === 0 ? 0xad744a : shell, a, e, b, c)
          wing.line(k === 0 ? gold : bronze, 0.018, e, b, c, a)
          wing.orb(dark, [s * 0.661, 0.035, d * 0.217], 0.167, 0.028, 0.119)
          wing.orb(rune, [s * 0.661, 0.061, d * 0.217], 0.092, 0.024, 0.069)
        }
        wing.build(pivot, mat)
        parts.push(pivot)
      } else {
        const count = type === 1 ? 3 : 4
        for (let k = 0; k < count; k++) {
          const pivot = joint(body, 'leg', s * 0.186, -0.075, 0.245 - 0.179 * k)
          const limb = new Forge()
          const z = (1.5 - k) * 0.233,
            w = type === 1 ? 0.401 : 0.629
          limb.rod(shell, [0, 0, 0], [s * w, 0.25, z], 0.061, 0.049)
          limb.orb(bronze, [s * w, 0.25, z], 0.072)
          limb.rod(dark, [s * w, 0.25, z], [s * (w + 0.14), -0.371, z + 0.027], 0.059, 0.007)
          limb.build(pivot, mat)
          parts.push(pivot)
        }
      }
    }
  }
  f.build(body, mat)
  rigs.set(model, { body, parts, type })
  animate(model, 0, false, false, false)
  return model
}

export function animate(
  model: Group,
  time: number,
  moving: boolean,
  attacking: boolean,
  dead: boolean,
  walk?: { phase: number; weight: number },
  running = false,
): void {
  const rig = rigs.get(model)
  if (!rig) return
  const { body, parts, type, job = 0 } = rig
  const t = walk?.phase ?? time * (running ? 15 : 10.8),
    weight = walk?.weight ?? (moving ? 1 : 0),
    gait = weight * Math.sin(t) * (walk ? 0.78 : running ? 1.32 : 1),
    breath = Math.sin(time * 2.58)
  const swing = attacking ? (1 + Math.sin(time * 15.7)) / 2 : 0
  if (type === -1) {
    body.rotation.x = dead ? -Math.PI * 0.5 : 0
    body.position.y = dead ? 0.285 : 0
    const [hips, helm, cape] = parts
    hips.position.y =
      0.962 + weight * (walk ? 0.017 : 0.027) * Math.cos(t * 2) + (1 - weight) * 0.005 * breath
    hips.rotation.set(
      0.019 + (running ? 0.16 * weight : 0) + Math.abs(gait) * 0.048 + 0.117 * swing,
      0.056 * gait - 0.453 * swing,
      0,
    )
    helm.rotation.set(-0.045 + 0.027 * breath, -0.14 + Math.sin(time * 0.94) * 0.098, 0)
    cape.rotation.x = 0.035 * Math.sin(time * 2.9) + Math.abs(gait) * 0.059
    for (let k = 0; k < 2; k++) {
      const s = sides[k],
        stride = gait * s
      const i = 3 + 5 * k
      const hip = parts[i],
        knee = parts[i + 1],
        shoulder = parts[i + 2],
        elbow = parts[i + 3],
        grip = parts[i + 4]
      const bend = weight * Math.max(0, Math.cos(t) * s) * (walk ? 0.56 : 0.76)
      hip.rotation.set(-0.095 + stride * 0.509 - 0.4 * bend, s * 0.187, s * 0.148)
      knee.rotation.x = 0.125 + bend
      shoulder.rotation.set(
        0.13 - stride * 0.482 - (s < 0 ? 1.27 : 0.25) * swing,
        -s * 0.065,
        s * (0.219 + 0.018 * breath),
      )
      elbow.rotation.set(-0.614 + 0.139 * stride - 0.201 * swing, 0, -s * 0.193)
      const thrust = job === 0 || job === 4 ? -0.187 : job === 1 || job === 7 || job === 9 ? 2.85 : 1.94
      grip.rotation.set(0.484 + 0.078 * stride + (s < 0 ? thrust : 0) * swing, 0, -s * 0.042)
    }
  } else {
    const flight = type === 0,
      wolf = type === 2
    body.position.y = dead
      ? 0.06
      : flight
        ? 1.06 + 0.136 * Math.sin(time * 4)
        : wolf
          ? 0.021 * breath
          : 0.458 + 0.011 * breath
    body.scale.y = dead ? 0.21 : 1
    body.position.z = 0.196 * swing
    body.rotation.x = 0.13 * swing + 0.042 * gait
    for (let i = 0; i < parts.length; i++) {
      const phase = (i % 2 === 0 ? 1 : -1) * (i < parts.length / 2 ? -1 : 1)
      if (flight) parts[i].rotation.z = phase * (0.21 + Math.sin(time * 15) * 0.76)
      else if (wolf) parts[i].rotation.x = gait * phase * 0.611
      else parts[i].rotation.y = gait * phase * 0.42
    }
  }
}

// Civilian tailoring and tools have no dependency on the player's armour or weapon slots.
export function villager(role: number, night = false) {
  const model = new Group(),
    mat = actorMaterial()
  mat.specular.set(0x17120e)
  const body = joint(model, 'body'),
    pel = joint(body, 'hips', 0, 0.962, 0),
    face = joint(pel, 'helm', 0, 0.655, 0.01),
    back = joint(pel, 'mantle')
  const parts = [pel, face, back]
  // courier, apprentice, herbalist, lamplighter, scribe, stallholder, curator, smith, merchant
  const [cloth, accent, hair, height, width] = [
    [0xc04529, 0xffdd95, 0x502415, 0.94, 0.94],
    [0x5088aa, 0x834527, 0xb9531f, 0.91, 1.02],
    [0x437d47, 0xffedbf, 0x803f1f, 1, 0.94],
    [0x244e79, 0xe8aa42, 0x31261e, 1.05, 1],
    [0x833e68, 0xefe5c5, 0x342329, 0.97, 0.9],
    [0x276961, 0xd98428, 0x754220, 0.92, 1.18],
    [0x2c5e79, 0xeac373, 0xd9d6c3, 1.04, 1],
    [0x94462a, 0x583628, 0x49241c, 0.92, 1.27],
    [0x923049, 0xe9b559, 0x351f20, 1, 1.12],
  ][role]
  const dress = [2, 4, 6, 8].includes(role),
    apron = [1, 2, 7].includes(role),
    skin = role === 7 ? 0xbb7749 : 0xe9ad7a
  const coat = night ? ([0x3b6390, 0xb75736, 0x5c4579, 0x277166, 0x375569, 0x7b3645][role] ?? cloth) : cloth
  const linen = 0xf9ebc7,
    hide = 0x69381f
  body.scale.set(width, height, width)
  const shirt = new Forge(),
    head = new Forge(),
    bag = new Forge()
  shirt.loft(
    [accent, coat, coat, hide, coat, coat, linen],
    [
      [dress ? -0.54 : -0.14, dress ? 0.38 : 0.28, dress ? 0.31 : 0.196],
      [dress ? -0.49 : -0.1, dress ? 0.37 : 0.28, dress ? 0.3 : 0.195],
      [0.04, 0.245, 0.173],
      [0.155, 0.211, 0.15],
      [0.219, 0.22, 0.155],
      [0.41, 0.26, 0.185],
      [0.548, 0.29, 0.153],
      [0.6, 0.119, 0.1],
    ],
    14,
  )
  shirt.rod(skin, [0, 0.56, 0], [0, 0.72, 0], 0.103)
  shirt.slab(gold, 0, 0.18, 0.158, 0.097, 0.05, 0.022)
  for (const s of sides) {
    shirt.rod(linen, [s * 0.13, 0.593, 0.057], [s * 0.025, 0.47, 0.179], 0.043, 0.013)
    if (apron) shirt.rod(accent, [s * 0.14, 0.57, 0.136], [s * 0.095, 0.38, 0.192], 0.026)
  }
  if (apron) {
    shirt.slab(accent, 0, 0.346, 0.18, 0.32, 0.29, 0.034)
    shirt.face(
      accent,
      [-0.214, -0.275, 0.276],
      [0.214, -0.275, 0.276],
      [0.147, 0.206, 0.174],
      [-0.147, 0.206, 0.174],
    )
    shirt.slab(hide, 0, 0.18, 0.195, 0.4, 0.045, 0.02)
    shirt.slab(role === 2 ? 0xd7bc86 : 0xa46537, 0, 0.005, 0.235, 0.214, 0.113, 0.025)
  }
  if (role === 0 || role === 4 || role === 6) {
    shirt.rod(hide, [-0.22, 0.553, 0.119], [0.225, 0.112, 0.195], 0.029)
    shirt.slab(role === 4 ? 0x59342c : hide, 0.235, 0.05, 0.156, 0.255, 0.24, 0.116)
    shirt.slab(accent, 0.235, 0.102, 0.222, 0.257, 0.081, 0.024)
  }
  if (role === 8 || role === 6)
    for (let j = 0; j < 5; j++) shirt.orb(gold, [0, 0.26 + j * 0.056, 0.19], 0.015)
  bag.slab(coat, 0, 0.32, -0.132, 0.28, 0.28, 0.068)
  if ([0, 2, 4, 5].includes(role)) {
    bag.slab(role === 4 ? 0x743428 : hide, 0, 0.287, -0.24, 0.426, 0.432, 0.223)
    bag.slab(accent, 0, 0.376, -0.367, 0.436, 0.128, 0.032)
    for (const s of sides) bag.slab(hide, s * 0.124, 0.29, -0.386, 0.043, 0.35, 0.017)
    if (role === 2)
      for (let j = 0; j < 11; j++) {
        const x = Math.sin(j * 7) * 0.22,
          y = 0.61 + 0.1 * Math.sin(j)
        bag.rod(0x447423, [0, 0.4, -0.25], [x, y, -0.32], 0.023)
        bag.orb(j % 2 ? 0xffdc45 : 0xd690f4, [x, y, -0.32], 0.056)
      }
    else bag.rod(linen, [-0.285, 0.54, -0.24], [0.285, 0.54, -0.24], 0.078)
  }
  head.loft(
    skin,
    [
      [-0.037, 0.07, 0.08, 0, 0.068],
      [0.041, 0.134, 0.152, 0, 0.025],
      [0.17, 0.154, 0.165],
      [0.268, 0.139, 0.15],
      [0.333, 0.071, 0.084],
    ],
    14,
  )
  head.orb(skin, [0, 0.086, 0.181], 0.03, 0.04, 0.033)
  head.orb(hair, [0, 0.238, -0.038], 0.177, 0.137, 0.19, 12)
  head.orb(hair, [0, 0.137, -0.109], 0.157, 0.156, 0.091)
  head.rod(0x793e30, [-0.036, 0.028, 0.178], [0.036, 0.028, 0.178], 0.008)
  for (const s of sides) {
    head.orb(skin, [s * 0.148, 0.09, 0], 0.027, 0.048, 0.027)
    head.orb(0x30211a, [s * 0.064, 0.115, 0.166], 0.014, 0.014, 0.01)
    head.rod(hair, [s * 0.031, 0.147, 0.178], [s * 0.099, 0.15, 0.142], 0.012)
    head.orb(hair, [s * 0.144, 0.17, 0.032], 0.031, 0.079, 0.084)
    if (role === 4 || role === 6) {
      head.orb(0x805328, [s * 0.064, 0.114, 0.176], 0.049, 0.044, 0.01)
      head.orb(0x7fa3a1, [s * 0.064, 0.114, 0.185], 0.039, 0.035, 0.007)
      head.rod(gold, [0, 0.122, 0.19], [s * 0.022, 0.122, 0.19], 0.006)
    }
  }
  if (role === 6 || role === 7)
    head.rod(hair, [0, 0.031, 0.113], [0, role === 6 ? -0.184 : -0.087, 0.146], 0.117, 0.043, 10)
  if (role === 2 || role === 5) {
    head.rod(0xdca947, [0, 0.24, 0], [0, 0.263, 0], 0.334, 0.32, 16)
    head.rod(0xe8b44e, [0, 0.25, 0], [0, 0.396, 0], 0.201, 0.139, 14)
    head.rod(coat, [0, 0.263, 0], [0, 0.301, 0], 0.205, 0.184, 14)
  } else if (role === 0 || role === 3 || role === 8) {
    head.orb(coat, [-0.036, 0.294, 0.013], 0.22, 0.113, 0.204, 12)
    head.rod(accent, [0, 0.214, 0], [0, 0.261, 0], 0.179, 0.19, 12)
    head.rod(linen, [0.13, 0.25, 0.045], [0.255, 0.509, -0.081], 0.039, 0.005)
  } else if (role === 4 || role === 1) head.orb(hair, [0, 0.283, -0.193], 0.096, 0.102, 0.103)
  shirt.build(pel, mat)
  head.build(face, mat)
  bag.build(back, mat)
  for (const s of sides) {
    const thigh = joint(pel, 'hip', s * 0.11, -0.013, 0),
      shin = joint(thigh, 'knee', 0, -0.45, 0.022)
    const shoulder = joint(pel, 'shoulder', s * 0.284, 0.52, 0),
      elbow = joint(shoulder, 'elbow', 0, -0.33, 0),
      hand = joint(elbow, 'grip', 0, -0.343, 0.026)
    const a = new Forge(),
      b = new Forge(),
      c = new Forge(),
      d = new Forge()
    a.rod(0x4c3930, [0, 0.04, 0], [0, -0.476, 0.018], 0.117, 0.078, 9)
    b.rod(hide, [0, 0, 0], [0, -0.419, 0.008], 0.084, 0.067)
    b.rod(0x97572e, [0, -0.074, 0], [0, -0.13, 0], 0.102)
    b.orb(0x49291c, [0, -0.419, 0.067], 0.097, 0.086, 0.153)
    c.rod(apron ? linen : coat, [0, 0.025, 0], [0, -0.297, 0], 0.114, 0.084, 9)
    c.orb(apron ? linen : coat, [0, -0.018, 0], 0.11, 0.091, 0.117)
    c.rod(accent, [0, -0.27, 0], [0, -0.32, 0], 0.09)
    d.rod(apron ? skin : coat, [0, 0.022, 0], [0, -0.295, 0.019], 0.075, 0.054)
    d.orb(skin, [0, -0.331, 0.025], 0.064, 0.085, 0.067)
    if (s === -1 && role === 3) {
      d.rod(hide, [0, -0.34, 0.026], [0, -0.36, 0.27], 0.024)
      d.slab(-0xffc446, 0, -0.445, 0.24, 0.157, 0.19, 0.157)
      for (const y of [-0.55, -0.349]) d.slab(hide, 0, y, 0.24, 0.2, 0.034, 0.2)
    }
    if (s === 1 && role === 4) d.slab(0x633725, 0, -0.29, 0.12, 0.107, 0.285, 0.223)
    a.build(thigh, mat)
    b.build(shin, mat)
    c.build(shoulder, mat)
    d.build(elbow, mat)
    parts.push(thigh, shin, shoulder, elbow, hand)
  }
  rigs.set(model, { body, parts, type: -1 })
  animate(model, 0, false, false, false)
  return model
}
export const civicRole = (i: number) => (i === 0 ? 6 : i === 1 ? 7 : i === 3 ? 8 : undefined)
