import pkg from '../package.json' with { type: 'json' }

export const preview = process.argv.includes('--preview')
export const version = preview ? '0.6.0-preview.1' : pkg.version
export const pluginId = preview ? 'pixel-office.preview' : 'pixel-office.ai'
export const directory = preview ? 'preview' : 'plugin'
export const zipName = `${pkg.name}-${version}.zip`
