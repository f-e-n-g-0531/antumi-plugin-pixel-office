import { walker } from './sprites.ts'

const destinations = {
  coffee: { x: 36, y: 72, stay: 5200 },
  water: { x: 19, y: 72, stay: 4700 },
  sofa: { x: 46, y: 67, stay: 8400 },
  washroom: { x: 33, y: 65, stay: 4200 },
  stroll: { x: 0, y: 0, stay: 1700 },
}
export type Destination = keyof typeof destinations
type Point = { x: number; y: number }

function route(room: HTMLElement, desk: HTMLElement, destination: Destination, station: SVGSVGElement | null) {
  const origin = room.getBoundingClientRect()
  const scene = desk.querySelector('.scene svg')?.getBoundingClientRect()
  const common = room.querySelector('.commons')?.getBoundingClientRect()
  if (!scene || !common) throw new Error('Missing studio scenery')
  // Map the 96 × 60 desk and the 86-unit common area to the same floor.
  const unit = scene.width / 96
  const chair = { x: scene.left - origin.left + 28 * unit, y: scene.top - origin.top + 55 * unit }
  const aisle = desk.getBoundingClientRect().left - origin.left - 13 * unit
  const lane = common.bottom - origin.top + (destination === 'sofa' || destination === 'coffee' ? 8 : 32) * unit
  const steps = [chair, { x: aisle, y: chair.y }, { x: aisle, y: lane }]
  const stop = destinations[destination]
  if (station) {
    const bounds = station.getBoundingClientRect()
    const x = bounds.left - origin.left + stop.x * bounds.height / 86
    const feet = destination === 'sofa' ? 55 * bounds.height / 86 + 11 * unit : stop.y * bounds.height / 86
    steps.push({ x, y: lane }, { x, y: bounds.top - origin.top + feet })
  } else {
    const x = origin.width * (aisle < origin.width / 2 ? .8 : .2)
    steps.push({ x, y: lane })
  }
  return { steps, unit }
}

export function takeBreak(room: HTMLElement, desk: HTMLElement, destination: Destination, activity: string) {
  const station = room.querySelector<SVGSVGElement>('.' + destination)
  if (!station && destination !== 'stroll') throw new Error('Missing station: ' + destination)
  const { steps, unit } = route(room, desk, destination, station)
  const actor = document.createElement('div')
  actor.setAttribute('aria-hidden', 'true')
  actor.className = 'walker walking ' + desk.dataset.look
  actor.innerHTML = walker
  const label = document.createElement('span')
  label.textContent = activity
  actor.append(label)
  actor.style.width = 56 * unit + 'px'
  room.append(actor)
  desk.classList.add('away')
  desk.dataset.activity = activity
  let position = steps[0]
  let index = 1
  let direction = 1
  let remaining = 0
  const speed = (.082 + Math.random() * .026) * unit

  function draw(point: Point) {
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
      direction = -1
      index--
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
      if (index === 0) return false
      if (index === steps.length - 1) {
        remaining = destinations[destination].stay
        actor.classList.remove('walking', 'left')
        actor.dataset.rest = destination
        station?.classList.add('busy')
      } else index += direction
    }
    return true
  }

  function finish() {
    station?.classList.remove('busy')
    actor.remove()
    desk.classList.remove('away')
    delete desk.dataset.activity
  }
  return { desk, destination, advance, finish }
}
