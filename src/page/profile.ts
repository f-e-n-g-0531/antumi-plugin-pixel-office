import { byId, control } from './controls.ts'
import type { OfficeLocale } from './locale'
import { portrait } from './sprites.ts'
import { appearance } from './wardrobe.ts'

export function bindProfile(office: HTMLElement, { text, updatedAt }: OfficeLocale) {
  const dialog = control('profile', HTMLDialogElement)
  const close = byId('profileClose')
  const avatar = byId('profilePortrait')
  close.setAttribute('aria-label', text('关闭', 'Close'))
  byId('profileTimeLabel').textContent = text('更新时间', 'Updated')
  let selected: HTMLButtonElement | undefined

  function show(button: HTMLButtonElement) {
    selected = button
    const { person, name, context, status, updated } = button.dataset
    const { look, seed } = appearance(person ?? '')
    const member = button.classList.contains('member')
    avatar.className = look
    avatar.innerHTML = portrait(seed)
    byId('profileName').textContent = name ?? ''
    byId('profileStatusLabel').textContent = member ? text('角色', 'Role') : text('状态', 'Status')
    byId('profileStatus').textContent = status ?? ''
    byId('profileContextLabel').textContent = member ? text('所属团队', 'Team') : text('会话', 'Conversation')
    byId('profileContext').textContent = context ?? ''
    byId('profileTimeRow').hidden = member
    byId('profileTime').textContent = member ? '' : updatedAt(Number(updated))
    if (!dialog.open) dialog.showModal()
  }

  office.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest('button.employee')
    if (button instanceof HTMLButtonElement) show(button)
  })
  close.addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close()
  })
  dialog.addEventListener('close', () => {
    selected?.focus({ preventScroll: true })
    selected = undefined
  })

  // Refreshes can reorder desks while the same person's profile is open.
  return () => {
    if (!dialog.open || !selected) return
    const key = selected.dataset.person
    const current = selected.isConnected ? selected :
      Array.from(office.querySelectorAll<HTMLButtonElement>('button.employee')).find(button => button.dataset.person === key)
    if (current) show(current)
    else dialog.close()
  }
}
