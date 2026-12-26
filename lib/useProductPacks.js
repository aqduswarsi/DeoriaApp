import { useEffect, useState } from 'react'
import { packIndex, withPack } from './pack'

const base = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')

// Search responses and older saved bags can lack pack data. Fetch once per
// mounted screen, without waiting to display the original results.
export function useProductPacks(items) {
  const [index, setIndex] = useState(null)
  const missing = items.some(item => !item.packSize)
  useEffect(() => {
    if (!missing || index) return
    const controller = new AbortController()
    fetch(`${base}/api/admin/get_all_product.php`, { signal: controller.signal })
      .then(res => res.json())
      .then(json => {
        if (!controller.signal.aborted && json.success && Array.isArray(json.data)) {
          setIndex(packIndex(json.data))
        }
      })
      .catch(() => {}) // Keep products usable when the extra lookup is unavailable.
    return () => controller.abort()
  }, [missing, index])
  return index && missing ? items.map(item => withPack(item, index)) : items
}
