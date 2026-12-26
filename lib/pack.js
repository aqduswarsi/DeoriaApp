// A pack describes one sale unit. The cart qty always counts packs.
function packLabel(product) {
  const label = String(product?.pack_size ?? '').trim()
  if (label) return label
  const value = Number(product?.unit_value)
  const unit = String(product?.unit ?? '').trim()
  if (!Number.isFinite(value) || value <= 0 || !unit) return ''
  return value + ' ' + (unit === 'piece' && value !== 1 ? 'pieces' : unit)
}

function packIndex(products) {
  return new Map(products.map(p => [String(p.id), p.packSize || packLabel(p)]))
}

function withPack(item, index) {
  if (item.packSize) return item
  const packSize = index.get(String(item.id))
  return packSize ? { ...item, packSize } : item
}

module.exports = { packLabel, packIndex, withPack }
