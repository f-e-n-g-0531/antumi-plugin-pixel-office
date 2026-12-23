const headwear = ['', '', '', '', 'tuft', 'bun', 'cap', 'beanie', 'sprout', 'bow',
  'beret', 'bucket', 'cat-ears', 'flower', 'visor', 'star-pin', 'pom-hat', 'bandana']
const cuts = ['', 'ponytail', 'bob', 'curls', 'braid', 'shag']
const clothes = ['', 'vest', 'stripes', 'scarf', 'overalls', 'varsity', 'tie', 'sailor', 'parka', 'check']
const glasses = ['', '', '', '', 'round', 'frames', 'shades']
const ears = ['', '', 'headphones', 'earbud', 'earring']

// Split the identity into independent palette and clothing choices.
export function appearance(id: string) {
  let hash = 2166136261
  for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  const seed = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0
  const palette = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0
  const look = [
    'look-' + palette % 10, 'hair-' + ((palette >>> 5) % 10), 'skin-' + ((palette >>> 10) % 5),
    'accent-' + ((palette >>> 14) % 8), 'denim-' + ((palette >>> 19) % 5), 'kicks-' + ((palette >>> 24) % 6),
  ].join(' ')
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
