import type { Team } from '../office'
import type { MemberStatus } from './conversations'

export type Member = { id: string; name: string; leader: boolean }
export type Roster = { kind: 'office-roster'; teams: { id: string; members: Member[] }[] }
export type TeamMember = Member & { status?: MemberStatus }
export type TeamGroup = Team & { members?: TeamMember[]; total?: number }

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const validId = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 200 && value.trim().length > 0

// A configuration export can include private prompts. Rebuild only the fields used on screen.
export function readRoster(input: unknown, visible?: Team[]): Roster {
  if (!record(input)) throw new Error('Invalid roster')
  const config = input.kind === 'antumi-config' && input.schemaVersion === 1
  const entries = config ? input.squads : input.kind === 'office-roster' ? input.teams : null
  if (!Array.isArray(entries)) throw new Error('Invalid roster')
  const allowed = visible && new Set(visible.map(team => team.id))
  const seen = new Set<string>()
  const teams: Roster['teams'] = []
  for (const entry of entries) {
    if (!record(entry)) throw new Error('Invalid team')
    const id = config ? entry.sourceId : entry.id
    if (!validId(id) || seen.has(id)) throw new Error('Invalid team ID')
    if (allowed && !allowed.has(id)) continue
    seen.add(id)
    const fields = config ? entry.fields : entry
    if (!record(fields) || !Array.isArray(fields.members)) throw new Error('Missing members')
    const members: Member[] = fields.members.map((member: unknown) => {
      if (!record(member) || !validId(member.id) || typeof member.name !== 'string'
        || !member.name.trim() || member.name.length > 60) throw new Error('Invalid member')
      const leader = config ? fields.leaderId === member.id : member.leader
      if (typeof leader !== 'boolean') throw new Error('Invalid role')
      return { id: member.id, name: member.name.trim(), leader }
    })
    if (new Set(members.map(member => member.id)).size !== members.length
      || members.filter(member => member.leader).length !== 1) throw new Error('Invalid membership')
    teams.push({ id, members: members.sort((a, b) => Number(b.leader) - Number(a.leader)) })
  }
  return { kind: 'office-roster', teams }
}

// Large rosters can outgrow the host's 32 KiB page state. readRoster puts the lead first.
export function rosterState(roster: Roster | null, limit = 32 * 1024) {
  if (!roster || new TextEncoder().encode(JSON.stringify(roster)).length <= limit) return roster
  return {
    kind: 'office-seats',
    teams: roster.teams.map(({ id, members }) => [id, members.map(member => [member.id, member.name])]),
  }
}

export function restoreRoster(input: unknown): Roster {
  if (!record(input) || input.kind !== 'office-seats') return readRoster(input)
  if (!Array.isArray(input.teams)) throw new Error('Invalid saved roster')
  const teams = input.teams.map(team => {
    if (!Array.isArray(team) || !Array.isArray(team[1])) throw new Error('Invalid saved team')
    const members = team[1].map((pair: unknown, index: number) => {
      if (!Array.isArray(pair)) throw new Error('Invalid saved member')
      return { id: pair[0], name: pair[1], leader: index === 0 }
    })
    return { id: team[0], members }
  })
  return readRoster({ kind: 'office-roster', teams })
}

export function teamGroups(teams: Team[], roster: Roster | null, selected: string, query: string,
  statuses: ReadonlyMap<string, MemberStatus> = new Map()): TeamGroup[] {
  const byTeam = new Map(roster?.teams.map(team => [team.id, team.members]))
  return teams.filter(team => !selected || team.id === selected).flatMap(team => {
    const members = byTeam.get(team.id)?.map(member => ({ ...member, status: statuses.get(member.id) }))
    const all = team.name.toLocaleLowerCase().includes(query)
    const shown = all ? members : members?.filter(member => member.name.toLocaleLowerCase().includes(query))
    return all || shown?.length ? [{ ...team, members: shown, total: members?.length }] : []
  })
}

export function teamSummary(groups: TeamGroup[]) {
  let missing = 0
  let leads = 0
  let seats = 0
  for (const { members } of groups) {
    if (!members) {
      missing++
      continue
    }
    seats += members.length
    if (members.some(member => member.leader)) leads++
  }
  const known = groups.length > missing
  return { teams: groups.length, missing, leads: known ? leads : null, seats: known ? seats : null }
}
