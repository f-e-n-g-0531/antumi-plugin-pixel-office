import assert from 'node:assert/strict'
import { floorMarkup } from '../src/page/floor.ts'
import { readRoster, teamGroups, teamRooms, teamSummary } from '../src/page/roster.ts'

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
const floor = floorMarkup((zh, en) => en)
const rooms = floor.teams(all, true).join('')
assert.equal(rooms.match(/class="studio"/g).length, 6)
assert.equal(rooms.match(/class="commons"/g).length, 6)
assert.equal(rooms.match(/<h3 /g).length, 17)
assert.deepEqual(rooms.split('class="studio"').slice(1).map(room => room.match(/data-can-rest/g).length), [12, 12, 12, 12, 12, 8])
assert.equal(rooms.match(/data-look="[^"]+" data-can-rest/g).length, 68)
assert.equal(rooms.match(/data-status="Lead"/g).length, 17)
assert.equal(new Set(rooms.match(/data-person="[^"]+"/g)).size, 68)
assert.equal(rooms.match(/aria-haspopup="dialog"/g).length, 68)
assert.doesNotMatch(rooms, /employee-head|employee-meta| title=/)
assert.doesNotMatch(rooms, /data-updated|state-idle|state-running/)
const members = Array.from({ length: 13 }, (_, i) => ({ id: String(i), name: 'Member ' + i, leader: i === 0 }))
const large = floor.teams([{ name: 'Large', members, total: 13 }], true).join('')
assert.equal(large.match(/class="studio"/g).length, 2)
assert.equal(large.match(/data-pose="member"/g).length, 13)
const mixed = [7, 6, 4, 13].map((size, id) => ({ id, members: members.slice(0, size) }))
assert.deepEqual(teamRooms(mixed, 12).map(room => room.map(group => group.members.length)), [[7], [6, 4], [12], [1]])
assert.match(rooms, /data-facing="left"/)
assert.match(rooms, /data-facing="right"/)
assert.equal(rooms.match(/class="island"/g).length, 17)
for (const item of ['bookcase', 'reading']) assert.ok(rooms.includes('href="#' + item + '"'))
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
