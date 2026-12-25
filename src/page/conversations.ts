import type { OfficeConversation } from '../office'

const statusOrder = {
  running: 0, starting: 1, waiting: 2, failed: 3, interrupted: 4, idle: 5, stopped: 5,
}

type Status = keyof typeof statusOrder
export type ConversationRow = {
  conversation: OfficeConversation
  status: Status
  label: Exclude<Status, 'stopped'>
  favorite: boolean
}

function statusOf({ state, lastTurn }: OfficeConversation): Status {
  // A finished turn can leave its agent process online and idle.
  if ((state === 'idle' || state === 'stopped') && (lastTurn === 'failed' || lastTurn === 'interrupted')) return lastTurn
  return state
}

export function sameConversations(previous: OfficeConversation[], next: OfficeConversation[]) {
  return previous.length === next.length && previous.every((row, i) => {
    const other = next[i]
    return row.id === other.id && row.title === other.title && row.agentLabel === other.agentLabel
      && row.updatedAt === other.updatedAt && statusOf(row) === statusOf(other) && row.taskId === other.taskId
  })
}

// Only compare successive live snapshots, never a filtered list or a remounted room.
export function transitions(previous: OfficeConversation[], next: OfficeConversation[]) {
  const before = new Map(previous.map(row => [row.id, row]))
  const changes = new Map<string, 'complete' | 'resume' | 'change'>()
  for (const row of next) {
    const old = before.get(row.id)
    if (!old || row.updatedAt < old.updatedAt || statusOf(old) === statusOf(row)) continue
    if ((old.state === 'running' || old.state === 'waiting') && row.lastTurn === 'completed'
      && (row.state === 'idle' || row.state === 'stopped') && row.updatedAt > old.updatedAt) {
      changes.set(row.id, 'complete')
    } else if (row.state === 'running') changes.set(row.id, 'resume')
    else changes.set(row.id, 'change')
  }
  return changes
}

export function conversationList(conversations: OfficeConversation[], favorites: ReadonlySet<string> = new Set()) {
  const counts = { active: 0, waiting: 0, failed: 0, interrupted: 0, attention: 0, idle: 0, favorites: 0 }
  const rows = conversations.map(conversation => {
    const status = statusOf(conversation)
    const label: ConversationRow['label'] = status === 'stopped' ? 'idle' : status
    const filter = label === 'running' || label === 'starting' ? 'active' : label
    const attention = filter === 'waiting' || filter === 'failed' || filter === 'interrupted'
    const favorite = favorites.has(conversation.id)
    counts[filter]++
    if (attention) counts.attention++
    if (favorite) counts.favorites++
    const search = `${conversation.agentLabel} ${conversation.title}`.toLocaleLowerCase()
    return { conversation, status, label, filter, attention, favorite, search }
  })
  rows.sort((a, b) => statusOrder[a.status] - statusOrder[b.status]
    || b.conversation.updatedAt - a.conversation.updatedAt)
  return {
    ...counts, total: rows.length,
    matching(filter: string, query: string) {
      if (filter === 'all' && !query) return rows
      return rows.filter(row => (filter === 'all' || row.filter === filter
        || (filter === 'attention' && row.attention) || (filter === 'favorites' && row.favorite))
        && row.search.includes(query))
    },
  }
}
