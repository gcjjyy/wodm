const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
fs.mkdirSync('artifacts', { recursive: true })
;(async () => {
  const browser = await chromium.launch({
    headless: false,
    executablePath: process.env.CHROME_BIN,
    args: [
      '--no-sandbox',
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=gl',
      '--ignore-gpu-blocklist',
      '--disable-vulkan',
      '--disable-dev-shm-usage',
    ],
  })
  try {
    const p = await browser.newPage({ viewport: { width: 860, height: 670 } })
    p.on('pageerror', (e) => {
      console.error(e)
      process.exitCode = 1
    })
    await p.addInitScript(() => {
      const prop = Object.getOwnPropertyDescriptor(WebSocket.prototype, 'onmessage')
      Object.defineProperty(WebSocket.prototype, 'onmessage', {
        ...prop,
        set(fn) {
          prop.set.call(this, (e) =>
            setTimeout(() => {
              window.snap = JSON.parse(e.data)
              fn.call(this, e)
            }, 240),
          )
        },
      })
    })
    await p.goto(process.env.TEST_ORIGIN || 'http://127.0.0.1:8824/')
    await require('./sign-in.cjs')(p)
    await p.locator('input[name=name]').fill('지연' + String(Date.now()).slice(-7))
    await p.getByRole('button', { name: '박물관 입장' }).click()
    await p.waitForSelector('.tag.npc')
    await p.waitForTimeout(1000)
    const results = await p.evaluate(async () => {
      const out = []
      const delay = (ms) => new Promise((ok) => setTimeout(ok, ms))
      for (const k of ['d', 'a', 'd', 'a']) {
        const el = document.querySelector('.tag.npc'),
          origin = el.style.transform,
          x = window.snap.me.x
        const t = performance.now()
        const result = await new Promise((resolve) => {
          const observer = new MutationObserver(() => {
            if (el.style.transform !== origin) {
              observer.disconnect()
              resolve({ delay: Math.round(performance.now() - t), beforeServer: window.snap.me.x === x })
            }
          })
          observer.observe(el, { attributeFilter: ['style'] })
          window.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: 'Key' + k.toUpperCase() }))
          setTimeout(() => resolve({ delay: 4000, beforeServer: false }), 4000)
        })
        window.dispatchEvent(new KeyboardEvent('keyup', { key: k, code: 'Key' + k.toUpperCase() }))
        out.push(result)
        await delay(1400)
      }
      return out
    })
    console.log('240ms added inbound delay. First change in projected NPC position', results)
    if (process.env.BASELINE) return
    assert.ok(results.filter((x) => x.beforeServer).length >= 3)
    const pos = () =>
      p.evaluate(() => ({ ...window.snap.me, label: document.querySelector('.tag.npc').style.transform }))
    const before = await pos()
    await p.mouse.move(290, 385)
    await p.mouse.down({ button: 'right' })
    await p.mouse.move(480, 315, { steps: 4 })
    await p.mouse.up({ button: 'right' })
    await p.waitForTimeout(550)
    const after = await pos()
    assert.notEqual(after.label, before.label)
    assert.equal(after.x, before.x)
    assert.equal(after.z, before.z)
    await p.screenshot({ path: 'artifacts/orbit.png' })
    await p.keyboard.press('Home')
    await p.waitForTimeout(650)
    await p.mouse.move(262, 388)
    await p.mouse.down()
    await p.mouse.move(366, 316, { steps: 4 })
    await p.mouse.up()
    await p.waitForTimeout(700)
    const pan = await pos()
    assert.notEqual(pan.label, before.label)
    assert.equal(pan.x, before.x)
    assert.equal(pan.z, before.z)
    await p.keyboard.press('Home')
    await p.waitForTimeout(700)
    assert.equal((await pos()).label, before.label)
    console.log('drag, rotate, reset verified')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
