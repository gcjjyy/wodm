import { relays } from '../shared/relays'
import { bazaar, booth, nextDuty, canCamp, campSite, campNames } from '../shared/camp'
import { nightWatch, townsfolk, resident, patrol } from '../shared/town'
import { driveModel } from './driveModels'
import { level } from './wilderness'
import { land, offset, borders } from '../shared/continent'
import { landscape } from './landscape'
import { roads } from '../shared/journey'
import { bossFigure } from './bosses'
import { areas } from '../shared/expedition'
import { dangerLayer } from './dangerLayer'
import { dyeColors } from '../shared/field'
import { seasonLayer } from './seasonLayer'
import { socialLayer } from './socialLayer'
import { residents } from './guide'
import { countExhibits, bit, namedReady } from '../shared/expedition'
import { siegeXs, siegeRadius } from '../shared/social'
import { useEffect, useRef } from 'react'
import * as T from 'three'
import { npcs } from '../shared/catalog'
import { makeEffects } from './effects'
import type { View, Entity, Cmd } from '../shared/protocol'
import { villager, civicRole, actor, beast, animate } from './actors'
import type { CameraRig } from './camera'
import { PatrolClock, RemoteMotion, type LocalMotion } from './movement'
import { environmentTint, diskMarker, relayMarker } from './environment'
import { fit, dispose, renderer, chime } from './visual'
import './speech.css'

type Props = {
  rig: CameraRig
  motion: LocalMotion
  view: View
  send: (cmd: Cmd) => void
  choose: (id: string) => void
  calm?: boolean
  ground?: (p: { x: number; z: number }) => void
  paused: boolean
}
type Body = {
  trajectory: RemoteMotion
  group: T.Group
  figure: T.Group
  label: HTMLButtonElement | HTMLDivElement
  bubble?: Bubble
  name: HTMLSpanElement
  hp: HTMLSpanElement
  prev: number
  data: Entity
  px: number
  py: number
}
type Bubble = {
  node: HTMLDivElement
  key: string | number
  expire: number
  x: number
  y: number
  width: number
  height: number
  viewport: number
}

type Obstacle = { x: number; y: number; right: number; bottom: number; control?: boolean }
function placeSpeech(active: Bubble[], w: number, h: number, controls: Obstacle[]) {
  const placed: Obstacle[] = []
  // Let the local line sit closest to its speaker. Move other overlapping lines above it.
  const priority = (b: Bubble) =>
    b.node.classList.contains('self') ? Infinity : typeof b.key === 'number' ? b.key : 0
  active.sort((a, b) => priority(b) - priority(a))
  for (const b of active) {
    if (b.viewport !== w) {
      b.width = b.node.offsetWidth
      b.height = b.node.offsetHeight
      b.viewport = w
    }
    let x = Math.round(T.MathUtils.clamp(b.x - b.width / 2, 7, w - b.width - 7))
    let y = Math.round(b.y - b.height)
    let below = false
    let shifted = false
    const overlaps = (other: Obstacle) => {
      const pad = other.control ? 3 : 10
      return (
        x < other.right + 4 &&
        x + b.width > other.x - 4 &&
        y < other.bottom + pad &&
        y + b.height > other.y - pad
      )
    }
    for (let i = 0; i <= placed.length + controls.length + 2; i++) {
      if (y < 8 && !below) {
        below = true
        y = Math.round(b.y + (typeof b.key === 'string' ? 66 : 47))
      }
      const hit = placed.find(overlaps) ?? controls.find(overlaps)
      if (!hit) break
      // A narrow phone may fit the greeting beside the camera controls.
      if (!shifted && hit.control) {
        const left = Math.floor(hit.x - b.width - 6),
          right = Math.ceil(hit.right + 6)
        if (left >= 7 && b.x - left - b.width < 50) {
          x = left
          shifted = true
          continue
        }
        if (right + b.width <= w - 7 && right - b.x < 50) {
          x = right
          shifted = true
          continue
        }
      }
      y = below ? hit.bottom + 12 : hit.y - b.height - 12
    }
    y = Math.round(T.MathUtils.clamp(y, 8, h - b.height - 8))
    placed.push({ x, y, right: x + b.width, bottom: y + b.height })
    b.node.classList.toggle('below', below)
    b.node.style.transform = 'translate(' + x + 'px,' + y + 'px)'
    b.node.style.setProperty('--tail', Math.round(T.MathUtils.clamp(b.x - x, 13, b.width - 13)) + 'px')
  }
}
function roadSign() {
  const g = new T.Group()
  const metal = new T.MeshStandardMaterial({ color: 0xad8457, metalness: 0.7, roughness: 0.5 })
  const glow = new T.MeshBasicMaterial({ color: 0x75f8cd })
  function box(x: number, y: number, z: number, w: number, h: number, d: number, lit = false) {
    const o = new T.Mesh(new T.BoxGeometry(w, h, d), lit ? glow : metal)
    o.position.set(x, y, z)
    g.add(o)
    return o
  }
  for (const s of [-1, 1]) {
    box(s * 1.2, 0.9, 0, 0.2, 1.8, 0.24)
    box(s * 1.2, 1.85, 0, 0.3, 0.23, 0.3, true)
    box(s * 1.2, 0.18, 0, 0.5, 0.36, 0.5)
    box(s * 0.32, 0.12, 0.7, 0.78, 0.04, 0.13, true).rotation.y = -s * 0.6
  }
  const base = ring(0x5cebc6, 1.38)
  g.add(base)
  g.userData.update = (t: number) => base.scale.setScalar(0.96 + 0.04 * Math.sin(t * 4))
  return g
}
const up = new T.Vector3(0, 1, 0)
function ring(c: number, r: number) {
  const mesh = new T.Mesh(
    new T.RingGeometry(r - 0.045, r, 48),
    new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.92, side: T.DoubleSide }),
  )
  mesh.rotation.x = -Math.PI * 0.5
  return mesh
}
export default function Scene(props: Props) {
  const ref = useRef<HTMLDivElement>(null),
    current = useRef(props)
  current.current = props
  const region = land(props.view.me.zone) ? -1 : props.view.me.zone
  useEffect(() => {
    let zone = current.current.view.me.zone
    const c = ref.current!,
      labels = document.createElement('div')
    let engine: T.WebGLRenderer
    try {
      engine = renderer(c)
    } catch {
      c.innerText = '이 브라우저에서 WebGL을 시작할 수 없습니다. 그래픽 가속을 확인하세요.'
      return
    }
    const canvas = engine.domElement
    const cam = new T.PerspectiveCamera(46, 1, 0.12, 470),
      clean = fit(c, cam, engine)
    const scene = new T.Scene(),
      tint = environmentTint(zone)
    scene.fog = new T.Fog(tint, 65, 155)
    scene.background = new T.Color(tint)
    const seasonal = seasonLayer(scene),
      warnings = dangerLayer(scene)
    let community = socialLayer(scene)
    const effects = makeEffects(scene)
    const terrain = landscape(scene, zone)
    terrain.enter(zone)
    let distant = new Set<string>()
    labels.className = 'labels'
    c.append(labels)
    const models = new Map<string, Body>()
    let controls: Obstacle[] = []
    let measureControls = 0
    function landmarks(zone: number) {
      const still: Entity[] = npcs.flatMap((n, i) =>
        n.zone === zone
          ? [
              {
                ...n,
                id: 'npc' + i,
                race: residents[i].race,
                job: residents[i].job,
                level: 0,
                hp: 1,
                maxHp: 1,
                angle: Math.atan2(-n.x, 4 - n.z),
              },
            ]
          : [],
      )
      const site = relays[zone - 1]
      if (site)
        still.push({
          x: site.x,
          z: site.z,
          name: site.name + ' · 유적',
          id: 'relay-' + zone,
          level: 0,
          hp: 1,
          maxHp: 1,
          angle: 0,
        })
      if (canCamp(zone))
        still.push({
          ...campSite,
          id: 'camp-' + zone,
          name: campNames[zone - 1] + ' · 의뢰',
          angle: 0,
          hp: 1,
          maxHp: 1,
          level: 0,
        })
      if (zone === 3)
        still.push({ name: '남쪽 검수대', id: 'deliver', x: 0, z: 15, level: 0, hp: 1, maxHp: 1, angle: 0 })
      return still
    }
    function residentsHere() {
      const local = landmarks(zone)
      const nearby = (borders[zone] ?? []).flatMap((edge) => {
        const d = offset(zone, edge.to)
        return landmarks(edge.to).map((e) => ({ ...e, x: e.x + d.x, z: e.z + d.z }))
      })
      return { local, nearby }
    }
    let still = residentsHere()
    const points =
      zone === 17
        ? siegeXs.map((x) => {
            const ringMesh = ring(0xffd270, siegeRadius)
            ringMesh.position.set(x, 0.13, 0)
            scene.add(ringMesh)
            return ringMesh
          })
        : []
    const target = ring(0xff744f, 1.05),
      base = ring(0x88f5cf, 0.74),
      dest = ring(0xc7ffe3, 0.5)
    scene.add(target, base, dest)
    let destTime = -Infinity
    const { rig, motion } = current.current
    rig.pan = { x: 0, z: 0 }
    const ray = new T.Raycaster(),
      floor = new T.Plane(up, 0)
    function click(e: MouseEvent) {
      if (current.current.paused) return
      const bounds = canvas.getBoundingClientRect()
      const x = e.clientX - bounds.left,
        y = e.clientY - bounds.top
      let best = 36,
        choice = ''
      for (const [id, m] of models) {
        if (id === current.current.view.me.id || distant.has(id)) continue
        const score =
          (id.startsWith('walker-') ? 1.8 : id.startsWith('camp-') ? 1.3 : 1) *
          Math.hypot((x - m.px) * 1.3, y - m.py)
        if (score < best) {
          choice = id
          best = score
        }
      }
      if (choice && !current.current.ground)
        return current.current.choose(choice.startsWith('camp-') ? 'camp' : choice)
      ray.setFromCamera(new T.Vector2((x / bounds.width) * 2 - 1, 1 - (y / bounds.height) * 2), cam)
      const pt = new T.Vector3()
      if (land(zone)) {
        let lo = 0,
          hi = 0
        while (hi < 350) {
          hi += 1
          ray.ray.at(hi, pt)
          if (pt.y <= level(zone, pt.x, pt.z)) break
          lo = hi
        }
        if (hi >= 350) return
        for (let i = 0; i < 10; i++) {
          const mid = (lo + hi) / 2
          ray.ray.at(mid, pt)
          if (pt.y > level(zone, pt.x, pt.z)) lo = mid
          else hi = mid
        }
      } else if (!ray.ray.intersectPlane(floor, pt)) return
      const limit = land(zone) ? 350 : 21
      const px = T.MathUtils.clamp(pt.x, -limit, limit),
        pz = T.MathUtils.clamp(pt.z, -limit, limit)
      if (current.current.ground) return current.current.ground({ x: px, z: pz })
      dest.position.set(px, level(zone, px, pz) + 0.09, pz)
      destTime = performance.now()
      current.current.send({ type: 'move', x: px, z: pz })
    }
    const unbind = rig.bind(
      canvas,
      () => current.current.paused,
      click,
      () => current.current.send({ type: 'stop' }),
    )
    function add(b: Entity) {
      const isDisk =
        b.id.startsWith('relay-') ||
        b.id === 'inspection' ||
        b.id.startsWith('camp-') ||
        b.id.startsWith('road-') ||
        b.id === 'pickup' ||
        b.id === 'deliver'
      const role = b.id.startsWith('walker-')
        ? Number(b.id.slice(7))
        : b.id === 'booth'
          ? 5
          : b.id.startsWith('npc')
            ? civicRole(Number(b.id.slice(3)))
            : undefined
      const figure =
        role !== undefined
          ? villager(role, role < 6 && nightWatch(current.current.view.now))
          : b.id.startsWith('relay-')
            ? relayMarker(Number(b.id.slice(6)))
            : b.id.startsWith('camp-')
              ? tent()
              : isDisk
                ? b.id.startsWith('road-')
                  ? roadSign()
                  : diskMarker(b.id === 'deliver')
                : b.variant != null
                  ? zone === 18
                    ? driveModel(b.variant)
                    : b.boss && zone !== 17
                      ? bossFigure(
                          Math.max(
                            0,
                            areas.findIndex((a) => a.boss === b.name),
                          ),
                        )
                      : beast(b.variant)
                  : actor(
                      b.race!,
                      b.job!,
                      b.dye === undefined ? undefined : dyeColors[b.dye],
                      b.outfit,
                      b.look,
                    )
      const group = new T.Group()
      if (b.id.startsWith('road-') && land(zone)) figure.scale.setScalar(0.7)
      if (b.boss) figure.scale.multiplyScalar(1.65)
      const shadow = new T.Mesh(
        new T.CircleGeometry(b.boss ? 1.15 : 0.67, 24),
        new T.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0.48, depthWrite: false }),
      )
      shadow.rotation.x = -Math.PI / 2
      if (!zone) shadow.position.set(0.18, 0.052, -0.08)
      shadow.position.y = 0.052
      shadow.scale.y = 0.63
      group.add(figure, shadow)
      group.position.set(b.x, 0.03, b.z)
      figure.rotation.y = b.angle
      scene.add(group)
      const self = b.id === current.current.view.me.id
      const label = self ? document.createElement('div') : document.createElement('button'),
        name = document.createElement('span'),
        hp = document.createElement('span')
      label.className =
        'tag ' +
        (isDisk
          ? 'disk'
          : b.id.startsWith('npc')
            ? 'npc'
            : b.variant != null
              ? 'mob'
              : b.id === current.current.view.me.id
                ? 'self'
                : 'other')
      if (b.id.startsWith('walker-')) {
        label.className = 'tag walker'
        label.setAttribute('aria-label', b.name + '에게 말 걸기')
      }
      if (b.id.startsWith('npc')) {
        const i = Number(b.id.slice(3))
        const badge = document.createElement('small')
        badge.textContent = residents[i].work + ' · 대화'
        label.append(badge)
        label.setAttribute('aria-label', b.name + ' 대화하기 · ' + residents[i].work)
        label.title = npcs[i].role + ' ' + b.name + ' · 대화하기'
      }
      label.append(name, hp)
      if (!self)
        label.onclick = () => {
          if (!distant.has(b.id)) current.current.choose(b.id.startsWith('camp-') ? 'camp' : b.id)
        }
      labels.append(label)
      const m: Body = {
        trajectory: new RemoteMotion(),
        figure,
        group,
        label,
        name,
        hp,
        prev: b.hp,
        data: b,
        px: -999,
        py: -999,
      }
      models.set(b.id, m)
      return m
    }
    function speak(m: Body, text: string, key: string | number, expire = Infinity) {
      if (m.bubble?.key === key) return
      m.bubble?.node.remove()
      m.bubble = undefined
      if (!text) return
      const node = document.createElement('div')
      node.className =
        'speech-bubble ' +
        (typeof key === 'string' ? 'npc' : m.data.id === current.current.view.me.id ? 'self' : 'other')
      node.textContent = text
      node.dir = 'auto'
      node.setAttribute('aria-hidden', 'true')
      labels.append(node)
      m.bubble = { node, key, expire, x: 0, y: 0, width: 0, height: 0, viewport: 0 }
    }
    let prev: View | undefined,
      frame = 0,
      ts = performance.now()
    const position = new T.Vector3()
    function sync(v: View, t: number) {
      points.forEach((mesh, i) => {
        const point = v.social.siege.points[i],
          formal = v.social.siege.formal
        mesh.scale.setScalar(i !== 1 && (formal?.stage === 'towers' || formal?.stage === 'record') ? 2 : 1)
        mesh.material.color.setHex(
          point.contested
            ? 0xff9d38
            : !point.owner
              ? 0xffd270
              : point.owner === (formal?.side ?? v.social.guild?.id)
                ? 0x38eab7
                : 0xff6255,
        )
      })
      distant = new Set(v.horizon?.map((b) => b.id))
      warnings.sync(v)
      const local = still.local
        .filter((n) => n.id.startsWith('npc'))
        .map((n) => ({ n, d: Math.hypot(n.x - v.me.x, n.z - v.me.z) }))
        .sort((a, b) => a.d - b.d)
      const welcome = zone === 0 && !v.me.exhibit && (!bit(v.me.quests?.talked, 0) || v.me.kills >= 3)
      const speaker = welcome ? 'npc0' : local[0]?.d <= 5.3 ? local[0].n.id : null
      const bodies = v.players.concat(
        v.mobs,
        v.horizon ?? [],
        v.me.field?.practice !== undefined ? [] : still.local,
      )
      if (v.me.field?.practice === undefined) {
        for (const e of still.nearby) {
          if (Math.hypot(e.x - v.me.x, e.z - v.me.z) > 54) continue
          bodies.push(e)
          distant.add(e.id)
        }
      }
      const stage = nextDuty(v.me, v.now)
      if (stage?.kind === 'visit' && v.me.field?.practice === undefined)
        bodies.push({ ...stage, id: 'inspection', angle: 0, hp: 1, maxHp: 1, level: 0 })
      if (!zone && v.me.field?.practice === undefined)
        bodies.push({
          ...booth,
          id: 'booth',
          name: '시간제 노점 · ' + bazaar(v.now).label,
          angle: 0,
          hp: 1,
          maxHp: 1,
          level: 0,
          race: 2,
          job: 6,
          look: '220010',
        })
      if (zone === 0 && v.me.field?.practice === undefined)
        townsfolk.forEach((_, i) => {
          const q = patrol(i, v.now),
            x = q.x + offset(zone, 0).x
          if (zone) {
            if (Math.hypot(x - v.me.x, q.z - v.me.z) > 49) return
            distant.add('walker-' + i)
          }
          bodies.push({
            ...resident(i, v.now),
            ...q,
            x,
            id: 'walker-' + i,
            hp: 1,
            maxHp: 1,
            level: 0,
          })
        })
      if (v.me.field?.practice === undefined)
        for (const r of roads(zone, v.ballot.active, v.now)) {
          if (Math.hypot(r.x - v.me.x, r.z - v.me.z) < 14) {
            const edge = borders[zone]?.find((e) => e.to === r.zone)
            bodies.push({
              ...r,
              x: r.x - (edge?.dz ? 2.6 : 0),
              z: r.z - (edge?.dx ? 2.75 : 0),
              id: 'road-' + r.zone,
              angle: edge ? Math.atan2(edge.dx, edge.dz) : 0,
              hp: 1,
              maxHp: 1,
              level: 0,
            })
          }
        }
      if (v.disk)
        bodies.push({ ...v.disk, id: 'pickup', name: '청색 디스켓', hp: 1, maxHp: 1, level: 0, angle: 0 })
      for (const b of bodies) {
        if (!b.attackAt || v.now - b.attackAt > 450 || models.get(b.id)?.data.attackAt === b.attackAt)
          continue
        const target = b.hitId ? bodies.find((q) => q.id === b.hitId) || models.get(b.hitId)?.data : undefined
        if (!current.current.calm && (target || b.effect)) effects.trigger(b, target, b.effect, zone)
      }
      for (const [id, m] of models)
        if (
          !bodies.some(
            (q) =>
              q.id === id && q.dye === m.data.dye && q.outfit === m.data.outfit && q.name === m.data.name,
          )
        ) {
          m.label.remove()
          m.bubble?.node.remove()
          dispose(m.group)
          models.delete(id)
        }
      for (const b of bodies) {
        const m = models.get(b.id) || add(b)
        m.data = b
        if (b.id !== v.me.id && !b.id.startsWith('walker-')) m.trajectory.receive(b, v.now, t)
        if (b.id.startsWith('npc')) {
          const i = Number(b.id.slice(3))
          const call =
            b.id === speaker
              ? welcome && v.me.kills >= 3
                ? '돌아왔군! 불을 켜 보세.'
                : residents[i].call
              : ''
          if (call || m.bubble) speak(m, call, call)
          m.label.classList.toggle('available', namedReady(v.me, i) || (i === 0 && welcome))
        } else if (b.job !== undefined) {
          const line = v.speech?.find((s) => s.id === b.id && s.until > v.now)
          if (line) speak(m, line.text, line.seq, t + line.until - v.now)
          else if (m.bubble) speak(m, '', '')
        }
        const red = (b.redUntil || 0) > v.now || (b.crime || 0) >= 50
        const name =
          (red ? '⚔ ' : '') +
          (b.carrying
            ? '▣ '
            : b.boss
              ? '♛ '
              : b.id.startsWith('npc')
                ? ''
                : b.variant != null
                  ? 'Lv.' + b.level + ' '
                  : '') +
          (b.badge ? '「' + b.badge + '」 ' : '') +
          b.name +
          ((b.downUntil ?? 0) > v.now ? ' · 구조 요청' : '') +
          ((b.stunUntil || 0) > v.now ? ' · 기절' : (b.guardUntil || 0) > v.now ? ' · 방어' : '')
        if (m.name.textContent !== name) m.name.textContent = name
        m.name.style.color = red ? '#ff735e' : b.carrying ? '#60dfff' : ''
        m.hp.style.width = (b.hp / b.maxHp) * 100 + '%'
        m.hp.style.display = b.variant != null || b.hp < b.maxHp ? 'block' : 'none'
        if (m.prev !== b.hp && m.px !== -999) {
          const num = document.createElement('b')
          num.className = 'float ' + (m.prev > b.hp ? 'dmg' : 'heal')
          num.style.left = m.px + 'px'
          num.style.top = m.py - 25 + 'px'
          num.textContent = (b.hp > m.prev ? '+' : '') + (b.hp - m.prev)
          labels.append(num)
          num.onanimationend = () => num.remove()
          if (m.prev > b.hp && (v.me.target === b.id || b.id === v.me.id))
            chime([140, 95, 208][Number(v.me.look?.[3] ?? 0)], 0.035)
        }
        m.prev = b.hp
      }
    }
    const patrolClock = new PatrolClock()
    const maxRatio = engine.getPixelRatio()
    let sampleStart = 0,
      sampled = 0
    function draw(t: number) {
      frame = requestAnimationFrame(draw)
      const v = current.current.view
      if (document.hidden || (land(v.me.zone) ? -1 : v.me.zone) !== region) return
      if (zone !== v.me.zone) {
        const shift = offset(v.me.zone, zone)
        zone = v.me.zone
        terrain.enter(zone)
        still = residentsHere()
        for (const m of models.values()) {
          m.group.position.x += shift.x
          m.group.position.z += shift.z
          m.trajectory.shift(shift)
        }
        dest.position.x += shift.x
        dest.position.z += shift.z
        community.dispose()
        community = socialLayer(scene)
      }
      const dt = Math.min(0.15, (t - ts) / 1000)
      ts = t
      if (prev !== v) {
        motion.receive(v, performance.now())
        sync(v, t)
        prev = v
      }
      const w = c.clientWidth,
        h = c.clientHeight
      const townTime = patrolClock.sample(t, v.now)
      const owner = motion.sample(performance.now())
      const self = models.get(v.me.id)
      if (!self) return
      for (const m of models.values()) {
        const b = m.data,
          p = m.group.position
        const d = Math.hypot(p.x - b.x, p.z - b.z)
        if (b.id.startsWith('walker-')) {
          const pose = patrol(Number(b.id.slice(7)), townTime)
          p.set(pose.x + offset(zone, 0).x, level(0, 0, 0) + 0.03, pose.z + offset(zone, 0).z)
          m.figure.rotation.y = pose.angle
          animate(m.figure, t / 1000, pose.weight > 0, false, false, pose)
          continue
        }
        if (m === self) p.set(owner.x, 0.03, owner.z)
        else {
          const q = m.trajectory.sample(t)
          p.set(q.x, 0.03, q.z)
        }
        p.y += level(zone, p.x, p.z)
        const rotating = (m === self ? owner.angle : b.angle) - m.figure.rotation.y
        m.figure.rotation.y += Math.atan2(Math.sin(rotating), Math.cos(rotating)) * (1 - Math.exp(-dt * 22))
        m.figure.userData.update?.(t / 1000, d > 0.055, v.now - (b.attackAt || 0) < 410, b.hp <= 0)
        animate(
          m.figure,
          t / 1000,
          m === self ? owner.moving || d > 0.12 : d > 0.055,
          v.now - (b.attackAt || 0) < 410,
          b.hp <= 0,
          undefined,
          b.race !== undefined && !b.walking,
        )
      }
      const p = self.group.position
      rig.apply(cam, p, zone)
      base.position.set(p.x, p.y + 0.075, p.z)
      const victim = models.get(v.me.target)
      target.visible = !!victim
      if (victim) {
        const q = victim.group.position
        target.position.set(q.x, q.y + 0.075, q.z)
      }
      effects.update(dt)
      dest.visible = t - destTime < 850
      dest.scale.setScalar(1 + 0.2 * Math.cos(t * 0.015))
      const active: Bubble[] = []
      const tags: { m: Body; x: number; y: number; priority: number }[] = []
      for (const m of models.values()) {
        const p = m.group.position,
          b = m.data
        position.set(p.x, p.y + (b.variant == null ? 2.15 : b.boss ? 3.5 : 1.58), p.z).project(cam)
        const visible =
          (!land(zone) || Math.hypot(p.x - owner.x, p.z - owner.z) < 52) &&
          position.z < 1 &&
          position.z > -1 &&
          Math.abs(position.x) < 1.1 &&
          Math.abs(position.y) < 1.12
        m.label.hidden =
          !visible ||
          distant.has(b.id) ||
          (b.id.startsWith('walker-') && Math.hypot(p.x - owner.x, p.z - owner.z) > 4.6)
        if (m.bubble) {
          if (t >= m.bubble.expire) speak(m, '', '')
          else m.bubble.node.hidden = !visible
        }
        m.group.visible = visible
        if (!visible) {
          m.px = -999
          continue
        }
        const x = ((position.x + 1) * w) / 2,
          y = ((1 - position.y) * h) / 2
        let labelX = x
        if (b.id.startsWith('walker-') && (x < 52 || x > w - 52 || y < 42 || y > h - 100))
          m.label.hidden = true
        if (b.id.startsWith('npc')) {
          const pad = w < 601 ? 41 : 57
          labelX = Math.max(pad, Math.min(w - pad, x))
        }
        if (m.bubble) {
          m.bubble.x = labelX
          m.bubble.y = y - (typeof m.bubble.key === 'string' ? (w <= 800 ? 48 : 57) : 34)
          active.push(m.bubble)
        }
        m.label.style.transform =
          'translate(' + Math.round(labelX) + 'px,' + Math.round(y) + 'px) translate(-50%,-100%)'
        if (!m.label.hidden)
          tags.push({
            m,
            x: labelX,
            y,
            priority:
              m === victim ? 0 : b.boss ? 1 : b.variant != null ? 5 : b.id.startsWith('walker-') ? 4 : 2,
          })
        m.px = x
        position.set(p.x, p.y + 0.88, p.z).project(cam)
        m.py = ((1 - position.y) * h) / 2
      }
      const visibleTags: typeof tags = []
      for (const tag of tags.sort((a, b) => a.priority - b.priority)) {
        if (
          tag.priority >= 4 &&
          visibleTags.some(
            (other) =>
              Math.abs(other.x - tag.x) < (w < 600 ? 76 : 104) &&
              Math.abs(other.y - tag.y) < (other.priority === 2 ? 40 : 26),
          )
        )
          tag.m.label.hidden = true
        else visibleTags.push(tag)
      }
      if (active.length) {
        if (t >= measureControls || active.some((b) => b.viewport !== w)) {
          measureControls = t + 600
          controls = Array.from(
            c.parentElement!.querySelectorAll(
              '.hud .camtools, .hud .objective, .hud .shortcuts, .hud .status, .hud .zone',
            ),
            (el) => {
              const { x, y, right, bottom } = el.getBoundingClientRect()
              return { x, y, right, bottom, control: true }
            },
          )
        }
        placeSpeech(active, w, h, controls)
      }
      // Adapt only the 3D framebuffer. HUD, touch coordinates and projection stay in CSS pixels.
      if (!sampleStart || t - sampleStart > 3000) {
        sampleStart = t
        sampled = 0
      }
      sampled++
      if (t - sampleStart >= 1500) {
        const ms = (t - sampleStart) / sampled,
          ratio = engine.getPixelRatio()
        const next =
          ms > 45 ? Math.max(0.75, ratio - 0.25) : ms < 21 ? Math.min(maxRatio, ratio + 0.125) : ratio
        if (next !== ratio) engine.setPixelRatio(next)
        sampleStart = t
        sampled = 0
      }
      terrain.draw(p, t / 1000, countExhibits(v.me), cam)
      seasonal.sync(v)
      community.sync(v)
      engine.render(scene, cam)
    }
    frame = requestAnimationFrame(draw)
    return () => {
      terrain.close()
      unbind()
      cancelAnimationFrame(frame)
      labels.remove()
      effects.dispose()
      warnings.dispose()
      seasonal.dispose()
      community.dispose()
      dispose(scene)
      clean()
    }
  }, [region])
  return <div className="scene" ref={ref} />
}
function tent() {
  const group = new T.Group()
  function block(x: number, y: number, z: number, w: number, h: number, d: number, color: number, tilt = 0) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color }))
    mesh.position.set(x, y, z)
    mesh.rotation.z = tilt
    group.add(mesh)
  }
  for (const s of [-1, 1]) {
    block(s * 0.7, 1.07, -0.88, 2.46, 0.1, 2.68, 0x486759, -s * 0.96)
    block(s * 0.7, 1.07, 0.38, 2.52, 0.13, 0.14, 0xdaa958, -s * 0.96)
    block(s * 0.97, 0.34, 0.85, 0.61, 0.64, 0.64, 0x9b6f46)
    block(s * 0.97, 0.35, 0.85, 0.66, 0.09, 0.68, 0x493321)
  }
  block(0, 1, -0.99, 0.12, 2, 0.12, 0x65462d)
  block(0, 2, -0.86, 0.15, 0.16, 3, 0xd3ae70)
  block(1.62, 1, 0.48, 0.1, 2, 0.1, 0x553624)
  block(1.62, 1.82, 0.48, 0.34, 0.42, 0.34, 0xffc266)
  block(1.62, 2.07, 0.48, 0.42, 0.08, 0.42, 0x48382c)
  return group
}
