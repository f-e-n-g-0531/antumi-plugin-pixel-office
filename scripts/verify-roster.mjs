import assert from 'node:assert/strict'
import { floorMarkup } from '../src/page/floor.ts'
import { agentStatuses } from '../src/page/conversations.ts'
import { officeMood, officePulse } from '../src/page/office-pulse.ts'
import { readRoster, restoreRoster, rosterState, teamGroups, teamSummary } from '../src/page/roster.ts'

const teamPulse = { mode: 'teams', total: 4, active: 0, waiting: 0, attention: 0, teams: 1, seats: 4 }
assert.equal(officeMood(teamPulse), 'teamwork')
assert.match(officePulse((zh, en) => en, teamPulse), /team|seat/)
const teams = Array.from({ length: 17 }, (_, i) => ({ id: String(i), name: 'Studio ' + i }))
const squads = teams.map(team => ({
  sourceId: team.id,
  fields: {
    instructions: 'private',
    leaderId: '3',
    members: [0, 1, 2, 3].map(i => ({ id: String(i), name: 'Artist ' + i, role: 'private' })),
  },
}))
const config = { kind: 'antumi-config', schemaVersion: 1, squads }
const roster = readRoster(config, teams)
assert.equal(JSON.stringify(roster).includes('private'), false)
assert.deepEqual(readRoster(JSON.parse(JSON.stringify(roster))), roster)
const statuses = agentStatuses([
  { id: 'c1', agent: '0', state: 'running', lastTurn: null, title: '', agentLabel: '', taskId: null, updatedAt: 1 },
  { id: 'c2', agent: '1', state: 'idle', lastTurn: 'failed', title: '', agentLabel: '', taskId: null, updatedAt: 2 },
])
const all = teamGroups(teams, roster, '', '', statuses)
assert.equal(all.length, 17)
assert.equal(all.flatMap(group => group.members).length, 68)
assert.equal(all[0].members.find(member => member.id === '0').status, 'running')
assert.equal(all[0].members.find(member => member.id === '1').status, 'failed')
assert.equal(all[0].members.find(member => member.id === '2').status, undefined)
assert.ok(all.every(group => group.members[0].leader))
assert.deepEqual(teamSummary(all), { teams: 17, seats: 68, leads: 17, missing: 0 })
const floor = floorMarkup((zh, en) => en)
const rooms = floor.teams(all, true).join('')
assert.equal(rooms.match(/class="studio"/g).length, 1)
assert.equal(rooms.match(/class="commons"/g).length, 1)
assert.equal(rooms.match(/<h3 /g).length, 17)
assert.match(rooms, /class="open-plan"/)
assert.equal(rooms.match(/data-can-rest/g).length, 68)
assert.equal(rooms.match(/><\/button>/g).length, 68)
assert.equal(rooms.match(/href="#cafe"/g).length, 1)
assert.equal(rooms.match(/data-status="Lead · Working"/g)?.length ?? 0, 0)
assert.equal(rooms.match(/data-status="Lead"/g)?.length ?? 0, 17)
assert.equal(rooms.match(/data-status="Member · Working"/g)?.length ?? 0, 17)
assert.equal(rooms.match(/data-status="Member · Failed"/g)?.length ?? 0, 17)
assert.equal(rooms.match(/data-pose="running"/g)?.length ?? 0, 17)
assert.equal(rooms.match(/data-pose="failed"/g)?.length ?? 0, 17)
assert.equal(new Set(rooms.match(/data-person="[^"]+"/g)).size, 68)
assert.equal(rooms.match(/aria-haspopup="dialog"/g).length, 68)
assert.doesNotMatch(rooms, /employee-head|employee-meta| title=/)
assert.doesNotMatch(rooms, /data-updated/)
const members = Array.from({ length: 13 }, (_, i) => ({ id: String(i), name: 'Member ' + i, leader: i === 0 }))
const large = floor.teams([{ id: '0', name: 'Large', members, total: 13 }], true).join('')
assert.equal(large.match(/class="studio"/g).length, 1)
assert.equal(large.match(/data-pose="member"/g).length, 13)
assert.equal(large.match(/class="island"/g).length, 4)
const mixed = [7, 6, 4, 13].map((size, id) => ({ id: String(id), name: 'Group ' + id, members: members.slice(0, size), total: size }))
const islands = floor.teams(mixed, true).join('').split('class="island"').slice(1)
assert.deepEqual(islands.map(html => html.match(/data-person=/g).length), [4, 3, 4, 2, 4, 4, 4, 4, 1])
for (const html of islands) assert.equal(new Set(html.match(/data-context="[^"]+"/g)).size, 1)
const huge = Array.from({ length: 250 }, (_, i) => ({ ...all[0], id: String(i) }))
const bigRoster = readRoster({ kind: 'office-roster', teams: huge })
assert.equal(rosterState(null), null)
assert.deepEqual(restoreRoster(rosterState(roster)), roster)
assert.ok(Buffer.byteLength(JSON.stringify(bigRoster)) > 32768)
const saved = JSON.stringify(rosterState(bigRoster))
assert.ok(Buffer.byteLength(saved) < 32768)
assert.deepEqual(restoreRoster(JSON.parse(saved)), bigRoster)
assert.throws(() => restoreRoster({ kind: 'office-seats', teams: [['a', [['m', '']]]] }))
const plan = floor.teams(huge, true).join('')
assert.equal(plan.match(/class="studio"/g).length, 1)
assert.equal(new Set(plan.match(/data-person="[^"]+"/g)).size, 1000)
assert.match(rooms, /data-facing="left"/)
assert.match(rooms, /data-facing="right"/)
assert.equal(rooms.match(/class="island"/g).length, 17)
assert.match(floor.teams(all.slice(0, 3), true).join(''), /data-art="bookcase"/)
assert.match(floor.teams(all.slice(0, 2), true).join(''), /data-art="reading"/)
assert.doesNotMatch(floor.teams(teamGroups(teams, null, '', ''), true).join(''), /class="studio"|data-can-rest/)
assert.deepEqual(teamSummary(teamGroups(teams, null, '', '')), { teams: 17, seats: null, leads: null, missing: 17 })
assert.deepEqual(teamSummary(teamGroups(teams, roster, '3', 'artist 2')), { teams: 1, seats: 1, leads: 0, missing: 0 })
const partial = readRoster(config, teams.slice(0, 2))
assert.deepEqual(teamSummary(teamGroups(teams, partial, '', '')), { teams: 17, seats: 8, leads: 2, missing: 15 })
assert.equal(teamGroups(teams, null, '', '')[0].members, undefined)
assert.equal(teamGroups(teams, roster, '3', 'studio').length, 1)
assert.equal(teamGroups(teams, roster, '3', 'artist 2')[0].members.length, 1)
assert.equal(teamGroups(teams, roster, '3', 'missing').length, 0)
assert.equal(teamGroups(teams.slice(1), roster, '', '').length, 16)
assert.equal(readRoster(config, []).teams.length, 0)
assert.equal(readRoster(config, [{ id: 'different', name: teams[0].name }]).teams.length, 0)
assert.throws(() => readRoster({ ...config, schemaVersion: 2 }))
assert.throws(() => readRoster({ ...config, squads: [squads[0], squads[0]] }))
assert.throws(() => readRoster({ ...roster, teams: [{ id: '0', members: [] }] }))
assert.throws(() => readRoster({ ...roster, teams: [{ id: '0', members: [
  { id: '1', name: 'A', leader: true }, { id: '1', name: 'B', leader: false },
] }] }))
console.log('Team roster import, visibility, grouping and search OK')
