import { runPlugin, type PluginPageContext } from '@antumi/plugin-sdk'
import manifest from '../manifest.json' with { type: 'json' }

async function getOfficeState(_params: unknown, context: PluginPageContext) {
  const [agentData, conversationData] = await Promise.all([
    context.host.call('agents.list', {}),
    context.host.call('conversations.list', { tasks: true, archived: false, limit: 100 }),
  ])
  const agents = Array.isArray(agentData.agents) ? agentData.agents : []
  const conversations = Array.isArray(conversationData.conversations) ? conversationData.conversations : []
  const teams = Array.isArray(agentData.teams)
    ? agentData.teams.filter((team) => team && typeof team.id === 'string' && typeof team.name === 'string')
    : []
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
    total: typeof conversationData.total === 'number' ? conversationData.total : visibleConversations.length,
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

