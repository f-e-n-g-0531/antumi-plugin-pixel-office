import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { loadBaseline, previousRelease } from './market-baseline.mjs'

const release = (tag_name, fields) => ({ tag_name, draft: false, prerelease: false, ...fields })
const bytes = Buffer.from('test fixture')
const asset = {
  id: 123, name: 'antumi-plugin-pixel-office-0.5.10.zip', state: 'uploaded', size: bytes.length,
  digest: `sha256:${createHash('sha256').update(bytes).digest('hex')}`,
}
const options = {
  version: '0.6.0', pluginId: 'pixel-office.ai',
  scanPackage: () => ({ package: { id: 'pixel-office.ai', version: '0.5.10' }, summary: { block: 0 } }),
}

function github(fields = {}, data = bytes) {
  const pages = [[release('v0.5.9')], [release('v0.5.10', { assets: [{ ...asset, ...fields }] })]]
  return endpoint => endpoint === '?per_page=100' ? JSON.stringify(pages) : endpoint === '/assets/123' ? data : undefined
}

test('use highest strictly earlier stable version, independent of release order', () => {
  const releases = [release('v0.6.0'), release('v0.6.1'), release('v0.5.12', { draft: true }),
    release('v0.5.11', { prerelease: true }), release('v0.5.10'), release('v0.5.9'),
    release('v0.5.13-preview.1'), release('v0.05.14'), release('not-a-version')]
  assert.equal(previousRelease(releases, options.version).tag_name, 'v0.5.10')
  assert.equal(previousRelease(releases, '0.5.9'), undefined)
  assert.equal(previousRelease(releases, '0.6.0-preview.1'), undefined)
})

test('verified ZIP from a later API page reaches the comparison unchanged', () => {
  const result = loadBaseline(options, github())
  assert.equal(result.version, '0.5.10')
  assert.deepEqual(result.previous, new Uint8Array(bytes))
  assert.equal(result.digest, asset.digest)
})

test('missing, oversized or tampered assets never reach the scanner', () => {
  let scans = 0
  for (const api of [github({ name: 'other.zip' }), github({ state: 'open' }), github({ digest: null }),
    github({ size: 33 * 1024 * 1024 }), github({ id: -1 }), github({}, Buffer.alloc(bytes.length)),
    () => '[]', () => { throw new Error('private error detail') }]) {
    const result = loadBaseline({ ...options, scanPackage: () => { scans++ } }, api)
    assert.equal(result.previous, undefined)
    assert.ok(result.reason && !result.reason.includes('private error detail'))
  }
  assert.equal(scans, 0)
})

test('malformed, blocked, wrong-edition and wrong-version packages cannot be baselines', () => {
  for (const scanPackage of [() => { throw new Error('bad ZIP') },
    () => ({ ...options.scanPackage(), summary: { block: 1 } }),
    () => ({ ...options.scanPackage(), package: { id: 'pixel-office.preview', version: '0.5.10' } }),
    () => ({ ...options.scanPackage(), package: { id: options.pluginId, version: options.version } })]) {
    const result = loadBaseline({ ...options, scanPackage }, github())
    assert.equal(result.previous, undefined)
    assert.match(result.reason, /invalid or blocked/)
  }
})
