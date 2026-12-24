const headwear = ['', '', '', '', 'tuft', 'bun', 'cap', 'beanie', 'sprout', 'bow',
  'beret', 'bucket', 'cat-ears', 'flower', 'visor', 'star-pin', 'pom-hat', 'bandana']
const cuts = ['', 'ponytail', 'bob', 'curls', 'braid', 'shag']
const clothes = ['', 'vest', 'stripes', 'scarf', 'overalls', 'varsity', 'tie', 'sailor', 'parka', 'check']
const glasses = ['', '', '', '', 'round', 'frames', 'shades']
const ears = ['', '', 'headphones', 'earbud', 'earring']

declare const __PREVIEW__: boolean
export function isOutfit(value: unknown): value is string {
  return typeof value === 'string' && /^[0-5-][0-9-][0-6-][0-3-][0-9-]{2}$/.test(value)
}

// Split the identity into independent palette and clothing choices.
export function appearance(id: string, outfit?: string) {
  let hash = 2166136261
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  const seed = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0
  const palette = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0
  const look = [
    'look-' + palette % 10, 'hair-' + ((palette >>> 5) % 10), 'skin-' + ((palette >>> 10) % 5),
    'accent-' + ((palette >>> 14) % 8), 'denim-' + ((palette >>> 19) % 5), 'kicks-' + ((palette >>> 24) % 6),
  ].join(' ')
  if (typeof __PREVIEW__ !== 'undefined' && __PREVIEW__ && isOutfit(outfit)) {
    // A dash preserves the original component, including accessories not in the editor.
    const [cut, shirt, hat, face, color, hair] = outfit
    let custom = seed
    let place = 1
    function replace(index: string, size: number, presets?: number[]) {
      if (index !== '-') {
        const next = presets ? presets[Number(index)] : Number(index)
        custom += (next - Math.floor(seed / place) % size) * place
      }
      place *= size
    }
    replace(hat, headwear.length, [0, 6, 7, 8, 9, 10, 12])
    replace(cut, cuts.length)
    replace(shirt, clothes.length)
    replace(face, glasses.length, [0, 4, 5, 6])
    let colors = look
    if (color !== '-') colors = colors.replace(/look-\d/, `look-${color}`)
    if (hair !== '-') colors = colors.replace(/hair-\d/, `hair-${hair}`)
    return { seed: custom, look: colors }
  }
  return { seed, look }
}

// Only mount the chosen layers. Nothing from the roster becomes an SVG reference.
export function wardrobe(seed: number) {
  const select = (options: string[]) => {
    const choice = options[seed % options.length]
    seed = Math.floor(seed / options.length)
    return choice
  }
  const hat = select(headwear)
  const hair = select(cuts)
  const shirt = select(clothes)
  const face = select(glasses)
  const ear = select(ears)
  const use = (id: string) => id ? '<use href="#' + id + '"/>' : ''
  const hairBack = hat === 'bun' ? '' : use(hair)
  const gear = ear === 'headphones' && hat ? use('earbud') : use(ear)
  const torso = use('hoodie') + use(shirt)
  const head = '<g class="head">' + hairBack + use('head') + gear + use(hat)
    + '<path class="eye" d="M33 21h2v3h-2z"/>' + use(face) + '</g>'
  return { head, torso }
}
