/**
 * Isolated loopback workload. Run with node_modules/.bin/tsx tests/endurance.ts
 * or set ENDURANCE_SECONDS=15 for a short smoke. Both server and clients run in
 * this Node process. Reported timings include tick cadence, not WAN latency.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { Accounts } from '../server/accounts.js'
import { run } from '../server/index.js'
import { gainXp } from '../server/simActors.js'
import { World } from '../server/world.js'
import type { View, Cmd } from '../shared/protocol.js'
import { readFrame } from '../shared/stream.js'

const seconds = Number(process.env.ENDURANCE_SECONDS || 300)
assert(Number.isInteger(seconds) && seconds >= 10 && seconds <= 3600)
const count = 48,
  traders = 4,
  firstHunter = 20
const startOre = 1200,
  startCredits = 50000,
  price = 17
const zones = [1, 2, 3, 4, 9, 10, 11]

import { DatabaseSync as SeedDB } from 'node:sqlite'
function seed(path: string) {
  const db = new Accounts(path),
    members = new SeedDB(path)
  try {
    const world = new World()
    world.tick(Date.now())
    const heroes = Array.from({ length: count }, (_, i) => {
      const token = db.createToken()
      members
        .prepare('INSERT INTO members VALUES(?,?,randomblob(16),randomblob(64))')
        .run(token, 'fixture' + i)
      const h = db.create(token, { name: '시계탑' + i, race: 0, job: i % 2 })
      world.join(h.id, h.name, h.race, h.job)
      return { ...h, token: db.issueSession(token) }
    })
    const snapshot = world.save()
    snapshot.players.forEach((p, i) => {
      gainXp(p.body, 1116)
      p.body.credits = startCredits
      p.body.ore = startOre
      if (i < traders) {
        p.body.x = i
        p.body.z = 5
      }
    })
    const ready = new World(snapshot)
    for (const h of heroes) ready.join(h.id, h.name, h.race, h.job)
    for (let i = traders; i < count;) {
      const guild = i < firstHunter
      const size = guild ? 8 : 4
      const group = guild ? 'guild' : 'party'
      const leader = heroes[i].id
      if (guild)
        ready.act(leader, {
          type: 'social',
          op: 'create',
          group: 'guild',
          name: i === traders ? '황금빛' : '은녹빛',
        })
      for (const h of heroes.slice(i + 1, i + size)) {
        ready.act(leader, { type: 'social', op: 'invite', group, name: h.name })
        const invitation = ready.view(h.id).social.invites[0]
        assert(invitation)
        ready.act(h.id, { type: 'social', op: 'accept', id: invitation.id })
      }
      assert.equal(ready.view(leader).social[group]?.members.length, size)
      i += size
    }
    const roster = heroes.map((h, i) => {
      const { guild, party } = ready.view(h.id).social
      const group = guild ?? party
      return {
        ...h,
        i,
        zone: i < traders ? 0 : i < firstHunter ? 17 : zones[Math.floor((i - firstHunter) / 4)],
        groupId: group?.id,
        members: group?.members.map((m) => m.id).sort(),
      }
    })
    for (const h of heroes) ready.leave(h.id)
    db.save(ready.save())
    return roster
  } finally {
    members.close()
    db.close()
  }
}

function times(ms: number[]) {
  assert(ms.length > 0)
  const sorted = [...ms].sort((a, b) => a - b)
  const pct = (p: number) => Number(sorted[Math.ceil(p * sorted.length) - 1].toFixed(2))
  return { samples: ms.length, p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), max: pct(1) }
}

async function endurance(path: string) {
  let service: Awaited<ReturnType<typeof run>> | undefined
  const gaps: number[] = [],
    acks: number[] = []
  let frames = 0,
    bytes = 0,
    accepted = 0,
    reconnects = 0,
    errors = 0,
    firstError = '',
    movements = 0
  const peakMB = () => Math.round(process.resourceUsage().maxRSS / 1024)
  const fail = (message: string) => {
    errors++
    firstError ||= message
  }
  const clients = seed(path).map((h) => ({
    ...h,
    socket: undefined as WebSocket | undefined,
    view: undefined as View | undefined,
    readyAt: 0,
    seq: 0,
    expectedClose: false,
    last: 0,
    frames: 0,
    pending: new Map<number, number>(),
    swings: 0,
    actions: 0,
    delta: 0,
  }))
  const groups = new Set(clients.map((c) => c.groupId).filter(Boolean)).size
  assert.equal(groups, 9)
  type Client = (typeof clients)[number]
  let measuring = false
  const before = process.cpuUsage()
  function send(c: Client, command: Cmd) {
    assert(c.socket?.readyState === WebSocket.OPEN)
    c.socket.send(JSON.stringify(command))
  }
  function connect(c: Client) {
    const { url } = service!
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/)
    c.view = undefined
    c.expectedClose = false
    c.last = 0
    const socket = new WebSocket(url.replace('http', 'ws') + '/ws?stream=2&id=' + c.id, {
      origin: url,
      headers: { cookie: 'wodm_session=' + c.token },
      handshakeTimeout: 5000,
    })
    c.socket = socket
    socket.on('error', () => fail('socket error ' + c.i))
    socket.on('close', (code) => {
      if (!c.expectedClose && c.socket === socket) fail('unplanned close ' + c.i + ' ' + code)
    })
    socket.on('message', (raw) => {
      try {
        const now = performance.now()
        const text = raw.toString()
        const v = readFrame(c.view, text)
        if (v.me.id !== c.id || !v.players || !v.mobs || !v.social || v.now < (c.view?.now ?? 0))
          throw Error('invalid stream or ownership')
        if (measuring) {
          frames++
          c.frames++
          bytes += Buffer.byteLength(text)
          if (c.last) gaps.push(now - c.last)
          if (c.view && v.me.attackAt && v.me.attackAt !== c.view.me.attackAt) c.swings++
          c.last = now
        }
        for (const [seq, start] of c.pending) {
          if (seq > (v.me.ack ?? 0)) break
          acks.push(now - start)
          c.pending.delete(seq)
        }
        c.view = v
      } catch (e) {
        fail('bad frame ' + c.i + ' ' + String(e))
      }
    })
  }
  async function until(test: () => boolean, message: string) {
    const end = performance.now() + 8000
    while (!test()) {
      if (errors) throw Error(firstError)
      if (performance.now() > end) throw Error(message)
      await sleep(25)
    }
  }
  function verifyGroups() {
    for (const c of clients) {
      const s = c.view!.social
      const current = s.guild ?? s.party
      assert.equal(current?.id, c.groupId)
      assert.deepEqual(current?.members.map((m) => m.id).sort(), c.members)
    }
  }
  function verifyWallets() {
    for (const c of clients.slice(0, traders)) {
      assert.equal(c.view!.me.credits, startCredits + price * c.delta)
      assert.equal(c.view!.me.ore, startOre - c.delta)
      assert.equal(c.view!.offer, null)
    }
  }
  async function trade(index: number) {
    const seller = clients[index],
      buyer = clients[index + 1]
    send(seller, { type: 'offer', id: buyer.id, amount: 1, price })
    await until(() => buyer.view?.offer?.seller === seller.id, 'missing offer')
    const offerId = buyer.view!.offer!.id
    send(buyer, { type: 'accept', offerId })
    send(buyer, { type: 'accept', offerId }) // a duplicate click must not transfer twice
    seller.delta++
    buyer.delta--
    await until(
      () =>
        [seller, buyer].every(
          (c) => c.view?.offer === null && c.view.me.credits === startCredits + price * c.delta,
        ),
      'purchase failed or charged twice',
    )
    accepted++
  }
  async function reconnect(c: Client) {
    await until(() => !c.pending.size, 'input not confirmed before reconnect')
    c.expectedClose = true
    c.socket!.close()
    await until(() => c.socket?.readyState === WebSocket.CLOSED, 'disconnect stalled')
    await sleep(120)
    connect(c)
    await until(() => !!c.view, 'resume failed')
    reconnects++
  }
  function act(c: Client, now: number) {
    if (c.i < traders || now < c.readyAt) return
    c.readyAt = now + 320 + (c.i % 8) * 15
    const v = c.view!,
      b = v.me
    if (!b.hp) return send(c, { type: 'revive' })
    if (b.zone !== c.zone) return send(c, { type: 'travel', zone: c.zone })
    const step = c.actions++
    const siege = c.zone === 17
    const enemy = siege ? clients[traders + ((c.i - traders + 8) % 16)] : undefined
    const target = enemy
      ? v.players.find((p) => p.id === enemy.id && p.hp > 0)
      : v.mobs[(c.i + Math.floor(step / 16)) % v.mobs.length]
    if (step % 5 === 0 || !target) {
      const seq = ++c.seq
      movements++
      c.pending.set(seq, now)
      send(c, {
        type: 'move',
        seq,
        x: Math.sin(step * 0.12 + c.i) * 7,
        z: siege ? 0 : Math.cos(step * 0.14) * 6,
      })
    } else if (step % 11 === 2 && b.mp > 5) send(c, { type: 'skill', index: 0, id: target.id, pvp: siege })
    else send(c, { type: 'attack', id: target.id, pvp: siege })
  }
  async function open() {
    service = await run(0, path)
    clients.forEach(connect)
    await until(() => clients.every((c) => !!c.view), 'initial snapshots missing')
    verifyGroups()
    verifyWallets()
  }
  async function close() {
    for (const c of clients) {
      c.expectedClose = true
      c.socket?.terminate()
    }
    await service?.close()
    service = undefined
  }
  try {
    await open()
    const start = performance.now()
    let nextTrade = 0,
      nextReconnect = 3000,
      nextReport = 30000
    clients.forEach((c) => (c.readyAt = start + c.i * 6))
    measuring = true
    console.log(JSON.stringify({ clients: count, seconds, groups, started: new Date().toISOString() }))
    while (performance.now() - start < seconds * 1000) {
      if (errors) throw Error(firstError)
      const now = performance.now(),
        elapsed = now - start
      for (const c of clients) act(c, now)
      if (elapsed >= nextTrade) {
        await Promise.all([trade(0), trade(2)])
        verifyWallets()
        nextTrade += 4000
      }
      if (elapsed >= nextReconnect) {
        await reconnect(clients[traders + ((reconnects * 13) % (count - traders))])
        verifyGroups()
        nextReconnect += 8000
      }
      if (elapsed >= nextReport) {
        console.log(
          JSON.stringify({
            seconds: Math.round(elapsed / 1000),
            frames,
            accepted,
            reconnects,
            errors,
            peakMB: peakMB(),
          }),
        )
        nextReport += 30000
      }
      await sleep(30)
    }
    await until(() => clients.every((c) => !c.pending.size), 'pending movement acknowledgements')
    measuring = false
    const elapsed = performance.now() - start
    const cpu = process.cpuUsage(before)
    const siege = clients.slice(traders, firstHunter),
      hunters = clients.slice(firstHunter)
    const swings = (list: Client[]) => list.reduce((sum, c) => sum + c.swings, 0)
    const summary = {
      clients: count,
      seconds: +(elapsed / 1000).toFixed(2),
      frames,
      framesPerClientSecond: +(((frames / count) * 1000) / elapsed).toFixed(2),
      minFrames: Math.min(...clients.map((c) => c.frames)),
      frameBytes: Math.round(bytes / frames),
      gapMs: times(gaps),
      movementAckMs: times(acks),
      siegeSwings: swings(siege),
      hunterSwings: swings(hunters),
      huntersWithXp: hunters.filter((c) => c.view!.me.level > 10 || c.view!.me.xp > 0).length,
      trades: accepted,
      duplicateAccepts: accepted,
      reconnects,
      errors,
      cpuPercent: +((cpu.system + cpu.user) / elapsed / 10).toFixed(2),
      peakMB: peakMB(),
    }
    assert.equal(acks.length, movements)
    assert(summary.siegeSwings > 0 && summary.hunterSwings > 0 && summary.huntersWithXp > 0)
    assert(accepted >= 2 && reconnects > 0)
    assert(siege.every((c) => !c.view?.me.crime))
    verifyGroups()
    verifyWallets()
    await close()
    await open()
    assert.equal(errors, 0, firstError)
    console.log(JSON.stringify({ ...summary, groupsAfterRestart: groups, walletsAfterRestart: traders }))
  } finally {
    await close()
  }
}
const tmp = mkdtempSync(join(tmpdir(), 'wodm-endurance-'))
try {
  await endurance(join(tmp, 'trial.db'))
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
