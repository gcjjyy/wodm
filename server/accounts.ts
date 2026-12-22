import { validMail } from '../shared/outbox.js'
import { validVault } from '../shared/guildVault.js'
import { validField } from '../shared/field.js'
import { validSeason } from '../shared/season.js'
import { validGear } from '../shared/gear.js'
import { validKeys } from '../shared/skillKeys.js'
import { validTrial } from '../shared/trial.js'
import { validEscort } from '../shared/escort.js'
import { validVote } from '../shared/exhibit.js'
import { validForge } from '../shared/forge.js'
import { validMarket } from '../shared/market.js'
import { validBoot } from '../shared/boot.js'
import { validQuest } from '../shared/expedition.js'
import { validSocial } from '../shared/social.js'
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { jobs, npcs, races, trained } from '../shared/catalog.js'
import type { Cmd } from '../shared/protocol.js'
interface Hero {
  look?: string
  id: string
  name: string
  race: number
  job: number
}
type RecoveryResult =
  { status: 400 | 409; error: string } | { status: 200; code: string } | { status: 200; token: string }
const digest = (hex: string) => createHash('sha256').update(Buffer.from(hex, 'hex')).digest()
const inRange = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max
export function validCommand(c: any): c is Cmd {
  if (!c || typeof c !== 'object') return false
  if (c.seq !== undefined && !inRange(c.seq, 1, Number.MAX_SAFE_INTEGER)) return false
  const id = typeof c.id === 'string' && c.id.length < 80
  switch (c.type) {
    case 'release':
    case 'stop':
    case 'trait':
    case 'potion':
    case 'enhance':
    case 'buy':
    case 'exhibit':
    case 'pickup':
    case 'deliver':
    case 'revive':
    case 'cancel':
      return true
    case 'gear':
      return validGear(c)
    case 'season':
      return validSeason(c)
    case 'vault':
      return validVault(c)
    case 'field':
      return validField(c)
    case 'keys':
      return validKeys(c.keys)
    case 'trial':
      return validTrial(c)
    case 'escort':
      return validEscort(c)
    case 'vote':
      return validVote(c)
    case 'boot':
      return validBoot(c)
    case 'market':
      return validMarket(c)
    case 'repair':
    case 'forge':
      return c.rev !== undefined && validForge(c)
    case 'social':
      return validSocial(c)
    case 'mail':
      return validMail(c)
    case 'quest':
      return validQuest(c)
    case 'talk':
      return inRange(c.index, 0, npcs.length - 1)
    case 'drive':
      return (
        c.seq !== undefined &&
        Number.isFinite(c.x) &&
        Number.isFinite(c.z) &&
        Math.max(Math.abs(c.x), Math.abs(c.z)) <= 1.001
      )
    case 'move':
      return Number.isFinite(c.x) && Number.isFinite(c.z) && Math.max(Math.abs(c.x), Math.abs(c.z)) <= 350
    case 'pace':
      return typeof c.walking === 'boolean'
    case 'travel':
      return c.zone === 0 || c.zone === 17 || c.zone === 18
    case 'ground':
      return (
        inRange(c.index, 0, 5) &&
        Number.isFinite(c.x) &&
        Number.isFinite(c.z) &&
        Math.max(Math.abs(c.x), Math.abs(c.z)) <= 350
      )
    case 'attack':
    case 'skill':
      return (
        id &&
        (c.pvp === undefined || typeof c.pvp === 'boolean') &&
        (c.type !== 'skill' || inRange(c.index, 0, 5))
      )
    case 'chat':
      return typeof c.text === 'string' && c.text.length <= 120 && !/[\p{C}\u2028\u2029]/u.test(c.text)
    case 'accept':
      return typeof c.offerId === 'string' && c.offerId.length > 0 && c.offerId.length < 90
    case 'offer':
      return id && inRange(c.amount, 1, 999) && inRange(c.price, 1, 999999)
    default:
      return false
  }
}
export class Accounts {
  private db: DatabaseSync
  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
   CREATE TABLE IF NOT EXISTS accounts(token TEXT PRIMARY KEY, created INTEGER);
   CREATE TABLE IF NOT EXISTS heroes(id TEXT PRIMARY KEY,owner TEXT REFERENCES accounts(token),name TEXT UNIQUE COLLATE NOCASE,race INTEGER,job INTEGER);
   CREATE TABLE IF NOT EXISTS appearance(hero TEXT PRIMARY KEY REFERENCES heroes(id) ON DELETE CASCADE, look TEXT NOT NULL);
   CREATE INDEX IF NOT EXISTS heroes_owner ON heroes(owner);
   CREATE TABLE IF NOT EXISTS recovery(
     owner TEXT PRIMARY KEY REFERENCES accounts(token) ON DELETE CASCADE,
     digest BLOB NOT NULL UNIQUE
   );
   CREATE TABLE IF NOT EXISTS members(owner TEXT PRIMARY KEY REFERENCES accounts(token), username TEXT NOT NULL UNIQUE COLLATE NOCASE, salt BLOB NOT NULL, hash BLOB NOT NULL);
   CREATE TABLE IF NOT EXISTS sessions(digest BLOB PRIMARY KEY,owner TEXT NOT NULL REFERENCES members(owner),expires INTEGER NOT NULL);
   CREATE TABLE IF NOT EXISTS roster_keys(owner TEXT PRIMARY KEY REFERENCES accounts(token) ON DELETE CASCADE,anchor TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS saves(id INTEGER PRIMARY KEY,data TEXT);`)
  }
  legacy(t: string) {
    return this.known(t) && !this.db.prepare('SELECT 1 FROM members WHERE owner=?').get(t)
  }
  async authenticate(register: boolean, legacy: string, body: any) {
    const username = typeof body?.username === 'string' ? body.username.trim().normalize('NFC') : ''
    const password = body?.password
    if (
      !/^[가-힣a-zA-Z0-9_]{3,20}$/.test(username) ||
      typeof password !== 'string' ||
      password.length < 10 ||
      password.length > 128
    )
      return { error: '아이디는 한글·영문·숫자·밑줄 3~20자, 비밀번호는 10~128자로 입력하세요.' }
    const read = () =>
      this.db.prepare('SELECT owner,salt,hash FROM members WHERE username=?').get(username) as
        { owner: string; salt: Uint8Array; hash: Uint8Array } | undefined
    const prior = read()
    const salt = !register && prior ? prior.salt : randomBytes(16)
    const hash = await new Promise<Buffer>((resolve, reject) =>
      scrypt(password, salt, 64, { N: 65536, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (err, key) =>
        err ? reject(err) : resolve(key),
      ),
    )
    if (!register) {
      if (!prior || !timingSafeEqual(prior.hash, hash) || read()?.owner !== prior.owner)
        return { error: '아이디 또는 비밀번호를 확인하세요.' }
      return { owner: prior.owner }
    }
    if (read()) return { error: '이미 사용 중인 아이디입니다.' }
    const owner = this.legacy(legacy) ? legacy : this.createToken()
    this.db.prepare('INSERT INTO members VALUES(?,?,?,?)').run(owner, username, salt, hash)
    return { owner }
  }
  issueSession(owner: string) {
    const sid = randomBytes(32).toString('hex')
    this.db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now())
    this.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(sid), owner, Date.now() + 30 * 86400000)
    return sid
  }
  session(sid: string) {
    if (!sid) return
    return this.db
      .prepare('SELECT owner,username FROM sessions JOIN members USING(owner) WHERE digest=? AND expires>?')
      .get(digest(sid), Date.now()) as { owner: string; username: string } | undefined
  }
  logout(sid: string) {
    this.db.prepare('DELETE FROM sessions WHERE digest=?').run(digest(sid))
  }
  anchor(t: string) {
    const key = this.db.prepare('SELECT anchor FROM roster_keys WHERE owner=?').get(t)
    return key ? String(key.anchor) : this.list(t)[0].id
  }
  remove(t: string, id: string, snapshot: unknown) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db.prepare('INSERT OR IGNORE INTO roster_keys VALUES(?,?)').run(t, this.anchor(t))
      if (!this.db.prepare('DELETE FROM heroes WHERE id=? AND owner=?').run(id, t).changes) throw Error()
      this.db.prepare('DELETE FROM recovery WHERE owner=?').run(t)
      this.save(snapshot)
      this.db.exec('COMMIT')
    } finally {
      if (this.db.isTransaction) this.db.exec('ROLLBACK')
    }
  }
  known(t: string) {
    return !!t && !!this.db.prepare('SELECT 1 FROM accounts WHERE token=?').get(t)
  }
  createToken() {
    const token = randomBytes(32).toString('hex')
    this.db.prepare('INSERT INTO accounts VALUES(?,?)').run(token, Date.now())
    return token
  }
  list(t: string) {
    return this.db
      .prepare(
        "SELECT id,name,race,job,COALESCE(look, '000000') AS look FROM heroes LEFT JOIN appearance ON hero=id WHERE owner=? ORDER BY heroes.rowid",
      )
      .all(t) as unknown as Hero[]
  }
  recover(token: string, body: unknown, online: (id: string) => boolean): RecoveryResult {
    const invalid = { status: 400, error: '복구 코드가 올바르지 않거나 이미 사용되었습니다.' } as const
    if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid
    const { op, code } = body as { op?: unknown; code?: unknown }
    const keys = Object.keys(body).length
    if ((op !== 'issue' || keys !== 1) && (op !== 'restore' || keys !== 2)) return invalid
    const active = {
      status: 409,
      error: '접속 중인 캐릭터가 있습니다. 모든 기기에서 게임을 종료한 뒤 다시 시도하세요.',
    } as const
    this.db.exec('BEGIN IMMEDIATE')
    try {
      if (!this.known(token)) return invalid
      const current = this.list(token)
      if (op === 'issue') {
        if (!current.length) return { status: 409, error: '캐릭터를 먼저 만들어 주세요.' }
        if (current.some((h) => online(h.id))) return active
        const hex = randomBytes(24).toString('hex').toUpperCase()
        this.db
          .prepare(
            'INSERT INTO recovery(owner,digest) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET digest=excluded.digest',
          )
          .run(token, digest(hex))
        this.db.exec('COMMIT')
        return { status: 200, code: hex.match(/.{6}/g)!.join('-') }
      }
      if (current.length)
        return { status: 409, error: '이미 캐릭터가 있습니다. 캐릭터가 없는 계정에서 복구해 주세요.' }
      if (typeof code !== 'string' || !/^(?:[a-f0-9]{48}|[a-f0-9]{6}(?:-[a-f0-9]{6}){7})$/i.test(code.trim()))
        return invalid
      const row = this.db
        .prepare('SELECT owner FROM recovery WHERE digest=?')
        .get(digest(code.trim().replaceAll('-', '')))
      if (!row) return invalid
      const owner = String(row.owner)
      const heroes = this.list(owner)
      if (!heroes.length) return invalid
      if (heroes.some((h) => online(h.id))) return active
      // Rotate both sessions in one write transaction. An in-place update keeps the oldest hero first for votes.
      const next = randomBytes(32).toString('hex')
      this.db
        .prepare('INSERT INTO accounts(token,created) SELECT ?,created FROM accounts WHERE token=?')
        .run(next, owner)
      this.db.prepare('UPDATE heroes SET owner=? WHERE owner=?').run(next, owner)
      this.db.prepare('DELETE FROM recovery WHERE owner=?').run(owner)
      this.db.prepare('UPDATE roster_keys SET owner=? WHERE owner=?').run(next, owner)
      this.db.prepare('DELETE FROM sessions WHERE owner IN (?,?)').run(owner, token)
      this.db.prepare('UPDATE members SET owner=? WHERE owner=?').run(next, token)
      if (!this.legacy(owner))
        this.db.prepare('UPDATE members SET owner=? WHERE owner=?').run(this.createToken(), owner)
      this.db.prepare('DELETE FROM accounts WHERE token IN (?,?)').run(owner, token)
      this.db.exec('COMMIT')
      return { status: 200, token: next }
    } finally {
      if (this.db.isTransaction) this.db.exec('ROLLBACK')
    }
  }
  create(t: string, p: any) {
    const name = typeof p?.name === 'string' ? p.name.trim().normalize('NFC') : ''
    if (!/^[가-힣a-zA-Z0-9]{2,12}$/.test(name)) throw Error('한글, 영문, 숫자로 2~12자를 입력하세요.')
    if (!inRange(p.race, 0, races.length - 1) || !inRange(p.job, 0, jobs.length - 1))
      throw Error('종족과 직업을 다시 선택하세요.')
    if (!trained(p.race, p.job))
      throw Error(races[p.race].name + ' 종족은 ' + jobs[p.job].name + ' 직업을 선택할 수 없습니다.')
    if (!this.known(t) || this.list(t).length >= 3) throw Error('캐릭터를 세 명까지 보관할 수 있습니다.')
    if (
      [...npcs.map((n) => n.name), 'admin', 'gm', '운영자', '시스템'].some(
        (a) => a.toLowerCase() === name.toLowerCase(),
      ) ||
      this.db.prepare('SELECT id FROM heroes WHERE name=?').get(name)
    )
      throw Error('이미 사용 중인 이름입니다.')
    const look = p.look === undefined ? '000000' : p.look
    if (typeof look !== 'string' || !/^[0-2]{5}[0-6]$/.test(look)) throw Error('외형을 다시 선택하세요.')
    const id = randomUUID()
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db.prepare('INSERT INTO heroes VALUES(?,?,?,?,?)').run(id, t, name, p.race, p.job)
      this.db.prepare('INSERT INTO appearance VALUES(?,?)').run(id, look)
      this.db.exec('COMMIT')
    } finally {
      if (this.db.isTransaction) this.db.exec('ROLLBACK')
    }
    return { id, name, race: p.race, job: p.job, look }
  }
  load() {
    const row = this.db.prepare('SELECT data FROM saves WHERE id=1').get()
    return row ? JSON.parse(String(row.data)) : undefined
  }
  save(data: unknown) {
    this.db.prepare('INSERT OR REPLACE INTO saves VALUES(1,?)').run(JSON.stringify(data))
  }
  close() {
    this.db.close()
  }
}
