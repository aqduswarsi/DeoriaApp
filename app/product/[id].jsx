import { useStockNotice } from '../../components/StockNotice'
import OutOfStock from '../../components/OutOfStock'
import PackBadge from '../../components/PackBadge'
import { packLabel } from '../../lib/pack'
import Bag from '../(tabs)/bag'
import React, { useState, useEffect, useRef } from 'react'
import {
  Alert,
  View,
  Text,
  Image,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  StatusBar,
  ActivityIndicator,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Stack, useRouter, useLocalSearchParams } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { addItemToCart, readCart } from '../../lib/cart'

const { width } = Dimensions.get('window')

// ===== API CONFIG (from .env) =====
// In .env: EXPO_PUBLIC_API_URL=https://deoriaapi.kkvmarketing.in/
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')
const PRODUCT_DETAIL_API = `${BASE_URL}/api/admin/get_product_detail.php`
const PRODUCT_LIST_API = `${BASE_URL}/api/admin/get_all_product.php`
const PRODUCT_IMG_PATH = `${BASE_URL}/admin/products/images/`

// ===== CART STORAGE =====
// Same key and shape as the category page:
// { [productId]: { id, name, image, categoryName, price, mrp, qty } }

// ===== THEME COLORS =====
// Clean white UI, yellow is used only for buttons and highlights
const PRIMARY = '#F8CB46'
const PRIMARY_SOFT = '#FFF8DC'
const ON_PRIMARY = '#111111'
const BORDER = '#EDEDED'
const GREY_BG = '#F5F5F5'
const GREY_TEXT = '#777777'
const GREEN = '#1B8E3D'
const GREEN_SOFT = '#E6F6EB'
const RED = '#FF3D57'
const RED_SOFT = '#FFE8EB'
const ORANGE = '#F59E0B'
const ORANGE_SOFT = '#FFF4DB'

const IMG_H = 380
const MAX_QTY = 10        // maximum quantity a user can add at once
const LOW_STOCK_AT = 10   // stock at or below this is shown as "low stock"
const STOCK_BAR_MAX = 100 // stock level that fills the stock bar completely

// Converts the API product into the shape this screen needs
// price = MRP, discount_price = selling price (discount is shown only when selling price < MRP)
const formatDetail = (p) => {
  const mrp = Number(p.price) || 0
  const sell = Number(p.discount_price) || 0
  const hasDiscount = sell > 0 && sell < mrp
  return {
    id: p.id,
    name: (p.product_name || '').trim(),
    description: (p.description || '').trim(),
    categoryId: p.category_id,
    categoryName: p.category_name || '',
    packSize: packLabel(p),
    stock: Number(p.stock) || 0,
    images: [PRODUCT_IMG_PATH + p.image],
    price: hasDiscount ? sell : mrp,
    mrp: hasDiscount ? mrp : 0,
    save: hasDiscount ? mrp - sell : 0,
    off: hasDiscount ? Math.round(((mrp - sell) / mrp) * 100) : 0,
  }
}

// Converts a product from the list API into a small "You may also like" card
const formatSimilar = (p) => {
  const mrp = Number(p.price) || 0
  const sell = Number(p.discount_price) || 0
  const hasDiscount = sell > 0 && sell < mrp
  return {
    id: p.id,
    name: (p.product_name || '').trim(),
    categoryName: p.category_name || '',
    packSize: packLabel(p),
    stock: Number(p.stock) || 0,
    price: hasDiscount ? sell : mrp,
    mrp: hasDiscount ? mrp : 0,
    image: PRODUCT_IMG_PATH + p.image,
  }
}

// Static trust badges shown under the price (edit the text as needed)
const TRUST_ITEMS = [
  { icon: 'leaf-outline', label: 'Fresh Quality' },
  { icon: 'bicycle-outline', label: 'Fast Delivery' },
  { icon: 'shield-checkmark-outline', label: 'Secure Payment' },
]

const ProductDetails = () => {
  const router = useRouter()
  const { checkQuantity, cartLimit } = useStockNotice()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams() // product id coming from Home
  const id = Array.isArray(params.id) ? params.id[0] : params.id

  const [buyItem, setBuyItem] = useState(null)
  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [similar, setSimilar] = useState([])

  const [activeImg, setActiveImg] = useState(0)
  const [qty, setQty] = useState(1)
  const [wishlist, setWishlist] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [added, setAdded] = useState(false)
  const [inCartQty, setInCartQty] = useState(0) // how many of this product are already in the cart
  const [addedSimilarId, setAddedSimilarId] = useState(null) // shows a tick on the "You may also like" card
  const addTimer = useRef(null)
  const similarTimer = useRef(null)

  // Fetch the product details from the API
  const loadProduct = async () => {
    try {
      setLoading(true)
      setErrorMsg('')
      const res = await fetch(`${PRODUCT_DETAIL_API}?id=${id}`)
      const json = await res.json()
      if (json?.success && json.data) {
        const detail = formatDetail(json.data)
        setProduct(detail)
        const requested = Number(params.quickQty)
        const quick = Number.isInteger(requested) && requested > 0
        const available = Math.min(MAX_QTY, detail.stock)
        setQty(1)
        if (quick && requested <= available) {
          setQty(requested)
          setBuyItem({ ...cartProduct(detail), qty: requested })
        } else if (quick) {
          checkQuantity(detail, requested)
        }
        setActiveImg(0)
        setExpanded(false)
      } else {
        setProduct(null)
        setErrorMsg('Product not found')
      }
    } catch (e) {
      setProduct(null)
      setErrorMsg('Network or server error')
    } finally {
      setLoading(false)
    }
  }

  // Re-fetch whenever the product id changes
  useEffect(() => {
    if (!id) {
      setLoading(false)
      setErrorMsg('Product not found')
      return
    }
    loadProduct()
  }, [id])

  // Check how many of this product are already in the saved cart
  useEffect(() => {
    if (!product) return
    let active = true
    readCart().then((cart) => {
      if (active) setInCartQty(cart[product.id]?.qty || 0)
    })
    return () => {
      active = false
    }
  }, [product?.id])

  // Load "You may also like" products (same category first)
  useEffect(() => {
    if (!product) return
    let active = true

    fetch(PRODUCT_LIST_API)
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json?.success || !Array.isArray(json.data)) return
        const others = json.data.filter((p) => String(p.id) !== String(product.id))
        const sameCategory = others.filter((p) => p.category_id === product.categoryId)
        const list = sameCategory.length > 0 ? sameCategory : others
        setSimilar(list.slice(0, 8).map(formatSimilar))
      })
      .catch(() => {
        // The "You may also like" section is optional, so errors are ignored
      })

    return () => {
      active = false
    }
  }, [product?.id])

  useEffect(
    () => () => {
      clearTimeout(addTimer.current)
      clearTimeout(similarTimer.current)
    },
    []
  )

  const handleGalleryScroll = (e) => {
    setActiveImg(Math.round(e.nativeEvent.contentOffset.x / width))
  }

  const cartProduct = (product) => ({
    id: product.id,
    name: product.name,
    image: product.images[0],
    categoryName: product.categoryName,
    packSize: product.packSize,
    price: product.price,
    mrp: product.mrp > 0 ? `₹${product.mrp}` : '',
  })

  // Save this product (with the selected quantity) to AsyncStorage
  const handleAdd = async () => {
    try {
      const limit = Math.max(1, Math.min(MAX_QTY, product.stock))
      const newQty = await addItemToCart(
        cartProduct(product),
        qty,
        limit
      )
      setInCartQty(newQty)
      setAdded(true)
      clearTimeout(addTimer.current)
      addTimer.current = setTimeout(() => setAdded(false), 1500)
    } catch (e) {
      if (e.code === 'CART_LIMIT') cartLimit(product, e)
      else Alert.alert('Cart', 'Could not add this product.')
    }
  }

  // "+" on a "You may also like" card: adds 1 of that product to the cart
  const handleAddSimilar = async (s) => {
    if (s.stock <= 0) return
    try {
      const limit = Math.max(1, Math.min(MAX_QTY, s.stock))
      await addItemToCart(
        {
          id: s.id,
          name: s.name,
          image: s.image,
          categoryName: s.categoryName,
          packSize: s.packSize,
          price: s.price,
          mrp: s.mrp > 0 ? `₹${s.mrp}` : '',
        },
        1,
        limit
      )
      setAddedSimilarId(s.id)
      clearTimeout(similarTimer.current)
      similarTimer.current = setTimeout(() => setAddedSimilarId(null), 1200)
    } catch (e) {
      if (e.code === 'CART_LIMIT') cartLimit(s, e)
      else Alert.alert('Cart', 'Could not add this product.')
    }
  }

  if (buyItem) return <Bag buyItem={buyItem} onCancel={() => params.quickQty && router.canGoBack() ? router.back() : setBuyItem(null)} />

  /* ---------- Loading / Error ---------- */
  if (loading) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ headerShown: false }} />
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ActivityIndicator size="large" color={ON_PRIMARY} />
      </View>
    )
  }

  if (errorMsg || !product) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ headerShown: false }} />
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <Ionicons name="alert-circle-outline" size={64} color={ON_PRIMARY} />
        <Text style={styles.errorTitle}>{errorMsg || 'Product not found'}</Text>
        <View style={styles.errorActions}>
          {errorMsg === 'Network or server error' && (
            <TouchableOpacity style={[styles.errorBtn, { marginRight: 12 }]} onPress={loadProduct}>
              <Text style={styles.errorBtnText}>RETRY</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.errorBtn} onPress={() => router.back()}>
            <Text style={styles.errorBtnText}>GO BACK</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  /* ---------- Derived values ---------- */
  const outOfStock = product.stock <= 0
  const lowStock = !outOfStock && product.stock <= LOW_STOCK_AT
  const maxQty = Math.max(1, Math.min(MAX_QTY, product.stock))
  const total = product.price * qty

  // Stock status colors / text / bar width
  const stockColor = outOfStock ? RED : lowStock ? ORANGE : GREEN
  const stockBg = outOfStock ? RED_SOFT : lowStock ? ORANGE_SOFT : GREEN_SOFT
  const stockText = outOfStock ? 'Out of stock' : lowStock ? 'Only a few left' : 'In stock'
  const stockPercent = outOfStock
    ? 0
    : Math.min(100, Math.max(6, (product.stock / STOCK_BAR_MAX) * 100))

  return (
    <View style={styles.flex}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        contentContainerStyle={{ paddingBottom: 28 }}
      >
        {/* ===== Image gallery (image is fully visible, never cropped) ===== */}
        <View style={styles.gallery}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleGalleryScroll}
          >
            {product.images.map((uri, i) => (
              <View key={i} style={styles.galleryItem}>
                <Image source={{ uri }} style={styles.galleryImage} resizeMode="contain" />
              </View>
            ))}
          </ScrollView>

          {/* Top buttons */}
          <View style={[styles.topBar, { top: insets.top + 10 }]}>
            <TouchableOpacity
              style={styles.roundBtn}
              onPress={() => router.back()}
              activeOpacity={0.85}
            >
              <Ionicons name="arrow-back" size={24} color={ON_PRIMARY} />
            </TouchableOpacity>

            <View style={styles.topRight}>
              <TouchableOpacity
                style={[styles.roundBtn, { marginRight: 10 }]}
                onPress={() => setWishlist(!wishlist)}
                activeOpacity={0.85}
              >
                <Ionicons
                  name={wishlist ? 'heart' : 'heart-outline'}
                  size={24}
                  color={wishlist ? RED : ON_PRIMARY}
                />
              </TouchableOpacity>
              <TouchableOpacity style={styles.roundBtn} activeOpacity={0.85}>
                <Ionicons name="share-social-outline" size={23} color={ON_PRIMARY} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Discount badge (only when the product has a discount) */}
          {product.off > 0 && (
            <View style={[styles.offBadge, { top: insets.top + 68 }]}>
              <Text style={styles.offBadgeText}>{product.off}% OFF</Text>
            </View>
          )}

          {/* Image counter + dots (only when there is more than one image) */}
          {product.images.length > 1 && (
            <>
              <View style={styles.counterPill}>
                <Ionicons name="images-outline" size={14} color="#FFFFFF" />
                <Text style={styles.counterText}>
                  {activeImg + 1}/{product.images.length}
                </Text>
              </View>

              <View style={styles.dotsWrap}>
                {product.images.map((_, i) => (
                  <View key={i} style={[styles.dot, i === activeImg && styles.dotActive]} />
                ))}
              </View>
            </>
          )}
        </View>

        {/* ===== Info sheet ===== */}
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />

          {/* Category chip */}
          {product.categoryName ? (
            <View style={styles.categoryChip}>
              <Ionicons name="pricetag" size={13} color="#7A5A00" />
              <Text style={styles.categoryChipText}>{product.categoryName}</Text>
            </View>
          ) : null}

          <Text style={styles.name}>{product.name}</Text>
          <PackBadge label={product.packSize} />

          {/* Price */}
          <View style={styles.priceCard}>
            <View style={styles.priceRow}>
              <Text style={styles.price}>₹{product.price}</Text>
              {product.mrp > 0 && <Text style={styles.mrp}>₹{product.mrp}</Text>}
              {product.off > 0 && (
                <View style={styles.offChip}>
                  <Text style={styles.offChipText}>{product.off}% OFF</Text>
                </View>
              )}
            </View>
            <Text style={styles.taxText}>
              {product.save > 0 ? `You save ₹${product.save}  •  ` : ''}Inclusive of all taxes
            </Text>
          </View>

          {/* Stock status card */}
          <View style={[styles.stockCard, { backgroundColor: stockBg }]}>
            <View style={styles.stockTop}>
              <Ionicons
                name={outOfStock ? 'close-circle' : lowStock ? 'flame' : 'checkmark-circle'}
                size={22}
                color={stockColor}
              />
              <Text style={[styles.stockTitle, { color: stockColor }]}>{stockText}</Text>
            </View>
            {!outOfStock && (
              <View style={styles.stockTrack}>
                <View
                  style={[
                    styles.stockFill,
                    { width: `${stockPercent}%`, backgroundColor: stockColor },
                  ]}
                />
              </View>
            )}
          </View>

          {/* Already in cart info */}
          {inCartQty > 0 && (
            <View style={styles.inCartRow}>
              <Ionicons name="cart" size={18} color={GREEN} />
              <Text style={styles.inCartText}>{inCartQty} already in your cart</Text>
            </View>
          )}

          {/* Trust badges */}
          <View style={styles.trustRow}>
            {TRUST_ITEMS.map((t) => (
              <View key={t.label} style={styles.trustItem}>
                <View style={styles.trustIconWrap}>
                  <Ionicons name={t.icon} size={22} color={ON_PRIMARY} />
                </View>
                <Text style={styles.trustText}>{t.label}</Text>
              </View>
            ))}
          </View>

          <View style={styles.divider} />

          {/* Description */}
          {product.description ? (
            <>
              <Text style={styles.sectionTitle}>About this product</Text>
              <Text style={styles.description} numberOfLines={expanded ? undefined : 3}>
                {product.description}
              </Text>
              {product.description.length > 120 && (
                <TouchableOpacity
                  onPress={() => setExpanded(!expanded)}
                  style={styles.readMoreBtn}
                  activeOpacity={0.8}
                >
                  <Text style={styles.readMore}>{expanded ? 'Show less' : 'Read more'}</Text>
                  <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={ON_PRIMARY}
                  />
                </TouchableOpacity>
              )}

              <View style={styles.divider} />
            </>
          ) : null}

          {/* Details table */}
          <Text style={styles.sectionTitle}>Product Details</Text>
          <View style={styles.detailsBox}>
            {[
              { k: 'Category', v: product.categoryName || '-' },
              { k: 'Availability', v: outOfStock ? 'Out of stock' : 'In stock' },
            ].map((d, i, arr) => (
              <View
                key={d.k}
                style={[
                  styles.detailRow,
                  i % 2 === 0 && styles.detailRowAlt,
                  i === arr.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <Text style={styles.detailKey}>{d.k}</Text>
                <Text style={styles.detailVal}>{d.v}</Text>
              </View>
            ))}
          </View>

          {/* Similar products */}
          {similar.length > 0 && (
            <>
              <View style={styles.divider} />
              <Text style={[styles.sectionTitle, { marginBottom: 14 }]}>You may also like</Text>
            </>
          )}
        </View>

        {similar.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.similarScroll}
            style={{ backgroundColor: '#FFFFFF' }}
          >
            {similar.map((s) => (
              <TouchableOpacity
                key={s.id}
                style={styles.similarCard}
                activeOpacity={0.9}
                onPress={() => router.push(`/product/${s.id}`)}
              >
                <View style={styles.similarImageWrap}>
                  <Image source={{ uri: s.image }} style={styles.similarImage} resizeMode="contain" />
                </View>
                <Text style={styles.similarName} numberOfLines={1}>{s.name}</Text>
                <PackBadge label={s.packSize} />
                <View style={styles.similarPriceRow}>
                  <View style={{ flex: 1, marginRight: 3 }}>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.similarPrice}>₹{s.price}</Text>
                    {s.mrp > 0 && <Text style={styles.similarMrp}>₹{s.mrp}</Text>}
                  </View>
                  {s.stock <= 0 ? <OutOfStock inline /> : (
                    <TouchableOpacity
                      style={[
                        styles.similarAdd,
                        addedSimilarId === s.id && { backgroundColor: GREEN },
                      ]}
                      activeOpacity={0.8}
                      onPress={() => handleAddSimilar(s)}
                    >
                      {addedSimilarId === s.id ? (
                        <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                      ) : (
                        <Text style={styles.similarAddText}>+</Text>
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </ScrollView>

      {/* ===== Bottom bar (fixed) ===== */}
      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <View style={styles.bottomInner}>
          <View style={[styles.stepper, outOfStock && styles.disabled]}>
            <TouchableOpacity
              style={styles.stepBtn}
              disabled={outOfStock}
              onPress={() => setQty((q) => Math.max(1, q - 1))}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="remove" size={22} color={ON_PRIMARY} />
            </TouchableOpacity>
            <Text style={styles.stepQty}>{qty}</Text>
            <TouchableOpacity
              style={styles.stepBtn}
              disabled={outOfStock}
              onPress={() => { if (checkQuantity(product, qty + 1)) setQty(q => Math.min(maxQty, q + 1)) }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="add" size={22} color={ON_PRIMARY} />
            </TouchableOpacity>
          </View>

          <Text style={styles.addBtnText}>₹{total}</Text>
        </View>
        <View style={[styles.bottomInner, { paddingTop: 0, gap: 10 }]}>
          <TouchableOpacity
            style={[styles.addBtn, added && styles.addBtnDone, outOfStock && styles.addBtnDisabled]}
            onPress={handleAdd}
            disabled={outOfStock}
            activeOpacity={0.88}
          >
            <Ionicons
              name={added ? 'checkmark-circle' : 'cart-outline'}
              size={19}
              color={added ? '#FFFFFF' : outOfStock ? '#8A8A8A' : ON_PRIMARY}
            />
            <Text
              adjustsFontSizeToFit numberOfLines={1}
              style={[
                styles.addBtnText, { fontSize: 14, flexShrink: 1 },
                added && { color: '#FFFFFF' },
                outOfStock && { color: '#8A8A8A' },
              ]}
            >
              {outOfStock ? 'OUT OF STOCK' : added ? 'Added' : 'Add to Cart'}
            </Text>
          </TouchableOpacity>
          {!outOfStock && (
            <TouchableOpacity
              style={[styles.addBtn, styles.addBtnDone]}
              onPress={() => setBuyItem({ ...cartProduct(product), qty })}
            >
              <Text style={[styles.addBtnText, { color: '#fff', fontSize: 15, marginLeft: 0 }]}>Buy Now</Text>
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>
    </View>
  )
}

export default ProductDetails

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  center: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginTop: 12,
    textAlign: 'center',
  },
  errorActions: {
    flexDirection: 'row',
    marginTop: 20,
  },
  errorBtn: {
    backgroundColor: PRIMARY,
    paddingVertical: 14,
    paddingHorizontal: 30,
    borderRadius: 16,
  },
  errorBtnText: {
    color: ON_PRIMARY,
    fontWeight: '900',
    fontSize: 16,
    letterSpacing: 0.8,
  },

  /* ===== Gallery ===== */
  gallery: {
    height: IMG_H,
    backgroundColor: '#F7F7F7',
  },
  galleryItem: {
    width,
    height: IMG_H,
    paddingTop: 70,    // space for the top buttons
    paddingBottom: 44, // space for the rounded sheet overlap
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  galleryImage: {
    width: '100%',
    height: '100%',
  },
  topBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topRight: {
    flexDirection: 'row',
  },
  roundBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  offBadge: {
    position: 'absolute',
    left: 16,
    backgroundColor: RED,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    shadowColor: RED,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  offBadgeText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  counterPill: {
    position: 'absolute',
    right: 16,
    bottom: 54,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(17,17,17,0.72)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  counterText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    marginLeft: 5,
  },
  dotsWrap: {
    position: 'absolute',
    bottom: 56,
    alignSelf: 'center',
    flexDirection: 'row',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(0,0,0,0.2)',
    marginHorizontal: 3,
  },
  dotActive: {
    backgroundColor: PRIMARY,
    width: 26,
  },

  /* ===== Sheet ===== */
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -32,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 46,
    height: 5,
    borderRadius: 3,
    backgroundColor: BORDER,
    marginBottom: 18,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: PRIMARY_SOFT,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FFE9A3',
  },
  categoryChipText: {
    marginLeft: 6,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#7A5A00',
    letterSpacing: 0.3,
  },
  name: {
    fontSize: 30,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginTop: 10,
    letterSpacing: -0.4,
  },

  /* Price */
  priceCard: {
    marginTop: 18,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: BORDER,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  price: {
    fontSize: 38,
    fontWeight: '900',
    color: '#000',
    letterSpacing: -0.5,
  },
  mrp: {
    fontSize: 20,
    fontWeight: '700',
    color: '#9A9A9A',
    textDecorationLine: 'line-through',
    marginLeft: 12,
  },
  offChip: {
    marginLeft: 'auto',
    backgroundColor: GREEN_SOFT,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  offChipText: {
    fontSize: 15,
    fontWeight: '900',
    color: GREEN,
  },
  taxText: {
    marginTop: 6,
    fontSize: 14.5,
    color: GREY_TEXT,
    fontWeight: '700',
  },

  /* Stock card */
  stockCard: {
    marginTop: 14,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
  },
  stockTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stockTitle: {
    marginLeft: 8,
    fontSize: 16.5,
    fontWeight: '900',
  },
  stockTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(0,0,0,0.08)',
    marginTop: 12,
    overflow: 'hidden',
  },
  stockFill: {
    height: '100%',
    borderRadius: 4,
  },

  /* Already in cart */
  inCartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 12,
    backgroundColor: GREEN_SOFT,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  inCartText: {
    marginLeft: 6,
    fontSize: 14.5,
    fontWeight: '800',
    color: GREEN,
  },

  /* Trust badges */
  trustRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  trustItem: {
    flex: 1,
    alignItems: 'center',
  },
  trustIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: PRIMARY_SOFT,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FFE9A3',
  },
  trustText: {
    marginTop: 8,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#333',
    textAlign: 'center',
  },

  divider: {
    height: 1,
    backgroundColor: BORDER,
    marginVertical: 24,
  },
  sectionTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginBottom: 12,
    letterSpacing: -0.2,
  },

  /* Description */
  description: {
    fontSize: 16.5,
    lineHeight: 26,
    color: '#444',
    fontWeight: '600',
  },
  readMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 10,
    backgroundColor: GREY_BG,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  readMore: {
    fontSize: 15.5,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginRight: 4,
  },

  /* Details table */
  detailsBox: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  detailRowAlt: {
    backgroundColor: '#FAFAFA',
  },
  detailKey: {
    fontSize: 16,
    fontWeight: '700',
    color: GREY_TEXT,
  },
  detailVal: {
    fontSize: 16,
    fontWeight: '900',
    color: ON_PRIMARY,
    maxWidth: '55%',
    textAlign: 'right',
  },

  /* Similar */
  similarScroll: {
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 14,
  },
  similarCard: {
    width: 156,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 10,
    marginRight: 14,
    shadowColor: '#000',
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  similarImageWrap: {
    width: '100%',
    height: 112,
    borderRadius: 14,
    backgroundColor: '#F7F7F7',
    padding: 6,
  },
  similarImage: {
    width: '100%',
    height: '100%',
  },
  similarName: {
    fontSize: 16.5,
    fontWeight: '900',
    color: '#111',
    marginTop: 10,
  },
  similarPriceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  similarPrice: {
    fontSize: 19,
    fontWeight: '900',
    color: '#000',
  },
  similarMrp: {
    fontSize: 13,
    fontWeight: '700',
    color: '#9A9A9A',
    textDecorationLine: 'line-through',
  },
  similarAdd: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  similarAddText: {
    color: ON_PRIMARY,
    fontSize: 22,
    fontWeight: '900',
    marginTop: -2,
  },

  /* ===== Bottom bar ===== */
  bottomBar: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 18,
  },
  bottomInner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 18,
    height: 58,
    paddingHorizontal: 6,
    marginRight: 12,
  },
  disabled: {
    opacity: 0.5,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepQty: {
    minWidth: 36,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '900',
    color: ON_PRIMARY,
  },
  addBtn: {
    flex: 1,
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PRIMARY,
    borderRadius: 18,
    shadowColor: PRIMARY,
    shadowOpacity: 0.55,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  addBtnDone: {
    backgroundColor: GREEN,
    shadowColor: GREEN,
  },
  addBtnDisabled: {
    backgroundColor: '#E5E5E5',
    shadowOpacity: 0,
    elevation: 0,
  },
  addBtnText: {
    fontSize: 18,
    fontWeight: '900',
    color: ON_PRIMARY,
    letterSpacing: 0.6,
    marginLeft: 8,
  },
})