export { distance, bound, approach } from '../shared/physics.js'
export function bountyPayment(crime: number, money: number, collusion: boolean) {
  if (crime < 50 || collusion) return
  const confiscate = Math.min(money, crime * 10)
  return { confiscate, pay: Math.floor((confiscate * 7) / 10) }
}
