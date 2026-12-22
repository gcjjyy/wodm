import { validBoot, memory, type BootCmd } from '../shared/boot.js'
import type { Player } from './simActors.js'
import { tell } from './simTrade.js'

export function bootAct(p: Player, c: BootCmd): void {
  const b = p.body
  if (!validBoot(c) || b.hp <= 0 || !p.online) return
  if (b.level < 10) return tell(p, '레벨 10부터 부팅 디스켓을 사용할 수 있습니다.')
  if (b.zone !== 0) return tell(p, '부팅 구성은 중앙홀에서만 바꿀 수 있습니다.')
  const presets = b.boot?.presets.slice() ?? [0, 0, 0]
  presets[c.slot] = c.mask
  b.boot = { slot: c.slot, presets }
  tell(p, '부팅 디스켓 ' + (c.slot + 1) + ' 적용 · ' + memory(c.mask) + ' / 384KB')
}
