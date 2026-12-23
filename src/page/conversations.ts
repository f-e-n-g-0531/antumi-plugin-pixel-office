import type { OfficeConversation } from '../office'

const statusOrder = {
  running: 0, starting: 1, waiting: 2, failed: 3, interrupted: 4, idle: 5, stopped: 5,
}

type Status = keyof typeof statusOrder
export type ConversationRow = {
  conversation: OfficeConversation
  status: Status
  label: Exclude<Status, 'stopped'>
}

function statusOf({ state, lastTurn }: OfficeConversation): Status {
  if (state === 'stopped' && (lastTurn === 'failed' || lastTurn === 'interrupted')) return lastTurn
  return state
}

// Only fields used by the cards and search can invalidate an existing list.
export function sameConversations(previous: OfficeConversation[], next: OfficeConversation[]) {
  return previous.length === next.length && previous.every((row, i) => {
    const other = next[i]
    return row.id === other.id && row.title === other.title && row.agentLabel === other.agentLabel
      && row.updatedAt === other.updatedAt && statusOf(row) === statusOf(other)
  })
}

// Sorting and totals belong to the snapshot. Search changes only the visible desks.
export function conversationList(conversations: OfficeConversation[]) {
  let active = 0
  let waiting = 0
  const rows = conversations.map(conversation => {
    const status = statusOf(conversation)
    // Keep the sleeping pose when the agent process has exited normally.
    const label: ConversationRow['label'] = status === 'stopped' ? 'idle' : status
    const filter = label === 'running' || label === 'starting' ? 'active' : label
    if (filter === 'active') active++
    if (filter === 'waiting') waiting++
    const search = `${conversation.agentLabel} ${conversation.title}`.toLocaleLowerCase()
    return { conversation, status, label, filter, search }
  })
  rows.sort((a, b) => statusOrder[a.status] - statusOrder[b.status]
    || b.conversation.updatedAt - a.conversation.updatedAt)

  return {
    active, waiting, total: rows.length,
    matching(filter: string, query: string) {
      if (filter === 'all' && !query) return rows
      return rows.filter(row => (filter === 'all' || row.filter === filter) && row.search.includes(query))
    },
  }
}
