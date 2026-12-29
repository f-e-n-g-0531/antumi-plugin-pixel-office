import type { Team } from '../office'
import type { OfficeLocale } from './locale'

import { byId, control } from './dom.ts'

export function bindControls(
  { locale, text }: OfficeLocale,
  onChange: () => void,
  animations: boolean,
  onAnimations: (enabled: boolean) => void,
) {
  const toggle = control('animations', HTMLInputElement)
  toggle.checked = animations
  toggle.title = text('动画开关', 'Toggle animations')
  toggle.setAttribute('aria-label', toggle.title)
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
  viewMode.options[0].textContent = text('会话', 'Conversations')
  viewMode.options[1].textContent = text('团队', 'Teams')

  function setView() {
    searchInput.value = searches[mode()]
    const showTeams = mode() === 'teams'
    for (const id of ['live', 'statusControl', 'attention']) byId(id).hidden = showTeams
    for (const id of ['teamControl', 'rosterBar', 'leadCard']) byId(id).hidden = !showTeams
    byId('office').classList.toggle('team-floor', showTeams)
    byId('activeLabel').textContent = showTeams ? text('工作中成员', 'Working members') : text('工作中', 'Working')
    byId('waitingLabel').textContent = showTeams ? text('待导入团队', 'Missing rosters') : text('等待输入', 'Waiting')
    byId('staffLabel').textContent = showTeams ? text('成员席位', 'Member seats') : text('员工', 'Staff')
    searchInput.placeholder = showTeams ? text('搜索团队或成员', 'Search teams or members') : text('搜索员工或会话', 'Search staff or conversations')
    byId('searchLabel').textContent = searchInput.placeholder
    refreshButton.title = showTeams ? text('刷新团队', 'Refresh teams') : text('刷新', 'Refresh')
    refreshButton.setAttribute('aria-label', refreshButton.title)
  }

  function setTeams(teams: Team[]) {
    const selected = teamFilter.value
    teamFilter.replaceChildren(new Option(text('全部团队', 'All teams'), ''),
      ...teams.map(team => new Option(team.name, team.id)))
    if (teams.some(team => team.id === selected)) teamFilter.value = selected
  }

  byId('searchInput').setAttribute('enterkeyhint', 'search')

  setView()
  viewMode.addEventListener('change', () => {
    setView()
    onChange()
  })
  statusFilter.addEventListener('change', onChange)
  teamFilter.addEventListener('change', onChange)
  searchInput.addEventListener('input', () => {
    searches[mode()] = searchInput.value
    onChange()
  })

  return {
    refreshButton, searchInput, mode, setTeams,
    query: () => searchInput.value.trim().toLocaleLowerCase(),
    status: () => statusFilter.value,
    team: () => teamFilter.value,
  }
}
