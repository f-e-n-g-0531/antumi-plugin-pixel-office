import { walker } from './sprites.ts'
import { appearance } from './wardrobe.ts'

const destinations = {
  coffee: { x: 36, y: 72, stay: 5200 },
  snack: { x: 24, y: 76, stay: 4300 },
  water: { x: 19, y: 72, stay: 4700 },
  sofa: { x: 46, y: 67, stay: 8400 },
  washroom: { x: 33, y: 65, stay: 4200 },
  stroll: { x: 0, y: 0, stay: 1700 },
}
export type Destination = keyof typeof destinations
type Point = { x: number; y: number }

// Compare floor contact points, independent of hats, nameplates and departure order.
const depth = (feet: number) => String(Math.round(feet * 16))

function chairPosition(desk: HTMLElement, origin: Point) {
  const svg = desk.querySelector<SVGSVGElement>('.scene svg')
  if (!svg) throw new Error('Missing desk scenery')
  const scene = svg.getBoundingClientRect()
  const left = desk.dataset.facing === 'left'
  const unit = scene.width / 96
  return { unit, left, chair: { x: scene.left - origin.x + (left ? 68 : 28) * unit, y: scene.top - origin.y + 55 * unit } }
}

export function orderDesks(room: HTMLElement, desks: HTMLElement[]) {
  const origin = room.getBoundingClientRect()
  const layers = desks.map(desk => depth(chairPosition(desk, origin).chair.y))
  desks.forEach((desk, i) => { desk.style.zIndex = layers[i] })
}

function route(room: HTMLElement, desk: HTMLElement, destination: Destination, station: SVGSVGElement | null) {
  const origin = room.getBoundingClientRect()
  const common = room.querySelector('.commons')?.getBoundingClientRect()
  if (!common) throw new Error('Missing studio scenery')
  // Map the 96 × 60 desk and the 86-unit common area to the same floor.
  const { unit: deskUnit, chair, left } = chairPosition(desk, origin)
  // On narrow floors, the common area scales down faster than the desks.
  const unit = Math.min(deskUnit, common.height / 64)
  const bounds = (desk.closest('.island') ?? desk).getBoundingClientRect()
  const edge = (left ? bounds.right : bounds.left) - origin.left
  const aisle = Math.max(21 * unit, Math.min(origin.width - 21 * unit, edge))
  // On a long team floor, stroll along the aisle above the current row.
  const lane = !station && desk.closest('.open-plan') ? bounds.top - 48 : common.bottom
  const far = lane - origin.top + 8 * unit
  const near = lane - origin.top + 32 * unit
  const stop = destinations[destination]
  let target: Point
  if (station) {
    const bounds = station.getBoundingClientRect()
    const x = bounds.left - origin.left + stop.x * bounds.height / 86
    const feet = destination === 'sofa' ? 55 * bounds.height / 86 + 11 * unit : stop.y * bounds.height / 86
    target = { x: destination === 'snack' ? x - 19 * unit : x, y: bounds.top - origin.top + feet }
  } else {
    const x = origin.width * (aisle < origin.width / 2 ? .8 : .2)
    target = { x, y: (near + far) / 2 }
  }
  // Opposite directions use separate lanes on both legs of the trip.
  const [out, back] = target.x > aisle ? [near, far] : [far, near]
  const turn = { x: aisle, y: chair.y }
  const steps = [chair, turn, { x: aisle, y: out }, { x: target.x, y: out },
    target, { x: target.x, y: back }, { x: aisle, y: back }, turn, chair]
  return { steps, unit, target }
}

export function takeBreak(room: HTMLElement, desk: HTMLElement, destination: Destination, activity: string, pose: Destination | 'stretch' | 'greet' = destination) {
  const station = destination === 'stroll' ? null : room.querySelector<SVGSVGElement>('.' + destination)
  if (!station && destination !== 'stroll') throw new Error('Missing station: ' + destination)
  const { steps, unit, target: stop } = route(room, desk, destination, station)
  const actor = document.createElement('div')
  actor.setAttribute('aria-hidden', 'true')
  actor.onclick = () => desk.click()
  actor.dataset.person = desk.dataset.person
  if (desk.dataset.favorite !== undefined) actor.dataset.favorite = ''
  const { look, seed } = appearance(desk.dataset.person ?? '', desk.dataset.outfit)
  actor.className = 'walker walking ' + look
  actor.innerHTML = walker(seed)
  const label = document.createElement('span')
  label.textContent = activity
  if (stop.y < 57 * unit + 22) label.className = 'below'
  actor.append(label)
  actor.style.width = 56 * unit + 'px'
  room.append(actor)
  desk.classList.add('away')
  let position = steps[0]
  let index = 1
  let remaining = 0
  const speed = (.082 + Math.random() * .026) * unit

  function draw(point: Point) {
    if (point.y !== position.y || !actor.style.zIndex) actor.style.zIndex = depth(point.y)
    actor.style.transform = `translate(${Math.round(point.x - 28 * unit)}px, ${Math.round(point.y - 55 * unit)}px)`
    position = point
  }
  draw(position)

  function advance(delta: number) {
    if (remaining > 0) {
      remaining -= delta
      if (remaining > 0) return true
      station?.classList.remove('busy')
      delete actor.dataset.rest
      actor.classList.add('walking')
    }
    const target = steps[index]
    const dx = target.x - position.x
    const dy = target.y - position.y
    const distance = Math.hypot(dx, dy)
    if (dx) actor.classList.toggle('left', dx < 0)
    if (distance > speed * delta) {
      const fraction = speed * delta / distance
      draw({ x: position.x + dx * fraction, y: position.y + dy * fraction })
    } else {
      draw(target)
      if (++index === steps.length) return false
      if (target === stop) {
        remaining = destinations[destination].stay
        actor.classList.remove('walking', 'left')
        actor.dataset.rest = pose
        station?.classList.add('busy')
      }
    }
    return true
  }

  function finish() {
    station?.classList.remove('busy')
    actor.remove()
    desk.classList.remove('away')
  }
  return { desk, destination, advance, finish }
}
