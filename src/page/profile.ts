import { byId, control } from './dom.ts'
import type { OfficeLocale } from './locale'
import { portrait } from './sprites.ts'
import { appearance } from './wardrobe.ts'

export function bindProfile(office: HTMLElement, { text, updatedAt, elapsed }: OfficeLocale, customize?: (person: string, member: boolean) => void) {
  byId('profileKindLabel').textContent = text('类型', 'Type')
  const dialog = control('profile', HTMLDialogElement)
  const avatar = byId('profilePortrait')
  const star = byId('profileStar')
  byId('profileDismiss').textContent = text('按 Esc 或点击窗外关闭', 'Press Esc or click outside to close')
  byId('profileTimeLabel').textContent = text('更新时间', 'Updated')
  let selected: HTMLButtonElement | undefined

  function show(button: HTMLButtonElement) {
    selected = button
    const { person = '', name, context, status, updated } = button.dataset
    const member = button.classList.contains('member')
    customize?.(person, member)
    const { look, seed } = appearance(person, button.dataset.outfit)
    avatar.className = look
    avatar.innerHTML = portrait(seed)
    byId('profileName').textContent = name ?? ''
    byId('profileStatusLabel').textContent = member ? text('角色', 'Role') : text('状态', 'Status')
    byId('profileStatus').textContent = status ?? ''
    byId('profileContextLabel').textContent = member ? text('所属团队', 'Team') : text('会话', 'Conversation')
    byId('profileContext').textContent = context ?? ''
    byId('profileTimeRow').hidden = byId('profileKindRow').hidden = member
    byId('profileKind').textContent = button.hasAttribute('data-task') ? text('关联任务', 'Task-linked') : text('普通会话', 'Regular')
    star.hidden = member || !button.hasAttribute('data-favorite')
    star.textContent = star.hidden ? '' : text('★ 已关注', '★ Starred')
    byId('profileTime').textContent = member ? '' : updatedAt(Number(updated))
    byId('profileElapsed').textContent = member ? '' : elapsed(Number(updated))
    if (!dialog.open) dialog.showModal()
  }

  office.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return
    const button = event.target.closest('button.employee')
    if (button instanceof HTMLButtonElement) show(button)
  })
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close()
  })
  function currentSeat(previous: HTMLButtonElement) {
    if (previous.isConnected) return previous
    return Array.from(office.querySelectorAll<HTMLButtonElement>('button.employee')).find(button =>
      button.dataset.person === previous.dataset.person && button.classList.contains('member') === previous.classList.contains('member'))
  }
  function restoreFocus(previous: HTMLButtonElement) {
    const fallback = office.classList.contains('team-floor') ? 'teamFilter' : 'statusFilter'
    const target = currentSeat(previous) ?? byId(fallback)
    target.focus({ preventScroll: true })
  }
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    if (selected) restoreFocus(selected)
    selected = undefined
  })

  // A room replacement can detach either the open profile's seat or a keyboard user's seat.
  return (focused?: Element | null) => {
    if (dialog.open && selected) {
      const current = currentSeat(selected)
      if (current) show(current)
      else dialog.close()
    } else if (focused instanceof HTMLButtonElement && focused.matches('.employee')
      && !focused.isConnected && document.activeElement === document.body) {
      restoreFocus(focused)
    }
  }
}
