import type { OfficeState } from '../office'
import { conversationList, sameConversations } from './conversations.ts'
import { bindControls, byId } from './controls.ts'
import { floorMarkup } from './floor.ts'
import { officeLocale } from './locale.ts'
import { officeBreaks } from './breaks.ts'
import { teamGroups, teamSummary, type Roster } from './roster.ts'
import { bindRoster } from './roster-controls.ts'

export function officeView(language: string, savedRoster: unknown, persist: (value: Roster | null) => void) {
  const locale = officeLocale(language)
  const { text, time, updatedAt } = locale
  const floor = floorMarkup(text, updatedAt)
  const office = byId('office')
  const refreshBreaks = officeBreaks(office, text)
  const controls = bindControls(locale, render)
  const notice = byId('notice')
  const activeCount = byId('activeCount')
  const waitingCount = byId('waitingCount')
  const staffCount = byId('staffCount')
  const teamCount = byId('teamCount')
  const lastSync = byId('lastSync')
  const clock = byId('clock')
  const teamBoard = byId('teamBoard')
  let snapshot: OfficeState | undefined
  let conversations: ReturnType<typeof conversationList> | undefined
  const roster = bindRoster(text, savedRoster, persist, () => {
    if (controls.mode() === 'teams') render()
  })

  function render() {
    if (!snapshot) return
    const { teams } = snapshot
    const query = controls.query()
    if (controls.mode() === 'teams') {
      const groups = teamGroups(teams, roster.current(), controls.team(), query)
      const counts = teamSummary(groups)
      activeCount.textContent = String(counts.leads ?? '—')
      waitingCount.textContent = String(counts.missing)
      staffCount.textContent = String(counts.seats ?? '—')
      teamCount.textContent = String(counts.teams)
      office.setAttribute('aria-label', text(`${counts.teams} 个团队`, `${counts.teams} teams`))
      office.innerHTML = floor.teams(groups, teams.length > 0)
    } else {
      conversations ??= conversationList(snapshot.conversations)
      const rows = conversations.matching(controls.status(), query)
      activeCount.textContent = String(conversations.active)
      waitingCount.textContent = String(conversations.waiting)
      staffCount.textContent = String(conversations.total)
      teamCount.textContent = String(teams.length)
      office.setAttribute('aria-label', text(`${rows.length} 位员工`, `${rows.length} staff members`))
      office.innerHTML = rows.length ? floor.studios(rows) : floor.empty(controls.status() !== 'all' || !!query)
    }
    refreshBreaks()
  }

  let day = new Date().toDateString()
  function renderClock() {
    const now = new Date()
    clock.textContent = time(now)
    if (day === now.toDateString()) return
    day = now.toDateString()
    // Refresh dates at midnight without replacing focused or animated desks.
    office.querySelectorAll<HTMLElement>('[data-updated]').forEach(element => {
      element.textContent = updatedAt(Number(element.dataset.updated), now)
    })
  }

  function update(state: OfficeState) {
    const { teams } = state
    const teamsChanged = !snapshot || snapshot.teams.length !== teams.length
      || snapshot.teams.some((team, i) => team.id !== teams[i].id || team.name !== teams[i].name)
    const rowsChanged = !snapshot || !conversations || !sameConversations(snapshot.conversations, state.conversations)
    snapshot = state
    if (rowsChanged) conversations = undefined
    if (teamsChanged) {
      controls.setTeams(teams)
      teamBoard.innerHTML = floor.board(teams)
      roster.setTeams(teams)
    }
    if (controls.mode() === 'teams' ? teamsChanged : rowsChanged) render()
    else if (teamsChanged) teamCount.textContent = String(teams.length)
    lastSync.textContent = text(`上次同步 · ${time(state.generatedAt)}`, `Last sync · ${time(state.generatedAt)}`)
    lastSync.className = 'last-sync'
    notice.textContent = ''
    renderClock()
  }

  const showError = (error: unknown) => {
    notice.textContent = text('暂时无法读取办公室数据。请稍后重试。', 'Could not read office data. Try again shortly.')
    notice.className = 'notice error'
    lastSync.textContent = snapshot
      ? text('同步失败 · 显示上次数据', 'Sync failed · showing last data')
      : text('同步失败 · 等待重试', 'Sync failed · waiting to retry')
    lastSync.className = 'last-sync stale'
    console.error(error)
  }

  renderClock()
  window.setInterval(renderClock, 30000)
  return { update, showError, refreshButton: controls.refreshButton }
}
