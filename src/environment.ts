import { borders, land } from '../shared/continent'
import { stalls, gardenTrees, beds } from '../shared/town'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

type Brush = CanvasRenderingContext2D
type Pt = [number, number, number]
const tau = Math.PI * 2
const gold = 0xbc893e,
  copper = 0x925131,
  stone = 0x4d5153,
  iron = 0x24282c,
  coal = 0x161c22,
  ivory = 0xbfaf8e
const pc = new T.Vector3()
const up = new T.Vector3(0, 1, 0)

/** Stable landscaping: players arriving at different times see the same scene. */
function seed(n: number) {
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
}

function paint(size: number, draw: (c: Brush) => void) {
  if (typeof document === 'undefined') return null
  const cvs = document.createElement('canvas')
  cvs.width = cvs.height = size
  const ctx = cvs.getContext('2d')
  if (!ctx) return null
  draw(ctx)
  const texture = new T.CanvasTexture(cvs)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/** Soft AO, lit patches and reflections use world coordinates on the single floor texture. */
function pool(
  c: Brush,
  x: number,
  z: number,
  w: number,
  d: number,
  rgb: string,
  amount: number,
  add = false,
) {
  c.save()
  c.translate(x, z)
  c.scale(w, d)
  const wash = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  wash.addColorStop(0, 'rgba(' + rgb + ',' + amount + ')')
  wash.addColorStop(0.45, 'rgba(' + rgb + ',' + amount * 0.36 + ')')
  wash.addColorStop(1, 'rgba(' + rgb + ',0)')
  c.fillStyle = wash
  if (add) c.globalCompositeOperation = 'lighter'
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}

function ring(c: Brush, x: number, z: number, r: number, w: number, color: string) {
  c.beginPath()
  c.arc(x, z, r, 0, tau)
  c.lineWidth = w
  c.strokeStyle = color
  c.stroke()
}

function path(c: Brush, points: number[][], width: number, color: string) {
  c.beginPath()
  for (const [x, z] of points) c.lineTo(x, z)
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

// The seal in the marble doubles as the destination marker in the swamps.
function inlay(c: Brush, x: number, z: number, size: number, col: string) {
  c.save()
  c.translate(x, z)
  c.scale(size, size)
  for (const r of [1, 0.96, 0.84, 0.71, 0.68, 0.34, 0.28]) ring(c, 0, 0, r, 0.009, col)
  for (let i = 0; i < 48; i++) {
    c.rotate(tau / 48)
    path(
      c,
      [
        [0, 0.84],
        [0, i % 3 ? 0.87 : 0.93],
      ],
      0.009,
      col,
    )
    if (i % 6 === 0) {
      path(
        c,
        [
          [0, 0.28],
          [-0.128, 0.315],
          [0, 0.84],
          [0.128, 0.315],
          [0, 0.28],
        ],
        0.011,
        col,
      )
      path(
        c,
        [
          [0, 0.36],
          [0.057, 0.4],
          [0, 0.68],
          [0, 0.36],
        ],
        0.012,
        col,
      )
      c.fillStyle = col
      c.fill()
      ring(c, 0, 0.89, 0.017, 0.01, col)
    }
  }
  c.fillStyle = col
  c.fillRect(-0.14, -0.14, 0.28, 0.28)
  c.fillStyle = '#283638'
  c.fillRect(-0.092, -0.14, 0.13, 0.095)
  c.fillRect(-0.092, 0.004, 0.184, 0.123)
  c.restore()
}

/** Scratches and varied scale mineral grain keep paving readable at both zoom levels. */
function weather(c: Brush, size: number, r: () => number) {
  const work = document.createElement('canvas')
  c.save()
  c.resetTransform()
  c.globalCompositeOperation = 'overlay'
  for (const [d, alpha] of [
    [32, 0.275],
    [128, 0.224],
    [512, 0.17],
    [1024, 0.22],
  ]) {
    work.width = work.height = d
    const ctx = work.getContext('2d')!
    const layer = ctx.createImageData(d, d)
    for (let i = 0; i < layer.data.length; i += 4) {
      const v = r() * 252
      layer.data[i] = layer.data[i + 1] = layer.data[i + 2] = v
      layer.data[i + 3] = 255
    }
    ctx.putImageData(layer, 0, 0)
    c.globalAlpha = alpha
    c.drawImage(work, 0, 0, size, size)
  }
  c.restore()
}

function paving(c: Brush, zone: number, r: () => number) {
  c.fillStyle = ['#111818', '#1c2e22', '#1b1718'][zone]
  c.fillRect(-24, -24, 48, 48)
  const span = zone === 1 ? 1 : 2
  const h = zone === 1 ? 0.59 : zone === 0 ? 1.49 : 2
  for (let j = -Math.ceil(24 / h); j <= 24 / h; j++) {
    for (let i = -24 / span - 1; i < 24 / span; i++) {
      const x = i * span + (zone === 2 ? 0 : (j % 2) * span * 0.5)
      const z = j * h,
        sep = zone === 1 ? 0.04 : 0.015
      const v = zone === 1 ? r() * 10 : r() * 6
      c.fillStyle =
        zone === 1
          ? 'hsl(91 12% ' + (20 + v) + '%)'
          : zone === 0
            ? 'hsl(192 12% ' + (17 + v) + '%)'
            : 'hsl(18 12% ' + (16 + v) + '%)'
      c.beginPath()
      c.roundRect(x + sep, z + sep, span - 2 * sep, h - 2 * sep, zone === 1 ? 0.12 : 0.055)
      c.fill()
      path(
        c,
        [
          [x + 0.03, z + h - 0.09],
          [x + 0.03, z + 0.04],
          [x + span - 0.05, z + 0.04],
        ],
        0.025,
        '#fff8d826',
      )
      path(
        c,
        [
          [x + 0.03, z + h - 0.04],
          [x + span - 0.04, z + h - 0.04],
          [x + span - 0.04, z + 0.05],
        ],
        0.05,
        '#090e134a',
      )
      if (zone === 2) {
        for (const a of [0.14, span - 0.14])
          for (const b of [0.14, h - 0.14]) ring(c, x + a, z + b, 0.042, 0.037, '#21181a')
        if ((i + j) % 5 === 0)
          for (let k = 0; k < 8; k++) {
            path(
              c,
              [
                [x + 0.3, z + 0.35 + k * 0.18],
                [x + 1.7, z + 0.35 + k * 0.18],
              ],
              0.096,
              '#201a1a',
            )
            path(
              c,
              [
                [x + 0.3, z + 0.4 + k * 0.18],
                [x + 1.7, z + 0.4 + k * 0.18],
              ],
              0.02,
              '#7d6955',
            )
          }
      } else if (r() < 0.24) {
        const a = 0.45 + r() * 0.43
        path(
          c,
          [
            [x, z + 0.35],
            [x + 0.21, z + a * 0.51],
            [x + 0.32, z + a * 0.66],
            [x + 0.54, z + a * 0.75],
          ],
          0.018,
          '#10161982',
        )
      }
    }
  }
  if (zone === 1) {
    for (let i = 0; i < 410; i++) {
      const x = r() * 48 - 24,
        z = r() * 48 - 24
      if (Math.abs(x) < 3 || Math.abs(z) < 2) continue
      pool(c, x, z, r() * 5 + 1, r() * 4 + 1, r() < 0.7 ? '39,67,42' : '63,79,41', 0.82)
    }
    for (let k = 0; k < 1350; k++) {
      const x = r() * 48 - 24,
        z = r() * 48 - 24
      if (Math.abs(x) < 3 || Math.abs(z) < 2) continue
      for (let j = 0; j < 14; j++) {
        c.fillStyle = r() < 0.6 ? '#9eb56430' : '#14271568'
        c.fillRect(x + r() * 0.8, z + r() * 0.6, r() * 0.18, r() * 0.095)
      }
    }
  }
}

function hallFloor(c: Brush) {
  const r = seed(824)
  c.fillStyle = '#8dae4c'
  c.fillRect(-24, -24, 48, 48)
  for (let k = 0; k < 650; k++)
    pool(
      c,
      r() * 48 - 24,
      r() * 48 - 24,
      0.4 + r() * 2,
      0.3 + r() * 1.5,
      k % 3 ? '64,107,45' : '235,228,89',
      0.45,
    )
  for (let j = 0; j < 13000; j++) {
    const x = r() * 48 - 24,
      z = r() * 48 - 24
    c.fillStyle = ['#b0c75e', '#527732', '#83a03e', '#ffffb3', '#609145'][j % 5]
    c.fillRect(x, z, 0.026 + r() * 0.03, 0.037 + r() * 0.046)
  }
  // The four cart tracks meet at the circular paving in front of the museum.
  function street(x: number, z: number) {
    return Math.min(
      Math.abs(x) - 2.05,
      Math.abs(z - 4) - 1.58,
      Math.hypot(x, z - 3.6) - 4.9,
      Math.abs(z + 0.1) - 1.6,
      Math.abs(z - 12.7) - 1.35,
      Math.abs(z + 6.6) - 1.21,
      Math.abs(Math.abs(x) - 14) - 1.35,
    )
  }
  for (let j = -52; j <= 52; j++) {
    const z = j * 0.46
    for (let x = -24 + r() * 0.57; x < 24;) {
      const w = 0.51 + r() * 0.51,
        h = 0.42 + r() * 0.04,
        dist = street(x + w / 2, z)
      if (dist < 0.75 * r()) {
        c.fillStyle = '#897854'
        c.beginPath()
        c.roundRect(x, z, w, h, 0.097)
        c.fill()
        c.fillStyle = ['#d7c298', '#d1bc97', '#c8b28a', '#b4a580', '#c3b697', '#decda8', '#cfb891'][
          Math.floor(r() * 7)
        ]
        c.beginPath()
        c.roundRect(x + 0.019, z + 0.01, w - 0.042, h - 0.044, 0.079)
        c.fill()
        c.fillStyle = '#fff7d549'
        c.fillRect(x + 0.09, z + 0.028, w - 0.19, 0.023)
      }
      x += w
    }
  }
  c.save()
  c.translate(0, 3.7)
  for (const radius of [4.45, 3.96, 1.36]) {
    ring(c, 0, 0, radius, 0.45, '#806044')
    const count = Math.round(radius * 9)
    for (let i = 0; i < count; i++) {
      const a = (tau * i) / count
      c.strokeStyle = i % 3 === 0 ? '#d4a05a' : radius < 4 ? '#a5744b' : '#ece0bc'
      c.lineWidth = 0.374
      c.beginPath()
      c.arc(0, 0, radius, a + 0.006, a + tau / count - 0.006)
      c.stroke()
    }
  }
  for (let i = 0; i < 8; i++) {
    c.rotate(Math.PI / 4)
    c.fillStyle = '#99724f'
    c.beginPath()
    c.moveTo(-0.36, 1.58)
    c.lineTo(0, i % 2 ? 2.73 : 3.68)
    c.lineTo(0.36, 1.58)
    c.closePath()
    c.fill()
    c.fillStyle = '#f3d892'
    c.beginPath()
    c.moveTo(0, 1.62)
    c.lineTo(0, i % 2 ? 2.65 : 3.56)
    c.lineTo(0.32, 1.62)
    c.closePath()
    c.fill()
  }
  c.restore()
  for (const [x, z] of stalls) {
    c.fillStyle = '#482c2245'
    c.fillRect(x - 2.31, z - 4.63, 5.95, 6.5)
    pool(c, x, z, 4.3, 3.6, '52,40,25', 0.83)
  }
  for (const sign of [-1, 1]) {
    for (const [x, z, h] of gardenTrees)
      pool(c, x * sign + 1.6, z - 0.84, h * 0.92, h * 0.67, '32,53,36', 0.69)
    for (const z of beds) pool(c, sign * 8 + 0.23, z - 0.03, 2.47, 0.88, '56,40,14', 0.78)
    pool(c, sign * 4.2, -7.6, 4.2, 3.4, '44,52,21', 0.83)
    for (const z of [-6, 3, 8, 14])
      for (let i = 0; i < 70; i++) {
        const x = sign * (10 + r() * 3),
          y = z + r() * 3 - 2.8
        c.fillStyle = '#2b491828'
        c.beginPath()
        c.arc(x, y, r() * 0.56, 0, tau)
        c.fill()
      }
  }
  pool(c, 0, -8, 8, 3, '48,33,24', 0.68)
}

function foundryFloor(c: Brush) {
  for (const x of [-9, 9]) {
    c.fillStyle = '#0e1114'
    c.fillRect(x - 0.9, -24, 1.8, 48)
    c.fillStyle = '#bb4414'
    c.fillRect(x - 0.55, -24, 1.1, 48)
    for (let z = -24; z < 24; z += 0.3) {
      c.fillStyle = '#342b26'
      c.fillRect(x - 0.76, z, 1.52, 0.21)
      c.fillStyle = '#ad6941'
      c.fillRect(x - 0.76, z, 1.52, 0.036)
      path(
        c,
        [
          [x - 1.05, z],
          [x - 1.46, z + 0.17],
        ],
        0.133,
        '#d89833',
      )
    }
    for (let z = -24; z < 24; z += 2) pool(c, x, z, 3, 2, '242,69,9', 0.3, true)
  }
  for (const x of [-16, -4, 4, 16]) {
    path(
      c,
      [
        [x, -24],
        [x, 24],
      ],
      0.12,
      '#ba8d46',
    )
    path(
      c,
      [
        [x + 0.2, -24],
        [x + 0.2, 24],
      ],
      0.041,
      '#996f30',
    )
  }
  inlay(c, 0, 2, 3.38, '#b76c3c')
  for (const side of [-1, 1])
    for (const z of [-9, 7]) {
      pool(c, 6.2 * side, z, 2.2, 1.45, '0,0,0', 0.96)
      pool(c, 6.2 * side, z, 3, 2, '238,78,9', 0.34, true)
    }
}

function swampFloor(c: Brush, r: () => number) {
  c.fillStyle = '#193236'
  c.fillRect(-24, -24, 48, 48)
  for (let i = 0; i < 180; i++)
    pool(c, r() * 48 - 24, r() * 48 - 24, 2 + r() * 5, 1 + r() * 4, r() < 0.5 ? '18,26,26' : '47,75,56', 0.95)
  for (let i = 0; i < 9800; i++) {
    const x = r() * 48 - 24,
      z = r() * 48 - 24
    c.fillStyle = r() < 0.6 ? '#8ec7cf2f' : '#0100021a'
    c.fillRect(x, z, r() * 0.74, 0.01 + r() * 0.04)
    if (i % 50 === 0) {
      ring(c, x, z, r() * 0.43, 0.024, '#82cfd340')
      for (let j = 0; j < 11; j++) {
        c.fillStyle = j % 2 ? '#577248' : '#495b39'
        c.beginPath()
        c.arc(x + r(), z + r(), r() * 0.21, 0.87, tau)
        c.fill()
      }
    }
  }
  function walk(x: number, z: number, length: number, w: number, yaw: number) {
    c.save()
    c.translate(x, z)
    c.rotate(yaw)
    c.fillStyle = '#101b1c'
    c.fillRect(-w / 2, -length / 2, w, length)
    for (let i = -length / 2; i < length / 2; i += 0.5) {
      c.fillStyle = 'hsl(35 18% ' + (18 + r() * 9) + '%)'
      c.fillRect(-w / 2 - r() * 0.2, i, w + r() * 0.42, 0.46)
      c.fillStyle = '#c7b08949'
      c.fillRect(-w / 2, i, w, 0.025)
      for (let j = 0; j < 8; j++) {
        c.fillStyle = r() > 0.4 ? '#150f192d' : '#bdac9024'
        c.fillRect(-w / 2 + r() * w * 0.75, i + r() * 0.4, w * r() * 0.25, 0.025)
      }
      for (const side of [-1, 1]) ring(c, side * (w / 2 - 0.23), i + 0.2, 0.04, 0.035, '#191916')
    }
    c.restore()
  }
  walk(-3, 1, 2.2, 3, 0)
  walk(-3, -2.5, 7, 1.28, 0)
  walk(0, -6, 48, 2.2, tau / 4)
  walk(0, 9, 48, 2.2, tau / 4)
  walk(0, 0, 48, 3.8, 0)
  for (const s of [-1, 1]) {
    walk(0, s * 15, 6, 6.25, 0)
    const blue = s < 0
    inlay(c, 0, s * 15, 2.7, blue ? '#479ebe' : '#d1a560')
    pool(c, 0, s * 15, 4, 4, blue ? '4,115,255' : '255,148,49', 0.4, true)
  }
}

// Match the terrain and stone tracks at both ends of every shared boundary.
function trails(c: Brush, zone: number) {
  if (!land(zone)) return
  const r = seed(3000 + zone)
  for (const edge of borders[zone]) {
    c.save()
    c.translate(edge.x, edge.z)
    c.rotate(Math.atan2(edge.dz, edge.dx))
    const fade = c.createLinearGradient(-3.6, 0, 0, 0)
    fade.addColorStop(0, '#71824a00')
    fade.addColorStop(1, '#829653')
    c.fillStyle = fade
    c.fillRect(-3.6, -30, 4, 60)
    const track = c.createLinearGradient(-14, 0, 0, 0)
    track.addColorStop(0, '#d5ad6700')
    track.addColorStop(0.63, '#b6935e')
    track.addColorStop(1, '#cca875')
    c.fillStyle = track
    for (let i = 0; i < 20; i++) {
      const w = 2.11 - i * 0.054
      c.globalAlpha = 0.18
      c.beginPath()
      for (let s = 0; s < 2; s++)
        for (let j = 0; j <= 48; j++) {
          const x = (s ? -j : j - 48) * 0.296
          const bend = Math.sin(x * 0.77) * 0.18
          c.lineTo(x, bend + (s ? -1 : 1) * (w + r() * 0.29))
        }
      c.closePath()
      c.fill()
    }
    c.globalAlpha = 1
    for (let i = 0; i < 470; i++) {
      const x = -r() * 13,
        y = (r() - 0.5) * 4.6
      c.globalAlpha = (1 + x / 13) * 0.86
      c.fillStyle = Math.abs(y) > 1.69 ? (i % 2 ? '#a2b756' : '#637c35') : i % 3 ? '#ead3a4' : '#8a7150'
      c.fillRect(x, y, r() * 0.24 + 0.045, r() * 0.102 + 0.025)
    }
    c.restore()
  }
}
export function mapTexture(zone: number, size = 2048) {
  const r = seed(628 + zone)
  return paint(size, (c) => {
    c.translate(size / 2, size / 2)
    c.scale(size / 48, size / 48)
    if (zone === 0) {
      hallFloor(c)
      trails(c, zone)
      weather(c, size, r)
      return
    }
    if (zone < 3) paving(c, zone, r)
    if (zone > 3) expeditionFloor(c, zone, r)

    if (zone === 1) inlay(c, 0, 2, 4.8, '#a09353')
    if (zone === 2) foundryFloor(c)
    if (zone === 3) swampFloor(c, r)
    if (zone < 4)
      for (const s of [-1, 1]) {
        for (let z = -18; z <= 18; z += 6) {
          pool(c, 22 * s, z, 6, 7, '0,4,9', 0.9)
          pool(c, 19 * s, z, 4, 3, zone === 3 ? '12,80,150' : '230,123,31', 0.6, true)
          pool(c, z, 22 * s, 7, 5, '0,3,7', 0.8)
        }
        for (const z of [-7.8, 3, 12]) {
          const x = s * (zone === 0 ? 7.9 : 12)
          pool(c, x, z, 2.5, 1.7, '0,0,0', 0.95)
          pool(c, x, z + 0.58, 4, 3, zone === 3 ? '30,87,181' : '247,146,48', 0.51, true)
          if (zone === 0)
            for (let i = 0; i < 140; i++) {
              const pos = r() * 3.5
              c.fillStyle = '#f8b35936'
              c.fillRect(x + (r() - 0.5) * (0.3 + pos * 0.2), z + pos, r() * 0.33, 0.03)
            }
        }
      }
    // Fade out to the moat beyond the low retaining wall.
    for (let i = 0; i < 4; i++) {
      c.rotate(tau / 4)
      const shade = c.createLinearGradient(0, 20.3, 0, 24)
      shade.addColorStop(0, '#02050500')
      shade.addColorStop(0.45, '#02050556')
      shade.addColorStop(1, '#020505f5')
      c.fillStyle = shade
      c.fillRect(-24, 20.3, 48, 3.72)
    }
    trails(c, zone)
    weather(c, size, r)
  })
}
function floor(zone: number, open: boolean) {
  const map = mapTexture(zone, open && zone ? 1024 : 2048)
  const size = open ? 42.005 : 48
  if (open && map) {
    map.repeat.setScalar(size / 48)
    map.offset.setScalar((1 - size / 48) / 2)
  }
  const geometry = new T.PlaneGeometry(size, size)
  geometry.rotateX(-Math.PI / 2)
  const mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ map }))
  mesh.name = 'ground'
  return mesh
}

// Bake static transforms, vertex tints and material classes instead of creating a draw per bolt.
class Batch {
  position: number[] = []
  normal: number[] = []
  color: number[] = []
  uv: number[] = []
  index: number[] = []
  private p = new T.Vector3()
  private n = new T.Vector3()
  private matrix = new T.Matrix4()
  private nmat = new T.Matrix3()
  private tint = new T.Color()
  trim?: (x: number, z: number) => boolean
  constructor(readonly lit = false) {}
  add(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
    q = new T.Quaternion(),
  ) {
    if (this.trim?.(x, z)) return
    const { position, normal, uv } = g.attributes
    const offset = this.position.length / 3
    this.matrix.compose(pc.set(x, y, z), q, new T.Vector3(w, h, d))
    this.nmat.getNormalMatrix(this.matrix)
    const a = this.tint.setHex(col)
    for (let i = 0; i < position.count; i++) {
      const p = this.p.fromBufferAttribute(position, i).applyMatrix4(this.matrix)
      const n = this.n.fromBufferAttribute(normal, i).applyMatrix3(this.nmat).normalize()
      const shade = this.lit ? 0.61 + 0.38 * Math.min(1, p.y * 0.94) + 0.08 * n.y : 1
      this.position.push(p.x, p.y, p.z)
      this.color.push(a.r * shade, a.g * shade, a.b * shade)
      this.normal.push(n.x, n.y, n.z)
      if (this.lit) this.uv.push((p.x + p.z * 0.62) / 2, (p.y + p.z * 0.57) / 2)
      else this.uv.push(uv.getX(i), uv.getY(i))
    }
    const index = g.index
    for (let i = 0; i < (index?.count ?? position.count); i++)
      this.index.push((index ? index.getX(i) : i) + offset)
  }
  finish(group: T.Group, material: T.Material) {
    if (!this.index.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normal, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.index)
    group.add(new T.Mesh(g, material))
  }
}

const cube = new T.BoxGeometry(),
  barrel = new T.CylinderGeometry(1, 1, 1, 10)
const wedge = new T.CylinderGeometry(0.1, 1, 1, 6),
  orb = new T.IcosahedronGeometry(1)
const panel = new T.PlaneGeometry()
const euler = (x = 0, y = 0, z = 0) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z))
const face = euler(-0.71)

class Stage {
  layer = new T.Group()
  body = new Batch(true)
  hot = new Batch()
  halo = new Batch()
  glass = new Batch()
  rand: () => number
  constructor(
    readonly zone: number,
    readonly open = false,
  ) {
    this.rand = seed(314 + zone)
    this.layer.add(floor(zone, open))
    if (open)
      for (const batch of [this.body, this.glass, this.hot, this.halo])
        batch.trim = (x, z) =>
          borders[zone].some((e) => {
            const d = x * e.dx + z * e.dz
            if (!zone) return d > 21.55
            return d > 18.75 || (d > 13 && Math.abs(e.dx ? z - 4 : x - 6) < 2.5)
          })
    // One unlit vault below all four boundaries is visible at wide zoom.
    const spill = paint(256, (c) => {
      c.fillStyle = ['#88a965', '#112018', '#271816', '#0c1921'][zone] ?? cssColor(environmentTint(zone))
      c.fillRect(0, 0, 256, 256)
      const r = seed(504)
      for (let i = 0; i < 380; i++) pool(c, r() * 256, r() * 256, r() * 14, r() * 14, '0,0,0', 0.93)
    })
    const backdrop = new T.Mesh(new T.PlaneGeometry(136, 136), new T.MeshBasicMaterial({ map: spill }))
    backdrop.name = 'spill'
    backdrop.rotation.x = -Math.PI / 2
    backdrop.position.y = -2.1
    this.layer.add(backdrop)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: number, angle = 0) {
    this.body.add(cube, x, y, z, w, h, d, col, euler(0, angle))
  }
  round(x: number, y: number, z: number, w: number, h: number, d: number, r: number, col: number) {
    this.body.add(new RoundedBoxGeometry(w, h, d, 2, r), x, y, z, 1, 1, 1, col)
  }
  post(x: number, y: number, z: number, r: number, h: number, col: number) {
    this.body.add(barrel, x, y, z, r, h, r, col)
  }
  ray(a: Pt, b: Pt, r: number, col: number, shape: T.BufferGeometry = barrel) {
    const v = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const size = v.length()
    this.body.add(
      shape,
      a[0] + v.x / 2,
      a[1] + v.y / 2,
      a[2] + v.z / 2,
      r,
      size,
      r,
      col,
      new T.Quaternion().setFromUnitVectors(up, v.normalize()),
    )
  }
  wire(points: Pt[], r: number, col: number) {
    const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    this.body.add(new T.TubeGeometry(line, 16, r, 5, false), 0, 0, 0, 1, 1, 1, col)
  }
  glow(x: number, y: number, z: number, w: number, h: number, col: number) {
    if (!this.zone) return
    this.halo.add(panel, x, y, z, w, h, 1, col, face)
  }
  lamp(x: number, z: number, y = 0, h = 1.15, blue = false) {
    const r = 0.19 * h
    const l = y + h
    this.post(x, y + 0.09, z, 0.31, 0.18, iron)
    this.post(x, y + 0.2, z, 0.22, 0.05, gold)
    this.post(x, y + h * 0.45, z, 0.087, h * 0.85, iron)
    this.post(x, l, z, r * 1.12, 0.13, gold)
    this.hot.add(barrel, x, l + r * 1.7, z, r * 0.8, r * 2.8, r * 0.8, blue ? 0xb1ffff : 0xffeba0)
    this.post(x, l + r * 3.1, z, r * 1.17, 0.1, iron)
    this.body.add(wedge, x, l + r * 3.88, z, r * 1.33, r * 1.5, r * 1.33, gold)
    for (let i = 0; i < 4; i++)
      this.post(
        x + Math.sin((i * tau) / 4 + 0.78) * r * 0.85,
        l + r * 1.6,
        z + Math.cos((i * tau) / 4 + 0.78) * r * 0.85,
        0.028,
        r * 3,
        iron,
      )
    this.glow(x, l + r * 1.7, z + r, r * 18, r * 20, blue ? 0x3ecaff : 0xff9e29)
    this.glow(x, l + r * 1.8, z + r, r * 5, r * 10, blue ? 0x88efff : 0xffbd54)
  }
  finish() {
    const grain = paint(256, (c) => {
      const img = c.createImageData(256, 256)
      for (let i = 0; i < img.data.length; i += 4) {
        const v = 235 + this.rand() * 30
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v
        img.data[i + 3] = 255
      }
      c.putImageData(img, 0, 0)
      for (let i = 0; i < 520; i++) {
        const x = this.rand() * 256,
          z = this.rand() * 256
        c.fillStyle = i % 3 ? '#503c2040' : '#201d1552'
        c.fillRect(x, z, this.rand() * 1.5, this.rand() * 6)
      }
    })
    if (grain) grain.wrapS = grain.wrapT = T.RepeatWrapping
    this.body.finish(this.layer, new T.MeshLambertMaterial({ vertexColors: true, map: grain }))
    this.hot.finish(this.layer, new T.MeshBasicMaterial({ vertexColors: true }))
    this.glass.finish(
      this.layer,
      new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.19, depthWrite: false }),
    )
    const bloom = paint(128, (c) => pool(c, 64, 64, 64, 64, '255,255,255', 0.64))
    this.halo.finish(
      this.layer,
      new T.MeshBasicMaterial({
        vertexColors: true,
        map: bloom,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    motes(this.layer, this.zone, this.rand)
    return this.layer
  }
}

function motes(layer: T.Group, zone: number, r: () => number) {
  const g = new T.BufferGeometry()
  const vertices = []
  for (let i = 0; i < 480; i++) vertices.push(r() * 45 - 22.5, r() * 5, r() * 45 - 22.5)
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  const material = new T.PointsMaterial({
    color: tints[zone][1],
    size: 0.055,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const dust = new T.Points(g, material)
  dust.raycast = () => {} // avoid selecting particles instead of the ground
  layer.add(dust)
  const animate = layer.userData.update
  layer.userData.update = (t: number) => {
    animate?.(t)
    dust.position.set(Math.sin(0.23 * t) * 0.45, 0.14 * Math.sin(0.49 * t), Math.cos(0.4 * t) * 0.32)
    material.opacity = 0.68 + 0.23 * Math.cos(t * 1.35)
  }
}

// Hand-set 5×7 glyphs keep the DOS prompt readable when the CRT covers only 90 pixels.
const phosphor: Record<string, number[]> = {
  O: [14, 17, 17, 17, 17, 17, 14],
  L: [16, 16, 16, 16, 16, 16, 31],
  D: [30, 17, 17, 17, 17, 17, 30],
  S: [15, 16, 16, 14, 1, 1, 30],
  C: [15, 16, 16, 16, 16, 16, 15],
  ':': [0, 6, 6, 0, 6, 6, 0],
  '\\': [16, 16, 8, 4, 2, 1, 1],
  '>': [16, 8, 4, 2, 4, 8, 16],
  _: [0, 0, 0, 0, 0, 0, 31],
}

function crtScreen(c: Brush, logo?: HTMLImageElement) {
  c.save()
  c.scale(1, 1024 / 635)
  c.fillStyle = '#020d0e'
  c.fillRect(0, 0, 1024, 635)
  pool(c, 695, 300, 640, 530, '0,147,79', 0.23, true)
  if (logo) {
    c.save()
    c.imageSmoothingEnabled = false
    c.filter = 'brightness(1.25) saturate(1.15)'
    c.drawImage(logo, 43, 82, 442, 470)
    c.restore()
  }
  function print(line: string, x: number, y: number, h: number) {
    c.beginPath()
    for (const letter of line) {
      phosphor[letter].forEach((row, j) => {
        for (let i = 0; i < 5; i++) if (row & (16 >> i)) c.rect(x + i * 13, y + j * h, 13, h)
      })
      x += 78
    }
    c.shadowBlur = 36
    c.shadowColor = '#09fe68'
    c.fillStyle = '#97ffac'
    c.fill()
    c.shadowBlur = 0
  }
  print('OLDDOS', 516, 148, 21)
  print('C:\\>_', 516, 357, 17)
  c.fillStyle = '#00110944'
  for (let y = 0; y < 635; y += 6) c.fillRect(0, y, 1024, 1.8)
  const light = c.createLinearGradient(0, 0, 204, 284)
  light.addColorStop(0, '#b2ffdf2e')
  light.addColorStop(1, '#c3ffe500')
  c.fillStyle = light
  c.fillRect(0, 0, 1024, 635)
  c.strokeStyle = '#63da8b2b'
  c.lineWidth = 4
  c.beginPath()
  c.roundRect(16, 15, 992, 605, 46)
  c.stroke()
  c.restore()
}

function exhibitLights(s: Stage) {
  // The glass windows stay dark until their corresponding display is restored.
  const lens = paint(64, (c) => {
    pool(c, 32, 32, 32, 28, '0,255,143', 0.87, true)
    c.fillStyle = '#bbffcf'
    c.fillRect(20, 25, 24, 14)
  })
  const bulbs = new T.InstancedMesh(
    new T.PlaneGeometry(0.49, 0.49),
    new T.MeshBasicMaterial({
      map: lens,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
    8,
  )
  bulbs.name = 'exhibit-lights'
  const matrix = new T.Matrix4()
  s.box(-0.22, 3.2, -8.13, 2.32, 0.264, 0.08, 0x584e38)
  for (let i = 0; i < 8; i++) {
    const x = -0.22 + (i - 3.5) * 0.284
    s.box(x, 3.2, -8.08, 0.238, 0.161, 0.027, 0x0b211f)
    bulbs.setMatrixAt(i, matrix.makeTranslation(x, 3.2, -8.053))
  }
  bulbs.computeBoundingSphere()
  bulbs.count = 0
  s.layer.add(bulbs)
  s.layer.userData.updateExhibits = (count: number) => {
    bulbs.count = Math.min(8, Math.max(0, count | 0))
  }
}

function terminal(s: Stage) {
  // The green scanline display is slightly bowed, recessed behind the rounded bezel.
  const map = paint(1024, crtScreen)
  if (map && typeof Image !== 'undefined') {
    const logo = new Image()
    logo.onload = () => {
      crtScreen(map.image.getContext('2d')!, logo)
      map.needsUpdate = true
    }
    map.addEventListener('dispose', () => {
      logo.onload = null
    })
    logo.src = '/olddos.png'
  }
  exhibitLights(s)
  const geom = new T.PlaneGeometry(4.44, 2.82, 32, 22)
  const pos = geom.attributes.position
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k),
      y = pos.getY(k)
    const xr = x / 2.22,
      yr = y / 1.41
    pos.setXYZ(k, x * (1 - 0.043 * yr ** 8), y * (1 - 0.055 * xr ** 8), 0.18 * (1 - xr * xr) * (1 - yr * yr))
  }
  const screen = new T.Mesh(geom, new T.MeshBasicMaterial({ map }))
  screen.name = 'olddos-crt'
  screen.position.set(0, 5.05, -7.99)
  s.layer.add(screen)
  s.glow(1, 5.25, -7.02, 5, 3, 0x185238)
  // Keep the halo in front of the convex glass to avoid a dark crescent.
  s.glow(1, 5.5, -7.15, 3.8, 2.14, 0x073814)

  // Organ-pipe sunburst and the machine's massive stepped plinth.
  for (let i = -10; i <= 10; i++) {
    const x = i * 0.54,
      y = 8.2 - 0.44 * Math.abs(i)
    s.box(x, y * 0.5, -12.2, 0.52, y, 0.4, i % 2 ? 0x444236 : 0x615035)
    s.box(x - 0.23, y * 0.5, -11.97, 0.044, y, 0.02, gold)
    s.hot.add(cube, x + 0.22, y * 0.5, -11.96, 0.023, y, 0.02, 0xffdf78)
    if (i % 4 === 0) s.glow(x, y - 0.35, -11.6, 3, 4, 0xff921e)
  }
  for (let i = 0; i < 7; i++) {
    const w = 10.2 - i * 0.25
    s.box(0, 0.099 + i * 0.192, -9.54 - i * 0.164, w, 0.198, 6.12 - i * 0.328, 0x383d40)
    s.box(0, 0.191 + i * 0.192, -6.47 - i * 0.328, w, 0.048, 0.057, i === 6 ? gold : 0x807567)
  }
  s.round(0, 2.09, -10.03, 6.15, 1.47, 4.04, 0.13, ivory)
  s.round(0, 4.82, -10.13, 5.4, 3.99, 3.98, 0.25, ivory)
  s.round(0, 5.05, -8.12, 4.73, 3.09, 0.23, 0.12, 0x403d31)
  for (let i = 0; i < 8; i++) s.box(-2, 1.63 + i * 0.134, -8, 1.84, 0.072, 0.05, iron)
  for (let i = 0; i < 2; i++) {
    const y = 1.97 + i * 0.46
    s.box(1.84, y, -7.995, 1.86, 0.43, 0.11, 0x75684e)
    s.box(1.84, y, -7.94, 1.77, 0.35, 0.07, ivory)
    s.box(1.84, y + 0.036, -7.89, 1.51, 0.087, 0.05, coal)
    s.box(2.45, y - 0.094, -7.876, 0.28, 0.104, 0.07, 0x615a4f)
    s.hot.add(cube, 1.16, y - 0.079, -7.887, 0.105, 0.053, 0.025, 0x64de85)
  }
  for (let i = 0; i < 4; i++) {
    const x = 1.16 + i * 0.31
    s.ray([x, 3.21, -8.17], [x, 3.21, -8.07], 0.117, iron)
    s.ray([x, 3.21, -8.07], [x, 3.21, -8.03], 0.087, ivory)
  }
  s.box(-1.86, 3.2, -8.13, 0.74, 0.21, 0.08, 0x584e38)
  s.box(-1.86, 3.2, -8.08, 0.66, 0.17, 0.04, gold)
  for (let i = 0; i < 17; i++) s.box(-2 + i * 0.249, 6.824, -10.86, 0.11, 0.033, 1.53, iron)
  for (let i = 0; i < 4; i++) {
    const z = -7.25 - i * 0.207
    s.box(0, 1.44 + 0.04 * i, z, 4.08, 0.16 + 0.08 * i, 0.217, 0x8e8269)
    for (let j = 0; j < 17; j++) {
      if (i === 0 && j >= 5 && j <= 11) continue
      s.box((j - 8) * 0.228, 1.572 + i * 0.082, z, 0.204, 0.09, 0.18, j % 10 === 0 ? 0x625c50 : ivory)
    }
  }
  s.box(0, 1.565, -7.25, 1.54, 0.09, 0.181, ivory)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      s.wire(
        [
          [sign * 2.5, 4.35, -10.5],
          [sign * 4, 1.8, -9],
          [sign * (4.74 + i * 0.33), 0.57, -7.05],
          [sign * (5 + i * 0.22), 0.08, -5.7],
          [sign * (7.9 + i * 0.32), 0.065, -5.12],
          [sign * 11, 0.053, -7.44],
        ],
        0.048 + i * 0.019,
        iron,
      )
      s.post(sign * 4.52, 0.55 + i * 0.364, -6.49 - i * 1.15, 0.044, 1, gold)
      s.post(sign * 4.52, 1.072 + i * 0.364, -6.49 - i * 1.15, 0.104, 0.16, gold)
    }
    s.wire(
      [
        [sign * 4.52, 1, -6.49],
        [sign * 4.52, 0.89, -7.05],
        [sign * 4.52, 1.4, -7.64],
        [sign * 4.52, 1.33, -8.24],
        [sign * 4.52, 1.8, -8.79],
      ],
      0.043,
      0x8a3034,
    )
    s.lamp(4.03 * sign, -9.55, 1.35, 1.86)
    floppyCase(s, sign * 6.17, -9.48, sign > 0)
  }
}

function floppyCase(s: Stage, x: number, z: number, blue: boolean) {
  s.box(x, 0.47, z, 1.73, 0.94, 1.66, stone)
  s.box(x, 0.07, z, 1.84, 0.14, 1.78, gold)
  s.box(x, 0.96, z, 1.86, 0.125, 1.78, gold)
  s.box(x, 3.64, z, 1.86, 0.135, 1.78, gold)
  s.glass.add(cube, x, 2.3, z, 1.63, 2.6, 1.64, blue ? 0x59e3ff : 0xffc572)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) s.post(x + i * 0.816, 2.33, z + j * 0.813, 0.034, 2.65, gold)
  s.hot.add(barrel, x, 1.07, z, 0.62, 0.07, 0.62, blue ? 0x5ffaff : 0xffcb63)
  s.glow(x, 1.84, z + 0.08, 3.72, 4.23, blue ? 0x18f7fc : 0xff9038)
  s.glow(x, 1.03, z, 4.1, 1.84, blue ? 0x74e5ff : 0xffd066)
  s.box(x, 2.3, z, 1.05, 1.05, 0.13, blue ? 0x2557a3 : 0x883828)
  s.box(x, 2.63, z + 0.08, 0.61, 0.37, 0.052, 0xb3b8be)
  s.box(x + 0.1, 2.64, z + 0.113, 0.154, 0.264, 0.021, iron)
  s.box(x, 2.087, z + 0.078, 0.81, 0.48, 0.027, ivory)
  for (let i = 0; i < 3; i++) s.box(x, 2.17 - i * 0.101, z + 0.097, 0.58, 0.017, 0.012, 0x615950)
}

function computer(s: Stage, x: number, z: number) {
  s.box(x, 0.84, z, 2.42, 0.13, 1.6, 0x583f30)
  for (const a of [-0.95, 0.95]) s.box(x + a, 0.4, z, 0.17, 0.8, 1.27, iron)
  s.box(x, 1.07, z, 1.21, 0.33, 0.94, ivory)
  s.box(x + 0.26, 1.09, z + 0.48, 0.47, 0.066, 0.046, coal)
  for (let i = 0; i < 3; i++) s.box(x - 0.32, 1.15 - i * 0.073, z + 0.47, 0.44, 0.03, 0.053, coal)
  s.box(x, 1.72, z, 1.14, 0.94, 0.95, ivory)
  s.box(x, 1.76, z + 0.49, 1, 0.72, 0.03, 0x383a34)
  s.box(x, 1.76, z + 0.51, 0.94, 0.642, 0.03, 0x112723)
  s.hot.add(cube, x - 0.31, 1.92, z + 0.534, 0.148, 0.04, 0.02, 0x7bff9f)
  s.box(x, 0.986, z + 0.64, 1.34, 0.1, 0.32, ivory)
  for (let i = 0; i < 11; i++) s.box(x + 0.11 * i - 0.56, 1.052, z + 0.65, 0.094, 0.041, 0.25, 0x928871)
  s.glow(x, 1.86, z + 0.61, 1.58, 1.2, 0x35a486)
}

function bazaar(s: Stage) {
  for (const [x, z] of stalls) {
    const market = x < 0,
      cloth = market ? 0x953e37 : 0x17676c,
      trim = market ? 0xe5ac66 : 0x86b99e
    // Warm timber frames, brass-edged shutters and a striped canvas canopy.
    s.box(x, 0.17, z, 4.52, 0.34, 2.8, stone)
    s.box(x, 1.46, z - 0.83, 4.23, 2.55, 1.16, 0x583628)
    for (let j = -3; j <= 3; j++) {
      s.box(x + j * 0.56, 1.64, z - 0.19, 0.5, 1.32, 0.1, iron)
      if (j % 3 !== 0)
        s.hot.add(cube, x + j * 0.56, 1.67, z - 0.12, 0.39, 1.07, 0.06, market ? 0xffbc62 : 0x89decb)
      s.box(x + j * 0.56, 1.67, z - 0.06, 0.033, 1.23, 0.05, copper)
    }
    for (let h = 1.3; h < 2.2; h += 0.38) s.box(x, h, z - 0.02, 4, 0.044, 0.07, iron)
    for (const side of [-1, 1]) {
      s.box(x + side * 2, 1.55, z + 0.98, 0.16, 2.82, 0.16, 0x663a26)
      for (const h of [0.38, 2.18, 2.55]) s.box(x + side * 2, h, z + 0.98, 0.23, 0.12, 0.23, gold)
      s.lamp(x + side * 1.93, z + 1.18, 0.35, 0.86, !market)
    }
    s.box(x, 0.77, z + 0.92, 3.62, 0.99, 0.65, 0x654331)
    s.box(x, 1.29, z + 0.92, 3.88, 0.14, 0.86, 0xb47b4d)
    for (let j = -5; j <= 5; j++) {
      s.box(x + j * 0.318, 0.77, z + 1.28, 0.28, 0.75, 0.045, j % 2 ? 0x52382b : 0x815233)
      const top = 1.53 + (j % 3) * 0.04
      s.post(x + j * 0.302, top, z + 0.94, 0.111, 0.31, market ? 0x94302a : iron)
      s.post(x + j * 0.302, top + 0.16, z + 0.94, 0.078, 0.085, gold)
      s.hot.add(barrel, x + j * 0.302, top, z + 0.94, 0.115, 0.049, 0.115, market ? 0xff6938 : 0x86e6d7)
      const stripe = j % 2 ? cloth : trim
      s.body.add(cube, x + j * 0.417, 2.87, z + 0.19, 0.421, 0.13, 3.51, stripe, euler(0.29))
      s.box(x + j * 0.417, 2.24, z + 1.85, 0.418, 0.32, 0.108, stripe)
      s.box(x + j * 0.417, 2.08, z + 1.85, 0.418, 0.048, 0.114, gold)
    }
    s.box(x, 3.43, z - 1.5, 4.8, 0.18, 0.18, gold)
    s.box(x, 2.63, z + 1.105, 4.65, 0.15, 0.14, iron)
    s.glow(x, 1.57, z + 0.3, 5, 3, market ? 0xff952e : 0x45fff0)
  }
}

function cottage(s: Stage, x: number, z: number, w: number, h: number, roof: number) {
  const wood = 0x784328,
    beam = 0x502e24,
    wall = 0xffe2ae
  const half = w * 0.5,
    peak = h + w * 0.39
  s.box(x, h / 2, z - 1.6, w, h, 3.2, wall)
  for (const y of [0.27, h * 0.56, h - 0.07]) s.box(x, y, z, w + 0.22, 0.19, 0.23, beam)
  for (let k = -2; k <= 2; k++) s.box(x + half * k * 0.485, h * 0.5, z, 0.175, h, 0.28, wood)
  for (const a of [-1, 1]) {
    const wx = x + a * w * 0.243
    s.box(wx, h * 0.758, z + 0.1, w * 0.2, h * 0.283, 0.12, wood)
    s.box(wx, h * 0.758, z + 0.174, w * 0.163, h * 0.246, 0.058, 0x45606a)
    s.box(wx, h * 0.758, z + 0.234, 0.082, h * 0.258, 0.086, wood)
    s.box(wx, h * 0.753, z + 0.234, w * 0.16, 0.086, 0.08, wood)
    s.box(wx, h * 0.614, z + 0.17, w * 0.234, 0.13, 0.47, beam)
    for (const j of [-1, 1]) {
      s.box(wx + j * 0.118 * w, h * 0.755, z + 0.19, w * 0.062, h * 0.27, 0.1, 0x43605b)
    }
    for (let i = -3; i <= 3; i++)
      s.body.add(
        orb,
        wx + i * 0.165,
        h * 0.636 + s.rand() * 0.1,
        z + 0.35,
        0.126,
        0.13,
        0.127,
        i % 2 ? 0xb23730 : 0x679643,
      )
    s.ray(
      [x + a * half * 0.92, h * 0.57, z + 0.17],
      [x + a * half * 0.64, h * 0.97, z + 0.17],
      0.074,
      wood,
      cube,
    )
  }
  for (let k = 0; k < 17; k++) {
    const y = h + (w * 0.39 * k) / 17
    s.box(x, y, z - 1.59, w * (1 - k / 17), w * 0.041, 3.16, wall)
  }
  s.box(x, (peak + h) * 0.5, z, 0.18, peak - h, 0.27, beam)
  for (const a of [-1, 1]) {
    const end = x + a * (half + 0.43)
    s.ray([x, peak + 0.1, z + 0.36], [end, h - 0.24, z + 0.36], 0.22, beam, cube)
    s.ray([x, h + 0.03, z + 0.12], [x + a * w * 0.223, h + w * 0.2, z + 0.12], 0.13, wood, cube)
    for (let j = 0; j < 9; j++) {
      const t = (j + 0.5) / 9
      const px = x + (end - x) * t,
        y = peak + 0.17 - (peak - h + 0.34) * t
      s.body.add(
        cube,
        px,
        y,
        z - 1.5,
        w * 0.099,
        0.172,
        4.36,
        roof + (j % 3) * 0x060504,
        euler(0, 0, -a * 0.665),
      )
      for (let tile = 0; tile < 10; tile++) {
        s.body.add(
          cube,
          px,
          y + 0.09,
          z + 0.459 - 0.434 * tile,
          w * 0.094,
          0.06,
          0.423,
          roof + ((tile * 13 + j * 7) % 5) * 0x060503,
          euler(0, 0, -a * 0.665),
        )
      }
      s.body.add(cube, px, y, z + 0.686, w * 0.098, 0.167, 0.096, wood, euler(0, 0, -a * 0.665))
    }
  }
  s.box(x, peak + 0.245, z - 1.56, 0.28, 0.31, 4.53, 0x71372a)
  s.box(x + half * 0.52, peak - 0.18, z - 2.31, 0.64, 2.25, 0.67, 0xd8b183)
  s.box(x + half * 0.52, peak + 0.95, z - 2.31, 0.79, 0.22, 0.82, 0x954a36)
}
function orchard(s: Stage, x: number, z: number, h: number) {
  const r = s.rand
  s.ray([x, 0, z], [x + 0.13, h * 0.83, z], 0.193, 0x714325)
  for (let k = 0; k < 7; k++) {
    const a = k * 2.399,
      dx = Math.sin(a),
      dz = Math.cos(a)
    s.ray([x, h * 0.38, z], [x + dx * 1.19, h * 0.75, z + dz * 1.22], 0.085, 0x80462a)
    for (let j = 0; j < 4; j++) {
      const height = h * (0.74 + j * 0.103),
        m = 1.42 - j * 0.282
      s.body.add(
        orb,
        x + dx * m + r() * 0.31,
        height,
        z + dz * m,
        1 + r() * 0.47,
        0.91 + r() * 0.59,
        1 + r() * 0.56,
        [0x457532, 0x70a23e, 0x92b94c, 0xb0cb57][j],
        euler(r(), a),
      )
    }
  }
}
function flowers(s: Stage, x: number, z: number, w: number) {
  s.box(x, 0.2, z, w, 0.39, 0.72, 0xa86539)
  for (const h of [0.09, 0.35]) s.box(x, h, z, w + 0.07, 0.06, 0.78, 0x613925)
  for (let j = 0; j < Math.ceil(w * 9); j++) {
    const px = x + (s.rand() - 0.5) * (w - 0.22),
      pz = z + (s.rand() - 0.5) * 0.48,
      y = 0.51 + s.rand() * 0.26
    s.body.add(orb, px, y - 0.12, pz, 0.185, 0.19, 0.163, j % 2 ? 0x54853b : 0x81aa36)
    s.body.add(orb, px, y + 0.028, pz, 0.096, 0.105, 0.111, [0xffd447, 0xfff1c5, 0xe64a45, 0xbb77ca][j % 4])
  }
}
function gallery(s: Stage) {
  // Shrink the original CRT display into the open entrance of the guildhall.
  terminal(s)
  for (const batch of [s.body, s.hot, s.halo, s.glass]) {
    const v = batch.position
    for (let k = 0; k < v.length; k += 3) {
      v[k] *= 0.57
      v[k + 1] *= 0.57
      v[k + 2] = v[k + 2] * 0.57 - 2.82
    }
  }
  for (const mesh of s.layer.children)
    if (['olddos-crt', 'exhibit-lights'].includes(mesh.name)) {
      mesh.scale.multiplyScalar(0.57)
      mesh.position.multiplyScalar(0.57)
      mesh.position.z -= 2.82
    }
  cottage(s, 0, -9.95, 9.42, 5.38, 0xa64529)
  bazaar(s)
  for (const [x, z] of stalls) {
    cottage(s, x, z - 1.2, 4.59, 4.9, x < 0 ? 0xbc5131 : 0x3d7280)
    flowers(s, x - 1.59, z + 1.98, 1.37)
    flowers(s, x + 1.67, z + 1.98, 1.23)
  }
  for (const a of [-1, 1]) {
    orchard(s, a * 4.48, -8.04, 3.88)
    flowers(s, a * 3.77, -6.65, 2.48)
    for (const [x, z, h] of gardenTrees) orchard(s, a * x, z, h)
    if (!s.open || a < 0) for (let i = 0; i < 8; i++) orchard(s, a * 23, -20 + i * 5.7, 4 + s.rand() * 3)
    for (let i = 0; i < 3; i++)
      cottage(s, a * (4 + i * 7), -21.6, 6.8, 4.5 + s.rand() * 2, i === 1 ? 0x3e6b85 : 0xaa4627)
    for (const z of beds) {
      flowers(s, a * 8, z, 2.7)
      for (const x of [6.65, 9.36]) s.post(a * x, 0.4, z, 0.079, 0.8, 0x7a4a21)
    }
    const banner = (t: number): Pt => [a * (3.6 + 6 * t), 4.67 - 1.39 * Math.sin(Math.PI * t), -5.5 + 2.1 * t]
    s.wire([banner(0), banner(0.5), banner(1)], 0.024, 0x643e20)
    for (let j = 0; j < 10; j++) {
      const [x, y, z] = banner((j + 0.5) / 10)
      s.body.add(
        wedge,
        x,
        y - 0.27,
        z,
        0.273,
        0.61,
        0.058,
        [0xb9262d, 0xffcd5e, 0x1d7988, 0xffecc7][j % 4],
        euler(Math.PI, 0.23 * a),
      )
    }
  }
}

function tree(s: Stage, x: number, z: number, height: number, live: boolean) {
  const r = s.rand
  const trunk = live ? 0x4e3a2b : 0x363035
  const tilt = r() * 1.2 - 0.6
  const top: Pt = [x + tilt, height * 0.65, z]
  s.ray([x, -0.27, z], top, height * 0.069, trunk)
  for (let j = 0; j < 6; j++) {
    const d = (j * tau) / 6
    const v = Math.cos(d),
      w = Math.sin(d)
    const p: Pt = [top[0] + v * height * 0.32, height * (0.76 + r() * 0.2), z + w * height * 0.28]
    s.ray([x, 1.41, z], [x + v * 2, 0.05, z + w * 1.41], 0.34, trunk, wedge)
    s.ray([top[0], height * 0.48, z], p, height * 0.036, trunk, wedge)
    if (live) {
      s.body.add(
        orb,
        ...p,
        height * 0.28,
        height * 0.174,
        height * 0.28,
        [0x37553c, 0x29432a, 0x394f2f][j % 3],
        euler(r(), 0, 0),
      )
      s.body.add(
        orb,
        p[0],
        p[1] + 0.67,
        p[2],
        height * 0.17,
        height * 0.14,
        height * 0.176,
        0x577244,
        euler(r(), 0, 0),
      )
    } else {
      s.ray(
        [p[0] - v * 0.66, p[1] - 0.74, p[2] - w * 0.61],
        [p[0] - v * 0.77, p[1] + r() * 0.69, p[2] + 0.14],
        0.092,
        trunk,
        wedge,
      )
      s.ray(p, [p[0] + v * 0.9, p[1] + 0.15, p[2] + w * 0.68], 0.093, trunk, wedge)
    }
  }
}

const spike = new T.CylinderGeometry(0.013, 0.118, 1, 3)
function wildLand(s: Stage, live: boolean) {
  const r = s.rand
  for (let i = -5; i <= 5; i++) {
    const x = i * 4.5
    const z = -22.62 - r() * 4
    tree(s, x, z, 5 + r() * 5, live)
    for (const a of [-1, 1]) tree(s, (22.76 + r() * 4) * a, x, 3 + r() * 5, live)
    for (let j = 0; j < 8; j++) {
      const q = 23.4 + r() * 3,
        sz = r() + 0.37
      s.body.add(orb, x + r() * 4, 0, -q, sz * 2, sz * 2, sz, 0x3c453c, euler(r(), 0, r()))
      s.body.add(orb, q, 0, x + r() * 4, sz * 2, sz * 2, sz, 0x333c37, euler(r(), 0, r()))
      s.body.add(orb, -q, 0, x + r() * 4, sz * 2, sz * 2, sz, 0x363931, euler(r(), 0, r()))
    }
  }
  const colors = live ? [0x768544, 0x4f792f, 0x526b39, 0x3e5725] : [0x4a4630, 0x74734f, 0x5b684b, 0x4e622f]
  for (let i = 0; i < 400; i++) {
    const x = r() * 45 - 22.5,
      z = r() * 45 - 22.5
    if (Math.abs(x) < 3.62 || (live ? Math.abs(z) < 2 : Math.abs(z - 9) < 1.64 || Math.abs(z + 6) < 1.64))
      continue
    const tall = Math.abs(x) > 17.5 || z < -18
    for (let j = 0; j < 9; j++) {
      const a = x + r() * 0.74,
        b = z + r() * 0.74
      const h = (0.23 + r() * 0.61) * (tall ? 1.49 : 0.69)
      s.ray([a, 0, b], [a + (r() - 0.5) * h, h, b + (r() - 0.5) * h], 0.69, colors[j % colors.length], spike)
      if (j === 0 && live && i % 4 !== 0) {
        s.hot.add(orb, a, h, b, 0.081, 0.075, 0.081, i % 5 ? 0xffdc82 : 0x84e4bf)
        s.glow(a, h + 0.05, b, 0.7, 0.7, i % 5 ? 0xe1be36 : 0x60d997)
      }
      if (j === 3 && tall) s.body.add(orb, x, 0.12, z, 0.83, 0.55, 0.39, 0x474f42, euler(0, r() * 3, r()))
    }
  }
  for (const a of [-1, 1]) {
    if (live) {
      for (const z of [-15, -5, 12]) {
        const x = a * (16.5 + r() * 1.32)
        s.post(x, 0.24, z, 0.94, 0.48, iron)
        s.post(x, 0.53, z, 0.81, 0.11, gold)
        s.post(x, 0.82, z, 0.76, 0.41, stone)
        s.post(x, 1.14, z, 0.69, 0.24, coal)
        s.hot.add(barrel, x, 1.27, z, 0.57, 0.07, 0.57, 0x73db95)
        s.body.add(new T.TorusGeometry(1.14, 0.21, 7, 32), x, 2.63, z, 1, 1, 1, iron)
        s.body.add(new T.TorusGeometry(1.09, 0.062, 5, 32), x, 2.63, z + 0.21, 1, 1, 1, gold)
        for (let i = 0; i < 12; i++)
          s.body.add(
            cube,
            x + Math.sin((i * tau) / 12) * 1.35,
            2.63 + Math.cos((i * tau) / 12) * 1.35,
            z,
            0.36,
            0.22,
            0.31,
            copper,
            euler(0, 0, (-i * tau) / 12),
          )
        s.glow(x, 1.7, z, 4.23, 5.82, 0x62c678)
      }
    } else {
      for (let i = -5; i <= 5; i++) {
        const x = a * 2.18,
          z = i * 3.96
        s.post(x, 0.23, z, 0.17, 0.81, 0x433629)
        s.post(x, 0.57, z, 0.18, 0.09, gold)
        if (i < 5)
          s.wire(
            [
              [x, 0.5, z],
              [x, 0.07, z + 2],
              [x, 0.5, z + 3.96],
            ],
            0.054,
            0x4c4b43,
          )
      }
      for (let i = 0; i < 8; i++) {
        const z = -18 + i * 5
        const x = a * (14 + 2 * Math.sin(i))
        s.post(x, 0.74, z, 0.23, 1.82, 0x483b34)
        s.box(x, 1.39, z, 1.1, 0.41, 0.15, 0x654738, 0.2)
        s.hot.add(cube, x, 1.48, z + 0.13, 0.3, 0.036, 0.09, 0x6cddfd)
        s.glow(x, 1.5, z, 3, 2, 0x19a1d8)
      }
    }
  }
}

function workshop(s: Stage) {
  const r = s.rand
  for (let i = -4; i <= 4; i++) {
    const x = i * 5.2
    const h = 5 + r() * 3
    s.box(x, 3.87, -24, 5.27, 7.8, 2.28, iron)
    for (const a of [-1, 1]) {
      s.box(a * 23.7, 3, x, 2.39, 6, 5.21, 0x2a2626)
      s.post(a * 22.34, 2.67, x, 0.59, 5.34, copper)
      for (const y of [0.4, 2.5, 4.6]) s.post(a * 22.34, y, x, 0.68, 0.19, iron)
      s.lamp(a * 22.1, x + 0.89, 0.78, 1.67)
    }
    s.post(x, h * 0.5, -22.48, 1.31, h, 0x51463e)
    for (let j = 0; j < 4; j++) {
      s.post(x, j * h * 0.26 + 0.41, -22.48, 1.39, 0.17, iron)
      s.post(x, j * h * 0.26 + 0.58, -22.48, 1.33, 0.068, copper)
    }
    s.body.add(new T.TorusGeometry(0.93, 0.19, 6, 24), x, 2.73, -21.44, 1, 1, 1, copper)
    s.hot.add(orb, x, 2.73, -21.39, 1.02, 1.02, 0.13, 0xffb633)
    for (let j = -2; j < 3; j++) s.box(x + j * 0.31, 2.73, -21.19, 0.105, 1.86, 0.15, iron)
    s.glow(x, 2.52, -21, 6, 7, 0xff5b16)
    s.wire(
      [
        [x, 4, -22.47],
        [x + 1.88, 4.36, -22.43],
        [x + 2.52, 2.28, -22],
        [x + 2.54, 0.29, -21.9],
      ],
      0.39,
      copper,
    )
  }
  for (const a of [-1, 1]) {
    for (const z of [-15, -9, -3, 3, 9, 15]) {
      const x = a * (13 + r() * 3)
      s.box(x, 0.45, z, 2.53, 0.9, 1.36, 0x342f30)
      s.box(x, 0.56, z, 2.57, 0.14, 1.4, 0x8d683e)
      s.box(x, 1, z, 2.42, 0.16, 1.3, 0x78614b)
      for (let j = -3; j <= 3; j++) {
        const h = 0.22 + r() * 0.32
        s.post(x + 0.27 * j, 1.08 + h / 2, z, 0.108, h, copper)
        s.post(x + 0.27 * j, 1.08 + h, z, 0.096, 0.058, gold)
        s.box(x + j * 0.275, 0.51, z + 0.73, 0.155, 0.46, 0.096, iron)
        s.hot.add(cube, x + j * 0.275, 0.48, z + 0.788, 0.072, h * 0.62, 0.036, j === 2 ? 0xff8616 : 0x3a2b20)
      }
      s.glow(x, 0.56, z + 0.8, 2.6, 0.95, 0xe3541b)
      s.wire(
        [
          [x, 1, z],
          [x + 1.54, 0.14, z],
          [x + 1.94, 0.06, z + 0.74],
          [a * 20, 0.2, z + 2.33],
        ],
        0.078,
        coal,
      )
    }
    for (const z of [-9, 7]) {
      const x = 5.78 * a
      for (let i = 0; i < 2; i++) {
        const h = 0.81 - i * 0.2
        s.post(x + i * 0.85, h / 2, z, 0.39, h, 0x65442e)
        for (const y of [0.16, h - 0.1]) s.post(x + i * 0.85, y, z, 0.41, 0.089, iron)
        s.post(x + i * 0.85, h + 0.045, z, 0.35, 0.17, coal)
        s.hot.add(barrel, x + i * 0.85, h + 0.15, z, 0.29, 0.05, 0.29, 0xffb335)
        s.glow(x + i * 0.85, h + 0.17, z, 2.6, 2.6, 0xff661a)
      }
    }
  }
}

function rim(s: Stage) {
  const r = s.rand
  // Set the southern dressing low to preserve sight lines at the edge.
  for (let i = -10; i <= 10; i++) {
    const x = i * 2.44
    if (s.zone === 0) {
      for (let j = 0; j < 4; j++) s.box(x, -0.128 - j * 0.286, 22.99 + j * 0.68, 2.44, 0.36, 0.69, 0x37363a)
      s.box(x, -0.68, 25.67, 2.43, 0.1, 0.16, gold)
      if (i % 2 === 0) s.lamp(x, 22.99, -0.04, 0.75)
    } else if (s.zone === 2) {
      s.box(x, -0.2, 23.3, 2.44, 0.56, 2.46, iron)
      for (const z of [22.83, 23.65]) {
        s.ray([x - 1.24, 0.09, z], [x + 1.24, 0.09, z], 0.26, copper)
        s.ray([x - 0.1, 0.09, z], [x + 0.1, 0.09, z], 0.35, iron)
      }
      s.hot.add(cube, x, -0.97, 25, 2.44, 0.16, 1.8, 0xff5a29)
      s.glow(x, -0.16, 24.61, 5, 4, 0xe34518)
    } else {
      for (let j = 0; j < 4; j++) {
        const z = 23 + r() * 2.7
        s.body.add(
          orb,
          x + 0.63 * r(),
          -0.45,
          z,
          1.66,
          0.96 + r() * 0.47,
          1.06,
          0x373f36,
          euler(0, r(), 0.27 * r()),
        )
        if (s.zone === 1)
          s.body.add(
            orb,
            x + 0.72 * r(),
            0.38,
            z + 0.36,
            1.34,
            0.67,
            0.87,
            0x334331,
            euler(0, r(), 0.44 * r()),
          )
      }
      if (s.zone === 3 && i % 3 === 0) s.lamp(x, 23, 0, 0.61, true)
    }
  }
}

export function environment(zone: number, open = false): T.Group {
  const s = new Stage(zone, open)
  if (zone === 0) gallery(s)
  else if (zone === 2) workshop(s)
  else if (zone < 4) wildLand(s, zone === 1)
  else expedition(s)
  for (const side of [-1, 1]) {
    if (zone < 4)
      for (const z of [-7.8, 3, 12]) s.lamp(side * (zone === 0 ? 7.9 : 12), z, 0, 0.93, zone === 3)
    // A low perimeter stays below the camera sightline for players at the southern edge.
    s.box(0, 0.08, 22.06 * side, 44, 0.24, 0.46, iron)
    s.box(22.06 * side, 0.08, 0, 0.46, 0.24, 44, iron)
    s.box(0, 0.226, 22.06 * side, 44, 0.08, 0.19, gold)
    s.box(22.06 * side, 0.226, 0, 0.19, 0.08, 44, gold)
  }
  if (zone && zone < 4) rim(s)
  return s.finish()
}

/** Separate dynamic marker, placed by authoritative world positions. */
export function diskMarker(delivery: boolean): T.Group {
  const group = new T.Group(),
    icon = new T.Group()
  group.add(icon)
  const body = new Batch(true),
    lights = new Batch()
  const tint = delivery ? 0x7dfdc0 : 0x58cfff
  if (delivery) {
    icon.name = 'disk-reader'
    body.add(barrel, 0, 0.155, 0, 0.79, 0.31, 0.79, 0x55483a)
    body.add(barrel, 0, 0.322, 0, 0.659, 0.072, 0.659, gold)
    body.add(barrel, 0, 0.699, 0, 0.54, 0.72, 0.54, stone)
    for (let i = 0; i < 6; i++) {
      const theta = (tau * i) / 6
      body.add(barrel, 0.511 * Math.sin(theta), 0.685, 0.511 * Math.cos(theta), 0.055, 0.72, 0.055, gold)
    }
    lights.add(barrel, 0, 1.046, 0, 0.644, 0.071, 0.644, tint)
    body.add(new RoundedBoxGeometry(1.47, 0.51, 1.23, 2, 0.081), 0, 1.33, 0, 1, 1, 1, ivory)
    body.add(cube, 0, 1.348, 0.623, 1.258, 0.324, 0.035, coal)
    lights.add(cube, 0, 1.371, 0.65, 0.97, 0.046, 0.018, tint)
    body.add(cube, 0.387, 1.26, 0.655, 0.214, 0.062, 0.047, copper)
    for (let i = 0; i < 3; i++)
      lights.add(cube, -0.51 + i * 0.094, 1.26, 0.663, 0.062, 0.062, 0.046, 0xffbc48)
    const yaw = euler(0, 0, Math.PI / 4)
    for (let i = 0; i < 2; i++)
      for (const side of [-1, 1])
        lights.add(
          cube,
          0.114 * side,
          1.788 + 0.199 * i,
          0,
          0.086,
          0.417,
          0.136,
          tint,
          side < 0 ? yaw : euler(0, 0, -Math.PI / 4),
        )
  } else {
    icon.name = 'blue-disk'
    icon.rotation.set(-0.5, -0.16, -0.14)
    icon.position.y = 1.24
    body.add(new RoundedBoxGeometry(1.17, 1.17, 0.147, 2, 0.043), 0, 0, 0, 1, 1, 1, 0x1667b8)
    body.add(cube, 0, 0.354, 0.088, 0.788, 0.445, 0.042, 0xa9bbbb)
    body.add(cube, 0.166, 0.365, 0.116, 0.179, 0.33, 0.018, coal)
    body.add(cube, 0, -0.228, 0.082, 0.921, 0.598, 0.027, 0xffebc8)
    body.add(cube, 0, -0.018, 0.102, 0.921, 0.131, 0.016, 0xca5227)
    for (let i = 0; i < 3; i++)
      body.add(cube, -0.046, -0.161 - 0.13 * i, 0.103, 0.661, 0.029, 0.015, 0x594d44)
    for (const side of [-1, 1]) {
      body.add(cube, side * 0.518, -0.475, 0.085, 0.081, 0.097, 0.029, coal)
      lights.add(cube, side * 0.583, 0, 0, 0.027, 1.124, 0.12, tint)
      lights.add(cube, 0, 0.58 * side, 0, 1.114, 0.027, 0.12, tint)
    }
    group.userData.update = (seconds: number) => {
      icon.position.y = 1.24 + 0.096 * Math.sin(seconds * 2.41)
      icon.rotation.y = -0.16 + 0.35 * Math.sin(seconds * 1.55)
    }
  }
  body.finish(icon, new T.MeshLambertMaterial({ vertexColors: true }))
  lights.finish(icon, new T.MeshBasicMaterial({ vertexColors: true }))
  const seal = new T.Mesh(new T.RingGeometry(1.27, 1.347, 56), new T.MeshBasicMaterial({ color: tint }))
  seal.rotation.x = -Math.PI / 2
  seal.position.y = 0.023
  const glow = new T.Mesh(
    new T.PlaneGeometry(2.8, 2.8),
    new T.MeshBasicMaterial({
      color: tint,
      map: paint(128, (c) => pool(c, 64, 64, 64, 64, '255,255,255', 0.9)),
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  glow.position.y = 0.041
  glow.rotation.x = -Math.PI / 2
  group.add(seal, glow)
  return group
}

// Fog, luminous metal and the base stain of the floor, in world zone order.
const tints = [
  [0x101c22, 0xfad57a, 0x29383a],
  [0x152826, 0xe2ff94, 0x2f4223],
  [0x241d1c, 0xff661e, 0x4f3325],
  [0x0a1d24, 0x90faff, 0x223436],
  [0x2c1522, 0xffbc67, 0x653522], // 04 Resonance Gallery
  [0x281d14, 0xfdd195, 0x673d24], // 05 Compressed Archive
  [0x29151a, 0xff723b, 0x3a2736], // 06 Bad Sector
  [0x1f2339, 0xbcd9fc, 0x4f526f], // 07 Monastery
  [0x0a2026, 0x5ceed0, 0x174f50], // 08 Last Repository
  [0x091923, 0x70ecff, 0x22384e], // 09 Track zero
  [0x271914, 0xff9230, 0x45332b], // 10 Heat sump
  [0x0f211e, 0x8bdebc, 0x275546], // 11 Sluice
  [0x1c102a, 0xf57cca, 0x2d2059], // 12 Silent recording studio
  [0x1c1710, 0xe9b957, 0x705725], // 13 Split vault
  [0x0f1b25, 0x6de1ff, 0x305368], // 14 Replacement blocks
  [0x1d1629, 0xe5b3ff, 0x4b3459], // 15 Four windows
  [0x102025, 0xc3f8e2, 0x3a4454], // 16 Permanent preservation
  [0x201c24, 0xffae53, 0x503b38],
  [0x101b2c, 0x63efe6, 0x253f55], // 17 Boot fortress
]
export function environmentTint(zone: number) {
  if (zone === 0) return 0xc4e6e3
  return tints[zone]?.[0] ?? tints[0][0]
}
const cssColor = (n: number) => '#' + n.toString(16).padStart(6, '0')
const rgb = (n: number) => [n >> 16, (n >> 8) & 255, n & 255].join(',')

function runner(c: Brush, center: number, w: number, col: string) {
  c.fillStyle = col
  c.fillRect(center - w, -24, w * 2, 48)
  for (const s of [-1, 1]) {
    const x = center + s * w
    path(
      c,
      [
        [x, -24],
        [x, 24],
      ],
      0.088,
      '#af8044',
    )
    path(
      c,
      [
        [x - s * 0.31, -24],
        [x - s * 0.31, 24],
      ],
      0.033,
      '#ba9559',
    )
    for (let i = -23; i <= 23; i++)
      path(
        c,
        [
          [x - s * 0.07, i - 0.25],
          [x - s * 0.25, i],
          [x - s * 0.07, i + 0.25],
        ],
        0.03,
        '#cb9650',
      )
  }
}

function resonanceFloor(c: Brush, studio: boolean) {
  const lum = studio ? '#e992d7' : '#caa452'
  if (!studio) {
    runner(c, -10, 2.83, '#671d31df')
    runner(c, 10, 2.83, '#671d31df')
    // Five engraved lines wrap the speaker in a giant, broken musical staff.
    for (const radius of [3.65, 6.25, 10.1, 15.77, 19.44]) {
      for (let i = 0; i < 5; i++) ring(c, 0, 0, radius + i * 0.19, i === 0 ? 0.07 : 0.024, lum)
      for (let i = 0; i < 24; i++) {
        c.rotate(tau / 24)
        if (i % 4 === 3) continue
        const y = radius + 0.19 * ((i * 7) % 5)
        c.fillStyle = lum
        c.beginPath()
        c.ellipse(0, y, 0.19, 0.128, -0.39, 0, tau)
        c.fill()
        c.fillRect(0.123, y - 0.76, 0.035, 0.76)
        if (i % 5 === 1)
          path(
            c,
            [
              [0.14, y - 0.75],
              [0.41, y - 0.63],
              [0.49, y - 0.44],
            ],
            0.06,
            lum,
          )
      }
    }
    for (let i = 0; i < 17; i++) ring(c, 0, 0, 0.54 + 0.17 * i, 0.13, i % 2 ? '#39312b' : '#251818')
    pool(c, 0, 0, 3.73, 3.73, '237,144,34', 0.4, true)
  } else {
    for (let i = 0; i < 8; i++) {
      const z = (i - 3.5) * 4.8
      const active = i !== 7
      c.fillStyle = active ? '#171121' : '#1b1025'
      c.fillRect(-6, z - 1.85, 12, 3.7)
      c.strokeStyle = active ? '#cc74bc' : '#533348'
      c.lineWidth = 0.08
      c.strokeRect(-5.96, z - 1.81, 11.92, 3.62)
      for (let j = 0; j < 41; j++) {
        const h = active ? 0.13 + Math.abs(Math.sin(i * 0.87 + j * 0.73) * Math.sin(j * 0.21)) * 2.58 : 0.12
        c.fillStyle = active ? (j < 17 ? '#6fb8de' : lum) : '#5d426e'
        c.fillRect((j - 20) * 0.26 - 0.058, z - h * 0.5, 0.116, h)
      }
      pool(c, 0, z, 8, 2, '170,51,176', active ? 0.17 : 0.045, true)
      for (const side of [-1, 1]) {
        c.fillStyle = '#b781d2'
        c.fillRect(side * 8.1, z - 0.73, 0.54, 1.46)
        for (let j = 0; j < i + 1; j++) c.fillRect(side * (8.1 + 0.78 + j * 0.21), z - 0.64, 0.093, 1.28)
      }
    }
  }
}

function archiveFloor(c: Brush, r: () => number, vault: boolean) {
  if (vault) {
    // Progressively smaller square seals match the three door sizes.
    for (const x of [-12, 0, 12]) {
      const scale = 4.23 + x * 0.108
      c.save()
      c.translate(x, 0)
      for (let i = 0; i < 5; i++) {
        const w = scale * (1 - 0.18 * i)
        c.rotate(tau / 8)
        c.lineWidth = 0.1
        c.strokeStyle = i % 2 ? '#171416' : '#bf9842'
        c.strokeRect(-w, -w, w * 2, w * 2)
      }
      ring(c, 0, 0, scale * 0.54, 0.15, '#c49c52')
      c.restore()
      for (const d of [-1, 1])
        for (let i = 0; i < 7; i++) {
          const z = d * (9 + i * 2)
          path(
            c,
            [
              [x - 0.37, z],
              [x, z - d * 0.4],
              [x + 0.37, z],
            ],
            0.12,
            '#ca9954',
          )
        }
    }
  } else {
    for (let i = -40; i < 40; i++) {
      const z = i * 0.6
      c.fillStyle = 'hsl(24 39% ' + (19 + r() * 8) + '%)'
      c.fillRect(-24, z, 48, 0.56)
      for (let j = 0; j < 9; j++) {
        c.fillStyle = '#2b1b16'
        c.fillRect(j * 6 - 24 + r() * 3, z, 0.042, 0.6)
        c.fillStyle = '#febe7a1f'
        c.fillRect(j * 6 - 24, z + r() * 0.45, 1 + r() * 4, 0.017)
      }
    }
    runner(c, 0, 4.57, '#11413ed9')
    for (let z = -18; z <= 18; z += 9) {
      inlay(c, 0, z, 3.17, '#ac8f53')
      for (const side of [-1, 1]) {
        for (let n = 0; n < 17; n++) {
          c.save()
          c.translate(side * (5.6 + r() * 8), z + r() * 5 - 2.5)
          c.rotate(r() * 3)
          c.fillStyle = '#16100cc0'
          c.fillRect(-0.2, -0.31, 0.47, 0.64)
          c.fillStyle = n % 3 ? '#b49a6c' : '#947244'
          c.fillRect(-0.22, -0.36, 0.44, 0.63)
          c.fillStyle = '#563626'
          for (let row = 0; row < 5; row++) c.fillRect(-0.14, -0.24 + row * 0.072, 0.28, 0.021)
          c.restore()
        }
      }
    }
  }
}

function sectorFloor(c: Brush, r: () => number, quarry: boolean) {
  if (quarry) {
    for (let i = -5; i <= 5; i++)
      for (let j = -5; j <= 5; j++) {
        const x = i * 4,
          z = j * 4,
          valid = (3 * i + j + 28) % 4 < 2
        c.fillStyle = valid ? '#204256c7' : '#152437c9'
        c.fillRect(x - 1.94, z - 1.94, 3.88, 3.88)
        c.strokeStyle = valid ? '#598fa8' : '#405a72'
        c.lineWidth = 0.055
        c.strokeRect(x - 1.77, z - 1.77, 3.54, 3.54)
        for (let n = 0; n < 3; n++) {
          c.fillStyle = (i + j + n) % 3 === 0 ? '#86ddf8' : '#284553'
          c.fillRect(x - 0.84 + n * 0.59, z - 1.55, 0.41, 0.14)
        }
        c.save()
        c.translate(x, z)
        c.rotate(i % 2 ? tau / 8 : 0)
        c.strokeRect(-0.68, -0.68, 1.36, 1.36)
        if (valid) pool(c, 0, 0, 1.8, 1.8, '40,147,211', 0.39, true)
        c.restore()
      }
  } else {
    for (let i = 0; i < 30; i++) {
      let x = r() * 44 - 22,
        z = r() * 44 - 22
      const dir = r() * tau
      const points = [[x, z]]
      for (let j = 0; j < 11; j++) {
        x += Math.cos(dir) * 1.43 + r() - 0.5
        z += Math.sin(dir) * 1.43 + r() - 0.5
        points.push([x, z])
        if (j % 3 === 0) pool(c, x, z, 2.74, 1.88, '210,70,21', 0.37, true)
      }
      path(c, points, 0.24, '#190e15')
      path(c, points, 0.095, '#e14a18')
      path(c, points, 0.035, '#ffbd61')
    }
    for (const x of [-7, 7]) {
      c.fillStyle = '#28212888'
      c.fillRect(x - 1.41, -24, 2.82, 48)
      for (let z = -24; z < 24; z += 0.65) {
        c.fillStyle = '#16161a'
        c.fillRect(x - 1.34, z, 2.68, 0.25)
      }
      for (const d of [-0.94, 0.94])
        path(
          c,
          [
            [x + d, -24],
            [x + d, 24],
          ],
          0.094,
          '#8f6a5c',
        )
    }
  }
}

function abbeyFloor(c: Brush, chamber: boolean) {
  if (chamber) {
    const colors = ['#ba7533', '#466b93', '#477563', '#8b4258']
    for (let i = 0; i < 4; i++) {
      c.rotate(tau / 4)
      c.fillStyle = colors[i] + '68'
      c.fillRect(0.26, 0.26, 21, 21)
      for (const w of [0.43, 0.85, 1.16]) {
        c.lineWidth = 0.073
        c.strokeStyle = '#c5a667'
        c.strokeRect(w, w, 21 - 2 * w, 21 - 2 * w)
      }
      inlay(c, 9, 9, 5.52, '#d6b482')
    }
    inlay(c, 0, 0, 2.4, '#af916f')
  } else {
    for (const sig of [-1, 1]) {
      c.fillStyle = sig > 0 ? '#494b8f8f' : '#9d6b3b88'
      c.fillRect(0, -24, sig * 24, 48)
      for (let z = -14; z <= 14; z += 14) {
        const x = sig * 7.5,
          col = sig < 0 ? '#fac876' : '#bad8fb'
        pool(c, x, z, 8, 8, sig < 0 ? '220,126,25' : '69,125,249', 0.32, true)
        for (const radius of [2.9, 3.7, 4.25, 4.41]) ring(c, x, z, radius, 0.052, col)
        c.save()
        c.translate(x, z)
        if (sig > 0) {
          c.fillStyle = col
          c.beginPath()
          c.arc(0, 0, 2.28, 0.45, 5.18)
          c.arc(1.75, -0.6, 1.65, 4.43, 1.33, true)
          c.fill()
          for (let k = 0; k < 16; k++) {
            c.rotate(tau / 16)
            ring(c, 0, 3.25, 0.08, 0.058, col)
          }
        } else {
          for (let k = 0; k < 20; k++) {
            c.rotate(tau / 20)
            path(
              c,
              [
                [-0.14, 1.38],
                [0, k % 2 ? 2.79 : 2.31],
                [0.14, 1.38],
              ],
              0.09,
              col,
            )
          }
          ring(c, 0, 0, 1.38, 0.17, col)
        }
        c.restore()
      }
    }
    runner(c, 0, 1.24, '#29263dc4')
  }
}

function repositoryFloor(c: Brush, inner: boolean) {
  const tint = inner ? '#f2d79c' : '#69d5b4'
  const count = inner ? 7 : 8
  for (const r of [5.5, 5.65, 6.9, 11.1, 11.36, 15.23, 15.32, 15.7, 19.9]) {
    ring(c, 0, 0, r, 0.21, '#151b23')
    ring(c, 0, 0, r, 0.063, tint)
  }
  inlay(c, 0, 0, 4.76, tint)
  for (let i = 0; i < count; i++) {
    c.rotate(tau / count)
    for (const side of [-1, 1]) {
      const x = side * 1.76
      path(
        c,
        [
          [x, 6.61],
          [x, 14.34],
          [x * 1.8, 16],
          [x * 1.8, 22.44],
        ],
        0.079,
        tint,
      )
      const b = side * 2.94
      for (let j = 0; j < 6; j++)
        path(
          c,
          [
            [b + j * side * 0.31, 12.8],
            [b + j * side * 0.31, 14.04],
          ],
          0.11,
          tint,
        )
    }
    ring(c, 0, 9, 0.985, 0.064, tint)
    if (inner) {
      c.fillStyle = tint
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = 'bold 1.24px monospace'
      c.fillText(String(i + 1), 0, 9)
      pool(c, 0, 9, 3.15, 3.15, '255,210,120', 0.24, true)
    } else {
      for (let j = 0; j < 3; j++) {
        c.fillStyle = tint
        c.fillRect(-0.42 + j * 0.32, 9.24, i & (1 << j) ? 0.21 : 0.064, -0.61)
      }
      pool(c, 0, 9, 3.15, 3.15, '23,198,156', 0.34, true)
    }
  }
}

function trackFloor(c: Brush) {
  for (const x of [-9, 9]) {
    for (let j = 0; j < 2; j++) {
      const z = j === 0 ? 8.68 : -8.68
      c.beginPath()
      c.arc(x, z, 8.42, 0, tau)
      c.fillStyle = '#172328'
      c.fill()
      for (let k = 0; k < 36; k++)
        ring(c, x, z, 1.54 + k * 0.19, k % 4 === 0 ? 0.055 : 0.13, k % 6 === 0 ? '#439fa3' : '#253c48')
      c.save()
      c.translate(x, z)
      for (let i = 0; i < 32; i++) {
        c.rotate(tau / 32)
        path(
          c,
          [
            [0, 1.64],
            [0, i % 4 === 0 ? 7.7 : 2.16],
          ],
          0.045,
          i % 4 === 0 ? '#79b9c1' : '#447481',
        )
      }
      inlay(c, 0, 0, 1.56, '#97e7ec')
      c.restore()
    }
  }
  runner(c, 0, 1.74, '#132d3699')
}

function sumpFloor(c: Brush, r: () => number) {
  for (const x of [-13, 0, 13]) {
    const z = x === 0 ? -4 : 0
    c.save()
    c.translate(x, z)
    pool(c, 0, 0, 7.16, 7.16, '249,93,26', 0.67, true)
    c.fillStyle = '#771c09'
    c.beginPath()
    c.arc(0, 0, 5, 0, tau)
    c.fill()
    for (let i = 0; i < 147; i++) {
      const a = r() * tau,
        d = r() * 4.45
      ring(c, d * Math.sin(a), d * Math.cos(a), r() * 0.34, 0.026, '#f9a72a')
    }
    for (let i = -11; i <= 11; i++) {
      const y = i * 0.42,
        w = Math.sqrt(25 - y * y)
      path(
        c,
        [
          [-w, y],
          [w, y],
        ],
        0.31,
        '#292327',
      )
      path(
        c,
        [
          [-w, y - 0.13],
          [w, y - 0.13],
        ],
        0.043,
        '#b56b47',
      )
    }
    for (const d of [5, 5.14, 5.47]) ring(c, 0, 0, d, 0.127, '#d09a5b')
    c.restore()
  }
  for (const x of [-7, 7]) {
    path(
      c,
      [
        [x, -24],
        [x, 24],
      ],
      1.32,
      '#162d39',
    )
    for (let z = -24; z < 24; z += 0.25)
      pool(c, x + r() * 0.57 - 0.3, z, 0.68, 0.085, '16,154,188', 0.69, true)
  }
}

function sluiceFloor(c: Brush, r: () => number) {
  c.fillStyle = '#122b2c'
  c.fillRect(-24, -24, 48, 48)
  for (let i = 0; i < 130; i++)
    pool(c, r() * 48 - 24, r() * 48 - 24, 2 + r() * 4, 1 + r() * 4, '37,74,64', 0.89)
  for (let i = 0; i < 7300; i++) {
    c.fillStyle = i % 2 ? '#7dd4bb29' : '#132c237d'
    c.fillRect(r() * 48 - 24, r() * 48 - 24, r() * 0.56, 0.028)
  }
  for (const x of [-12, 0, 12]) {
    c.fillStyle = '#1d1a17'
    c.fillRect(x - 2.5, -24, 5, 48)
    for (let z = -24; z < 24; z += 0.6) {
      c.fillStyle = 'hsl(28 19% ' + (16 + r() * 12) + '%)'
      c.fillRect(x - 2.46, z, 4.92, 0.55)
      for (const side of [-1, 1]) ring(c, x + side * 2.19, z + 0.27, 0.054, 0.041, '#141c21')
    }
  }
  for (const z of [-11, 0, 11]) {
    c.fillStyle = '#151d1d'
    c.fillRect(-24, z - 1.65, 48, 3.3)
    for (let x = -24; x < 24; x += 0.5) {
      c.fillStyle = 'hsl(34 17% ' + (17 + r() * 10) + '%)'
      c.fillRect(x, z - 1.58, 0.472, 3.16)
    }
  }
  for (const side of [-1, 1])
    for (let i = -17; i <= 17; i++) {
      c.beginPath()
      c.ellipse(6 * side, i * 1.33, 0.36, i % 2 ? 0.78 : 0.91, i % 2 ? 0.14 : 0, 0, tau)
      c.lineWidth = 0.18
      c.strokeStyle = i % 2 ? '#734a32' : '#966c43'
      c.stroke()
    }
}

function fortressFloor(c: Brush) {
  for (const x of [-10, 0, 10]) {
    runner(c, x, 2.35, x < 0 ? '#1d4174aa' : x > 0 ? '#732233aa' : '#4b3631a8')
    for (const d of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const z = d * (7.6 + i * 2.43)
        path(
          c,
          [
            [x - 1.47, z + 0.83 * d],
            [x, z],
            [x + 1.47, z + 0.83 * d],
          ],
          0.205,
          '#b3884a',
        )
      }
      pool(c, x, d * 15, 4, 5, x < 0 ? '39,116,255' : x > 0 ? '228,43,31' : '227,147,21', 0.32, true)
    }
  }
  c.fillStyle = '#2f3032af'
  c.fillRect(-24, -5, 48, 10)
  for (const z of [-5, -4.83, 4.83, 5])
    path(
      c,
      [
        [-24, z],
        [24, z],
      ],
      0.057,
      '#b99f70',
    )
  for (const x of [-10, 0, 10]) {
    inlay(c, x, 0, 2.99, '#9f895a')
    ring(c, x, 0, 4.29, 0.056, '#ab814a')
  }
}

// Each directory has its own paths, visual landmark and matching light pools.
// Texture synthesis runs only when entering the zone.
function expeditionFloor(c: Brush, zone: number, r: () => number) {
  const [, light, base] = tints[zone]
  c.save()
  paving(c, [6, 9, 10, 12, 14].includes(zone) ? 2 : 0, r)
  c.fillStyle = cssColor(base) + '89'
  c.fillRect(-24, -24, 48, 48)
  switch (zone) {
    case 4:
    case 12:
      resonanceFloor(c, zone === 12)
      break
    case 5:
    case 13:
      archiveFloor(c, r, zone === 13)
      break
    case 6:
    case 14:
      sectorFloor(c, r, zone === 14)
      break
    case 7:
    case 15:
      abbeyFloor(c, zone === 15)
      break
    case 8:
    case 16:
      repositoryFloor(c, zone === 16)
      break
    case 9:
      trackFloor(c)
      break
    case 10:
      sumpFloor(c, r)
      break
    case 11:
      sluiceFloor(c, r)
      break
    case 18:
      c.translate(0, -2)
      for (let j = 0; j < 54; j++)
        ring(c, 0, 0, 1.9 + j * 0.217, j % 9 === 0 ? 0.095 : 0.032, j % 9 === 0 ? '#b58951' : '#5a8b9b85')
      for (let i = 0; i < 96; i++) {
        c.rotate(tau / 96)
        const major = i % 8 === 0
        path(
          c,
          [
            [0, 12.9],
            [0, major ? 11.7 : 12.6],
          ],
          major ? 0.14 : 0.06,
          major ? '#e7be71' : '#85d7db',
        )
        if (major) {
          path(
            c,
            [
              [0, 2],
              [0, 5.9],
              [0.5, 6.4],
              [0.5, 10.5],
            ],
            0.17,
            '#112339',
          )
          path(
            c,
            [
              [0, 2],
              [0, 5.9],
              [0.5, 6.4],
              [0.5, 10.5],
            ],
            0.044,
            '#61daca',
          )
          ring(c, 0.5, 10.5, 0.22, 0.075, '#f3bc6b')
        }
      }
      for (const x of [-6, 6]) {
        pool(c, x, 0, 2.6, 2.6, '2,197,218', 0.48, true)
        ring(c, x, 0, 1.36, 0.065, '#48e7dc')
        ring(c, x, 0, 1.52, 0.11, '#d29c5c')
      }
      c.textAlign = 'center'
      c.font = 'bold .68px monospace'
      c.fillStyle = '#f3ce93'
      c.fillText('DRIVE 00', 0, 1)
      break
    case 17:
      fortressFloor(c)
      break
  }
  c.restore()
  for (const side of [-1, 1]) {
    for (let i = -18; i <= 18; i += 6) {
      for (const [x, z] of [
        [side * 20.5, i],
        [i, side * 20.5],
      ]) {
        pool(c, x, z, 5.4, 5.4, '0,0,0', 0.77)
        pool(c, x * 0.94, z * 0.94, 3.4, 3.4, rgb(light), 0.3, true)
      }
    }
    for (const z of [-11, 4, 14]) {
      const x = side * 11.45
      if (zone === 17) continue
      pool(c, x, z, 2.5, 1.3, '0,0,0', 0.98)
      pool(c, x, z + 0.66, 3, 2.7, rgb(light), 0.29, true)
    }
  }
}

// Expedition dressing is mostly outboard. Props along navigable paths sit at
// waist height, so they cannot hide a standing character during camera orbits.
const rimWheel = new T.TorusGeometry(1, 0.106, 6, 24)
const broadWheel = new T.TorusGeometry(1, 0.211, 7, 24)
const lens = new T.CylinderGeometry(1, 1, 1, 24)
const blueSlate = 0x405067
const darkWood = 0x4b2a22

function head(
  s: Stage,
  x: number,
  y: number,
  z: number,
  r: number,
  d: number,
  color: number,
  glowing = false,
) {
  ;(glowing ? s.hot : s.body).add(lens, x, y, z, r, d, r, color, euler(tau / 4))
}
function dial(s: Stage, x: number, y: number, z: number, r: number, tint: number, wheel = false) {
  head(s, x, y, z, r, 0.074, iron)
  s.body.add(rimWheel, x, y, z + 0.056, r, r, r, gold)
  if (!wheel) {
    head(s, x, y, z + 0.048, r * 0.87, 0.025, tint, true)
    for (let k = -4; k <= 4; k++) {
      const angle = k * 0.51
      s.body.add(
        cube,
        x + Math.sin(angle) * r * 0.694,
        y + Math.cos(angle) * r * 0.694,
        z + 0.071,
        0.043,
        0.18 * r,
        0.041,
        iron,
        euler(0, 0, -angle),
      )
    }
    s.ray([x, y, z + 0.097], [x + r * 0.46, y + r * 0.36, z + 0.097], 0.031, 0xc02a14, cube)
  } else {
    for (let k = 0; k < 3; k++)
      s.body.add(cube, x, y, z + 0.09, r * 0.17, r * 1.93, 0.071, copper, euler(0, 0, (tau * k) / 6))
  }
  head(s, x, y, z + 0.12, r * 0.14, 0.104, wheel ? gold : iron)
}

function shelf(s: Stage, x: number, z: number, height: number, drawers: boolean) {
  const base = drawers ? 0x284449 : darkWood
  s.box(x, height * 0.5, z, 3.78, height, 0.97, base)
  for (const side of [-1, 1]) s.box(x + 1.83 * side, height * 0.5, z, 0.13, height, 1.11, gold)
  for (let i = 0; i < height - 0.5; i++) {
    s.box(x, i + 0.08, z, 3.84, 0.16, 1.25, drawers ? stone : 0x875032)
    if (drawers) {
      for (let j = -1; j <= 1; j++) {
        const a = x + j * 1.21,
          b = i + 0.57,
          d = z + 0.53 + s.rand() * 0.14
        s.box(a, b, d, 1.14, 0.8, 0.31, 0x355757)
        s.box(a, b + 0.124, d + 0.16, 0.71, 0.195, 0.053, gold)
        s.box(a, b - 0.14, d + 0.222, 0.37, 0.072, 0.131, iron)
        if ((i + j) % 3 === 0) s.hot.add(cube, a, b + 0.124, d + 0.19, 0.48, 0.079, 0.042, 0x8cfbd5)
      }
    } else {
      for (let j = -7; j <= 7; j++) {
        const h = 0.51 + s.rand() * 0.31,
          xj = x + j * 0.236
        const col = [0x784136, 0x1c4444, 0x4d2739, 0x6b4d24, 0x31415c][Math.floor(s.rand() * 5)]
        s.box(xj, i + 0.15 + h * 0.5, z + 0.34, 0.204, h, 0.61, col)
        for (const off of [0.14, 0.44]) s.box(xj, i + 0.12 + off, z + 0.653, 0.18, 0.028, 0.024, gold)
      }
    }
  }
  s.box(x, height, z, 3.9, 0.13, 1.11, gold)
}

function speaker(s: Stage, x: number, z: number, studio: boolean, scale = 1) {
  const h = scale * 1.87,
    w = scale * 1.36
  s.box(x, h / 2, z, w, h, w * 0.75, 0x261e22)
  s.box(x, h / 2, z + w * 0.38, w * 0.919, h * 0.949, 0.08, iron)
  for (const a of [-1, 1])
    s.box(x + w * 0.48 * a, h / 2, z + w * 0.35, 0.056, h, 0.13, studio ? blueSlate : gold)
  for (const [cy, k] of [
    [0.34, 0.352],
    [0.764, 0.156],
  ]) {
    const y = cy * h,
      r = w * k
    s.body.add(broadWheel, x, y, z + w * 0.43, r, r, r, 0x453b35)
    head(s, x, y, z + w * 0.43, r * 0.79, 0.047, coal)
    head(s, x, y, z + w * 0.47, r * 0.33, 0.126, studio ? 0xeb6fae : 0xf49438, true)
    s.glow(x, y, z + w * 0.55, r * 3.52, r * 2.75, studio ? 0xd451ab : 0xcc7238)
  }
  for (let i = -3; i <= 3; i++)
    s.hot.add(
      cube,
      x + i * w * 0.09,
      h * 0.99,
      z,
      0.063,
      0.056,
      w * (0.09 + 0.04 * (i + 3)),
      studio ? 0xfe7ec1 : 0xffb05b,
    )
}

function oreVein(s: Stage, x: number, z: number, ice: boolean, size: number) {
  const r = s.rand,
    color = ice ? 0x54c9ff : 0xff8c2f
  for (let i = 0; i < 9; i++) {
    const a = x + (r() - 0.5) * size * 1.7,
      b = z + (r() - 0.5) * size
    s.body.add(
      orb,
      a,
      size * 0.2,
      b,
      size * (0.27 + r() * 0.4),
      size * (0.21 + r() * 0.27),
      size * 0.34,
      ice ? blueSlate : 0x462f32,
      euler(0, r() * 2, r()),
    )
    if (i % 2) {
      const h = size * (0.42 + r() * 0.58),
        tilt = euler(r() - 0.5, 0, r() - 0.5)
      s.glass.add(wedge, a, h * 0.76, b, size * 0.229, h * 1.47, size * 0.231, color, tilt)
      s.hot.add(wedge, a, h * 0.77, b, size * 0.095, h * 1.23, size * 0.09, color, tilt)
      s.glow(a, h, b, 1.85 * size, 2.74 * size, color)
    }
  }
}

function shrine(s: Stage, x: number, z: number, blue: boolean, large: boolean) {
  const h = large ? 3.16 : 1.51,
    w = large ? 1.02 : 0.56
  const light = blue ? 0x88c9ff : 0xffc46b
  for (const a of [-1, 1]) {
    s.post(x + w * a, h * 0.4, z, 0.105 * w, h * 0.8, ivory)
    s.post(x + w * a, h * 0.775, z, 0.2 * w, 0.12, gold)
    s.ray([x + w * a, h * 0.799, z], [x, h, z], 0.15 * w, gold, cube)
    s.post(x + w * a, 0.18, z, 0.24 * w, 0.36, stone)
  }
  s.box(x, 0.121, z, w * 2.83, 0.242, w, blue ? blueSlate : stone)
  s.box(x, h * 0.436, z, w * 1.68, h * 0.68, 0.094, 0x262435)
  head(s, x, h * 0.516, z + 0.097, w * 0.527, 0.124, light, true)
  if (blue) head(s, x + w * 0.176, h * 0.58, z + 0.183, w * 0.427, 0.077, 0x262435)
  else
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8
      s.body.add(
        cube,
        x + Math.sin(a) * w * 0.677,
        h * 0.516 + Math.cos(a) * w * 0.677,
        z + 0.116,
        w * 0.07,
        w * 0.23,
        0.032,
        gold,
        euler(0, 0, -a),
      )
    }
  s.glow(x, h * 0.54, z + 0.34, 2.83 * w, 3.71 * w, light)
}

function lectern(s: Stage, x: number, z: number, illuminated: boolean) {
  s.post(x, 0.47, z, 0.248, 0.94, stone)
  s.post(x, 0.083, z, 0.56, 0.163, copper)
  s.box(x, 0.95, z, 1.54, 0.11, 0.89, darkWood)
  for (const a of [-1, 1]) {
    s.box(x + a * 0.364, 1.05, z, 0.69, 0.14, 0.74, ivory)
    for (let i = -2; i <= 2; i++) s.box(x + a * 0.367, 1.125, z + i * 0.089, 0.426, 0.021, 0.025, copper)
  }
  if (illuminated) s.glow(x, 1.18, z, 2.28, 1.67, 0xffae61)
}

function archiveHall(s: Stage, inner: boolean) {
  if (inner) {
    for (const x of [-7.77, 7.77])
      for (const z of [-13, -7.23, 7.23, 13]) {
        s.post(x, 0.44, z, 0.42, 0.81, iron)
        s.post(x, 0.81, z, 0.455, 0.113, gold)
        s.post(x, 1.011, z, 0.16, 0.28, copper)
        dial(s, x, 1.14, z + 0.245, 0.489, gold, true)
        s.glow(x, 1.211, z + 0.37, 2.74, 2.58, 0xffbc52)
      }
    // Three locks and three scales carved from the same lock wheel.
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 9,
        h = 2.3 + i * 1.33
      s.box(x, h * 0.5, -21.64, h * 0.92, h, 0.81, iron)
      s.box(x, h * 0.5, -21.21, h * 0.83, h * 0.93, 0.145, 0x6b512c)
      for (const a of [-1, 1]) s.box(x + a * h * 0.415, h * 0.5, -21.08, 0.123, h * 0.97, 0.233, gold)
      dial(s, x, h * 0.5, -21.1, h * 0.286, gold, true)
      s.glow(x, h * 0.87, -20.92, h, h * 0.49, 0xffbe48)
    }
    for (const d of [-1, 1])
      for (const z of [-11, 4, 14]) {
        const x = 11.45 * d
        s.box(x, 0.43, z, 1.88, 0.74, 0.93, darkWood)
        s.box(x, 0.92, z, 1.91, 0.3, 0.98, 0x72503b)
        for (const off of [-0.67, 0.67]) s.box(x + off, 0.62, z, 0.16, 1, 0.999, gold)
        s.box(x, 0.74, z + 0.55, 0.31, 0.37, 0.116, gold)
        s.glow(x, 0.99, z, 2.46, 1.25, 0xfaa640)
      }
  } else {
    for (let i = -4; i <= 4; i++) shelf(s, i * 4, -22.78, i % 2 ? 3 : 4, false)
    for (const d of [-1, 1])
      for (const z of [-11, 4, 14]) {
        const x = 11.45 * d
        lectern(s, x, z, true)
        s.lamp(x + d * 1.24, z, 0, 0.92)
        for (let i = 0; i < 5; i++) {
          const angle = i * 0.28
          s.box(
            x - d * 1.13,
            0.047 + i * 0.113,
            z,
            0.687,
            0.084,
            0.486,
            i % 2 === 0 ? 0x7e3024 : 0x305244,
            angle,
          )
          s.box(x - d * 1.13, 0.059 + i * 0.113, z, 0.65, 0.047, 0.504, ivory, angle)
        }
      }
  }
  for (const side of [-1, 1])
    for (const z of [-17, -6, 8, 18]) {
      const x = side * 18.8
      shelf(s, x, z, inner ? 1 : 2, inner)
      s.lamp(x - side * 2.21, z - 0.12, 0, 1.08)
    }
}

function soundHall(s: Stage, studio: boolean) {
  const levels = new T.InstancedMesh(
    cube,
    new T.MeshBasicMaterial({ color: studio ? 0xe473e6 : 0xffbe4d }),
    48,
  )
  const temp = new T.Matrix4()
  const update = (time: number) => {
    for (let i = 0; i < 48; i++) {
      const h = 0.147 + Math.pow(Math.sin(i * 0.46 + time * 1.96), 2) * 0.783
      temp.makeScale(0.193, h, 0.14).setPosition(i < 24 ? -13 : 13, h / 2 + 0.07, (i % 24) * 0.79 - 8.94)
      levels.setMatrixAt(i, temp)
    }
    levels.instanceMatrix.needsUpdate = true
  }
  update(0)
  s.layer.add(levels)
  s.layer.userData.update = update
  for (const side of [-1, 1]) {
    for (const z of [-11, 4, 14]) speaker(s, side * 11.45, z, studio, 0.856)
    for (let i = 0; i < 6; i++)
      speaker(s, side * (1.69 + i * 3.32), -22.8, studio, 1.48 + 0.29 * Math.cos(i * 1.29))
    for (const z of [-15, -9, -3, 3, 9, 15]) {
      const x = side * 17.43
      if (studio) {
        s.box(x, 0.484, z, 2.31, 0.97, 2.84, 0x322239)
        for (let i = -2; i <= 2; i++) {
          s.box(x + i * 0.396, 1.01, z, 0.16, 0.09, 2.36, iron)
          s.hot.add(
            cube,
            x + i * 0.396,
            1.08,
            z + Math.sin(i + z),
            0.27,
            0.12,
            0.21,
            i % 2 ? 0xf582c0 : 0x6ac7fe,
          )
        }
      } else {
        for (const a of [-1, 1]) {
          s.box(x + a * 0.78, 0.443, z, 1.41, 0.88, 0.96, 0x6a142c)
          s.box(x + a * 0.78, 0.997, z - 0.348, 1.45, 0.99, 0.29, 0x811d34)
          s.box(x + a * 0.78, 1.47, z - 0.35, 1.47, 0.077, 0.26, gold)
        }
      }
    }
  }
}

function badSector(s: Stage, quarry: boolean) {
  for (const side of [-1, 1]) {
    for (const z of [-11, 4, 14]) oreVein(s, side * 11.45, z, quarry, 1.06)
    for (let i = 0; i < 11; i++) {
      const v = (i - 5) * 4
      oreVein(s, v, side * 23, quarry, 1 + s.rand() * 1.8)
      oreVein(s, side * 23, v, quarry, 1 + s.rand() * 1.69)
    }
    for (const z of [-14, -4, 8, 18]) {
      const x = side * 17.4
      if (quarry) {
        // Offset shard blocks and half-buried recovery ladders.
        for (let i = 0; i < 3; i++) {
          const y = 0.6 + i * 0.427
          s.box(x + 0.142 * i, y, z, 2.52, 0.5, 2.13, blueSlate, i * 0.071)
          s.hot.add(cube, x + 0.142 * i, y + 0.16, z, 0.107, 0.081, 2.2, 0x6ce4ff)
        }
        for (const off of [-0.41, 0.41])
          s.ray([x + off, 0.094, z + 2], [x + off, 1.78, z + 1.07], 0.054, gold)
        for (let i = 0; i < 6; i++)
          s.box(x, 0.245 + i * 0.264, z + 1.927 - i * 0.142, 0.851, 0.055, 0.091, gold)
      } else {
        for (const off of [-0.67, 0.67]) head(s, x + off, 0.32, z + 0.517, 0.32, 0.28, iron)
        s.box(x, 0.842, z, 2.018, 0.783, 1.33, 0x684838)
        s.box(x, 1.24, z, 2.11, 0.131, 1.39, iron)
        oreVein(s, x, z, quarry, 0.83)
        for (let i = 0; i < 4; i++)
          s.body.add(orb, x + s.rand() - 0.5, 1.4, z + s.rand() * 0.73 - 0.34, 0.4, 0.318, 0.336, 0x342b32)
      }
    }
  }
}

function abbey(s: Stage, chamber: boolean) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      shrine(s, side * (2.1 + i * 4.3), -22.44, side > 0, true)
      shrine(s, side * 18.19, -16 + i * 8, side > 0, true)
    }
    for (const z of [-11, 4, 14]) {
      const x = side * 11.45
      if (chamber) {
        lectern(s, x, z, true)
        for (const a of [-0.89, 0.89]) {
          s.post(x + a, 0.79, z, 0.071, 1.58, gold)
          s.hot.add(orb, x + a, 1.54, z, 0.12, 0.26, 0.12, 0xffe999)
          s.glow(x + a, 1.72, z, 1.87, 2.17, 0xfb9030)
        }
      } else shrine(s, x, z, side > 0, false)
    }
    if (chamber)
      for (const z of [-13.55, 13.55]) {
        for (const a of [-1, 0, 1]) {
          const h = Math.sin(a * 0.5 + z * 0.11) * 0.31 + 0.67
          const x = side * (6.19 + a * 0.35)
          s.post(x, h / 2, z, 0.11, h, ivory)
          s.hot.add(orb, x, h + 0.15, z, 0.085, 0.18, 0.083, 0xffdb86)
          s.glow(x, h + 0.184, z, 1.6, 1.76, 0xff923d)
        }
      }
    if (chamber)
      for (const z of [-16, 16]) {
        const x = side * 15.42
        const color = z > 0 ? (side > 0 ? 0xa180d9 : 0x66e4a3) : side > 0 ? 0x74c2fb : 0xeebb61
        for (const dx of [-1.2, 0, 1.2]) s.post(x + dx, 1.21, z, 0.082, 2.43, gold)
        for (const y of [0.18, 1.27, 2.41]) s.box(x, y, z, 2.6, 0.14, 0.16, gold)
        s.glass.add(cube, x, 1.29, z, 2.38, 2.28, 0.082, color)
        s.glow(x, 1.48, z + 0.38, 3.21, 3.57, color)
      }
  }
  if (!chamber) {
    for (const a of [-1, 1]) {
      s.box(a * 1.26, 2.03, -21.46, 0.32, 4.06, 0.32, stone)
      s.box(a * 1.26, 3.92, -21.46, 0.52, 0.27, 0.52, gold)
    }
    s.box(0, 4.25, -21.46, 3.21, 0.28, 0.53, darkWood)
    s.post(0, 3.72, -21.46, 0.11, 0.83, gold)
    s.body.add(new T.CylinderGeometry(0.45, 0.89, 1.43, 18), 0, 2.73, -21.46, 1, 1, 1, 0xb6874f)
    s.post(0, 2.03, -21.46, 0.98, 0.17, gold)
    s.body.add(orb, 0, 1.88, -21.46, 0.24, 0.28, 0.24, iron)
  }
}

function repository(s: Stage, inner: boolean) {
  for (let i = -4; i <= 4; i++) {
    if (inner && Math.abs(i) < 2) continue
    shelf(s, i * 4.2, -22.31 + 0.011 * i * i, inner ? 3 : 4, true)
  }
  for (const side of [-1, 1]) {
    for (const z of [-16, -8, 0, 8, 16]) {
      shelf(s, side * 18.86, z, 2, true)
      s.lamp(side * 16.64, z, 0, 0.94, true)
    }
    for (const z of [-11, 4, 14]) {
      const x = side * 11.45
      if (inner) {
        s.post(x, 0.486, z, 0.55, 0.97, stone)
        s.post(x, 0.11, z, 0.69, 0.17, gold)
        s.hot.add(barrel, x, 1, z, 0.62, 0.07, 0.62, 0x83efd3)
        s.glass.add(barrel, x, 1.36, z, 0.508, 0.76, 0.508, 0x58edcb)
        s.post(x, 1.78, z, 0.542, 0.079, gold)
        s.box(x, 1.35, z, 0.536, 0.57, 0.09, side > 0 ? 0x164f86 : 0x982615)
        s.box(x, 1.24, z + 0.072, 0.408, 0.211, 0.013, ivory)
        s.glow(x, 1.27, z + 0.38, 2.21, 2.91, 0x7beddc)
      } else {
        s.box(x, 0.464, z, 1.8, 0.928, 1.04, stone)
        s.box(x, 1.217, z, 1.11, 0.791, 0.839, ivory)
        s.box(x, 1.25, z + 0.439, 0.927, 0.562, 0.043, 0x163334)
        for (let i = 0; i < 3; i++)
          s.hot.add(cube, x - 0.065 * i, 1.39 - i * 0.13, z + 0.474, 0.63 - i * 0.13, 0.039, 0.05, 0x7deebe)
        s.glow(x, 1.27, z + 0.51, 2.31, 1.77, 0x49e4aa)
      }
    }
  }
  if (inner) {
    head(s, 0, 2.56, -22.38, 2.51, 0.47, 0x36454b)
    s.body.add(rimWheel, 0, 2.56, -22.08, 2.43, 2.43, 1.53, gold)
    for (let i = 0; i < 7; i++) {
      const theta = (tau * i) / 7,
        x = Math.sin(theta) * 1.78,
        y = 2.56 + Math.cos(theta) * 1.78
      head(s, x, y, -21.95, 0.32, 0.14, gold)
      head(s, x, y, -21.85, 0.21, 0.08, 0x95ffcc, true)
      s.glow(x, y, -21.7, 1.12, 1.12, 0x76ffbf)
    }
    dial(s, 0, 2.56, -22, 0.87, gold, true)
  }
}

function diskTrack(s: Stage) {
  const tracks: T.Mesh[] = []
  for (const side of [-1, 1]) {
    for (const z of [-8.68, 8.68]) {
      const b = new Batch()
      for (let i = 0; i < 18; i++) {
        const theta = (tau * i) / 18
        b.add(
          cube,
          Math.sin(theta) * 7.62,
          0.025,
          Math.cos(theta) * 7.62,
          0.48,
          0.024,
          0.237,
          i % 3 ? 0x488797 : 0xb2feff,
          euler(0, theta),
        )
      }
      b.add(cube, 0, 0.025, 4.57, 0.104, 0.023, 5.41, 0xaefdfd)
      const group = new T.Group()
      b.finish(group, new T.MeshBasicMaterial({ vertexColors: true }))
      const plate = group.children[0] as T.Mesh
      plate.position.set(side * 9, 0, z)
      s.layer.add(plate)
      tracks.push(plate)
    }
    for (const z of [-14, -4, 7, 16]) {
      const x = side * 17.4
      s.post(x, 0.63, z, 0.71, 1.26, iron)
      s.post(x, 1.34, z, 0.76, 0.166, gold)
      s.ray([x, 1.4, z], [x - side * 3.13, 0.441, z + 1.62], 0.322, stone, cube)
      s.hot.add(cube, x - side * 3.13, 0.41, z + 1.62, 0.56, 0.22, 0.39, 0x82dedb)
      s.glow(x - side * 3.13, 0.32, z + 1.62, 2.21, 1.43, 0x4adfff)
    }
  }
  s.layer.userData.update = (t: number) =>
    tracks.forEach((p, i) => (p.rotation.y = (i % 2 === 0 ? 1 : -1) * t * 0.139))
}

function drift(s: Stage, steam: boolean) {
  const geometry = steam ? new T.PlaneGeometry() : new T.RingGeometry(0.95, 1, 28)
  if (!steam) geometry.rotateX(-Math.PI / 2)
  const material = new T.MeshBasicMaterial({
    map: steam ? paint(64, (c) => pool(c, 32, 32, 32, 32, '255,255,255', 0.54)) : null,
    color: steam ? 0xffb773 : 0x8afcd8,
    transparent: true,
    depthWrite: false,
    opacity: steam ? 0.37 : 0.16,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
  })
  const count = steam ? 42 : 72
  const mist = new T.InstancedMesh(geometry, material, count)
  const v = new T.Vector3(),
    scale = new T.Vector3(),
    m = new T.Matrix4()
  const clouds = Array.from({ length: count }, (_, i) => {
    const side = i % 2 ? 1 : -1
    const x = steam ? ((i % 3) - 1) * 13 + s.rand() * 5 - 2.5 : side * (4.15 + s.rand() * 4.4)
    const z = steam
      ? (i % 3 === 1 ? -4 : 0) + s.rand() * 4 - 2
      : (i % 4 < 2 ? 1 : -1) * (3 + s.rand() * 4.9 + (i % 3 === 0 ? 11 : 0))
    return { x, z, phase: s.rand() }
  })
  const u = steam ? face : euler()
  function move(t: number) {
    clouds.forEach(({ x, z, phase }, i) => {
      const age = (phase + t * (steam ? 0.39 : 0.28)) % 1
      const size = Math.sin(age * Math.PI)
      if (steam) {
        scale.set(2.35 * size, 3.5 * size, 1)
        v.set(x + 0.57 * age, age * 2.55 + 0.14, z)
      } else {
        scale.setScalar(0.031 + age * 0.88)
        v.set(x, 0.024, z + 0.087 * age)
      }
      mist.setMatrixAt(i, m.compose(v, u, scale))
    })
    mist.instanceMatrix.needsUpdate = true
  }
  move(0)
  mist.raycast = () => {}
  s.layer.add(mist)
  s.layer.userData.update = move
}

function sump(s: Stage) {
  drift(s, true)
  for (const side of [-1, 1]) {
    for (const z of [-11, 4, 14]) {
      const x = side * 11.45
      s.post(x, 0.429, z, 0.57, 0.88, stone)
      s.ray([x, 0.83, z], [x, 1.361, z], 0.12, copper)
      dial(s, x, 1.33, z + 0.149, 0.563, 0xffbf6e, true)
      s.wire(
        [
          [x, 0.56, z],
          [x + side * 1.64, 0.31, z + 0.2],
          [x + side * 2.58, 0.156, z - 0.23],
          [side * 19, 0.2, z],
        ],
        0.16,
        copper,
      )
    }
    for (let i = 0; i < 8; i++) {
      const z = i * 5.03 - 17.57
      s.post(19.66 * side, 1.21, z, 1.11, 2.43, copper)
      for (const h of [0.24, 1.12, 2.32]) s.post(19.66 * side, h, z, 1.18, 0.148, iron)
      s.hot.add(barrel, 19.66 * side, 2.428, z, 0.912, 0.092, 0.912, 0xff6129)
      s.glow(19.66 * side, 2.73, z, 3.34, 2.31, 0xff5d1f)
    }
  }
  for (const x of [-9, 0, 9]) {
    s.box(x, 1.43, -21.47, 4.47, 2.87, 1.42, 0x573722)
    dial(s, x, 1.67, -20.63, 1.21, 0xffc577)
    for (const side of [-1, 1]) s.post(x + side * 1.77, 1.76, -21.37, 0.42, 3.54, iron)
  }
}

function sluice(s: Stage) {
  drift(s, false)
  const link = new T.TorusGeometry(0.227, 0.05, 5, 12)
  for (const side of [-1, 1]) {
    for (const z of [-16, -5, 6, 17]) {
      const x = side * 9.24
      s.post(x, 0.334, z, 0.24, 0.944, darkWood)
      s.post(x, 0.702, z, 0.281, 0.104, gold)
      s.lamp(x, z, 0.716, 0.549, true)
    }
    const x = side * 14.46
    for (let j = -3; j <= 3; j++) {
      const z = j * 6
      s.post(x, 0.72, z, 0.252, 1.53, darkWood)
      s.post(x, 1.41, z, 0.283, 0.13, copper)
      if (j === 3) continue
      for (let i = 0; i < 17; i++) {
        const y = 1.29 - Math.sin((Math.PI * i) / 17) * 0.89
        s.body.add(link, x, y, z + i * (6 / 17), 1, 0.713, 1, copper, euler(0, tau / 4, i % 2 ? 0.97 : 0))
      }
    }
    for (let j = -2; j <= 2; j++) {
      const xj = j * 8.21
      if (side < 0)
        for (let k = -4; k <= 4; k++) s.box(xj + 0.61 * k, 1.07, -22.59, 0.56, 2.17, 0.36, darkWood)
      if (side < 0) for (const h of [0.55, 1.69]) s.box(xj, h, -22.32, 5.68, 0.19, 0.19, copper)
      s.post(xj + side * 3.14, 1.44, -22.66, 0.48, 2.9, stone)
    }
    // A moored skiff with brass rowlocks.
    for (const z of [-9, 6, 16]) {
      const cx = side * 18.41
      s.body.add(orb, cx, 0.171, z, 1.21, 0.74, 2.77, darkWood)
      s.body.add(orb, cx, 0.762, z, 1.16, 0.14, 2.42, 0x291f1b)
      for (const off of [-1.28, 0, 1.28]) s.box(cx, 0.87, z + off, 1.97, 0.09, 0.391, 0x9e6c46)
      s.lamp(cx, z + 1.83, 0.62, 0.57, true)
    }
  }
}

function fort(s: Stage) {
  for (const side of [-1, 1]) {
    const cloth = side < 0 ? 0x204f9d : 0x96253c
    for (const z of [-15, -9, 9, 15]) {
      const x = side * 6.65
      s.post(x, 0.375, z, 0.47, 0.75, stone)
      s.post(x, 0.74, z, 0.544, 0.122, gold)
      s.post(x, 0.866, z, 0.536, 0.16, iron)
      for (let i = 0; i < 6; i++) {
        const a = (i * tau) / 6
        const h = 0.37 + 0.31 * Math.abs(Math.sin(i + z))
        s.hot.add(
          wedge,
          x + 0.3 * Math.sin(a),
          0.92 + h * 0.33,
          z + 0.3 * Math.cos(a),
          0.186,
          h,
          0.182,
          side > 0 ? 0xff9c37 : 0x53c7fd,
          euler(0, a, 0.09),
        )
      }
      s.glow(x, 1.27, z, 3.37, 3.75, side > 0 ? 0xff7627 : 0x38abff)
    }
    for (const z of [-17, -11, 11, 17]) {
      const x = side * 13.31
      s.post(x, 1.04, z, 0.068, 2.08, gold)
      s.body.add(orb, x, 2.13, z, 0.133, 0.178, 0.133, gold)
      s.box(x - side * 0.584, 1.55, z, 1.162, 0.84, 0.061, cloth)
      s.body.add(cube, x - side * 0.584, 1.54, z, 0.37, 0.37, 0.08, gold, euler(0, 0, tau / 8))
      s.lamp(x + side * 0.77, z, 0, 0.77)
    }
    for (let i = -5; i <= 5; i++) {
      for (const [x, z] of [
        [side * 22.87, i * 4.21],
        [i * 4.21, side * 22.87],
      ]) {
        const tower = i % 2 === 0
        const h = tower ? 2.77 : 1.43
        const horizontal = Math.abs(x) < 22
        s.box(x, h * 0.5, z, horizontal ? 4.21 : 1.49, h, horizontal ? 1.49 : 4.21, stone)
        for (let j = -2; j <= 2; j++)
          s.box(
            x + (horizontal ? j * 0.941 : 0),
            h + 0.279,
            z + (horizontal ? 0 : j * 0.941),
            0.612,
            0.563,
            0.596,
            iron,
          )
        if (tower) {
          s.box(
            x * (horizontal ? 1 : 0.958),
            1.7,
            z * (horizontal ? 0.958 : 1),
            horizontal ? 1.29 : 0.184,
            1.75,
            horizontal ? 0.184 : 1.29,
            x < 0 ? 0x204f9d : 0x96253c,
          )
          s.lamp(x * 0.951, z * 0.951, h - 0.86, 0.93)
        }
      }
    }
  }
}

function expedition(s: Stage) {
  const zone = s.zone
  switch (zone) {
    case 4:
    case 12:
      soundHall(s, zone === 12)
      break
    case 5:
    case 13:
      archiveHall(s, zone === 13)
      break
    case 6:
    case 14:
      badSector(s, zone === 14)
      break
    case 7:
    case 15:
      abbey(s, zone === 15)
      break
    case 8:
    case 16:
      repository(s, zone === 16)
      break
    case 9:
      diskTrack(s)
      break
    case 10:
      sump(s)
      break
    case 11:
      sluice(s)
      break
    case 18:
      for (let j = -3; j <= 3; j++) {
        const x = j * 4.6,
          h = 8.8 - Math.abs(j) * 1.3
        s.box(x, h / 2, -18, 4.3, h, 2.35, iron)
        for (let k = 0; k < h - 1; k++) {
          s.box(x, k + 0.65, -16.71, 3.9, 0.85, 0.25, coal)
          s.box(x, k + 0.68, -16.55, 3.65, 0.08, 0.14, gold)
          for (let n = -3; n <= 3; n++)
            s.hot.add(
              cube,
              x + n * 0.49,
              k + 0.47,
              -16.54,
              0.32,
              0.09,
              0.09,
              (j + n + k) % 3 ? 0x3dbdb6 : 0xffad47,
            )
        }
        s.lamp(x, -18, h, 1, true)
        for (const side of [-1, 1]) {
          const z = j * 4.9
          s.post(18.5 * side, 1.55, z, 1.21, 3.1, iron)
          for (let y = 0; y < 6; y++)
            s.hot.add(barrel, 18.5 * side, 0.4 + y * 0.46, z, 1.25, 0.084, 1.25, y % 2 ? 0xffad47 : 0x56dbd3)
          s.wire(
            [
              [18.5 * side, 3, z],
              [19 * side, 4.6, z + 2],
              [18.5 * side, 3, z + 4.9],
            ],
            0.16,
            copper,
          )
          s.glow(17 * side, 1, z, 5, 5, 0x5fe7ff)
        }
      }
      for (const side of [-1, 1])
        for (let n = 0; n < 3; n++)
          s.wire(
            [
              [side * 16, 3, -18],
              [side * 6, 7.5 + n, -17],
              [0, 8.4, -17],
            ],
            0.12,
            copper,
          )
      break
    case 17:
      fort(s)
      return
  }
  const stonework = zone === 7 || zone === 15 ? 0x6f6c7a : zone === 4 || zone === 5 ? 0x533c33 : iron
  const accent = tints[zone][1]
  for (const side of [-1, 1])
    for (let i = -5; i <= 5; i++) {
      const p = i * 4.12
      for (const [x, z] of [
        [p, side * 23.79],
        [side * 23.79, p],
      ]) {
        const horizontal = Math.abs(x) < 22
        const h = i % 2 === 0 ? 1.8 : 1.31
        s.box(x, h * 0.5, z, horizontal ? 4.24 : 1.26, h, horizontal ? 1.26 : 4.24, stonework)
        s.box(x, h, z, horizontal ? 4.25 : 1.38, 0.125, horizontal ? 1.38 : 4.25, gold)
        s.hot.add(cube, x, h + 0.11, z, horizontal ? 3.55 : 0.049, 0.042, horizontal ? 0.049 : 3.55, accent)
        if (i % 2 !== 0) s.lamp(x * 0.944, z * 0.944, 0.04, 0.964, [7, 8, 9, 11, 14, 15, 16].includes(zone))
      }
    }
}

// Each ruined terminal has a distinct pattern of broken pillars and a floating disk.
export function relayMarker(zone: number) {
  const g = new T.Group(),
    body = new Batch(true),
    lit = new Batch(),
    disk = new T.Group()
  const tint = [0x76ffce, 0xff9955, 0x6acbff, 0x8eadff, 0xf6d777, 0xff7475, 0xe8aeff, 0xffeba7][zone - 1]
  for (const [y, r, h, col] of [
    [0.06, 1.45, 0.15, stone],
    [0.16, 1.17, 0.09, gold],
    [0.28, 0.85, 0.2, iron],
    [0.47, 0.61, 0.3, stone],
    [0.65, 0.72, 0.08, gold],
  ]) {
    body.add(barrel, 0, y, 0, r, h, r, col)
  }
  lit.add(barrel, 0, 0.71, 0, 0.59, 0.05, 0.59, tint)
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.76,
      x = Math.sin(a) * 1.33,
      z = -Math.cos(a) * 1.33
    const levels = 1 + ((zone * 3 + i * 5 + i * i) % 4)
    for (let j = 0; j < levels; j++) {
      body.add(cube, x, 0.33 + 0.38 * j, z, 0.4, 0.35, 0.4, j % 2 ? stone : 0x777165, euler(0, -a))
    }
    const y = 0.17 + 0.38 * levels
    body.add(cube, x, y, z, 0.53, 0.12, 0.53, gold, euler(0, -a))
    lit.add(orb, x, y + 0.14, z, 0.1, 0.14, 0.1, tint)
  }
  const casing = new Batch(true),
    label = new Batch()
  casing.add(cube, 0, 0, 0, 0.78, 0.78, 0.14, 0x17253c)
  casing.add(cube, 0, 0.2, 0, 0.52, 0.31, 0.16, 0xa9bbc5)
  casing.add(cube, 0.13, 0.2, 0, 0.09, 0.2, 0.18, iron)
  label.add(cube, 0, -0.18, 0, 0.58, 0.32, 0.16, tint)
  for (let i = 0; i < 3; i++)
    if ((zone - 1) & (1 << i)) casing.add(cube, (i - 1) * 0.15, -0.18, 0, 0.08, 0.16, 0.18, iron)
  for (const [batch, root] of [
    [body, g],
    [casing, disk],
  ] as const)
    batch.finish(root, new T.MeshLambertMaterial({ vertexColors: true }))
  for (const [batch, root] of [
    [lit, g],
    [label, disk],
  ] as const)
    batch.finish(root, new T.MeshBasicMaterial({ vertexColors: true }))
  g.add(disk)
  disk.position.y = 1.35
  g.userData.update = (t: number) => {
    disk.position.y = 1.35 + 0.09 * Math.sin(t * 2)
    disk.rotation.y = t * 0.9
  }
  return g
}
