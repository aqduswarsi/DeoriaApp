const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char])

const money = value => Number.isFinite(Number(value)) ? '₹' + Number(value).toFixed(2) : '—'

function billHtml(order, { address, date, method, payment }) {
  const items = Array.isArray(order.items) ? order.items : []
  const subtotal = item => Number(item.subtotal ?? item.price * item.quantity)
  const difference = Number(order.total_amount) - items.reduce((sum, item) => sum + subtotal(item), 0)
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font:15px sans-serif;color:#222;padding:24px}h1{margin-bottom:0}
    p{line-height:1.5;white-space:pre-line;overflow-wrap:anywhere}
    table{width:100%;border-collapse:collapse}th,td{padding:10px 4px;border-bottom:1px solid #ddd;text-align:right}
    th:first-child,td:first-child{text-align:left}tr{break-inside:avoid}th{background:#fff1bf}
    h2{text-align:right}
  </style></head><body>
    <h1>Mili Shop</h1>
    <p>Bill #${escape(order.order_number || order.order_id)} · ${escape(date)}
    Order status — ${escape(order.order_status)}
    ${escape(method)} · ${escape(payment)}</p>
    <p>${escape(address)}</p>
    <table><thead><tr><th>Product</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
    <tbody>${items.map(it => `<tr><td>${escape(it.product_name)}</td><td>${escape(it.quantity)}</td>
    <td>${money(it.price)}</td><td>${money(subtotal(it))}</td></tr>`).join('')}
    ${items.length && Math.abs(difference) >= 0.005 ? `<tr><td colspan="3">Net charges / discounts</td><td>${money(difference)}</td></tr>` : ''}
    </tbody></table><h2>Total ${money(order.total_amount)}</h2>
  </body></html>`
}

module.exports = { billHtml }
