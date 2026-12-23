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
    let version = 0
    addEventListener('message', ({ data, source }) => {
      const send = (kind, extra) => source.postMessage({ antumiPluginPage: data.antumiPluginPage, kind, ...extra }, '*')
      if (data.kind === 'ready') send('init', { locale: 'en', theme: { scheme: 'light', variables: {} }, state: null })
      if (data.kind === 'subscribe') send('subscribed', { granted: data.events, refused: [] })
      if (data.kind === 'call') {
        conversations[399].title = 'Changed ' + (++version)
        send('response', { id: data.id, result: { conversations, total: 400, teams: [], generatedAt: Date.now() } })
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
  assert.equal(await desks.count(), 400)
  for (const desk of [desks.last(), desks.first()]) {
    await desk.scrollIntoViewIfNeeded()
    await desk.locator('use[href="#chair"]').waitFor({ state: 'attached' })
  }
  assert.deepEqual(errors, [])
  await page.close()
  return result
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
    animations: median(runs.map(r => r.animations)), reused: runs.every(r => r.reused),
  })))
} finally {
  await browser.close()
}
