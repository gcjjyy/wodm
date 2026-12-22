import { npcs } from '../shared/catalog.js'
import {
  areas,
  areaIndex,
  bit,
  episodes,
  namedReady,
  objectives,
  progress,
  validQuest,
  type QuestCmd,
  type QuestState,
} from '../shared/expedition.js'
import { gainXp, type Mob, type Player } from './simActors.js'
import { tell } from './simTrade.js'

// Previous saves used only body.kills and body.exhibit, which stay authoritative for the first display.
// Never mutate an array from a prior view/save. This state is also sent to the player as a private snapshot.
function state(p: Player): QuestState {
  return (
    p.body.quests ?? {
      field: areas.map(() => 0),
      underground: areas.map(() => 0),
      explored: 0,
      inspected: 0,
      registered: 0,
      side: 0,
      bosses: 0,
      talked: 0,
      decisions: episodes.map(() => 0),
    }
  )
}

// A successful inspection is a server decision. A wrong answer leaves a clue and costs no items.
const solutions = [2, 1, 0, 2, 1, 0, 2, 0]

export function questVisit(p: Player) {
  const zone = p.body.zone
  const i = areaIndex(zone)
  if (i < 0 || zone < 9) return
  const q = state(p)
  if (bit(q.explored, i)) return
  p.body.quests = { ...q, explored: q.explored | (1 << i) }
  tell(p, areas[i].dungeon + ' 발견 · 의뢰 수첩에서 단서를 조사하세요.')
}

export function questTalk(p: Player, npcIndex: number) {
  const npc = npcs[npcIndex]
  if (!Number.isInteger(npcIndex) || !npc || !episodes[npcIndex] || npc.zone !== p.body.zone || p.body.hp <= 0)
    return
  const q = state(p)
  if (bit(q.talked, npcIndex)) return
  p.body.quests = { ...q, talked: q.talked | (1 << npcIndex) }
  tell(p, npc.name + ' · 외전 「' + episodes[npcIndex].title + '」을 수첩에 기록했습니다.')
}

export function questKill(p: Player, m: Mob) {
  const i = areaIndex(m.zone)
  if (i < 0 || m.zone !== p.body.zone) return
  const q = state(p),
    b = p.body,
    a = areas[i],
    goal = objectives[i]
  const next = { ...q }
  if (m.zone >= 9 && q.underground[i] < goal.underground) {
    next.underground = q.underground.slice()
    next.underground[i]++
    next.explored |= 1 << i
    if (next.underground[i] === goal.underground) tell(p, a.dungeon + ' · 지하 토벌 완료')
  }
  if (m.zone <= 8 && i > 0 && q.field[i] < goal.field) {
    next.field = q.field.slice()
    next.field[i]++
    if (next.field[i] === goal.field) {
      b.ore += 2
      tell(p, a.missions[0] + ' 완료 · 광석 +2 · ' + a.dungeon + '에서 단서를 조사하세요.')
    }
  }
  if (m.body.boss && !bit(q.bosses, i)) {
    const credits = progress(b, i).bossCredits
    next.bosses |= 1 << i
    b.credits += credits
    tell(p, a.boss + ' 첫 승리 · 칭호 「' + a.title + '」 · +' + credits + ' 크레딧')
  }
  b.quests = next
}

export function questAct(p: Player, cmd: QuestCmd) {
  if (!validQuest(cmd) || p.body.hp <= 0) return
  const i = cmd.index,
    q = state(p),
    b = p.body,
    flag = 1 << i
  if (cmd.op === 'choice') {
    if (!namedReady(b, i)) return
    const decisions = q.decisions.slice()
    decisions[i] = cmd.choice + 1
    b.quests = { ...q, decisions }
    b.potions += 3
    tell(p, npcs[i].name + ' · ' + episodes[i].options[cmd.choice] + ' · 붉은 앰풀 +3')
    return
  }

  const status = progress(b, i),
    a = areas[i]
  if (cmd.op === 'inspect') {
    if (status.solved || b.zone !== i + 9 || !status.explored || !status.fieldDone || !status.unlocked) return
    if (cmd.choice !== solutions[i]) {
      b.quests = { ...q, missed: (q.missed ?? 0) | flag }
      return tell(p, '판독 실패 · 단서를 확인하고 다시 시도하세요.')
    }
    b.quests = { ...q, inspected: q.inspected | flag, missed: (q.missed ?? 0) & ~flag }
    tell(p, objectives[i].solved)
  } else if (cmd.op === 'register') {
    if (b.zone !== 0 || !status.ready) return
    b.quests = { ...q, registered: q.registered | flag }
    b.credits += status.exhibitCredits
    b.ore += status.ore
    tell(p, a.exhibit + ' 전시 완료 · +' + status.exhibitCredits + ' 크레딧 · 광석 +' + status.ore)
  } else if (cmd.op === 'side') {
    if (!status.sideReady) return
    b.quests = { ...q, side: q.side | flag }
    const { credits } = objectives[i]
    b.credits += credits
    const xp = areas[i].level * 9
    gainXp(b, xp)
    tell(p, a.missions[2] + ' 완료 · +' + credits + ' 크레딧 · +' + xp + ' XP')
  }
}
