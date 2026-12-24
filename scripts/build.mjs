import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { build } from 'esbuild'
import { zipSync, strToU8 } from 'fflate'
import { PluginManifest } from '@antumi/plugin-sdk'
import { directory, pluginId, preview, version, zipName } from './edition.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const base = JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8'))
if (!preview && (base.version !== version || base.id !== pluginId)) throw new Error('Mismatched package and manifest')
if (preview) {
  base.id = pluginId
  base.version = version
  base.name += ' · 预览'
  base.translations.en.name += ' · Preview'
  const item = base.contributes.pages[0]
  item.label += ' · 预览'
  item.translations.en.label += ' · Preview'
}
const manifest = PluginManifest.parse(base)
if (manifest.entry.main !== 'main.mjs') throw new Error('Expected main.mjs entry')
const metadata = JSON.stringify(manifest, null, 2) + '\n'
const dist = path.join(root, 'dist')
const artifact = path.join(dist, directory)
await mkdir(path.join(artifact, 'page'), { recursive: true })

await build({
  entryPoints: [path.join(root, 'src/main.ts')],
  outfile: path.join(artifact, 'main.mjs'),
  bundle: true, platform: 'node', format: 'esm', target: 'node22',
  plugins: [{ name: 'edition-manifest', setup(ctx) {
    ctx.onLoad({ filter: /manifest\.json$/ }, ({ path: filename }) =>
      filename === path.join(root, 'manifest.json') ? { loader: 'json', contents: metadata } : undefined)
  } }],
})
const page = path.join(root, 'src/page')
await build({
  entryPoints: [path.join(page, 'page.ts'), path.join(page, preview ? 'preview/page.css' : 'page.css')],
  outbase: page, entryNames: '[name]', outdir: path.join(artifact, 'page'),
  bundle: true, format: 'iife', target: 'es2022',
  define: { __PREVIEW__: String(preview) }, minifySyntax: true,
})
// Keep SVG references local to the sandboxed document.
const [html, ...sprites] = await Promise.all(
  ['index.html', 'characters.svg', 'wardrobe.svg', 'furniture.svg', ...(preview ? ['preview/snack.svg'] : [])]
    .map(name => readFile(path.join(page, name), 'utf8'))
)
if (!html.includes('<!-- sprites -->')) throw new Error('Missing sprite insertion point')
await writeFile(path.join(artifact, 'page/index.html'), html.replace('<!-- sprites -->', () => sprites.join('')))
await writeFile(path.join(artifact, 'manifest.json'), metadata)
const archive = zipSync({
  'manifest.json': strToU8(metadata),
  'main.mjs': new Uint8Array(await readFile(path.join(artifact, 'main.mjs'))),
  'page/index.html': new Uint8Array(await readFile(path.join(artifact, 'page/index.html'))),
  'page/page.css': new Uint8Array(await readFile(path.join(artifact, 'page/page.css'))),
  'page/page.js': new Uint8Array(await readFile(path.join(artifact, 'page/page.js'))),
})
await writeFile(path.join(dist, zipName), archive)
process.stdout.write(`Built dist/${zipName}\n`)
