import type { Self } from './protocol.js'
import { distance } from './physics.js'
export const fragments = 'AUTOEXEC'
export const relays = [
  ['새싹 우물', '하늘소가 남긴 메모다. “내일 아침, 아무도 열쇠를 찾지 못해도 박물관 문이 열려야 한다.”'],
  [
    '풀무 제단',
    '검댕 묻은 디스크에서 피시키드의 목소리가 들린다. “전원이 들어오면 가장 먼저 이 파일을 읽게 해 뒀어.”',
  ],
  [
    '갈대 석문',
    '물에 번진 지도에 Ospaggi가 붉은 선을 그었다. “사본은 길마다 하나씩. 한 장이 젖어도 나머지는 남으니까.”',
  ],
  ['종지기 탑', '하츠야가 종을 네 번 울렸다. 검은 화면에 반쯤 되살아난 파일 이름이 떠올랐다.'],
  ['접힌 서가', '나현파파의 장부에 입장료 대신 기증자의 이름이 적혀 있다. 마지막 줄은 비어 있다.'],
  [
    '금 간 등대',
    '최강맥둥이의 수리 일지다. “불량 섹터에 남은 한 글자를 건졌다. 누군가 손으로 새겨 둔 덕분이다.”',
  ],
  [
    '쌍둥이 비석',
    '초귀요미아빠가 거울에 쓴 문장이 두 겹으로 읽힌다. “돌아온 사람도, 처음 온 사람도 환영합니다.”',
  ],
  ['마지막 봉화', '봉인 안쪽에 남은 명령은 하나였다. 박물관에 불을 켜고 다음 손님에게 인사할 것.'],
].map(([name, story], i) => ({
  zone: i + 1,
  name,
  story,
  letter: fragments[i],
  x: i < 4 ? -16 : i === 4 ? 0 : 16,
  z: i === 4 ? 16 : -2,
  open: 'relay',
}))
export const relayAt = (b: Self) => relays[b.zone - 1]
export const inRelay = (b: Self) => !!relayAt(b) && distance(b, relayAt(b)) <= 3
export const recovered = (b: Self, zone: number) => !!((b.field?.fragments ?? 0) & (1 << (zone - 1)))
export const fileName = (b: Self) =>
  relays.map((r) => (recovered(b, r.zone) ? r.letter : '_')).join('') + '.BAT'
export const recoveryDelay = 60000
export const fragmentReward = 50
export const fileReward = 500
