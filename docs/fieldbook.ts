// Regenerate the field guide from the combat, encounter and workshop tables.
import { writeFileSync } from 'node:fs'
import { areas, objectives } from '../shared/expedition.js'
import { jobs, races, trained, racial } from '../shared/catalog.js'
import { moves, passives, passiveText } from '../shared/field.js'
import { fragmentCost, mats, catalogue, slotNames, grades, specialties } from '../shared/gear.js'
import { beastEntry } from '../shared/beasts.js'
import { resources, sounds } from '../shared/season.js'

const lines: string[] = []
const note = (...s: string[]) => lines.push(...s, '')
const row = (values: (string | number)[]) =>
  '| ' + values.map((v) => String(v).replaceAll('|', '\\|')).join(' | ') + ' |'
function table(title: string[], rows: (string | number)[][]) {
  lines.push(row(title), row(title.map(() => '---')), ...rows.map(row), '')
}
note(
  '# 야간 수장원 현장 수첩',
  '[게임 입장](https://wodm.gcjjyy.dev/) · [조작법과 행사 일정](../README.md)',
)
note(
  '처음에는 하늘소가 건넨 디스켓부터 확인하세요. 정원의 불을 켜고 나면 주인 잃은 전시품마다 편지가 한 장씩 남아 있습니다. 이 수첩은 도착할 곳과 필요한 장비를 알려 줍니다. 편지의 내용과 마지막 판결은 게임 속에 남겨 두었습니다.',
)
note(
  '## 훈련실에서 한 번 피하는 법',
  'N을 누르고 **보스 연습 → 청동 독수리 → 연습**을 선택하세요. 독수리가 고개를 고정하면 부채꼴 옆으로 움직이세요. 붉은 범위가 사라지기 전에 벗어나면 반격할 틈이 생깁니다. 사냥터에서는 다른 동료도 피해야 이 기회를 얻을 수 있습니다.',
)
note(
  '## 종족 기술',
  'F가 처음 지정된 키입니다. K에서 직업 기술과 함께 바꿀 수 있습니다. 한 번 사용하면 40초 동안 기다려야 합니다.',
)
table(
  ['종족', '상시 특성', '종족 기술', '효과'],
  races.map((r, i) => [r.name, r.desc, racial[i][0], racial[i][1]]),
)
note(
  '## 직업별 기술',
  '거리와 재사용 시간은 기본값입니다. 유산 장비를 착용하면 K에서 변경된 값을 확인하세요. 도중에 사거리를 벗어나면 3초까지 기다리고, 기술이 발동했을 때만 MP를 씁니다.',
)
for (const [i, j] of jobs.entries()) {
  const [a, b, first, second] = passives[i]
  note(
    '### ' + j.name + ' · ' + j.desc,
    '선택할 수 있는 종족은 ' +
      races
        .filter((_, r) => trained(r, i))
        .map((r) => r.name)
        .join(', ') +
      '입니다.',
    '기본 공격 ' +
      j.range +
      'm　·　Lv.7 ' +
      a +
      ' (' +
      passiveText[first] +
      ')　·　Lv.30 ' +
      b +
      ' (' +
      passiveText[second] +
      ')',
  )
  table(
    ['Lv.', '기술', 'MP', '대상 거리', '재사용', '효과'],
    j.skills.map((s) => [s.level, s.name, s.mp, s.range ? s.range + 'm' : '자신', s.cd + '초', s.desc]),
  )
}
note(
  '## 길을 잃었을 때',
  'J의 의뢰 수첩에서 다음 단서를 찾으세요. **전체 메뉴 → 마물 도감**은 지상과 지하에서 각각 가장 가까운 몬스터를 찾습니다. **L → 현장**은 조사·채집 위치를 안내합니다. 아래의 추가 전리품은 매번 나오지 않습니다.',
)
for (const [i, a] of areas.entries()) {
  const q = objectives[i],
    move = moves[i]
  note(
    '### ' + String(i + 1).padStart(2, '0') + '　' + a.name + ' · ' + a.dungeon + '　Lv.' + a.level,
    (i < 2 ? '지상·지하 보호 지역' : '지상·지하 자유 PvP 지역') +
      '　·　전시품 ' +
      a.exhibit +
      '　·　채집 ' +
      resources[i] +
      '　·　녹음 ' +
      sounds[i],
    '지상 ' + q.field + '마리와 지하 ' + q.underground + '마리가 목표입니다. ' + q.find,
    '**' +
      a.boss +
      '**의 ' +
      move[1] +
      ' 공격 · ' +
      move[2] +
      '. 실전 격파 칭호는 「' +
      a.title +
      '」입니다.',
  )
  table(
    ['마물', '출몰지', '특수 동작', '대응', '추가 전리품'],
    a.mobs.map((name, v) => {
      const b = beastEntry(i + 1, v)!
      return [name, b.site, b.move + ' · ' + b.effect, b.counter, b.drop < 0 ? '기록편' : mats[b.drop]]
    }),
  )
}
note(
  '## 장비 공방',
  '중앙홀에서 U를 눌러 원하는 부위를 먼저 고르세요. 주무기와 보조구는 직업에 맞춰야 합니다. 반지는 두 곳 중 빈칸에 끼울 수 있습니다.',
  '- 명장은 해당 지역 전시를 마쳐야 만듭니다. 유산은 보스 조각 5장으로 도안을 등록한 후 가방에 같은 계열의 +0 명장품을 준비하세요. 유산을 만들면 기존 명장품이 소모됩니다.',
  '- 표의 수치는 강화 전 기본값입니다. 선택 옵션은 별도입니다. 전문 분야가 일치하면 제작품에 낙인이 찍힙니다.',
  '- 보급품은 +3까지, 그 밖의 강화 가능한 장비는 +8까지입니다. 보조구, 목걸이, 반지, 등짐은 강화할 수 없습니다.',
)
for (const [slot, label] of slotNames.entries()) {
  const items = catalogue.filter((d) => d.slot === slot)
  if (!items.length) continue
  note('### ' + (slot === 7 ? '반지' : label) + ' · ' + items.length + '종')
  table(
    ['이름', '등급', 'Lv.', '착용 직업', '위력 / 방어', '분야', '조건과 재료', '가격'],
    items.map((d) => {
      const parts = d.bill.map(([m, n]) => mats[m] + ' ' + n)
      if (d.grade === 2) parts.unshift(areas[d.region].exhibit + ' 전시')
      if (d.grade === 4)
        parts.unshift(
          areas[d.region].name + ' 복원 조각 ' + fragmentCost + ' (원본 1개로 전체 비용 대체 가능)',
        )
      if (d.grade === 3) parts.unshift(areas[d.region].boss + ' 도안', catalogue[d.base!].name)
      return [
        d.name,
        grades[d.grade],
        d.level,
        d.jobs?.map((i) => jobs[i].name).join('·') ?? '공용',
        d.power + ' / ' + d.armor,
        specialties[d.specialty],
        parts.join(', ') || '없음',
        d.cost ? d.cost + ' Cr' : '무료',
      ]
    }),
  )
}
note('### 유산과 복원 장비를 고를 때')
table(
  ['장비', '바뀌는 효과'],
  catalogue.filter((d) => d.effect).map((d) => [d.name, d.effect!]),
)
writeFileSync(new URL('WODM-Fieldbook.md', import.meta.url), lines.join('\n').trimEnd() + '\n')
