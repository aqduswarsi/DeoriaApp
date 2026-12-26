// A single unconfirmed product, independent of the saved bag.
function limitFor(item) {
  return Math.max(0, Math.min(10, Math.floor(Number(item.stock) || 0)))
}

function changeSelection(current, item, delta) {
  const same = current && String(current.item.id) === String(item.id)
  if (!same && delta < 0) return current
  const qty = Math.min(limitFor(item), (same ? current.qty : 0) + delta)
  return qty > 0 ? { item, qty } : null
}


function stockMessage(item) {
  const limit = limitFor(item)
  if (!limit) return 'Out of stock'
  return Number(item.stock) > 10 ? 'Maximum 10 per order' : `Only ${limit} left in stock`
}

function refreshSelection(current, item) {
  if (!current || String(current.item.id) !== String(item.id)) return current
  const qty = Math.min(current.qty, limitFor(item))
  return qty ? { item, qty } : null
}

module.exports = { changeSelection, limitFor, stockMessage, refreshSelection }
