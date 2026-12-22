import type { Self } from './protocol.js'
import { hasExhibit } from './expedition.js'

export type MailState = {
  step: number
  active: boolean
  hits: number
  decoded: boolean
  miss?: boolean
  ending?: number
}
export type MailCmd = { type: 'mail'; step: number } & (
  { op: 'accept' | 'report' } | { op: 'decode' | 'send'; choice: number }
)
export const blankMail = (): MailState => ({ step: 0, active: false, hits: 0, decoded: false })
export const mailOpen = (b: Self, i: number) => (i === 8 ? !!b.trial?.firstClearAt : hasExhibit(b, i))
export const validMail = (c: any): c is MailCmd =>
  !!c &&
  c.type === 'mail' &&
  Number.isInteger(c.step) &&
  c.step >= 0 &&
  c.step < 9 &&
  ((['accept', 'report'].includes(c.op) && Object.keys(c).length === 3) ||
    (['decode', 'send'].includes(c.op) &&
      Number.isInteger(c.choice) &&
      c.choice >= 0 &&
      c.choice < (c.op === 'send' ? 2 : 3) &&
      Object.keys(c).length === 4))
export const endings = [
  [
    '공개 답장',
    '다음 날 자료실 첫 화면에 답장이 붙었다. 이름 아래로 낯선 필체가 하나씩 늘었다. “그 설명서, 저도 읽었어요.” 너는 여덟 사람의 안부를 인쇄해 입구에 걸었다.',
  ],
  [
    '봉인 우편',
    '너는 답장을 여덟 통으로 나눠 각자의 사서함에 넣었다. 이튿날 그중 한 통이 돌아왔다. “아직 제 비밀번호를 기억해요. 오늘은 제가 문을 열게요.”',
  ],
]
export const dispatches = [
  {
    npc: 0,
    title: '꺼지지 않는 송신등',
    zone: 1,
    goal: 2,
    line: '첫 편지가 왔는데 모뎀이 계속 깜박이는군. 정원에 흩어진 송신 기록을 주워 보게. 여울에게 답장을 보내려다 멈춘 것 같아.',
    clue: '보낸 편지는 SENT, 받은 편지는 INBOX. 아직 떠나지 못한 편지는 어느 서랍에 있을까?',
    options: ['INBOX', 'OUTBOX', 'SENT'],
    reply: '받는 사람은 여덟인데 발신인 칸은 비어 있군. 정비반에서 쓰던 인두 자국이 남았어.',
  },
  {
    npc: 1,
    title: '인두 끝의 두 글자',
    zone: 10,
    goal: 3,
    line: '인두 자국은 내 거야. 정전 직전 수리 기록을 다른 디스크에 복사했어. 지하에 남은 쪽지를 찾아 줘.',
    clue: 'A 드라이브의 FIX.TXT를 B 드라이브에 복사해야 한다. 원본도 남겨야 한다.',
    options: ['DEL A:\\FIX.TXT', 'MOVE A:\\FIX.TXT B:', 'COPY A:\\FIX.TXT B:'],
    reply:
      '내가 고친 건 모뎀뿐이야. 그날 회선 너머에서 구조 요청이 들어왔어. “저 대신 접속을 끊지 말아 주세요.”',
  },
  {
    npc: 5,
    title: '회선 너머의 구조 요청',
    zone: 3,
    goal: 3,
    line: '사슬 늪에 빠진 건 사람이 아니라 그날의 접속 일지였어. 구조 신호 사이에 날짜가 남았을 거야.',
    clue: '같은 이름의 기록 셋 중 자정을 넘기기 직전의 마지막 기록을 골라라.',
    options: ['23:59:58', '00:00:02', '23:58:56'],
    reply: '정전 두 초 전이야. 용병단이 밤새 발전기를 돌린 덕분에 수신음이 끊기지 않았지.',
  },
  {
    npc: 6,
    title: '발전기의 박자',
    zone: 12,
    goal: 4,
    line: '날이 밝자 누군가 발전기 옆에 악보를 두고 갔다. 지하에서 빠진 마디를 찾아 봐. 시계지기가 알아들을 거다.',
    clue: '짧은음 둘 다음 긴음 하나가 반복된다. 짧게, 짧게, 길게, 짧게, 짧게, …',
    options: ['쉼표', '길게', '짧게'],
    reply: '신호가 아니라 감사 인사였군. 이걸 듣겠다고 그날 밤 모두가 차례로 수화기를 들었지.',
  },
  {
    npc: 4,
    title: '시계가 멈춘 줄',
    zone: 5,
    goal: 4,
    line: '기록은 틀리지 않았네. 서고의 시계가 아홉 시간 느린 것뿐이지. 누가 언제 마지막 봉투를 맡겼는지 계산해 보게.',
    clue: '서고 시각은 3일 18시. 박물관 시계는 아홉 시간 빠르다.',
    options: ['3일 09시', '3일 21시', '4일 03시'],
    reply: '새벽 세 시라면 야시장이 열려 있을 때군. 그 시각에만 도장을 찍는 사람이 있어.',
  },
  {
    npc: 3,
    title: '값이 없는 물건',
    zone: 14,
    goal: 5,
    line: '봉투 값은 이미 받았어. 그런데 영수증의 끝이 찢겼지. 지하에서 내 장부 조각을 찾아 주면 보여 줄게.',
    clue: '디스켓은 장당 12 Cr. 여덟 장을 사면서 100 Cr을 냈다. 거스름돈은?',
    options: ['4 Cr', '8 Cr', '16 Cr'],
    reply: '남은 4 Cr도 기부했더군. 기부자 이름은 없고, 영수증 뒤에 길 하나가 그려져 있어.',
  },
  {
    npc: 7,
    title: '되돌아오는 길',
    zone: 7,
    goal: 5,
    line: '수도원의 복도는 거울처럼 이어져. 사라진 배달부의 경로를 되짚어 보자.',
    clue: '갈 때는 북쪽 두 칸, 동쪽 한 칸. 같은 길로 되돌아가려면?',
    options: ['남쪽 둘, 서쪽 하나', '서쪽 하나, 남쪽 둘', '동쪽 하나, 북쪽 둘'],
    reply:
      '출발지는 복원실이었어. 배달부가 따로 있었던 게 아니야. 그날 근무한 사람들이 한 구간씩 편지를 날랐어.',
  },
  {
    npc: 2,
    title: '여덟 줄의 서명',
    zone: 16,
    goal: 6,
    line: '전시품의 이름은 돌아왔지만 답장은 아직 한 줄씩 흩어져 있어요. 보존고 지하에서 마지막 조각을 읽어 주세요.',
    clue: '1.TXT 뒤에 2.TXT를 이어 새 파일로 남긴다. 두 원본은 그대로 둔다.',
    options: ['DEL 1.TXT', 'REN 2.TXT ALL.TXT', 'COPY 1.TXT+2.TXT ALL.TXT'],
    reply:
      '문장을 이으니 이런 말이 되네요. “기다려 주셔서 고맙습니다. 우리도 이곳을 기억합니다.” 이제 집행관의 송신 허가만 남았어요.',
  },
  {
    npc: 8,
    title: '아홉 번째 발신인',
    zone: 3,
    goal: 0,
    line: '재판은 끝났다. 허나 누군가 답장의 마지막 줄에 서명해야 한다. 오늘 이곳에 접속한 네가 아홉 번째 발신인이다. 모두가 읽게 할까, 여덟 사람에게만 보낼까?',
    clue: '',
    options: [],
    reply: '',
  },
]
export const mailReward = (step: number) => 200 + 100 * step
