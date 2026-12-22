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

// The page bridge calls this plugin's backend. Only the backend calls the Antumi host.
let pageBridge: PageHost
let refreshTimer: number | undefined
let latestState: OfficeState | undefined

const text = (zh: string, en: string): string => pageBridge.locale === 'en' ? en : zh
const setStaticText = () => {
  const values: Record<string, string> = {
    title: text('AI 办公室', 'AI Office'),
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
  document.documentElement.lang = pageBridge.locale === 'en' ? 'en' : 'zh-CN'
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

// Keep the same character through filtering and status changes.
const appearance = (id: string) => {
  let seed = 0
  for (const char of id) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0
  return `look-${seed % 6}`
}

const screen = {
  running: '<path fill="#70edc3" d="M57 20h5v1h-5zM59 22h7v1h-7zM59 24h3v1h-3zM57 26h8v1h-8z"/><path fill="#ffa58a" d="M64 20h4v1h-4zM64 24h7v1h-7z"/><path class="cursor" fill="white" d="M66 26h1v2h-1z"/>',
  starting: '<path fill="#868ebc" d="M57 23h15v3H57z"/><path class="progress" fill="#ffe180" d="M57 23h15v3H57z"/>',
  waiting: '<path fill="#ffd77b" d="M63 20h3v5h-3zM63 26h3v2h-3z"/>',
  idle: '<path fill="#82d9ff" d="M60 21h2v3h-2zM67 21h2v3h-2zM62 25h5v1h-5z"/>',
  failed: '<path fill="#ff8495" d="M61 20h2v2h-2zM66 20h2v2h-2zM63 22h3v3h-3zM61 25h2v2h-2zM66 25h2v2h-2z"/>',
  interrupted: '<path fill="#f5b9ff" d="M61 21h2v6h-2zM66 21h2v6h-2z"/>',
  stopped: '',
}

const workstation = (status: keyof typeof labels) => `
  <div class="scene" aria-hidden="true">
    <svg viewBox="0 0 96 60" shape-rendering="crispEdges">
      <use href="#window"/>
      <path opacity=".17" d="M3 52h13v2h70v2H68v1H12v-2H3z"/>
      <use href="#plant"/>
      <use href="#chair"/>
      <use href="#legs"/>
      <use href="#desk"/>
      ${screen[status]}
      ${status === 'failed' ? '<path class="smoke" fill="#a582ab" d="M60 13h5v3h-5zM64 9h4v4h-4zM59 5h6v3h-6z"/>' : ''}
      <use href="#hoodie"/>
      ${status === 'waiting'
        ? '<use class="waving" href="#wave"/>'
        : '<g class="far-arm"><path d="M30 31h6v1h8v4H30z"/><path fill="var(--shirt)" d="M31 32h4v1h8v2H31z"/><use href="#hand" x="5" y="-1"/></g>'}
      <g class="near-arm"><use href="#hand"/><use href="#sleeve"/></g>
      <g class="head">
        <use href="#head"/>
        <use class="bun" href="#bun"/>
        <use class="tuft" href="#tuft"/>
        <path class="eye" d="M33 21h2v3h-2z"/>
      </g>
    </svg>
  </div>`

const updatedLabel = (updatedAt: number): string => {
  if (!updatedAt) return ''
  const date = new Date(updatedAt)
  if (Number.isNaN(date.valueOf())) return ''
  return date.toLocaleTimeString(pageBridge.locale === 'en' ? 'en' : 'zh-CN', { hour: '2-digit', minute: '2-digit' })
}

const employeeHtml = (conversation: OfficeConversation): string => {
  const status = statusOf(conversation)
  const title = conversation.title.trim() || text('未命名会话', 'Untitled conversation')
  const updated = updatedLabel(conversation.updatedAt)
  const staff = conversation.agentLabel.trim() || text('未命名智能体', 'Unnamed agent')
  return `<article class="employee state-${status} ${appearance(conversation.id)}" tabindex="0" title="${escapeHtml(title)}" aria-label="${escapeHtml(`${staff} · ${title}`)}">
    ${workstation(status)}
    <div class="employee-head">
      <div>
        <p class="employee-name">${escapeHtml(staff)}</p>
        <p class="employee-title">${escapeHtml(title)}</p>
      </div>
      <span class="state-label">${labels[status]()}</span>
    </div>
    <div class="employee-meta"><span>${escapeHtml(updated || text('刚刚', 'Just now'))}</span></div>
  </article>`
}

const renderClock = () => {
  const now = new Date()
  clock.textContent = now.toLocaleTimeString(pageBridge.locale === 'en' ? 'en' : 'zh-CN', { hour: '2-digit', minute: '2-digit' })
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
    const state = await pageBridge.call<OfficeState>('getOfficeState')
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
  pageBridge = await connect()
  setStaticText()
  refreshButton.addEventListener('click', () => void load())
  statusFilter.addEventListener('change', () => { if (latestState) render(latestState) })
  searchInput.addEventListener('input', () => { if (latestState) render(latestState) })
  pageBridge.on('conversation.created', onPageEvent)
  pageBridge.on('conversation.archived', onPageEvent)
  pageBridge.on('turn.ended', onPageEvent)
  pageBridge.on('request.waiting', onPageEvent)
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
