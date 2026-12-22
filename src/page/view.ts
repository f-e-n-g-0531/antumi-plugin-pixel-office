import type { OfficeState, Team } from '../office'
import { conversationList, sameConversations } from './conversations'
import { floorMarkup } from './floor'
import { readRoster, teamGroups, teamSummary, type Roster } from './roster'

function byId(id: string) {
  const element = document.getElementById(id)
  if (!element) throw new Error('Missing element: ' + id)
  return element
}

function control<T extends HTMLElement>(id: string, type: new () => T) {
  const element = byId(id)
  if (!(element instanceof type)) throw new Error('Unexpected control: ' + id)
  return element
}

export function officeView(language: string, savedRoster: unknown, persist: (value: Roster | null) => void) {
  const locale = language === 'en' ? 'en' : 'zh-CN'
  const text = (zh: string, en: string) => locale === 'en' ? en : zh
  const formatter = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' })
  const time = (at: number) => at && Number.isFinite(new Date(at).valueOf()) ? formatter.format(at) : ''
  const floor = floorMarkup(text, time)
  const office = byId('office')
  const refreshButton = control('refresh', HTMLButtonElement)
  const notice = byId('notice')
  const activeCount = byId('activeCount')
  const waitingCount = byId('waitingCount')
  const staffCount = byId('staffCount')
  const teamCount = byId('teamCount')
  const lastSync = byId('lastSync')
  const clock = byId('clock')
  const teamBoard = byId('teamBoard')
  const statusFilter = control('statusFilter', HTMLSelectElement)
  const searchInput = control('searchInput', HTMLInputElement)
  const viewMode = control('viewMode', HTMLSelectElement)
  const teamFilter = control('teamFilter', HTMLSelectElement)
  let snapshot: OfficeState | undefined
  let conversations: ReturnType<typeof conversationList> | undefined
  const searches = { teams: '', conversations: '' }
  const mode = () => viewMode.value === 'teams' ? 'teams' : 'conversations'

  const values: Record<string, string> = {
    title: text('AI 办公室', 'AI Office'),
    liveText: text('实时同步', 'Live sync'),
    viewLabel: text('视图', 'View'),
    teamFilterLabel: text('选择团队', 'Select team'),
    clearRoster: text('清除名单', 'Clear roster'),
    teamLabel: text('团队', 'Teams'),
    legendRunning: text('工作中', 'Working'),
    legendWaiting: text('等待处理', 'Waiting'),
    legendIdle: text('空闲', 'Idle'),
    legendNote: text('页面只显示插件可读取的普通会话', 'Only readable regular conversations appear here'),
    statusFilterLabel: text('显示', 'Show'),
    lastSync: text('等待连接…', 'Connecting…'),
  }
  for (const [id, value] of Object.entries(values)) byId(id).textContent = value
  document.documentElement.lang = locale
  statusFilter.options[0].textContent = text('全部', 'All')
  statusFilter.options[1].textContent = text('工作中', 'Working')
  statusFilter.options[2].textContent = text('等待处理', 'Waiting')
  statusFilter.options[3].textContent = text('空闲', 'Idle')
  viewMode.options[0].textContent = text('会话', 'Conversations')
  viewMode.options[1].textContent = text('团队', 'Teams')

  function setView() {
    searchInput.value = searches[mode()]
    const showTeams = mode() === 'teams'
    for (const id of ['live', 'teamBoard', 'statusControl', 'legend']) byId(id).hidden = showTeams
    for (const id of ['teamControl', 'rosterBar']) byId(id).hidden = !showTeams
    office.classList.toggle('team-floor', showTeams)
    byId('activeLabel').textContent = showTeams ? text('队长', 'Leads') : text('正在工作', 'Working now')
    byId('waitingLabel').textContent = showTeams ? text('待导入团队', 'Missing rosters') : text('等待输入', 'Waiting for input')
    byId('staffLabel').textContent = showTeams ? text('成员席位', 'Member seats') : text('办公室员工', 'Office staff')
    byId('floorLabel').textContent = showTeams ? text('第 02 层 · 团队区', 'FLOOR 02 · TEAMS') : text('第 01 层 · 协作区', 'FLOOR 01 · COLLAB ZONE')
    byId('roomTitle').textContent = showTeams ? text('团队工位', 'Team desks') : text('今天也要交付', 'Ship something today')
    searchInput.placeholder = showTeams ? text('搜索团队或成员', 'Search teams or members') : text('搜索员工或会话', 'Search staff or conversations')
    byId('searchLabel').textContent = searchInput.placeholder
    refreshButton.textContent = showTeams ? text('刷新团队', 'Refresh teams') : text('刷新', 'Refresh')
  }

  function render() {
    if (!snapshot) return
    const { teams } = snapshot
    const query = searchInput.value.trim().toLocaleLowerCase()
    if (mode() === 'teams') {
      const groups = teamGroups(teams, roster.current(), teamFilter.value, query)
      const counts = teamSummary(groups)
      activeCount.textContent = String(counts.leads ?? '—')
      waitingCount.textContent = String(counts.missing)
      staffCount.textContent = String(counts.seats ?? '—')
      teamCount.textContent = String(counts.teams)
      office.setAttribute('aria-label', text(`${counts.teams} 个团队`, `${counts.teams} teams`))
      office.innerHTML = floor.teams(groups, teams.length > 0)
      return
    }

    conversations ??= conversationList(snapshot.conversations)
    const rows = conversations.matching(statusFilter.value, query)
    activeCount.textContent = String(conversations.active)
    waitingCount.textContent = String(conversations.waiting)
    staffCount.textContent = String(conversations.total)
    teamCount.textContent = String(teams.length)
    office.setAttribute('aria-label', text(`${rows.length} 位员工`, `${rows.length} staff members`))
    office.innerHTML = rows.length ? rows.map(floor.employee).join('') : floor.empty(statusFilter.value !== 'all' || !!query)
  }

  const renderClock = () => { clock.textContent = time(Date.now()) }

  function update(state: OfficeState) {
    const { teams } = state
    const teamsChanged = !snapshot || snapshot.teams.length !== teams.length
      || snapshot.teams.some((team, i) => team.id !== teams[i].id || team.name !== teams[i].name)
    const rowsChanged = !snapshot || !conversations || !sameConversations(snapshot.conversations, state.conversations)
    snapshot = state
    if (rowsChanged) conversations = undefined
    if (teamsChanged) {
      const selected = teamFilter.value
      teamFilter.replaceChildren(new Option(text('全部团队', 'All teams'), ''),
        ...teams.map(team => new Option(team.name, team.id)))
      if (teams.some(team => team.id === selected)) teamFilter.value = selected
      teamBoard.innerHTML = floor.board(teams)
      roster.enable(teams.length > 0)
    }
    if (mode() === 'teams' ? teamsChanged : rowsChanged) render()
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

  const roster = bindRoster(text, savedRoster, persist, () => snapshot?.teams ?? [], () => {
    if (mode() === 'teams') render()
  })
  setView()
  renderClock()
  window.setInterval(renderClock, 30000)
  viewMode.addEventListener('change', () => {
    setView()
    render()
  })
  statusFilter.addEventListener('change', render)
  teamFilter.addEventListener('change', render)
  searchInput.addEventListener('input', () => {
    searches[mode()] = searchInput.value
    render()
  })
  return { update, showError, refreshButton }
}

function bindRoster(
  text: (zh: string, en: string) => string,
  savedRoster: unknown,
  persist: (value: Roster | null) => void,
  visibleTeams: () => Team[],
  onChange: () => void,
) {
  const rosterFile = control('rosterFile', HTMLInputElement)
  const importRoster = control('importRoster', HTMLButtonElement)
  const clearRoster = control('clearRoster', HTMLButtonElement)
  const rosterError = byId('rosterError')
  let roster: Roster | null = null

  function setRoster(value: Roster | null) {
    roster = value
    importRoster.textContent = roster ? text('更新名单', 'Replace roster') : text('导入名单', 'Import roster')
    clearRoster.hidden = !roster
    byId('rosterHint').textContent = roster
      ? text('本地名单 · 成员变动后请重新导入。暂无实时工作状态。', 'Local snapshot · Reimport after membership changes. Live status unavailable.')
      : text('Antumi 仅提供团队名称。可从「配置迁移」导出团队 JSON，导入后名单保存在本地。', 'Antumi supplies team names only. Export teams from Config transfer, then import the JSON to save a local roster.')
  }

  try {
    setRoster(savedRoster ? readRoster(savedRoster) : null)
  } catch {
    setRoster(null)
    rosterError.textContent = text('请重新导入名单。', 'Please import the roster again.')
  }

  importRoster.addEventListener('click', () => rosterFile.click())

  function saveRoster(value: Roster | null) {
    rosterError.textContent = ''
    try {
      persist(value)
    } catch {
      rosterError.textContent = text('名单超过 32 KiB，仅本次打开有效。', 'Roster exceeds 32 KiB. Available only until this page closes.')
      persist(null)
    }
    setRoster(value)
    onChange()
  }

  let revision = 0
  clearRoster.addEventListener('click', () => {
    revision++
    saveRoster(null)
  })
  rosterFile.addEventListener('change', async () => {
    const file = rosterFile.files?.[0]
    rosterFile.value = ''
    if (!file) return
    const current = ++revision
    if (file.size > 8 * 1024 * 1024) {
      rosterError.textContent = text('文件超过 8 MiB，请仅导出团队。', 'File exceeds 8 MiB. Export only teams.')
      return
    }
    try {
      const content = await file.text()
      if (current !== revision) return
      const next = readRoster(JSON.parse(content), visibleTeams())
      if (next.teams.length) saveRoster(next)
      else rosterError.textContent = text('没有匹配当前团队的名单。', 'No roster matches the current teams.')
    } catch {
      if (current !== revision) return
      rosterError.textContent = text('无法读取名单，请选择 Antumi 导出的团队配置或办公室名单。', 'Choose an Antumi team export or Office roster.')
    }
  })

  return {
    current: () => roster,
    enable(enabled: boolean) { importRoster.disabled = !enabled },
  }
}
