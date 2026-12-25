import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

// Like measure-office, this optional check runs the packaged page inside a sandbox.
const { chromium } = createRequire(import.meta.url)('playwright-core')
const browser = await chromium.launch()
const roster = { kind: 'office-roster', teams: [{ id: 'a', members: [{ id: '1', name: 'Alex', leader: true }] }] }

async function checkRosterRecovery(page, frame) {
  const get = selector => frame.locator(selector)
  // The compact roster fits with animations on, but not with the extra animations:false field.
  const members = Array.from({ length: 198 }, (_, i) => ({ id: `m${i}`, name: '李'.repeat(51), leader: i === 0 }))
  const compact = { kind: 'office-seats', teams: [['a', members.map(m => [m.id, m.name])]] }
  let padding = 32768 - Buffer.byteLength(JSON.stringify(compact))
  assert.ok(padding >= 0 && padding <= members.length * 9)
  for (const member of members) {
    const extra = Math.min(padding, 9)
    member.name += 'x'.repeat(extra)
    padding -= extra
  }
  await get('#animations').uncheck()
  await get('#viewMode').selectOption('teams')
  const upload = data => get('#rosterFile').setInputFiles({ name: 'roster.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)) })
  await upload({ kind: 'office-roster', teams: [{ id: 'a', members }] })
  await get('#rosterError').getByText(/32 KiB/).waitFor()
  await get('#animations').check()
  await page.waitForFunction(n => window.saved?.kind === 'office-seats' && window.saved.teams[0][1].length === n, members.length)
  assert.equal(await get('#rosterError').textContent(), '')
  await upload(roster)
  await page.waitForFunction(() => window.saved?.kind === 'office-roster')
  await upload({ kind: 'invalid' })
  await get('#rosterError').waitFor()
  const error = await get('#rosterError').textContent()
  await get('#animations').uncheck()
  await page.waitForFunction(() => window.saved?.animations === false)
  assert.ok(error && !error.includes('32 KiB'))
  assert.equal(await get('#rosterError').textContent(), error)
}

async function check(scheme, width, locale) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', colorScheme: scheme })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const file = new URL(route.request().url()).pathname.slice(1)
    if (!file) return route.fulfill({ contentType: 'text/html', body: `
      <style>*{margin:0;border:0}iframe{width:100vw;height:100vh}</style>
      <iframe sandbox="allow-scripts" src="index.html#demo"></iframe>` })
    if (!['index.html', 'page.css', 'page.js'].includes(file)) return route.abort()
    return route.fulfill({ path: 'dist/plugin/page/' + file })
  })
  await page.addInitScript(({ roster, scheme, locale }) => {
    if (parent !== window) return
    window.saved = roster
    window.conversations = ['running', 'idle'].map((state, i) => ({
      id: String(i), title: state, agentLabel: 'Agent ' + i, state, lastTurn: null, updatedAt: Date.now(),
    }))
    window.send = (kind, fields) => document.querySelector('iframe').contentWindow.postMessage({
      antumiPluginPage: 'demo', kind, ...fields,
    }, '*')
    addEventListener('message', ({ data }) => {
      if (data.kind === 'ready') window.send('init', { state: window.saved, locale, theme: {
        scheme, variables: scheme === 'dark' ? { '--text': '#eee', '--surface': '#252432', '--bg': '#16151d' } : {},
      } })
      if (data.kind === 'state') window.saved = data.value
      if (data.kind === 'subscribe') window.send('subscribed', { granted: data.events, refused: [] })
      if (data.kind === 'call') window.send('response', { id: data.id, result: {
        conversations: window.conversations, total: 2, teams: [{ id: 'a', name: 'Studio' }], generatedAt: Date.now(),
      } })
    })
  }, { roster, scheme, locale })
  await page.goto('https://office.invalid/')
  const frame = page.frames()[1]
  const toggle = frame.getByRole('switch', { name: locale === 'en' ? 'Animations' : '动画' })
  const waitForWalk = () => frame.locator('.walker.walking').waitFor({ timeout: 6000 })
  const stopped = async () => {
    assert.equal(await frame.locator('.walker, .away, .busy').count(), 0)
    assert.deepEqual(await frame.evaluate(() => document.getAnimations().map(a => [a.animationName, a.effect.target?.outerHTML.slice(0, 140)])), [])
  }
  const reopen = async () => {
    await page.waitForFunction(() => window.saved?.animations === false)
    await Promise.all([frame.waitForNavigation(), frame.evaluate(() => location.reload())])
    await frame.locator('.employee .scene').first().waitFor()
    assert.equal(await toggle.isChecked(), false)
    await stopped()
  }
  await frame.locator('.studio.in-view').waitFor()
  assert.equal(await toggle.isChecked(), true)
  assert.equal(await frame.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true)
  assert.equal(await frame.locator('.near-arm').first().evaluate(el => getComputedStyle(el).animationName), 'tap')
  await waitForWalk()
  await toggle.press('Space')
  await stopped()
  await reopen()
  await frame.locator('#viewMode').selectOption('teams')
  const leadBadge = frame.locator('.leader .badge[href="#badge-leader"]')
  await leadBadge.waitFor()
  await stopped()
  await toggle.click()
  await waitForWalk()
  assert.equal(await leadBadge.isVisible(), false)
  await page.evaluate(() => window.send('visibility', { visible: false }))
  await frame.waitForFunction(() => document.hidden)
  assert.equal(await frame.locator('.walker, .away, .in-view').count(), 0)
  await page.evaluate(() => window.send('visibility', { visible: true }))
  await waitForWalk()
  await toggle.click()
  await stopped()
  await frame.locator('#clearRoster').click()
  await page.waitForFunction(() => window.saved?.roster === null)
  await frame.locator('#rosterFile').setInputFiles({
    name: 'roster.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(roster)),
  })
  await page.waitForFunction(() => window.saved?.roster?.kind === 'office-roster')
  const previous = await page.evaluate(() => window.saved)
  const members = Array.from({ length: 240 }, (_, i) => ({ id: String(i), name: '李'.repeat(55), leader: i === 0 }))
  await frame.locator('#rosterFile').setInputFiles({
    name: 'large.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ kind: 'office-roster', teams: [{ id: 'a', members }] })),
  })
  await frame.locator('#rosterError').getByText(/32 KiB/).waitFor()
  assert.equal(await frame.locator('.member').count(), members.length)
  await leadBadge.waitFor()
  const firstGroup = frame.locator('.open-plan .island').first()
  assert.equal(await firstGroup.locator('.member:not(.leader) .badge[href="#badge-member"]').count(), 3)
  assert.ok(await firstGroup.evaluate(group => {
    const sign = group.querySelector('h3').getBoundingClientRect()
    return [...group.querySelectorAll('.employee')].every((seat, i, seats) => {
      const above = i < 2 ? sign : seats[i - 2].getBoundingClientRect()
      const badge = seat.querySelector('.badge').getBoundingClientRect()
      return badge.width > 0 && badge.top > above.bottom && badge.bottom < seat.querySelector('.head').getBoundingClientRect().top
    })
  }), 'Role bubbles must fit between the sign or previous row and the character’s head')
  await frame.locator('#viewMode').selectOption('conversations')
  await frame.locator('.state-running').press('Enter')
  await frame.locator('#favorite').click()
  await frame.locator('#favoriteError').waitFor()
  await frame.locator('#profileClose').click()
  await toggle.click()
  await frame.locator('#animationError').waitFor()
  assert.deepEqual(await page.evaluate(() => window.saved), previous)
  await reopen()
  await toggle.click()
  await waitForWalk()
  await page.evaluate(() => { window.conversations[1].state = 'running' })
  await frame.locator('#refresh').click()
  await frame.waitForFunction(() => document.querySelectorAll('.state-running').length === 2)
  assert.equal(await frame.locator('.walker, .away').count(), 0)
  assert.deepEqual(await page.evaluate(() => window.saved), roster)
  await checkRosterRecovery(page, frame)
  assert.equal(await frame.evaluate(() => document.documentElement.scrollWidth), width)
  assert.deepEqual(errors, [])
  console.log(`Animation switch OK: ${scheme}, ${width}px, ${locale}`)
  await page.close()
}

try {
  await check('light', 1000, 'zh-CN')
  await check('dark', 390, 'en')
} finally {
  await browser.close()
}
