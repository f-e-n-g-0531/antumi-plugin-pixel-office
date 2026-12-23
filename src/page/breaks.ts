import { orderDesks, takeBreak, type Destination } from './walk.ts'

function animateStudio(room: HTMLElement, labels: Record<Destination, string>) {
  const desks = Array.from(room.querySelectorAll<HTMLElement>('[data-can-rest]'))
  if (!desks.length) return () => {}
  orderDesks(room)
  const activities: Destination[] = ['coffee', 'sofa', 'water', 'washroom', 'stroll']
  const active = new Set<ReturnType<typeof takeBreak>>()
  const limit = Math.min(activities.length, room.clientWidth < 480 ? 2 : 4, Math.ceil(desks.length * .6))
  let next = 850 + Math.random() * 900
  let frame = 0
  let last = performance.now()
  let seat = Math.floor(Math.random() * desks.length)
  let choice = Math.floor(Math.random() * activities.length)

  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    if (now - last < 32) return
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

// No animation loops for offscreen floors, hidden pages or reduced motion.
export function officeBreaks(office: HTMLElement, text: (zh: string, en: string) => string) {
  const labels = {
    coffee: text('倒咖啡', 'Coffee'), water: text('喝水', 'Water'),
    sofa: text('发呆', 'Lounging'), washroom: text('洗手间', 'Restroom'), stroll: text('散步', 'Strolling'),
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const running = new Map<HTMLElement, () => void>()
  const visible = new Set<HTMLElement>()
  function stop(room: HTMLElement) {
    running.get(room)?.()
    running.delete(room)
  }
  function sync() {
    for (const room of visible) {
      if (motion.matches || document.hidden) stop(room)
      else if (!running.has(room)) running.set(room, animateStudio(room, labels))
    }
  }
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!(target instanceof HTMLElement) || !office.contains(target)) continue
      if (isIntersecting) visible.add(target)
      else {
        visible.delete(target)
        stop(target)
      }
    }
    sync()
  })
  new ResizeObserver(() => {
    visible.forEach(stop)
    sync()
  }).observe(office)
  document.addEventListener('visibilitychange', sync)
  motion.addEventListener('change', sync)
  return () => {
    observer.disconnect()
    visible.forEach(stop)
    visible.clear()
    office.querySelectorAll('.studio').forEach(room => observer.observe(room))
  }
}
