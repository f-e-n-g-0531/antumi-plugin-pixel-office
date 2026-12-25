import type { OfficeState } from '../office'
import { agentStatuses, conversationList, sameConversations, transitions } from './conversations.ts'
import { bindControls, byId } from './controls.ts'
import { floorMarkup } from './floor.ts'
import { officeLocale } from './locale.ts'
import { bindRooms } from './rooms.ts'
import { teamGroups, teamSummary, type Roster } from './roster.ts'
import { bindRoster } from './roster-controls.ts'
import { bindProfile } from './profile.ts'
import { bindLocator } from './locate.ts'
import { readSettings, savedOffice } from './page-state.ts'
import { bindStudio } from './preview/studio.ts'

declare const __PREVIEW__: boolean

export function officeView(language: string, savedState: unknown, persist: (value: unknown) => void) {
  const locale = officeLocale(language)
  const { text, time } = locale
  const studio = __PREVIEW__ ? bindStudio(text, savedState, () => {
    savePreferences()
    render()
  }) : undefined
  const floor = floorMarkup(text, studio?.outfits)
  const office = byId('office')
  const settings = readSettings(savedState)
  const { favorites } = settings
  const rooms = bindRooms(office, text, settings.animations)
  const animationError = byId('animationError')
  const favoriteError = byId('favoriteError')
  document.body.classList.toggle('animations-off', !settings.animations)
  const controls = bindControls(locale, render, settings.animations, enabled => {
    settings.animations = enabled
    document.body.classList.toggle('animations-off', !enabled)
    rooms.setAnimations(enabled)
    savePreferences()
  })
  const refreshLocator = bindLocator(office, text, controls.restoreFloor)
  const refreshProfile = bindProfile(office, locale, id => {
    if (favorites.has(id)) favorites.delete(id)
    else favorites.add(id)
    conversations = undefined
    savePreferences()
    render()
  }, studio?.customize)
  const notice = byId('notice')
  const activeCount = byId('activeCount')
  const waitingCount = byId('waitingCount')
  const staffCount = byId('staffCount')
  const teamCount = byId('teamCount')
  const leadCount = byId('leadCount')
  const matchCount = byId('matchCount')
  const lastSync = byId('lastSync')
  const clock = byId('clock')
  let snapshot: OfficeState | undefined
  let conversations: ReturnType<typeof conversationList> | undefined
  let statuses = new Map<string, import('./conversations.ts').MemberStatus>()
  function saveState(value: Roster | null) {
    persist(savedOffice(value, settings.animations, favorites, studio?.extras()))
    animationError.textContent = favoriteError.textContent = ''
  }
  function savePreferences() {
    try {
      saveState(roster.current())
      roster.clearSaveError()
    } catch {
      animationError.textContent = favoriteError.textContent = text('设置仅本次有效，原有数据未被覆盖。', 'Session only. Previously saved data retained.')
    }
  }
  const roster = bindRoster(text, settings.roster, saveState, () => {
    if (controls.mode() === 'teams') render()
  })

  function render() {
    if (!snapshot) return
    const focused = document.activeElement
    const { teams } = snapshot
    const query = controls.query()
    matchCount.hidden = controls.mode() === 'teams'
    if (controls.mode() === 'teams') {
      const groups = teamGroups(teams, roster.current(), controls.team(), query, statuses)
      const counts = teamSummary(groups)
      // The host exposes neither member activity nor a conversation-to-member mapping.
      activeCount.textContent = text('暂不可用', 'Unavailable')
      leadCount.textContent = String(counts.leads ?? '—')
      waitingCount.textContent = String(counts.missing)
      staffCount.textContent = String(counts.seats ?? '—')
      teamCount.textContent = String(counts.teams)
      office.setAttribute('aria-label', text(`${counts.teams} 个团队`, `${counts.teams} teams`))
      rooms.render(floor.teams(groups, teams.length > 0))
    } else {
      conversations ??= conversationList(snapshot.conversations, favorites)
      const rows = conversations.matching(controls.status(), query)
      activeCount.textContent = String(conversations.active)
      waitingCount.textContent = String(conversations.waiting)
      staffCount.textContent = String(conversations.total)
      teamCount.textContent = String(teams.length)
      for (const key of ['attention', 'failed', 'interrupted'] as const) {
        byId(key + 'Count').textContent = String(conversations[key])
      }
      matchCount.textContent = text('显示 ', 'Showing ') + `${rows.length} / ${conversations.total}`
      office.setAttribute('aria-label', text(`${rows.length} 位员工`, `${rows.length} staff members`))
      rooms.render(rows.length ? floor.studios(rows) : [floor.empty(controls.status() !== 'all' || !!query)])
    }
    refreshLocator()
    refreshProfile(focused)
  }

  function renderClock() {
    const now = new Date()
    clock.textContent = time(now)
    studio?.updateTime(now)
    refreshProfile()
  }

  let live = false
  document.addEventListener('visibilitychange', () => {
    live = false
    if (!document.hidden) renderClock()
  })
  function update(state: OfficeState) {
    const { teams } = state
    const teamsChanged = !snapshot || snapshot.teams.length !== teams.length
      || snapshot.teams.some((team, i) => team.id !== teams[i].id || team.name !== teams[i].name)
    const rowsChanged = !snapshot || !sameConversations(snapshot.conversations, state.conversations)
    const changes = snapshot && live && settings.animations && controls.mode() === 'conversations' && rowsChanged
      ? transitions(snapshot.conversations, state.conversations) : undefined
    live = !document.hidden
    snapshot = state
    if (rowsChanged) {
      conversations = undefined
      statuses = agentStatuses(state.conversations)
    }
    if (teamsChanged) {
      controls.setTeams(teams)
      roster.setTeams(teams)
    }
    if (controls.mode() === 'teams' ? teamsChanged || rowsChanged : rowsChanged) render()
    else if (teamsChanged) teamCount.textContent = String(teams.length)
    if (changes?.size) rooms.react(changes)
    lastSync.textContent = text(`上次同步 · ${time(state.generatedAt)}`, `Last sync · ${time(state.generatedAt)}`)
    lastSync.className = 'last-sync'
    notice.textContent = ''
    clock.textContent = time(new Date())
  }

  const showError = (error: unknown) => {
    live = false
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
