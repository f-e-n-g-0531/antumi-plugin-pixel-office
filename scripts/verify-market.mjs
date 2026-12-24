import { spawn } from 'node:child_process'
import { readFile, access } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview, zipName } from './edition.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const scannerRoot = path.resolve(process.env.ANTUMI_PLUGINS_DIR ?? path.join(root, 'dist', 'antumi-plugins'))
const scanner = path.join(scannerRoot, 'market', 'scan.mjs')
const zip = path.join(root, 'dist', zipName)
const reportName = preview ? 'market-scan-preview' : 'market-scan'
const reportPath = path.join(root, 'dist', reportName + '.json')
const markdownPath = path.join(root, 'dist', reportName + '.md')

await access(scanner)
await access(zip)

const result = await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [
    scanner,
    zip,
    '--json', reportPath,
    '--markdown', markdownPath,
  ], { cwd: scannerRoot, stdio: 'inherit' })
  child.once('error', reject)
  child.once('exit', (code, signal) => resolve({ code, signal }))
})
if (result.signal) throw new Error('Market scan terminated by ' + result.signal)
const report = JSON.parse(await readFile(reportPath, 'utf8'))
if (report.summary.block > 0) throw new Error('Market scan found ' + report.summary.block + ' block finding(s)')
if (result.code !== 0 && !(result.code === 1 && report.verdict === 'review')) throw new Error('Market scan failed')
for (const finding of report.findings) {
  console.log(finding.severity, finding.rule, finding.file)
}
if (report.findings.some((finding) => finding.rule === 'host/unknown-method')) {
  throw new Error('Unrecognized host call. Check the page bridge and backend methods in dist/market-scan.md')
}

