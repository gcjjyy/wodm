import { land, offset } from '../shared/continent'
import type { Point, Cmd, Self, View, Intent } from '../shared/protocol'
import { collideGate } from '../shared/community'
import { gearBonus } from '../shared/gear'
import { growth } from '../shared/field'
import { bootBonus } from '../shared/boot'
import { approach, distance, walkSpeed } from '../shared/physics'
export function worldDirection(d: Point, yaw: number): Point {
  const co = Math.cos(yaw),
    si = Math.sin(yaw),
    len = Math.hypot(d.x, d.z) || 1
  return { x: (d.x * co + d.z * si) / len, z: (d.z * co - d.x * si) / len }
}
type Sample = Point & { angle: number; moving: boolean }
type Input = { seq: number; at: number; intent?: Intent }
// Simulate only the owner's locomotion. No hit, cost or inventory event can be predicted.
export class LocalMotion {
  private pending: Input[] = []
  private seq = 0
  private me?: Self
  private gate?: View['social']['siege']['formal']
  private intent?: Intent
  private current: Sample = { x: 0, z: 0, angle: 0, moving: false }
  private last = 0
  private received = 0
  private now = 0
  private horizon = 0
  private walking = false
  private error = { x: 0, z: 0 }
  private step(at: number, end: number, intent: Intent | undefined, pos: Sample) {
    const me = this.me
    if (!me || !intent || !me.hp || end <= at || (me.stunUntil ?? 0) > this.now) return
    const dst = intent.type === 'drive' ? { x: pos.x + intent.x * 10, z: pos.z + intent.z * 10 } : intent
    if (distance(pos, dst) < 0.001) return
    const speed =
      walkSpeed(
        me.race,
        (me.hasteUntil || 0) > this.now,
        (me.slowUntil || 0) > this.now,
        !!me.carrying,
        bootBonus(me).speed + gearBonus(me).speed,
        this.walking,
      ) * growth(me).speed
    pos.angle = me.target ? me.angle : Math.atan2(dst.x - pos.x, dst.z - pos.z)
    const from = { x: pos.x, z: pos.z }
    approach(pos, dst, (speed * (end - at)) / 1000, me.zone)
    if (me.zone === 17) collideGate(pos, from, this.gate)
  }
  push(c: Cmd, at: number): Cmd {
    if (c.type === 'pace') {
      this.sample(at)
      this.walking = c.walking
      return c
    }
    if (c.type === 'move' || c.type === 'drive' || c.type === 'stop' || c.type === 'release') {
      this.sample(at)
      if (c.type === 'drive' || c.type === 'move') this.intent = { type: c.type, x: c.x, z: c.z }
      else if (c.type === 'stop' || this.intent?.type === 'drive') this.intent = undefined
      const seq = ++this.seq
      this.pending.push({ seq, at, intent: this.intent })
      if (this.pending.length > 48) this.pending.shift()
      this.error = { x: 0, z: 0 }
      return { ...c, seq }
    }
    return c
  }
  receive(v: View, at: number) {
    const me = v.me,
      ack = me.ack ?? 0
    let crossed = false
    if (this.me && land(me.zone) && land(this.me.zone) && me.zone !== this.me.zone) {
      this.sample(at)
      const delta = offset(me.zone, this.me.zone)
      if (Math.hypot(this.current.x + delta.x - me.x, this.current.z + delta.z - me.z) < 2) {
        this.current.x += delta.x
        this.current.z += delta.z
        for (const event of this.pending)
          if (event.intent?.type === 'move')
            event.intent = { ...event.intent, x: event.intent.x + delta.x, z: event.intent.z + delta.z }
        this.last = at
        crossed = true
      }
    }
    const reset =
      !this.me ||
      (!crossed && me.zone !== this.me.zone) ||
      me.id !== this.me.id ||
      !me.hp ||
      !this.me.hp ||
      at - this.received > 850
    const expected: Sample = { x: me.x, z: me.z, angle: me.angle, moving: false }
    if (!reset && !crossed) this.sample(at)
    this.me = me
    this.gate = v.social?.siege.formal
    this.now = v.now
    this.received = at
    this.last = at
    if (reset) {
      this.pending = []
      this.intent = me.intent
      this.current = expected
      this.error = { x: 0, z: 0 }
      this.seq = Math.max(ack, this.seq)
      this.horizon = 0
      return
    }
    const processed = this.pending.find((a) => a.seq === ack)
    if (processed) {
      // Elapsed time after the first simulated server step, including both network legs.
      const latency = Math.max(0, Math.min(400, at - processed.at - 50))
      this.horizon = this.horizon ? this.horizon * 0.7 + latency * 0.3 : latency
    }
    this.pending = this.pending.filter((a) => a.seq > ack && at - a.at < 750)
    let intent = me.intent
    let time = at - this.horizon
    if (this.pending.length) time = Math.min(time, this.pending[0].at)
    for (const event of this.pending) {
      this.step(time, event.at, intent, expected)
      intent = event.intent
      time = event.at
    }
    this.step(time, at, intent, expected)
    this.intent = intent
    if (!intent && this.pending.length === 0) this.current.angle = me.angle
    if (distance(this.current, expected) > 2 || (me.stunUntil ?? 0) > v.now) {
      this.current = expected
      this.error = { x: 0, z: 0 }
    } else this.error = { x: expected.x - this.current.x, z: expected.z - this.current.z }
  }
  sample(at: number) {
    const start = this.last
    const p = this.current,
      x = p.x,
      z = p.z
    this.last = Math.max(at, start)
    this.step(start, Math.min(at, this.received + 500), this.intent, p)
    const f = 1 - Math.exp(-Math.max(at - start, 0) / 75)
    const dx = this.error.x * f,
      dz = this.error.z * f
    approach(p, { x: p.x + dx, z: p.z + dz }, Math.hypot(dx, dz), this.me?.zone)
    this.error.x -= dx
    this.error.z -= dz
    p.moving = !!this.intent && (Math.hypot(p.x - x, p.z - z) > 0.0001 || at === start)
    return p
  }
}

// A one-snapshot buffer for other actors. Do not extrapolate a missing target.
export class RemoteMotion {
  private from = { x: 0, z: 0 }
  private to = { x: 0, z: 0 }
  private out = { x: 0, z: 0 }
  private start = 0
  private duration = 0
  private serverTime?: number
  shift(delta: Point) {
    for (const p of [this.from, this.to, this.out]) {
      p.x += delta.x
      p.z += delta.z
    }
  }
  receive(p: Point, serverTime: number, at: number) {
    const elapsed = this.serverTime === undefined ? 0 : serverTime - this.serverTime
    this.serverTime = serverTime
    const current = this.sample(at)
    this.start = at
    this.duration = elapsed > 0 && elapsed < 500 && distance(current, p) < 3 ? Math.min(135, elapsed) : 0
    this.from.x = current.x
    this.from.z = current.z
    this.to.x = p.x
    this.to.z = p.z
  }
  sample(at: number) {
    const t = this.duration ? Math.min(1, Math.max(0, (at - this.start) / this.duration)) : 1
    this.out.x = this.from.x + (this.to.x - this.from.x) * t
    this.out.z = this.from.z + (this.to.z - this.from.z) * t
    return this.out
  }
}

// Local render time runs continuously between snapshots, even on uneven links.
export class PatrolClock {
  private last?: number
  private offset = 0
  private target = 0
  private stamp?: number
  sample(frame: number, server: number) {
    const elapsed = this.last === undefined ? Infinity : frame - this.last
    if (server !== this.stamp) {
      this.target = server - frame
      this.stamp = server
    }
    if (elapsed > 1000) this.offset = this.target
    else this.offset += Math.max(-elapsed * 0.035, Math.min(elapsed * 0.035, this.target - this.offset))
    this.last = frame
    return frame + this.offset
  }
}
