import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { unzipSync, strFromU8 } from 'fflate'
import pkg from '../package.json' with { type: 'json' }
import lock from '../package-lock.json' with { type: 'json' }

assert.equal(pkg.license, 'Apache-2.0')
assert.equal(lock.packages[''].license, pkg.license)

import { directory, pluginId, preview, version, zipName } from './edition.mjs'
const archivePath = 'dist/' + zipName
const archive = unzipSync(await readFile(archivePath))
assert.equal(Object.keys(archive).length, 5, 'unexpected archive contents')
const manifest = JSON.parse(strFromU8(archive['manifest.json']))
assert.equal(manifest.id, pluginId)
assert.equal(manifest.version, version)
assert.equal(strFromU8(archive['main.mjs']).includes(pluginId), true)
assert.equal(strFromU8(archive['page/index.html']).includes('id="vending"'), preview)
assert.equal(strFromU8(archive['page/page.js']).includes('outfitEditor'), preview)
assert.deepEqual(manifest.contributes.pages.map((page) => page.id), ['pixel-office'])
assert.equal(manifest.contributes.pages[0].entry, 'page/index.html')
for (const file of ['page/index.html', 'page/page.css', 'page/page.js', 'main.mjs']) {
  assert.ok(archive[file], 'missing packaged file: ' + file)
}
const html = strFromU8(archive['page/index.html'])
// Market review flags every script tag. Verify the packaged page loads only its local bundle.
const localScript = '<script defer src="page.js"></script>'
assert.ok(html.includes(localScript), 'missing local page script')
assert.doesNotMatch(html.replace(localScript, ''), /<(?:script|base)\b|\son[a-z]+\s*=/i,
  'unexpected script, base URL or inline handler')
assert.doesNotMatch(html, /id="teamBoard"/, 'conversation view must not include a team list')
const buttons = html.match(/<button\b[^>]*>/gi) ?? []
assert.equal(buttons.length, 1, 'refresh must be the only static button')
assert.match(buttons[0], /\bid="refresh"/)
for (const id of ['office', 'refresh', 'activeCount', 'waitingCount', 'staffCount', 'teamCount',
  'leadCard', 'leadCount', 'leadLabel', 'viewMode', 'teamFilter', 'rosterFile', 'rosterImportLabel', 'statusFilter', 'searchInput',
  'animations', 'animationLabel', 'profile', 'profileName', 'profileDismiss', 'profileContext', 'profileStatus', 'profileTime']) {
  assert.equal(html.split('id="' + id + '"').length, 2, 'missing element: ' + id)
}
const pageScript = strFromU8(archive['page/page.js'])
const css = strFromU8(archive['page/page.css'])
assert.match(html, /<input type="checkbox" role="switch" id="animations" checked/)
assert.match(css, /\.animations-off/)
assert.match(css + pageScript, /prefers-reduced-motion/)
assert.doesNotMatch(css, /@import\b/, 'CSS dependencies must be bundled')
for (const selector of ['.office-header', '.studio', '.island', '.walker', '.office-frame']) {
  assert.ok(css.includes(selector), 'missing packaged style: ' + selector)
}
assert.ok(!html.includes('<!-- sprites -->'), 'sprite markup was not inserted')
assert.ok(pageScript.includes('getOfficeState'), 'missing office page request')
// Dynamic clothing references are verified against rendered characters in verify-walk.
const parts = new Set(Array.from((pageScript + html).matchAll(/<use\b[^>]*href="#([\w-]+)"/g), match => match[1]))
for (const id of ['chair', 'legs', 'desk', 'hand']) {
  assert.ok(parts.has(id), 'missing workstation part: ' + id)
}
for (const glyph of ['starting', 'running', 'waiting', 'failed', 'interrupted', 'idle', 'leader', 'member']) parts.add('badge-' + glyph)
for (const id of parts) {
  assert.equal(html.split('id="' + id + '"').length, 2, 'missing or duplicate sprite: ' + id)
}
console.log('Packaged pixel office page OK')

const offsets = []
const conversation = id => ({
  id, title: 'Office ' + id, agent: 'codex', profileName: id === 'B' ? 'Custom' : null,
  projects: [], taskId: null, routineId: null, state: 'running', lastTurn: null,
  archived: false, pinned: false, source: null, createdAt: 1, updatedAt: 2,
})
// Simulate overlap within and between pages, then a host repeating its final page.
const pages = new Map([[0, ['A', 'A']], [2, ['A', 'B']], [4, ['B']]])
const child = spawn(process.execPath, [`dist/${directory}/main.mjs`], { stdio: ['pipe', 'pipe', 'inherit'] })
const lines = createInterface({ input: child.stdout })
const send = (message) => child.stdin.write(JSON.stringify(message) + String.fromCharCode(10))
const waitFor = (id) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timed out waiting for ' + id)), 10000)
  const onLine = (line) => {
    let message
    try { message = JSON.parse(line) } catch { return }
    if (message.type === 'host') {
      if (message.method === 'agents.list') {
        send({ type: 'hostResult', id: message.id, result: {
          agents: [{ kind: 'codex', label: 'Codex', ready: true, disabled: false }],
          saved: [],
          teams: [{ id: 'team-1', name: 'Pixel Builders' }],
        } })
      } else if (message.method === 'conversations.list') {
        const offset = message.params?.offset ?? 0
        offsets.push(offset)
        send({ type: 'hostResult', id: message.id, result: {
          conversations: (pages.get(offset) ?? []).map(conversation),
          total: 3,
        } })
      } else {
        reject(new Error('Unexpected host method: ' + message.method))
      }
      return
    }
    if ((message.type === 'result' || message.type === 'error') && message.id === id) {
      clearTimeout(timer)
      lines.off('line', onLine)
      resolve(message)
    }
  }
  lines.on('line', onLine)
})
try {
  const handshake = waitFor('handshake')
  send({ type: 'call', id: 'handshake', method: 'handshake', params: { protocolVersion: 1, features: ['host-api'] } })
  assert.equal((await handshake).type, 'result')
  const page = waitFor('page')
  send({
    type: 'call',
    id: 'page',
    method: 'page',
    params: {
      page: 'pixel-office',
      method: 'getOfficeState',
      params: {},
      context: { settings: {}, secrets: {}, locale: 'zh-CN', dataDir: '/tmp/pixel-office-test' },
    },
  })
  const answer = await page
  assert.equal(answer.type, 'result', JSON.stringify(answer))
  assert.deepEqual(offsets, [0, 2, 4])
  assert.equal(answer.result.result.total, 3)
  assert.deepEqual(answer.result.result.conversations.map(row => row.id), ['A', 'B'])
  assert.equal(answer.result.result.conversations[1].agentLabel, 'Custom')
  assert.equal(answer.result.result.conversations[0].agentLabel, 'Codex')
  assert.deepEqual(answer.result.result.teams, [{ id: 'team-1', name: 'Pixel Builders' }])
  console.log('Pixel office backend smoke test OK')
} finally {
  lines.close()
  child.kill()
}
