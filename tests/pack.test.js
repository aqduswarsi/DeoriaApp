const test = require('node:test')
const assert = require('node:assert/strict')
const { packLabel, packIndex, withPack } = require('../lib/pack')

test('display the given pack or derive a label from valid unit fields', () => {
  assert.equal(packLabel({ pack_size: '100 ml', unit_value: 1, unit: 'piece' }), '100 ml')
  assert.equal(packLabel({ unit_value: 1, unit: 'piece' }), '1 piece')
  assert.equal(packLabel({ unit_value: '500.00', unit: 'g' }), '500 g')
  assert.equal(packLabel({ unit_value: 1, unit: 'kg' }), '1 kg')
  assert.equal(packLabel({ stock: 700, product_name: 'Baby Potato' }), '')
})

test('search and saved cart match catalog IDs without changing quantities or prices', () => {
  const packs = packIndex([{ id: 17, pack_size: '500 g' }, { id: 24, packSize: '100 ml' }])
  const row = { id: '17', qty: 2, price: 40 }
  assert.deepEqual(withPack(row, packs), { ...row, packSize: '500 g' })
  assert.equal(withPack({ id: 24 }, packs).packSize, '100 ml')
  assert.equal(withPack({ id: 17, packSize: '1 kg' }, packs).packSize, '1 kg')
  assert.equal(withPack({ id: 99 }, packs).packSize, undefined)
})
