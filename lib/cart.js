import AsyncStorage from '@react-native-async-storage/async-storage'

const CART_KEY = 'cart'

// Reads the cart from AsyncStorage (returns {} if empty or on error)
export const readCart = async (strict = false) => {
  try {
    const saved = await AsyncStorage.getItem(CART_KEY)
    return saved ? JSON.parse(saved) : {}
  } catch (e) {
    if (strict) throw e
    return {}
  }
}

// Adds `addQty` of a product to the saved cart (total qty never goes above `limit`)
// item: { id, name, image, categoryName, price, mrp }  -> price = selling price (number), mrp = "₹100" text or ''
export const addItemToCart = async (item, addQty, limit, { requireFullQty = true } = {}) => {
  const cart = await readCart(true)
  const existing = Number(cart[item.id]?.qty) || 0
  if (requireFullQty && existing + addQty > limit) {
    throw Object.assign(new Error('Quantity limit reached'), {
      code: 'CART_LIMIT', existing, remaining: Math.max(0, limit - existing),
    })
  }
  const newQty = Math.min(limit, existing + addQty)
  cart[item.id] = {
    id: item.id,
    name: item.name,
    image: item.image,
    categoryName: item.categoryName,
    packSize: item.packSize || cart[item.id]?.packSize || "",
    price: item.price,
    mrp: item.mrp,
    qty: newQty,
  }
  await AsyncStorage.setItem(CART_KEY, JSON.stringify(cart))
  return newQty
}
