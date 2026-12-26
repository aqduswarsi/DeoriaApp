import { useStockNotice } from '../../components/StockNotice'
import { freshProduct } from '../../lib/stock'
import PackBadge from '../../components/PackBadge'
import { packLabel } from '../../lib/pack'
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { StatusBar, View, Text, Image, FlatList, TouchableOpacity, StyleSheet, Dimensions, ActivityIndicator } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter, useLocalSearchParams } from 'expo-router'

const { width } = Dimensions.get('window')

// ===== API CONFIG (from .env) =====
// In .env: EXPO_PUBLIC_API_URL=https://deoriaapi.kkvmarketing.in
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')
const CATEGORY_PRODUCT_API = `${BASE_URL}/api/admin/getproduct_bycategory_id.php`
const PRODUCT_IMG_PATH = `${BASE_URL}/admin/products/images/`

// ===== THEME COLORS (same as home page) =====
const PRIMARY = '#F8CB46'
const PRIMARY_LIGHT = '#FFF1BF'
const PRIMARY_SOFT = '#FFF8DC'
const PRIMARY_BORDER = '#FFE9A3'
const ON_PRIMARY = '#1A1A1A'
const ON_PRIMARY_SUB = '#5A4300'
const PRIMARY_TEXT = '#7A5A00'
const GREEN = '#1B8E3D'
const RED = '#FF3D57'

// ===== CART STORAGE =====
// Cart is saved in AsyncStorage under this key as: { [productId]: { id, name, image, categoryName, price, mrp, qty } }
// Use the same key on your Cart page to read the items.
const CART_KEY = 'cart'

// ===== LAYOUT =====
const HEADER_TOP_SPACE = 34 // space above header (status bar is hidden)
const COLUMNS = 2
const SIDE_PAD = 14
const GAP = 12
const CARD_W = (width - SIDE_PAD * 2 - GAP * (COLUMNS - 1)) / COLUMNS

const SORT_OPTIONS = [
    { key: 'default', label: 'Popular' },
    { key: 'low', label: 'Price: Low to High' },
    { key: 'high', label: 'Price: High to Low' },
    { key: 'discount', label: 'Best Discount' },
]

// price = MRP, discount_price = selling price (discount shown only when selling price < MRP)
const formatProduct = (p, categoryName) => {
    const mrp = Number(p.price) || 0
    const sell = Number(p.discount_price) || 0
    const hasDiscount = sell > 0 && sell < mrp
    const finalPrice = hasDiscount ? sell : mrp
    return {
        id: p.id,
        name: (p.product_name || '').trim(),
        description: (p.description || '').trim(),
        image: PRODUCT_IMG_PATH + p.image,
        categoryName,
        packSize: packLabel(p),
        finalPrice,
        price: `₹${finalPrice}`,
        mrp: hasDiscount ? `₹${mrp}` : '',
        discountAmount: hasDiscount ? mrp - sell : 0,
        discountPercent: hasDiscount ? Math.round(((mrp - sell) / mrp) * 100) : 0,
    }
}

const CategoryProducts = () => {
    const router = useRouter()
    const { checkQuantity, stockUnavailable } = useStockNotice()
    // Params sent from home page: /category/[id]?name=Vegetables
    const { id, name } = useLocalSearchParams()
    const categoryName = (Array.isArray(name) ? name[0] : name) || 'Products'

    const [products, setProducts] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [sortBy, setSortBy] = useState('default')
    const [cart, setCart] = useState({})         // { [productId]: { ...productDetails, qty } }
    const cartLoaded = useRef(false)             // true after the saved cart is read from storage

    const fetchProducts = useCallback(async () => {
        try {
            setLoading(true)
            setError('')
            const res = await fetch(`${CATEGORY_PRODUCT_API}?category_id=${id}`)
            const json = await res.json()
            if (json?.success && Array.isArray(json.data)) {
                setProducts(json.data.map((p) => formatProduct(p, categoryName)))
            } else {
                setProducts([])
                setError('Could not load products')
            }
        } catch (e) {
            setError('Network or server error')
        } finally {
            setLoading(false)
        }
    }, [id, categoryName])

    useEffect(() => {
        fetchProducts()
    }, [fetchProducts])

    // Load saved cart from AsyncStorage when the page opens
    useEffect(() => {
        const loadCart = async () => {
            try {
                const saved = await AsyncStorage.getItem(CART_KEY)
                if (saved) setCart(JSON.parse(saved))
            } catch (e) {
                // ignore read errors, start with an empty cart
            } finally {
                cartLoaded.current = true
            }
        }
        loadCart()
    }, [])

    // Save cart to AsyncStorage every time it changes
    useEffect(() => {
        if (!cartLoaded.current) return
        AsyncStorage.setItem(CART_KEY, JSON.stringify(cart)).catch(() => {})
    }, [cart])

    // Sorted list (does not change the original array)
    const sortedProducts = useMemo(() => {
        const list = [...products]
        if (sortBy === 'low') list.sort((a, b) => a.finalPrice - b.finalPrice)
        else if (sortBy === 'high') list.sort((a, b) => b.finalPrice - a.finalPrice)
        else if (sortBy === 'discount') list.sort((a, b) => b.discountPercent - a.discountPercent)
        return list
    }, [products, sortBy])

    const cartCount = Object.values(cart).reduce((sum, c) => sum + c.qty, 0)

    const openProduct = (productId) => router.push(`/product/${productId}`)
    // Add product details + quantity to the cart (saved automatically to AsyncStorage)
    const checkingStock = useRef(false)
    const addToCart = async (item) => {
        if (checkingStock.current) return
        checkingStock.current = true
        try {
            const latest = await freshProduct(item)
            if (!checkQuantity(latest, Number(cart[item.id]?.qty || 0) + 1)) return
        } catch {
            stockUnavailable()
            return
        } finally {
            checkingStock.current = false
        }
        setCart((prev) => {
            const existing = prev[item.id]
            return {
                ...prev,
                [item.id]: {
                    id: item.id,
                    name: item.name,
                    image: item.image,
                    categoryName: item.categoryName,
                    packSize: item.packSize,
                    price: item.finalPrice, // selling price (number)
                    mrp: item.mrp,          // MRP text like "₹100" (empty if no discount)
                    qty: existing ? existing.qty + 1 : 1,
                },
            }
        })
    }

    const removeFromCart = (pid) =>
        setCart((prev) => {
            const existing = prev[pid]
            if (!existing) return prev
            const next = { ...prev }
            if (existing.qty <= 1) delete next[pid]
            else next[pid] = { ...existing, qty: existing.qty - 1 }
            return next
        })

    const renderItem = ({ item }) => {
        const qty = cart[item.id]?.qty || 0
        return (
            <TouchableOpacity
                style={styles.card}
                activeOpacity={0.9}
                onPress={() => openProduct(item.id)}
            >
                {/* Image area */}
                <View style={styles.imageWrap}>
                    <Image source={{ uri: item.image }} style={styles.image} resizeMode="cover" />

                    {item.discountPercent > 0 ? (
                        <View style={styles.discountBadge}>
                            <Text style={styles.discountBadgeText}>{item.discountPercent}% OFF</Text>
                        </View>
                    ) : null}
                </View>

                {/* Info area */}
                <View style={styles.info}>
                    <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
                    <PackBadge label={item.packSize} />
                    <Text style={styles.desc} numberOfLines={2}>{item.description}</Text>

                    <View style={styles.bottomRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.price}>{item.price}</Text>
                            <Text style={styles.mrp}>{item.mrp || ' '}</Text>
                        </View>

                        {qty === 0 ? (
                            <TouchableOpacity
                                style={styles.addBtn}
                                activeOpacity={0.8}
                                onPress={() => addToCart(item)}
                            >
                                <Text style={styles.addBtnText}>ADD</Text>
                            </TouchableOpacity>
                        ) : (
                            <View style={styles.stepper}>
                                <TouchableOpacity style={styles.stepBtn} onPress={() => removeFromCart(item.id)}>
                                    <Text style={styles.stepBtnText}>−</Text>
                                </TouchableOpacity>
                                <Text style={styles.stepQty}>{qty}</Text>
                                <TouchableOpacity style={styles.stepBtn} onPress={() => addToCart(item)}>
                                    <Text style={styles.stepBtnText}>+</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>
                </View>
            </TouchableOpacity>
        )
    }

    const renderState = () => {
        if (loading) {
            return (
                <View style={styles.stateBox}>
                    <ActivityIndicator size="large" color={PRIMARY} />
                    <Text style={styles.stateText}>Loading products...</Text>
                </View>
            )
        }
        if (error) {
            return (
                <View style={styles.stateBox}>
                    <Text style={styles.stateEmoji}>😕</Text>
                    <Text style={styles.stateTitle}>Oops!</Text>
                    <Text style={styles.stateText}>{error}</Text>
                    <TouchableOpacity style={styles.retryBtn} onPress={fetchProducts}>
                        <Text style={styles.retryText}>Try Again</Text>
                    </TouchableOpacity>
                </View>
            )
        }
        return (
            <View style={styles.stateBox}>
                <Text style={styles.stateEmoji}>🛒</Text>
                <Text style={styles.stateTitle}>Nothing here yet</Text>
                <Text style={styles.stateText}>No products in this category right now</Text>
            </View>
        )
    }

    const ListHeader = (
        <View>
            {/* Sort chips */}
            <FlatList
                data={SORT_OPTIONS}
                horizontal
                keyExtractor={(o) => o.key}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
                renderItem={({ item: o }) => {
                    const active = sortBy === o.key
                    return (
                        <TouchableOpacity
                            style={[styles.chip, active && styles.chipActive]}
                            activeOpacity={0.8}
                            onPress={() => setSortBy(o.key)}
                        >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>{o.label}</Text>
                        </TouchableOpacity>
                    )
                }}
            />
        </View>
    )

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['bottom', 'left', 'right']}>
            <StatusBar hidden={true} />

            {/* ===== Yellow header ===== */}
            <View style={styles.header}>
                {/* decorative circles */}
                <View style={styles.decoCircleBig} />
                <View style={styles.decoCircleSmall} />

                <View style={styles.headerRow}>
                    <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} activeOpacity={0.8}>
                        <Text style={styles.backIcon}>←</Text>
                    </TouchableOpacity>

                    <View style={styles.headerTextWrap}>
                        <Text style={styles.headerTitle} numberOfLines={1}>{categoryName}</Text>
                        <View style={styles.countPill}>
                            <Text style={styles.countPillText}>
                                {loading ? 'Loading...' : `${products.length} item${products.length === 1 ? '' : 's'}`}
                            </Text>
                        </View>
                    </View>

                    {/* Cart icon with item count */}
                    <View style={styles.cartBtn}>
                        <Text style={styles.cartIcon}>🛒</Text>
                        {cartCount > 0 ? (
                            <View style={styles.cartBadge}>
                                <Text style={styles.cartBadgeText}>{cartCount}</Text>
                            </View>
                        ) : null}
                    </View>
                </View>
            </View>

            {loading || error || products.length === 0 ? (
                renderState()
            ) : (
                <FlatList
                    data={sortedProducts}
                    keyExtractor={(item) => String(item.id)}
                    renderItem={renderItem}
                    numColumns={COLUMNS}
                    columnWrapperStyle={styles.columnWrap}
                    ListHeaderComponent={ListHeader}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                />
            )}
        </SafeAreaView>
    )
}

export default CategoryProducts

const styles = StyleSheet.create({
    /* ================= HEADER ================= */
    header: {
        backgroundColor: PRIMARY,
        paddingTop: HEADER_TOP_SPACE,
        paddingBottom: 20,
        paddingHorizontal: 16,
        borderBottomLeftRadius: 28,
        borderBottomRightRadius: 28,
        overflow: 'hidden',
        shadowColor: PRIMARY,
        shadowOpacity: 0.5,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
    },
    decoCircleBig: {
        position: 'absolute',
        right: -40,
        top: -40,
        width: 150,
        height: 150,
        borderRadius: 75,
        backgroundColor: 'rgba(255,255,255,0.22)',
    },
    decoCircleSmall: {
        position: 'absolute',
        right: 70,
        bottom: -30,
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: 'rgba(255,255,255,0.18)',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backBtn: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: ON_PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 3 },
        elevation: 5,
    },
    backIcon: {
        color: PRIMARY,
        fontSize: 22,
        fontWeight: '900',
        marginTop: -2,
    },
    headerTextWrap: {
        flex: 1,
        marginLeft: 14,
    },
    headerTitle: {
        color: ON_PRIMARY,
        fontSize: 24,
        fontWeight: '900',
        letterSpacing: 0.3,
    },
    countPill: {
        alignSelf: 'flex-start',
        marginTop: 5,
        backgroundColor: 'rgba(26,26,26,0.12)',
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 12,
    },
    countPillText: {
        color: ON_PRIMARY_SUB,
        fontSize: 13,
        fontWeight: '900',
    },
    cartBtn: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 3 },
        elevation: 5,
    },
    cartIcon: {
        fontSize: 20,
    },
    cartBadge: {
        position: 'absolute',
        top: -4,
        right: -4,
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: RED,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 4,
        borderWidth: 2,
        borderColor: PRIMARY,
    },
    cartBadgeText: {
        color: '#FFFFFF',
        fontSize: 11,
        fontWeight: '900',
    },

    /* ================= SORT CHIPS ================= */
    chipsRow: {
        paddingTop: 18,
        paddingBottom: 14,
    },
    chip: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: PRIMARY_SOFT,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        marginRight: 10,
    },
    chipActive: {
        backgroundColor: ON_PRIMARY,
        borderColor: ON_PRIMARY,
    },
    chipText: {
        color: PRIMARY_TEXT,
        fontSize: 14,
        fontWeight: '800',
    },
    chipTextActive: {
        color: PRIMARY,
    },

    /* ================= STATES ================= */
    stateBox: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 30,
    },
    stateEmoji: {
        fontSize: 54,
    },
    stateTitle: {
        fontSize: 20,
        fontWeight: '900',
        color: '#222',
        marginTop: 8,
    },
    stateText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#777',
        marginTop: 8,
        textAlign: 'center',
    },
    retryBtn: {
        marginTop: 14,
        backgroundColor: PRIMARY,
        paddingHorizontal: 26,
        paddingVertical: 10,
        borderRadius: 22,
    },
    retryText: {
        color: ON_PRIMARY,
        fontWeight: '900',
        fontSize: 15,
    },

    /* ================= PRODUCT GRID ================= */
    listContent: {
        paddingHorizontal: SIDE_PAD,
        paddingBottom: 40,
    },
    columnWrap: {
        justifyContent: 'space-between',
    },
    card: {
        width: CARD_W,
        backgroundColor: '#FFFFFF',
        borderRadius: 20,
        marginBottom: GAP + 4,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        overflow: 'hidden',
        shadowColor: PRIMARY,
        shadowOpacity: 0.3,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 5 },
        elevation: 5,
    },
    imageWrap: {
        width: '100%',
        height: 140,
        backgroundColor: PRIMARY_SOFT,
    },
    image: {
        width: '100%',
        height: '100%',
    },
    discountBadge: {
        position: 'absolute',
        top: 10,
        left: 0,
        backgroundColor: RED,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderTopRightRadius: 10,
        borderBottomRightRadius: 10,
        shadowColor: RED,
        shadowOpacity: 0.4,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
    },
    discountBadgeText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '900',
        letterSpacing: 0.3,
    },
    info: {
        paddingHorizontal: 12,
        paddingTop: 10,
        paddingBottom: 12,
    },
    name: {
        fontSize: 16,
        fontWeight: '900',
        color: '#151515',
    },
    desc: {
        fontSize: 12,
        fontWeight: '600',
        color: '#8A8A8A',
        marginTop: 3,
        minHeight: 30,
        lineHeight: 15,
    },
    bottomRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 10,
    },
    price: {
        fontSize: 19,
        fontWeight: '900',
        color: '#000',
    },
    mrp: {
        fontSize: 13,
        fontWeight: '700',
        color: '#9A9A9A',
        textDecorationLine: 'line-through',
    },
    addBtn: {
        backgroundColor: PRIMARY,
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: ON_PRIMARY,
        shadowColor: PRIMARY,
        shadowOpacity: 0.5,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
    },
    addBtnText: {
        color: ON_PRIMARY,
        fontSize: 14,
        fontWeight: '900',
        letterSpacing: 0.6,
    },
    stepper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: GREEN,
        borderRadius: 12,
        overflow: 'hidden',
    },
    stepBtn: {
        width: 28,
        height: 34,
        justifyContent: 'center',
        alignItems: 'center',
    },
    stepBtnText: {
        color: '#FFFFFF',
        fontSize: 20,
        fontWeight: '900',
        marginTop: -2,
    },
    stepQty: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '900',
        minWidth: 20,
        textAlign: 'center',
    },
})