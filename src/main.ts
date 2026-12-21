import { runPlugin, type PluginPageContext } from '@antumi/plugin-sdk'
import manifest from '../manifest.json' with { type: 'json' }

async function getOfficeState(_params: unknown, context: PluginPageContext) {
  const [agentData, conversationData] = await Promise.all([
    context.host.call('agents.list', {}),
    context.host.call('conversations.list', { tasks: true, archived: false, limit: 100 }),
  ])
  const labels = new Map(agentData.agents.map((agent) => [agent.kind, agent.label]))
  const conversations = conversationData.conversations.map((conversation) => ({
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
    conversations,
    total: conversationData.total,
    availableAgents: agentData.agents.filter((agent) => !agent.disabled).map((agent) => ({
      kind: agent.kind,
      label: agent.label,
      ready: agent.ready,
    })),
    teams: agentData.teams,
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

