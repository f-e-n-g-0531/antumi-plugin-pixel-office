import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import pkg from '../package.json' with { type: 'json' }

const stable = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/
const maxBytes = 32 * 1024 * 1024

function compare(a, b) {
  const x = a.slice(1).split('.').map(Number)
  const y = b.slice(1).split('.').map(Number)
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}

// Never compare a rerun with itself, a later version, or a preview.
export function previousRelease(releases, version) {
  const current = `v${version}`
  if (!stable.test(current)) return
  return releases.filter(({ tag_name: tag, draft, prerelease }) =>
    draft === false && prerelease === false && stable.test(tag) && compare(tag, current) < 0,
  ).sort((a, b) => compare(b.tag_name, a.tag_name))[0]
}

function github(endpoint, ...args) {
  return execFileSync('gh', ['api', '--hostname', 'github.com', `repos/{owner}/{repo}/releases${endpoint}`, ...args], {
    cwd: new URL('../', import.meta.url), maxBuffer: maxBytes, timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'],
  })
}

// Only the optional baseline may fail open to a standalone scan. Never run code from the ZIP.
export function loadBaseline({ version, pluginId, scanPackage }, api = github) {
  let reason = 'GitHub release list unavailable'
  try {
    const pages = JSON.parse(api('?per_page=100', '--paginate', '--slurp'))
    const release = previousRelease(pages.flat(), version)
    if (!release) return { reason: 'no earlier stable release' }
    const older = release.tag_name.slice(1)
    const name = `${pkg.name}-${older}.zip`
    reason = `v${older}: missing or invalid ZIP metadata`
    const asset = release.assets.find(item => item.name === name)
    if (asset?.state !== 'uploaded' || !Number.isSafeInteger(asset.id) || asset.id <= 0 ||
        !(asset.size > 0 && asset.size <= maxBytes) || !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) return { reason }

    reason = `v${older}: ZIP download failed`
    const bytes = api(`/assets/${asset.id}`, '-H', 'Accept: application/octet-stream')
    if (bytes.length !== asset.size || `sha256:${createHash('sha256').update(bytes).digest('hex')}` !== asset.digest) {
      return { reason: `v${older}: ZIP size or SHA-256 mismatch` }
    }
    reason = `v${older}: invalid or blocked package, or unexpected plugin ID/version`
    const report = scanPackage(new Uint8Array(bytes))
    if (report.package.id !== pluginId || report.package.version !== older || report.summary.block !== 0) return { reason }
    return { previous: new Uint8Array(bytes), version: older, digest: asset.digest }
  } catch {
    // Do not print CLI errors: they may contain request details or authentication data.
    return { reason }
  }
}
