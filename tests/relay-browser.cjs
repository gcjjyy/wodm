const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const dir = process.env.ARTIFACTS || 'artifacts'
fs.mkdirSync(dir, { recursive: true })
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
    const p = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    const shot = async (name) => {
      await p.waitForTimeout(350)
      await p.screenshot({ path: dir + '/' + name + '.png' })
    }
    p.setDefaultTimeout(150000)
    await p.goto('http://127.0.0.1:8824/')
    await require('./sign-in.cjs')(p)
    const button = (name, root = p) => root.getByRole('button', { name })
    const panel = p.locator('.window')
    const close = () => button('닫기', panel).first().click()
    await p.locator('input[name=name]').fill('길잡이' + String(Date.now()).slice(-6))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    await p.locator('.zone').tap()
    await button('대륙 지도').tap()
    await button(/부팅 정원/, panel.locator('.landGrid')).tap()
    await p.evaluate(() => {
      const stamps = (window.frames14 = [])
      requestAnimationFrame(function tick(t) {
        stamps.push(t)
        if (stamps.length < 1800) requestAnimationFrame(tick)
      })
    })
    await button(/까지 자동 이동/).tap()
    await p.locator('.zone').filter({ hasText: '부팅 정원' }).waitFor()
    await p.locator('.zone').tap()
    await panel.locator('.atlasList button').filter({ hasText: '새싹 우물' }).tap()
    await p.locator('.atlasGo').tap()
    await button(/기록 복원 ·/).waitFor()
    await shot('relay-before')
    await button(/기록 복원 ·/).tap()
    await p.locator('.relayJournal strong').filter({ hasText: 'A_______.BAT' }).waitFor()
    await shot('relay-after')
    await close()
    await shot('relay-site')
    const result = await p.evaluate(() => {
      const canvas = document.querySelector('.scene canvas')
      const gl = canvas.getContext('webgl2')
      const info = gl.getExtension('WEBGL_debug_renderer_info')
      const d = window.frames14
        .slice(1)
        .map((t, i) => t - window.frames14[i])
        .sort((a, b) => a - b)
      return {
        renderer: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
        ratio: canvas.width / canvas.clientWidth,
        frames: d.length,
        medianMs: d[Math.floor(d.length * 0.5)],
        p95Ms: d[Math.floor(d.length * 0.95)],
        heapMB: Math.round(performance.memory.usedJSHeapSize / 1048576),
      }
    })
    assert.deepEqual(errors, [])
    console.log('touch relay discovery, path, file and reward UI passed', result)
  } finally {
    await browser.close()
  }
})()
