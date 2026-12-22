import assert from 'node:assert/strict'
import { readRoster, teamGroups, teamSummary } from '../src/page/roster.ts'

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
const all = teamGroups(teams, roster, '', '')
assert.equal(all.length, 17)
assert.equal(all.flatMap(group => group.members).length, 68)
assert.ok(all.every(group => group.members[0].leader))
assert.deepEqual(teamSummary(all), { teams: 17, seats: 68, leads: 17, missing: 0 })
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
