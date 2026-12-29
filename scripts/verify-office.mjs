import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const browser = await chromium.launch()
const build = process.argv[2] || 'dist/plugin'
const preview = build.endsWith('preview')
async function checkStationaryDesk(page, frame) {
  const seat = frame.locator('.employee[data-person="key-0"]')
  const furniture = () => seat.locator('use[href="#desk"], use[href="#chair"]').evaluateAll(parts =>
    parts.map(part => {
      const { x, y } = part.getBoundingClientRect()
      return [x, y]
    }))
  await seat.scrollIntoViewIfNeeded()
  const initial = await furniture()
  assert.equal(initial.length, 2)
  await seat.locator('.seated .head').hover()
  assert.equal(await seat.evaluate(el => el.matches(':hover')), true)
  assert.deepEqual(await furniture(), initial, 'hover must not lift furniture')
  await page.mouse.down()
  try {
    assert.deepEqual(await furniture(), initial, 'press must not shift furniture')
  } finally {
    await page.mouse.move(1, 1)
    await page.mouse.up()
  }
  await frame.locator('#searchInput').focus()
  await page.keyboard.press('Tab')
  await seat.focus()
  assert.equal(await seat.evaluate(el => el.matches(':focus-visible')), true)
  assert.deepEqual(await furniture(), initial, 'keyboard focus must not shift furniture')
}

async function checkSyncFeedback(page, frame) {
  const sync = frame.locator('#lastSync')
  const office = frame.locator('#office')
  const seats = office.locator('.employee')
  const refresh = frame.locator('#refresh')
  const before = await seats.count()
  await page.evaluate(() => { window.failRefresh = true })
  await refresh.click()
  await frame.locator('#live.stale').waitFor({ state: 'attached' })
  assert.match(await sync.textContent(), /显示上次数据|showing last data/)
  assert.equal(await office.getAttribute('aria-busy'), 'false')
  assert.equal(await seats.count(), before)
  await page.evaluate(() => { window.failRefresh = false })
  await refresh.click()
  await frame.locator('#live.connected').waitFor({ state: 'attached' })
  assert.match(await sync.textContent(), /上次同步|Last sync/)
  assert.equal(await frame.locator('#notice').textContent(), '')
}

async function checkRefresh(page, frame) {
  const get = selector => frame.locator(selector)
  const refresh = async change => {
    await page.evaluate(change)
    // Use the same refresh path while a modal makes the toolbar inert.
    await frame.evaluate(() => document.querySelector('#refresh').click())
    await frame.waitForFunction(() => !document.querySelector('#refresh').disabled)
  }
  const focused = () => frame.evaluate(() => document.activeElement.dataset.person || document.activeElement.id)
  await get('.employee[data-person="key-0"]').focus()
  await refresh(() => {
    window.rows[3].state = window.rows[4].state = 'idle'
    window.rows[1].title = 'Renamed'
  })
  assert.equal(await focused(), 'key-0')
  assert.equal(await get('#attentionCount').innerText(), '3')
  assert.equal(await get('.state-failed,.state-interrupted').count(), 2)
  await get('#searchInput').fill('Twin')
  await get('#searchInput').press('Enter')
  const twins = get('.employee')
  assert.equal(await twins.count(), 2)
  assert.equal(await focused(), await twins.first().getAttribute('data-person'))
  await get('.employee[data-person="key-99"]').focus()
  await refresh(() => { window.removed = window.rows.shift() })
  assert.equal(await focused(), 'key-99')
  assert.equal(await twins.count(), 1)
  await refresh(() => { window.rows.at(-1).title = 'Updated' })
  assert.equal(await twins.getAttribute('data-context'), 'Updated')
  assert.equal(await focused(), 'key-99')
  await refresh(() => { window.rows.at(-1).agentLabel = 'Other' })
  assert.equal(await twins.count(), 0)
  assert.equal(await focused(), 'statusFilter')
  assert.equal(await get('#searchInput').inputValue(), 'Twin')
  await get('#searchInput').fill('')
  await refresh(() => {
    window.rows.unshift(window.removed)
    Object.assign(window.rows.at(-1), { agentLabel: 'Twin', title: 'Title 99 <&>' })
  })
  await get('#viewMode').selectOption('teams')
  await get('.member').first().press('Enter')
  await refresh(() => { window.removedTeam = window.teams.shift() })
  await get('#teamFilter:focus').waitFor()
  await refresh(() => { window.teams.unshift(window.removedTeam) })
  await get('#viewMode').selectOption('conversations')
}

async function check(width, scheme, locale) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'no-preference' })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => {
    const file = new URL(route.request().url()).pathname.slice(1)
    if (!file) return route.fulfill({ contentType: 'text/html', body: '<style>*{margin:0;border:none}iframe{width:100vw;height:100vh}</style><iframe sandbox="allow-scripts" src="index.html#demo"></iframe>' })
    if (!['index.html', 'page.css', 'page.js'].includes(file)) return route.abort()
    return route.fulfill({ path: join(build, 'page', file) })
  })
  await page.addInitScript(({ scheme, locale }) => {
    if (window !== parent) return
    const teams = window.teams = ['East', 'West'].map(name => ({ id: name, name }))
    window.saved = { animations: false, favorites: ['key-0'], roster: { kind: 'office-seats', teams: teams.map(t => [t.id, [['1', 'Alex']]]) } }
    window.rows = Array.from({ length: 100 }, (_, i) => ({ id: `key-${i}`, taskId: i ? null : 'task',
      agentLabel: i === 0 || i === 99 ? 'Twin' : `Agent ${i}`, title: `Title ${i} <&>`, updatedAt: Date.now() - 180000 - i,
      state: ['running', 'starting', 'waiting', 'stopped', 'stopped'][i] || 'idle',
      lastTurn: i === 3 ? 'failed' : i === 4 ? 'interrupted' : null }))
    addEventListener('message', ({ data, source }) => {
      const send = (kind, extra) => source.postMessage({ antumiPluginPage: 'demo', kind, ...extra }, '*')
      if (data.kind === 'ready') send('init', { locale, state: window.saved, theme: { scheme, variables: scheme === 'dark' ? { '--text': '#eee', '--surface': '#252432', '--bg': '#16151d' } : {} } })
      if (data.kind === 'state') window.saved = data.value
      if (data.kind === 'subscribe') send('subscribed', { granted: data.events, refused: [] })
      if (data.kind === 'call') send('response', window.failRefresh ? { id: data.id, error: 'Simulated refresh failure' }
        : { id: data.id, result: { conversations: window.rows, teams, total: window.rows.length, generatedAt: Date.now() } })
    })
  }, { scheme, locale })
  await page.goto('https://office.invalid/')
  const frame = page.frames()[1]
  page.setDefaultTimeout(6000)
  const get = selector => frame.locator(selector)
  await get('.state-waiting .badge').waitFor()
  const count = async (selector, n) => assert.equal(await get(selector).count(), n, selector)
  const onlyRefresh = async () => assert.deepEqual(await get('button:not(.employee), [role="button"]').evaluateAll(elements => elements.map(el => el.id)), ['refresh'])
  await onlyRefresh()
  await count('.topbar .toolbar-actions :is(#viewMode, #animations, #refresh)', 3)
  await count('.topbar .toolbar-filters :is(#statusFilter, #teamFilter, #searchInput, #matchCount, #clock)', 5)
  await count('.summary .sync-meta #live', 1)
  await count('#refresh svg', 1)
  assert.ok(await get('.topbar').evaluate(bar => {
    const actions = bar.querySelector('.toolbar-actions').getBoundingClientRect()
    const filters = bar.querySelector('.toolbar-filters').getBoundingClientRect()
    const brand = bar.querySelector('.brand').getBoundingClientRect()
    return Math.abs(bar.getBoundingClientRect().right - actions.right) < 1 && brand.right <= actions.left
      && (filters.right <= actions.left || filters.top >= actions.bottom)
  }), 'right-aligned actions must not overlap the title or filters')
  assert.equal(await get('#matchCount').isVisible(), false)
  assert.ok(await get('.studio').first().evaluate(room => room.getBoundingClientRect().top < 230),
    'the floor should be visible without scrolling past a dashboard')
  assert.equal(await get('.topbar .toolbar-actions').evaluate(actions => {
    const boxes = [...actions.children].map(el => el.getBoundingClientRect())
    const centers = boxes.map(box => box.top + box.height / 2)
    return Math.max(...centers) - Math.min(...centers) < 1
  }), true, 'view, animation and refresh controls stay on the same row')
  await count('.employee', 100)
  assert.equal(await get('#attentionCount').innerText(), '3')
  assert.equal(await frame.evaluate(() => document.documentElement.scrollWidth), width)
  await page.screenshot({ path: `dist/${preview ? 'preview' : 'office'}-${width}.png` })
  await count('#outfitEditor', Number(preview))
  await count('.state-waiting .waving', 1)
  await count('[data-reaction]', 0)
  await count('.employee:last-child[data-person="key-99"] .scene', 0)
  if (preview) {
    await get('#scene').selectOption('forest')
    for (const [hour, period] of [[7, 'dawn'], [12, 'day'], [18, 'dusk'], [23, 'night']]) {
      await frame.evaluate(h => {
        Date.prototype.getHours = () => h
        document.dispatchEvent(new Event('visibilitychange'))
      }, hour)
      assert.equal(await get('body').getAttribute('data-period'), period)
    }
    await get('.snack').first().waitFor()
    await page.screenshot({ path: `dist/forest-${width}.png` })
  }
  await checkStationaryDesk(page, frame)
  await checkSyncFeedback(page, frame)
  await checkRefresh(page, frame)
  await get('#statusFilter').selectOption('attention')
  await count('.employee', 3)
  await get('#statusFilter').selectOption('failed')
  await count('.employee', 1)
  await get('#searchInput').fill('Title 0')
  await count('.employee', 0)
  await onlyRefresh()
  await get('#statusFilter').selectOption('all')
  await get('#searchInput').press('Enter')
  await page.keyboard.press('Enter')
  await get('#profile').waitFor()
  await onlyRefresh()
  assert.equal(await get('#profileContext').innerText(), 'Title 0 <&>')
  assert.match(await get('#profileKind').innerText(), /任务|Task/)
  assert.match(await get('#profileElapsed').innerText(), /3/)
  if (preview) {
    await get('#outfitEditor summary').click()
    for (const [name, value] of Object.entries({ cut: 4, shirt: 6, hat: 5, glasses: 1, color: 7, hair: 2 })) {
      await get('#outfit-' + name).selectOption(String(value))
    }
    await count('#profilePortrait.look-7.hair-2 use[href="#beret"]', 1)
    await get('.employee[data-outfit="465172"] .scene.look-7.hair-2 use[href="#tie"]').waitFor({ state: 'attached' })
    await page.screenshot({ path: `dist/outfit-${width}.png` })
  }
  await get('#profileStar').waitFor()
  await page.keyboard.press('Escape')
  await get('#profile').waitFor({ state: 'hidden' })
  await get('.employee:focus').waitFor()
  assert.deepEqual(await page.evaluate(() => window.saved.favorites), ['key-0'])
  assert.equal(await page.evaluate(() => window.saved.roster.teams.length), 2)
  await Promise.all([frame.waitForNavigation(), frame.evaluate(() => location.reload())])
  await get('.state-running .star').waitFor()
  await get('#statusFilter').selectOption('favorites')
  await count('.employee', 1)
  await get('.employee').press('Enter')
  if (preview) {
    assert.equal(await get('#scene').inputValue(), 'forest')
    await count('#profilePortrait.look-7.hair-2 use[href="#braid"]', 1)
    await get('#outfitEditor summary').click()
    await onlyRefresh()
    for (const field of await get('#outfitEditor select').all()) await field.selectOption('-')
    await count('[data-outfit]', 0)
    await page.waitForFunction(() => !window.saved.outfits)
  }
  await page.mouse.click(2, 2)
  await get('#profile').waitFor({ state: 'hidden' })
  await get('.employee:focus').waitFor()
  await get('#statusFilter').selectOption('all')
  await get('#searchInput').fill('Title 0')
  await get('#animations').click()
  assert.deepEqual(await frame.evaluate(() => ({
    scan: getComputedStyle(document.querySelector('#officeFrame'), '::before').content,
    syncAnimation: getComputedStyle(document.querySelector('.live-dot')).animationName,
  })), { scan: 'none', syncAnimation: 'none' })
  await page.evaluate(() => Object.assign(window.rows[0], { state: 'idle', lastTurn: 'completed', updatedAt: Date.now() }))
  await get('#refresh').click()
  await get('[data-reaction=complete]').waitFor()
  await get('[data-reaction=complete]').waitFor({ state: 'detached' })
  await get('#searchInput').fill('')
  await get('#viewMode').selectOption('teams')
  await onlyRefresh()
  await get('#searchInput').fill('Alex')
  await get('#searchInput').press('Enter')
  await get('.member:focus').waitFor()
  await get('#searchInput').fill('')
  const walker = get('.walker.walking').first()
  await walker.waitFor()
  // A moving sprite cannot satisfy Playwright's stable-position click check.
  await walker.click({ force: true })
  await get('#profile').waitFor()
  assert.equal(await get('#profileName').innerText(), 'Alex')
  await page.keyboard.press('Escape')
  await get('#profile').waitFor({ state: 'hidden' })
  await get('#animations').click()
  await count('.walker', 0)
  if (preview) {
    await get('.member').last().press('Enter')
    await get('#outfitEditor summary').click()
    await get('#outfit-color').selectOption('4')
    await page.keyboard.press('Escape')
    await get('#profile').waitFor({ state: 'hidden' })
    await count('.member[data-outfit="----4-"]', 1)
    await get('#scene').selectOption('coast')
    // Pick the last seat and the vending machine without depending on lucky timing.
    await frame.evaluate(() => { Math.random = () => .98 })
    await get('#animations').click()
    await get('.walker.look-4[data-rest=snack]').waitFor({ timeout: 16000 })
    await count('.snack.busy', 1)
    assert.ok(await get('.walker[data-rest=snack]').evaluate(actor => {
      const room = actor.closest('.studio').getBoundingClientRect()
      return [actor, actor.querySelector('span')].every(el => el.getBoundingClientRect().top >= room.top)
    }), 'The character and activity label must fit under the ceiling')
    await page.screenshot({ path: `dist/snack-${width}.png` })
    await page.evaluate(() => document.querySelector('iframe').contentWindow.postMessage({
      antumiPluginPage: 'demo', kind: 'visibility', visible: false,
    }, '*'))
    await frame.waitForFunction(() => document.hidden)
    await count('.walker,.away,.busy', 0)
  }
  assert.deepEqual(errors, [])
  console.log(`Office interactions OK: ${build}, ${width}, ${scheme}, ${locale}`)
  await page.close()
}
try {
  await check(1000, 'light', 'zh-CN')
  await check(390, 'dark', 'en')
} finally { await browser.close() }
