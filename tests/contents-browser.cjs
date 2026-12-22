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
    await button('얼굴 · 옷 꾸미기').click()
    await p.locator('.lookGrid select').nth(1).selectOption('2')
    await p.locator('.lookGrid select').nth(4).selectOption('1')
    await shot('new-look')
    await button('꾸미기 닫기').click()
    await p.locator('input[name=name]').fill('첫밤' + String(Date.now()).slice(-7))
    await button('박물관 입장').click()
    await p.locator('.tag.npc').first().waitFor()
    if (process.env.WODM_ALL_BOSSES === '1') {
      const { moves } = await import('../shared/field.ts')
      const { areas } = await import('../shared/expedition.ts')
      for (let i = 0; i < areas.length; i++) {
        if (i === 6) await p.setViewportSize({ width: 390, height: 844 })
        await p.keyboard.press('n')
        await button('보스 연습', panel).click()
        await p.locator('.fieldBoss button').nth(i).click()
        await p.locator('.fieldAlert').filter({ hasText: moves[i][1] }).waitFor()
        await p.locator('.tag').filter({ hasText: areas[i].boss }).first().waitFor()
        await shot('boss-' + (i + 1))
        console.log(areas[i].boss, moves[i][1])
        await p.keyboard.press('r')
        await p.locator('.tag.npc').first().waitFor()
      }
      assert.deepEqual(errors, [])
      return
    }
    await p.keyboard.press('n')
    await panel.getByText('수장원 훈련실').waitFor()
    await shot('field-growth')
    await button('외형', panel).click()
    await button('주홍', panel).click()
    await p.locator('button[aria-pressed=true]').filter({ hasText: '주홍' }).waitFor()
    await button('보스 연습', panel).click()
    await shot('field-bosses')
    await p.locator('.fieldBoss button').first().click()
    await p.locator('.fieldAlert').waitFor()
    assert.equal(await p.locator('.tag.npc').count(), 0)
    await shot('field-battle')
    await p.locator('.fieldStop').click()
    await p.locator('.tag.npc').first().waitFor()
    for (const [key, title, file] of [
      ['u', '장비 공방', 'loadout'],
      ['l', '야간 박물관 달력', 'season'],
    ]) {
      await p.keyboard.press(key)
      await panel.getByText(title, { exact: true }).waitFor()
      await shot(file)
      await close()
    }
    await p.keyboard.press('Slash')
    const prompt = p.locator('.dos-terminal input').first()
    await prompt.fill('MAP 사슬 늪')
    await prompt.press('Enter')
    await panel
      .getByText(/사슬 늪/)
      .first()
      .waitFor()
    await shot('dos')
    await p.keyboard.press('Escape')
    for (const [menu, title, file] of [
      ['마물 도감', '지역 사냥 도감', 'bestiary'],
      ['길드 창고 · 우편', '길드 창고', 'vault'],
    ]) {
      await button('전체 메뉴').click()
      await button(menu, panel).click()
      await panel.getByText(title, { exact: true }).first().waitFor()
      await shot(file)
      await close()
    }
    await p.setViewportSize({ width: 360, height: 740 })
    await button('전체 메뉴').click()
    await shot('menu-mobile')
    await button('모집 게시판', panel).click()
    await panel.getByText('수장원 게시판').waitFor()
    await shot('board-mobile')
    await close()
    await p.keyboard.press('n')
    await shot('field-mobile')
    await button('구조·귀환', panel).click()
    await button('중앙홀에서 키트 구매', panel).click()
    await panel.getByText(/구조 키트 · 2개/).waitFor()
    await close()
    await p.reload()
    await p.locator('.tag.npc').first().waitFor()
    await p.keyboard.press('n')
    await button('외형', panel).click()
    await p.locator('button[aria-pressed=true]').filter({ hasText: '주홍' }).waitFor()
    await close()
    await p.keyboard.press('h')
    await p.getByLabel('고대비 표시').check()
    await p.getByLabel('전투 섬광 줄이기').check()
    await p.getByLabel('창과 대화 글자 크기').selectOption('160')
    await shot('mobile-reading')
    await close()
    await p.reload()
    await p.locator('.game.contrast.largePrint.calm').waitFor()
    assert.deepEqual(errors, [])
    console.log('Training, solo telegraph, equipment, calendar, board, supplies and dye persistence verified')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
