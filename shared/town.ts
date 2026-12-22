// Coordinates are also used by the ground collision and client prediction.
export const stalls = [
  [-8, -2],
  [8, -2],
  [-15, -9],
  [15, -9],
  [-14, 10],
  [14, 10],
] as const
export const townsfolk = [
  {
    name: '전령',
    race: 1,
    job: 1,
    look: '110010',
    line: '관장님이 보내지 못한 답장을 찾고 계셔요. 부팅등부터 켜고 편지함을 열어 보세요.',
    label: '미발송 편지 확인',
    action: 'outbox',
    route: [
      [-4, 3],
      [-3, 8],
      [6, 8],
      [10.6, 7],
      [12, 4.6],
      [17, 5],
      [12, 4.6],
      [10.6, 7],
      [6, 8],
      [-3, 8],
    ],
  },
  {
    name: '공방 견습생',
    race: 2,
    job: 7,
    look: '201020',
    line: '동쪽 공방에서 부품을 다듬고 있어요. 첫 장비가 필요하면 직업에 맞는 보급품부터 받아 보세요.',
    label: '장비와 창고',
    action: 'gear',
    route: [
      [7, 3],
      [4, 4],
      [3, -3],
      [5, -5],
      [3, -3],
      [4, 4],
    ],
  },
  {
    name: '약초상',
    race: 3,
    job: 3,
    look: '120110',
    line: '서쪽 가게에 붉은 앰풀을 채워 뒀어요. 사냥 중에는 Q를 눌러 마시면 돼요.',
    label: '물약 구매',
    action: 'shop',
    route: [
      [-8, 3],
      [-12, 3],
      [-18, 4],
      [-18.9, 13],
      [-10.4, 13.6],
      [-5.6, 13.5],
      [-5.7, 9],
      [-5.6, 4],
    ],
  },
  {
    name: '야간 경비',
    race: 0,
    job: 0,
    look: '001200',
    line: '동쪽 표지를 따라가면 부팅 정원입니다. 사슬 늪부터는 다른 수장원도 공격할 수 있으니 조심하세요.',
    label: '지도 펼치기',
    action: 'map',
    route: [
      [16, 1],
      [17, 4.5],
      [10.5, 4.6],
      [10.4, 13],
      [0, 15],
      [-6, 14],
      [0, 15],
      [10.4, 13],
      [10.5, 4.6],
      [17, 4.5],
    ],
  },
  {
    name: '제본공',
    race: 6,
    job: 6,
    look: '100020',
    line: '기증자들의 서명을 한 글자씩 옮겨 적고 있어요. 지금까지 복원한 편지를 읽어 보시겠어요?',
    label: '기증자의 편지',
    action: 'story',
    route: [
      [-2, -4],
      [3, -4],
      [3, 1],
      [-1, 1],
      [-2, -4],
      [-5, -5],
    ],
  },
] as const

// Blend the velocities on both sides of each corner. Only a turnaround needs a pause.
const routes = townsfolk.map(({ route }, i) => {
  const speed = 1.25 + i * 0.13
  const edges = route.map(([x, z], k) => {
    const [nx, nz] = route[(k + 1) % route.length],
      length = Math.hypot(nx - x, nz - z)
    return { x, z, dx: (nx - x) / length, dz: (nz - z) / length, length }
  })
  let duration = 0,
    length = 0
  const segments = edges.map((e, k) => {
    const prev = edges[(k + edges.length - 1) % edges.length]
    const reverse = prev.dx * e.dx + prev.dz * e.dz < -0.92
    const start = duration,
      travelled = length,
      wait = reverse ? 1.35 : 0
    duration += wait + e.length / speed
    length += e.length
    return { ...e, prev, start, travelled, wait }
  })
  return { segments, duration, speed, length, cycles: Math.round(length / 1.38) }
})
export function patrol(i: number, now: number) {
  const { segments, duration, speed, length, cycles } = routes[i]
  const blend = 0.49
  const time = (now / 1000 + i * 3 + blend) % duration
  let k = segments.length - 1
  while (k > 0 && segments[k].start > time) k--
  const e = segments[k],
    p = e.prev,
    t = time - e.start - blend
  let x = e.x,
    z = e.z,
    dx = e.dx,
    dz = e.dz,
    weight = 1,
    d = (t - e.wait) * speed
  if (e.wait && t < e.wait + blend) {
    const u = Math.min(1, Math.max(0, (t - 0.31) / (e.wait - 0.62)))
    const angle =
      Math.atan2(p.dx, p.dz) +
      Math.atan2(e.dx * p.dz - e.dz * p.dx, e.dx * p.dx + e.dz * p.dz) * u * u * (3 - 2 * u)
    dx = Math.sin(angle)
    dz = Math.cos(angle)
    const start = t < e.wait / 2
    const v = start ? blend - t : t - e.wait + blend
    weight = Math.max(0, v / (2 * blend))
    d = (start ? -1 : 1) * speed * weight * weight * blend
    if (start) {
      x += p.dx * d
      z += p.dz * d
    } else {
      x += e.dx * d
      z += e.dz * d
    }
  } else if (t < blend) {
    const u = (t + blend) / (blend * 2)
    dx = p.dx * (1 - u) + e.dx * u
    dz = p.dz * (1 - u) + e.dz * u
    weight = Math.hypot(dx, dz)
    x += speed * blend * (e.dx * u * u - p.dx * (1 - u) ** 2)
    z += speed * blend * (e.dz * u * u - p.dz * (1 - u) ** 2)
  } else {
    x += e.dx * d
    z += e.dz * d
  }
  return {
    x,
    z,
    angle: Math.atan2(dx, dz),
    weight,
    phase: ((e.travelled + d) / length) * cycles * Math.PI * 2 + i,
  }
}
export const nightWatch = (now: number) =>
  Math.floor(now / 3600000 + 9) % 24 < 6 || Math.floor(now / 3600000 + 9) % 24 >= 18
const nightNames = ['야간 우편부', '당직 정비사', '약제사', '등불지기', '기록 복구사']
export function resident(i: number, now: number) {
  const person = townsfolk[i]
  if (!nightWatch(now)) return i === 3 ? { ...person, name: '순찰대원' } : person
  return {
    ...person,
    name: nightNames[i],
    race: (person.race + 1) % 4,
    line: [
      '아직 보내지 못한 답장이 있어요. 수신인을 찾아 주시겠어요?',
      '밤새 쓸 장비를 챙기세요. 공방은 불을 끄지 않아요.',
      '밤에는 야영지에서 앰풀 여섯 개를 한 번에 구할 수 있어요.',
      '저 등불이 꺼지면 기억 하나가 사라집니다. 순찰을 도와주시겠어요?',
      '오래된 글씨는 등불을 비스듬히 비춰야 읽혀요.',
    ][i],
  }
}

export const gardenTrees = [
  [11.67, -4, 4.39],
  [11.97, 1.2, 3.6],
  [17.8, 13.7, 4.3],
  [19.1, -11, 4],
  [9.8, 17, 4.48],
  [17, 19.6, 4.17],
  [6, 21.6, 3.8],
] as const
export const beds = [2, 6, 12, 15]
export const villageBlocks = [
  [-11, -23.2, 10.5, 1.75],
  [11, -23.2, 10.5, 1.75],
  ...stalls.map(([x, z]) => [x, z - 1.1, 2.45, 3.5]),
  ...[-1, 1].flatMap((sign) => [
    ...beds.map((z) => [sign * 8, z, 1.47, 0.46]),
    ...gardenTrees.slice(0, -1).map(([x, z]) => [x * sign, z, 0.42, 0.42]),
  ]),
]
