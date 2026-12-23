import { appearance, workstation } from './sprites.ts'
import type { Team } from '../office'
import type { ConversationRow } from './conversations'
import type { Member, TeamGroup } from './roster'

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character] ?? character))

const commons = `<div class="commons" aria-hidden="true">
  <svg class="washroom" viewBox="0 0 72 86"><use href="#washroom"/></svg>
  <svg class="coffee" viewBox="0 0 104 86"><use href="#cafe"/>
    <path class="pour" fill="#d69661" d="M51 34h1v6h-1z"/>
  </svg>
  <svg class="panorama" viewBox="0 0 144 86"><use href="#panorama"/></svg>
  <svg class="water" viewBox="0 0 64 86"><use href="#cooler"/>
    <path class="pour" fill="#a7edff" d="M35 42h1v6h-1z"/>
  </svg>
  <svg class="sofa" viewBox="0 0 148 86"><use href="#lounge"/></svg>
</div>`

export function floorMarkup(text: (zh: string, en: string) => string, time: (at: number) => string) {
  const labels = {
    running: text('工作中', 'Working'),
    waiting: text('等输入', 'Waiting'),
    idle: text('空闲', 'Idle'),
    starting: text('启动中', 'Starting'),
    failed: text('失败', 'Failed'),
    interrupted: text('中断', 'Interrupted'),
  }

  function employee({ conversation, status, label }: ConversationRow) {
    const title = conversation.title.trim() || text('未命名会话', 'Untitled conversation')
    const updated = time(conversation.updatedAt)
    const staff = conversation.agentLabel.trim() || text('未命名智能体', 'Unnamed agent')
    const look = appearance(conversation.id)
    const available = label === 'idle' ? ' data-can-rest' : ''
    return `<article class="employee state-${status} ${look}" data-look="${look}"${available} tabindex="0" title="${escapeHtml(title)}" aria-label="${escapeHtml(`${staff} · ${title}`)}">
      ${workstation(status)}
      <div class="employee-head">
        <div>
          <p class="employee-name">${escapeHtml(staff)}</p>
          <p class="employee-title">${escapeHtml(title)}</p>
        </div>
        <span class="state-label">${labels[label]}</span>
      </div>
      <div class="employee-meta"><span data-updated="${Number(conversation.updatedAt)}">${escapeHtml(updated)}</span></div>
    </article>`
  }

  function studios<T>(rows: T[], renderSeat: (row: T) => string) {
    const capacity = 12
    const sections = []
    for (let start = 0; start < rows.length; start += capacity) {
      const seats = rows.slice(start, start + capacity).map(renderSeat).join('')
      sections.push(`<section class="studio">${commons}<div class="desks">${seats}</div></section>`)
    }
    return sections.join('')
  }

  const memberHtml = (member: Member): string => {
    const name = escapeHtml(member.name)
    const role = member.leader ? text('队长', 'Lead') : text('成员', 'Member')
    const look = appearance(member.id)
    return `<article class="employee member ${member.leader ? 'leader' : ''} ${look}" data-look="${look}" data-can-rest title="${name}">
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
        ${group.members ? studios(group.members, memberHtml) : ''}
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

  return { employee, studios: (rows: ConversationRow[]) => studios(rows, employee), teams, board, empty }
}
