export type Team = { id: string; name: string }

export type OfficeConversation = {
  id: string
  title: string
  agent: string
  agentLabel: string
  state: 'stopped' | 'starting' | 'idle' | 'running' | 'waiting'
  lastTurn: 'completed' | 'interrupted' | 'failed' | null
  taskId: string | null
  updatedAt: number
}

export type OfficeState = {
  generatedAt: number
  conversations: OfficeConversation[]
  total: number
  availableAgents: { kind: string; label: string; ready: boolean }[]
  teams: Team[]
}
