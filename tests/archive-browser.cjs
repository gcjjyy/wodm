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
    await p.keyboard.press('u')
    await panel.locator('nav').getByRole('button', { name: '복원', exact: true }).click()
    await panel.getByText('AUTOEXEC.BAT').waitFor()
    await panel.locator('.archiveParts button').last().click()
    await panel.getByText('첫 기동 장갑', { exact: true }).waitFor()
    await shot('archive-set')
    await panel.locator('select').selectOption('7')
    await panel.getByText('영구 보존 장갑', { exact: true }).waitFor()
    await p.setViewportSize({ width: 390, height: 844 })
    await shot('archive-mobile')
    assert.ok(await panel.locator('.gearContent').evaluate((e) => e.scrollWidth <= e.clientWidth + 1))
    await close()
    await p.keyboard.press('n')
    await panel.locator('.fieldTabs button').last().click()
    await panel.getByText('복구 일지 8편', { exact: true }).waitFor()
    await shot('archive-title')
    assert.deepEqual(errors, [])
    console.log('archive panel selection and mobile width passed')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
