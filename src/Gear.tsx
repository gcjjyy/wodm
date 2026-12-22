import { useState, useEffect, useRef } from 'react'
import {
  Archive,
  Anvil,
  Backpack,
  Box,
  CircleDot,
  Footprints,
  Gem,
  Hand,
  HardHat,
  Lock,
  Shield,
  Shirt,
  Store,
  Sword,
  Wrench,
} from 'lucide-react'
import type { Cmd, View } from '../shared/protocol'
import { jobs } from '../shared/catalog'
import { areas } from '../shared/expedition'
import { itemCount } from '../shared/market'
import {
  archiveBit,
  completedArchive,
  archiveTitle,
  archiveLogs,
  archiveCount,
  archives,
  fragmentCost,
  fragmentChance,
  originalChance,
  traitText,
  blankGear,
  catalogue,
  gearBonus,
  slotsOf,
  grades,
  slotNames,
  mats,
  specialties,
  etchings,
  supplies,
  materialText,
  gatherings,
  optionText,
  masterBase,
  stepFor,
  compareGear,
  pieceStats,
  listed,
  locked,
  compatible,
  canUse,
  needPlan,
  type GearCmd,
  type Piece,
  type GearState,
  type Spec,
} from '../shared/gear'
import { useFresh } from './Window'
import './gear.css'
import { zones } from '../shared/catalog'
type Source = (zone: number, spec: number, mat: number) => void

type Props = { personal?: boolean; source: Source; resume?: number; view: View; send: (cmd: Cmd) => void }
type Action<T> = T extends GearCmd ? Omit<T, 'type' | 'rev'> : never
type Context = { source: Source; view: View; s: GearState; act: (what: Action<GearCmd>) => void }
const icons = [Sword, Shield, HardHat, Shirt, Hand, Footprints, Gem, CircleDot, CircleDot, Backpack]
const tabs = ['내 장비', '만들기', '재료 가공', '창고', '개인 상점', '복원']
const tabIcons = [Backpack, Anvil, Wrench, Box, Store, Archive]
const coins = (n: number) => n.toLocaleString('ko-KR') + ' Cr'
const fmt = (n: number) => +n.toFixed(2)
const describe = (d: Spec) =>
  [d.power && '위력 ' + d.power, d.armor && '방어 ' + d.armor].filter(Boolean).join(' · ')
const name = (i: Piece) => catalogue[i.spec].name + (i.plus ? ' +' + i.plus : '')
const rating = (i: Piece) => {
  const v = pieceStats(i)
  return [
    v.power && '위력 ' + fmt(v.power),
    v.armor && '방어 ' + fmt(v.armor),
    v.heal && '회복 ' + fmt(v.heal * 100) + '%',
    v.speed && '이동 +' + fmt(v.speed),
  ]
    .filter(Boolean)
    .join(' · ')
}
function Icon({ slot, grade }: { slot: number; grade?: number }) {
  const Glyph = icons[slot]
  return (
    <span className={'gearGlyph gearTier' + (grade ?? 'None')}>
      <Glyph />
    </span>
  )
}
function Confirm({
  label,
  action,
  disabled = false,
}: {
  label: string
  action: () => void
  disabled?: boolean
}) {
  const [ready, ask] = useState(false)
  if (!ready || disabled)
    return (
      <button disabled={disabled} onClick={() => ask(true)}>
        {label}
      </button>
    )
  return (
    <div className="gearChoices">
      <button onClick={() => ask(false)}>취소</button>
      <button
        className="gearCommit"
        onClick={() => {
          ask(false)
          action()
        }}
      >
        {label} 확정
      </button>
    </div>
  )
}
function ItemRow({
  i,
  active,
  sub,
  onClick,
}: {
  i: Piece
  active?: boolean
  sub?: string
  onClick: () => void
}) {
  const d = catalogue[i.spec]
  return (
    <button className="gearRow" aria-pressed={active} onClick={onClick}>
      <Icon slot={i.slot ?? d.slot} grade={d.grade} />
      <span>
        <strong>{name(i)}</strong>
        <small>
          {i.cracked
            ? '균열'
            : !i.durability
              ? '수리 필요'
              : (sub ?? grades[d.grade] + ' · 내구 ' + i.durability)}
        </small>
      </span>
      {i.locked && <Lock />}
    </button>
  )
}
function Price({ title, action }: { title: string; action: (price: number) => void }) {
  const [amount, set] = useState('250')
  const price = Number(amount)
  return (
    <details className="gearPrice">
      <summary>{title}</summary>
      <div className="gearChoices">
        <input
          inputMode="numeric"
          aria-label={title + ' 가격'}
          value={amount}
          onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        <Confirm key={price} disabled={price < 2} label={coins(price)} action={() => action(price)} />
      </div>
      <small>중앙홀을 떠나거나 접속을 종료하면 자동 취소됩니다.</small>
    </details>
  )
}

function Hold({ act, view, s, i }: Context & { i: Piece }) {
  const [revision, start] = useState<number | null>(null)
  const stop = () => start(null)
  useEffect(() => {
    window.addEventListener('blur', stop)
    document.addEventListener('visibilitychange', stop)
    return () => {
      window.removeEventListener('blur', stop)
      document.removeEventListener('visibilitychange', stop)
    }
  }, [])
  const sent = useRef(-1)
  useEffect(() => {
    if (revision === null || s.rev < revision) return
    if (s.rev !== revision || s.hold?.id !== i.id) return stop()
    if (view.now >= s.hold.start + 1000 && sent.current !== revision) {
      sent.current = revision
      stop()
      act({ op: 'enhance', id: i.id })
    }
  }, [revision, s.rev, s.hold, i.id, view.now, act])
  function begin() {
    if (revision !== null) return
    start(s.rev + 1)
    act({ op: 'hold', id: i.id })
  }
  return (
    <button
      className={'gearRisk' + (revision !== null ? ' gearHolding' : '')}
      onPointerDown={(e) => {
        if (e.button === 0 && e.isPrimary) {
          e.currentTarget.setPointerCapture(e.pointerId)
          begin()
        }
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault()
          if (!e.repeat) begin()
        }
      }}
      onKeyUp={stop}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      파괴 위험 · 1초 눌러 강화
    </button>
  )
}

function Upgrade(ctx: Context & { i: Piece }) {
  const {
    s,
    view: { me, now },
    i,
    act,
  } = ctx
  const rule = stepFor(i)
  if (!rule) return null
  const step = i.plus + 1,
    fuses = itemCount(me, 'fuse')
  const other = s.items.find(
    (p) =>
      p.id !== i.id &&
      p.slot === undefined &&
      !p.stored &&
      catalogue[p.spec].slot === 0 &&
      canUse(catalogue[p.spec], me) &&
      !p.cracked &&
      p.durability &&
      !listed(s, p.id),
  )
  const low = me.credits < rule.credits || !fuses || (step >= 5 && !s.stock[7])
  return (
    <div className="gearForge">
      <b>
        +{step} 강화 · {coins(rule.credits)}
      </b>
      <small>강화 후 {rating({ ...i, plus: step })}</small>
      <small>
        정비 퓨즈 {fuses}/1{step >= 5 ? ' · 금선 ' + s.stock[7] + '/1' : ''}
      </small>
      <p>
        성공 {rule.success}%{rule.keep ? ' · 유지 ' + rule.keep + '%' : ''}
        {rule.lower ? ' · −1 하락 ' + rule.lower + '%' : ''}
        {rule.crack ? ' · 균열 ' + rule.crack + '%' : ''}
        {rule.destroy ? <em> · 파괴 {rule.destroy}%</em> : null}
      </p>
      {i.slot === 0 && <small>예비 무기 · {other ? name(other) : '없음'}</small>}
      {locked(i, now) ? (
        <small>잠금 보호 중</small>
      ) : low ? (
        <small>재료나 크레딧이 부족합니다.</small>
      ) : step >= 7 ? (
        <Hold {...ctx} />
      ) : step >= 4 ? (
        <Confirm label={'+' + step + ' 강화'} action={() => act({ op: 'enhance', id: i.id })} />
      ) : (
        <button onClick={() => act({ op: 'enhance', id: i.id })}>안전 강화</button>
      )}
    </div>
  )
}

function Compare({ me, piece }: { me: View['me']; piece: Piece }) {
  const d = catalogue[piece.spec]
  return (
    <div className="gearDiff">
      <strong>{canUse(d, me) ? '교체 시 변화' : '착용 조건 충족 후 변화'} · 세트 포함</strong>
      {(d.slot === 7 ? [7, 8] : [d.slot]).map((slot) => {
        const diff = compareGear(me, piece, slot)
        const stats = (
          [
            ['위력', diff.power],
            ['방어', diff.armor],
            ['이동', diff.speed],
            ['회복', diff.heal * 100],
          ] as const
        ).filter(([, n]) => fmt(n) !== 0)
        return (
          <div key={slot}>
            {slotNames[slot]} · {diff.old ? name(diff.old) : '빈칸'}
            <br />
            {stats.length
              ? stats.map(([label, n]) => (
                  <span className={n > 0 ? 'diffUp' : 'diffDown'} key={label}>
                    {label} {n > 0 ? '+' : ''}
                    {fmt(n)}
                    {label === '회복' ? '%p' : ''}
                  </span>
                ))
              : '능력치 동일'}
          </div>
        )
      })}
    </div>
  )
}
function Detail(ctx: Context & { i: Piece }) {
  const {
    i,
    s,
    view: { me, now, social },
    act,
  } = ctx
  const d = catalogue[i.spec],
    id = i.id
  const protectedItem = locked(i, now)
  const free = (social.publicWorks?.freeUntil ?? 0) > now
  const damaged = i.cracked || !i.durability
  const equipped = i.slot !== undefined
  return (
    <div className="gearDetail">
      <div className="gearLine">
        <b>{name(i)}</b>
        <small>
          {grades[d.grade]} · {slotNames[i.slot ?? d.slot]}
        </small>
      </div>
      <p>{rating(i)}</p>
      {!equipped && <Compare me={me} piece={i} />}
      {d.grade === 4 && (
        <b>
          {archives[d.region].name} · 활성 {archiveCount(s, d.region)}/3
        </b>
      )}
      {d.effect && <em>{d.effect}</em>}
      <small>
        Lv. {d.level} · {d.jobs?.map((j) => jobs[j].name).join(' / ') ?? '공용'} ·{' '}
        {equipped ? '착용 중' : '가방'}
      </small>
      <small>
        제작 {i.maker}
        {i.stamp !== undefined ? ' · ' + etchings[i.stamp] : ''}
        {i.lining ? ' · 무음 안감' : ''}
      </small>
      <small>{i.cracked ? '균열로 사용 불가' : '내구도 ' + i.durability + '/100'}</small>
      {listed(s, id) ? (
        <button onClick={() => act({ op: 'cancel', key: s.offers.find((o) => o.piece?.id === id)!.key })}>
          판매 취소
        </button>
      ) : (
        <>
          <div className="gearChoices">
            {equipped ? (
              <button className="gearCommit" onClick={() => act({ op: 'remove', id })}>
                착용 해제
              </button>
            ) : (
              <>
                {slotNames.map(
                  (label, slot) =>
                    compatible(d, slot) && (
                      <button
                        key={slot}
                        className="gearCommit"
                        disabled={!!damaged || !canUse(d, me)}
                        onClick={() => act({ op: 'equip', id, slot })}
                      >
                        {d.slot === 7 ? label + ' ' : ''}착용
                      </button>
                    ),
                )}
                <button onClick={() => act({ op: 'store', id })}>창고로</button>
              </>
            )}
            <button onClick={() => act({ op: 'lock', id })}>{i.locked ? '잠금 해제' : '잠금'}</button>
          </div>
          {i.locked ? (
            <small>잠금 해제 후 10분간 보호됩니다.</small>
          ) : protectedItem ? (
            <small>보호 중 · {Math.ceil((i.unlockAt! - now) / 1000)}초 남음</small>
          ) : null}
          {(damaged || i.durability < 100) && (
            <button onClick={() => act({ op: 'repair', id })}>
              {i.cracked
                ? '균열 수리 · 키트 2개 + 600 Cr → +4'
                : free
                  ? '공공 수리 · 무료 완전 복구'
                  : '내구도 +25 · 수리 키트 1개'}{' '}
            </button>
          )}
          {!damaged && <Upgrade {...ctx} />}
          {d.slot === 5 && !i.lining && !protectedItem && (
            <button disabled={!s.stock[14]} onClick={() => act({ op: 'line', id })}>
              무음 안감 부착 · {s.stock[14]}/1
            </button>
          )}
          {!equipped && !protectedItem && (
            <>
              {!!d.grade && !damaged && (
                <Price title="노점에 판매" action={(price) => act({ op: 'sell', id, price })} />
              )}
              <Confirm
                label={d.grade ? '분해 · 동박 ' + d.grade * 2 + ' / 페라이트 ' + d.grade : '보급품 반납'}
                action={() => act({ op: 'salvage', id })}
              />
            </>
          )}
        </>
      )}
    </div>
  )
}

function Loadout(ctx: Context & { choose: (spec: number) => void }) {
  const {
    s,
    view: { me },
    choose,
  } = ctx
  const [id, select] = useState<number>()
  const selected = s.items.find((i) => i.id === id && !i.stored) ?? s.items.filter((i) => !i.stored).at(-1)
  const pack = s.items.filter((i) => i.slot === undefined && !i.stored)
  const chooseSlot = (slot: number) =>
    choose(catalogue.findIndex((d) => compatible(d, slot) && (!d.jobs || d.jobs.includes(me.job))))
  return (
    <div className="gearSplit">
      <section>
        <div className="gearLine">
          <b>착용 장비</b>
          <small>빈칸을 누르면 만들 수 있는 장비가 나옵니다.</small>
        </div>
        <div className="gearWear">
          {slotNames.map((label, slot) => {
            const i = s.items.find((i) => i.slot === slot)
            return i ? (
              <ItemRow
                key={slot}
                i={i}
                sub={label + ' · ' + i.durability + '%'}
                active={selected === i}
                onClick={() => select(i.id)}
              />
            ) : (
              <button key={slot} className="gearRow" onClick={() => chooseSlot(slot)}>
                <Icon slot={slot} />
                {label} ＋
              </button>
            )
          })}
        </div>
        <b>가방 · {pack.length}점</b>
        <div className="gearWear">
          {pack.map((i) => (
            <ItemRow key={i.id} active={selected === i} i={i} onClick={() => select(i.id)} />
          ))}
        </div>
      </section>
      <section>
        {selected ? (
          <Detail key={selected.id + '-' + selected.plus + '-' + !!selected.cracked} {...ctx} i={selected} />
        ) : (
          <div className="gearStarter">
            <Sword />
            <b>첫 장비를 받으세요</b>
            <small>현재 직업에 맞는 주무기와 보조구, 방어구를 무료로 지급합니다.</small>
            <button className="gearCommit" onClick={() => chooseSlot(0)}>
              주무기 고르기
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

function ArchiveDesk(ctx: Context & { crafted: (id: number) => void }) {
  const {
    s,
    view: { me },
  } = ctx
  const [region, change] = useState(() =>
    me.zone >= 1 && me.zone <= 16
      ? (me.zone - 1) % 8
      : Math.max(
          0,
          archives.findIndex(
            (_, i) => (s.originals?.[i] ?? 0) > 0 || (s.fragments?.[i] ?? 0) >= fragmentCost,
          ),
        ),
  )
  const [part, pick] = useState(2)
  const set = archives[region]
  const count = archiveCount(s, region)
  const mask = s.restored ?? 0
  const complete = archives.filter((_, r) => completedArchive(mask, r)).length
  const spec = catalogue.findIndex((d) => d.grade === 4 && d.region === region && d.slot === part)
  return (
    <div className="gearSplit archiveDesk">
      <section>
        <select aria-label="복원 지역" value={region} onChange={(e) => change(Number(e.target.value))}>
          {archives.map((a, i) => (
            <option key={i} value={i}>
              {areas[i].name} · {a.name}　{(s.originals?.[i] ?? 0) > 0 ? '★ ' : ''}조각{' '}
              {s.fragments?.[i] ?? 0}
            </option>
          ))}
        </select>
        <div className="archiveFile" style={{ borderLeftColor: '#' + set.color.toString(16) }}>
          <div className="gearLine">
            <b>{set.file}</b>
            <small>활성 {count}/3</small>
          </div>
          <p>{set.note}</p>
          {[set.pair, set.full].map((trait, j) => (
            <small key={j} className={count >= 2 + j ? 'onlineSet' : ''}>
              {count >= 2 + j ? '◆' : '◇'} {2 + j}부위 {traitText(trait)}
            </small>
          ))}
        </div>
        <div className="archiveParts">
          {[2, 3, 4].map((slot) => {
            const matches = s.items.filter(
              (i) =>
                catalogue[i.spec].grade === 4 &&
                catalogue[i.spec].region === region &&
                catalogue[i.spec].slot === slot,
            )
            const owned = matches.find((i) => i.slot === slot) ?? matches[0]
            return (
              <button aria-pressed={slot === part} key={slot} onClick={() => pick(slot)}>
                <Icon slot={slot} grade={4} />
                {slotNames[slot]}
                {mask & archiveBit(region, slot) ? ' ✓' : ''}
                <small>
                  {owned
                    ? owned.slot === undefined
                      ? '보유'
                      : owned.cracked || !owned.durability
                        ? '수리 필요'
                        : '착용'
                    : '미보유'}
                </small>
              </button>
            )
          })}
        </div>
        <div className="archiveFile">
          <b>
            복구 일지 {complete}/8 · {archiveTitle}
          </b>
          {completedArchive(mask, region) ? (
            <p>{archiveLogs[region]}</p>
          ) : (
            <small>
              세 부위를 직접 만들면 일지가 열립니다. ✓는 복원 기록입니다. 일지를 모두 열면 N에서 칭호를
              선택하세요.
            </small>
          )}
        </div>
        <p>
          {areas[region].boss} 처치 시 조각 확정 · 원본 추가 {100 * originalChance}%
        </p>
        <small>
          필드 1개 · 던전 2개. 일반 적도 각각 {100 * fragmentChance(false)}%, {100 * fragmentChance(true)}%
          확률로 조각을 줍니다. 원본 1개로 원하는 부위를 비용 없이 복원합니다.
        </small>
      </section>
      <section>
        <Recipe key={spec} {...ctx} spec={spec} />
      </section>
    </div>
  )
}

function Recipe({
  source,
  s,
  view: { me, now },
  act,
  spec,
  crafted,
}: Context & { spec: number; crafted: (id: number) => void }) {
  const d = catalogue[spec]
  const [option, pick] = useState(0)
  const base = masterBase(s, d, now)
  const conflict =
    needPlan(me, d) ||
    (!d.grade && s.items.some((i) => i.spec === spec)
      ? '이미 보유한 보급품'
      : d.base !== undefined && !base
        ? '가방에 +0 ' + catalogue[d.base].name + ' 필요'
        : me.credits < d.cost
          ? '크레딧 부족'
          : d.bill.some(([m, n]) => s.stock[m] < n)
            ? '재료 부족'
            : '')
  function create(original = false) {
    act({ op: original ? 'restore' : 'craft', spec, option })
    crafted(s.rev + 1)
  }
  return (
    <div className="gearDetail">
      <div className="gearLine">
        <b>{d.name}</b>
        <small>
          {grades[d.grade]} · Lv. {d.level}
        </small>
      </div>
      <p>
        {describe(d)} · {d.jobs?.map((j) => jobs[j].name).join(' / ') ?? '공용'}
      </p>
      {d.effect && <em>{d.effect}</em>}
      {d.grade >= 2 ? (
        <>
          <small>부가 능력 하나를 고르세요.</small>
          <div className="gearChoices">
            {d.options.map((o, j) => (
              <button key={o} aria-pressed={j === option} onClick={() => pick(j)}>
                {o}
              </button>
            ))}
          </div>
        </>
      ) : (
        <small>{optionText(d, 0)}</small>
      )}
      {s.specialty === d.specialty && <small>전문 외장 · {etchings[d.specialty]}</small>}
      {d.grade === 3 ? (
        <small>유산 도안 · {areas[d.region].boss}</small>
      ) : d.grade === 2 ? (
        <small>도안 · {areas[d.region].exhibit} 전시</small>
      ) : null}
      {d.grade === 4 && (
        <>
          <div className="gearLine">
            <b>{areas[d.region].name} 복원 조각</b>
            <small>
              {s.fragments?.[d.region] ?? 0} / {fragmentCost}
            </small>
          </div>
          <div className="gearLine">
            <span>제작비 {coins(d.cost)}</span>
            <small>원본 {s.originals?.[d.region] ?? 0}개</small>
          </div>
          {!me.zone && !!s.originals?.[d.region] && (
            <Confirm
              label={'원본 1개로 무료 복원 · 보유 ' + s.originals[d.region]}
              action={() => create(true)}
            />
          )}
        </>
      )}
      <Compare me={me} piece={{ id: -1, spec, option, maker: '', plus: 0, durability: 100 }} />
      {d.bill.map(([m, n]) => (
        <div key={m} className="gearLine">
          <span>{mats[m]}</span>
          <small>
            {s.stock[m]} / {n}
          </small>
          {s.stock[m] < n && <span className="diffDown">{n - s.stock[m]}개 부족</span>}
        </div>
      ))}
      {gatherings.map((bill, j) => {
        const gain = bill.filter(([i]) => d.bill.some(([m, n]) => i === m && s.stock[m] < n))
        if (!gain.length) return null
        const wait = Math.ceil(((me.season?.regrow[j] ?? 0) - now) / 1000)
        return (
          <button
            className="findMat"
            key={j}
            disabled={wait > 0}
            onClick={() => source(j + 1, spec, gain[0][0])}
          >
            {zones[j + 1]} · {materialText(gain)} · {wait > 0 ? wait + '초 후' : '채집 →'}
          </button>
        )
      })}
      {d.base !== undefined && (
        <em>
          소모 · +0 {catalogue[d.base].name}
          {base ? ' · 제작 ' + base.maker : ''}
        </em>
      )}
      {me.zone ? (
        <small>중앙홀에서 복원할 수 있습니다.</small>
      ) : conflict ? (
        <small>{conflict}</small>
      ) : d.grade === 3 ? (
        <Confirm action={create} label={'유산 제작 · ' + coins(d.cost)} />
      ) : (
        <button className="gearCommit" onClick={() => create()}>
          {d.grade ? '제작 · ' + coins(d.cost) : '무료 지급'}
        </button>
      )}
      {!me.zone && !!d.grade && (
        <Price
          key={option}
          title="장인에게 제작 의뢰"
          action={(price) => act({ op: 'order', spec, option, price })}
        />
      )}
    </div>
  )
}
function Crafts(ctx: Context & { initial: number; crafted: (id: number) => void }) {
  const [spec, select] = useState(ctx.initial),
    [all, toggle] = useState(false)
  const slot = catalogue[spec].slot
  const mine = (d: Spec) => !d.jobs || d.jobs.includes(ctx.view.me.job)
  const slotOf = (n: number) => catalogue.findIndex((d) => compatible(d, n) && (all || mine(d)))
  return (
    <div className="gearSplit">
      <section>
        <div className="gearChoices">
          <select
            aria-label="제작 부위"
            value={slot}
            onChange={(e) => select(slotOf(Number(e.target.value)))}
          >
            {slotNames.map(
              (name, i) =>
                i !== 8 && (
                  <option key={i} value={i}>
                    {i === 7 ? '반지' : name}
                  </option>
                ),
            )}
          </select>
          <button
            aria-pressed={all}
            onClick={() => {
              if (all && !mine(catalogue[spec]))
                select(catalogue.findIndex((d) => compatible(d, slot) && mine(d)))
              toggle(!all)
            }}
          >
            {all ? '모든 직업' : '내 직업'}
          </button>
        </div>
        <div className="gearRack">
          {catalogue.map(
            (d, i) =>
              d.slot === slot &&
              (all || mine(d)) && (
                <button key={i} aria-pressed={spec === i} className="gearRow" onClick={() => select(i)}>
                  <Icon slot={d.slot} grade={d.grade} />
                  <span>
                    <strong>{d.name}</strong>
                    <small>
                      {grades[d.grade]} · {d.cost ? coins(d.cost) : '무료'}
                    </small>
                  </span>
                </button>
              ),
          )}
        </div>
      </section>
      <section>
        <Recipe key={spec} {...ctx} spec={spec} />
      </section>
    </div>
  )
}

function Workshop({ s, view: { me }, act }: Context) {
  const [spec, select] = useState(0)
  return (
    <div className="gearSplit">
      <section>
        <b>생활 제작</b>
        {supplies.map((r, index) => (
          <div key={r.name} className="gearCard">
            <div className="gearLine">
              <strong>
                {r.name} × {r.count}
              </strong>
              <small>{coins(r.cost)}</small>
            </div>
            <small>{r.purpose}</small>
            <p>{r.bill.map(([m, n]) => mats[m] + ' ' + s.stock[m] + '/' + n).join(' · ')}</p>
            <button
              disabled={r.bill.some(([m, n]) => s.stock[m] < n) || me.credits < r.cost}
              onClick={() => act({ op: 'supply', recipe: index })}
            >
              제작
            </button>
          </div>
        ))}
      </section>
      <section>
        <div className="gearCard">
          <b>전문 분야 · {s.specialty === undefined ? 'Lv. 15' : specialties[s.specialty]}</b>
          {s.specialty === undefined ? (
            <>
              <small>하나를 정하면 해당 장비에 전문 외장과 낙인이 남습니다. 변경할 수 없습니다.</small>
              <div className="gearChoices">
                {specialties.map((t, j) => (
                  <button key={t} aria-pressed={spec === j} onClick={() => select(j)}>
                    {t}
                  </button>
                ))}
              </div>
              <Confirm
                key={spec}
                label={etchings[spec] + ' 선택'}
                disabled={me.level < 15}
                action={() => act({ op: 'specialize', index: spec })}
              />
            </>
          ) : (
            <small>외장 · {etchings[s.specialty]}</small>
          )}
        </div>
        <b>채집과 도안</b>
        <small>필드에서 채집하고 보스 조각 5장으로 지역 도안을 등록하세요.</small>
        {areas.map((a, i) => (
          <div key={a.name} className="gearCard">
            <div className="gearLine">
              <strong>{a.name}</strong>
              <small>{s.plans & (1 << i) ? '도안 등록' : s.shards[i] + ' / 5장'}</small>
            </div>
            <small>{materialText(gatherings[i])}</small>
            {s.shards[i] >= 5 && !(s.plans & (1 << i)) && (
              <button onClick={() => act({ op: 'plan', region: i })}>{a.boss} 도안 등록</button>
            )}
          </div>
        ))}
      </section>
    </div>
  )
}

function Warehouse({ s, act }: Context) {
  const items = s.items.filter((i) => i.stored)
  return (
    <div className="gearSplit">
      <section>
        <b>재료 · 한 칸에 99개</b>
        {mats.map((m, i) => (
          <div key={m} className="gearLine gearMaterial">
            <span>{m}</span>
            <button disabled={!s.stock[i]} onClick={() => act({ op: 'deposit', mat: i })}>
              보관 {s.stock[i]}
            </button>
            <button disabled={!s.vault[i]} onClick={() => act({ op: 'withdraw', mat: i })}>
              찾기 {s.vault[i]}
            </button>
          </div>
        ))}
      </section>
      <section>
        <b>보관 장비 · {items.length}점</b>
        <small>장비를 누르면 가방에 넣습니다.</small>
        {items.map((i) => (
          <ItemRow key={i.id} i={i} onClick={() => act({ op: 'fetch', id: i.id })} />
        ))}
        <div className="gearCard">
          <b>
            진열대 {s.stands}개 · 잔해 {s.remains}개
          </b>
          <button disabled={s.remains < 3} onClick={() => act({ op: 'stand' })}>
            잔해 3개로 진열대 만들기
          </button>
        </div>
        {s.rubbings && (
          <>
            <b>외형 탁본</b>
            {Object.entries(s.rubbings).map(([spec, r]) => (
              <small key={spec}>
                {catalogue[Number(spec)].name} +{r.plus} · {r.maker} · 총 {r.count}점
              </small>
            ))}
          </>
        )}
        <b>최근 작업</b>
        {s.history.map((line, i) => (
          <small key={i}>{line}</small>
        ))}
      </section>
    </div>
  )
}

function Stalls({ s, view: { me, now, stalls = [] }, act }: Context) {
  return (
    <>
      <div className="gearLine">
        <b>개인 상점 · 내 등록 {s.offers.length}/6</b>
        <small>판매는 장비에서, 의뢰는 제작에서 등록하세요.</small>
      </div>
      <small>
        의뢰 대금은 미리 맡깁니다. 중앙홀을 떠나거나 접속을 종료하면 노점이 닫히고 남은 의뢰 대금을
        돌려받습니다.
      </small>
      <div className="gearOffers">
        {stalls.map((row) => {
          const d = catalogue[row.spec],
            i = row.piece
          const delivery = s.items.find(
            (it) =>
              it.spec === row.spec &&
              it.option === row.option &&
              it.slot === undefined &&
              !it.stored &&
              !it.cracked &&
              it.durability === 100 &&
              !it.plus &&
              it.maker === me.name &&
              !listed(s, it.id) &&
              !locked(it, now),
          )
          return (
            <div key={row.owner + '-' + row.key} className="gearCard">
              <div className="gearLine">
                <b>{i ? name(i) : d.name}</b>
                <strong>{coins(row.price)}</strong>
              </div>
              <small>
                {row.name} ·{' '}
                {i ? '판매 · 내구 ' + i.durability + ' · 제작 ' + i.maker : '제작 의뢰 · 직접 만든 +0 완제품'}
              </small>
              <p>{i ? rating(i) : describe(d) + ' · ' + optionText(d, row.option)}</p>
              {d.effect && <em>{d.effect}</em>}
              {row.owner === me.id ? (
                <button onClick={() => act({ op: 'cancel', key: row.key })}>게시 취소</button>
              ) : (
                <Confirm
                  label={i ? '구매' : delivery ? '납품' : '납품할 장비 필요'}
                  disabled={i ? me.credits < row.price : !delivery}
                  action={() => act({ op: 'take', owner: row.owner, key: row.key, id: delivery?.id ?? 0 })}
                />
              )}
            </div>
          )
        })}
        {!stalls.length && <small>아직 등록된 장비와 의뢰가 없습니다.</small>}
      </div>
    </>
  )
}

export default function Gear({ view, send, source, resume, personal }: Props) {
  const fresh = useFresh(view)
  const me = view.me,
    s = me.gear ?? blankGear()
  const [tab, show] = useState(personal ? 4 : resume === undefined ? 0 : 1)
  const [initial, recipe] = useState(() => resume ?? catalogue.findIndex((d) => d.jobs?.includes(me.job)))
  const [pending, wait] = useState(0)
  const slots = slotsOf(s),
    bonus = gearBonus(me)
  const ctx: Context = { source, s, view, act: (what) => send({ type: 'gear', rev: s.rev, ...what }) }
  const content = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (content.current) content.current.scrollTop = 0
  }, [tab])
  useEffect(() => {
    if (pending && s.rev >= pending) {
      if (s.items.some((i) => i.id === pending)) show(0)
      wait(0)
    }
  }, [pending, s])
  return (
    <div className="gearDesk">
      <div className="gearLine">
        {!personal && (
          <small>
            장비로 오른 공격력 +{fmt(bonus.power)}, 방어력 {bonus.armor >= 0 ? '+' : ''}
            {fmt(bonus.armor)}
          </small>
        )}
        <small>
          가방 {slots.bag}/{slots.capacity} · 창고 {slots.storage}/80
        </small>
      </div>
      {!personal && (
        <nav>
          {tabs.map((t, i) => {
            if (i === 4) return null
            const I = tabIcons[i]
            return (
              <button key={t} aria-pressed={tab === i} onClick={() => show(i)}>
                <I />
                {t}
              </button>
            )
          })}
        </nav>
      )}
      {me.zone !== 0 && tab !== 5 ? (
        <button className="gearCommit" onClick={() => send({ type: 'travel', zone: 0 })}>
          중앙홀로 돌아가 장비 관리
        </button>
      ) : (
        <div
          ref={content}
          className="gearContent"
          onClick={(e) => {
            if ((e.target as Element).closest('.gearRow') && window.innerWidth <= 660)
              e.currentTarget.scrollTop = 0
          }}
        >
          {tab === 5 ? (
            <ArchiveDesk {...ctx} crafted={wait} />
          ) : tab === 0 ? (
            <Loadout
              {...ctx}
              choose={(i) => {
                recipe(i)
                show(1)
              }}
            />
          ) : tab === 1 ? (
            <Crafts {...ctx} initial={initial} crafted={wait} />
          ) : tab === 2 ? (
            <Workshop {...ctx} />
          ) : tab === 3 ? (
            <Warehouse {...ctx} />
          ) : (
            <Stalls {...ctx} />
          )}
        </div>
      )}
      <div className="gearToast" role="status">
        {fresh ?? (personal ? '' : '장비를 고르면 능력과 작업 목록이 표시됩니다.')}
      </div>
    </div>
  )
}
