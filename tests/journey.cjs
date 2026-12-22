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
    p.setDefaultTimeout(70000)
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
    await shot('first-reward')
    await button(/빈 명찰/, panel).click()
    await button('옛 이름을 되돌린다', panel).click()
    await panel.filter({ hasText: '폐관 방송' }).waitFor()
    await close()
    await p.locator('.tag.npc').filter({ hasText: '하늘소' }).click()
    await button(/복원한 글 읽기/, panel).click()
    await panel.filter({ hasText: '여울' }).waitFor()
    await shot('bbs')
    await button('다음 장', panel).click()
    await panel.filter({ hasText: '인두에 새긴 번호' }).waitFor()
    await close()
    for (const [width, height] of [
      [320, 568],
      [360, 740],
      [430, 932],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForFunction(() => document.querySelector('.game canvas').clientWidth === innerWidth)
      await p.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
      const card = await objective.boundingBox()
      const name = await p.locator('.tag.npc').filter({ hasText: '하늘소' }).boundingBox()
      assert.ok(card.y + card.height < name.y, 'Keep the resident name readable at ' + width + 'px')
    }
    await shot('town-phone')
    await button('주민 찾기').first().click()
    await button(/피시키드/, panel).click()
    await shot('talk-phone')
    await button(/무기 강화/, panel)
      .first()
      .click()
    await button(/안전 강화|강화하기/, panel)
      .first()
      .click()
    await panel.filter({ hasText: /무기 \+1|장검 \+1/ }).waitFor()
    await close()
    await button('주민 찾기').first().click()
    await button(/Ospaggi/, panel).click()
    await button(/물약 구매/, panel).click()
    await button(/한 병 구매/, panel).click()
    await panel.filter({ hasText: /9병/ }).waitFor()
    await close()
    await button('전체 메뉴').click()
    await shot('menu-phone')
    await button('삭제국 재판', panel).first().click()
    await panel.filter({ hasText: '재판' }).waitFor()
    await close()
    await button('주민 찾기').first().click()
    await button(/하츠야/, panel).click()
    await p.locator('.boundary').click({ timeout: 180000 })
    await panel.filter({ hasText: '호위 계약 보기' }).waitFor()
    await button('호위 계약 보기', panel).click()
    await panel.filter({ hasText: '호위' }).waitFor()
    await close()
    await p.reload()
    await p.locator('.tag.npc').first().waitFor()
    assert.ok(!(await objective.innerText()).includes('부팅등'))
    assert.deepEqual(errors, [])
    console.log('First exhibition, dialogue branch, progression, touch-size services and save verified')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
