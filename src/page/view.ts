import type { OfficeState } from '../office'
import { agentStatuses, conversationList, sameConversations, transitions } from './conversations.ts'
import { bindControls } from './controls.ts'
import { byId } from './dom.ts'
import { floorMarkup } from './floor.ts'
import { officeLocale } from './locale.ts'
import { bindRooms } from './rooms.ts'
import { teamGroups, teamSummary, type Roster } from './roster.ts'
import { bindRoster } from './roster-controls.ts'
import { bindProfile } from './profile.ts'
import { bindSearchJump } from './locate.ts'
import { readSettings, savedOffice } from './page-state.ts'
import { bindStudio } from './preview/studio.ts'
import { officeMood, officePulse } from './office-pulse.ts'
import { bindSyncStatus } from './sync-status.ts'

declare const __PREVIEW__: boolean

export function officeView(language: string, savedState: unknown, persist: (value: unknown) => void) {
  const locale = officeLocale(language)
  const { text, time } = locale
  const clock = byId('clock')
  const profileError = byId('profileError')
  const studio = __PREVIEW__ ? bindStudio(text, savedState, clock, profileError, () => {
    savePreferences()
    render()
  }) : undefined
  const floor = floorMarkup(text, studio?.findOutfit)
  const office = byId('office')
  const { roster: savedRoster, favorites, animations: initialAnimations } = readSettings(
    savedState, !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  )
  let animations = initialAnimations
  const rooms = bindRooms(office, text, animations)
  const animationError = byId('animationError')
  document.body.classList.toggle('animations-off', !animations)
  const controls = bindControls(locale, render, animations, enabled => {
    animations = enabled
    document.body.classList.toggle('animations-off', !enabled)
    rooms.setAnimations(enabled)
    savePreferences()
  })
  bindSearchJump(controls.searchInput, office)
  const refreshProfile = bindProfile(office, locale, studio?.customize)
  const sync = bindSyncStatus(office, locale)
  const pulse = byId('officePulse')
  const activeCount = byId('activeCount')
  const waitingCount = byId('waitingCount')
  const staffCount = byId('staffCount')
  const teamCount = byId('teamCount')
  const leadCount = byId('leadCount')
  const matchCount = byId('matchCount')
  const shell = byId('officeFrame')
  let snapshot: OfficeState | undefined
  let conversations: ReturnType<typeof conversationList> | undefined
  let statuses = new Map<string, import('./conversations.ts').MemberStatus>()
  function saveState(value: Roster | null) {
    persist(savedOffice(value, animations, favorites, studio?.extras()))
    animationError.textContent = profileError.textContent = ''
  }
  function savePreferences() {
    try {
      saveState(roster.current())
      roster.clearSaveError()
    } catch {
      animationError.textContent = profileError.textContent = text('设置仅本次有效，原有数据未被覆盖。', 'Session only. Previously saved data retained.')
    }
  }
  const roster = bindRoster(text, savedRoster, saveState, () => {
    if (controls.mode() === 'teams') render()
  })

  function render() {
    if (!snapshot) return
    const focused = document.activeElement
    const { teams } = snapshot
    const query = controls.query()
    matchCount.hidden = controls.mode() === 'teams' || (!query && controls.status() === 'all')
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
      const mood = { mode: 'teams' as const, total: counts.seats ?? 0, active: 0, waiting: 0,
        attention: 0, teams: counts.teams, missing: counts.missing, seats: counts.seats }
      shell.dataset.mood = officeMood(mood)
      pulse.textContent = officePulse(text, mood)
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
        if (key !== 'attention') byId(key + 'Stat').hidden = conversations[key] === 0
      }
      matchCount.textContent = text('显示 ', 'Showing ') + `${rows.length} / ${conversations.total}`
      office.setAttribute('aria-label', text(`${rows.length} 位员工`, `${rows.length} staff members`))
      const mood = { mode: 'conversations' as const, total: conversations.total, active: conversations.active,
        waiting: conversations.waiting, attention: conversations.attention, favorites: conversations.favorites }
      shell.dataset.mood = officeMood(mood)
      pulse.textContent = officePulse(text, mood)
      rooms.render(rows.length ? floor.studios(rows) : [floor.empty(controls.status() !== 'all' || !!query)])
    }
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
    const changes = snapshot && live && animations && controls.mode() === 'conversations' && rowsChanged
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
    sync.connected(state.generatedAt)
    clock.textContent = time(new Date())
  }

  const showError = (error: unknown) => {
    live = false
    sync.stale(Boolean(snapshot))
    console.error(error)
  }

  renderClock()
  window.setInterval(renderClock, 30000)
  return {
    update, showError, refreshButton: controls.refreshButton,
    setBusy: sync.setBusy,
  }
}
