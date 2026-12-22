import type { OfficeConversation, Team } from '../office'
import type { Status } from './conversations'
import type { Member, TeamGroup } from './roster'

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character] ?? character))

// Keep the same character through filtering and status changes.
const appearance = (id: string) => {
  let seed = 0
  for (const char of id) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0
  return `look-${seed % 6}`
}

const screen = {
  member: '<path fill="#c3afff" d="M63 20h3v1h1v3h-5v-3h1zM61 25h7v1h1v2h-9v-2h1z"/>',
  running: '<path fill="#70edc3" d="M57 20h5v1h-5zM59 22h7v1h-7zM59 24h3v1h-3zM57 26h8v1h-8z"/><path fill="#ffa58a" d="M64 20h4v1h-4zM64 24h7v1h-7z"/><path class="cursor" fill="white" d="M66 26h1v2h-1z"/>',
  starting: '<path fill="#868ebc" d="M57 23h15v3H57z"/><path class="progress" fill="#ffe180" d="M57 23h15v3H57z"/>',
  waiting: '<path fill="#ffd77b" d="M63 20h3v5h-3zM63 26h3v2h-3z"/>',
  idle: '<path fill="#82d9ff" d="M60 21h2v3h-2zM67 21h2v3h-2zM62 25h5v1h-5z"/>',
  failed: '<path fill="#ff8495" d="M61 20h2v2h-2zM66 20h2v2h-2zM63 22h3v3h-3zM61 25h2v2h-2zM66 25h2v2h-2z"/>',
  interrupted: '<path fill="#f5b9ff" d="M61 21h2v6h-2zM66 21h2v6h-2z"/>',
  stopped: '',
}

const workstation = (status: keyof typeof screen) => `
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

export function floorMarkup(text: (zh: string, en: string) => string, time: (at: number) => string) {
  const labels = {
    running: text('工作中', 'Working'),
    waiting: text('等输入', 'Waiting'),
    idle: text('空闲', 'Idle'),
    starting: text('启动中', 'Starting'),
    stopped: text('已停止', 'Stopped'),
    failed: text('失败', 'Failed'),
    interrupted: text('中断', 'Interrupted'),
  }

  function employee({ conversation, status }: { conversation: OfficeConversation; status: Status }) {
    const title = conversation.title.trim() || text('未命名会话', 'Untitled conversation')
    const updated = time(conversation.updatedAt)
    const staff = conversation.agentLabel.trim() || text('未命名智能体', 'Unnamed agent')
    return `<article class="employee state-${status} ${appearance(conversation.id)}" tabindex="0" title="${escapeHtml(title)}" aria-label="${escapeHtml(`${staff} · ${title}`)}">
      ${workstation(status)}
      <div class="employee-head">
        <div>
          <p class="employee-name">${escapeHtml(staff)}</p>
          <p class="employee-title">${escapeHtml(title)}</p>
        </div>
        <span class="state-label">${labels[status]}</span>
      </div>
      <div class="employee-meta"><span>${escapeHtml(updated || text('刚刚', 'Just now'))}</span></div>
    </article>`
  }

  const memberHtml = (member: Member): string => {
    const name = escapeHtml(member.name)
    const role = member.leader ? text('队长', 'Lead') : text('成员', 'Member')
    return `<article class="employee member ${member.leader ? 'leader' : ''} ${appearance(member.id)}" title="${name}">
      ${workstation('member')}
      <div class="employee-head">
        <p class="employee-name">${name}</p>
        <span class="state-label">${role}</span>
      </div>
    </article>`
  }

  function teams(groups: TeamGroup[], hasTeams: boolean) {
    return groups.map(group => {
      const count = group.members?.length
      const fraction = count === group.total ? count : `${count} / ${group.total}`
      const summary = count === undefined ? text('未导入名单', 'Roster unavailable')
        : text(`${fraction} 人`, `${fraction} members`)
      return `<section class="team-group">
        <h3>${escapeHtml(group.name)}<small>${summary}</small></h3>
        ${group.members ? `<div class="team-desks">${group.members.map(memberHtml).join('')}</div>` : ''}
      </section>`
    }).join('') || `<div class="empty"><strong>${hasTeams ? text('没有匹配的团队或成员', 'No matching teams or members') : text('暂无可读取团队', 'No readable teams')}</strong></div>`
  }

  function board(teams: Team[]) {
    const chips = teams.map(team =>
      `<span class="team-chip"><i>◆</i>${escapeHtml(team.name || text('未命名团队', 'Unnamed team'))}</span>`
    ).join('')
    const empty = `<span class="team-empty">${text('暂无可读取团队', 'No readable teams')}</span>`
    return `<span class="team-board-label">${text('协作团队', 'Teams')}</span>${chips || empty}`
  }

  function empty(filtered: boolean) {
    const title = filtered ? text('没有匹配的员工', 'No matching staff') : text('办公室还很安静', 'The office is quiet')
    const hint = filtered ? text('换个筛选条件试试。', 'Try another filter or search term.')
      : text('启动一个会话后，智能体会出现在这里。', 'Start a conversation and an agent will appear here.')
    return `<div class="empty"><div><div class="empty-art">${filtered ? '⌕' : '⌂'}</div><strong>${title}</strong><span>${hint}</span></div></div>`
  }

  return { employee, teams, board, empty }
}
