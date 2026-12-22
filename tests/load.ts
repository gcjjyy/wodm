import { readFrame } from '../shared/stream.js'
/**
 * Local, disposable 10 v 10 siege smoke. Run with node_modules/.bin/tsx tests/load.ts
 * in the repository root. Server and WS clients share this Node process.
 * Timing includes the server's snapshot cadence, not browser rendering or WAN latency.
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { WebSocket } from 'ws'
import { run } from '../server/index.js'
import { Accounts } from '../server/accounts.js'
import { gainXp } from '../server/simActors.js'
import { World } from '../server/world.js'
import type { Cmd, View } from '../shared/protocol.js'

const teamSize = Number(process.env.TEAM_SIZE || 10)
assert(teamSize >= 2 && teamSize <= 24 && Number.isInteger(teamSize))
const population = teamSize * 2
const duration = 12_000

import { DatabaseSync as SeedDB } from 'node:sqlite'
function seed(path: string) {
  const db = new Accounts(path),
    members = new SeedDB(path)
  try {
    const world = new World()
    world.tick(Date.now())
    const roster = Array.from({ length: population }, (_, i) => {
      const token = db.createToken()
      members
        .prepare('INSERT INTO members VALUES(?,?,randomblob(16),randomblob(64))')
        .run(token, 'fixture' + i)
      const hero = db.create(token, { name: '시험기사' + i, race: 0, job: 0 })
      world.join(hero.id, hero.name, hero.race, hero.job)
      return { ...hero, token: db.issueSession(token) }
    })
    const snapshot = world.save()
    for (const p of snapshot.players) {
      gainXp(p.body, 1116)
      p.body.credits = 5000
    }
    const ready = new World(snapshot)
    for (const h of roster) ready.join(h.id, h.name, h.race, h.job)
    for (const start of [0, teamSize]) {
      const leader = roster[start].id
      ready.act(leader, { type: 'social', op: 'create', group: 'guild', name: start ? '청동단' : '황동단' })
      for (const h of roster.slice(start + 1, start + teamSize)) {
        ready.act(leader, { type: 'social', op: 'invite', group: 'guild', name: h.name })
        const invite = ready.view(h.id).social.invites[0]
        assert.ok(invite, 'guild invitation could not be created')
        ready.act(h.id, { type: 'social', op: 'accept', id: invite.id })
      }
      assert.equal(ready.view(leader).social.guild?.members.length, teamSize)
    }
    for (const h of roster) ready.leave(h.id)
    db.save(ready.save())
    return roster
  } finally {
    members.close()
    db.close()
  }
}

function stats(samples: number[]) {
  assert.ok(samples.length > 0, 'no timing samples')
  const sorted = Array.from(samples).sort((a, b) => a - b)
  const pct = (p: number) => Number(sorted[Math.ceil(sorted.length * p) - 1].toFixed(2))
  return { samples: samples.length, p50Ms: pct(0.5), p95Ms: pct(0.95), p99Ms: pct(0.99), maxMs: pct(1) }
}

async function smoke() {
  const dir = mkdtempSync(join(tmpdir(), 'wodm-siege-smoke-'))
  const path = join(dir, 'fixture.db')
  let service: Awaited<ReturnType<typeof run>> | undefined
  const sockets: WebSocket[] = []
  const failures: string[] = []
  const gaps: number[] = [],
    ackDelay: number[] = []
  let recording = false,
    closing = false
  try {
    const roster = seed(path)
    service = await run(0, path)
    const { url } = service
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/)
    const actors = roster.map((h, i) => {
      const ws = new WebSocket(url.replace('http:', 'ws:') + '/ws?stream=2&id=' + encodeURIComponent(h.id), {
        origin: url,
        headers: { cookie: 'wodm_session=' + h.token },
        handshakeTimeout: 5000,
      })
      sockets.push(ws)
      const a = {
        ws,
        i,
        latest: null as View | null,
        seq: 0,
        pending: new Map<number, number>(),
        last: 0,
        snapshots: 0,
        swings: 0,
        actions: 0,
      }
      const send = (cmd: Cmd) => ws.send(JSON.stringify(cmd))
      ws.once('open', () => send({ type: 'travel', zone: 17 }))
      ws.on('close', (code) => {
        if (!closing) failures.push('client ' + i + ' closed ' + code)
      })
      ws.on('error', (e) => failures.push('client ' + i + ' ' + e.message))
      ws.on('message', (data) => {
        const at = performance.now()
        let v: View
        try {
          v = readFrame(a.latest ?? undefined, data.toString())
        } catch {
          failures.push('bad snapshot')
          return
        }
        if (v.me.id !== h.id) failures.push('snapshot ownership mismatch')
        if (recording) {
          a.snapshots++
          if (a.last) gaps.push(at - a.last)
          a.last = at
          if (v.me.attackAt && v.me.attackAt !== a.latest?.me.attackAt) a.swings++
          if (v.me.zone !== 17 || v.social.siege.teams.length < 2 || v.players.length !== population)
            failures.push('siege participant lost')
        }
        // ack is cumulative. Measure the first observed authoritative snapshot
        // covering each command, even if multiple inputs shared one snapshot.
        for (const [seq, sent] of a.pending) {
          if (seq > (v.me.ack ?? 0)) break
          ackDelay.push(at - sent)
          a.pending.delete(seq)
        }
        a.latest = v
      })
      return { a, send }
    })
    async function waitFor(condition: () => boolean, timeout: number, description: string) {
      const until = performance.now() + timeout
      while (!condition()) {
        if (failures.length) throw Error(failures[0])
        if (performance.now() > until) throw Error(description)
        await delay(20)
      }
    }
    await waitFor(
      () =>
        actors.every(
          ({ a }) =>
            a.latest?.me.zone === 17 &&
            a.latest.players.length === population &&
            a.latest.social.siege.teams.length === 2,
        ),
      7000,
      'two guilds failed to assemble in zone 17',
    )
    actors[0].send({ type: 'social', op: 'rally', point: 2 })
    await waitFor(
      () => actors.slice(0, teamSize).every(({ a }) => a.latest?.social.rally?.point === 2),
      3000,
      'guild rally missing',
    )
    assert.ok(
      actors.slice(teamSize).every(({ a }) => !a.latest?.social.rally),
      'opponent saw a guild rally',
    )
    const start = performance.now()
    recording = true
    // Spread inputs across frames. Move into ten opposite pairs, then alternate
    // short steps with melee attacks rather than replacing the target every tick.
    const pulseMs = 173
    while (performance.now() - start < duration) {
      if (failures.length) throw Error(failures[0])
      for (const { a, send } of actors) {
        const elapsed = performance.now() - start
        if (elapsed < (a.actions + a.i / population) * pulseMs) continue
        const step = a.actions++
        const blue = a.i >= teamSize
        if (step >= 22 && step % 4 !== 0) {
          const opponent = roster[(a.i + teamSize) % population]
          send({ type: 'attack', id: opponent.id, pvp: true })
        } else {
          const seq = ++a.seq
          const lane = ((a.i % teamSize) - (teamSize - 1) / 2) * 0.55
          const x = lane + (blue ? 1.2 : 0) + (step % 8 < 4 ? 0.2 : -0.2)
          a.pending.set(seq, performance.now())
          send({ type: 'move', seq, x, z: blue ? 0.65 : -0.65 })
        }
      }
      await delay(8)
    }
    recording = false
    const elapsedMs = Math.round(performance.now() - start)
    await waitFor(() => actors.every(({ a }) => a.pending.size === 0), 2500, 'input acknowledgment timeout')
    const frames = actors.map(({ a }) => a.snapshots)
    const guilds = actors[0].a.latest!.social.siege.teams
    const summary = {
      clients: population,
      elapsedMs,
      guilds: guilds.map(({ name, score }) => ({ name, score })),
      snapshots: frames.reduce((sum, n) => sum + n, 0),
      minFramesPerClient: Math.min(...frames),
      combatSwings: actors.reduce((n, { a }) => n + a.swings, 0),
      snapshotGap: stats(gaps),
      inputToAck: stats(ackDelay),
    }
    console.log(JSON.stringify(summary, null, 2))
    assert.equal(failures.length, 0, failures[0])
    assert.equal(guilds.length, 2)
    assert.equal(
      ackDelay.length,
      actors.reduce((n, { a }) => n + a.seq, 0),
    )
    assert.ok(
      actors.every(({ a }) => a.swings > 0 && a.snapshots >= 2 && !a.latest?.me.crime),
      'combat or snapshot validation failed',
    )
  } finally {
    closing = true
    for (const ws of sockets) ws.terminate()
    try {
      await service?.close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}
await smoke()
