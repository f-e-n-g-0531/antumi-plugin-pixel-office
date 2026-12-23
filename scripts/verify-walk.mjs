import assert from 'node:assert/strict'
import { orderDesks, takeBreak } from '../src/page/walk.ts'
import { drawDesks } from '../src/page/sprites.ts'

const seats = ['running', 'waiting', 'failed', 'member'].map(pose => ({
  dataset: { pose }, innerHTML: '', replaceChildren() { this.innerHTML = '' },
}))
const studio = { querySelectorAll: () => seats }
drawDesks(studio, true)
const artwork = seats.map(seat => seat.innerHTML)
for (const seat of seats) assert.match(seat.innerHTML, /href="#chair"/)
for (const item of ['lamp', 'cup', 'fern', 'books', 'wave']) assert.ok(artwork.join('').includes('href="#' + item + '"'))
drawDesks(studio, false)
assert.ok(seats.every(seat => !seat.innerHTML))
drawDesks(studio, true)
assert.deepEqual(seats.map(seat => seat.innerHTML), artwork)

// Walk between two rows with the nearer walker added first.
const element = (x, y, width = 96, height = 60) => ({
  getBoundingClientRect: () => ({ x, y, left: x, right: x + width, top: y, bottom: y + height, width, height }),
  style: {}, dataset: {}, closest() { return null }, classList: { add() {}, remove() {}, toggle() {} },
  setAttribute() {}, append() {}, remove() {},
})
globalThis.document = { createElement: () => element() }
const room = element(30, -100, 800, 500)
const desks = [element(100, 40), element(600, 40), element(100, 200)]
for (const desk of desks) {
  desk.querySelector = () => desk
  desk.closest = selector => selector === '.island' ? element(80, 40, 640) : null
}
desks[1].dataset.facing = 'left'
room.querySelectorAll = () => desks
room.querySelector = selector => selector === '.commons' ? element(30, -100, 800, 86) : null
const walkers = []
room.append = actor => walkers.push(actor)
const z = node => Number(node.style.zIndex)
orderDesks(room)
assert.ok(z(desks[2]) > z(desks[0]))
const trips = desks.slice(0, 2).map(desk => takeBreak(room, desk, 'stroll', 'Stroll'))
const [right, left] = walkers
let clicked
desks.forEach(desk => { desk.click = () => { clicked = desk } })
left.onclick()
assert.equal(clicked, desks[1])
right.onclick()
assert.equal(clicked, desks[0])
assert.equal(left.style.transform, 'translate(610px, 140px)')
assert.equal(z(right), z(desks[0]))
// Each large step reaches exactly one waypoint regardless of walking speed.
const advance = () => trips.forEach(trip => trip.advance(30000))
advance()
assert.equal(left.style.transform, 'translate(662px, 140px)')
assert.equal(right.style.transform, 'translate(22px, 140px)')
advance()
assert.ok(z(desks[0]) > z(right) && z(right) > z(left))
advance()
advance()
assert.equal(right.dataset.rest, 'stroll')
advance()
assert.ok(z(left) > z(right))
advance()
advance()
advance()
assert.equal(z(right), z(desks[0]))
trips.forEach(trip => trip.finish())
console.log('Desks and passing walkers follow foot position in both directions OK')
