import assert from 'node:assert/strict'
import { conversationList, sameConversations } from '../src/page/conversations.ts'
import { floorMarkup } from '../src/page/floor.ts'
import { officeLocale } from '../src/page/locale.ts'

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
assert.deepEqual(list.matching('idle', '').map(row => row.status), ['idle', 'stopped'])
assert.equal(list.matching('idle', 'task 0')[0].label, 'idle')
assert.equal(list.total, 8)
assert.equal(sameConversations(conversations, structuredClone(conversations)), true)
for (const change of [{ title: 'Renamed' }, { state: 'idle' }, { lastTurn: 'failed' }, { updatedAt: 2 }, { agentLabel: 'B' }]) {
  const next = structuredClone(conversations)
  Object.assign(next[0], change)
  assert.equal(sameConversations(conversations, next), false)
}
const floor = floorMarkup((zh, en) => en)
const many = Array.from({ length: 400 }, (_, id) => ({
  ...all[0], conversation: { ...all[0].conversation, id: String(id) },
}))
const sections = floor.studios(many)
const studios = sections.join('')
const changed = structuredClone(many)
changed[203].conversation.title = 'Renamed'
const updated = floor.studios(changed)
assert.deepEqual(updated.flatMap((html, i) => html === sections[i] ? [] : [i]), [16])
assert.doesNotMatch(studios, /href="#chair"/)
assert.equal(studios.match(/class="studio"/g).length, 34)
assert.equal(studios.match(/class="island"/g).length, 100)
assert.equal(studios.match(/data-art="bookcase"/g).length, 33)
assert.equal(studios.match(/data-art="reading"/g).length, 1)
assert.doesNotMatch(studios, /<use\b/)
assert.equal(studios.match(/class="employee /g).length, 400)
assert.equal(studios.match(/class="commons" aria-hidden="true"><\/div>/g).length, 34)
assert.equal(studios.match(/><\/button>/g).length, 400)
const person = row => floor.employee(row).match(/data-person="([^"]+)"/)[1]
assert.equal(new Set(many.map(person)).size, 400)
assert.equal(person(all[0]), person({ ...all[0], status: 'idle', label: 'idle' }))
for (const row of all) {
  const html = floor.employee(row)
  assert.ok(html.includes('state-' + row.status))
  assert.ok(html.includes('Studio &lt;A&gt;'))
  assert.ok(html.includes('data-pose="' + row.status + '"'))
  assert.match(html, /<button type="button" class="employee /)
  assert.match(html, /aria-haspopup="dialog"/)
  assert.doesNotMatch(html, /employee-head|employee-meta| title=/)
  assert.ok(html.includes('data-updated="' + row.conversation.updatedAt + '"'))
  assert.equal(html.includes(' data-can-rest'), row.label === 'idle')
}
const midnight = new Date(2027, 0, 1)
const before = midnight.getTime() - 60000
for (const language of ['zh', 'zh-CN', 'zh-Hant-TW', 'ZH_hk', 'en', 'en-US', 'ja', 'de-DE', 'fr', '']) {
  const chinese = ['zh', 'zh-CN', 'zh-Hant-TW', 'ZH_hk'].includes(language)
  const { locale, text, time, updatedAt } = officeLocale(language)
  assert.equal(locale, chinese ? 'zh-CN' : 'en')
  assert.equal(updatedAt(before, new Date(before)), time(before))
  assert.match(updatedAt(before, midnight), /2026/)
  assert.match(updatedAt(midnight.getTime(), new Date(2027, 0, 4)), /2027/)
  assert.equal(updatedAt(NaN), '—')
  const markup = floorMarkup(text)
  for (const row of list.matching('idle', '')) {
    assert.ok(markup.employee(row).includes(chinese ? 'data-status="空闲"' : 'data-status="Idle"'))
  }
}
console.log('Conversation ordering, filters, desk markup, languages and midnight rollover OK')
