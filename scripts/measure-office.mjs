import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'

// Optional local benchmark. Both versions use the same sandbox and synthetic data.
const { chromium } = createRequire(import.meta.url)('playwright-core')
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
const builds = process.argv.slice(2)
if (!builds.length) builds.push('dist/plugin')

async function measure(build) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 880 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', route => {
    const file = new URL(route.request().url()).pathname.slice(1)
    if (!file) return route.fulfill({
      contentType: 'text/html',
      body: '<style>*{margin:0;border:none}iframe{width:100vw;height:100vh}</style><iframe sandbox="allow-scripts" src="index.html#demo"></iframe>',
    })
    if (!['index.html', 'page.css', 'page.js'].includes(file)) return route.abort()
    return route.fulfill({ path: join(build, 'page', file) })
  })
  await page.addInitScript(() => {
    if (parent !== window) {
      addEventListener('message', ({ data }) => {
        if (data.kind === 'response') window.snapshotStart = performance.now()
      })
      return
    }
    const conversations = Array.from({ length: 400 }, (_, i) => ({
      id: String(i), agentLabel: 'Agent ' + i, title: 'Title ' + i, updatedAt: Date.now() - i * 60000,
      state: ['stopped', 'idle', 'stopped', 'stopped', 'running'][i % 5],
      lastTurn: ['completed', null, 'failed', 'interrupted', null][i % 5],
    }))
    const teams = Array.from({ length: 250 }, (_, id) => ({ id: String(id), name: 'Team ' + id }))
    const state = { kind: 'office-roster', teams: teams.map(({ id }) => ({
      id, members: Array.from({ length: 4 }, (_, j) => ({ id: String(j), name: 'Member ' + id + '-' + j, leader: j === 0 })),
    })) }
    let version = 0
    addEventListener('message', ({ data, source }) => {
      const send = (kind, extra) => source.postMessage({ antumiPluginPage: data.antumiPluginPage, kind, ...extra }, '*')
      if (data.kind === 'ready') send('init', { locale: 'en', theme: { scheme: 'light', variables: {} }, state })
      if (data.kind === 'subscribe') send('subscribed', { granted: data.events, refused: [] })
      if (data.kind === 'call') {
        conversations[399].title = 'Changed ' + (++version)
        send('response', { id: data.id, result: { conversations, total: 400, teams, generatedAt: Date.now() } })
      }
    })
  })
  await page.goto('https://office.invalid/')
  const frame = page.frames()[1]
  await frame.waitForFunction(() => document.querySelector('.employee use[href="#chair"]'))
  const result = await frame.evaluate(async () => {
    const office = document.querySelector('#office')
    const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve))
    async function elapsed(start) {
      for (let i = 0; i < 3; i++) await nextFrame()
      return Math.round(performance.now() - start)
    }
    const open = await elapsed(window.snapshotStart)
    const nodes = office.querySelectorAll('*').length
    const animations = office.getAnimations({ subtree: true }).length
    const first = office.firstElementChild
    const refresh = document.querySelector('#refresh')
    refresh.click()
    while (refresh.disabled) await nextFrame()
    const update = await elapsed(window.snapshotStart)
    const reused = first === office.firstElementChild
    const times = []
    const select = document.querySelector('#statusFilter')
    for (const value of ['idle', 'all', 'active', 'all', 'idle', 'all']) {
      const start = performance.now()
      select.value = value
      select.dispatchEvent(new Event('change'))
      times.push(await elapsed(start))
    }
    return { open, update, times, nodes, animations, reused }
  })
  const desks = frame.locator('.employee')
  async function checkFloor(count) {
    const height = () => frame.locator('#office').evaluate(el => el.getBoundingClientRect().height)
    const initial = await height()
    for (const desk of [desks.last(), desks.first()]) {
      await desk.scrollIntoViewIfNeeded()
      await desk.locator('use[href="#chair"]').waitFor({ state: 'attached' })
      assert.equal(await desks.count(), count)
      assert.equal(await height(), initial, 'Scroll height changed after mounting desks')
    }
  }
  await checkFloor(400)
  const team = await frame.evaluate(async () => {
    const office = document.querySelector('#office')
    const next = () => new Promise(resolve => requestAnimationFrame(resolve))
    async function change(id, value, event) {
      const control = document.getElementById(id)
      const start = performance.now()
      control.value = value
      control.dispatchEvent(new Event(event))
      for (let i = 0; i < 3; i++) await next()
      return Math.round(performance.now() - start)
    }
    window.scrollTo(0, 0)
    const teamOpen = await change('viewMode', 'teams', 'change')
    const teamNodes = office.querySelectorAll('*').length
    const teamTimes = []
    for (const value of ['Member 249-3', '', 'Member 0-2', '']) {
      teamTimes.push(await change('searchInput', value, 'input'))
      if (office.querySelectorAll('.member').length !== (value ? 1 : 1000)) throw new Error('Missing member')
    }
    const height = office.offsetHeight
    const frames = []
    let previous = await next()
    for (let i = 1; i <= 48; i++) {
      window.scrollTo(0, i * 68)
      const now = await next()
      frames.push(now - previous)
      previous = now
    }
    if (office.offsetHeight !== height) throw new Error('Scroll height changed')
    return { teamOpen, teamNodes, teamTimes, frames }
  })
  await checkFloor(1000)
  assert.deepEqual(errors, [])
  await page.close()
  return { ...result, ...team }
}

try {
  const median = values => {
    const sorted = values.toSorted((a, b) => a - b)
    return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
  }
  const samples = builds.map(() => [])
  for (let i = 0; i < 5; i++) {
    for (const [index, build] of builds.entries()) samples[index].push(await measure(build))
  }
  console.table(samples.map((runs, i) => ({
    build: builds[i], openMs: median(runs.map(r => r.open)), updateMs: median(runs.map(r => r.update)),
    filterMs: median(runs.flatMap(r => r.times)), nodes: median(runs.map(r => r.nodes)),
    teamMs: median(runs.map(r => r.teamOpen)), teamNodes: median(runs.map(r => r.teamNodes)),
    searchMs: median(runs.flatMap(r => r.teamTimes)),
    scrollP95ms: Math.round(runs.flatMap(r => r.frames).sort((a, b) => a - b)[Math.floor(runs.length * 48 * .95)]),
    scrollMs: Math.round(median(runs.map(r => r.frames.reduce((sum, t) => sum + t, 0)))),
    animations: median(runs.map(r => r.animations)), reused: runs.every(r => r.reused),
  })))
} finally {
  await browser.close()
}
