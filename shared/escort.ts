export const escortDistance = 25
export const escortWindow = 60
export const escortSeconds = 40
export const maxEscortFee = 1000

export type EscortCmd =
  | { type: 'escort'; op: 'offer'; guard: string; fee: number }
  | { type: 'escort'; op: 'accept' | 'cancel'; id: string }
export type EscortView = null | {
  id: string
  carrier: string
  guard: string
  carrierName: string
  guardName: string
  fee: number
  active: boolean
  expires: number
  distance: number
  nearSeconds: number
  eligible: boolean
}
const idOk = (x: unknown) => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(x)
export function validEscort(c: any): c is EscortCmd {
  if (!c || c.type !== 'escort') return false
  if (c.op === 'offer')
    return idOk(c.guard) && Number.isSafeInteger(c.fee) && c.fee > 0 && c.fee <= maxEscortFee
  return (c.op === 'accept' || c.op === 'cancel') && idOk(c.id)
}
