import { Continent } from './Continent'
import { land } from '../shared/continent'
import { LocalMap, type Walk } from './Atlas'
import { roads } from '../shared/journey'
import { useState } from 'react'
import {
  Terminal,
  ArrowRight,
  CalendarDays,
  Medal,
  Boxes,
  Radio,
  BookOpen,
  Disc3,
  Map,
  ScrollText,
  Users,
  MessageCircle,
  Castle,
  Backpack,
  FlaskRound,
  Hammer,
  Store,
  Swords,
  Shield,
  Scale,
  Library,
  BookMarked,
  ChevronRight,
  LogOut,
  CircleHelp,
} from 'lucide-react'
import type { Controls } from './Dialogue'
import { type Action, guide } from './guide'
import { driveClock, driveGoal, driveDay, driveNames, driveLevel, driveZone } from '../shared/drive'
import { areas, countExhibits } from '../shared/expedition'
import { isPvP, zones } from '../shared/catalog'
import Forge from './Forge'
import { Volume } from './Creator'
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
          {view.me.zone === driveZone
            ? '협동 레이드'
            : g.chapter >= 0
              ? '이야기 0' + (g.chapter + 1)
              : '박물관'}
          <b>{g.fraction}</b>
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
  const m = view.me
  const [query, search] = useState('')
  const sections: [string, [Action, string, typeof Map, string?][]][] = [
    [
      '모험',
      [
        ['season', '시즌 달력', CalendarDays, 'L'],
        ['field', '훈련실', Medal, 'N'],
        ['bestiary', '마물 도감', BookOpen],
        ['story', '이야기', BookMarked, countExhibits(m) + '/8'],
        ['outbox', '미발송 편지', BookMarked, (m.mail?.step ?? 0) + '/9'],
        ['journal', '의뢰 수첩', ScrollText, 'J'],
        ['people', '주민 찾기', MessageCircle],
        ['gallery', '전시실', Library],
        ['map', '지역 이동', Map, 'M'],
        ['trial', '삭제국 재판', Scale],
      ],
    ],
    [
      '장비와 거래',
      [
        ['gear', '장비 · 창고', Boxes, 'U'],
        ['bag', '가방', Backpack, 'I'],
        ['skills', '기술', BookOpen, 'K'],
        ['forge', '무기 강화', Hammer],
        ['shop', '물약 상점', FlaskRound],
        ['market', '부품 제작', Hammer, 'T'],
        ['trading', '거래소', Store],
        ['boot', '부팅 디스켓', Disc3, 'B'],
      ],
    ],
    [
      '함께하기',
      [
        ['board', '모집 게시판', Radio],
        ['vault', '길드 창고 · 우편', Boxes],
        ['social', '파티 · 길드', Users, 'G'],
        ['siege', '성채전', Castle],
        ['escort', '호위 계약', Shield],
        ['dos', 'DOS 명령창', Terminal, '/'],
        ['help', '조작법', CircleHelp, 'H'],
      ],
    ],
  ]
  const term = query.trim().toLowerCase()
  const result = sections
    .map(([title, list]) => ({
      title,
      items: list.filter(([, label, , key]) => (title + label + (key ?? '')).toLowerCase().includes(term)),
    }))
    .filter((group) => group.items.length)
  const focus = guide(view)
  return (
    <section className="allMenu">
      <h2>전체 메뉴</h2>
      <input
        className="menuSearch"
        type="search"
        placeholder="무엇을 할까요?  예) 강화, 길드, 물약"
        aria-label="메뉴 검색"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {!term && (
        <button className="menuResume" onClick={() => act(focus.action)}>
          <small>진행 중 · {focus.title}</small>
          <strong>{focus.verb} →</strong>
        </button>
      )}
      {!result.length && (
        <p>
          일치하는 메뉴가 없습니다. <button onClick={() => search('')}>전체 보기</button>
        </p>
      )}
      {result.map(({ title, items }) => (
        <div key={title}>
          <h3>{title}</h3>
          <div className="menuItems">
            {items.map(([key, label, Icon, k]) => (
              <button key={key} onClick={() => act(key)}>
                <Icon />
                {label}
                {k && <small>{k}</small>}
              </button>
            ))}
          </div>
        </div>
      ))}
      <footer>
        <Volume />
        <button className="return" onClick={quit}>
          <LogOut />
          캐릭터 선택 · 계정
        </button>
      </footer>
    </section>
  )
}
export function Service({ view, send, act, shop, weapon }: Controls & { shop: boolean; weapon: string }) {
  const m = view.me,
    [before] = useState({ plus: m.plus, potions: m.potions }),
    cost = [60, 120, 240][m.plus]
  return (
    <section className="supply">
      <h2>{shop ? 'Ospaggi의 물약 상점' : '피시키드의 대장간'}</h2>
      <div className="balance">
        보유 <strong>{m.credits} Cr</strong>광석 <strong>{m.ore}개</strong>
      </div>
      {shop ? (
        <>
          <h3>
            <FlaskRound />
            붉은 앰풀　{m.potions}병
          </h3>
          <p>한 병으로 최대 체력의 18%를 회복합니다.</p>
          {!m.zone && (
            <button className="gold" disabled={m.credits < 12} onClick={() => send({ type: 'buy' })}>
              {m.credits < 12 ? '크레딧 부족' : '한 병 구매 · 12 Cr'}
            </button>
          )}
          {m.potions > before.potions && (
            <p role="status">구매 완료 · {m.potions - before.potions}병을 가방에 넣었습니다.</p>
          )}
        </>
      ) : (
        <>
          <h3>
            <Swords />
            {weapon} +{m.plus}
          </h3>
          <p>{m.broken ? '균열로 강화 효과가 멈췄습니다.' : '강화 공격력 +' + m.plus * 3 + '%'}</p>
          {m.plus < 3 && !m.zone && (
            <>
              <div className="forgePlan">
                <b>
                  +{m.plus} <ArrowRight /> +{m.plus + 1}
                </b>
                <span>성공률 100%</span>
              </div>
              <p>
                광석 {m.plus + 1}개 · {cost} Cr 필요
              </p>
              <button
                className="gold"
                disabled={m.ore < m.plus + 1 || cost > m.credits}
                onClick={() => send({ type: 'enhance' })}
              >
                {m.ore < m.plus + 1 ? '광석 부족' : cost > m.credits ? '크레딧 부족' : '안전 강화하기'}
              </button>
            </>
          )}
          {m.plus > before.plus && (
            <p role="status">
              강화 성공 · {weapon} +{m.plus}
            </p>
          )}
          {!m.zone && <Forge view={view} send={send} />}
        </>
      )}
      {!!m.zone && (
        <>
          <p>중앙홀에서 이용할 수 있습니다.</p>
          <button className="gold" onClick={() => act('go:0')}>
            중앙홀로 귀환
          </button>
        </>
      )}
      <button className="also" onClick={() => act('bag')}>
        가방 확인 <ChevronRight />
      </button>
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
  march: (to: number) => void
  walk: Walk
  foot: (zone: number) => void
  express: (zone: number) => void
}) {
  const m = v.me
  const [world, setWorld] = useState(false)
  const zone = guide(v)
  const hot = zone.action.startsWith('go:') ? Number(zone.action.split(':')[1]) : -1
  return (
    <>
      <h2>지역 이동</h2>
      <div className="mapLead">
        <span>
          현재 위치 <strong>{zones[m.zone]}</strong>
        </span>
        {!!m.zone && (
          <button onClick={() => act('go:0')}>
            중앙홀 귀환 <ArrowRight />
          </button>
        )}
      </div>
      {land(m.zone) && m.field?.practice === undefined && (
        <nav className="mapModes">
          <button aria-pressed={!world} onClick={() => setWorld(false)}>
            주변 지도
          </button>
          <button aria-pressed={world} onClick={() => setWorld(true)}>
            대륙 지도
          </button>
        </nav>
      )}
      {world ? (
        <Continent view={v} march={march} />
      ) : (
        <LocalMap act={act} send={send} key={m.zone} view={v} walk={walk} />
      )}
      <details className="drivePass" open={m.zone === driveZone || undefined}>
        <summary>
          영번 드라이브 · Lv.{driveLevel} 협동 레이드　{v.drive?.members ?? 0}명
        </summary>
        <p>
          기증 기록에서 사라진 0번 드라이브가 다시 회전합니다. 감시자가 포맷을 끝내기 전에 전원을 끊으세요.
        </p>
        <b>
          {driveNames[v.drive?.step ?? 'ready']} {v.drive?.until ? driveClock(v.drive.until - v.now) : ''}
        </b>
        <ol>
          <li>경비기 두 기를 공격하면 5분 제한이 시작됩니다.</li>
          <li>감시자의 붉은 공격 예고를 피하세요. 체력이 절반이면 좌우 동력 장치를 먼저 부수세요.</li>
          <li>과열된 감시자를 쓰러뜨리세요. 공개 협동 전장이며 다른 수장원을 공격할 수 없습니다.</li>
        </ol>
        <p>
          공격 피해와 동료 회복을 합해 {driveGoal} 이상 기여하고 격파 시 현장에 있으면 750 Cr과 최종 보존고
          조각 2개를 받습니다. 보상 대기 10분 · 일일 첫 보상에 원본 1개 추가 (한국 시간 05시 초기화)
        </p>
        <small>
          복구 {m.drive?.clears ?? 0}회 · 최고 기록 {m.drive ? driveClock(m.drive.best) : '—'} ·{' '}
          {m.drive?.day !== driveDay(v.now)
            ? '원본 획득 가능'
            : m.drive.next > v.now
              ? '다음 보상 ' + driveClock(m.drive.next - v.now)
              : '오늘 원본 수령 완료'}
        </small>
        {m.zone !== driveZone && (
          <button className="gold" disabled={m.level < driveLevel} onClick={() => act('go:18')}>
            {m.level < driveLevel ? '30레벨부터 입장 가능' : '영번 드라이브 입장'}
          </button>
        )}
      </details>
      {m.zone !== 17 && m.zone !== driveZone && (
        <div className="routeList">
          <b>연결 통로 · 첫 도보 탐사 15 XP / 30 Cr</b>
          {roads(m.zone, v.ballot.active, v.now).map((r) => (
            <button key={r.name} onClick={() => foot(r.zone)}>
              {r.name}　{Math.ceil(Math.hypot(m.x - r.x, m.z - r.z))}m ›
            </button>
          ))}
          {!m.zone && !!m.field?.visited && (
            <details>
              <summary>방문지 서쪽 급행 · 60 Cr</summary>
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
      <div className="mapLabels">
        <span>지상 사냥터</span>
        <span>연결 던전</span>
      </div>
      <div className="list destinations">
        {Array.from({ length: 16 }, (_, n) => 1 + Math.floor(n / 2) + (n % 2) * 8)
          .concat([0, 17])
          .map((i) => {
            const dungeon = i >= 9 && i <= 16
            const lv = i === 0 || i === 17 ? null : areas[(i - 1) % 8].level + (dungeon ? 2 : 0)
            return (
              <button
                key={i}
                aria-current={m.zone === i ? 'location' : undefined}
                className={hot === i ? 'suggested' : ''}
                onClick={() => act(i === 17 && !v.social.guild ? 'siege' : `go:${i}`)}
              >
                <strong>
                  {m.zone === i ? '◆ ' : ''}
                  {zones[i]}
                </strong>
                <small className={isPvP(i) ? 'danger' : ''}>
                  {hot === i ? '다음 목표 · ' : ''}
                  {lv ? 'Lv. ' + lv + ' · ' : ''}
                  {i === 17
                    ? v.social.guild
                      ? '길드 점령전'
                      : '길드 가입 필요'
                    : isPvP(i)
                      ? '자유 PvP'
                      : '보호 지역'}
                </small>
              </button>
            )
          })}
      </div>
    </>
  )
}
