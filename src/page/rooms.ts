import { animateStudio } from './breaks.ts'
import type { OfficeLocale } from './locale'
import { drawDesks } from './sprites.ts'

function studio(section: Element) {
  return section.matches('.studio') ? section : section.querySelector('.studio')
}

export function bindRooms(office: HTMLElement, text: OfficeLocale['text']) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const running = new Map<HTMLElement, () => void>()
  const visible = new Set<HTMLElement>()
  let previous: string[] = []

  function stop(room: HTMLElement) {
    running.get(room)?.()
    running.delete(room)
    room.classList.remove('in-view')
  }

  function sync() {
    for (const room of visible) {
      if (document.hidden || motion.matches) stop(room)
      else if (!running.has(room)) {
        room.classList.add('in-view')
        running.set(room, animateStudio(room, text))
      }
    }
  }

  // Prepare graphics just ahead of scrolling. Only visible rooms run animations.
  const nearby = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (target instanceof HTMLElement && office.contains(target)) drawDesks(target, isIntersecting)
    }
  }, { rootMargin: '320px 0px' })
  const viewport = new IntersectionObserver(entries => {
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

  let width = 0
  new ResizeObserver(([entry]) => {
    if (width === entry.contentRect.width) return
    width = entry.contentRect.width
    visible.forEach(stop)
    sync()
  }).observe(office)
  document.addEventListener('visibilitychange', sync)
  motion.addEventListener('change', sync)

  function detach(section: Element) {
    const room = studio(section)
    if (room instanceof HTMLElement) {
      nearby.unobserve(room)
      viewport.unobserve(room)
      visible.delete(room)
      stop(room)
    }
    section.remove()
  }

  // Each string describes one top-level section. Keep live DOM out of comparisons.
  return (sections: string[]) => {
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
      const room = studio(office.children[i])
      if (room) {
        nearby.observe(room)
        viewport.observe(room)
      }
    })
    previous = sections
  }
}
