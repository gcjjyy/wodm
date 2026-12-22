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
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } })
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
    await p.evaluate(() => (window.originalCanvas = document.querySelector('.scene canvas')))
    const zone = (name) => p.locator('.zone').filter({ hasText: name }).waitFor()
    await p.keyboard.down('d')
    await p.locator('.roadCross').waitFor()
    await shot('field-edge')
    await zone('부팅 정원')
    await p.keyboard.up('d')
    await shot('field-cross')
    assert.ok(await p.evaluate(() => window.originalCanvas === document.querySelector('.scene canvas')))
    await p.keyboard.press('m')
    await button('대륙 지도').click()
    await button(/잔열 작업장/, panel.locator('.landGrid')).click()
    await shot('continent')
    await button(/까지 자동 이동/).click()
    await zone('잔열 작업장')
    await shot('field-next')
    assert.ok(await p.evaluate(() => window.originalCanvas === document.querySelector('.scene canvas')))
    await p.keyboard.press('r')
    await zone('중앙홀')
    assert.deepEqual(errors, [])
    console.log('continuous keyboard crossing, same canvas, map walking and return passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
