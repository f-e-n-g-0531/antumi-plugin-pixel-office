import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { pluginId, preview, version, zipName } from './edition.mjs'
import { loadBaseline } from './market-baseline.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const scannerRoot = path.resolve(process.env.ANTUMI_PLUGINS_DIR ?? path.join(root, 'dist', 'antumi-plugins'))
const market = file => import(pathToFileURL(path.join(scannerRoot, 'market', file)).href)
const { scanPackage } = await market('scan.mjs')
const { renderMarkdown } = await market('scan-report.mjs')
const zip = new Uint8Array(await readFile(path.join(root, 'dist', zipName)))
const reportPath = path.join(root, 'dist', preview ? 'market-scan-preview' : 'market-scan')

const standalone = preview || process.argv.includes('--standalone')
const baseline = standalone ? {} : loadBaseline({ version, pluginId, scanPackage })
const warn = message => console.warn(process.env.GITHUB_ACTIONS ? `::warning::${message}` : `Warning: ${message}`)
if (baseline.reason) warn(`Standalone market scan: ${baseline.reason}. No permission comparison available.`)
if (baseline.previous) console.log(`Verified baseline: ${pluginId} ${baseline.version} ${baseline.digest}`)

// Use the same official comparison as --previous, without writing the downloaded ZIP to disk.
const report = scanPackage(zip, { previous: baseline.previous })
await writeFile(reportPath + '.json', JSON.stringify(report, null, 2) + '\n')
await writeFile(reportPath + '.md', renderMarkdown(report))
const { block, review, knownReview } = report.summary
console.log(`${pluginId} ${version}: ${report.verdict} (${block} block, ${review} new review, ${knownReview} known review)`)
for (const finding of report.findings) {
  const label = finding.severity === 'review' && finding.known ? 'known review' : finding.severity
  console.log(label, finding.rule, finding.file)
}
if (report.package.id !== pluginId || report.package.version !== version) throw new Error('Unexpected plugin ID or version')
if (block || report.verdict === 'blocked') throw new Error(`Market scan found ${block} block finding(s)`)
if (report.findings.some(finding => finding.rule === 'host/unknown-method')) {
  throw new Error('Unrecognized host call. Check the page bridge and backend methods in the market scan report.')
}
if (review) warn(`Market scan: ${review} new finding(s) need review.`)
if (report.accessWidened) warn(`Access widened since ${baseline.version}. Review the new permissions and modules.`)
