import { orderDesks, takeBreak, type Destination } from './walk.ts'

export function animateStudio(room: HTMLElement, text: (zh: string, en: string) => string) {
  const labels = {
    coffee: text('倒咖啡', 'Coffee'), water: text('喝水', 'Water'),
    sofa: text('发呆', 'Lounging'), washroom: text('洗手间', 'Restroom'), stroll: text('散步', 'Strolling'),
  }
  const desks = Array.from(room.querySelectorAll<HTMLElement>('[data-can-rest]'))
  if (!desks.length) return () => {}
  orderDesks(room)
  const activities: Destination[] = ['coffee', 'sofa', 'water', 'washroom', 'stroll']
  const active = new Set<ReturnType<typeof takeBreak>>()
  const limit = Math.min(room.clientWidth < 480 ? 2 : activities.length, Math.ceil(desks.length * .6))
  let next = 850 + Math.random() * 900
  let frame = 0
  let last = performance.now()
  let seat = Math.floor(Math.random() * desks.length)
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
    if (next > 0 || active.size >= limit) return
    const trips = Array.from(active)
    while (trips.some(trip => trip.destination === activities[choice % activities.length])) choice++
    const destination = activities[choice++ % activities.length]
    while (trips.some(trip => trip.desk === desks[seat % desks.length])) seat++
    const desk = desks[seat++ % desks.length]
    active.add(takeBreak(room, desk, destination, labels[destination]))
    next = 1700 + Math.random() * 1500
  }
  frame = requestAnimationFrame(tick)
  return () => {
    cancelAnimationFrame(frame)
    for (const trip of active) trip.finish()
  }
}
