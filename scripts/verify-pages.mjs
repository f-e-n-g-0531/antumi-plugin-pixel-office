import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { unzipSync, strFromU8 } from 'fflate'
import pkg from '../package.json' with { type: 'json' }

const archivePath = 'dist/' + pkg.name + '-' + pkg.version + '.zip'
const archive = unzipSync(await readFile(archivePath))
const manifest = JSON.parse(strFromU8(archive['manifest.json']))
assert.equal(manifest.id, 'pixel-office.ai')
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
for (const id of ['office', 'refresh', 'activeCount', 'waitingCount', 'staffCount', 'teamCount', 'teamBoard', 'statusFilter', 'searchInput']) {
  assert.equal(html.split('id="' + id + '"').length, 2, 'missing element: ' + id)
}
const pageScript = strFromU8(archive['page/page.js'])
assert.ok(pageScript.includes('getOfficeState'), 'missing office page request')
const parts = new Set(Array.from(pageScript.matchAll(/<use\b[^>]*href="#([^"]+)"/g), match => match[1]))
for (const id of ['chair', 'legs', 'desk', 'hand']) {
  assert.ok(parts.has(id), 'missing workstation part: ' + id)
}
for (const id of parts) {
  assert.equal(html.split('id="' + id + '"').length, 2, 'missing or duplicate sprite: ' + id)
}
console.log('Packaged pixel office page OK')

const child = spawn(process.execPath, ['dist/plugin/main.mjs'], { stdio: ['pipe', 'pipe', 'inherit'] })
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
        const conversation = offset === 0
          ? {
              id: 'conversation-1',
              title: 'Pixel office smoke test',
              agent: 'codex',
              profileName: null,
              projects: [],
              taskId: null,
              routineId: null,
              state: 'running',
              lastTurn: null,
              archived: false,
              pinned: false,
              source: null,
              createdAt: 1,
              updatedAt: 2,
            }
          : {
              id: 'conversation-2',
              title: 'Pixel office second page',
              agent: 'codex',
              profileName: null,
              projects: [],
              taskId: null,
              routineId: null,
              state: 'idle',
              lastTurn: 'completed',
              archived: false,
              pinned: false,
              source: null,
              createdAt: 2,
              updatedAt: 3,
            }
        send({ type: 'hostResult', id: message.id, result: {
          conversations: [conversation],
          total: 2,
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
  assert.equal(answer.result.result.total, 2)
  assert.equal(answer.result.result.conversations.length, 2)
  assert.equal(answer.result.result.conversations[0].agentLabel, 'Codex')
  assert.deepEqual(answer.result.result.teams, [{ id: 'team-1', name: 'Pixel Builders' }])
  console.log('Pixel office backend smoke test OK')
} finally {
  lines.close()
  child.kill()
}
