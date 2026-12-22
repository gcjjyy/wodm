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
    await p.locator('input[name=name]').fill('첫밤' + String(Date.now()).slice(-7))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    await shot('welcome')
    if (!(await p.locator('.tag.npc').filter({ hasText: '대화' }).count())) {
      await p.locator('.tag.npc').filter({ hasText: '하늘소' }).click()
      console.log('Old NPC options:', await panel.innerText())
      await close()
    }
    const objective = p.locator('.objective')
    const action = async (label) => {
      await objective.filter({ hasText: label }).waitFor()
      await objective.click()
    }
    await action('하늘소와 대화')
    await shot('dialogue')
    await button(/부팅등이/, panel).click()
    await p.locator('.dialogue').filter({ hasText: 'A:' }).waitFor()
    await button(/부팅 정원으로/, panel).click()
    await p.locator('.zone').filter({ hasText: '부팅 정원' }).waitFor()
    await shot('first-hunt')
    for (let n = 1; n <= 3; n++) {
      await action('공격')
      await objective.filter({ hasText: n + '/3' }).waitFor({ timeout: 22000 })
    }
    await action('중앙홀')
    await action('하늘소')
    await button('부팅등 전시하기', panel).click()
    await panel.filter({ hasText: '전시 완료' }).waitFor()
    await button(/미발송 편지/, panel).click()
    await button(/의뢰 수락/, panel).click()
    await button(/부팅 정원 출발/, panel).click()
    for (let n = 1; n <= 2; n++) {
      await action('가까운 적 공격')
      await objective.filter({ hasText: n + '/2' }).waitFor({ timeout: 25000 })
    }
    await action('기록 판독')
    await button('INBOX', panel).click()
    await panel.getByText(/기록 불일치/).waitFor()
    await shot('outbox-decode')
    await button('OUTBOX', panel).click()
    await button(/하늘소 만나기/, panel).click()
    await button(/미발송 편지/, panel).click()
    await button(/보고하고 보상/, panel).click()
    await panel
      .getByText(/인두 끝의/)
      .first()
      .waitFor()
    await p.setViewportSize({ width: 390, height: 844 })
    await panel.locator('.archiveTabs button').first().click()
    await shot('outbox-phone')
    await close()
    await button('전체 메뉴').click()
    await button('성채전', panel).click()
    await panel.locator('.leagueTable summary').click()
    await shot('weekly-table')
    assert.deepEqual(errors, [])
    console.log('outbox hunt, decode, report, replay, league UI verified')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
