import { SnapshotStream } from '../shared/stream.js'
import { createServer, type IncomingMessage } from 'node:http'
import { readOps, backupDaily } from './ops.js'
import { resolve, extname, sep, dirname, basename } from 'node:path'
import { createReadStream, statSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { WebSocketServer, WebSocket } from 'ws'
import { Accounts, validCommand } from './accounts.js'
import { World } from './world.js'

const root = process.env.WODM_DIST
  ? resolve(process.env.WODM_DIST)
  : fileURLToPath(new URL('../dist', import.meta.url))
const types: Record<string, string> = {
  '.js': 'text/javascript',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
}
function token(req: IncomingMessage) {
  return /\bwodm=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1] || ''
}
function sessionId(req: IncomingMessage) {
  return /(?:^|;\s*)wodm_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1] || ''
}
function local(req: IncomingMessage) {
  return /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || '')
}
function trusted(req: IncomingMessage) {
  return req.headers.origin === (local(req) ? 'http://' + req.headers.host : 'https://wodm.gcjjyy.dev')
}
export async function run(port: number, path: string) {
  const db = new Accounts(path),
    sim = new World(db.load())
  const dir = path !== ':memory:' && basename(path) === 'world.db' ? dirname(path) : undefined
  const updateOps = () => {
    if (dir) sim.desk.ops = readOps(dir)
  }
  updateOps()
  sim.tick(Date.now())
  const streams = new WeakMap<WebSocket, SnapshotStream>()
  const sockets = new Map<string, WebSocket>()
  const store = () => db.save(sim.save())
  const rates = new Map<string, number>()
  const limited = (key: string, max: number) => {
    const n = (rates.get(key) ?? 0) + 1
    rates.set(key, n)
    return n > max
  }
  let hashing = 0
  const active = new WeakMap<WebSocket, string>()
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Cache-Control', 'no-store')
    function send(code: number, data: unknown) {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    function setSession(t: string) {
      res.setHeader(
        'Set-Cookie',
        'wodm_session=' +
          t +
          '; HttpOnly; Path=/; SameSite=Strict; Max-Age=' +
          (t ? 2592000 : 0) +
          (local(req) ? '' : '; Secure'),
      )
    }
    try {
      const url = new URL(req.url || '/', 'http://localhost')
      if (url.pathname === '/api/health') return send(200, { status: 'ok', online: sockets.size })
      const recovery = url.pathname === '/api/recovery'
      const auth = ['/api/login', '/api/register'].includes(url.pathname)
      const logout = url.pathname === '/api/logout',
        remove = url.pathname === '/api/delete'
      if (url.pathname === '/api/roster' || recovery || auth || logout || remove) {
        const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress)
        if (limited('api:' + ip, 100)) return send(429, { error: '잠시 후 다시 시도하세요.' })
        const sid = sessionId(req)
        const member = db.session(sid)
        const t = member?.owner || ''
        if (url.pathname === '/api/roster' && req.method === 'GET') {
          if (!member)
            return send(200, {
              username: null,
              legacyCount: db.legacy(token(req)) ? db.list(token(req)).length : 0,
              online: sockets.size,
            })
          return send(200, {
            username: member.username,
            heroes: db.list(t).map((h) => ({ ...h, ...sim.progress(h.id) })),
            online: sockets.size,
          })
        }
        if (
          req.method !== 'POST' ||
          !trusted(req) ||
          (!auth && !logout && !member) ||
          req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json'
        )
          return send(403, { error: '브라우저 쿠키를 허용한 뒤 새로고침하세요.' })
        if (auth && limited('auth:' + ip, 30)) return send(429, { error: '1분 후 다시 시도하세요.' })
        if (recovery) {
          if (url.search) return send(400, { error: '요청 형식이 올바르지 않습니다.' })
          if (limited('recovery:' + ip, 24) || limited('session:' + t, 6))
            return send(429, { error: '복구 요청이 많습니다. 1분 후 다시 시도하세요.' })
        }
        const chunks: Buffer[] = []
        let size = 0
        for await (const chunk of req) {
          size += chunk.length
          if (size > 2048) return send(413, {})
          chunks.push(chunk)
        }
        const body = JSON.parse(Buffer.concat(chunks).toString())
        if (logout) {
          db.logout(sid)
          for (const socket of sockets.values()) if (active.get(socket) === sid) socket.close(4002, 'logout')
          setSession('')
          return send(200, { ok: true })
        }
        if (auth) {
          if (member) return send(409, { error: '이미 로그인되어 있습니다. 새로고침하세요.' })
          if (hashing >= 3) return send(429, { error: '잠시 후 다시 시도하세요.' })
          hashing++
          try {
            const register = url.pathname === '/api/register'
            const result = await db.authenticate(register, token(req), body)
            if (!result.owner) return send(register ? 400 : 401, { error: result.error })
            setSession(db.issueSession(result.owner))
            return send(register ? 201 : 200, { ok: true })
          } finally {
            hashing--
          }
        }
        if (db.session(sid)?.owner !== t) return send(403, { error: '다시 로그인하세요.' })
        if (remove) {
          const hero = db.list(t).find((h) => h.id === body?.id && h.name === body.name)
          if (!hero) return send(400, { error: '캐릭터 이름을 확인하세요.' })
          if (sockets.has(hero.id)) return send(409, { error: '접속 중인 캐릭터는 삭제할 수 없습니다.' })
          const error = sim.removeHero(hero.id, (snapshot) => db.remove(t, hero.id, snapshot))
          return error ? send(409, { error }) : send(200, { ok: true })
        }
        if (recovery) {
          const result = db.recover(t, body, (id) => sockets.has(id))
          if (result.status !== 200) return send(result.status, { error: result.error })
          if ('code' in result) return send(200, { code: result.code })
          setSession(db.issueSession(result.token))
          return send(200, { restored: true })
        }
        try {
          return send(201, db.create(t, body))
        } catch (e) {
          return send(400, { error: (e as Error).message })
        }
      }
      const file = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
      const type = types[extname(file)]
      if (
        !type ||
        !file.startsWith(root + sep) ||
        !['GET', 'HEAD'].includes(req.method || '') ||
        !statSync(file, { throwIfNoEntry: false })?.isFile()
      )
        return send(404, {})
      if (url.pathname.startsWith('/assets/'))
        res.setHeader('Cache-Control', 'public,max-age=31536000,immutable')
      else if (type === 'image/png') res.setHeader('Cache-Control', 'public,max-age=86400')
      res.setHeader('Content-Type', type)
      createReadStream(file)
        .on('error', () => res.destroy())
        .pipe(res)
    } catch {
      if (!res.headersSent) send(400, { error: '요청 형식이 올바르지 않습니다.' })
    }
  })
  const ws = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false })
  server.on('upgrade', (req, sock, head) => {
    const refuse = () => sock.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    let url: URL
    try {
      url = new URL(req.url || '/', 'http://localhost')
    } catch {
      return refuse()
    }
    if (url.pathname !== '/ws' || !trusted(req)) return refuse()
    const sid = sessionId(req),
      member = db.session(sid)
    if (!member) return refuse()
    const roster = db.list(member.owner)
    const hero = roster.find((h) => h.id === url.searchParams.get('id'))
    if (!hero) return refuse()
    ws.handleUpgrade(req, sock, head, (client) => {
      if (url.searchParams.get('stream') === '2') streams.set(client, new SnapshotStream())
      active.set(client, sid)
      const id = hero.id
      const previous = sockets.get(id)
      sockets.set(id, client)
      if (previous) {
        sim.resetSpeech(id)
        previous.close(4001, 'replaced')
      }
      // Preserve the initial roster key across slot deletion and transfers.
      else sim.join(id, hero.name, hero.race, hero.job, db.anchor(member.owner), hero.look)
      let budget = 40,
        at = Date.now(),
        pong = at
      client.on('pong', () => {
        pong = Date.now()
      })
      const ping = setInterval(() => {
        if (Date.now() - pong > 45000) client.terminate()
        else if (!db.session(sid)) client.close(4002, 'expired')
        else client.ping()
      }, 20000)
      client.on('error', () => client.terminate())
      client.on('close', () => {
        clearInterval(ping)
        if (sockets.get(id) === client) {
          sockets.delete(id)
          sim.leave(id)
          store()
        }
      })
      client.on('message', (buf, binary) => {
        if (client.readyState !== WebSocket.OPEN || binary || sockets.get(id) !== client) return
        const now = Date.now()
        budget = Math.min(40, budget + (now - at) * 0.025)
        at = now
        if (budget < 1) return
        budget--
        let c
        try {
          c = JSON.parse(buf.toString())
        } catch {
          return
        }
        if (!validCommand(c)) return
        sim.act(id, c)
        if (c.type === 'move' || c.type === 'drive' || c.type === 'stop' || c.type === 'release')
          pendingInput.add(client)
        if (
          (c.type === 'social' && c.op !== 'chat' && c.op !== 'rally') ||
          [
            'keys',
            'season',
            'gear',
            'field',
            'vault',
            'escort',
            'trial',
            'vote',
            'market',
            'boot',
            'forge',
            'repair',
            'quest',
            'mail',
            'talk',
            'buy',
            'enhance',
            'pickup',
            'deliver',
            'accept',
            'exhibit',
            'potion',
            'trait',
            'revive',
          ].includes(c.type)
        )
          store()
      })
    })
  })
  const pendingInput = new WeakSet<WebSocket>()
  const clear = setInterval(() => rates.clear(), 60000)
  let frame = 0
  const loop = setInterval(() => {
    sim.tick(Date.now())
    frame++
    if (frame % 20 === 0) updateOps()
    // Acknowledge movement at the first simulated frame; idle sockets stay at 10 Hz.
    for (const [id, s] of sockets) {
      if (frame % 2 !== 0 && !pendingInput.has(s)) continue
      if (s.readyState === WebSocket.OPEN && s.bufferedAmount < 65536) {
        pendingInput.delete(s)
        const v = sim.view(id)
        s.send(streams.get(s)?.encode(v) ?? JSON.stringify(v))
      }
    }
    if (frame % 40 === 0 && sockets.size) store()
  }, 50)
  await new Promise<void>((ok, fail) => {
    server.once('error', fail)
    server.listen(port, '127.0.0.1', ok)
  })
  const daily = () => {
    if (dir) void backupDaily(dir).catch((error) => console.error('일일 백업 실패', error))
  }
  const dailyTimer = setInterval(daily, 3600000)
  daily()
  const addr = server.address() as { port: number }
  return {
    url: 'http://127.0.0.1:' + addr.port,
    async close() {
      clearInterval(dailyTimer)
      clearInterval(clear)
      clearInterval(loop)
      for (const [id, s] of sockets) {
        s.terminate()
        sim.leave(id)
      }
      sockets.clear()
      store()
      ws.close()
      db.close()
      await new Promise<void>((ok) => {
        server.close(() => ok())
        server.closeAllConnections()
      })
    },
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.env.WODM_DATA || './data')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const server = await run(Number(process.env.PORT || 8823), dir + '/world.db')
  console.log('WODM • ' + server.url)
  let closing = false
  const stop = async () => {
    if (!closing) {
      closing = true
      await server.close()
      process.exit(0)
    }
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}
