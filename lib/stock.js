const base = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')

export async function freshProduct(item) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(`${base}/api/admin/get_product_detail.php?id=${encodeURIComponent(item.id)}`, {
      signal: controller.signal, headers: { 'Cache-Control': 'no-cache' },
    })
    const { success, data } = await response.json()
    if (!success || String(data?.id) !== String(item.id) || data.stock == null || !Number.isFinite(Number(data.stock))) {
      throw new Error('Stock unavailable')
    }
    return { ...item, stock: Number(data.stock) }
  } finally {
    clearTimeout(timer)
  }
}
