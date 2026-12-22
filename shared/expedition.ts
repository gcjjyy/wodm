import type { Self } from './protocol.js'

export const areas = [
  {
    name: '부팅 정원',
    path: 'A:\\',
    level: 1,
    dungeon: '0번 트랙',
    boss: '청동 독수리',
    mobs: ['분진나방', '접점딱정벌레', '자분 사냥개', '걸쇠지기'],
    missions: [
      '폐관 후 한 번 더 · 하늘소',
      '첫 불빛 · 피시키드',
      '발소리 없이 · 하츠야',
      '부러진 바늘 · 피시키드',
    ],
    title: '첫 판독자',
    exhibit: '부팅등',
    story:
      '부팅등의 유리에 열을 대면 ‘임시 보관’ 도장이 떠오른다. 피시키드가 같은 도장을 쓰던 작업장을 가리킨다.',
  },
  {
    name: '잔열 작업장',
    path: 'C:\\TEMP',
    level: 4,
    dungeon: '폐열 집수정',
    boss: '무쇠 풀무장',
    mobs: ['납땜벌', '먹선 수리공', '송풍 괴조', '재거름꾼'],
    missions: [
      '야간 수리표 · 피시키드',
      '지워지지 않는 열 · 나현파파',
      '마른 장화 · 하츠야',
      '마지막 담금질 · 피시키드',
    ],
    title: '풀무지기',
    exhibit: '잔열 인두',
    story: '인두 끝에 새겨진 세 숫자는 수리공의 사번과 자릿수가 다르다. 하츠야가 늪의 말뚝 번호와 대조한다.',
  },
  {
    name: '사슬 늪',
    path: 'C:\\FAT',
    level: 7,
    dungeon: '유실 사슬 수문',
    boss: '아홉 마디 뱃사공',
    mobs: ['갈고리메기', '수면 필경사', '끊긴 마디', '부표 포식자'],
    missions: [
      '17번 다음은 3번 · 하츠야',
      '사공 없는 배 · 하늘소',
      '거짓 나루 · 하츠야',
      '기울어진 갑판 · 나현파파',
    ],
    title: '물길잡이',
    exhibit: '사슬 지도',
    story: '지도 위에 부팅등을 비추면 항로를 따라 음표가 뜬다. 마지막 마디의 정적까지 합쳐야 여덟 박자가 된다.',
  },
  {
    name: '공명 회랑',
    path: 'C:\\SOUND',
    level: 13,
    dungeon: '침묵 녹음실',
    boss: '두 얼굴의 지휘자',
    mobs: ['탄소 매미', '저음 수문장', '떨림날개', '끈 끊긴 악사'],
    missions: [
      '빈 마디 · Moonlord',
      '고요를 담다 · 나현파파',
      '앙코르 없는 밤 · 하츠야',
      '지휘봉을 놓을 때 · Moonlord',
    ],
    title: '여덟째 박',
    exhibit: '무음 오르골',
    story: '오르골이 멎은 뒤에야 태엽통 안쪽의 종이가 풀린다. 한 장에 여덟 쪽을 눌러 담은 대출 장부다.',
  },
  {
    name: '압축 서고',
    path: 'D:\\ARCHIVE',
    level: 21,
    dungeon: '분권 금고',
    boss: '일곱 겹 제본사',
    mobs: ['활자거미', '납봉 사서', '접힌 망자', '장서 포식충'],
    missions: [
      '사라진 대출자 · 하늘소',
      '여덟 번째 서명 · 나현파파',
      '큰 문 먼저 · 피시키드',
      '재단사의 수 · 하츠야',
    ],
    title: '속지를 본 자',
    exhibit: '여덟 겹 장부',
    story:
      '여덟 사람의 필체가 한 이름 아래 포개져 있다. 마지막 사람이 붙인 반납 쪽지에는 “흠집을 메우지 마시오”라고 적혀 있다.',
  },
  {
    name: '불량 섹터',
    path: 'D:\\BAD',
    level: 28,
    dungeon: '대체 블록 채석장',
    boss: '결손을 먹는 맷돌',
    mobs: ['파손 채굴꾼', '흠집살이', '망각 도굴꾼', '백색 연마사'],
    missions: [
      '메우지 말 것 · 피시키드',
      '상처의 뒷면 · 나현파파',
      '추락자의 길 · 하츠야',
      '흠 하나를 남겨 · 피시키드',
    ],
    title: '흠집의 수호자',
    exhibit: '흠집 난 거울',
    story:
      '거울을 눕혀 보면 흠집이 두 줄의 글씨로 바뀐다. 같은 날짜에 적힌 두 사람의 일기가 한 줄씩 번갈아 나타난다.',
  },
  {
    name: '겹기억 수도원',
    path: 'X:\\EMS',
    level: 35,
    dungeon: '네 칸의 묵상실',
    boss: '어제의 원장',
    mobs: ['새벽 필사승', '황혼 순례자', '쌍면 성가대', '종루 감시관'],
    missions: [
      '같은 날의 두 저녁 · Moonlord',
      '여백의 이름 · 하늘소',
      '다섯 초의 순례 · 하츠야',
      '그림자 예배 · Moonlord',
    ],
    title: '두 저녁의 증인',
    exhibit: '두 장의 일기',
    story:
      '일기 여백에서 여덟 사람의 서명이 나온다. 박물관이 마지막으로 받아들인 디스켓에는 기증자 이름을 쓸 자리가 한 칸뿐이었다.',
  },
  {
    name: '최종 보존고',
    path: 'X:\\ROOT',
    level: 42,
    dungeon: '영구 보존실',
    boss: '최후의 정리인',
    mobs: ['무명 봉인관', '폐관 나팔수', '철갑 색인수', '명패를 벗기는 자'],
    missions: [
      '여덟 사람의 한 칸 · 하늘소',
      '닫기 전 마지막 기록 · 나현파파',
      '뒤편의 문장 · 피시키드',
      '전원 보존 · 하늘소',
    ],
    title: '여덟 이름의 증인',
    exhibit: '마지막 라벨',
    story:
      '원본 디스켓의 첫 화면에서 하나의 이름이 여덟 줄로 펼쳐진다. 마지막 줄 아래에는 이번 복원을 완성한 야간 수장원의 이름과 날짜가 남는다.',
  },
]

export interface QuestState {
  field: number[]
  underground: number[]
  explored: number
  inspected: number
  registered: number
  side: number
  bosses: number
  talked: number
  decisions: number[]
  missed?: number
}
export type QuestCmd =
  | { type: 'quest'; op: 'register' | 'side'; index: number }
  | { type: 'quest'; op: 'inspect' | 'choice'; index: number; choice: number }

export function validQuest(c: unknown): c is QuestCmd {
  if (!c || typeof c !== 'object') return false
  const { type, op, index, choice } = c as Record<string, unknown>
  if (type !== 'quest' || typeof index !== 'number' || !Number.isInteger(index) || index < 0) return false
  if (op === 'choice') return index < 9 && (choice === 0 || choice === 1)
  if (index >= 8) return false
  if (op === 'inspect') return choice === 0 || choice === 1 || choice === 2
  return (op === 'register' && index > 0) || op === 'side'
}

/** The quest log uses zero-based area indices. Zones 1–8 and 9–16 are paired. */
export function areaIndex(zone: number) {
  return zone >= 1 && zone <= 16 ? (zone - 1) % 8 : -1
}

export const objectives = [
  {
    field: 3,
    underground: 2,
    credits: 80,
    find: '꺼진 등 아래 판독반을 밝힌다.',
    hint: '원판에 붉은 줄이 켜져 있으면 바늘이 아직 움직이고 있다.',
    puzzle: '두 원판의 홈이 맞물렸다. 검사대 아래에서 무엇을 누를까?',
    answers: ['붉은 재생 키', '배출 손잡이', '수동 제동기'],
    solved: '회전이 멎자 마지막 판독 시각이 뜬다. 폐관 시각보다 1분 늦다.',
  },
  {
    field: 2,
    underground: 2,
    credits: 120,
    find: '작업복 이름표를 모아 야간 근무표와 대조한다.',
    hint: '두 명 모두 동쪽 냉각수로 담당이었다. 서쪽 관은 증기 배출용이다.',
    puzzle: '압력이 한계에 닿았다. 어느 쪽으로 물을 보낼까?',
    answers: ['서쪽 증기관', '동쪽 냉각로', '폐쇄된 북쪽 관'],
    solved: '식은 인두에서 지워진 도장이 보인다. 세 자리 숫자다.',
  },
  {
    field: 3,
    underground: 3,
    credits: 240,
    find: '사슬에 연결된 말뚝의 번호를 뜬다.',
    hint: '17번에서 3번으로 내려간 뒤 41번에서 뭍으로 오른다.',
    puzzle: '빈 배의 항로가 처음 말뚝으로 되돌아간다. 어느 탁본이 맞을까?',
    answers: ['17 → 3 → 41', '3 → 17 → 41', '41 → 3 → 17'],
    solved: '샛문이 열리고 오래된 항로의 사본이 완성됐다.',
  },
  {
    field: 2,
    underground: 5,
    credits: 360,
    find: '좌우 객석에서 메아리 두 소절을 채록한다.',
    hint: '두 소절 모두 처음 일곱 칸에만 불이 들어온다.',
    puzzle: '기록에 남지 않는 소리를 담으려면 몇 번째 박에 녹음해야 할까?',
    answers: ['첫째 박', '넷째 박', '여덟째 박'],
    solved: '소리가 비어 있는 틈에 얇은 종이가 말려 있다.',
  },
  {
    field: 3,
    underground: 2,
    credits: 500,
    find: '대출자의 영수증을 찾아 겹쳐 찍힌 이름을 떼어 낸다.',
    hint: '작은 책 속에 큰 책이, 그 안에 더 큰 책이 접혀 있다.',
    puzzle: '세 개의 문 중 원본 장부가 있는 길은 어느 쪽일까?',
    answers: ['큰 문부터 접는다', '작은 문부터 펼친다', '가운데 문을 잠근다'],
    solved: '표지 안에서 서로 다른 필체 여덟 개가 겹쳐 보인다.',
  },
  {
    field: 3,
    underground: 2,
    credits: 680,
    find: '돌다리에 남은 균열의 모양을 기록한다.',
    hint: '검사실 쪽의 깨진 발판에는 세 겹의 금이 왼쪽으로 누워 있다.',
    puzzle: '원본을 덮어쓰지 않으려면 같은 무늬의 대체 발판을 골라야 한다.',
    answers: ['왼쪽 세 줄', '오른쪽 세 줄', '왼쪽 두 줄'],
    solved: '금이 간 거울을 기울이자 두 사람의 글씨가 떠올랐다.',
  },
  {
    field: 2,
    underground: 4,
    credits: 900,
    find: '해와 달 회랑 양쪽에서 순례자의 일기를 모은다.',
    hint: '해의 일기에서 9월 6일만 두 번 등장한다. 한 장에는 달이 찍혀 있다.',
    puzzle: '두 필사대의 날짜를 어디에 맞출까?',
    answers: ['9월 5일', '9월 7일', '9월 6일'],
    solved: '서랍이 열리고 종이 여백에서 기증자들의 서명이 발견됐다.',
  },
  {
    field: 4,
    underground: 4,
    credits: 1200,
    find: '검수대에 걸린 빈 명패를 찾아 뒷면의 문장을 잇는다.',
    hint: '첫 기증자의 부탁이 적혀 있다. “한 칸을 늘릴 수 없다면 종이를 돌려 가며 함께 쓰자.”',
    puzzle: '원본 라벨은 한 칸뿐이다. 누구의 이름을 남길까?',
    answers: ['여덟 서명을 겹쳐 새긴다', '가장 먼저 온 사람', '가장 마지막 사람'],
    solved: '여덟 이름을 옮겼다. 마지막 유리장이 중앙홀에서 기다린다.',
  },
]

export const bit = (mask: number | undefined, i: number) => !!((mask ?? 0) & (1 << i))

export function hasExhibit(b: Self, i: number): boolean {
  return i === 0 ? b.exhibit : bit(b.quests?.registered, i)
}
export function countExhibits(b: Self) {
  return areas.filter((_, i) => hasExhibit(b, i)).length
}
export function progress(b: Self, i: number) {
  const q = b.quests,
    goal = objectives[i]
  const field = Math.min(goal.field, i === 0 ? b.kills : (q?.field[i] ?? 0))
  const underground = q?.underground[i] ?? 0
  const solved = bit(q?.inspected, i)
  const explored = bit(q?.explored, i)
  const displayed = hasExhibit(b, i)
  const unlocked = i !== 7 || areas.slice(0, 7).every((_, index) => hasExhibit(b, index))
  const side = bit(q?.side, i)
  const boss = bit(q?.bosses, i)
  const fieldDone = field >= goal.field
  return {
    field,
    underground,
    fieldDone,
    explored,
    solved,
    displayed,
    unlocked,
    side,
    boss,
    ready: !displayed && unlocked && fieldDone && (i === 0 || solved),
    sideReady: !side && solved && underground >= goal.underground,
    exhibitCredits: 150 * (i + 1),
    bossCredits: 100 * (i + 1),
    ore: 3 + i,
  }
}

/** Each story index is the corresponding NPC index in catalog.npcs. */
export const episodes = [
  {
    title: '빈 명찰',
    requires: '부팅등 전시',
    eligible: (b: Self) => b.exhibit,
    line: '명부에서 내 이름만 세 번이나 지워졌네. 만약 되찾는다면 자네는 어떻게 할 텐가?',
    options: ['옛 이름을 되돌린다', '빈칸을 남긴다'],
    endings: [
      '폐관 방송이 시작되자 하늘소가 오래 잊고 있던 자신의 이름에 대답했다.',
      '관장은 아무도 적지 않은 빈 명찰을 당신에게 맡겼다.',
    ],
  },
  {
    title: '첫 불량품',
    requires: '무기 +1 이상',
    eligible: (b: Self) => b.plus >= 1,
    line: '처음 만든 검에 금이 갔어. 주인에게 돌려주기 전에 이 흔적을 어떻게 할까?',
    options: ['틈을 메운다', '금선으로 감싼다'],
    endings: [
      '흠 하나 없는 검을 받은 주인은 손잡이만 보고도 수리공을 알아봤다.',
      '세 줄의 금은 피시키드의 첫 번째 제작자 문장이 됐다.',
    ],
  },
  {
    title: '두 사람의 저장',
    requires: '두 장의 일기 전시',
    eligible: (b: Self) => hasExhibit(b, 6),
    line: '녹음 속 두 목소리를 분리했어. 오랜만에 들려주는 거라 순서를 정하지 못하겠네.',
    options: ['함께 재생한다', '한 사람씩 듣는다'],
    endings: [
      '함께 흥얼대던 멜로디가 하나의 곡으로 돌아왔다.',
      '한 사람이 말을 멈추는 자리마다 다른 이의 미소가 들렸다.',
    ],
  },
  {
    title: '장부 밖의 손님',
    requires: '레벨 10 달성',
    eligible: (b: Self) => b.level >= 10,
    line: '반송된 편지가 두 통이야. 받는 사람의 이름도, 보내는 사람의 이름도 같군.',
    options: ['주소지로 돌려보낸다', '가게에 공고를 붙인다'],
    endings: [
      '다음 날 같은 주소에서 답장이 도착했다. 받는 사람은 바로 당신이었다.',
      '두 세대의 손님이 가게에 왔다. 편지는 아버지가 아들에게 남긴 시간표였다.',
    ],
  },
  {
    title: '사라진 네 박',
    requires: '침묵 녹음실 조사',
    eligible: (b: Self) => bit(b.quests?.inspected, 3),
    line: '시간은 한 박씩 늦어지지. 시계를 고칠 때 이 쉼표 하나쯤은 그냥 놔둘까?',
    options: ['쉼표를 남긴다', '박자를 채운다'],
    endings: [
      '종이 울리기 전 고요한 한 박 동안 별들이 제자리를 찾았다.',
      '낡은 태엽이 돌아가자 월식 뒤로 사라졌던 마지막 음이 울렸다.',
    ],
  },
  {
    title: '여분의 등불',
    requires: '부팅 정원에서 2마리 처치',
    eligible: (b: Self) => b.kills >= 2,
    line: '구조 훈련은 끝났어. 등 하나가 남았는데 자네라면 어디에 달겠나?',
    options: ['입구를 밝힌다', '후미에 매단다'],
    endings: [
      '닳은 문지방 위로 등불이 켜졌다. 길을 잃었던 수장원이 집을 찾아왔다.',
      '마지막 사람의 그림자가 사라질 때까지 구조대는 걸음을 늦췄다.',
    ],
  },
  {
    title: '깃발 없는 결투',
    requires: '레벨 22 달성',
    eligible: (b: Self) => b.level >= 22,
    line: '깃대가 비었군. 상대는 이미 성문을 나갔다. 이 한 수로 우리의 싸움을 기억하게 해 봐.',
    options: ['훈련장을 지킨다', '깃발을 뒤쫓는다'],
    endings: [
      '빈 진지를 지킨 이름이 첫 수비 명단에 올랐다.',
      '되찾은 깃발에 용병단장이 당신의 문장을 수놓았다.',
    ],
  },
  {
    title: '세 번째 발자국',
    requires: '유실 사슬 수문 조사',
    eligible: (b: Self) => bit(b.quests?.inspected, 2),
    line: '세 번째 발자국은 가짜야. 다음 수장원에게 지도에 뭘 남겨 줄까?',
    options: ['함정의 흔적', '우회하는 길'],
    endings: [
      '늪 한가운데 선 세 개의 깃발을 보고 운반대가 발걸음을 멈췄다.',
      '갈대 뒤에 감춰진 둑으로 운반대가 조용히 사라졌다.',
    ],
  },
  {
    title: '한 칸의 자비',
    requires: '개인 전시품 8점 복원',
    eligible: (b: Self) => countExhibits(b) === 8,
    line: '여덟 증인의 이름이 들어왔다. 마지막 한 칸을 누구에게 남길 것인가?',
    options: ['증인 명부를 낸다', '나의 사본을 낸다'],
    endings: [
      '여덟 서명이 아홉 번째 줄을 그렸다. 뒤집힌 관장의 명찰에는 당신의 이름이 있었다.',
      '집행관이 봉인을 거뒀다. 당신의 사본이 다음 손님에게 빈 디스켓을 건넨다.',
    ],
  },
]
export function namedReady(b: Self, i: number) {
  return bit(b.quests?.talked, i) && !b.quests?.decisions[i] && episodes[i].eligible(b)
}
