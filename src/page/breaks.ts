import { orderDesks, takeBreak, type Destination } from './walk.ts'

export function animateStudio(room: HTMLElement, text: (zh: string, en: string) => string) {
  const labels = {
    coffee: text('倒咖啡', 'Coffee'), water: text('喝水', 'Water'), snack: text('买零食', 'Snack break'),
    sofa: text('发呆', 'Lounging'), washroom: text('洗手间', 'Restroom'), stroll: text('散步', 'Strolling'),
  }
  let desks: HTMLElement[] = []
  const commons = room.querySelector('.open-plan') && room.querySelector('.commons')
  const activities: Destination[] = ['coffee', 'sofa', 'water', 'washroom', 'stroll']
  const expanded = room.querySelector('.snack') !== null
  if (expanded) activities.push('snack')
  const active = new Set<ReturnType<typeof takeBreak>>()
  const limit = room.clientWidth < 480 ? 2 : 5
  let next = 850 + Math.random() * 900
  let frame = 0
  let last = performance.now()
  let seat = 0
  let choice = Math.floor(Math.random() * activities.length)

  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    if (now - last < 15) return
    const delta = Math.min(100, now - last)
    last = now
    for (const trip of active) {
      if (trip.advance(delta)) continue
      trip.finish()
      active.delete(trip)
      next = Math.max(next, 1200 + Math.random() * 1300)
    }
    next -= delta
    if (next > 0 || active.size >= Math.min(limit, Math.ceil(desks.length * .6))) return
    const trips = Array.from(active)
    while (trips.some(trip => trip.destination === activities[choice % activities.length])) choice++
    const local = commons && commons.getBoundingClientRect().bottom < 0
    const destination = local ? 'stroll' : activities[choice++ % activities.length]
    const pose = destination !== 'stroll' ? destination : Math.random() < .5 ? 'stretch'
      : expanded && Math.random() < .5 ? 'greet' : 'stroll'
    const label = pose === 'stretch' ? text('伸懒腰', 'Stretch')
      : pose === 'greet' ? text('打招呼', 'Waving') : labels[pose]
    while (trips.some(trip => trip.desk === desks[seat % desks.length])) seat++
    const desk = desks[seat++ % desks.length]
    active.add(takeBreak(room, desk, destination, label, pose))
    next = 1700 + Math.random() * 1500
  }

  function update(areas: Set<HTMLElement>) {
    const seats = Array.from(areas).flatMap(area => Array.from(area.querySelectorAll<HTMLElement>('.employee')))
    desks = seats.filter(desk => desk.hasAttribute('data-can-rest'))
    for (const trip of active) {
      if (desks.includes(trip.desk)) continue
      trip.finish()
      active.delete(trip)
    }
    if (!desks.length) return stop()
    orderDesks(room, seats)
    if (!frame) {
      seat = Math.floor(Math.random() * desks.length)
      last = performance.now()
      frame = requestAnimationFrame(tick)
    }
  }

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    for (const trip of active) trip.finish()
    active.clear()
  }
  return { update, stop }
}
