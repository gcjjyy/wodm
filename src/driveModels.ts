import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Each articulating assembly is one draw call with per-vertex metal colours.
class Assembly {
  pieces: T.BufferGeometry[] = []
  add(g: T.BufferGeometry, col: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const c = new T.Color(col)
    const a = g.index ? g.toNonIndexed() : g
    if (a !== g) g.dispose()
    a.rotateX(rx)
    a.rotateY(ry)
    a.rotateZ(rz)
    a.translate(x, y, z)
    const colours = new Float32Array(a.attributes.position.count * 3)
    for (let i = 0; i < colours.length; i += 3) c.toArray(colours, i)
    a.setAttribute('color', new T.BufferAttribute(colours, 3))
    this.pieces.push(a)
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, r = 0) {
    this.add(new T.BoxGeometry(w, h, d), c, x, y, z, 0, 0, r)
  }
  ring(c: number, r: number, t: number, z = 0) {
    this.add(new T.TorusGeometry(r, t, 6, 40), c, 0, 0, z)
  }
  build(parent: T.Group, lit = false) {
    const g = mergeGeometries(this.pieces)
    this.pieces.forEach((a) => a.dispose())
    const mesh = new T.Mesh(
      g,
      lit
        ? new T.MeshBasicMaterial({ vertexColors: true })
        : new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.41, metalness: 0.47 }),
    )
    parent.add(mesh)
    return mesh
  }
}
export function driveModel(v: number) {
  const root = new T.Group(),
    head = new T.Group()
  root.add(head)
  const boss = v === 3,
    pylon = v === 2,
    drone = v === 1
  const gold = 0xe7a95b,
    iron = 0x435267,
    dark = 0x131c2b,
    edge = 0xb3bac5,
    light = pylon ? 0xffbf57 : drone ? 0x44faff : boss ? 0xff5941 : 0xff832a
  const shell = new Assembly(),
    glow = new Assembly(),
    dial = new Assembly()
  const limbs: T.Group[] = []
  if (pylon) {
    for (let j = 0; j < 5; j++)
      shell.add(
        new T.CylinderGeometry(0.59 - j * 0.045, 0.62 - j * 0.045, 0.105, 8),
        j % 2 ? gold : iron,
        0,
        j * 0.11 + 0.06,
        0,
      )
    for (const sign of [-1, 1]) {
      shell.box(iron, sign * 0.39, 0.94, 0, 0.13, 1.15, 0.33)
      glow.box(light, sign * 0.39, 1, 0.18, 0.032, 0.85, 0.03)
      shell.box(gold, sign * 0.31, 1.49, 0, 0.16, 0.38, 0.33, sign * 0.56)
    }
    glow.add(new T.OctahedronGeometry(0.36).scale(0.85, 1.6, 0.85), light, 0, 1, 0)
    dial.ring(gold, 0.52, 0.045)
  } else {
    shell.add(new T.DodecahedronGeometry(0.52).scale(1.16, 0.96, 1), iron)
    shell.add(new T.CylinderGeometry(0.45, 0.51, 0.33, 12), dark, 0, 0, 0.33, Math.PI / 2)
    shell.ring(gold, 0.42, 0.044, 0.51)
    shell.ring(edge, 0.325, 0.023, 0.53)
    glow.add(new T.IcosahedronGeometry(0.222, 1).scale(1, 0.9, 0.47), light, 0, 0, 0.545)
    shell.box(dark, 0, 0, 0.653, 0.061, 0.28, 0.01)
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6
      dial.box(
        j % 3 === 0 ? gold : edge,
        0.354 * Math.cos(a),
        0.354 * Math.sin(a),
        0.552,
        0.077,
        0.032,
        0.026,
        a,
      )
    }
    if (boss || drone) {
      dial.ring(gold, 0.88, 0.042, -0.07)
      dial.ring(iron, 0.97, 0.024, -0.06)
      for (let j = 0; j < 16; j++) {
        const a = (j * Math.PI) / 8,
          r = j % 4 === 0 ? 1.04 : 0.91
        dial.box(
          j % 4 === 0 ? gold : iron,
          Math.cos(a) * r,
          Math.sin(a) * r,
          -0.07,
          j % 4 === 0 ? 0.39 : 0.18,
          0.105,
          0.11,
          a,
        )
      }
    }
    for (const sign of [-1, 1]) {
      shell.box(gold, sign * 0.45, 0.21, 0.19, 0.32, 0.19, 0.47, sign * 0.45)
      if (drone) {
        for (let i = 0; i < 3; i++) {
          shell.box(iron, sign * (0.85 + i * 0.09), 0.21 - i * 0.2, -0.26, 1.15, 0.13, 0.37, sign * 0.19)
          glow.box(light, sign * (1.385 + i * 0.09), 0.32 - i * 0.2, -0.26, 0.14, 0.072, 0.39, sign * 0.19)
        }
      } else {
        const limb = new T.Group(),
          claw = new Assembly()
        head.add(limb)
        limbs.push(limb)
        limb.position.set(sign * 0.55, 0.03, -0.12)
        claw.add(new T.IcosahedronGeometry(0.29), gold)
        claw.box(iron, sign * 0.31, -0.16, 0.04, 0.78, 0.26, 0.29, -sign * 0.45)
        claw.box(edge, sign * 0.65, -0.43, 0.27, 0.24, 0.35, 0.74, sign * 0.24)
        for (const side of [-1, 1])
          claw.add(
            new T.ConeGeometry(0.135, 0.57, 5),
            side < 0 ? gold : edge,
            sign * 0.65 + side * 0.16,
            -0.46,
            0.84,
            1.55,
            side * -0.28,
          )
        claw.build(limb)
      }
      if (!drone)
        for (const z of [-0.32, 0.22]) {
          shell.box(iron, sign * 0.38, -0.45, z, 0.22, 0.66, 0.24, sign * 0.56)
          shell.box(gold, sign * 0.64, -0.71, z, 0.25, 0.22, 0.39)
          shell.box(dark, sign * 0.64, -0.85, z, 0.31, 0.12, 0.55)
        }
    }
    if (boss)
      for (let j = -2; j <= 2; j++)
        shell.add(
          new T.ConeGeometry(0.146, 0.77 - Math.abs(j) * 0.12, 5),
          gold,
          j * 0.18,
          0.58,
          0.1,
          0,
          0,
          -j * 0.23,
        )
  }
  shell.build(head)
  glow.build(head, true)
  const rotor = dial.build(head)
  if (drone) head.scale.setScalar(0.69)
  if (!boss && !pylon && !drone) head.scale.setScalar(0.85)
  root.userData.update = (t: number, moving: boolean, hit: boolean) => {
    head.position.y = pylon
      ? 0
      : drone
        ? 1.06 + Math.sin(t * 3) * 0.1
        : (boss ? 0.93 : 0.79) + (moving ? 0.055 : 0.012) * Math.sin(t * (moving ? 15 : 3))
    rotor.rotation.z = t * (hit ? 2.8 : 0.71)
    if (pylon) {
      rotor.position.y = 1
      rotor.rotation.y = t * 1.7
    }
    head.rotation.x = hit ? -0.19 * Math.sin(t * 18) : 0.02 * Math.sin(t * 2)
    limbs.forEach((l, i) => {
      l.rotation.x = hit ? -0.58 + 0.5 * Math.cos(t * 15 + i) : 0.14 * Math.sin(t * 3 + i * Math.PI)
    })
  }
  root.userData.update(0, false, false)
  return root
}
