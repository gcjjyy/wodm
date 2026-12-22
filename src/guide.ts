import { driveClock, driveGoal, driveNames, driveZone } from '../shared/drive'
import { dispatches } from '../shared/outbox'
import { zones, npcs } from '../shared/catalog'
import { gearSkill } from '../shared/gear'
import { areas, areaIndex, bit, countExhibits, hasExhibit, objectives, progress } from '../shared/expedition'
import { jobs } from '../shared/catalog'
import { defaultKeys } from '../shared/skillKeys'
import type { View } from '../shared/protocol'

export const residents = [
  {
    race: 0,
    job: 2,
    work: '관장',
    call: '이봐, 이 디스켓 좀 보게!',
    question: '부팅등이 뭐예요?',
    reply:
      'A: 드라이브 옆의 조그만 불빛일세. 저게 깜빡일 때 디스켓을 뽑으면 마지막 줄이 날아가지. 정원에 흩어진 접점 셋을 모아 불부터 켜 보세.',
  },
  {
    race: 2,
    job: 7,
    work: '대장간',
    call: '날이 무뎌졌군. 이리 줘 봐.',
    question: '이 인두는 누가 쓰던 거예요?',
    reply:
      '누군지 알아내려면 손잡이의 숫자를 읽어 봐. 아침마다 같은 사람이 그걸 들고 고장 난 컴퓨터를 고쳐 줬지. 이름 한 번 안 묻고 돌려보낸 게 후회돼.',
  },
  {
    race: 1,
    job: 3,
    work: '전시실',
    call: '명패 뒤에 글씨가 보여요.',
    question: '파일만 남으면 복원된 거 아닌가요?',
    reply:
      '한 분은 디스크를 읽어 주셨고, 한 분은 설명서를 밤새 다시 쳤어요. 파일만 열어 보면 그 두 분이 사라져요. 그래서 전시품마다 남은 흔적을 모으고 있죠.',
  },
  {
    race: 3,
    job: 4,
    work: '상점',
    call: '물약 한 병에 12크레딧!',
    question: '값표에 왜 이름을 적어요?',
    reply:
      '예전 자료실에선 빈 디스켓 한 장이 대금이었어. 누가 어디서 구했는지 적어 두면 다음 사람이 감사 편지를 보낼 수 있었지. 오늘도 그런 편지 한 통이 돌아왔어.',
  },
  {
    race: 7,
    job: 6,
    work: '부팅 설정',
    call: '여덟 번째 박자가 비었어.',
    question: '시계가 왜 자꾸 멈추죠?',
    reply:
      '밤 열두 시마다 전화선 너머에서 모뎀이 우네. 마지막 한 박이 비어야 저쪽 사람이 답을 보내지. 공명 회랑의 오르골도 그렇게 들어 보게.',
  },
  {
    race: 0,
    job: 0,
    work: '사냥 안내',
    call: '먼저 분진나방부터 잡아 봐!',
    question: '구조대가 왜 정원에 있죠?',
    reply:
      '처음 접속한 친구들이 길을 잃곤 하거든. 내가 마지막으로 붙들고 올라온 친구도 손에 파란 디스켓을 꼭 쥐고 있었어. 그런데 구조 명부엔 빈칸만 남았더군.',
  },
  {
    race: 4,
    job: 5,
    work: '길드',
    call: '같이 싸울 사람을 찾나?',
    question: '왜 깃발에 문장이 없어요?',
    reply:
      '성벽을 맨 처음 세운 사람들 이름을 수놓았지. 지난밤에 전부 풀려 버렸어. 명부를 고치면 우리 깃발도 다시 펄럭이겠지.',
  },
  {
    race: 1,
    job: 1,
    work: '호위',
    call: '북쪽에 푸른빛이 보여.',
    question: '디스켓을 누가 떨어뜨렸나요?',
    reply:
      '두 사람이 늪을 건넜어. 돌아오는 길엔 세 사람의 발자국이 찍혔지. 사슬 지도에서 가짜 흔적을 가려내면 진짜 운반자가 보일 거야.',
  },
  {
    race: 5,
    job: 8,
    work: '삭제국 재판',
    call: '증인이 여덟이면 문을 열겠다.',
    question: '왜 기증자들의 이름을 지웠죠?',
    reply:
      '한 칸에 여덟 이름이 겹쳤다. 나는 그것을 오류로 판정했다. 그 손들이 모두 다른 사람의 것이라고? 증거를 전부 전시하라. 내 판정을 다시 열겠다.',
  },
]
export const chapters = [
  [
    '꺼진 부팅등',
    'BOOT.LOG',
    '폐관 후, 밤 열두 시. 꺼 둔 486의 모뎀이 울렸다. 자료실에 남은 마지막 글에는 “제 파일을 받으신 분, 제 이름도 보이나요?”라고 적혀 있었다. 답장을 쓰자 A 드라이브가 덜컹거렸다.',
  ],
  [
    '인두에 새긴 번호',
    'TEMP.BAK',
    '임시 파일의 끝에서 납 냄새가 났다. ‘고친 사람 이름은 접수표 뒷면에 씁니다.’ 작업장의 풀무에 마지막 수리표가 걸려 있었다.',
  ],
  [
    '세 번째 발자국',
    'CHAIN.MAP',
    '읽을 수 없는 섹터들을 잇자 물길이 나타났다. 하츠야가 건넨 지도 위로 두 사람을 쫓아가는 낯선 발자국이 하나 더 찍혔다.',
  ],
  [
    '아무도 없는 한 박',
    'ECHO.SND',
    '기록에 남은 잡음을 빠르게 돌리자 한 소절이 들렸다. 같은 날 같은 시각에 녹음한 여덟 목소리. 마지막 한 박만 비어 있었다.',
  ],
  [
    '한 사람의 여덟 필체',
    'LIST.ARJ',
    '오르골 속 대출 장부를 풀자 같은 제목의 글 여덟 개가 나타났다. 하나를 꺼낼 때마다 먼저 꺼낸 글에 덮어쓸 것인지 물어 왔다.',
  ],
  [
    '고치면 지워지는 것',
    'MIRROR.CHK',
    '자동 복구를 실행하기 직전, 거울 뒤에 붙인 쪽지가 보였다. ‘긁힌 곳은 남겨 주세요. 거기가 우리 집 주소예요.’',
  ],
  [
    '같은 날의 두 저녁',
    'DIARY.TXT',
    '모니터 한쪽에서는 누군가 전송을 시작했고 다른 쪽에서는 전화선이 끊어졌다. 두 사람은 그날의 마지막 문장을 서로 다르게 기억했다.',
  ],
  [
    '라벨 한 장',
    'NAMES.DAT',
    '마지막 전시대에는 디스켓 한 장과 희미한 손자국만 남았다. 라벨을 뒤집어 보니, 여덟 줄 아래에 누군가 아홉 번째 줄을 그어 두었다.',
  ],
] as const
export type Action =
  | 'season'
  | 'gear'
  | 'field'
  | 'board'
  | 'vault'
  | 'dos'
  | 'bestiary'
  | 'hunt'
  | 'disk'
  | 'stop'
  | 'exhibit'
  | 'journal'
  | 'shop'
  | 'forge'
  | 'booth'
  | 'market'
  | 'trading'
  | 'outbox'
  | 'story'
  | 'boot'
  | 'social'
  | 'escort'
  | 'trial'
  | 'gallery'
  | 'map'
  | 'skills'
  | 'people'
  | 'bag'
  | 'help'
  | 'menu'
  | 'siege'
  | 'personal'
  | `npc:${number}`
  | `go:${number}`
  | `clue:${number}`
  | `register:${number}`
type Goal = {
  title: string
  verb: string
  action: Action
  chapter: number
  detail: string
  fraction?: string
}
export function guide(v: View): Goal {
  const b = v.me,
    here = areaIndex(b.zone)
  const ready = areas.findIndex((_, i) => progress(b, i).ready)
  const next = areas.findIndex((_, i) => !hasExhibit(b, i))
  const i = ready >= 0 ? ready : here >= 0 && !hasExhibit(b, here) && progress(b, here).unlocked ? here : next
  const goal = (title: string, verb: string, action: Action, detail: string, fraction?: string) => ({
    title,
    verb,
    action,
    detail,
    fraction,
    chapter: i,
  })
  if (b.carrying)
    return goal(
      '청색 디스켓 수송',
      Math.hypot(b.x, b.z - 15) > 3 ? '검수대로 이동' : '디스켓 반납',
      'disk',
      '남쪽 검수대 · 200 Cr',
    )
  if (b.zone === driveZone && v.drive) {
    const r = v.drive,
      waiting = r.step === 'won' || r.step === 'lost'
    return {
      chapter: -1,
      title: driveNames[r.step],
      fraction: r.until ? driveClock(r.until - v.now) : '5:00',
      detail: '기여 ' + r.points + '/' + driveGoal + ' · ' + r.members + '명 참여',
      verb: waiting ? '보상과 기록' : r.step === 'shield' ? '동력 장치 공격' : '가까운 적 공격',
      action: waiting ? 'map' : 'hunt',
    }
  }
  if (b.zone === 17) return goal('부트 성채', '거점 현황 보기', 'siege', '바닥의 원 안에서 거점 점령')
  {
    const s = b.mail,
      d = dispatches[s?.step ?? 0]
    if (s?.active && d) {
      const hunting = s.hits < d.goal
      return {
        chapter: -1,
        title: d.title,
        verb: s.decoded
          ? '의뢰 보고'
          : b.zone !== d.zone
            ? '현장으로 이동'
            : hunting
              ? '가까운 적 공격'
              : '기록 판독',
        action: hunting && b.zone === d.zone ? 'hunt' : 'outbox',
        detail: s.decoded ? npcs[d.npc].name + '에게 돌아가기' : zones[d.zone] + ' · 송신 기록 회수',
        fraction: s.hits + '/' + d.goal,
      }
    }
  }
  if (i < 0)
    return goal(
      b.trial?.firstClearAt ? '아홉 번째 줄' : '마지막 증인',
      b.trial?.firstClearAt ? '판결과 기록 보기' : '삭제국 재판 열기',
      'trial',
      '전시품 8점 복원 완료',
    )
  const a = areas[i],
    s = progress(b, i)
  if (s.ready) {
    const fraction = s.field + '/' + objectives[i].field
    if (b.zone !== 0)
      return goal(a.exhibit + ' 복원 준비', '중앙홀로 귀환', 'go:0', '사냥 완료 · 전시 보상 받기', fraction)
    return goal(
      a.exhibit + ' 전시',
      i === 0 ? '하늘소에게 보고' : a.exhibit + ' 전시하기',
      i === 0 ? 'npc:0' : `register:${i}`,
      '보상 ' + s.exhibitCredits + ' Cr · 광석 ' + s.ore + '개',
      fraction,
    )
  }
  if (i === 0 && b.zone === 0 && !bit(b.quests?.talked, 0) && !b.kills)
    return goal('꺼진 부팅등', '하늘소와 대화', 'npc:0', '관장이 파란 디스켓을 건넵니다')
  if (!s.fieldDone) {
    const fraction = s.field + '/' + objectives[i].field
    if (b.zone !== i + 1)
      return goal(chapters[i][0], a.name + ' 출발', `go:${i + 1}`, a.name + ' · 몬스터 사냥', fraction)
    const attacks = jobs[b.job].skills.map((s) => gearSkill(b, s))
    const first = attacks.findIndex(
      (s, j) => s.range > 0 && s.level <= b.level && b.cds[j] <= v.now && b.mp >= s.mp,
    )
    const hint =
      b.pendingSkill !== undefined
        ? attacks[b.pendingSkill].name + ' · 사거리 안에서 발동'
        : first >= 0 && (b.skillAt ?? 0) <= v.now
          ? '[' + (b.keys ?? defaultKeys)[first] + '] ' + attacks[first].name + ' · 이동 중 사용 가능'
          : '이동해도 표적은 유지됩니다'
    const attacking = !!b.target && v.mobs.some((m) => m.id === b.target)
    return goal(
      a.name + ' 사냥',
      attacking ? '자동 공격 중지' : '가까운 적 공격',
      attacking ? 'stop' : 'hunt',
      hint,
      fraction,
    )
  }
  if (b.zone !== i + 9)
    return goal(a.exhibit + '의 단서', a.dungeon + ' 입장', `go:${i + 9}`, '지하 던전에서 단서 조사')
  return goal(a.dungeon, '단서 조사하기', `clue:${i}`, objectives[i].find)
}
type Choice = [string, Action]
export function conversation(i: number, v: View): { speech: string; options: Choice[] } {
  const b = v.me,
    n = countExhibits(b)
  const intro = (): { speech: string; options: Choice[] } => {
    if (!b.exhibit && b.kills >= 3)
      return {
        speech:
          '드라이브 소리가 들리는군! 접점을 이어 붙이니 불이 들어왔어. 자네가 직접 첫 전시대에 부팅등을 올려놓겠나?',
        options: [['부팅등 전시하기', 'exhibit']],
      }
    if (!b.exhibit)
      return {
        speech: b.kills
          ? '접점이 ' + (3 - b.kills) + '개 더 필요하네. 정원에서 몬스터를 잡으면 하나씩 찾을 수 있어.'
          : '어서 오게, ' +
            b.name +
            '. 어젯밤 OLDDOS.BBS에서 기증자 여덟 명의 이름이 사라졌네. 이 파란 디스켓을 읽으려면 불부터 켜야 해. 부팅 정원에서 몬스터 셋을 잡아 접점을 구해 주겠나?',
        options: [['부팅 정원으로 출발', 'go:1']],
      }
    const step = guide(v)
    return {
      speech:
        n === 8
          ? '여덟 명의 서명이 돌아왔네. 그런데 라벨 맨 아래 한 줄이 남았어. 함께 삭제국의 마지막 판결을 확인하겠나?'
          : '불빛 아래 보이는 도장은 피시키드의 것이야. 전시품을 ' +
            n +
            '점이나 찾았군. 자네가 찾은 기록을 한 장씩 읽어 보게.',
      options: [
        [step.verb, step.action],
        ['복원한 글 읽기', 'story'],
      ],
    }
  }
  switch (i) {
    case 0:
      return intro()
    case 1:
      return {
        speech: b.broken
          ? '날에 금이 갔어. 광석 두 개와 600크레딧이면 +4까지 되살릴 수 있지.'
          : b.plus >= 3
            ? '안전하게 다듬을 수 있는 데까지 왔군. 이제부터는 실패할 수도 있어. 다음 단계의 위험을 먼저 살펴봐.'
            : '검날의 얇은 틈이 보이지? 여기 광석을 채워 넣으면 한결 단단해져. +3까지는 내가 보증하지.',
        options: [
          ['무기 강화 · 수리', 'forge'],
          ['장비 제작 · 창고', 'gear'],
          ['부품 제작', 'market'],
        ],
      }
    case 2:
      return {
        speech:
          '파란 디스켓에서 복원한 기록이 ' +
          n +
          '편이에요. 다음 이름이 보이기 시작하면 제게 알려 주세요. 함께 읽어 봐요.',
        options: [
          ['복원한 이야기 읽기', 'story'],
          ['중앙홀로 귀환 · 전시와 기증', 'go:0'],
        ],
      }
    case 3:
      return {
        speech:
          '오래된 디스크도 사람도 탈이 나기 전에 돌봐야지. 붉은 앰풀은 ' +
          b.potions +
          '병 남았군. 더 챙겨 갈래?',
        options: [
          ['물약 구매', 'shop'],
          ['거래소 열기', 'trading'],
        ],
      }
    case 4:
      return {
        speech:
          '디스켓에 도구를 너무 많이 실으면 부팅이 멎어. 640KB 중에 자네가 쓸 수 있는 건 384KB야. 어떤 도구를 실어 볼까?',
        options: [
          ['부팅 디스켓 살펴보기', 'boot'],
          ['중앙홀로 귀환', 'go:0'],
        ],
      }
    case 5:
      return {
        speech:
          b.kills >= 3
            ? '잘했어! 관장님이 저 불을 다시 보는 게 몇 년 만일까. 중앙홀에 돌아가서 직접 보여 드려.'
            : '처음이라면 분진나방부터 잡아 봐. 한 번 공격하면 끝까지 쫓아가니까, 빈틈이 보이면 기술을 써.',
        options: [
          b.kills >= 3 ? ['중앙홀로 귀환', 'go:0'] : ['가까운 적 공격', 'hunt'],
          ['내 기술 확인', 'skills'],
        ],
      }
    case 6:
      return {
        speech:
          '풀무장이 망치를 들기 전에 동료를 불러. 이곳에서 함께 싸운 녀석들이 나중에 성채를 지켜 줄 거다.',
        options: [
          ['파티와 길드', 'social'],
          ['성채전 살펴보기', 'siege'],
        ],
      }
    case 7:
      return {
        speech: b.carrying
          ? '뒤를 봐! 벌써 움직임이 보여. 호위할 사람을 구하고 남쪽 검수대까지 살아서 가야 해.'
          : '갈대 사이로 푸른빛이 보이나? 북쪽에서 디스켓을 주워 남쪽 검수대까지 가져다줘. 이 늪에서는 사람도 조심해야 해.',
        options: [
          ...(v.disk || b.carrying
            ? [[b.carrying ? '남쪽 검수대 찾기' : '디스켓 찾기', 'disk'] as Choice]
            : []),
          ['호위 계약 보기', 'escort'],
        ],
      }
    default:
      return {
        speech:
          n === 8
            ? '여덟 사람의 기록을 모두 가져왔군. 삭제 명령을 보류한다. 중앙홀에서 마지막 증언을 시작하라.'
            : '이름을 되돌리겠다고? 증거를 가져와라. 복원한 전시품은 ' + n + '점, 필요한 증인은 여덟이다.',
        options: [
          ['삭제국 재판', 'trial'],
          ['전시품 확인', 'gallery'],
        ],
      }
  }
}
