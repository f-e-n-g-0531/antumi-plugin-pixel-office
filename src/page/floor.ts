import { facilities } from './sprites.ts'
import type { Team } from '../office'
import type { ConversationRow, MemberStatus } from './conversations'
import type { Member, TeamGroup } from './roster'

const escapeHtml = (value: string): string => value.replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character] ?? character))

const seatsPerIsland = 4
function island(seats: string[], sign = '') {
  return `<div class="island">${sign}<div class="bench">${seats.join('')}</div></div>`
}

function studio(islands: string[]) {
  // Open plans share one set of facilities across independently loaded islands.
  const commons = `<div class="commons" aria-hidden="true">${islands.length > 3 ? facilities : ''}</div>`
  if (islands.length > 3) {
    return `<section class="studio">${commons}<div class="open-plan">${islands.join('')}</div></section>`
  }
  const nook = islands.length === 3
    ? '<svg class="nook" data-art="bookcase" aria-hidden="true" viewBox="0 0 128 48"></svg>'
    : '<svg class="nook" data-art="reading" aria-hidden="true" viewBox="0 0 128 124"></svg>'
  const planter = '<svg class="planter" data-art="planter" aria-hidden="true" viewBox="0 0 96 44"></svg>'
  return `<section class="studio">${commons}<div class="desks">${islands.join('')}${nook}</div>${islands.length === 3 ? planter + planter : ''}</section>`
}

export function floorMarkup(text: (zh: string, en: string) => string, findOutfit?: (person: string, member: boolean) => string | undefined) {
  function outfit(person: string, member: boolean) {
    const code = findOutfit?.(person, member)
    return code ? ` data-outfit="${escapeHtml(code)}"` : ''
  }
  const labels = {
    running: text('工作中', 'Working'),
    waiting: text('等输入', 'Waiting'),
    idle: text('空闲', 'Idle'),
    starting: text('启动中', 'Starting'),
    failed: text('失败', 'Failed'),
    interrupted: text('中断', 'Interrupted'),
  }

  function employee({ conversation, status, label, favorite }: ConversationRow, index = 0) {
    const title = conversation.title.trim() || text('未命名会话', 'Untitled conversation')
    const staff = conversation.agentLabel.trim() || text('未命名智能体', 'Unnamed agent')
    const available = label === 'idle' ? ' data-can-rest' : ''
    return `<button type="button" class="employee state-${status}"${available}
      aria-haspopup="dialog" aria-label="${escapeHtml(`${staff} · ${title} · ${labels[label]}${favorite ? text(' · 已关注', ' · Starred') : ''}`)}"
      ${favorite ? 'data-favorite' : ''}${conversation.taskId ? ' data-task' : ''}
      data-person="${escapeHtml(conversation.id)}"${outfit(conversation.id, false)} data-name="${escapeHtml(staff)}" data-context="${escapeHtml(title)}"
      data-status="${labels[label]}" data-updated="${Number(conversation.updatedAt)}"
      data-pose="${status}" data-facing="${index % 2 ? 'left' : 'right'}"></button>`
  }

  function studios(rows: ConversationRow[]) {
    const sections = []
    let islands: string[] = []
    for (let start = 0; start < rows.length; start += seatsPerIsland) {
      islands.push(island(rows.slice(start, start + seatsPerIsland).map(employee)))
      if (islands.length === 3) {
        sections.push(studio(islands))
        islands = []
      }
    }
    if (islands.length) sections.push(studio(islands))
    return sections
  }

  const memberHtml = (member: Member, group: Team, index: number): string => {
    const team = escapeHtml(group.name)
    const name = escapeHtml(member.name)
    const role = member.leader ? text('队长', 'Lead') : text('成员', 'Member')
    const status = 'status' in member ? member.status as MemberStatus | undefined : undefined
    const person = JSON.stringify([group.id, member.id])
    const classes = `employee member${member.leader ? ' leader' : ''}${status ? ` state-${status}` : ''}`
    const statusLabel = status === 'running' ? text('工作中', 'Working') : status === 'starting' ? text('启动中', 'Starting') : status === 'waiting' ? text('等待处理', 'Waiting') : status === 'failed' ? text('失败', 'Failed') : status === 'interrupted' ? text('中断', 'Interrupted') : text('空闲', 'Idle')
    const label = status ? `${role} · ${statusLabel}` : role
    return `<button type="button" class="${classes}" data-can-rest
      aria-haspopup="dialog" aria-label="${name} · ${team} · ${escapeHtml(label)}" data-person="${escapeHtml(person)}"${outfit(person, true)}
      data-name="${name}" data-context="${team}" data-status="${escapeHtml(label)}" data-pose="${status ?? 'member'}" data-facing="${index % 2 ? 'left' : 'right'}"></button>`
  }

  function teams(groups: TeamGroup[], hasTeams: boolean) {
    const islands: string[] = []
    const missing: string[] = []
    groups.forEach((group, color) => {
      const count = group.members?.length
      const fraction = count === group.total ? count : `${count} / ${group.total}`
      const summary = count === undefined ? text('未导入名单', 'Roster unavailable')
        : text(`${fraction} 人`, `${fraction} ${group.total === 1 ? 'member' : 'members'}`)
      const heading = (detail: string) => `<h3 class="team-${color % 4}">${escapeHtml(group.name)}<small>${detail}</small></h3>`
      if (!group.members) {
        missing.push(`<section class="team-group">${heading(summary)}</section>`)
        return
      }
      const { members } = group
      for (let i = 0; i < members.length; i += seatsPerIsland) {
        const seats = members.slice(i, i + seatsPerIsland).map((member, index) => memberHtml(member, group, index))
        const sign = i === 0 ? summary : `${i + 1}–${i + seats.length} / ${members.length}`
        islands.push(island(seats, heading(sign)))
      }
    })
    if (islands.length) return [`<section class="team-group">${studio(islands)}</section>`, ...missing]
    return missing.length ? missing : [
      `<div class="empty"><strong>${hasTeams ? text('没有匹配的团队或成员', 'No matching teams or members') : text('暂无可读取团队', 'No readable teams')}</strong></div>`,
    ]
  }

  function empty(filtered: boolean) {
    const title = filtered ? text('没有匹配的员工', 'No matching staff') : text('办公室还很安静', 'The office is quiet')
    const hint = filtered ? text('换个筛选条件试试。', 'Try another filter or search term.')
      : text('启动一个会话后，智能体会出现在这里。', 'Start a conversation and an agent will appear here.')
    return `<div class="empty"><div><div class="empty-art">${filtered ? '⌕' : '⌂'}</div><strong>${title}</strong><span>${hint}</span></div></div>`
  }

  return { employee, studios, teams, empty }
}
