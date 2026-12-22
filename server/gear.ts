import { areaIndex, areas } from '../shared/expedition.js'
import {
  archiveBit,
  completedArchive,
  allArchives,
  archiveTitle,
  archives,
  fragmentCost,
  originalChance,
  fragmentChance,
  blankGear,
  fits,
  gatherings,
  materialText,
  type GearState,
  type Stall,
  type GearCmd,
  type Piece,
  catalogue,
  supplies,
  mats,
  specialties,
  slotsOf,
  listed,
  locked,
  compatible,
  canUse,
  masterBase,
  needPlan,
  stepFor,
  validGear,
} from '../shared/gear.js'
import { itemCount } from '../shared/market.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

export function gatherGear(p: Player, zone: number, multiplier = 1): boolean {
  const area = areaIndex(zone)
  if (area < 0 || !p.online || p.body.hp <= 0) return false
  const s = updated(p)
  const loot = gatherings[area]
  if (s.stock[13] > 0) {
    s.stock[13]--
    multiplier *= 2
  }
  const gain = loot.map(([i, num]) => [i, num * multiplier] as [number, number])
  for (const [i, num] of gain) s.stock[i] += num
  if (!fits(s)) {
    tell(p, '재료를 담을 가방 칸이 부족합니다.')
    return false
  }
  p.body.gear = s
  tell(p, '채집 · ' + materialText(gain))
  return true
}

function updated(p: Player): GearState {
  const s = p.body.gear ?? blankGear()
  return {
    ...s,
    items: s.items.slice(),
    stock: s.stock.slice(),
    vault: s.vault.slice(),
    shards: s.shards.slice(),
    offers: s.offers.slice(),
  }
}

// Only private changes replace the gear snapshot. Loot never invalidates an unrelated UI request.
export function gearDrop(p: Player, zone: number, boss: boolean, roll = Math.random()) {
  const area = areaIndex(zone)
  if (area < 0) return
  const s = updated(p)
  const [mat] = gatherings[area][0]
  s.stock[mat] += boss ? 3 : 1
  if (!fits(s)) s.stock[mat] -= boss ? 3 : 1
  if (boss) {
    s.shards[area]++
    tell(p, areas[area].boss + ' · 도안 조각 +1 (' + s.shards[area] + '/5)')
  }
  if (boss || roll < fragmentChance(zone > 8)) {
    const qty = zone > 8 ? 2 : 1
    const counts = (s.fragments = s.fragments?.slice() ?? areas.map(() => 0))
    counts[area] += qty
    tell(p, archives[area].name + ' 복원 조각 +' + qty + ' (' + counts[area] + '/' + fragmentCost + ')')
    if (boss && roll < originalChance) {
      const discs = (s.originals = s.originals?.slice() ?? areas.map(() => 0))
      discs[area]++
      tell(p, archives[area].name + ' 원본 획득! U → 복원에서 한 부위를 선택하세요.')
    }
  }
  p.body.gear = s
}
export function wearGear(p: Player, amount: number) {
  const s = p.body.gear
  if (!s || !Number.isSafeInteger(amount) || amount < 1) return
  let changed = false
  const items = s.items.map((i) => {
    if (i.slot === undefined || i.slot === 9 || !i.durability || i.cracked) return i
    changed = true
    const durability = Math.max(0, i.durability - amount)
    if (!durability) tell(p, catalogue[i.spec].name + ' · 내구도 소진. 수리 전까지 능력이 정지됩니다.')
    return { ...i, durability }
  })
  if (changed) p.body.gear = { ...s, items }
}
type Players = Map<string, Player>
const trader = (p: Player) => p.online && p.body.zone === 0 && p.body.hp > 0 && (p.body.crime ?? 0) < 50
export function gearStalls(players: Players): Stall[] {
  const out: Stall[] = []
  for (const p of players.values())
    if (p.body.gear?.offers.length && trader(p)) out.push(...p.body.gear.offers)
  return out
}
export function closeStall(p: Player) {
  const s = p.body.gear
  if (!s?.offers.length) return
  for (const o of s.offers) if (!o.piece) p.body.credits += o.price
  p.body.gear = { ...s, offers: [], rev: s.rev + 1 }
}
function commit(p: Player, s: GearState, msg: string) {
  p.body.gear = { ...s, history: [msg, ...s.history.slice(0, 7)] }
  tell(p, msg)
}
function trade(
  p: Player,
  s: GearState,
  cmd: Extract<GearCmd, { op: 'take' }>,
  now: number,
  players?: Players,
) {
  const owner = players?.get(cmd.owner)
  if (!owner || owner === p || !trader(p) || !trader(owner))
    return tell(p, '거래 상대가 중앙홀을 떠났거나 거래가 제한됩니다.')
  const t = updated(owner)
  const row = t.offers.find((o) => o.key === cmd.key)
  if (!row) return tell(p, '이미 마감된 거래입니다.')
  t.rev++
  t.offers = t.offers.filter((o) => o !== row)
  const sale = !!row.piece
  const from = sale ? t : s,
    to = sale ? s : t
  const seller = sale ? owner : p,
    buyer = sale ? p : owner
  const i = from.items.find((i) => i.id === (row.piece?.id ?? cmd.id))
  if (
    !i ||
    i.slot !== undefined ||
    i.stored ||
    locked(i, now) ||
    i.cracked ||
    !i.durability ||
    i.spec !== row.spec ||
    i.option !== row.option
  )
    return tell(p, '거래 가능한 물품이 없습니다.')
  if (sale) {
    if (p.body.credits < row.price) return tell(p, '구매 대금이 부족합니다.')
  } else if (listed(s, i.id) || i.plus || i.durability !== 100 || i.maker !== p.body.name)
    return tell(p, '직접 제작한 온전한 +0 장비만 납품할 수 있습니다.')
  from.items = from.items.filter((x) => x !== i)
  to.items.push({ ...i, id: to.rev })
  if (!fits(to)) return tell(p, '구매자의 가방이 가득 찼습니다.')
  if (sale) buyer.body.credits -= row.price
  seller.body.credits += row.price
  const name = catalogue[i.spec].name
  commit(seller, from, name + (sale ? ' 판매 · +' : ' 납품 · +') + row.price + ' Cr')
  commit(buyer, to, name + (sale ? ' 구매 · −' + row.price + ' Cr' : ' 의뢰품 수령'))
}

// A command operates on a draft. A failure leaves the previous equipment, wallet and slot counts intact.
export function gearAct(
  p: Player,
  cmd: GearCmd,
  now: number,
  players?: Players,
  free = false,
  roll = Math.random(),
) {
  const b = p.body
  if (
    !p.online ||
    b.hp <= 0 ||
    !validGear(cmd) ||
    cmd.rev !== (b.gear?.rev ?? 0) ||
    cmd.rev >= Number.MAX_SAFE_INTEGER
  )
    return
  const fail = (msg: string) => tell(p, msg)
  if (b.zone !== 0) return fail('제작, 장비 관리, 노점은 중앙홀에서 이용하세요.')
  const s = updated(p)
  s.rev++
  const space = '가방이나 창고에 빈칸이 필요합니다.'
  const done = (msg: string) => commit(p, s, msg)
  const pay = (credits: number, bill: [number, number][]) => {
    if (b.credits < credits || bill.some(([m, n]) => s.stock[m] < n)) return false
    for (const [m, n] of bill) s.stock[m] -= n
    return true
  }
  const fuse = (delta: number) => {
    b.goods = {
      equipped: b.goods?.equipped ?? {},
      stock: { ...b.goods?.stock, fuse: itemCount(b, 'fuse') + delta },
    }
  }
  if (cmd.op === 'take') return trade(p, s, cmd, now, players)
  if (cmd.op === 'cancel') {
    const row = s.offers.find((o) => o.key === cmd.key)
    if (!row) return
    if (!row.piece) b.credits += row.price
    s.offers = s.offers.filter((o) => o !== row)
    return done(row.piece ? '판매를 거뒀습니다.' : '의뢰를 취소하고 대금을 돌려받았습니다.')
  }
  if (cmd.op === 'order' || cmd.op === 'sell') {
    if (!trader(p)) return fail('수배 중에는 거래할 수 없습니다.')
    if (s.offers.length >= 6) return fail('한 번에 6건까지 게시할 수 있습니다.')
    const meta = { key: s.rev, owner: b.id, name: b.name, price: cmd.price }
    if (cmd.op === 'order') {
      if (b.credits < cmd.price) return fail('예치할 크레딧이 부족합니다.')
      b.credits -= cmd.price
      s.offers.push({ ...meta, spec: cmd.spec, option: cmd.option })
      return done(catalogue[cmd.spec].name + ' 제작 의뢰 · ' + cmd.price + ' Cr 예치')
    }
    const i = s.items.find((x) => x.id === cmd.id)
    if (
      !i ||
      i.slot !== undefined ||
      i.stored ||
      !catalogue[i.spec].grade ||
      locked(i, now) ||
      listed(s, i.id) ||
      i.cracked ||
      !i.durability
    )
      return fail('잠금, 착용, 보급, 고장 장비는 판매할 수 없습니다.')
    s.offers.push({ ...meta, spec: i.spec, option: i.option, piece: i })
    return done(catalogue[i.spec].name + ' 판매 등록 · ' + cmd.price + ' Cr')
  }
  if (cmd.op === 'specialize') {
    if (b.level < 15 || s.specialty !== undefined) return
    s.specialty = cmd.index
    return done(specialties[cmd.index] + ' 전문 낙인을 새겼습니다.')
  }
  if (cmd.op === 'plan') {
    if (s.shards[cmd.region] < 5 || s.plans & (1 << cmd.region)) return
    s.shards[cmd.region] -= 5
    s.plans |= 1 << cmd.region
    return done(areas[cmd.region].boss + ' 도안을 영구 등록했습니다.')
  }
  if (cmd.op === 'stand') {
    if (s.remains < 3) return
    s.remains -= 3
    s.stands++
    return done('잔해를 깎아 장식용 진열대를 만들었습니다.')
  }
  if (cmd.op === 'deposit' || cmd.op === 'withdraw') {
    const source = cmd.op === 'deposit' ? s.stock : s.vault
    const target = cmd.op === 'deposit' ? s.vault : s.stock
    const n = Math.min(99, source[cmd.mat])
    if (!n) return
    source[cmd.mat] -= n
    target[cmd.mat] += n
    if (!fits(s)) return fail(space)
    return done(mats[cmd.mat] + ' ' + n + (cmd.op === 'deposit' ? '개 보관' : '개 찾음'))
  }
  if (cmd.op === 'supply') {
    const r = supplies[cmd.recipe]
    if (!pay(r.cost, r.bill)) return fail('재료나 크레딧이 부족합니다.')
    if (r.index >= 0) s.stock[r.index] += r.count
    if (!fits(s)) return fail(space)
    if (r.index === -1) fuse(r.count)
    if (r.index === -2) b.potions += r.count
    b.credits -= r.cost
    return done(r.name + ' +' + r.count)
  }
  if (cmd.op === 'craft' || cmd.op === 'restore') {
    const original = cmd.op === 'restore'
    const d = catalogue[cmd.spec]
    const missing = original ? '' : needPlan(b, d)
    if (d.grade === 4) {
      const key = original ? 'originals' : 'fragments'
      const qty = original ? 1 : fragmentCost
      const counts = s[key]?.slice()
      if (!counts || !(counts[d.region] >= qty)) return fail('복원 재료가 부족합니다.')
      counts[d.region] -= qty
      s[key] = counts
    }
    if (missing) return fail(missing)
    if (!d.grade && s.items.some((i) => i.spec === cmd.spec)) return fail('이미 받은 보급품입니다.')
    if (d.base !== undefined) {
      const base = masterBase(s, d, now)
      if (!base) return fail('가방에 잠금이 없는 같은 계열 +0 명장품이 필요합니다.')
      s.items = s.items.filter((i) => i !== base)
    }
    if (!original && !pay(d.cost, d.bill)) return fail('재료나 크레딧이 부족합니다.')
    s.items.push({
      id: s.rev,
      spec: cmd.spec,
      option: cmd.option,
      maker: b.name,
      stamp: s.specialty === d.specialty ? s.specialty : undefined,
      plus: 0,
      durability: 100,
    })
    if (!fits(s)) return fail(space)
    if (!original) b.credits -= d.cost
    if (d.grade === 4) {
      const before = s.restored ?? 0
      s.restored = before | archiveBit(d.region, d.slot)
      if (!completedArchive(before, d.region) && completedArchive(s.restored, d.region))
        return done(
          d.name +
            ' 복원 · 복구 일지 해금' +
            (allArchives(s) ? ' · N에서 칭호 선택 가능 ' + archiveTitle : ''),
        )
    }
    return done(d.name + (d.grade ? ' 제작 완료' : ' 지급 완료'))
  }
  if (!('id' in cmd)) return
  const index = s.items.findIndex((i) => i.id === cmd.id)
  if (index < 0 || listed(s, cmd.id)) return fail('노점에 등록한 장비는 먼저 판매를 취소하세요.')
  const i = { ...s.items[index] },
    d = catalogue[i.spec]
  s.items[index] = i
  if (i.loan && cmd.op !== 'equip' && cmd.op !== 'remove' && cmd.op !== 'repair')
    return fail('길드 대여품은 착용과 수리만 가능합니다. 길드 창고에서 반납하세요.')
  if (cmd.op === 'fetch') {
    if (!i.stored) return
    delete i.stored
    if (!fits(s)) return fail(space)
    return done(d.name + ' 찾음')
  }
  if (i.stored) return
  if (cmd.op === 'store') {
    if (i.slot !== undefined) return
    i.stored = true
    if (!fits(s)) return fail(space)
    return done(d.name + ' 보관')
  }
  if (cmd.op === 'equip') {
    if (!compatible(d, cmd.slot) || !canUse(d, b) || i.cracked || !i.durability)
      return fail('장비 상태와 착용 조건을 확인하세요.')
    s.items = s.items.map((x) => (x !== i && x.slot === cmd.slot ? { ...x, slot: undefined } : x))
    i.slot = cmd.slot
    if (!fits(s)) return fail(space)
    return done(d.name + ' 착용')
  }
  if (cmd.op === 'remove') {
    if (i.slot === undefined) return
    delete i.slot
    if (!fits(s)) return fail(space)
    return done(d.name + ' 해제')
  }
  if (cmd.op === 'lock') {
    i.locked = !i.locked
    i.unlockAt = i.locked ? undefined : now + 600000
    s.hold = undefined
    return done(i.locked ? '장비를 잠갔습니다.' : '잠금 해제 · 10분 뒤 강화, 분해, 거래 가능')
  }
  if (cmd.op === 'repair') {
    if (!i.cracked && i.durability >= 100) return
    const cracked = i.cracked
    // The public repair bench restores durability. It cannot waive the cost of mending a forge crack.
    const cost = cracked ? 600 : 0,
      kits = cracked ? 2 : free ? 0 : 1
    if (!pay(cost, [[12, kits]])) return fail('수리 키트나 크레딧이 부족합니다.')
    if (cracked) {
      i.cracked = false
      i.plus = 4
    }
    i.durability = free || cracked ? 100 : Math.min(100, i.durability + 25)
    b.credits -= cost
    return done(d.name + ' 수리 · 내구도 ' + i.durability)
  }
  if (locked(i, now)) return fail('잠금 보호가 끝난 후 시도하세요.')
  if (cmd.op === 'line') {
    if (d.slot !== 5 || i.lining || s.stock[14] < 1) return
    s.stock[14]--
    i.lining = true
    return done('무음 안감을 덧댔습니다. 이동 속도 +0.08')
  }
  if (cmd.op === 'salvage') {
    if (i.slot !== undefined) return
    s.items.splice(index, 1)
    if (d.grade) {
      s.stock[0] += d.grade * 2
      s.stock[1] += d.grade
      if (!fits(s)) return fail(space)
    }
    return done(d.name + (d.grade ? ' 분해 · 동박 +' + d.grade * 2 + ' · 페라이트 +' + d.grade : ' 반납'))
  }
  if (cmd.op !== 'enhance' && cmd.op !== 'hold') return
  const step = i.plus + 1,
    rule = stepFor(i)
  if (!rule || i.cracked || !i.durability) return
  if (cmd.op === 'hold') {
    if (step < 7) return
    s.hold = { id: i.id, start: now }
    p.body.gear = s
    return
  }
  if (step >= 7 && (!s.hold || s.hold.id !== i.id || now - s.hold.start < 1000 || now - s.hold.start > 15000))
    return fail('강화 버튼을 1초간 눌러 확정하세요.')
  if (!(roll >= 0 && roll < 1) || itemCount(b, 'fuse') < 1 || !pay(rule.credits, step >= 5 ? [[7, 1]] : []))
    return fail('강화 재료나 크레딧이 부족합니다.')
  if (rule.crack && i.slot !== undefined) {
    const { bag, capacity } = slotsOf(s)
    if (bag >= capacity) return fail('균열에 대비해 가방 한 칸을 비워 두세요.')
  }
  delete s.hold
  fuse(-1)
  b.credits -= rule.credits
  const { success, keep, lower, crack } = rule
  let result = '유지'
  if (roll < success / 100) {
    i.plus++
    result = '성공'
  } else if (roll >= (success + keep + lower + crack) / 100) {
    s.items.splice(index, 1)
    s.remains++
    s.rubbings = {
      ...s.rubbings,
      [i.spec]: { maker: i.maker, plus: i.plus, count: (s.rubbings?.[i.spec]?.count ?? 0) + 1 },
    }
    return done('파괴 · ' + d.name + ' +' + i.plus + ' · 제작 ' + i.maker + ' · 잔해 +1')
  } else if (roll >= (success + keep + lower) / 100) {
    i.cracked = true
    delete i.slot
    result = '균열'
  } else if (roll >= (success + keep) / 100) {
    i.plus--
    result = '하락'
  }
  return done(d.name + ' +' + step + ' 시도 · ' + result + ' · 현재 +' + i.plus)
}
