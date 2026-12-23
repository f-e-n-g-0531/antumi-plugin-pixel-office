// Keep the same character through filtering and status changes.
export const appearance = (id: string) => {
  let seed = 2166136261
  for (const char of id) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0
  return `look-${seed % 6} hat-${(seed >>> 6) % 7} outfit-${(seed >>> 12) % 4} accent-${(seed >>> 20) % 5}`
}

const torso = `<use href="#hoodie"/><use class="vest" href="#vest"/><use class="stripes" href="#stripes"/><use class="scarf" href="#scarf"/>`
const head = `<g class="head">
  <use href="#head"/><use class="bun" href="#bun"/><use class="tuft" href="#tuft"/>
  <use class="cap" href="#cap"/><use class="beanie" href="#beanie"/>
  <use class="sprout" href="#sprout"/><use class="bow" href="#bow"/>
  <path class="eye" d="M33 21h2v3h-2z"/>
</g>`

export const portrait = `<svg viewBox="6 0 44 44" shape-rendering="crispEdges">${torso}${head}</svg>`

export const walker = `<svg viewBox="0 0 56 56" shape-rendering="crispEdges">
  <path opacity=".18" d="M14 53h29v3H14z"/>
  <g class="stride"><use class="back-foot" href="#shoe" x="27" y="38"/><use class="front-foot" href="#shoe" x="21" y="38"/></g>
  <use href="#legs" class="sitting"/>
  <g class="body">
    ${torso}
    <use class="swing" href="#arm"/>
    <g class="drinking"><use href="#hand"/><use href="#sleeve"/><use href="#mug"/></g>
    ${head}
  </g>
</svg>`

const screen = {
  member: '<path fill="#c3afff" d="M63 20h3v1h1v3h-5v-3h1zM61 25h7v1h1v2h-9v-2h1z"/>',
  running: '<path fill="#70edc3" d="M57 20h5v1h-5zM59 22h7v1h-7zM59 24h3v1h-3zM57 26h8v1h-8z"/><path fill="#ffa58a" d="M64 20h4v1h-4zM64 24h7v1h-7z"/><path class="cursor" fill="white" d="M66 26h1v2h-1z"/>',
  starting: '<path fill="#868ebc" d="M57 23h15v3H57z"/><path class="progress" fill="#ffe180" d="M57 23h15v3H57z"/>',
  waiting: '<path fill="#ffd77b" d="M63 20h3v5h-3zM63 26h3v2h-3z"/>',
  idle: '<path fill="#82d9ff" d="M60 21h2v3h-2zM67 21h2v3h-2zM62 25h5v1h-5z"/>',
  failed: '<path fill="#ff8495" d="M61 20h2v2h-2zM66 20h2v2h-2zM63 22h3v3h-3zM61 25h2v2h-2zM66 25h2v2h-2z"/>',
  interrupted: '<path fill="#f5b9ff" d="M61 21h2v6h-2zM66 21h2v6h-2z"/>',
  stopped: '',
}

const fern = '<use href="#fern"/>'
const books = '<use href="#books"/>'
const lamp = '<use href="#lamp"/>'
const cup = '<use href="#cup"/>'
const accessories = [fern, books, lamp, cup, books, fern, lamp, cup, fern, cup, books, lamp]

export const workstation = (status: keyof typeof screen, index: number) => `
  <span class="scene" aria-hidden="true">
    <svg viewBox="0 0 96 60" shape-rendering="crispEdges" data-pose="${status}" data-facing="${index % 2 ? 'left' : 'right'}"></svg>
  </span>`

function deskParts(status: keyof typeof screen, index: number) {
  return `
      <path d="M85 37h12v5H85z"/><path fill="var(--edge, #ffd094)" d="M85 38h12v2H85z"/>
      <path opacity=".17" d="M3 52h13v2h70v2H68v1H12v-2H3z"/>
      <use href="#chair"/>
      <use class="seated" href="#legs"/>
      <use href="#desk"/>
      ${accessories[index % accessories.length]}
      ${screen[status]}
      ${status === 'failed' ? '<path class="smoke" fill="#a582ab" d="M60 13h5v3h-5zM64 9h4v4h-4zM59 5h6v3h-6z"/>' : ''}
      <g class="seated">
        ${torso}
        ${status === 'waiting'
          ? '<use class="waving" href="#wave"/>'
          : '<g class="far-arm"><path d="M30 31h6v1h8v4H30z"/><path fill="var(--shirt)" d="M31 32h4v1h8v2H31z"/><use href="#hand" x="5" y="-1"/></g>'}
        <g class="near-arm"><use href="#hand"/><use href="#sleeve"/></g>
        ${head}
      </g>`
}

function isPose(value: string): value is keyof typeof screen {
  return Object.hasOwn(screen, value)
}

// Keep the SVG viewport and keyboard target in place when the artwork is unloaded.
export function drawDesks(room: HTMLElement, nearby: boolean) {
  room.querySelectorAll<SVGSVGElement>('svg[data-pose]').forEach((svg, index) => {
    const pose = svg.dataset.pose
    if (!nearby) svg.replaceChildren()
    else if (pose && isPose(pose)) svg.innerHTML = deskParts(pose, index)
  })
}
