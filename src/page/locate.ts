import { byId, control } from './controls.ts'
import type { OfficeLocale } from './locale'

export function bindLocator(office: HTMLElement, text: OfficeLocale['text'], restore: () => void) {
  const open = control('locate', HTMLButtonElement)
  const dialog = control('finder', HTMLDialogElement)
  const results = byId('matches')
  const search = control('searchInput', HTMLInputElement)
  open.textContent = text('定位', 'Locate')
  byId('finderTitle').textContent = text('定位到完整楼层', 'Find on full floor')
  byId('finderClose').textContent = text('取消', 'Cancel')
  let target: HTMLButtonElement | undefined
  let marked: HTMLElement | undefined
  let timeout = 0
  function clear() {
    window.clearTimeout(timeout)
    marked?.classList.remove('located')
    marked = target = undefined
  }
  function seats() { return Array.from(office.querySelectorAll<HTMLButtonElement>('.employee')) }
  function show(seat: HTMLButtonElement) {
    clear()
    target = seat
    const walker = Array.from(seat.closest('.studio')!.querySelectorAll<HTMLElement>('.walker'))
      .find(actor => actor.dataset.person === seat.dataset.person && actor.dataset.rest !== 'washroom')
    marked = walker ?? seat
    marked.classList.add('located')
    marked.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
    seat.focus({ preventScroll: true })
    timeout = window.setTimeout(clear, 2400)
  }
  function choose(id: string) {
    dialog.close()
    restore()
    const found = seats().find(seat => seat.dataset.person === id)
    if (found) show(found)
    else open.focus()
  }
  function find() {
    const all = seats()
    if (!all.length) return
    if (all.length === 1) return choose(all[0].dataset.person!)
    // Build the picker only on request; results use the same full, filtered data as keyboard navigation.
    const buttons = all.map(seat => {
      const item = document.createElement('button')
      item.type = 'button'
      item.dataset.person = seat.dataset.person
      item.textContent = `${seat.dataset.name} · ${seat.dataset.context}`
      return item
    })
    results.replaceChildren(...buttons)
    dialog.showModal()
    buttons[0].focus()
  }
  open.addEventListener('click', find)
  search.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && !open.disabled) {
      e.preventDefault()
      find()
    }
  })
  results.addEventListener('click', e => {
    if (e.target instanceof HTMLButtonElement) choose(e.target.dataset.person!)
  })
  dialog.addEventListener('close', () => results.replaceChildren())
  return () => {
    open.disabled = !office.querySelector('.employee')
    if (!target || target.isConnected) return
    const old = target
    clear()
    const next = seats().find(el => el.dataset.person === old.dataset.person &&
      el.classList.contains('member') === old.classList.contains('member'))
    if (next && !dialog.open && document.activeElement === document.body) show(next)
  }
}
