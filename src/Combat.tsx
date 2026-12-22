import { useEffect, useState } from 'react'
import {
  Swords,
  Shield,
  Heart,
  Zap,
  Snowflake,
  ChevronsRight,
  Target,
  Flame,
  Droplets,
  Sparkles,
  FlaskRound,
  LockKeyhole,
  RotateCcw,
  Check,
  Keyboard,
  ArrowLeft,
} from 'lucide-react'
import { jobs, racial, races, type Skill } from '../shared/catalog'
import { availableKeys, defaultKeys, rebind, skillKey } from '../shared/skillKeys'
import type { Cmd, Self, View } from '../shared/protocol'
import { emblems } from './Creator'
import { gearSkill } from '../shared/gear'
import { More } from './Window'
import ResourceOrb from './ResourceOrb'

const icons = {
  hit: Swords,
  aoe: Flame,
  heal: Heart,
  guard: Shield,
  drain: Droplets,
  stun: Zap,
  slow: Snowflake,
  haste: ChevronsRight,
  blink: Target,
  trait: Sparkles,
}
type Technique = Omit<Skill, 'kind'> & { kind: Skill['kind'] | 'trait' }
function techniques(m: Self): Technique[] {
  const [name, desc] = racial[m.race]
  return [
    ...jobs[m.job].skills.map((s) => gearSkill(m, s)),
    { name, desc, range: 0, level: 1, mp: 0, cd: 40, power: 0, kind: 'trait' },
  ]
}
const targetText = (s: Technique) =>
  s.range ? (s.kind === 'aoe' ? '대상 주변' : '적') + ' · ' + s.range + 'm' : '자신'
const cost = (s: Technique) => (s.mp ? 'MP ' + s.mp + '　' : '') + '재사용 ' + s.cd + '초'
const duration = (t: number) => Math.max(0, t < 3000 ? Math.ceil(t / 100) / 10 : Math.ceil(t / 1000))
const cooldown = (v: View, i: number) => duration((i === 6 ? (v.me.traitAt ?? 0) : v.me.cds[i]) - v.now)
const color = (i: number) => (i === 6 ? 'traitKey' : 'art' + i)
type CombatProps = { view: View; trigger: (i: number, ground?: boolean) => void }

export function SkillBook({ view: v, send, trigger }: CombatProps & { send: (cmd: Cmd) => void }) {
  const m = v.me,
    keys = m.keys ?? defaultKeys,
    list = techniques(m)
  const [editing, edit] = useState<number>()
  const [pending, setPending] = useState('')
  const [message, setMessage] = useState('')
  const save = (value: string, text: string) => {
    edit(undefined)
    setMessage(text)
    setPending(value)
    if (value !== keys) send({ type: 'keys', keys: value })
  }
  function assign(k: string) {
    if (editing === undefined) return
    const prev = keys.indexOf(k)
    const changed =
      prev >= 0 && prev !== editing ? '  ·  ' + list[prev].name + ' [' + keys[editing] + ']' : ''
    save(rebind(keys, editing, k), list[editing].name + ' [' + k + ']' + changed)
  }
  useEffect(() => {
    if (editing === undefined) return
    const listen = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.key === 'Tab') return
      const k = skillKey(e.code)
      if (!k && (e.key === 'Enter' || e.key === ' ')) return
      e.stopImmediatePropagation()
      e.preventDefault()
      if (e.repeat) return
      if (e.key === 'Escape') edit(undefined)
      else if (k) assign(k)
    }
    window.addEventListener('keydown', listen, true)
    return () => window.removeEventListener('keydown', listen, true)
  }, [editing, keys])
  if (editing !== undefined) {
    const s = list[editing],
      Icon = icons[s.kind]
    return (
      <section className="skillBook keyEditor">
        <h3>단축키 변경</h3>
        <div className="keyFocus">
          <span className={'skillArt ' + color(editing)}>
            <Icon />
          </span>
          <strong>{s.name}</strong>
          <span>
            현재 <kbd>{keys[editing]}</kbd>
          </span>
        </div>
        <p>새 키를 누르거나 아래에서 고르세요. 사용 중인 키를 고르면 두 기술의 키가 바뀝니다.</p>
        <div className="keyGrid">
          {[...availableKeys].map((k) => {
            const assigned = keys.indexOf(k)
            return (
              <button
                key={k}
                aria-pressed={assigned === editing}
                aria-label={k + ' 키 지정'}
                onClick={() => assign(k)}
              >
                <kbd>{k}</kbd>
                <span>{assigned < 0 ? '비어 있음' : list[assigned].name}</span>
              </button>
            )
          })}
          <button onClick={() => edit(undefined)}>
            <ArrowLeft />
            취소
          </button>
        </div>
      </section>
    )
  }
  return (
    <section className="skillBook">
      <div className="keyTools">
        <span role="status">
          {pending ? (
            pending === keys ? (
              <>
                <Check />
                {message} 저장됨
              </>
            ) : (
              '저장 중…'
            )
          ) : (
            <>
              <Keyboard />키 모양을 누르면 단축키를 바꿀 수 있습니다.
            </>
          )}
        </span>
        <button onClick={() => save(defaultKeys, '기본값')} disabled={keys === defaultKeys}>
          <RotateCcw />
          기본값 복원
        </button>
      </div>
      <div className="skillGrid">
        {list.map((s, i) => {
          const Icon = icons[s.kind],
            locked = m.level < s.level,
            cd = cooldown(v, i)
          return (
            <div key={s.name} className={'skillEntry' + (locked ? ' future' : '')}>
              <span className={'skillArt ' + color(i)}>
                <Icon />
              </span>
              <div className="skillDetails">
                <strong>
                  {s.name}{' '}
                  <small>
                    {i === 6 ? races[m.race].name + ' 전용 · ' : ''}
                    {targetText(s)}
                  </small>
                </strong>
                <span>{s.desc}</span>
                <small>{cost(s)}</small>
                {s.kind === 'aoe' && !locked && (
                  <button className="pointAim" onClick={() => trigger(i, true)}>
                    바닥 골라 쓰기
                  </button>
                )}
              </div>
              <button className="keyEdit" aria-label={s.name + ' 단축키 변경'} onClick={() => edit(i)}>
                <kbd>{keys[i]}</kbd>
                <small>변경</small>
              </button>
              <button
                className="trySkill"
                aria-label={s.name + ' 사용'}
                disabled={locked || !!cd || m.mp < s.mp}
                onClick={() => trigger(i)}
              >
                {locked ? (
                  <>
                    <LockKeyhole />
                    Lv.{s.level}
                  </>
                ) : cd ? (
                  cd + '초'
                ) : m.mp < s.mp ? (
                  'MP 부족'
                ) : (
                  '사용'
                )}
              </button>
            </div>
          )
        })}
      </div>
      <More label="기술 사용법">
        <p>
          단축키를 누르면 선택한 적에게, 선택한 적이 없으면 가까운 몬스터에게 씁니다. 걸으면서도 쓸 수
          있습니다.
        </p>
        <p>
          파티원 이름을 누르면 동료를 회복할 수 있습니다. 넓은 범위 기술은 Shift와 단축키를 함께 누르면 바닥을
          골라 쓸 수 있습니다.
        </p>
      </More>
    </section>
  )
}

export function CombatBar({
  view: v,
  trigger,
  showSkills,
  drink,
}: CombatProps & { showSkills: () => void; drink: () => void }) {
  const m = v.me,
    keys = m.keys ?? defaultKeys,
    list = techniques(m),
    job = jobs[m.job],
    Attack = emblems[m.job]
  const order = list
    .map((_, i) => i)
    .sort((a, b) => availableKeys.indexOf(keys[a]) - availableKeys.indexOf(keys[b]))
  const active = !!m.target
  const potion = duration(m.potionAt - v.now)
  return (
    <div className="combatDock">
      <ResourceOrb kind="hp" value={m.hp} max={m.maxHp} />
      <div className="hotbar glass">
        <button
          className={'ability basic' + (active ? ' engaged' : '')}
          onClick={() => trigger(-1)}
          aria-label="기본 공격"
        >
          <Attack />
          <b>Space</b>
          <small>{active ? '공격 중' : '공격'}</small>
          <span className="tip">
            기본 공격 · {job.range}m
            <small>선택한 적 또는 가까운 몬스터를 계속 공격합니다. Esc로 중지합니다.</small>
          </span>
        </button>
        {order.map((i) => {
          const s = list[i],
            Icon = icons[s.kind],
            cd = cooldown(v, i),
            locked = s.level > m.level,
            low = m.mp < s.mp
          const queued = m.pendingSkill === i
          return (
            <button
              key={s.name}
              aria-label={s.name}
              aria-keyshortcuts={keys[i]}
              onClick={() => trigger(i)}
              className={
                'ability ' + color(i) + (locked ? ' locked' : low ? ' dry' : queued ? ' engaged' : '')
              }
            >
              <Icon />
              <b>{keys[i]}</b>
              <small className="moveName">
                {locked ? 'Lv.' + s.level : low ? 'MP 부족' : queued ? '발동 대기' : s.name}
              </small>
              {cd > 0 && (
                <em>
                  {cd}
                  <i style={{ width: Math.min(100, (100 * cd) / s.cd) + '%' }} />
                </em>
              )}
              <span className="tip">
                <strong>
                  {s.name}　[{keys[i]}]
                </strong>
                <small>{s.desc}</small>
                <small>
                  {targetText(s)}　{cost(s)}
                </small>
                <small>
                  {locked
                    ? 'Lv.' + s.level + '에 습득'
                    : s.range
                      ? '누르면 표적 또는 가까운 몬스터 공격'
                      : '누르면 내게 즉시 적용'}
                </small>
              </span>
            </button>
          )
        })}
        <button className="ability pot" aria-label="붉은 앰풀 사용" onClick={drink}>
          <FlaskRound />
          <b>Q</b>
          <small>회복 {m.potions}</small>
          {potion > 0 && (
            <em>
              {potion}
              <i style={{ width: (100 * potion) / 12 + '%' }} />
            </em>
          )}
          <span className="tip">
            붉은 앰풀　[Q]<small>생명력 18% 회복 · 재사용 12초</small>
          </span>
        </button>
        <button className="learnKeys" aria-label="기술과 단축키 설정" onClick={showSkills}>
          <Keyboard />
          기술 · 단축키 <kbd>K</kbd>
        </button>
      </div>
      <ResourceOrb kind="mp" value={m.mp} max={m.maxMp} />
    </div>
  )
}
