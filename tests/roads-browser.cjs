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
    p.setDefaultTimeout(14000)
    await p.goto('http://127.0.0.1:8824/')
    await require('./sign-in.cjs')(p)
    const button = (name, root = p) => root.getByRole('button', { name })
    const panel = p.locator('.window')
    const close = () => button('닫기', panel).first().click()
    await p.locator('input[name=name]').fill('길잡이' + String(Date.now()).slice(-6))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    await p.keyboard.press('m')
    await shot('journey-map')
    await panel.locator('.routeList button').first().click()
    await p.locator('.roadCross').waitFor()
    await shot('journey-road')
    await p.keyboard.press('e')
    await button('통로 건너기').click()
    await p.locator('.zone').filter({ hasText: '부팅 정원' }).waitFor()
    await p.keyboard.press('n')
    await panel.getByText(/철벽 수리/).waitFor()
    await shot('journey-mastery')
    await close()
    await p.keyboard.press('r')
    await p.locator('.zone').filter({ hasText: '중앙홀' }).waitFor()
    await p.keyboard.press('m')
    await panel.locator('.routeList summary').click()
    await panel.locator('.routeList details button').first().click()
    await button('60 Cr 지불하고 전송').click()
    await p.locator('.zone').filter({ hasText: '부팅 정원' }).waitFor()
    assert.deepEqual(errors, [])
    console.log('road, gate, assignment and paid transit passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
