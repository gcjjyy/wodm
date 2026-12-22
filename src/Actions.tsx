import { Continent } from './Continent'
import { land } from '../shared/continent'
import { LocalMap, type Walk } from './Atlas'
import { roads } from '../shared/journey'
import { useState } from 'react'
import { ArrowRight, FlaskRound, LogOut, Map, MessageCircle, ScrollText, Swords } from 'lucide-react'
import type { Controls } from './Dialogue'
import { type Action, guide } from './guide'
import { driveClock, driveGoal, driveDay, driveNames, driveLevel, driveZone } from '../shared/drive'
import { areas } from '../shared/expedition'
import { isPvP, zones } from '../shared/catalog'
import Forge from './Forge'
import { Volume } from './Creator'
import { alerts, groups, lockNote, panels } from './Window'
export function Next({ view, act }: Controls) {
  const g = guide(view)
  const Icon = g.action.startsWith('npc')
    ? MessageCircle
    : g.action === 'hunt' || g.action === 'stop'
      ? Swords
      : g.action.startsWith('go')
        ? Map
        : ScrollText
  return (
    <button className="objective glass" onClick={() => act(g.action)}>
      <span className="objectiveInfo">
        <small>
          지금 할 일<b>{g.fraction}</b>
        </small>
        <strong>{g.title}</strong>
        <span>{g.detail}</span>
      </span>
      <span className="goalButton">
        <Icon />
        {g.verb}
        <ArrowRight />
      </span>
    </button>
  )
}
export function Menu({ view, act, quit }: Controls & { quit: () => void }) {
  const [query, search] = useState('')
  const term = query.trim().toLowerCase()
  const badge = alerts(view)
  const matches = Object.entries(panels).filter(
    ([id, p]) => id !== 'menu' && [p.title, p.about, p.words, p.key].join(' ').toLowerCase().includes(term),
  )
  const focus = guide(view)
  const card = ([id, p]: (typeof matches)[number]) => {
    const note = lockNote(id, view)
    return (
      <button key={id} className={note ? 'later' : ''} onClick={() => act(id as Action)}>
        <p.icon />
        <span>
          <strong>{p.title}</strong>
          <small>{note ?? p.about}</small>
        </span>
        {badge[id] ? <b className="badge">{badge[id]}</b> : p.key && <kbd>{p.key}</kbd>}
      </button>
    )
  }
  return (
    <section className="allMenu">
      <div className="menuTop">
        <input
          className="menuSearch"
          type="search"
          placeholder="찾는 것을 입력하세요 (강화, 길드, 물약)"
          aria-label="메뉴 검색"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <button className="menuResume" onClick={() => act(focus.action)}>
          <small>지금 할 일: {focus.title}</small>
          <strong>
            {focus.verb} <ArrowRight />
          </strong>
        </button>
      </div>
      {!matches.length && (
        <p>
          일치하는 메뉴가 없습니다. <button onClick={() => search('')}>전체 보기</button>
        </p>
      )}
      {term ? (
        <div className="menuItems menuFound">{matches.map(card)}</div>
      ) : (
        <div className="menuBoard">
          {(Object.keys(groups) as (keyof typeof groups)[]).map((g) => (
            <section key={g} className={'tint-' + g}>
              <h3>{groups[g]}</h3>
              <div className="menuItems">{matches.filter(([, p]) => p.group === g).map(card)}</div>
            </section>
          ))}
        </div>
      )}
      <footer>
        {!term && matches.filter(([, p]) => p.group === 'system').map(card)}
        <Volume />
        <button className="return" onClick={quit}>
          <LogOut />
          캐릭터 선택으로
        </button>
      </footer>
    </section>
  )
}
export function Service({ view, send, act, shop, weapon }: Controls & { shop: boolean; weapon: string }) {
  const m = view.me,
    [before] = useState({ plus: m.plus, potions: m.potions }),
    cost = [60, 120, 240][m.plus]
  if (m.zone)
    return (
      <div className="onlyHome">
        <p>{shop ? '물약은' : '강화는'} 중앙홀에서 할 수 있습니다.</p>
        <button className="gold" onClick={() => act('go:0')}>
          중앙홀로 귀환
        </button>
      </div>
    )
  return (
    <section className="supply">
      <div className="showcase">
        {shop ? <FlaskRound /> : <Swords />}
        <strong>{shop ? '붉은 앰풀' : weapon + ' +' + m.plus}</strong>
        <small>
          {shop
            ? '지금 ' + m.potions + '병 있습니다'
            : m.broken
              ? '금이 가서 강화 효과가 멈췄습니다'
              : '공격력 +' + m.plus * 3 + '%'}
        </small>
      </div>
      <div className="deal">
        {shop ? (
          <>
            <h3>마시면 체력 18% 회복</h3>
            <p>전투 중에는 Q를 눌러 바로 마십니다. 한 번 마시면 12초 뒤에 다시 마실 수 있습니다.</p>
            <button className="gold" disabled={m.credits < 12} onClick={() => send({ type: 'buy' })}>
              {m.credits < 12 ? '크레딧이 부족합니다 (12 Cr)' : '한 병 구매 · 12 Cr'}
            </button>
            {m.potions > before.potions && (
              <p role="status">{m.potions - before.potions}병을 가방에 넣었습니다.</p>
            )}
          </>
        ) : (
          <>
            {m.plus < 3 && (
              <>
                <div className="forgePlan">
                  <span>
                    지금 <b>+{m.plus * 3}%</b>
                  </span>
                  <ArrowRight />
                  <span>
                    강화 후 <b>+{m.plus * 3 + 3}%</b>
                  </span>
                </div>
                <p>반드시 성공합니다. 실패해서 무기가 부서질 걱정이 없습니다.</p>
                <div className="needs">
                  <span className={m.ore < m.plus + 1 ? 'diffDown' : 'diffUp'}>
                    광석 {m.ore} / {m.plus + 1}
                  </span>
                  <span className={cost > m.credits ? 'diffDown' : 'diffUp'}>
                    크레딧 {m.credits.toLocaleString('ko-KR')} / {cost}
                  </span>
                </div>
                <button
                  className="gold"
                  disabled={m.ore < m.plus + 1 || cost > m.credits}
                  onClick={() => send({ type: 'enhance' })}
                >
                  {m.ore < m.plus + 1
                    ? '광석이 부족합니다'
                    : cost > m.credits
                      ? '크레딧이 부족합니다'
                      : '+' + (m.plus + 1) + '로 강화하기'}
                </button>
              </>
            )}
            {m.plus > before.plus && (
              <p role="status">
                강화 성공! {weapon} +{m.plus}
              </p>
            )}
            <Forge view={view} send={send} />
          </>
        )}
      </div>
    </section>
  )
}
export function ZoneGuide({
  view: v,
  act,
  send,
  walk,
  march,
  foot,
  express,
}: Controls & {
  march: (to: number, pin?: import('../shared/physics').Point) => void
  walk: Walk
  foot: (zone: number) => void
  express: (zone: number) => void
}) {
  const m = v.me
  const [world, setWorld] = useState(false)
  const zone = guide(v)
  const hot = zone.action.startsWith('go:') ? Number(zone.action.split(':')[1]) : -1
  const go = (i: number, label: string) => {
    const lv = i === 0 || i === 17 ? null : areas[(i - 1) % 8].level + (i >= 9 ? 2 : 0)
    return (
      <button
        key={i}
        aria-current={m.zone === i ? 'location' : undefined}
        className={hot === i ? 'suggested' : ''}
        onClick={() => act(i === 17 && !v.social.guild ? 'siege' : `go:${i}`)}
      >
        <strong>{zones[i]}</strong>
        <small>
          {hot === i && <b className="badge">지금 할 일</b>}
          {m.zone === i && <b className="badge here">현재 위치</b>}
          {lv ? <span className={lv > m.level + 3 ? 'danger' : ''}>Lv.{lv}</span> : label}
          {isPvP(i) && (
            <span className="danger" title="다른 플레이어가 공격할 수 있습니다">
              <Swords /> PvP
            </span>
          )}
        </small>
      </button>
    )
  }
  const canWorld = land(m.zone) && m.field?.practice === undefined
  return (
    <div className="mapView">
      <section className="mapNear">
        {canWorld && (
          <nav className="mapModes">
            <button aria-pressed={!world} onClick={() => setWorld(false)}>
              주변 지도
            </button>
            <button aria-pressed={world} onClick={() => setWorld(true)}>
              대륙 지도
            </button>
          </nav>
        )}
        {world && canWorld ? (
          <Continent view={v} march={march} />
        ) : (
          <LocalMap act={act} send={send} key={m.zone} view={v} walk={walk} />
        )}
        {m.zone !== 17 && m.zone !== driveZone && !world && (
          <div className="routeList">
            <b>걸어서 옆 지역으로</b>
            {roads(m.zone, v.ballot.active, v.now).map((r) => (
              <button key={r.name} onClick={() => foot(r.zone)}>
                {r.name}　{Math.ceil(Math.hypot(m.x - r.x, m.z - r.z))}m
              </button>
            ))}
            <small>처음 걸어서 가면 경험치 15와 30 Cr을 받습니다.</small>
            {!m.zone && !!m.field?.visited && (
              <details>
                <summary>가 본 곳의 서쪽 입구로 바로 가기 (60 Cr)</summary>
                {zones.map(
                  (name, i) =>
                    !!((m.field?.visited ?? 0) & (1 << i)) && (
                      <button disabled={m.credits < 60} key={name} onClick={() => express(i)}>
                        {name}
                      </button>
                    ),
                )}
              </details>
            )}
          </div>
        )}
      </section>
      <section className="mapFar">
        <h3>바로 이동하기</h3>
        <div className="mapLabels">
          <span>지상 사냥터</span>
          <span>그 아래 던전</span>
        </div>
        <div className="destinations">
          {Array.from({ length: 16 }, (_, n) => 1 + Math.floor(n / 2) + (n % 2) * 8).map((i) => go(i, ''))}
          {go(0, '마을')}
          {go(17, v.social.guild ? '길드 점령전' : '길드 가입 필요')}
        </div>
        <details className="drivePass" open={m.zone === driveZone || undefined}>
          <summary>
            영번 드라이브 <span>여럿이 싸우는 보스 (Lv.{driveLevel})</span>
            <small>{v.drive?.members ?? 0}명 참가 중</small>
          </summary>
          <b>
            {driveNames[v.drive?.step ?? 'ready']} {v.drive?.until ? driveClock(v.drive.until - v.now) : ''}
          </b>
          <ol>
            <li>경비기 두 기를 공격하면 5분 제한 시간이 시작됩니다.</li>
            <li>보스의 붉은 공격 예고를 피하세요. 체력이 절반이 되면 좌우 동력 장치를 먼저 부수세요.</li>
            <li>과열된 보스를 쓰러뜨리세요. 다른 플레이어는 공격할 수 없습니다.</li>
          </ol>
          <p>
            피해와 회복을 합해 {driveGoal} 이상 기여하고 끝까지 남으면 750 Cr과 최종 보존고 조각 2개를
            받습니다. 매일 첫 보상에는 원본 1개가 더 붙습니다.
          </p>
          <small>
            완료 {m.drive?.clears ?? 0}회 · 최고 기록 {m.drive ? driveClock(m.drive.best) : '없음'} ·{' '}
            {m.drive?.day !== driveDay(v.now)
              ? '오늘 원본을 받을 수 있습니다'
              : m.drive.next > v.now
                ? '다음 보상까지 ' + driveClock(m.drive.next - v.now)
                : '오늘 원본을 받았습니다'}
          </small>
          {m.zone !== driveZone && (
            <button className="gold" disabled={m.level < driveLevel} onClick={() => act('go:18')}>
              {m.level < driveLevel ? '30레벨부터 입장 가능' : '영번 드라이브 입장'}
            </button>
          )}
        </details>
      </section>
    </div>
  )
}
