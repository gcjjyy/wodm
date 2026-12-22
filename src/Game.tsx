import { relayAt, inRelay } from '../shared/relays'
import { Relay } from './Relay'
import { routeAcross, borders, nearEdge } from '../shared/continent'
import { campState, canCamp, nextDuty } from '../shared/camp'
import { Booth, Camp, type Walk } from './Atlas'
import { routeTo } from '../shared/path'
import { resources, stations, inReach } from '../shared/season'
import { mats } from '../shared/gear'
import { patrol, resident } from '../shared/town'
import { Outbox } from './Outbox'
import { Archive, Dialogue, People } from './Dialogue'
import { Next, Menu, Service, ZoneGuide } from './Actions'
import { guide, type Action } from './guide'
import Season, { SeasonHUD } from './Season'
import Gear from './Gear'
import Dos from './Dos'
import Bestiary from './Bestiary'
import GuildVault from './GuildVault'
import { Field, FieldHUD, PartyTrial } from './Field'
import { Board, PeerActions } from './Board'
import { roads, nearRoad } from '../shared/journey'
import { gearSkill } from '../shared/gear'
import Trial from './Trial'
import Escort, { EscortStatus } from './Escort'
import { LayoutGrid, MessageCircle, Home, BookMarked } from 'lucide-react'
import Expedition from './Expedition'
import Boot from './Boot'
import Social, { SiegeHUD, CommunityHUD } from './Social'
import Market from './Market'
import { isPvP } from '../shared/catalog'
import { Disc3, Store } from 'lucide-react'
import { CameraRig } from './camera'
import { LocalMotion, worldDirection } from './movement'
import { Mountain, LocateFixed, RotateCcw, RotateCw, ZoomIn, ZoomOut, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  Backpack,
  BookOpen,
  Castle,
  Compass,
  FlaskRound,
  X,
  Swords,
  Gem,
  ScrollText,
  LogOut,
  Map,
  MessageSquare,
  Hammer,
  Coins,
} from 'lucide-react'
import type { Cmd, View, Point } from '../shared/protocol'
import { jobs, npcs, races, zones, paths, racial } from '../shared/catalog'
import Scene from './Scene'
import { Portrait, Volume, emblems } from './Creator'
import { SkillBook, CombatBar } from './Combat'
import { defaultKeys, skillKey } from '../shared/skillKeys'
import { chime } from './visual'
import './game.css'
import './adventure.css'
import './combat.css'
type Props = { view: View; send: (cmd: Cmd) => void; quit: () => void }
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const security = (zone: number) =>
  zone === 18 ? '협동 레이드' : zone === 17 ? '길드 점령전' : isPvP(zone) ? '자유 PvP' : '보호 지역'
const weapons = [
  '강철 장검',
  '자기 석궁',
  '명령봉',
  '판독등',
  '쌍단검',
  '양날도끼',
  '공명 하프',
  '유도 소총',
  '해골 지팡이',
  '철제 장창',
]
function Bar({ value, max, cls }: { value: number; max: number; cls: string }) {
  return (
    <div className={'bar ' + cls}>
      <i style={{ width: Math.min(100, (value / max) * 100) + '%' }} />
      <span>
        {cls.toUpperCase()} {value} / {max}
      </span>
    </div>
  )
}

export default function Game({ view: v, send: write, quit }: Props) {
  const [size, setSize] = useState(
    () => [100, 120, 140, 160].find((n) => n === Number(localStorage.getItem('wodm.text'))) ?? 100,
  )
  const [contrast, setContrast] = useState(() => localStorage.getItem('wodm.contrast') === 'on')
  const [calm, setCalm] = useState(() => localStorage.getItem('wodm.calm') === 'on')
  const [rig] = useState(() => new CameraRig())
  const [motion] = useState(() => new LocalMotion())
  const [tracking, track] = useState<{ zone: number; spec: number; mat: number }>()
  const pendingRecipe = useRef<typeof tracking>(undefined)
  const returnCraft = useRef(false)
  const [walking, setWalking] = useState('')
  const path = useRef<{
    zone: number
    steps: Point[]
    until: number
    open?: string
    goal?: number
    next?: number
  } | null>(null)
  function cancelWalk() {
    path.current = null
    setWalking('')
  }
  function send(c: Cmd) {
    if (
      path.current &&
      ['drive', 'move', 'travel', 'stop', 'attack', 'skill', 'ground', 'release', 'road'].includes(c.type)
    )
      cancelWalk()
    write(motion.push(c, performance.now()))
  }
  const { me: m } = v
  const stepTo = (p: Point) => write(motion.push({ type: 'move', x: p.x, z: p.z }, performance.now()))
  const walk: Walk = (p) => {
    const steps = routeTo(m.zone, m, p)
    if (!steps.length) return say('다른 목적지를 선택하세요.')
    P('')
    aimAt(undefined)
    visiting.current = undefined
    setWalking(p.name)
    path.current = { steps, zone: m.zone, until: v.now + 35000, open: p.open }
    stepTo(steps[0])
  }
  const edge = nearEdge(m.zone, m, 4)
  const dangerEdge = borders[m.zone]?.find((e) => e.warn && e.dx * m.x + e.dz * m.z >= 20.99)
  function march(goal: number) {
    P('')
    const exit = routeAcross(m.zone, goal)[0]
    if (!exit) {
      cancelWalk()
      return
    }
    const steps = routeTo(m.zone, m, exit)
    if (!steps.length) {
      cancelWalk()
      return say('이동할 수 있는 길이 없습니다.')
    }
    steps.push({ x: exit.x + exit.dx * 3, z: exit.z + exit.dz * 3 })
    path.current = { steps, goal, zone: m.zone, next: exit.to, until: v.now + 45000 }
    setWalking(zones[goal])
    aimAt(undefined)
    visiting.current = undefined
    stepTo(steps[0])
  }
  useEffect(() => {
    const trip = path.current
    if (!trip) return
    if (m.hp && trip.goal !== undefined && m.zone === trip.next) {
      if (m.zone === trip.goal) {
        cancelWalk()
        return
      }
      return march(trip.goal)
    }
    if (m.zone !== trip.zone || !m.hp || m.field?.practice !== undefined) return cancelWalk()
    if (trip.goal !== undefined && dangerEdge && trip.next === dangerEdge.to) {
      trip.until = v.now + 45000
      return
    }
    if (v.now > trip.until) {
      send({ type: 'stop' })
      say('길 안내를 종료했습니다.')
      return
    }
    if (dist(m, trip.steps[0]) > 0.16) return
    trip.steps.shift()
    if (trip.steps.length) return stepTo(trip.steps[0])
    if (!panel && trip.open?.startsWith('walker-')) {
      const p = patrol(Number(trip.open.slice(7)), v.now)
      if (dist(m, p) > 2.5) {
        const steps = routeTo(0, m, p)
        if (steps.length) {
          trip.steps = steps
          return stepTo(steps[0])
        }
      }
      cancelWalk()
      return choose(trip.open)
    }
    cancelWalk()
    if (!panel && trip.open) {
      if (trip.open.startsWith('npc') || trip.open.startsWith('road-')) choose(trip.open)
      else P(trip.open)
    }
  }, [v.now])
  const crossing = nearRoad(m, v.ballot.active, v.now)
  const [route, setRoute] = useState<{ zone: number; op: 'road' | 'express' }>()
  function takeRoad(zone: number) {
    const r = roads(m.zone, v.ballot.active, v.now).find((x) => x.zone === zone)
    if (!r) return
    if (dist(m, r) > 2.5) {
      walk(r)
      say(
        borders[m.zone]?.some((e) => e.to === zone)
          ? '길을 따라 계속 걸으면 다음 지역에 도착합니다.'
          : '표지 앞에서 통과 버튼을 누르세요.',
      )
      P('')
      return
    }
    setRoute({ zone, op: 'road' })
    P('cross')
  }
  const [aiming, aimAt] = useState<number>()
  useEffect(() => {
    aimAt(undefined)
  }, [m.zone, m.hp <= 0])
  function castGround(point: Point) {
    if (aiming === undefined) return
    send({ type: 'ground', index: aiming, x: point.x, z: point.z })
    aimAt(undefined)
  }
  const [riskZone, risk] = useState(3)
  const [page, openPage] = useState<number>()
  const visiting = useRef<number | undefined>(undefined)
  const [panel, P] = useState(''),
    [npc, talk] = useState(0),
    [other, mark] = useState(''),
    [price, cost] = useState('30'),
    [amount, amt] = useState('1')
  const [chat, setChat] = useState(''),
    [note, say] = useState(''),
    [wide, W] = useState(false)
  const chatbox = useRef<HTMLInputElement>(null),
    log = useRef<HTMLDivElement>(null)
  const latest = useRef({ v, send, panel, trigger, show, act, drink })
  latest.current = { v, send, panel, trigger, show, act, drink }
  const ally = v.players.find((b) => b.id === other)
  const target = v.mobs.concat(v.players).find((b) => b.id === m.target)
  const waiting = Math.max(m.detainedUntil || 0, m.pvpUntil || 0)
  const job = jobs[m.job],
    I = emblems[m.job]
  const atHome = m.zone === 0
  const practice = m.field?.practice !== undefined
  const distancePoint = m.carrying ? { x: 0, z: 15 } : v.disk
  const seconds = (t: number) => Math.max(0, Math.ceil((t - v.now) / 1000))
  function act(a: Action) {
    const [kind, arg] = a.split(':')
    if (kind === 'npc') {
      const i = Number(arg)
      if (npcs[i].zone !== m.zone) {
        visiting.current = i
        requestTravel(npcs[i].zone)
        return
      }
      send({ type: 'stop' })
      talk(i)
      send({ type: 'talk', index: i })
      P('npc')
      chime(365)
      return
    }
    visiting.current = undefined
    if (kind === 'go') return requestTravel(Number(arg))
    if (a === 'story' && panel === 'npc' && npc === 0 && m.exhibit) {
      openPage(0)
      P('letter')
      return
    }
    if (kind === 'clue') {
      openPage(Number(arg))
      P('clue')
      return
    }
    if (kind === 'register') {
      send({ type: 'quest', op: 'register', index: Number(arg) })
      openPage(Number(arg))
      P('letter')
      chime(820)
      return
    }
    if (a === 'exhibit') {
      send({ type: 'exhibit' })
      chime(880)
      return
    }
    if (a === 'hunt') {
      P('')
      const victim = closest(true)
      if (victim) send({ type: 'attack', id: victim.id })
      else say('다음 몬스터가 나타날 때까지 잠시 기다려 주세요.')
      return
    }
    if (a === 'stop') {
      send({ type: 'stop' })
      return
    }
    if (a === 'disk') {
      P('')
      channel()
      return
    }
    P(a)
    chime(390)
  }
  const controls = { view: v, send, act }
  function show(n: string) {
    pendingRecipe.current = undefined
    aimAt(undefined)
    visiting.current = undefined
    P((l) => (n === l ? '' : n))
    chime(390)
  }
  function requestTravel(zone: number) {
    if (practice) {
      P('')
      return say('먼저 연습 종료 [R]를 눌러 주세요.')
    }
    if (zone === 0 && m.zone > 0 && m.zone < 17 && !m.carrying && waiting > v.now) {
      P('escapeDisk')
      return
    }
    if (m.carrying || waiting > v.now) {
      visiting.current = undefined
      P('')
      say(m.carrying ? '디스켓을 남쪽 검수대에 먼저 반납하세요.' : '지역 이동까지 ' + seconds(waiting) + '초')
      return
    }
    if (isPvP(zone)) {
      risk(zone)
      P('risk')
    } else travel(zone)
  }
  function travel(zone: number) {
    P('')
    send({ type: 'travel', zone })
    chime(265)
  }
  function closest(regular = false) {
    return v.mobs
      .filter((b) => (m.zone === 18 ? !(v.drive?.step === 'shield' && b.boss) : !regular || !b.boss))
      .reduce(
        (prev, b) => (!prev || dist(b, m) < dist(prev, m) ? b : prev),
        undefined as View['mobs'][number] | undefined,
      )
  }
  function drink() {
    if (m.hp >= m.maxHp) return say('생명력이 가득 찼습니다.')
    if (!m.potions) return say('물약이 없습니다. 중앙홀 상점에서 구매하세요.')
    if (m.potionAt > v.now) return say('물약 · ' + seconds(m.potionAt) + '초 후 사용 가능')
    send({ type: 'potion' })
  }
  function trigger(index: number, ground = false) {
    aimAt(undefined)
    if (!m.hp) return
    if (panel === 'skills') P('')
    if ((m.stunUntil ?? 0) > v.now) return say('기절 중에는 공격할 수 없습니다.')
    if (index === 6) {
      const remaining = seconds(m.traitAt ?? 0)
      if (remaining) return say(racial[m.race][0] + ' · ' + remaining + '초 후 사용 가능')
      send({ type: 'trait' })
      return
    }
    const s = job.skills[index] && gearSkill(m, job.skills[index])
    if (s) {
      if (s.level > m.level) return say(s.name + ' · Lv.' + s.level + '에 습득')
      if (m.cds[index] > v.now) return say(s.name + ' · ' + seconds(m.cds[index]) + '초 후 사용 가능')
      if (m.mp < s.mp) return say(s.name + ' · MP ' + (s.mp - m.mp) + ' 부족')
      if (s.kind === 'heal' && m.hp === m.maxHp) return say('생명력이 가득 찼습니다.')
      if ((m.skillAt ?? 0) > v.now)
        return say('다음 기술 준비 중 · ' + (((m.skillAt ?? 0) - v.now) / 1000).toFixed(1) + '초')
      if (ground && s.kind === 'aoe') {
        if (!m.zone || m.zone > 16) return say('지면 조준은 사냥터에서만 가능합니다.')
        aimAt(index)
        return
      }
      if (!s.range) return send({ type: 'skill', index, id: '' })
    }
    const aim = target || closest()
    if (!aim) return say(atHome ? '몬스터가 있는 사냥터로 이동하세요. 지도 [M]' : '공격할 몬스터가 없습니다.')
    const id = aim.id,
      pvp = aim.job !== undefined && id === m.target
    if (index < 0) send({ type: 'attack', id, pvp })
    else send({ type: 'skill', id, index, pvp })
  }
  function choose(id: string) {
    if (aiming !== undefined) {
      const mob = v.mobs.find((m) => m.id === id)
      if (mob) castGround(mob)
      else aimAt(undefined)
      return
    }
    if (id === 'relay-' + m.zone && relayAt(m)) {
      const r = relayAt(m)
      if (!inRelay(m)) return walk({ ...r, z: r.z + 1.6 })
      send({ type: 'stop' })
      return P('relay')
    }
    if (id === 'booth') {
      send({ type: 'stop' })
      P('booth')
      return
    }
    if (id === 'camp' || id === 'inspection') {
      send({ type: 'stop' })
      P('camp')
      return
    }
    if (id.startsWith('walker-')) {
      send({ type: 'stop' })
      mark(id)
      P('walker')
      return
    }
    if (id.startsWith('road-')) return takeRoad(Number(id.slice(5)))
    if (id === m.id) return
    if (id.startsWith('npc')) return act(`npc:${Number(id.slice(3))}`)
    if (id === 'pickup' || id === 'deliver') {
      const pt = id === 'pickup' ? v.disk : { x: 0, z: 15 }
      if (pt && dist(m, pt) > 3) {
        send({ type: 'move', ...pt })
        say('가까이 도착한 뒤 다시 선택하세요.')
      } else if (id === 'deliver' && v.escort && !v.escort.eligible) P('shortEscort')
      else send({ type: id })
    } else if (v.players.some((p) => p.id === id)) {
      if (v.desk.duel?.active && v.desk.duel.id === id) return send({ type: 'attack', id, pvp: true })
      mark(id)
      show('player')
    } else if (id === 'drive-core' && v.drive?.step === 'shield') act('hunt')
    else send({ type: 'attack', id })
  }
  function channel() {
    if (m.zone !== 3 || !distancePoint) return
    choose(m.carrying ? 'deliver' : 'pickup')
  }
  useEffect(() => {
    const keys = new Set<string>()
    const move = () => {
      const { send, panel } = latest.current
      if (!keys.size) return
      if (panel || document.activeElement instanceof HTMLInputElement) return release()
      const x = Number(keys.has('d')) - Number(keys.has('a')),
        z = Number(keys.has('s')) - Number(keys.has('w'))
      if (x || z) send({ type: 'drive', ...worldDirection({ x, z }, rig.yaw) })
      else send({ type: 'release' })
    }
    const release = () => {
      if (keys.size) latest.current.send({ type: 'release' })
      keys.clear()
    }
    const down = (e: KeyboardEvent) => {
      if (e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.key === 'Escape') {
        aimAt(undefined)
        keys.clear()
        P('')
        W(false)
        chatbox.current?.blur()
        latest.current.send({ type: 'stop' })
        return
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return
      const { trigger, v, send, show, panel } = latest.current
      if (e.repeat) return
      const k = e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key.toLowerCase()
      if (/^[wasd]$/.test(k) && !panel) {
        keys.add(k)
        move()
        return
      }
      if (e.code === 'Slash' && !panel) {
        e.preventDefault()
        release()
        show('dos')
        return
      }
      if (k === 'enter' && !panel) {
        e.preventDefault()
        release()
        W(true)
        chatbox.current?.focus()
        return
      }
      if (
        k === 'l' ||
        k === 'u' ||
        k === 'n' ||
        k === 'm' ||
        k === 'i' ||
        k === 'k' ||
        k === 'h' ||
        k === 'g' ||
        k === 'j' ||
        k === 'b' ||
        k === 't'
      ) {
        release()
        show(
          (
            {
              l: 'season',
              u: 'gear',
              n: 'field',
              m: 'map',
              i: 'bag',
              k: 'skills',
              h: 'help',
              g: 'social',
              j: 'journal',
              b: 'boot',
              t: 'market',
            } as Record<string, string>
          )[k],
        )
        return
      }
      if (panel) return
      if (k === ' ') {
        e.preventDefault()
        trigger(-1)
      }
      const pressed = skillKey(e.code)
      if (pressed) {
        e.preventDefault()
        const index = (v.me.keys ?? defaultKeys).indexOf(pressed)
        if (index >= 0) trigger(index, e.shiftKey)
        else say(pressed + ' 키가 비었습니다. K에서 기술을 연결하세요.')
        return
      }
      if (k === 'r') {
        if (v.me.field?.practice !== undefined) send({ type: 'field', op: 'exit' })
        else if (v.me.zone > 0 && v.me.zone < 17 && (v.me.pvpUntil ?? 0) > v.now) show('escapeDisk')
        else send({ type: 'travel', zone: 0 })
      }
      if (k === 'q') latest.current.drink()
      if (k === 'e' && v.me.field?.practice === undefined) {
        const b = v.me
        if (inRelay(b)) {
          latest.current.send({ type: 'stop' })
          P('relay')
          return
        }
        const gate = nearRoad(b, v.ballot.active, v.now)
        if (gate) {
          setRoute({ zone: gate.zone, op: 'road' })
          P('cross')
          return
        }
        const available = npcs
          .map((n, i) => ({ i, z: n.zone, d: dist(n, b) }))
          .filter((n) => n.z === b.zone)
          .sort((a, c) => a.d - c.d)
        if (b.zone === 3 && (b.carrying || (v.disk && dist(b, v.disk) <= 3))) latest.current.act('disk')
        else if (available.length) latest.current.act(`npc:${available[0].i}`)
        else latest.current.act(guide(v).action)
      }
    }
    const up = (e: KeyboardEvent) => {
      if (keys.delete(e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key.toLowerCase())) {
        if (!keys.size) latest.current.send({ type: 'release' })
        else move()
      }
    }
    const timer = setInterval(move, 150)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', release)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', release)
    }
  }, [])
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [v.messages.at(-1), wide])
  useEffect(() => {
    const t = setTimeout(() => say(''), 2700)
    return () => clearTimeout(t)
  }, [note])
  useEffect(() => {
    P('')
    if (!returnCraft.current)
      track(pendingRecipe.current?.zone === m.zone ? pendingRecipe.current : undefined)
    pendingRecipe.current = undefined
    if (returnCraft.current && m.zone === 0 && tracking) P('gear')
    returnCraft.current = false
    const i = visiting.current
    visiting.current = undefined
    if (i !== undefined && npcs[i].zone === m.zone) act(`npc:${i}`)
    say(isPvP(m.zone) ? zones[m.zone] + ' · 시민 선공 시 현상금이 붙습니다.' : '')
  }, [m.zone])
  useEffect(() => {
    if (panel === 'gear' && tracking) track(undefined)
  }, [panel])
  function submit(e: React.FormEvent) {
    e.preventDefault()
    const text = chat.trim()
    const shortcuts: Record<string, string> = {
      '/map': 'map',
      '/help': 'help',
      '/dir': 'bag',
      '/skill': 'skills',
      '/지도': 'map',
      '/가방': 'bag',
    }
    if (Object.hasOwn(shortcuts, text.toLowerCase())) show(shortcuts[text.toLowerCase()])
    else if (text) send({ type: 'chat', text })
    setChat('')
    chatbox.current?.blur()
    W(false)
  }
  const recent = v.messages.at(-1)
  useEffect(() => {
    if (!recent || recent.includes(' › ')) return
    if (
      recent.includes('급행') ||
      recent.includes('60 Cr') ||
      recent.includes('직업 과제') ||
      recent.includes('도보 탐사') ||
      recent.includes('파티원만') ||
      recent.includes('잔상') ||
      recent.startsWith('모의 결투') ||
      recent.startsWith('신고 #') ||
      recent.includes('엄폐물') ||
      recent.includes('지면 조준') ||
      recent.endsWith(' 발동') ||
      recent.includes('대기 시간이 지나 취소') ||
      recent.includes('재사용 대기 중인 기술') ||
      recent.includes('가득') ||
      recent.includes('부족합니다.')
    )
      say(recent)
  }, [recent])
  const hitbox = !!panel || !m.hp
  const trade = v.offer
  return (
    <div
      style={{ '--text-scale': size / 100 } as React.CSSProperties}
      className={
        'game' +
        (contrast ? ' contrast' : '') +
        (calm ? ' calm' : '') +
        (size > 100 ? ' largePrint' : '') +
        (panel === 'npc' ? ' speaking' : '') +
        (m.zone !== 0 ? ' away' : '')
      }
    >
      <Scene
        ground={aiming !== undefined ? castGround : undefined}
        calm={calm}
        rig={rig}
        motion={motion}
        view={v}
        choose={choose}
        paused={hitbox}
        send={send}
      />
      <div className="hud" inert={hitbox}>
        <div className="status glass">
          <div className="face">
            <Portrait race={m.race} />
            <b>{m.level}</b>
          </div>
          <div className="vitals">
            <div>
              <strong>{m.name}</strong>
              <small>
                {job.name} +{m.plus}
              </small>
            </div>
            <div className="xpLabel">
              경험치{' '}
              <span>
                {m.xp} / {m.nextXp}
              </span>
            </div>
            <Bar cls="xp" value={m.xp} max={m.nextXp} />
          </div>
        </div>
        {!hitbox && m.field?.practice === undefined && (
          <SeasonHUD
            view={v}
            send={send}
            travel={requestTravel}
            close={() => P('')}
            open={() => P('season')}
          />
        )}
        {!practice && <CommunityHUD view={v} />}
        {aiming !== undefined && (
          <button className="roadCross glass" onClick={() => aimAt(undefined)}>
            {job.skills[aiming].name} · 바닥 선택 ({gearSkill(m, job.skills[aiming]).range}m) · 취소
          </button>
        )}
        <FieldHUD view={v} send={send} />
        {!practice &&
          edge &&
          aiming === undefined &&
          (dangerEdge ? (
            <button
              className="roadCross glass boundary"
              disabled={!!m.carrying || waiting > v.now || (m.shieldUntil ?? 0) > v.now}
              onClick={() => send({ type: 'field', op: 'frontier', zone: dangerEdge.to })}
            >
              ⚔ {zones[dangerEdge.to]} · 다른 플레이어가 공격할 수 있습니다 · 입장
            </button>
          ) : (
            !crossing && (
              <div className="edgeHint glass">
                {edge.dir}쪽 · {zones[edge.to]}{' '}
                {m.carrying
                  ? '운반 중 이동 제한'
                  : waiting > v.now
                    ? '이동 제한 ' + seconds(waiting) + '초'
                    : edge.warn
                      ? '⚔ 분쟁 경계'
                      : '길 따라 계속 이동'}
              </div>
            )
          ))}
        {!practice && crossing && !dangerEdge && aiming === undefined && (
          <button
            className={
              'roadCross glass ' + (borders[m.zone]?.some((e) => e.to === crossing.zone) ? 'travelHint' : '')
            }
            onClick={() => takeRoad(crossing.zone)}
          >
            {crossing.name}{' '}
            {borders[m.zone]?.some((e) => e.to === crossing.zone)
              ? '· 계속 걷기 / 빠른 이동 [E]'
              : '통과 [E]'}
          </button>
        )}
        {m.zone === 17 && <SiegeHUD view={v} send={send} />}
        <div className="camtools glass">
          {(
            [
              ['왼쪽 회전', RotateCcw, () => rig.rotate(120, 0)],
              ['오른쪽 회전', RotateCw, () => rig.rotate(-120, 0)],
              ['내 캐릭터로 복귀 [Home]', LocateFixed, () => rig.reset()],
              ['확대', ZoomIn, () => rig.scale(0.84)],
              ['축소', ZoomOut, () => rig.scale(1.18)],
              ['원경 보기', Mountain, () => rig.panorama()],
            ] as const
          ).map(([label, Icon, action]) => (
            <button key={label} aria-label={label} title={label} onClick={action}>
              <Icon />
            </button>
          ))}
        </div>
        <div className="shortcuts">
          {!practice && npcs.some((n) => n.zone === m.zone) && (
            <button className="glass" onClick={() => act('people')}>
              <MessageCircle />
              주민 찾기
            </button>
          )}
          {m.zone !== 0 && (
            <button className="glass" onClick={() => act('go:0')}>
              <Home />
              {waiting > v.now && m.zone !== 17 && !m.carrying ? '귀환 디스크' : '귀환'}
            </button>
          )}
          {m.zone === 3 && v.disk && !m.carrying && (
            <button className="glass" onClick={() => act('disk')}>
              <Disc3 />
              수송품
            </button>
          )}
        </div>
        <div className="nav">
          <button className="zone glass" onClick={() => show('map')}>
            <Compass />
            <span>
              <strong>{zones[m.zone]}</strong>
              <small className={isPvP(m.zone) ? 'danger' : ''}>
                {security(m.zone)}　
                {m.zone === 0
                  ? m.x < -5
                    ? '서쪽 장터'
                    : m.x > 5
                      ? '동쪽 공방'
                      : '박물관 광장'
                  : v.social.meetup
                    ? '⚑ 파티 합류 지점 · 지도'
                    : paths[m.zone]}
              </small>
            </span>
            <small>M</small>
          </button>
          {practice ? (
            <button className="fieldStop glass" onClick={() => send({ type: 'field', op: 'exit' })}>
              잔상전 · 연습 종료 [R]
            </button>
          ) : walking ? (
            <button className="fieldStop glass walking" onClick={() => send({ type: 'stop' })}>
              {walking} · 이동 중지
            </button>
          ) : inRelay(m) ? (
            <button className="fieldStop glass" onClick={() => choose('relay-' + m.zone)}>
              {relayAt(m).name} · 조사와 휴식 [E]
            </button>
          ) : tracking && tracking.zone === m.zone ? (
            <div className="trackResource">
              <button
                className="fieldStop glass"
                onClick={() => {
                  if ((m.season?.regrow[m.zone - 1] ?? 0) > v.now) {
                    returnCraft.current = !m.carrying && waiting <= v.now
                    requestTravel(0)
                  } else if (inReach(m, 0)) send({ type: 'season', op: 'gather' })
                  else walk({ ...stations[0], name: resources[m.zone - 1] })
                }}
              >
                {(m.season?.regrow[m.zone - 1] ?? 0) > v.now
                  ? '채집 완료 · 공방 귀환'
                  : mats[tracking.mat] + (inReach(m, 0) ? ' 채집하기' : ' 채집지로 걷기')}
              </button>
              <button className="glass" aria-label="채집 안내 종료" onClick={() => track(undefined)}>
                ×
              </button>
            </div>
          ) : canCamp(m.zone) && campState(m, v.now).hits[m.zone - 1] >= 0 ? (
            <button className="fieldStop glass" onClick={() => P('camp')}>
              야영지 · {nextDuty(m, v.now)?.name ?? '보상 받기'} ›
            </button>
          ) : (
            <Next {...controls} />
          )}
          <EscortStatus view={v} open={() => P('escort')} />
          {((m.crime || 0) > 0 || seconds(waiting) > 0) && (
            <div className="danger glass">
              범죄 {m.crime} · 현상금 {m.bounty}{' '}
              {seconds(waiting) > 0 ? '· 이동 제한 ' + seconds(waiting) + '초' : ''}
            </div>
          )}
        </div>
        {target && (
          <button className="enemy glass" onClick={() => send({ type: 'stop' })}>
            <span>
              {target.name}　Lv.{target.level}　<small>공격 중지</small>
            </span>
            <small className="rangeInfo">
              {m.pendingSkill !== undefined
                ? job.skills[m.pendingSkill].name + ' 대기'
                : dist(m, target) <= job.range + 0.001
                  ? '자동 공격'
                  : '사거리 밖'}{' '}
              · {dist(m, target).toFixed(1)} /{' '}
              {m.pendingSkill !== undefined ? gearSkill(m, job.skills[m.pendingSkill]).range : job.range}m
            </small>
            <Bar cls="hp" value={target.hp} max={target.maxHp} />
          </button>
        )}
        {note && !v.mobs.some((b) => b.hazard) && !m.field?.channel && <div className="toast">{note}</div>}
        <div className="actions">
          {v.social.invites.length > 0 && (
            <button className="invitation glass" onClick={() => act('social')}>
              <Users />
              초대 확인
            </button>
          )}
          {(
            [
              ['bag', '가방', 'I', Backpack],
              ['skills', '기술', 'K', BookOpen],
              ['map', '지도', 'M', Map],
              ['journal', '의뢰', 'J', ScrollText],
              ['story', '이야기', '', BookMarked],
              ['menu', '메뉴', '', LayoutGrid],
            ] as const
          ).map(([p, l, k, Icon]) => (
            <button
              className="glass"
              aria-label={p === 'menu' ? '전체 메뉴' : l}
              title={l + (k ? ' [' + k + ']' : '')}
              key={p}
              onClick={() => show(p)}
            >
              <Icon />
              {l}
              {k && <kbd>{k}</kbd>}
              {p === 'menu' && v.social.invites.length > 0 && (
                <b className="invites">{v.social.invites.length}</b>
              )}
            </button>
          ))}
        </div>
        <div className={'chat glass ' + (wide ? 'wide' : '')}>
          <div className="history" ref={log} onClick={() => W(!wide)}>
            {v.desk.news && (
              <div className="talk">
                [공지] {v.desk.news} {v.desk.boost > 0 ? '· 사냥 경험치 +' + v.desk.boost + '%' : ''}
              </div>
            )}
            {v.messages.map((s, i) => (
              <div key={i} className={s.includes(' › ') ? 'talk' : ''}>
                {s}
              </div>
            ))}
          </div>
          <form onSubmit={submit}>
            <MessageSquare />
            <input
              ref={chatbox}
              value={chat}
              onFocus={() => W(true)}
              onChange={(e) => setChat(e.target.value)}
              placeholder="월드 채팅  [Enter]"
              aria-label="월드 채팅"
              maxLength={100}
            />
          </form>
        </div>
        <CombatBar view={v} trigger={trigger} showSkills={() => show('skills')} drink={drink} />
      </div>
      {trade && m.hp > 0 && (
        <div className="trade glass">
          <strong>
            {v.players.find((p) => p.id === (trade.buyer === m.id ? trade.seller : trade.buyer))?.name} · 광석{' '}
            {trade.amount}개 / {trade.price} Cr
          </strong>
          {trade.buyer === m.id ? (
            <button onClick={() => send({ type: 'accept', offerId: trade.id })}>구매 확정</button>
          ) : (
            <small>상대방 확인 중</small>
          )}
          <button onClick={() => send({ type: 'cancel' })}>취소</button>
        </div>
      )}
      {hitbox && (
        <div className="veil" onClick={() => P('')}>
          <article
            role="dialog"
            aria-modal="true"
            key={panel}
            className="window"
            onClick={(e) => e.stopPropagation()}
          >
            {m.hp > 0 && (
              <button className="exit" onClick={() => P('')} aria-label="닫기">
                <X />
              </button>
            )}
            {m.hp <= 0 ? (
              <>
                <h2>기록 신호 소실</h2>
                {m.field?.lastLoss && <p>{m.field.lastLoss}</p>}
                {seconds(m.downUntil ?? 0) > 0 && (
                  <p>
                    동료가 구조할 수 있는 시간 · {seconds(m.downUntil!)}초<br />
                    3m 안에서 구조 키트를 사용하면 체력 25%로 일어납니다.
                  </p>
                )}
                {m.zone !== 17 && m.field?.terminal && (
                  <button
                    className="gold"
                    disabled={waiting > v.now}
                    onClick={() => {
                      P('')
                      send({ type: 'field', op: 'rise' })
                    }}
                  >
                    {zones[m.field.terminal]}에서 부활 {waiting > v.now ? seconds(waiting) + '초 후' : ''}
                  </button>
                )}
                <p>
                  {v.social.siege.formal?.role === 'active' && m.zone === 17
                    ? '성채에서 ' + seconds(v.social.siege.formal.waveAt) + '초 뒤 부활합니다.'
                    : '쓰러졌습니다. 중앙홀에서 다시 시작할 수 있습니다.'}
                </p>
                <button
                  className="gold"
                  disabled={v.social.siege.formal?.role === 'active' && m.zone === 17}
                  onClick={() => {
                    P('')
                    send({ type: 'revive' })
                  }}
                >
                  중앙홀에서 부활
                </button>
              </>
            ) : (
              <>
                {panel === 'escapeDisk' && <Field supplies view={v} send={send} close={() => P('')} />}
                {panel === 'field' && <Field view={v} send={send} close={() => P('')} />}
                {panel === 'dos' && <Dos {...controls} close={() => P('')} />}
                {panel === 'vault' && <GuildVault view={v} send={send} />}
                {panel === 'bestiary' && (
                  <Bestiary view={v} send={send} travel={requestTravel} close={() => P('')} />
                )}
                {panel === 'board' && <Board view={v} send={send} close={() => P('')} />}
                {panel === 'relay' && <Relay {...controls} walk={walk} />}
                {panel === 'camp' && <Camp {...controls} walk={walk} />}
                {panel === 'booth' && (
                  <Booth view={v} send={send} walk={walk} personal={() => P('personal')} />
                )}
                {(panel === 'gear' || panel === 'personal') && (
                  <Gear
                    view={v}
                    send={send}
                    personal={panel === 'personal'}
                    resume={tracking?.spec}
                    source={(zone, spec, mat) => {
                      if (zone === m.zone) {
                        track({ zone, spec, mat })
                        P('')
                      } else {
                        pendingRecipe.current = { zone, spec, mat }
                        requestTravel(zone)
                      }
                    }}
                  />
                )}
                {panel === 'season' && (
                  <Season view={v} send={send} travel={requestTravel} close={() => P('')} />
                )}
                {panel === 'menu' && <Menu {...controls} quit={quit} />}
                {panel === 'people' && <People {...controls} />}
                {panel === 'walker' &&
                  (() => {
                    const n = resident(Number(other.slice(7)), v.now)
                    return (
                      <section className="walkTalk">
                        <small>중앙홀 · 광장 주민</small>
                        <h2>{n.name}</h2>
                        <p>{n.line}</p>
                        <div className="choices">
                          <button className="chosen" onClick={() => act(n.action)}>
                            {n.label}
                          </button>
                          <button onClick={() => act('people')}>다른 주민 찾기</button>
                        </div>
                      </section>
                    )
                  })()}
                {panel === 'outbox' && <Outbox {...controls} />}
                {panel === 'npc' && <Dialogue index={npc} {...controls} />}
                {(panel === 'story' || panel === 'letter') && (
                  <Archive {...controls} initial={panel === 'letter' ? page : undefined} />
                )}
                {(panel === 'shop' || panel === 'forge') && (
                  <Service {...controls} shop={panel === 'shop'} weapon={weapons[m.job]} />
                )}
                {panel === 'escort' && <Escort view={v} send={send} close={() => P('')} />}
                {panel === 'shortEscort' && (
                  <>
                    <h2>호위 시간 부족</h2>
                    <p>지금 반납하면 호위비가 운반자에게 돌아갑니다.</p>
                    <button className="gold" onClick={() => P('escort')}>
                      동행 조건 확인
                    </button>
                    <button
                      className="also"
                      onClick={() => {
                        P('')
                        send({ type: 'deliver' })
                      }}
                    >
                      지금 반납하고 호위비 반환
                    </button>
                  </>
                )}
                {panel === 'trial' && <PartyTrial view={v} send={send} />}
                {panel === 'trial' && (
                  <Trial view={v} send={send} travel={requestTravel} close={() => P('')} />
                )}
                {(panel === 'journal' || panel === 'gallery' || panel === 'clue') && (
                  <Expedition
                    view={v}
                    send={send}
                    close={() => P('')}
                    travel={requestTravel}
                    initialArea={panel === 'clue' ? page : undefined}
                    gallery={panel === 'gallery'}
                    meet={(i) => act(`npc:${i}`)}
                  />
                )}
                {(panel === 'social' || panel === 'siege') && (
                  <Social initialSiege={panel === 'siege'} view={v} send={send} close={() => P('')} />
                )}
                {panel === 'boot' && <Boot view={v} send={send} close={() => P('')} />}
                {(panel === 'market' || panel === 'trading') && (
                  <Market trading={panel === 'trading'} view={v} send={send} close={() => P('')} />
                )}
                {panel === 'map' && (
                  <>
                    <ZoneGuide
                      {...controls}
                      walk={walk}
                      march={march}
                      foot={takeRoad}
                      express={(zone) => {
                        setRoute({ zone, op: 'express' })
                        P('cross')
                      }}
                    />
                  </>
                )}
                {panel === 'cross' && route && (
                  <>
                    <h2>
                      {zones[route.zone]} · {route.op === 'road' ? '도보 이동' : '서쪽 급행'}
                    </h2>
                    <p>
                      {isPvP(route.zone)
                        ? '자유 PvP · 시민 선공 시 범죄 +10, 불법 처치 시 +40. 사망 시 내구도와 경험치를 잃을 수 있습니다.'
                        : '보호 지역 · 다른 수장원에게 공격받지 않습니다.'}
                    </p>
                    <p>
                      {route.op === 'express'
                        ? '서쪽 거점에 바로 도착합니다. 일반 입구로 가는 지도 이동은 무료입니다.'
                        : '통로를 건너 반대편 표지로 이동합니다.'}
                    </p>
                    <button
                      className="gold"
                      disabled={waiting > v.now || m.carrying}
                      onClick={() => {
                        P('')
                        send({ type: 'field', ...route })
                      }}
                    >
                      {m.carrying
                        ? '운반 중 이동 불가'
                        : waiting > v.now
                          ? '이동 제한 ' + seconds(waiting) + '초'
                          : route.op === 'road'
                            ? '통로 건너기'
                            : '60 Cr 지불하고 전송'}
                    </button>
                  </>
                )}
                {panel === 'risk' && (
                  <>
                    <h2>{zones[riskZone]} · 자유 PvP</h2>
                    <p>
                      다른 수장원이 공격할 수 있습니다. 시민을 선공하면 범죄 점수와 현상금이 붙습니다.
                      {riskZone === 3 && ' 사망 시 운반 중인 청색 디스켓을 떨어뜨립니다.'}
                    </p>
                    <p>
                      선공 +10점 · 불법 처치 +40점 · 50점부터 수배
                      <br />
                      몬스터에게 사망하면 경험치 1%와 내구도 3을 잃습니다. 수배 중에는 경험치 2%와 내구도 5를
                      잃습니다. 레벨은 내려가지 않습니다.
                    </p>
                    <button className="gold" onClick={() => travel(riskZone)}>
                      위험을 확인하고 입장
                    </button>
                  </>
                )}
                {panel === 'skills' && <SkillBook view={v} send={send} trigger={trigger} />}
                {panel === 'bag' && (
                  <>
                    <h2>{m.name}의 가방</h2>
                    <p>
                      Lv. {m.level}　{races[m.race].name} {job.name}　·　경험치 {m.xp} / {m.nextXp}
                    </p>
                    <h3>
                      <I />
                      {weapons[m.job]} +{m.plus}
                    </h3>
                    {m.trial?.title && <p>칭호 · {m.trial.title}</p>}
                    <p>
                      {m.broken ? '균열 · ' : ''}강화 보너스 +{m.broken ? 0 : m.plus * 3}% · +3까지 성공률
                      100%
                    </p>
                    <div className="wallet">
                      <Coins />
                      {m.credits} Cr <Gem />
                      광석 {m.ore} <FlaskRound />
                      {m.potions}병
                    </div>
                    <button className="gold" onClick={() => P('gear')}>
                      장비 · 창고 · 제작 [U]
                    </button>
                    <div className="shops bagtools">
                      <button onClick={() => P('market')}>
                        <Store />
                        제작 · 거래소<small>T</small>
                      </button>
                      <button onClick={() => P('boot')}>
                        <Disc3 />
                        부팅 디스켓<small>Lv. 10 · B</small>
                      </button>
                    </div>
                    {atHome ? (
                      <div className="shops">
                        <button onClick={() => act('forge')}>
                          <Hammer />
                          무기 강화 · 수리<small>피시키드</small>
                        </button>
                        <button onClick={() => act('shop')}>
                          <FlaskRound />
                          물약 구매<small>12 Cr</small>
                        </button>
                        {!m.exhibit && (
                          <button onClick={() => act('npc:0')}>
                            <Castle />
                            하늘소와 대화<small>정원 사냥 {Math.min(m.kills, 3)}/3</small>
                          </button>
                        )}
                      </div>
                    ) : (
                      <button className="gold" onClick={() => act('go:0')}>
                        중앙홀로 귀환 [R]
                      </button>
                    )}
                    <button className="return" onClick={quit}>
                      <LogOut /> 캐릭터 선택으로
                    </button>
                  </>
                )}
                {panel === 'help' && (
                  <>
                    <h2>야간 수장원 안내</h2>
                    <section className="readingOptions">
                      <label>
                        창과 대화 글자 크기
                        <select
                          aria-label="창과 대화 글자 크기"
                          value={size}
                          onChange={(e) => {
                            setSize(+e.target.value)
                            localStorage.setItem('wodm.text', e.target.value)
                          }}
                        >
                          {[100, 120, 140, 160].map((n) => (
                            <option value={n} key={n}>
                              {n}%
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        고대비 표시
                        <input
                          type="checkbox"
                          checked={contrast}
                          onChange={(e) => {
                            setContrast(e.target.checked)
                            localStorage.setItem('wodm.contrast', e.target.checked ? 'on' : 'off')
                          }}
                        />
                      </label>
                      <label>
                        전투 섬광 줄이기
                        <input
                          type="checkbox"
                          checked={calm}
                          onChange={(e) => {
                            setCalm(e.target.checked)
                            localStorage.setItem('wodm.calm', e.target.checked ? 'on' : 'off')
                          }}
                        />
                      </label>
                    </section>
                    <p>
                      바닥 클릭 · WASD 이동 / 우클릭 · Esc 정지
                      <br />
                      왼쪽 드래그 · 방향키로 화면 이동
                      <br />
                      오른쪽 드래그로 시점 회전 · 높이 조절
                      <br />
                      휠로 확대 · Home으로 내 캐릭터에 복귀
                      <br />
                      터치 한 손가락 이동 · 두 손가락 회전과 확대
                    </p>
                    <p>
                      몬스터 클릭 · Space로 가까운 적 공격
                      <br />
                      기술 {(m.keys ?? defaultKeys).split('').join(' · ')}　Q 물약
                      <br />
                      K에서 단축키 변경 · 이동하면서 공격 가능
                      <br />E 근처 주민과 대화 · I 가방 및 강화 · K 기술 · M 지도 · R 귀환
                      <br />J 의뢰 수첩 · G 파티와 길드
                      <br />T 부품과 거래소 · B 부팅 디스켓
                      <br />U 장비와 창고 · N 훈련실과 구조 · L 시즌 달력
                      <br />
                      전체 메뉴의 모집 게시판에서 동료 찾기
                    </p>
                    <p>
                      다른 수장원의 이름을 눌러 거래하거나 분쟁 지역에서 공격하세요. 늪 북쪽의 디스켓을 남쪽
                      검수대로 옮기면 보상을 받습니다. 가까이서 E를 누르세요.
                    </p>
                    <p>
                      Enter로 채팅합니다. / 키로 DOS 명령창을 엽니다. DIR, MAP, TYPE, PARTY, COPY, HELP를
                      지원합니다.
                    </p>
                    <a
                      href="https://cafe.naver.com/olddos"
                      target="_blank"
                      rel="noreferrer"
                      className="cafeLink"
                    >
                      <img src="/olddos.png" alt="" />
                      도스박물관 카페 방문 ↗
                    </a>
                    <div className="controls">
                      <Volume />
                      <button className="return" onClick={quit}>
                        <LogOut />
                        캐릭터 선택으로
                      </button>
                    </div>
                  </>
                )}
                {panel === 'player' &&
                  (!ally ? (
                    <p>상대가 자리를 떠났습니다.</p>
                  ) : (
                    <>
                      <h2>{ally.name}</h2>
                      <p>
                        Lv.{ally.level} {jobs[ally.job!].name}　거리 {dist(m, ally).toFixed(1)}m · 현상금{' '}
                        {ally.bounty}
                      </p>
                      {v.social.party?.members.some((q) => q.id === ally.id) &&
                        job.skills.map((s, index) =>
                          s.kind === 'heal' && gearSkill(m, s).level <= m.level ? (
                            <button
                              className="gold"
                              key={index}
                              disabled={
                                !ally.hp ||
                                ally.hp === ally.maxHp ||
                                m.cds[index] > v.now ||
                                m.mp < s.mp ||
                                dist(m, ally) > 10
                              }
                              onClick={() => {
                                send({ type: 'skill', index, id: ally.id })
                                P('')
                              }}
                            >
                              {s.name} · 동료 회복 {s.mp} MP · 10m
                            </button>
                          ) : null,
                        )}
                      <PeerActions view={v} send={send} ally={ally} close={() => P('')} />
                      <h3>광석 판매 · 보유 {m.ore}개</h3>
                      <div className="offer">
                        <label>
                          수량
                          <input type="number" min="1" value={amount} onChange={(e) => amt(e.target.value)} />
                        </label>
                        <label>
                          총 판매가
                          <input type="number" min="1" value={price} onChange={(e) => cost(e.target.value)} />
                        </label>
                      </div>
                      <button
                        className="gold"
                        disabled={
                          !!trade ||
                          dist(m, ally) > 6 ||
                          !(
                            Number.isInteger(+amount) &&
                            +amount > 0 &&
                            +amount <= m.ore &&
                            Number.isInteger(+price) &&
                            +price > 0 &&
                            +price <= 999999
                          )
                        }
                        onClick={() => {
                          send({ type: 'offer', id: ally.id, amount: +amount, price: +price })
                          P('')
                        }}
                      >
                        6m 이내 판매 제안
                      </button>
                      {(isPvP(m.zone) || m.zone === 17) && (
                        <button
                          className="attack"
                          onClick={() => {
                            send({ type: 'attack', id: ally.id, pvp: true })
                            P('')
                          }}
                        >
                          <Swords />
                          {m.zone === 17 ? '상대 길드 공격' : '공격하기 · 시민 선공 시 현상금 부과'}
                        </button>
                      )}
                    </>
                  ))}
              </>
            )}
          </article>
        </div>
      )}
    </div>
  )
}
