import type { Team } from '../office'
import type { OfficeLocale } from './locale'

export function byId(id: string) {
  const element = document.getElementById(id)
  if (!element) throw new Error('Missing element: ' + id)
  return element
}

export function control<T extends HTMLElement>(id: string, type: new () => T) {
  const element = byId(id)
  if (!(element instanceof type)) throw new Error('Unexpected control: ' + id)
  return element
}

export function bindControls(
  { locale, text }: OfficeLocale,
  onChange: () => void,
  animations: boolean,
  onAnimations: (enabled: boolean) => void,
) {
  const toggle = control('animations', HTMLInputElement)
  toggle.checked = animations
  toggle.addEventListener('change', () => onAnimations(toggle.checked))
  const refreshButton = control('refresh', HTMLButtonElement)
  const statusFilter = control('statusFilter', HTMLSelectElement)
  const searchInput = control('searchInput', HTMLInputElement)
  const viewMode = control('viewMode', HTMLSelectElement)
  const teamFilter = control('teamFilter', HTMLSelectElement)
  const searches = { teams: '', conversations: '' }
  const mode = () => viewMode.value === 'teams' ? 'teams' : 'conversations'

  const values: Record<string, string> = {
    title: text('AI 办公室', 'AI Office'),
    liveText: text('实时同步', 'Live sync'),
    viewLabel: text('视图', 'View'),
    animationLabel: text('动画', 'Animations'),
    teamFilterLabel: text('选择团队', 'Select team'),
    teamLabel: text('团队', 'Teams'),
    leadLabel: text('队长', 'Leads'),
    legendRunning: text('工作中', 'Working'),
    legendWaiting: text('等待处理', 'Waiting'),
    legendIdle: text('空闲', 'Idle'),
    legendNote: text('页面只显示插件可读取的普通会话', 'Only readable regular conversations appear here'),
    statusFilterLabel: text('显示', 'Show'),
    lastSync: text('等待连接…', 'Connecting…'),
  }
  for (const [id, value] of Object.entries(values)) byId(id).textContent = value
  document.documentElement.lang = locale
  document.title = values.title
  byId('summary').setAttribute('aria-label', text('办公室概览', 'Office overview'))
  statusFilter.options[0].textContent = text('全部', 'All')
  statusFilter.options[1].textContent = text('工作中', 'Working')
  statusFilter.options[2].textContent = text('等待处理', 'Waiting')
  statusFilter.options[3].textContent = text('空闲', 'Idle')
  const filters = { attention: text('需要关注', 'Needs attention'), failed: text('失败', 'Failed'),
    interrupted: text('已中断', 'Interrupted'), favorites: text('已关注', 'Starred') }
  for (const [key, label] of Object.entries(filters)) {
    statusFilter.add(new Option(label, key))
    if (key !== 'favorites') byId(key + 'Label').textContent = label
  }
  const summary = byId('summary')
  for (const [name, action] of Object.entries({ active: 'active', waiting: 'waiting', staff: 'all', team: 'teams' })) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'shortcut'
    button.dataset.filter = action
    button.setAttribute('aria-labelledby', `${name}Label ${name}Count`)
    byId(name + 'Count').closest('.summary-card')!.append(button)
  }
  function markFilter() {
    summary.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach(button => {
      if (button.dataset.filter !== 'teams') button.setAttribute('aria-pressed', String(button.dataset.filter === statusFilter.value))
    })
  }
  summary.addEventListener('click', event => {
    if (mode() === 'teams' || !(event.target instanceof Element)) return
    const value = event.target.closest<HTMLButtonElement>('button')?.dataset.filter
    if (!value) return
    if (value === 'teams') {
      viewMode.value = 'teams'
      setView()
      viewMode.focus()
    } else {
      statusFilter.value = value
      markFilter()
    }
    onChange()
  })
  markFilter()
  viewMode.options[0].textContent = text('会话', 'Conversations')
  viewMode.options[1].textContent = text('团队', 'Teams')

  function setView() {
    searchInput.value = searches[mode()]
    const showTeams = mode() === 'teams'
    for (const id of ['live', 'statusControl', 'legend', 'attention']) byId(id).hidden = showTeams
    summary.querySelectorAll<HTMLButtonElement>('.shortcut').forEach(button => { button.hidden = showTeams })
    for (const id of ['teamControl', 'rosterBar', 'leadCard']) byId(id).hidden = !showTeams
    byId('office').classList.toggle('team-floor', showTeams)
    byId('activeLabel').textContent = showTeams ? text('工作中成员', 'Working members') : text('正在工作', 'Working now')
    byId('waitingLabel').textContent = showTeams ? text('待导入团队', 'Missing rosters') : text('等待输入', 'Waiting for input')
    byId('staffLabel').textContent = showTeams ? text('成员席位', 'Member seats') : text('办公室员工', 'Office staff')
    byId('floorLabel').textContent = showTeams ? text('第 02 层 · 团队区', 'FLOOR 02 · TEAMS') : text('第 01 层 · 协作区', 'FLOOR 01 · COLLAB ZONE')
    byId('roomTitle').textContent = showTeams ? text('团队工位', 'Team desks') : text('今天也要交付', 'Ship something today')
    searchInput.placeholder = showTeams ? text('搜索团队或成员', 'Search teams or members') : text('搜索员工或会话', 'Search staff or conversations')
    byId('searchLabel').textContent = searchInput.placeholder
    refreshButton.textContent = showTeams ? text('刷新团队', 'Refresh teams') : text('刷新', 'Refresh')
  }

  function setTeams(teams: Team[]) {
    const selected = teamFilter.value
    teamFilter.replaceChildren(new Option(text('全部团队', 'All teams'), ''),
      ...teams.map(team => new Option(team.name, team.id)))
    if (teams.some(team => team.id === selected)) teamFilter.value = selected
  }

  setView()
  viewMode.addEventListener('change', () => {
    setView()
    onChange()
  })
  statusFilter.addEventListener('change', markFilter)
  statusFilter.addEventListener('change', onChange)
  teamFilter.addEventListener('change', onChange)
  searchInput.addEventListener('input', () => {
    searches[mode()] = searchInput.value
    onChange()
  })

  return {
    refreshButton, mode, setTeams,
    restoreFloor() {
      if (!searchInput.value && (mode() === 'teams' ? !teamFilter.value : statusFilter.value === 'all')) return
      searchInput.value = searches[mode()] = ''
      if (mode() === 'teams') teamFilter.value = ''
      else statusFilter.value = 'all'
      markFilter()
      onChange()
    },
    query: () => searchInput.value.trim().toLocaleLowerCase(),
    status: () => statusFilter.value,
    team: () => teamFilter.value,
  }
}
