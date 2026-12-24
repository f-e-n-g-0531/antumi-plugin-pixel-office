import type { OfficeState } from '../office'
import { conversationList, sameConversations } from './conversations.ts'
import { bindControls, byId } from './controls.ts'
import { floorMarkup } from './floor.ts'
import { officeLocale } from './locale.ts'
import { bindRooms } from './rooms.ts'
import { rosterState, teamGroups, teamSummary, type Roster } from './roster.ts'
import { bindRoster } from './roster-controls.ts'
import { bindProfile } from './profile.ts'

export function officeView(language: string, savedState: unknown, persist: (value: unknown) => void) {
  const locale = officeLocale(language)
  const { text, time } = locale
  const floor = floorMarkup(text)
  const office = byId('office')
  const refreshProfile = bindProfile(office, locale)
  const disabled = !!savedState && typeof savedState === 'object' && 'animations' in savedState
    && savedState.animations === false && 'roster' in savedState
  let animations = !disabled
  const savedRoster = disabled ? savedState.roster : savedState
  const rooms = bindRooms(office, text, animations)
  const animationError = byId('animationError')
  document.body.classList.toggle('animations-off', !animations)
  const controls = bindControls(locale, render, animations, enabled => {
    animations = enabled
    document.body.classList.toggle('animations-off', !enabled)
    rooms.setAnimations(enabled)
    try {
      saveState(roster.current())
    } catch {
      // Keep the saved roster if the combined state cannot fit.
      animationError.textContent = text('动画设置仅本次打开有效。', 'Animation setting applies only until this page closes.')
    }
  })
  const notice = byId('notice')
  const activeCount = byId('activeCount')
  const waitingCount = byId('waitingCount')
  const staffCount = byId('staffCount')
  const teamCount = byId('teamCount')
  const leadCount = byId('leadCount')
  const lastSync = byId('lastSync')
  const clock = byId('clock')
  let snapshot: OfficeState | undefined
  let conversations: ReturnType<typeof conversationList> | undefined
  function saveState(value: Roster | null) {
    // Old page states store the roster directly. Reserve space only for an explicit opt-out.
    const overhead = animations ? 0 : JSON.stringify({ animations: false, roster: null }).length - 4
    const data = rosterState(value, 32 * 1024 - overhead)
    persist(animations ? data : { animations: false, roster: data })
    animationError.textContent = ''
  }
  const roster = bindRoster(text, savedRoster, saveState, () => {
    if (controls.mode() === 'teams') render()
  })

  function render() {
    if (!snapshot) return
    const { teams } = snapshot
    const query = controls.query()
    if (controls.mode() === 'teams') {
      const groups = teamGroups(teams, roster.current(), controls.team(), query)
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
      conversations ??= conversationList(snapshot.conversations)
      const rows = conversations.matching(controls.status(), query)
      activeCount.textContent = String(conversations.active)
      waitingCount.textContent = String(conversations.waiting)
      staffCount.textContent = String(conversations.total)
      teamCount.textContent = String(teams.length)
      office.setAttribute('aria-label', text(`${rows.length} 位员工`, `${rows.length} staff members`))
      rooms.render(rows.length ? floor.studios(rows) : [floor.empty(controls.status() !== 'all' || !!query)])
    }
    refreshProfile()
  }

  let day = new Date().toDateString()
  function renderClock() {
    const now = new Date()
    clock.textContent = time(now)
    if (day === now.toDateString()) return
    day = now.toDateString()
    refreshProfile()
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
