import { connect, type PageHost } from '@antumi/plugin-sdk/page'

type OfficeConversation = {
  id: string
  title: string
  agent: string
  agentLabel: string
  state: 'stopped' | 'starting' | 'idle' | 'running' | 'waiting'
  lastTurn: 'completed' | 'interrupted' | 'failed' | null
  taskId: string | null
  updatedAt: number
}

type OfficeState = {
  generatedAt: number
  conversations: OfficeConversation[]
  total: number
  availableAgents: { kind: string; label: string; ready: boolean }[]
  teams: { id: string; name: string }[]
}

type ViewFilter = 'all' | 'active' | 'waiting' | 'idle'

const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id)
  if (!element) throw new Error('Missing element: ' + id)
  return element as T
}

const office = byId<HTMLDivElement>('office')
const refreshButton = byId<HTMLButtonElement>('refresh')
const notice = byId<HTMLParagraphElement>('notice')
const activeCount = byId<HTMLElement>('activeCount')
const waitingCount = byId<HTMLElement>('waitingCount')
const staffCount = byId<HTMLElement>('staffCount')
const teamCount = byId<HTMLElement>('teamCount')
const lastSync = byId<HTMLElement>('lastSync')
const clock = byId<HTMLElement>('clock')
const teamBoard = byId<HTMLElement>('teamBoard')
const statusFilter = byId<HTMLSelectElement>('statusFilter')
const searchInput = byId<HTMLInputElement>('searchInput')

let host: PageHost
let refreshTimer: number | undefined
let latestState: OfficeState | undefined

const text = (zh: string, en: string): string => host.locale === 'en' ? en : zh
const setStaticText = () => {
  const values: Record<string, string> = {
    title: text('AI 像素办公室', 'AI Pixel Office'),
    liveText: text('实时同步', 'Live sync'),
    refresh: text('刷新', 'Refresh'),
    activeLabel: text('正在工作', 'Working now'),
    waitingLabel: text('等待输入', 'Waiting for input'),
    staffLabel: text('办公室员工', 'Office staff'),
    teamLabel: text('团队', 'Teams'),
    floorLabel: text('第 01 层 · 协作区', 'FLOOR 01 · COLLAB ZONE'),
    roomTitle: text('今天也要交付', 'Ship something today'),
    legendRunning: text('工作中', 'Working'),
    legendWaiting: text('等待处理', 'Waiting'),
    legendIdle: text('空闲', 'Idle'),
    legendNote: text('页面只显示插件可读取的普通会话', 'Only readable regular conversations appear here'),
    statusFilterLabel: text('显示', 'Show'),
    searchLabel: text('搜索员工或会话', 'Search staff or conversations'),
  }
  for (const [id, value] of Object.entries(values)) byId<HTMLElement>(id).textContent = value
  document.documentElement.lang = host.locale === 'en' ? 'en' : 'zh-CN'
  statusFilter.options[0].textContent = text('全部', 'All')
  statusFilter.options[1].textContent = text('工作中', 'Working')
  statusFilter.options[2].textContent = text('等待处理', 'Waiting')
  statusFilter.options[3].textContent = text('空闲', 'Idle')
  searchInput.placeholder = text('搜索员工或会话', 'Search staff or conversations')
}
const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character] ?? character))

const labels = {
  running: () => text('工作中', 'Working'),
  waiting: () => text('等输入', 'Waiting'),
  idle: () => text('空闲', 'Idle'),
  starting: () => text('启动中', 'Starting'),
  stopped: () => text('已停止', 'Stopped'),
  failed: () => text('失败', 'Failed'),
  interrupted: () => text('中断', 'Interrupted'),
}

const statusOf = (conversation: OfficeConversation): keyof typeof labels => {
  if (conversation.state === 'stopped' && conversation.lastTurn === 'failed') return 'failed'
  if (conversation.state === 'stopped' && conversation.lastTurn === 'interrupted') return 'interrupted'
  return conversation.state
}

const statusOrder: Record<keyof typeof labels, number> = {
  running: 0, starting: 1, waiting: 2, failed: 3, interrupted: 4, idle: 5, stopped: 6
}

const colorNames = ['#8167d8', '#d56d90', '#5da6d4', '#d89353', '#5aaf91', '#8672b9']
const skinNames = ['#ffd0a8', '#f3b38b', '#f6c99e', '#e5a77b']

const updatedLabel = (updatedAt: number): string => {
  if (!updatedAt) return ''
  const date = new Date(updatedAt)
  if (Number.isNaN(date.valueOf())) return ''
  return date.toLocaleTimeString(host.locale === 'en' ? 'en' : 'zh-CN', { hour: '2-digit', minute: '2-digit' })
}

const employeeHtml = (conversation: OfficeConversation, index: number): string => {
  const status = statusOf(conversation)
  const title = conversation.title.trim() || text('未命名会话', 'Untitled conversation')
  const updated = updatedLabel(conversation.updatedAt)
  const staff = conversation.agentLabel.trim() || text('未命名智能体', 'Unnamed agent')
  return `<article class="employee state-${status} hair-${index % 4}" tabindex="0" style="--shirt:${colorNames[index % colorNames.length]};--hair:${colorNames[(index + 2) % colorNames.length]};--skin:${skinNames[index % skinNames.length]}" title="${escapeHtml(title)}" aria-label="${escapeHtml(`${staff} · ${title}`)}">
    <div class="employee-head">
      <div>
        <p class="employee-name">${escapeHtml(staff)}</p>
        <p class="employee-title">${escapeHtml(title)}</p>
      </div>
      <span class="state-label">${labels[status]()}</span>
    </div>
    <div class="scene" aria-hidden="true">
      <div class="avatar"><span class="avatar-head"></span><span class="avatar-body"></span><span class="avatar-legs"></span></div>
      <div class="desk"><span class="monitor"></span><span class="cup"></span><span class="desk-light"></span></div>
    </div>
    <div class="employee-meta"><span>${escapeHtml(updated || text('刚刚', 'Just now'))}</span><span class="pixel-status-dot" aria-hidden="true"></span></div>
  </article>`
}

const renderClock = () => {
  const now = new Date()
  clock.textContent = now.toLocaleTimeString(host.locale === 'en' ? 'en' : 'zh-CN', { hour: '2-digit', minute: '2-digit' })
}

const render = (state: OfficeState) => {
  latestState = state
  const filter = statusFilter.value as ViewFilter
  const query = searchInput.value.trim().toLocaleLowerCase()
  const conversations = [...state.conversations]
    .sort((left, right) => statusOrder[statusOf(left)] - statusOrder[statusOf(right)] || right.updatedAt - left.updatedAt)
    .filter((conversation) => {
      const status = statusOf(conversation)
      const statusMatch = filter === 'all'
        || (filter === 'active' && (status === 'running' || status === 'starting'))
        || status === filter
      const haystack = `${conversation.agentLabel} ${conversation.title}`.toLocaleLowerCase()
      return statusMatch && (!query || haystack.includes(query))
    })
  const active = state.conversations.filter((conversation) => conversation.state === 'running' || conversation.state === 'starting').length
  const waiting = state.conversations.filter((conversation) => conversation.state === 'waiting').length
  activeCount.textContent = String(active)
  waitingCount.textContent = String(waiting)
  // The count describes every card in the office, while filters only change visibility.
  staffCount.textContent = String(state.conversations.length)
  teamCount.textContent = String(state.teams.length)
  lastSync.textContent = text(`刚刚同步 · ${state.conversations.length} 个会话 · ${state.teams.length} 个团队`, `Synced just now · ${state.conversations.length} conversations · ${state.teams.length} teams`)
  teamBoard.innerHTML = state.teams.length === 0
    ? `<span class="team-board-label">${text('协作团队', 'Teams')}</span><span class="team-empty">${text('暂无可读取团队', 'No readable teams')}</span>`
    : `<span class="team-board-label">${text('协作团队', 'Teams')}</span>${state.teams.map((team) => `<span class="team-chip"><i>◆</i>${escapeHtml(team.name || text('未命名团队', 'Unnamed team'))}</span>`).join('')}`
  if (conversations.length === 0) {
    const hasFilter = filter !== 'all' || query.length > 0
    office.innerHTML = `<div class="empty"><div><div class="empty-art">${hasFilter ? '⌕' : '⌂'}</div><strong>${hasFilter ? text('没有匹配的员工', 'No matching staff') : text('办公室还很安静', 'The office is quiet')}</strong><span>${hasFilter ? text('换个筛选条件试试。', 'Try another filter or search term.') : text('启动一个会话后，智能体会出现在这里。', 'Start a conversation and an agent will appear here.')}</span></div></div>`
  } else {
    office.innerHTML = conversations.map(employeeHtml).join('')
  }
  office.setAttribute('aria-label', text(`${conversations.length} 位员工`, `${conversations.length} staff members`))
}

const showError = (error: unknown) => {
  notice.textContent = text('暂时无法读取会话状态。请稍后重试。', 'Could not read conversation status. Try again shortly.')
  notice.className = 'notice error'
  lastSync.textContent = latestState
    ? text('同步失败 · 显示上次数据', 'Sync failed · showing last data')
    : text('同步失败 · 等待重试', 'Sync failed · waiting to retry')
  lastSync.className = 'last-sync stale'
  console.error(error)
}

const load = async () => {
  refreshButton.disabled = true
  notice.textContent = ''
  try {
    const state = await host.call<OfficeState>('getOfficeState')
    render(state)
    lastSync.className = 'last-sync'
    renderClock()
  } catch (error) {
    showError(error)
  } finally {
    refreshButton.disabled = false
  }
}

const scheduleLoad = () => {
  if (refreshTimer !== undefined) window.clearTimeout(refreshTimer)
  refreshTimer = window.setTimeout(() => {
    refreshTimer = undefined
    void load()
  }, 220)
}

const onPageEvent = () => scheduleLoad()

const main = async () => {
  host = await connect()
  setStaticText()
  refreshButton.addEventListener('click', () => void load())
  statusFilter.addEventListener('change', () => { if (latestState) render(latestState) })
  searchInput.addEventListener('input', () => { if (latestState) render(latestState) })
  host.on('conversation.created', onPageEvent)
  host.on('conversation.archived', onPageEvent)
  host.on('turn.ended', onPageEvent)
  host.on('request.waiting', onPageEvent)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void load()
  })
  window.setInterval(() => {
    if (document.visibilityState === 'visible') void load()
  }, 15000)
  renderClock()
  window.setInterval(renderClock, 30000)
  await load()
}

void main()

