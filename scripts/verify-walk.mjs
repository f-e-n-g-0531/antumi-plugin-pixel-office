import assert from 'node:assert/strict'
import { orderDesks, takeBreak } from '../src/page/walk.ts'

// Walk between two rows with the nearer walker added first.
const element = (x, y, width = 96, height = 60) => ({
  getBoundingClientRect: () => ({ x, y, left: x, top: y, bottom: y + height, width, height }),
  style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
  setAttribute() {}, append() {}, remove() {},
})
globalThis.document = { createElement: () => element() }
const room = element(30, -100, 800, 500)
const desks = [element(100, 40), element(600, 40), element(100, 200)]
for (const desk of desks) desk.querySelector = () => desk
room.querySelectorAll = () => desks
room.querySelector = selector => selector === '.commons' ? element(30, -100, 800, 86) : null
const walkers = []
room.append = actor => walkers.push(actor)
const z = node => Number(node.style.zIndex)
orderDesks(room)
assert.ok(z(desks[2]) > z(desks[0]))
const trips = desks.slice(0, 2).map(desk => takeBreak(room, desk, 'stroll', 'Stroll'))
const [right, left] = walkers
assert.equal(z(right), z(desks[0]))
// Each large step reaches exactly one waypoint regardless of walking speed.
const advance = () => trips.forEach(trip => trip.advance(30000))
advance()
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
