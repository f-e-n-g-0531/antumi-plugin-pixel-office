import { animateStudio } from './breaks.ts'
import type { OfficeLocale } from './locale'
import { drawDesks } from './sprites.ts'

function areas(section: Element) {
  if (section instanceof HTMLElement && section.matches('.studio')) return [section]
  const room = section.querySelector<HTMLElement>('.studio')
  if (!room) return []
  const plan = room.querySelector('.open-plan')
  return plan ? Array.from(plan.querySelectorAll<HTMLElement>('.island')) : [room]
}

export function bindRooms(office: HTMLElement, text: OfficeLocale['text'], animations: boolean) {
  const running = new Map<HTMLElement, ReturnType<typeof animateStudio>>()
  const visible = new Map<HTMLElement, Set<HTMLElement>>()
  let previous: string[] = []

  function stop(room: HTMLElement) {
    running.get(room)?.stop()
    running.delete(room)
    visible.get(room)?.forEach(area => area.classList.remove('in-view'))
  }

  function syncRoom(room: HTMLElement) {
    const parts = visible.get(room)
    if (!parts?.size || document.hidden || !animations) {
      stop(room)
      if (!parts?.size) visible.delete(room)
      return
    }
    parts.forEach(area => area.classList.add('in-view'))
    const animation = running.get(room) ?? animateStudio(room, text)
    running.set(room, animation)
    animation.update(parts)
  }
  const sync = () => visible.forEach((_, room) => syncRoom(room))

  // Both observers can report an area for the first time in the same frame.
  const loaded = new WeakSet<HTMLElement>()
  function prepare(area: HTMLElement) {
    if (loaded.has(area)) return
    drawDesks(area, true)
    loaded.add(area)
  }
  const nearby = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!(target instanceof HTMLElement) || !office.contains(target)) continue
      if (isIntersecting) prepare(target)
      else if (loaded.delete(target)) drawDesks(target, false)
    }
  }, { rootMargin: '320px 0px' })
  const viewport = new IntersectionObserver(entries => {
    const changed = new Set<HTMLElement>()
    for (const { target, isIntersecting } of entries) {
      if (!(target instanceof HTMLElement) || !office.contains(target)) continue
      const room = target.closest<HTMLElement>('.studio')
      if (!room) continue
      if (isIntersecting) {
        prepare(target)
        if (!visible.has(room)) visible.set(room, new Set())
        visible.get(room)?.add(target)
      } else if (visible.get(room)?.delete(target)) {
        target.classList.remove('in-view')
      } else continue
      changed.add(room)
    }
    changed.forEach(syncRoom)
  })

  let width = 0
  new ResizeObserver(([entry]) => {
    if (width === entry.contentRect.width) return
    width = entry.contentRect.width
    running.forEach((_, room) => stop(room))
    sync()
  }).observe(office)
  document.addEventListener('visibilitychange', sync)

  function setAnimations(enabled: boolean) {
    animations = enabled
    if (!enabled) clearEffects()
    sync()
  }

  function detach(section: Element) {
    for (const area of areas(section)) {
      nearby.unobserve(area)
      viewport.unobserve(area)
      const room = area.closest<HTMLElement>('.studio')
      if (!room || !visible.has(room)) continue
      stop(room)
      visible.delete(room)
    }
    section.remove()
  }

  // Each string describes one top-level section. Keep live DOM out of comparisons.
  function render(sections: string[]) {
    const current = Array.from(office.children)
    for (let i = 0; i < current.length; i++) {
      if (previous[i] === sections[i]) continue
      if (sections[i]) current[i].insertAdjacentHTML('beforebegin', sections[i])
      detach(current[i])
    }
    if (sections.length > current.length) {
      office.insertAdjacentHTML('beforeend', sections.slice(current.length).join(''))
    }
    sections.forEach((html, i) => {
      if (previous[i] === html) return
      for (const area of areas(office.children[i])) {
        nearby.observe(area)
        viewport.observe(area)
      }
    })
    previous = sections
  }
  // Consume new snapshot effects once, after the viewport observer has mounted the seats.
  let frame = 0
  const clearEffects = () => {
    cancelAnimationFrame(frame)
    office.querySelectorAll<HTMLElement>('[data-reaction]').forEach(el => delete el.dataset.reaction)
  }
  function react(changes: ReadonlyMap<string, string>) {
    clearEffects()
    if (document.hidden || !animations) return
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (document.hidden || !animations) return
        office.querySelectorAll<HTMLElement>('.in-view .employee:not(.member)').forEach(seat => {
          const reaction = changes.get(seat.dataset.person!)
          if (reaction) seat.dataset.reaction = reaction
        })
      })
    })
  }
  const finish = (event: AnimationEvent) => {
    if (event.animationName === 'react' && event.target instanceof HTMLElement) delete event.target.dataset.reaction
  }
  office.addEventListener('animationend', finish)
  office.addEventListener('animationcancel', finish)
  document.addEventListener('visibilitychange', clearEffects)
  return { render, react, setAnimations }
}
