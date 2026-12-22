import { useState, type ReactNode } from 'react'
import {
  CalendarDays,
  Check,
  Cog,
  Compass,
  Disc3,
  Feather,
  Headphones,
  Mail,
  Moon,
  ShoppingBag,
  Star,
  Sun,
  Volume2,
} from 'lucide-react'
import type { Cmd, View } from '../shared/protocol'
import {
  clockZones,
  dailyNames,
  demos,
  dyes,
  greetings,
  inReach,
  resources,
  signs,
  sounds,
  souvenirs,
  stations,
  weekdays,
  type SeasonCmd,
} from '../shared/season'
import { areas, bit } from '../shared/expedition'
import { npcs, zones } from '../shared/catalog'
import { gearSlots, gatherings, materialText, slotNames } from '../shared/gear'
import { routes } from '../shared/exhibit'
import { chime } from './visual'
import { More } from './Window'
import './season.css'

type Props = { view: View; send: (c: Cmd) => void; travel: (zone: number) => void; close: () => void }
const pages = ['오늘 할 일', '현장 조사', '행사', '수집품', '엽서']
const icons = [CalendarDays, Compass, Moon, Disc3, Cog]
const count = (mask: number) => mask.toString(2).split('1').length - 1
const time = (ms: number) => new Date(ms + 9 * 3600000).toISOString().slice(11, 16)
const duration = (ms: number) => {
  const n = Math.max(0, Math.ceil(ms / 1000))
  return Math.floor(n / 60) + '분 ' + (n % 60) + '초'
}
function play(i: number) {
  const pattern = [
    [262, 330, 392, 524],
    [131, 165, 131],
    [392, 294, 392, 196],
    [330, 392, 494],
    [440, 294, 220],
    [740, 659, 554],
    [220, 330, 440],
    [523, 392, 330, 262],
  ]
  pattern[i].forEach((n, j) => window.setTimeout(() => chime(n, 0.075), j * (100 + i * 22)))
}
function nearby(v: View) {
  const { me: b, festival: f } = v,
    s = b.season
  if (!s || !f || !b.hp) return
  if (s.away) return '복귀 안내'
  if (!b.zone && s.progress === 2) return '일일 의뢰 보고'
  if (!b.zone && f.night) return 'Ospaggi의 야시장'
  if (b.zone > 0 && b.zone <= 8) {
    if (inReach(b, 0))
      return f.eclipse && clockZones.includes(b.zone) ? '월식 관측' : resources[b.zone - 1] + ' · 조사'
    if (
      b.zone === 1 &&
      s.task === 2 &&
      stations.slice(1, 3).some((_, i) => inReach(b, i + 1) && !bit(s.checks, i))
    )
      return '구조 인형'
    if (
      b.zone === f.zone &&
      f.alarm &&
      !f.harvestUntil &&
      stations.slice(1).some((_, i) => inReach(b, i + 1) && !bit(f.switches, i))
    )
      return '비상 스위치'
  }
}
export function SeasonHUD({ view, open }: Props & { open: () => void }) {
  const label = nearby(view)
  return label ? (
    <button className="season-prompt" onClick={open}>
      <Compass />
      {label}
    </button>
  ) : null
}
export default function Season({ view: v, send, travel, close }: Props) {
  const { me: b, festival: f, now } = v,
    s = b.season,
    z = b.zone,
    field = z >= 1 && z <= 8
  const [tab, pick] = useState(
    !s?.away && nearby(v) ? (field ? 1 : f?.night && s?.progress !== 2 ? 2 : 0) : 0,
  )
  const [region, select] = useState(field ? z - 1 : 0)
  const [demo, selectDemo] = useState(0)
  const [sound, setSound] = useState(s?.sounds ? sounds.findIndex((_, i) => bit(s.sounds, i)) : 0)
  const [address, setAddress] = useState('')
  const [message, write] = useState(0)
  const [hint, setHint] = useState('')
  if (!s || !f) return <p>달력을 불러오는 중입니다.</p>
  const act = (c: Omit<SeasonCmd, 'type'> & { index?: number; choice?: number; to?: string }) =>
    send({ type: 'season', ...c } as SeasonCmd)
  const go = (zone: number, index = 0) => {
    if (zone !== z) return travel(zone)
    send({ type: 'move', ...stations[index] })
    close()
  }
  const location = (zone: number, index: number, label: string, action: () => void, disabled = false) => (
    <button disabled={disabled} onClick={z === zone && inReach(b, index) ? action : () => go(zone, index)}>
      {disabled
        ? label
        : z !== zone
          ? zones[zone] + ' 이동'
          : inReach(b, index)
            ? label
            : label + ' 위치로 걷기'}
    </button>
  )
  const inTown = (label: string, action: () => void, disabled = false) => (
    <button disabled={disabled} onClick={z ? () => travel(0) : action}>
      {z && !disabled ? '중앙홀 이동' : label}
    </button>
  )
  const unlocked = count(s.rubbings) + count(s.sounds) + count(s.demos) + count(s.souvenirs)
  const board = f.letter,
    today = new Date(now + 32400000).toISOString()
  const album = (
    title: string,
    list: string[],
    mask: number,
    icon: ReactNode,
    detail: (i: number) => string,
    click?: (i: number) => void,
  ) => (
    <>
      <h3>
        {title}{' '}
        <small>
          {count(mask)} / {list.length}
        </small>
      </h3>
      <div className="season-album">
        {list.map((name, i) => (
          <button key={name} data-owned={bit(mask, i)} disabled={!click} onClick={() => click?.(i)}>
            {bit(mask, i) ? icon : <span>◇</span>}
            <b>{name}</b>
            <small>{detail(i)}</small>
          </button>
        ))}
      </div>
    </>
  )
  const home = () => {
    const empty = slotNames.filter((_, i) => !b.gear?.items.some((item) => item.slot === i))
    return (
      <div className="cols two">
        <div>
          {s.away > 0 && (
            <section className="season-return">
              <h3>{s.away}일 만의 귀환</h3>
              <p>
                마지막 전시 · {areas[s.lastExhibit]?.exhibit ?? '첫 전시 준비 중'}
                <br />
                이번 주 통로 · {routes[v.ballot.active]?.place ?? '개표 대기'}
                <br />빈 장비 {10 - gearSlots(b).worn}칸 · {empty.join(', ') || '모두 장착'}
              </p>
              <button onClick={() => act({ op: 'read' })}>안내 확인</button>
            </section>
          )}
          <h3>
            오늘의 의뢰 <small>남은 의뢰 {s.tickets} / 3</small>
          </h3>
          <p>
            하나를 골라 두 번 해내고 중앙홀에 보고하면 공구 상자 1개와 평판 15를 받습니다. 매일 새벽 5시에
            하나씩 늘어납니다.
          </p>
          <div className="season-row">
            {dailyNames.map((name, i) => (
              <button
                key={name}
                disabled={s.task >= 0 || !s.tickets}
                aria-pressed={s.task === i}
                onClick={() => act({ op: 'choose', index: i })}
              >
                {name}
                {s.task === i ? ' ' + s.progress + '/2' : ''}
              </button>
            ))}
          </div>
          {s.task !== -1 && (
            <section>
              <b>
                {
                  [
                    '두 지역의 채집 지점 조사',
                    '두 지역에서 재료 채집',
                    '동료 1명 구조 또는 부팅 정원의 인형 2개 구조',
                  ][s.task]
                }
              </b>
              <p>
                {s.task === 2
                  ? '초귀요미아빠의 인형을 찾아보세요.'
                  : areas
                      .filter((_, i) => bit(s.checks, i))
                      .map((a) => a.name)
                      .join(' · ') || '현장 탭에서 목적지를 정하세요.'}
              </p>
              {s.progress === 2 ? (
                inTown('의뢰 보고', () => act({ op: 'claim' }))
              ) : (
                <button
                  onClick={() => {
                    select(s.task === 2 ? 0 : areas.findIndex((_, i) => !bit(s.checks, i)))
                    pick(1)
                  }}
                >
                  현장 안내
                </button>
              )}
            </section>
          )}
          {!!s.boxes &&
            inTown('공구 상자 열기 × ' + s.boxes + ' · 광석 3, 앰풀 2, 안료 1', () => act({ op: 'open' }))}
        </div>
        <div>
          <h3>
            정해진 시간에 열리는 일 <small>한국 시간</small>
          </h3>
          <div className="season-list">
            {[
              ['매시 20분', '청색 디스켓 수송', () => travel(3)],
              [
                '3시간마다',
                '장치 이상 · ' + zones[f.zone],
                () => {
                  select(f.zone - 1)
                  pick(1)
                },
              ],
              ['수·일 14시 / 22시', 'Moonlord의 월식', () => pick(2)],
              ['금 20~23시', 'Ospaggi의 야시장', () => pick(2)],
              ['토 21시', '부트 성채전', () => travel(17)],
              ['월 05시', '전시 집계 · ' + (routes[v.ballot.active]?.name ?? '새 길'), () => travel(0)],
            ].map(([at, name, fn]) => (
              <button key={String(at)} onClick={fn as () => void}>
                <small>{String(at)}</small>
                {String(name)}
                <span>›</span>
              </button>
            ))}
          </div>
          <More label={'시즌 ' + (f.season + 1) + ' 기록과 순위 (내 점수 ' + s.score + ')'}>
            <p>
              {f.week <= 3
                ? '첫 기록자의 이름을 지역별로 새기고 있습니다.'
                : f.week <= 8
                  ? '뒤늦게 도착한 플레이어의 첫 현장 조사를 지원합니다.'
                  : '여덟 이름의 전시회가 열렸습니다.'}{' '}
              {s.late && b.level < 30 ? '첫 조사 경험치 50% 추가. ' : ''}시즌이 끝나면 경쟁 기록은 초기화되고
              도감과 보상은 남습니다.
            </p>
            <p>
              첫 기록자 ·{' '}
              {f.donors
                .map((n, i) => (n ? areas[i].exhibit + ' ' + n : ''))
                .filter(Boolean)
                .join(' / ') || '아직 기증자가 없습니다.'}
            </p>
            <p>
              구조 명부 ·{' '}
              {f.helpers.map((h) => h.name + ' ' + h.count + '명').join(' / ') || '등록된 구조자 없음'}
              <br />
              {f.records.length ? '지난 시즌 · ' + f.records.join(' / ') : ''}
            </p>
            <button aria-pressed={s.consent} onClick={() => act({ op: 'consent' })}>
              내 구조 {s.rescued}명 · {s.consent ? '명부 공개 취소' : '공개 명부 등재 동의'}
            </button>
          </More>
        </div>
      </div>
    )
  }
  function moon() {
    return (
      <section>
        <h3>
          <Moon />
          월식 관측 {s!.sky && <Star />}
        </h3>
        <p>
          수·일 14시와 22시부터 한 시간 동안 세 지역의 시계를 같은 박자에 맞추세요. 첫 시계부터 90초 안에
          성공하면 별빛 장식과 평판 20을 받습니다.
        </p>
        {f.eclipse && (
          <>
            <b>
              {f.clocks === 7
                ? '관측 성공'
                : f.beat +
                  1 +
                  '번째 박자 · ' +
                  (f.alignedUntil > now ? duration(f.alignedUntil - now) : '대기 중')}
            </b>
            <div className="season-row">
              {clockZones.map((zone, i) => (
                <button
                  key={zone}
                  aria-pressed={bit(f.clocks, i)}
                  onClick={() => {
                    select(zone - 1)
                    pick(1)
                  }}
                >
                  {zones[zone]} {bit(f.clocks, i) && '✓'}
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    )
  }
  function fieldPage() {
    const area = region + 1
    const at = area === z
    const gathered = s!.regrow[region] > now
    return (
      <div className="cols side">
        <div>
          <h3>어디를 조사할까요?</h3>
          <div className="season-grid">
            {areas.map((a, i) => (
              <button key={a.name} aria-pressed={region === i} onClick={() => select(i)}>
                {a.name}
                {i + 1 === f.zone && f.alarm ? ' !' : ''}
              </button>
            ))}
          </div>
        </div>
        <div>
          <section>
            <h3>
              {resources[region]}{' '}
              <small>{at ? Math.ceil(Math.hypot(b.x + 4, b.z - 9)) + 'm' : '입구 서쪽'}</small>
            </h3>
            <p>{materialText(gatherings[region])} · 5분마다 다시 자랍니다.</p>
            {!at ? (
              <button onClick={() => travel(area)}>
                Lv.{areas[region].level} {zones[area]} 이동
              </button>
            ) : !inReach(b, 0) ? (
              <button onClick={() => go(area)}>채집 지점으로 걷기</button>
            ) : (
              <div className="season-row">
                <button
                  disabled={s!.task === 0 ? bit(s!.checks, region) : bit(s!.surveyed, region)}
                  onClick={() => act({ op: 'survey' })}
                >
                  {bit(s!.surveyed, region) ? '재조사' : '첫 조사'}
                </button>
                <button disabled={gathered} onClick={() => act({ op: 'gather' })}>
                  {gathered ? duration(s!.regrow[region] - now) : '채집하기'}
                </button>
                <button
                  disabled={bit(s!.sounds, region)}
                  onClick={() => {
                    if (!s!.wind) act({ op: 'wind' })
                    act({ op: 'record' })
                    play(region)
                  }}
                >
                  {bit(s!.sounds, region) ? '녹음 완료' : '측량기 녹음'}
                </button>
              </div>
            )}
            {at && f.eclipse && clockZones.includes(z) && inReach(b, 0) && (
              <>
                <p>달빛의 박자 · {f.beat + 1}번째</p>
                <div className="season-row">
                  {[1, 2, 3].map((n, i) => (
                    <button
                      key={n}
                      disabled={bit(f.clocks, clockZones.indexOf(z))}
                      onClick={() => act({ op: 'clock', index: i })}
                    >
                      {n}박
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
          {s!.task === 2 && area === 1 && (
            <>
              <h3>구조 훈련 · {s!.progress}/2</h3>
              <div className="season-row">
                {[0, 1].map((i) => (
                  <div key={i}>
                    {location(
                      1,
                      i + 1,
                      '인형 ' + (i + 1) + ' 구조',
                      () => act({ op: 'dummy', index: i }),
                      bit(s!.checks, i) || s!.progress === 2,
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
          <h3>돌발 임무 · {zones[f.zone]}</h3>
          {f.harvestUntil > now ? (
            <>
              <p>장치 복구 완료 · 숨은 채집장 폐쇄까지 {duration(f.harvestUntil - now)}</p>
              {location(
                f.zone,
                0,
                s!.hidden === f.slot ? '수령 완료' : '재료 두 배와 안료 받기',
                () => act({ op: 'hidden' }),
                s!.hidden === f.slot,
              )}
            </>
          ) : f.alarm ? (
            <>
              <p>
                {duration(f.start + 300000 - now)} 안에 스위치 두 개를 꺼야 합니다. 실패하면 적이 증원됩니다.
              </p>
              {f.zone !== z ? (
                <button onClick={() => travel(f.zone)}>{zones[f.zone]} 이동</button>
              ) : (
                <div className="season-row">
                  {[0, 1, 2].map((i) => (
                    <div key={i}>
                      {location(
                        z,
                        i + 1,
                        '스위치 ' + (i + 1),
                        () => act({ op: 'switch', index: i }),
                        bit(f.switches, i),
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p>
              다음 이상 현상 · {time(f.start + 10800000)}. 5분 안에 장치를 고치면 10분간 숨은 채집장이
              열립니다.
            </p>
          )}
          {f.eclipse && moon()}
        </div>
      </div>
    )
  }
  const night = () => {
    const file = board?.file ?? 0
    const evidence = [
      '첫 편지는 접수대에서 열렸습니다. 크기가 0인 편지는 몇 번일까요?',
      '영사기에 두 장면을 겹치니 서랍 열쇠에 ' + board?.drawer + '번이 보입니다.',
      '이름이 같은 백업은 빈 파일보다 1분 먼저 저장되었습니다.',
      '사본에서 첫 야간증을 발급한 관장의 직인이 드러났습니다.',
    ]
    const choices = [
      ['001', '002', '003'],
      ['7번', '17번', '27번'],
      ['TXT 원본 지우기', 'BAK 사본 복사', '원본 덮어쓰기'],
      ['하늘소', '나현파파', 'Ospaggi'],
    ]
    return (
      <div className="cols two">
        <div>{moon()}</div>
        <div>
          <h3>
            <ShoppingBag />
            금요일 야시장
          </h3>
          <p>20시부터 23시까지 중앙홀에서 장인 시연, 노점 투표와 엽서 무늬 교환이 열립니다.</p>
          {f.night &&
            (!z ? (
              <>
                <section>
                  <button
                    disabled={s.ordered === f.marketStart || b.ore < 2}
                    onClick={() => act({ op: 'order' })}
                  >
                    주문 시연 · 광석 2 → 안료 2
                  </button>
                  <p>노점 간판 투표 · 계정당 1표</p>
                  <div className="season-row">
                    {signs.map((n, i) => (
                      <button
                        key={n}
                        disabled={f.voted >= 0}
                        aria-pressed={f.voted === i}
                        onClick={() => act({ op: 'vote', index: i })}
                      >
                        {n} {f.votes[i]}
                      </button>
                    ))}
                  </div>
                  <p>태엽 측량기 복제 외장 · 안료 1개</p>
                  <div className="season-row">
                    {dyes.map((n, i) => (
                      <button
                        key={n}
                        disabled={!s.pigment || bit(s.designs, i)}
                        onClick={() => act({ op: 'dye', index: i })}
                      >
                        {n} {bit(s.designs, i) && '✓'}
                      </button>
                    ))}
                  </div>
                </section>
                {!board ? (
                  <button onClick={() => act({ op: 'start' })}>반송된 편지 시작 · 8분</button>
                ) : board.winner ? (
                  <p>
                    {board.winner} 님이 발송했습니다. 최초 성공 시 황동 우편함, 다음 주부터 편지지 무늬를
                    받습니다.
                  </p>
                ) : (
                  <>
                    <h3>
                      반송된 편지 <small>{duration(board.until - now)} 남음</small>
                    </h3>
                    <pre>
                      {'D:\\POST> DIR\n' +
                        [0, 1, 2]
                          .map(
                            (i) =>
                              'NIGHT00' +
                              (i + 1) +
                              ' TXT  ' +
                              (i === file ? '  0' : '128') +
                              '   23:5' +
                              (i === file ? 8 : i + 3),
                          )
                          .join('\n') +
                        '\nNIGHT00' +
                        (file + 1) +
                        ' BAK  128   23:57'}
                    </pre>
                    <p>
                      1~5인 조사 · 파티원끼리 단서를 나눠 찾을 수 있습니다. 틀린 사본은 한 단계 전으로
                      돌아갑니다. 재조사 {board.round}회
                    </p>
                    {evidence.map((text, k) =>
                      bit(board.mask, k) ? (
                        <p key={text}>✓ {text}</p>
                      ) : (k === 3 && board.mask !== 7) ||
                        (!v.social.party && board.mask !== (1 << k) - 1) ? null : (
                        <section key={text}>
                          <p>{text}</p>
                          <div className="season-row">
                            {choices[k].map((n, i) => (
                              <button key={n} onClick={() => act({ op: 'letter', index: k, choice: i })}>
                                {n}
                              </button>
                            ))}
                          </div>
                          {k === 3 && (
                            <div className="season-row">
                              {choices[k].map((n, i) => (
                                <button key={n} onClick={() => act({ op: 'pin', index: i })}>
                                  추천 {n} {board.votes[i]}
                                </button>
                              ))}
                            </div>
                          )}
                        </section>
                      ),
                    )}
                  </>
                )}
              </>
            ) : (
              <button onClick={() => travel(0)}>중앙홀로 이동</button>
            ))}
          {!f.night && (
            <p>
              반송된 편지 · 매주 금요일, 8분 안에 사라진 수신인을 찾으세요. 혼자 또는 파티와 함께 풀 수
              있습니다.
            </p>
          )}
        </div>
      </div>
    )
  }
  const collection = () => (
    <div className="cols two">
      <div>
        <h3>
          기념품 {unlocked} / 30 <small>기록판 {count(s.prints)} / 8</small>
        </h3>
        {album(
          '보스 탁본',
          areas.map((a) => a.boss),
          s.rubbings,
          <Disc3 />,
          (i) => areas[i].name,
        )}
        {album('주민 기념품', souvenirs, s.souvenirs, <Feather />, (i) => npcs[i].name)}
        {album(
          '장소의 소리',
          sounds,
          s.sounds,
          <Headphones />,
          (i) => (bit(s.sounds, i) ? '다시 듣기' : areas[i].name),
          (i) => (bit(s.sounds, i) ? play(i) : (select(i), pick(1))),
        )}
      </div>
      <div>
        {album(
          '직업 시연',
          demos.map((d) => d[0]),
          s.demos,
          <Check />,
          (i) => (bit(s.demos, i) ? '완료' : '도전'),
          (i) => {
            setHint('')
            selectDemo(i)
          },
        )}
        <section>
          <b>
            {demos[demo][0]} · {demos[demo][1]}
          </b>
          {bit(s.demos, demo) ? (
            <p>시연을 마쳤습니다.</p>
          ) : z ? (
            <button onClick={() => travel(0)}>중앙홀로 이동</button>
          ) : (
            <div className="season-row">
              {demos[demo].slice(2).map((a, i) => (
                <button
                  key={a}
                  onClick={() => {
                    act({ op: 'demo', index: demo, choice: i })
                    setHint('다른 동작으로 다시 도전하세요.')
                  }}
                >
                  {a}
                </button>
              ))}
            </div>
          )}
          {!bit(s.demos, demo) && hint && <small>{hint}</small>}
        </section>
        <h3>지역 기록판</h3>
        <p>
          지정 몬스터에게서 25% 확률로 기록편을 얻습니다. 네 번 놓치면 다섯 번째에 확정됩니다. 중앙홀에서
          5장을 등록하면 안료와 평판을 받습니다.
        </p>
        <div className="season-list">
          {areas.map((a, i) => (
            <button
              key={i}
              disabled={bit(s.prints, i) || s.fragments[i] < 5}
              onClick={() => (z ? travel(0) : act({ op: 'print', index: i }))}
            >
              <small>{a.mobs[0]}</small>
              {a.name}{' '}
              <span>
                {bit(s.prints, i)
                  ? '등록됨'
                  : s.fragments[i] >= 5
                    ? z
                      ? '중앙홀 이동'
                      : '등록'
                    : s.fragments[i] + '/5'}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
  const companion = () => {
    const members = v.social.guild?.members.filter((m) => m.id !== b.id) ?? []
    return (
      <>
        <section className={'season-device ' + (s.sky ? 'sky' : '')}>
          <Cog className={s.wind ? 'wound' : ''} />
          <div>
            <b>태엽 측량기</b>
            <p>현장에서 소리를 녹음하고 길드원에게 엽서를 전합니다.</p>
          </div>
          <button aria-pressed={s.wind} onClick={() => act({ op: 'wind' })}>
            {s.wind ? '쉬게 하기' : '태엽 감기'}
          </button>
        </section>
        <div className="season-row">
          {dyes.map(
            (n, i) =>
              bit(s.designs, i) && (
                <button key={n} aria-pressed={s.paint === i} onClick={() => act({ op: 'wear', index: i })}>
                  {n} 외장
                </button>
              ),
          )}
        </div>
        <h3>
          <Mail />
          {s.mailbox ? '황동 우편함' : '소리 엽서'} <small>무늬 {s.paper}종</small>
        </h3>
        {!members.length ? (
          <p>함께하는 길드원이 있으면 소리를 담은 엽서를 보낼 수 있습니다.</p>
        ) : !s.sounds ? (
          <button onClick={() => pick(1)}>현장 녹음하러 가기</button>
        ) : (
          <section>
            <select aria-label="받는 길드원" value={address} onChange={(e) => setAddress(e.target.value)}>
              <option value="">길드원 선택</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <select aria-label="녹음 선택" value={sound} onChange={(e) => setSound(+e.target.value)}>
              {sounds.map(
                (n, i) =>
                  bit(s.sounds, i) && (
                    <option key={n} value={i}>
                      {n}
                    </option>
                  ),
              )}
            </select>
            <select aria-label="문구 선택" value={message} onChange={(e) => write(+e.target.value)}>
              {greetings.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                </option>
              ))}
            </select>
            <button
              disabled={!s.wind || !address || now < s.postAt}
              onClick={() => act({ op: 'send', to: address, index: sound, choice: message })}
            >
              {!s.wind ? '먼저 태엽을 감으세요' : now < s.postAt ? duration(s.postAt - now) : '엽서 발송'}
            </button>
          </section>
        )}
        {s.inbox.map((m) => (
          <section key={m.sent + m.from}>
            <small>
              {m.from} · {time(m.sent)}
            </small>
            <p>{greetings[m.message]}</p>
            <button onClick={() => play(m.sound)}>
              <Volume2 />
              {sounds[m.sound]}
            </button>
          </section>
        ))}
      </>
    )
  }
  return (
    <div className="season">
      <header>
        <small>
          {today.slice(5, 10)} {weekdays[f.dow]}요일 · {time(now)} KST
        </small>
        <span>
          <Sun />
          시즌 {f.season + 1} · {f.week}주차{' '}
          <b>
            평판 {s.rep} · 안료 {s.pigment}
          </b>
        </span>
      </header>
      <nav>
        {pages.map((name, i) => {
          const I = icons[i]
          return (
            <button key={i} aria-pressed={tab === i} onClick={() => pick(i)}>
              <I />
              {name}
            </button>
          )
        })}
      </nav>
      <div className="season-page" key={tab}>
        {[home, fieldPage, night, collection, companion][tab]()}
      </div>
    </div>
  )
}
