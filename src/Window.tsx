import { useEffect, useRef, type ReactNode } from 'react'
import {
  Anvil,
  Backpack,
  BookMarked,
  Boxes,
  CalendarDays,
  Castle,
  CircleHelp,
  Clock3,
  Coins,
  Cpu,
  Dumbbell,
  FlaskRound,
  Gem,
  Hammer,
  Landmark,
  LayoutGrid,
  Mail,
  Map,
  Megaphone,
  MessageCircle,
  PawPrint,
  Scale,
  ScrollText,
  ShieldCheck,
  Shirt,
  Store,
  Swords,
  Terminal,
  Users,
  X,
} from 'lucide-react'
import type { View } from '../shared/protocol'
import { statPoints } from '../shared/field'
import { areas, countExhibits, progress } from '../shared/expedition'

export type Group = 'hero' | 'quest' | 'world' | 'shop' | 'team' | 'system'
type Panel = { title: string; about: string; icon: typeof Map; group: Group; key?: string; words?: string }
export const groups: Record<Exclude<Group, 'system'>, string> = {
  hero: '내 캐릭터',
  quest: '할 일',
  world: '지도와 사람',
  shop: '상점과 제작',
  team: '함께하기',
}
// One registry names every window. The menu, the window header and its side tabs all read from it.
export const panels: Record<string, Panel> = {
  bag: { title: '가방', about: '가진 물건을 보고 사용합니다', icon: Backpack, group: 'hero', key: 'I' },
  gear: {
    title: '장비',
    about: '무기와 방어구를 입고, 만들고, 보관합니다',
    icon: Shirt,
    group: 'hero',
    key: 'U',
    words: '창고 복원 제작 착용',
  },
  skills: {
    title: '기술',
    about: '기술 효과를 보고 단축키를 바꿉니다',
    icon: Swords,
    group: 'hero',
    key: 'K',
    words: '스킬',
  },
  field: {
    title: '능력치와 훈련',
    about: '능력치를 올리고 보스와 연습합니다',
    icon: Dumbbell,
    group: 'hero',
    key: 'N',
    words: '훈련실 스탯 구조 귀환 염색 외형 칭호',
  },
  boot: {
    title: '보조 능력',
    about: '디스켓 용량 안에서 능력을 골라 담습니다',
    icon: Cpu,
    group: 'hero',
    key: 'B',
    words: '부팅 디스켓',
  },
  journal: {
    title: '의뢰',
    about: '지역별 할 일과 보상을 확인합니다',
    icon: ScrollText,
    group: 'quest',
    key: 'J',
    words: '퀘스트 수첩',
  },
  story: { title: '이야기', about: '지금까지 찾은 편지를 읽습니다', icon: BookMarked, group: 'quest' },
  outbox: {
    title: '편지 의뢰',
    about: '주인에게 닿지 못한 편지를 전해 줍니다',
    icon: Mail,
    group: 'quest',
    words: '미발송',
  },
  season: {
    title: '일정과 행사',
    about: '오늘의 의뢰와 정해진 시간에 열리는 행사',
    icon: CalendarDays,
    group: 'quest',
    key: 'L',
    words: '시즌 달력 일일',
  },
  gallery: {
    title: '전시실',
    about: '되찾은 전시품을 보고 다음 길에 투표합니다',
    icon: Landmark,
    group: 'quest',
    words: '기증',
  },
  trial: {
    title: '최종 재판',
    about: '전시품 8점을 모두 모으면 열립니다',
    icon: Scale,
    group: 'quest',
    words: '삭제국',
  },
  map: {
    title: '지도',
    about: '목적지를 고르면 길을 따라 자동으로 달립니다',
    icon: Map,
    group: 'world',
    key: 'M',
    words: '지역 이동 던전 레이드 영번 드라이브',
  },
  people: { title: '주민', about: '말을 걸 수 있는 주민과 있는 곳', icon: MessageCircle, group: 'world' },
  bestiary: {
    title: '몬스터 도감',
    about: '몬스터가 나오는 곳과 피하는 법, 전리품',
    icon: PawPrint,
    group: 'world',
    words: '마물 사냥',
  },
  shop: { title: '물약 상점', about: '체력을 회복하는 물약을 삽니다', icon: FlaskRound, group: 'shop' },
  forge: {
    title: '무기 강화',
    about: '광석과 크레딧으로 무기를 강하게 만듭니다',
    icon: Hammer,
    group: 'shop',
    words: '수리 대장간',
  },
  market: {
    title: '부품 제작',
    about: '재료로 물약과 장착 부품을 만듭니다',
    icon: Anvil,
    group: 'shop',
    key: 'T',
  },
  trading: {
    title: '거래소',
    about: '다른 사람의 물건을 사고 내 물건을 팝니다',
    icon: Coins,
    group: 'shop',
    words: '위탁 판매 구매',
  },
  personal: {
    title: '개인 상점',
    about: '다른 사람이 내놓은 장비와 제작 부탁',
    icon: Store,
    group: 'shop',
    words: '노점',
  },
  booth: { title: '시간 노점', about: '아침과 저녁에만 여는 싼 가게', icon: Clock3, group: 'shop' },
  social: {
    title: '파티와 길드',
    about: '함께할 사람을 초대하고 대화합니다',
    icon: Users,
    group: 'team',
    key: 'G',
    words: '금고 외교 회관',
  },
  board: {
    title: '동료 모집',
    about: '모집 글을 올리거나 참가합니다',
    icon: Megaphone,
    group: 'team',
    words: '게시판 채팅',
  },
  vault: {
    title: '길드 창고',
    about: '길드원끼리 장비를 빌려주고 우편을 받습니다',
    icon: Boxes,
    group: 'team',
    words: '우편 대여',
  },
  siege: {
    title: '성채전',
    about: '길드끼리 거점을 두고 겨룹니다',
    icon: Castle,
    group: 'team',
    words: '공성',
  },
  escort: { title: '호위', about: '디스켓 운반을 돕고 보수를 받습니다', icon: ShieldCheck, group: 'team' },
  menu: { title: '전체 메뉴', about: '무엇을 할지 고르세요', icon: LayoutGrid, group: 'system' },
  help: { title: '조작과 설정', about: '키 안내와 글자 크기', icon: CircleHelp, group: 'system', key: 'H' },
  dos: {
    title: 'DOS 명령창',
    about: '명령어로 검색하고 이동합니다',
    icon: Terminal,
    group: 'system',
    key: '/',
  },
}
const alias: Record<string, string> = { letter: 'story', clue: 'journal', escapeDisk: 'field' }
export const panelOf = (id: string) =>
  Object.hasOwn(panels, alias[id] ?? id) ? (alias[id] ?? id) : undefined

/** Short badges for windows that hold something to collect or answer right now. */
export function alerts(v: View): Record<string, string> {
  const b = v.me,
    out: Record<string, string> = {}
  const points = statPoints(b.level) - (b.field?.stats ?? []).reduce((sum, n) => sum + n, 0)
  if (points > 0) out.field = '점수 ' + points
  if (areas.some((_, i) => progress(b, i).ready || progress(b, i).sideReady)) out.journal = '보상'
  if (v.social.invites.length) out.social = '초대 ' + v.social.invites.length
  if (v.vault?.mail.length) out.vault = '우편 ' + v.vault.mail.length
  if (b.season?.progress === 2) out.season = '보상'
  return out
}
/** Why a window is not usable yet, if it is not. */
export function lockNote(id: string, v: View) {
  if (id === 'boot' && v.me.level < 10) return 'Lv.10부터'
  if (id === 'trial' && countExhibits(v.me) < 8) return '전시품 ' + countExhibits(v.me) + '/8'
}

export function More({ label = '자세한 규칙', children }: { label?: string; children: ReactNode }) {
  return (
    <details className="more">
      <summary>{label}</summary>
      <div>{children}</div>
    </details>
  )
}
export function Keys({ of }: { of: string }) {
  return (
    <span className="keys">
      {of.split(' ').map((k) => (
        <kbd key={k}>{k}</kbd>
      ))}
    </span>
  )
}

/** The latest result message, only if it arrived after this screen was opened. */
export function useFresh(view: View) {
  const text = view.messages.join('\n')
  const first = useRef(text)
  const last = view.messages.at(-1)
  return text !== first.current && last && !last.includes(' › ') ? last : undefined
}
export function Frame({
  id,
  view,
  open,
  close,
  children,
}: {
  id: string
  view: View
  open: (id: string) => void
  close: () => void
  children: ReactNode
}) {
  const p = panels[id],
    m = view.me
  const rail = Object.entries(panels).filter(([, q]) => q.group === p.group)
  const badge = alerts(view)
  const current = useRef<HTMLButtonElement>(null)
  // On phones the side tabs become a scrolling strip.
  useEffect(() => {
    // Braces matter: recent Chrome returns a promise here, which React would call as a cleanup.
    void current.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [id])
  return (
    <div className={'frame tint-' + p.group}>
      <header className="frameHead">
        <span className="frameIcon">
          <p.icon />
        </span>
        <div>
          <h2>{p.title}</h2>
          <p>{p.about}</p>
        </div>
        <div className="purse">
          <span title="크레딧 · 게임에서 쓰는 돈">
            <Coins />
            {m.credits.toLocaleString('ko-KR')} <i>Cr</i>
          </span>
          <span title="광석 · 강화와 제작 재료">
            <Gem />
            {m.ore.toLocaleString('ko-KR')} <i>광석</i>
          </span>
        </div>
        <button className="frameClose" onClick={close} aria-label="닫기">
          <X />
          <kbd>Esc</kbd>
        </button>
      </header>
      {id !== 'menu' && (
        <nav className="frameRail" aria-label="관련 화면">
          {rail.map(([key, q]) => (
            <button
              key={key}
              ref={key === id ? current : undefined}
              aria-current={key === id ? 'page' : undefined}
              title={q.about}
              onClick={() => key !== id && open(key)}
            >
              <q.icon />
              <span>{q.title}</span>
              {badge[key] && <b className="badge">{badge[key]}</b>}
            </button>
          ))}
        </nav>
      )}
      <div className="frameBody" key={id}>
        {children}
      </div>
    </div>
  )
}
