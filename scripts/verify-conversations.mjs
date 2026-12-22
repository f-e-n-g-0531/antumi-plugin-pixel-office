import assert from 'node:assert/strict'
import { conversationList, sameConversations } from '../src/page/conversations.ts'
import { floorMarkup } from '../src/page/floor.ts'

const states = ['stopped', 'idle', 'interrupted', 'failed', 'waiting', 'starting', 'running', 'running']
const conversations = states.map((state, i) => {
  const stopped = state === 'interrupted' || state === 'failed'
  return {
    id: String(i), title: 'Task ' + i, agentLabel: 'Studio <A>', updatedAt: i,
    state: stopped ? 'stopped' : state, lastTurn: stopped ? state : null,
  }
})
const list = conversationList(conversations)
const all = list.matching('all', '')
assert.deepEqual(all.map(row => row.status), states.toReversed())
assert.equal(all[0].conversation.id, '7')
assert.equal(conversations[0].id, '0')
assert.equal(list.active, 3)
assert.equal(list.waiting, 1)
assert.equal(list.matching('active', 'studio').length, 3)
assert.equal(list.matching('waiting', 'task 4').length, 1)
assert.equal(list.matching('idle', 'task 4').length, 0)
assert.equal(list.total, 8)
assert.equal(sameConversations(conversations, structuredClone(conversations)), true)
for (const change of [{ title: 'Renamed' }, { state: 'idle' }, { lastTurn: 'failed' }, { updatedAt: 2 }, { agentLabel: 'B' }]) {
  const next = structuredClone(conversations)
  Object.assign(next[0], change)
  assert.equal(sameConversations(conversations, next), false)
}
const floor = floorMarkup((zh, en) => en, String)
for (const row of all) {
  const html = floor.employee(row)
  assert.ok(html.includes('state-' + row.status))
  assert.ok(html.includes('Studio &lt;A&gt;'))
  assert.ok(html.includes('href="#chair"'))
}
console.log('Conversation ordering, totals, filters, refresh and desk markup OK')
