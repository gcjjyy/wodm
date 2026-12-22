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
    await p.goto('http://127.0.0.1:8825/')
    await require('./sign-in.cjs')(p)
    const button = (name, root = p) => root.getByRole('button', { name })
    const panel = p.locator('.window')
    const close = () => button('닫기', panel).first().click()
    await p.locator('input[name=name]').fill('길잡이' + String(Date.now()).slice(-6))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    await p.locator('.zone').tap()
    await button('대륙 지도').tap()
    await button(/최종 보존고/, panel.locator('.landGrid')).tap()
    await shot('continent-phone')
    await button(/까지 자동 이동/).tap()
    await p.locator('.zone').filter({ hasText: '부팅 정원' }).waitFor()
    await p.locator('.boundary').waitFor()
    await shot('frontier')
    assert.ok((await p.locator('.zone').innerText()).includes('부팅 정원'))
    await p.locator('.boundary').tap()
    await p.locator('.zone').filter({ hasText: '최종 보존고' }).waitFor()
    await shot('frontier-north')
    assert.deepEqual(errors, [])
    console.log('touch route with two legs, northern PvP boundary, confirmation and entry passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
