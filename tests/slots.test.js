const test = require('node:test')
const assert = require('node:assert/strict')
const { availableSlots, isValidSlot } = require('../lib/slots')
const today = time => Date.parse('2026-12-26T' + time + '+05:30')

test('today in India, including the last available hour', () => {
  assert.equal(availableSlots(today('00:01')).length, 15)
  assert.equal(availableSlots(today('06:59'))[0].hour, 7)
  assert.equal(availableSlots(today('07:00'))[0].hour, 8)
  assert.deepEqual(availableSlots(today('12:43')).map(s => s.hour), [13,14,15,16,17,18,19,20,21])
  assert.equal(availableSlots(today('20:59')).length, 1)
  assert.equal(availableSlots(today('21:00')).length, 0)
})

test('revalidate selection after payment delay or midnight', () => {
  const [slot] = availableSlots(today('12:43'))
  assert.ok(isValidSlot(slot, today('12:59')))
  assert.ok(!isValidSlot(slot, today('13:00')))
  assert.ok(!isValidSlot(slot, today('00:01') + 86400000))
  assert.ok(!isValidSlot(null))
})
