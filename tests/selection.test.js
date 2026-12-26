const test = require('node:test')
const assert = require('node:assert/strict')
const { changeSelection } = require('../lib/selection')
const product = { id: 7, stock: 3 }

test('the same product across different lists shares a draft until minus reaches zero', () => {
  const one = changeSelection(null, product, 1)
  const two = changeSelection(one, { ...product, id: '7' }, 1)
  assert.equal(one.qty, 1)
  assert.equal(two.qty, 2)
  assert.equal(changeSelection(two, product, -1).qty, 1)
  assert.equal(changeSelection(one, product, -1), null)
})

test('selection respects stock and limit and resets for another item', () => {
  const three = changeSelection(null, product, 5)
  assert.equal(three.qty, 3)
  assert.equal(changeSelection(three, { id: 9, stock: 2 }, 1).qty, 1)
  assert.equal(changeSelection(null, { stock: 0 }, 1), null)
  assert.equal(changeSelection(null, { stock: 50 }, 11).qty, 10)
})

const { refreshSelection, stockMessage } = require('../lib/selection')
test('Broccoflower stock falls from four selected to two available', () => {
  const old = { item: { id: 16, stock: 299 }, qty: 4 }
  const latest = { id: '16', stock: 2 }
  const draft = refreshSelection(old, latest)
  assert.equal(draft.qty, 2)
  assert.equal(changeSelection(draft, latest, 1).qty, 2)
  assert.equal(stockMessage(latest), 'Only 2 left in stock')
  assert.equal(refreshSelection(old, { id: 16, stock: 0 }), null)
  assert.equal(stockMessage({stock: 0}), 'Out of stock')
  assert.equal(stockMessage({stock: 50}), 'Maximum 10 per order')
})
