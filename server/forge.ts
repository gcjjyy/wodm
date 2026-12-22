import { forgeTable, repairCost, validForge, type ForgeCmd } from '../shared/forge.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

export function forgeAct(p: Player, cmd: ForgeCmd, roll = Math.random()) {
  if (!p.online || p.body.hp <= 0 || !validForge(cmd)) return
  const b = p.body
  const revision = b.forgeRevision ?? 0
  if ((cmd.rev ?? 0) !== revision || revision >= Number.MAX_SAFE_INTEGER) return
  if (b.zone !== 0) return tell(p, '강화와 수리는 중앙홀에서만 가능합니다.')
  if (cmd.type === 'repair') {
    if (!b.broken) return tell(p, '균열이 없는 무기입니다.')
    if (b.ore < repairCost.ore || b.credits < repairCost.credits)
      return tell(p, '수리에 필요한 광석 또는 크레딧이 부족합니다.')
    b.forgeRevision = revision + 1
    b.ore -= repairCost.ore
    b.credits -= repairCost.credits
    b.broken = false
    b.plus = 4
    return tell(p, '피시키드 · 수리 완료. 무기 +4 효과가 돌아왔습니다.')
  }
  if (b.broken) return tell(p, '먼저 무기의 균열을 수리하세요.')
  const { step } = cmd
  const rule = forgeTable[step]
  if (!rule || step !== b.plus + 1) return tell(p, '현재 무기 단계를 다시 확인하세요.')
  if (b.ore < step || b.credits < rule.credits) return tell(p, '강화에 필요한 광석 또는 크레딧이 부족합니다.')
  if (!(roll >= 0 && roll < 1)) return

  b.forgeRevision = revision + 1
  b.ore -= step
  b.credits -= rule.credits
  // Compare to cumulative integer percentages to keep the boundary 0.80 exact.
  const { success, keep, lower, crack } = rule
  if (roll < success / 100) {
    b.plus = step
    tell(p, '피시키드 · 강화 성공! 무기 +' + step)
  } else if (roll < (success + keep) / 100) {
    tell(p, '피시키드 · 강화 실패. 무기 +' + b.plus + ' 유지')
  } else if (roll < (success + keep + lower) / 100) {
    b.plus--
    tell(p, '피시키드 · 강화 실패. 무기 +' + b.plus + '로 하락')
  } else if (roll < (success + keep + lower + crack) / 100) {
    b.broken = true
    tell(p, '피시키드 · 무기에 균열이 생겼습니다. 수리 전까지 강화 효과가 사라집니다.')
  } else {
    b.plus = 0
    tell(p, '피시키드 · 무기 파괴. 기본 무기 +0을 지급했습니다.')
  }
}
