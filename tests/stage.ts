import type { World } from '../server/world'
// Set up combat, story and party fixtures without a player-facing travel command.
export function stage(world: World, id: string, zone: number) {
  const player = world['players'].get(id)!
  world['travel'](player, zone)
}
