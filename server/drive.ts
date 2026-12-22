import { driveDay, driveGoal, driveZone, type DriveStep, type DriveView } from '../shared/drive.js'
import { blankGear } from '../shared/gear.js'
import { pattern } from '../shared/field.js'
import type { Mob, Player } from './simActors.js'
import { tell } from './simTrade.js'

type Run = { step: DriveStep; start: number; until: number; score: [string, number][] }
function enemy(
  id: string,
  name: string,
  x: number,
  z: number,
  hp: number,
  strength: number,
  variant: number,
): Mob {
  const boss = id === 'core'
  return {
    zone: driveZone,
    home: { x, z },
    strength,
    respawnAt: 0,
    threat: new Map(),
    slowUntil: 0,
    immuneUntil: 0,
    attackReady: 0,
    body: { id: 'drive-' + id, name, level: boss ? 42 : 35, boss, variant, x, z, angle: 0, hp, maxHp: hp },
  }
}
const guards = () => [
  enemy('jaw', '황동 절단기', -4, 4, 1150, 64, 0),
  enemy('eye', '청록 추적기', 4, 4, 950, 52, 1),
]
const pylons = () =>
  [-1, 1].map((side) =>
    enemy('relay' + side, (side < 0 ? '서쪽' : '동쪽') + ' 동력 장치', side * 6, -2, 830, 0, 2),
  )
const cycle = [6, 7, 2, 5, 3]
export function drivePattern(m: Mob, target: Player, beat: number, now: number) {
  const fast = m.body.hp <= m.body.maxHp / 2
  const h = pattern(cycle[beat % cycle.length], m.body, target.body, beat, now)
  return {
    ...h,
    name: ['주소선 교차', '섹터 소거', '회전 헤드', '냉각 포트', '반면 덮어쓰기'][beat % cycle.length],
    tip: [
      '붉은 십자 밖으로 이동',
      '표시된 원을 벗어나세요',
      '감시자에게 바짝 붙으세요',
      '청록색 원으로 이동',
      '붉은 반원을 벗어나세요',
    ][beat % cycle.length],
    until: now + (h.shape === 'safe' ? 3100 : fast ? 1900 : 2500),
  }
}
export class Drive {
  step: DriveStep = 'ready'
  start = 0
  until = 0
  units: Mob[] = guards()
  private score = new Map<string, number>()
  constructor(saved?: Run, units?: Mob[]) {
    if (saved && units) {
      this.step = saved.step
      this.start = saved.start
      this.until = saved.until
      this.score = new Map(saved.score)
      this.units = units
    }
  }
  save(): Run {
    return { step: this.step, start: this.start, until: this.until, score: [...this.score] }
  }
  view(id: string, members: number): DriveView {
    return { step: this.step, until: this.until, points: this.score.get(id) ?? 0, members }
  }
  get fighting() {
    return this.step !== 'ready' && this.step !== 'lost' && this.step !== 'won'
  }
  credit(p: Player, n: number, now: number) {
    if (n <= 0 || !p.online || p.body.zone !== driveZone) return
    if (this.step === 'ready') {
      this.step = 'guards'
      this.start = now
      this.until = now + 300000
    }
    if (this.fighting) this.score.set(p.body.id, (this.score.get(p.body.id) ?? 0) + n)
  }
  support(p: Player, patient: Player, n: number, now: number) {
    if (this.fighting && patient !== p && patient.body.zone === driveZone && this.score.has(patient.body.id))
      this.credit(p, n, now)
  }
  limit(m: Mob, hit: number) {
    if (!m.body.boss) return hit
    if (this.step === 'shield') return 0
    if (this.step === 'core') return Math.max(0, Math.min(hit, m.body.hp - m.body.maxHp / 2))
    return hit
  }
  tick(now: number, players: Player[]) {
    if (!this.fighting) {
      if (this.step !== 'ready' && now >= this.until) {
        this.units = guards()
        this.step = 'ready'
        this.start = this.until = 0
        this.score.clear()
      }
      return
    }
    const here = players.filter((p) => p.online && p.body.zone === driveZone)
    const live = this.units.filter((u) => u.body.hp > 0)
    const boss = live.find((u) => u.body.boss)
    if (now >= this.until || (this.step === 'overclock' && !boss)) {
      const won = now < this.until
      this.step = won ? 'won' : 'lost'
      this.until = now + 30000
      this.units = []
      for (const p of here) {
        if (!won) tell(p, '영번 드라이브 시간 초과 · 30초 뒤 다시 도전할 수 있습니다.')
        else if ((this.score.get(p.body.id) ?? 0) < driveGoal)
          tell(p, '영번 드라이브 복구 성공 · 기여 250 미만으로 보상 제외')
        else this.prize(p, now)
      }
      return
    }
    if (this.step === 'guards' && !live.length) {
      this.units = [enemy('core', '영번 감시자', 0, -2, 9600, 86, 3)]
      this.step = 'core'
    } else if (this.step === 'core' && boss && boss.body.hp <= boss.body.maxHp / 2) {
      delete boss.body.hazard
      boss.body.badge = '보호막'
      this.units = [boss, ...pylons()]
      this.step = 'shield'
      for (const p of here) tell(p, '보호막 전개 · 서쪽과 동쪽 동력 장치를 파괴하세요.')
    } else if (this.step === 'shield' && boss && live.length === 1) {
      delete boss.body.badge
      boss.nextSkill = now + 1500
      this.step = 'overclock'
      this.units = [boss]
    }
  }
  private prize(p: Player, now: number) {
    const b = p.body,
      prior = b.drive,
      ms = now - this.start
    const day = driveDay(now),
      first = prior?.day !== day
    b.drive = {
      clears: (prior?.clears ?? 0) + 1,
      best: Math.min(ms, prior?.best ?? Infinity),
      day,
      next: prior?.next ?? 0,
    }
    if (!first && now < b.drive.next) return tell(p, '영번 복구 성공 · 기록 갱신, 보상 재사용 대기 중')
    b.drive.next = now + 600000
    const s = b.gear ?? blankGear(),
      fragments = s.fragments?.slice() ?? Array(8).fill(0),
      originals = s.originals?.slice() ?? Array(8).fill(0)
    fragments[7] += 2
    if (first) originals[7]++
    b.gear = { ...s, fragments, originals }
    b.credits += 750
    tell(
      p,
      '영번 복구 성공 · 750 Cr · 최종 보존고 조각 2개' +
        (first ? ' · 일일 원본 1개' : '') +
        (!prior ? ' · N에서 영번 복구자 칭호 선택 가능' : ''),
    )
  }
}
