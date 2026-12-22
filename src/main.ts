import { runPlugin, type PluginHostClient, type PluginHostResult, type PluginPageContext } from '@antumi/plugin-sdk'
import manifest from '../manifest.json' with { type: 'json' }
import type { OfficeState } from './office.js'

async function readConversations(host: PluginHostClient) {
  const conversations: PluginHostResult<'conversations.list'>['conversations'] = []
  const seen = new Set<string>()
  let offset = 0
  let total: number | undefined
  do {
    const page = await host.call('conversations.list', { tasks: true, archived: false, limit: 200, offset })
    total ??= page.total
    const before = seen.size
    for (const conversation of page.conversations) {
      if (seen.has(conversation.id)) continue
      seen.add(conversation.id)
      conversations.push(conversation)
    }
    if (before === seen.size) break
    // Offset counts host rows, including overlaps when the list changes between calls.
    offset += page.conversations.length
  } while (conversations.length < total)
  return { conversations, total }
}

async function getOfficeState(_params: unknown, { host }: PluginPageContext): Promise<OfficeState> {
  const [{ agents, teams }, { conversations, total }] = await Promise.all([
    host.call('agents.list', {}),
    readConversations(host),
  ])
  const labels = new Map(agents.map((agent) => [agent.kind, agent.label]))
  const visibleConversations = conversations.map((conversation) => ({
    id: conversation.id,
    title: conversation.title,
    agent: conversation.agent,
    agentLabel: conversation.profileName ?? labels.get(conversation.agent) ?? conversation.agent,
    state: conversation.state,
    lastTurn: conversation.lastTurn,
    taskId: conversation.taskId,
    updatedAt: conversation.updatedAt,
  }))
  return {
    generatedAt: Date.now(),
    conversations: visibleConversations,
    total,
    availableAgents: agents.filter((agent) => !agent.disabled).map((agent) => ({
      kind: agent.kind,
      label: agent.label,
      ready: agent.ready,
    })),
    teams,
  }
}

runPlugin({
  manifest,
  pages: {
    'pixel-office': {
      getOfficeState,
    },
  },
})

