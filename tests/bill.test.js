const test = require('node:test')
const assert = require('node:assert/strict')
const { billHtml } = require('../lib/bill')
test('bill uses order total, escapes text and excludes OTP', () => {
  const html = billHtml({
    order_number: 'MS10', total_amount: '49', otp: '123456',
    items: [{ product_name: 'Milk & Tea', price: '25', quantity: 2 }],
  }, { address: '<script>bad()</script>', payment: 'Pending' })
  for (const text of ['MS10', '₹50.00', '₹-1.00', 'Total ₹49.00', 'Pending', 'Milk &amp; Tea']) {
    assert.ok(html.includes(text))
  }
  assert.doesNotMatch(html, /123456|<script>/)
})
