import { useStockNotice } from '../../components/StockNotice'
import OutOfStock from '../../components/OutOfStock'
import { freshProduct } from '../../lib/stock'
import PackBadge from '../../components/PackBadge'
import { packIndex, packLabel, withPack } from '../../lib/pack'
import React, { useState, useRef, useEffect } from 'react'
import { Alert, AppState, BackHandler, Keyboard, StatusBar, View, Text, Image, ScrollView, TouchableOpacity, StyleSheet, Dimensions, ActivityIndicator } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import TopMenu from '../../components/topMenu'
import QuickPurchase, { Quantity } from '../../components/QuickPurchase'
import { changeSelection, limitFor, refreshSelection } from '../../lib/selection'
import { useFocusEffect, useRouter } from 'expo-router'
import { addItemToCart } from '../../lib/cart'

const { width } = Dimensions.get('window')

// ===== API CONFIG (from .env) =====
// In .env: EXPO_PUBLIC_API_URL=https://deoriaapi.kkvmarketing.in/
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')
const CATEGORY_API = `${BASE_URL}/api/admin/category_get.php`
const PRODUCT_API = `${BASE_URL}/api/admin/get_all_product.php`
const CAROUSEL_API = `${BASE_URL}/api/admin/get_carousel.php`
const SEARCH_API = `${BASE_URL}/api/admin/search_product.php` // usage: SEARCH_API?keyword=<text>
// Image folders - if images do not show, check/update these paths
const CATEGORY_IMG_PATH = `${BASE_URL}/admin/categories/images/`
const PRODUCT_IMG_PATH = `${BASE_URL}/admin/products/images/`
const CAROUSEL_IMG_PATH = `${BASE_URL}/admin/frontend/slider_images/`

const DEALS_LIMIT = 10 // Number of products shown in "Deals for the Day"
const SEARCH_DEBOUNCE_MS = 500 // wait this long after typing stops before calling the search API

// ===== THEME COLORS =====
const PRIMARY = '#F8CB46'        // main yellow
const PRIMARY_LIGHT = '#FFF1BF'  // light yellow badge background
const PRIMARY_SOFT = '#FFF8DC'   // very light yellow image background
const PRIMARY_BORDER = '#FFE9A3' // light yellow border
const ON_PRIMARY = '#1A1A1A'     // text/icon color on top of yellow
const ON_PRIMARY_SUB = '#5A4300' // subtitle color on top of yellow (dark brown)
const PRIMARY_TEXT = '#7A5A00'   // text color on light yellow background

// Banner slide size (image on the right side inside each slide)
const SLIDE_W = width - 24
const IMG_PERCENT = 58           // image takes 58% of the slide width
const FADE_W = 50                // width of the left-edge fade
const FADE_STEPS = [1, 0.85, 0.65, 0.45, 0.25, 0.1]

// Splits the API title into two parts: small first line + big second line
const splitTitle = (title) => {
    const words = (title || '').trim().split(/\s+/).filter(Boolean)
    const mid = Math.ceil(words.length / 2)
    return {
        t1: words.slice(0, mid).join(' '),
        t2: words.slice(mid).join(' '),
    }
}

// Converts an API product into the shape the cards need
// price = MRP, discount_price = selling price (discount is shown only when selling price < MRP)
const formatProduct = (p, categoryMap = {}) => {
    const mrp = Number(p.price) || 0
    const sell = Number(p.discount_price) || 0
    const hasDiscount = sell > 0 && sell < mrp
    return {
        id: p.id,
        name: (p.product_name || '').trim(),
        image: PRODUCT_IMG_PATH + p.image,
        categoryName: p.category_name || categoryMap[p.category_id] || '',
        packSize: packLabel(p),
        stock: Number(p.stock) || 0,
        priceNum: hasDiscount ? sell : mrp, // numeric selling price (used for the cart)
        price: `₹${hasDiscount ? sell : mrp}`,
        mrp: hasDiscount ? `₹${mrp}` : '',
        discount: hasDiscount ? `₹${mrp - sell} OFF` : '',
    }
}

const index = () => {
    const router = useRouter()
    const { checkQuantity, stockUnavailable, cartLimit } = useStockNotice()

    const [activeSlide, setActiveSlide] = useState(0)
    const activeSlideRef = useRef(0)
    const scrollRef = useRef(null)

    // ===== Dynamic banners (from API) =====
    const [banners, setBanners] = useState([])
    const [bannerLoading, setBannerLoading] = useState(true)
    const [bannerError, setBannerError] = useState('')

    // ===== Dynamic categories (from API) =====
    const [categories, setCategories] = useState([])
    const [catLoading, setCatLoading] = useState(true)
    const [catError, setCatError] = useState('')

    // ===== Dynamic products (from API) =====
    const [products, setProducts] = useState([])
    const [prodLoading, setProdLoading] = useState(true)
    const [prodError, setProdError] = useState('')

    const [selection, setSelection] = useState(null)
    const [busy, setBusy] = useState(false)
    const committing = useRef(false)

    // ===== Search (from API) =====
    const [query, setQuery] = useState('')
    const [searchRaw, setSearchRaw] = useState([]) // raw API items for the current keyword
    const [searchLoading, setSearchLoading] = useState(false)
    const [searchError, setSearchError] = useState('')
    const searchReqId = useRef(0) // used to ignore outdated responses

    const fetchBanners = async () => {
        try {
            setBannerLoading(true)
            setBannerError('')
            const res = await fetch(CAROUSEL_API)
            const json = await res.json()
            if (json?.success && Array.isArray(json.data)) {
                // Only active banners; the "link" field is intentionally ignored
                setBanners(json.data.filter((b) => Number(b.status) === 1))
            } else {
                setBannerError('Could not load banners')
            }
        } catch (e) {
            setBannerError('Network or server error')
        } finally {
            setBannerLoading(false)
        }
    }

    const fetchCategories = async () => {
        try {
            setCatLoading(true)
            setCatError('')
            const res = await fetch(CATEGORY_API)
            const json = await res.json()
            if (json?.success && Array.isArray(json.data)) {
                setCategories(json.data)
            } else {
                setCatError('Could not load categories')
            }
        } catch (e) {
            setCatError('Network or server error')
        } finally {
            setCatLoading(false)
        }
    }

    const requestVersion = useRef(0)
    const fetchProducts = async (background = false) => {
        const version = ++requestVersion.current
        try {
            if (!background) setProdLoading(true)
            setProdError('')
            const res = await fetch(PRODUCT_API, { headers: { 'Cache-Control': 'no-cache' } })
            const json = await res.json()
            if (version !== requestVersion.current) return
            if (!json?.success || !Array.isArray(json.data)) throw new Error('Missing products')
            const latest = json.data.map(p => formatProduct(p))
            setProducts(latest)
            setSelection(current => {
                if (!current) return null
                const match = latest.find(p => String(p.id) === String(current.item.id))
                return match ? refreshSelection(current, match) : null
            })
        } catch {
            if (version === requestVersion.current && !background) setProdError('Network or server error')
        } finally {
            if (version === requestVersion.current) setProdLoading(false)
        }
    }

    useEffect(() => {
        fetchBanners()
        fetchCategories()
    }, [])

    useFocusEffect(React.useCallback(() => {
        fetchProducts()
        const listener = AppState.addEventListener('change', state => {
            if (state === 'active') fetchProducts(true)
        })
        return () => {
            requestVersion.current++
            listener.remove()
        }
    }, []))

    // ===== Search logic =====
    const trimmedQuery = query.trim()
    const isSearching = trimmedQuery.length > 0

    // categoryId -> category name (the search API does not return category_name)
    const categoryMap = {}
    categories.forEach((c) => {
        categoryMap[c.id] = (c.category_name || '').trim()
    })

    // Search results in the shape the cards need
    const packs = React.useMemo(() => packIndex(products), [products])
    const searchResults = searchRaw.map(p => withPack(formatProduct(p, categoryMap), packs))
    // Empty placeholders so the last row of the 3-column grid stays left aligned
    const searchFillers = Array.from({ length: (3 - (searchResults.length % 3)) % 3 })

    const runSearch = async (keyword) => {
        const reqId = ++searchReqId.current
        try {
            setSearchLoading(true)
            setSearchError('')
            const res = await fetch(`${SEARCH_API}?keyword=${encodeURIComponent(keyword)}`)
            const json = await res.json()
            if (reqId !== searchReqId.current) return // a newer search has already started
            setSearchRaw(json?.success && Array.isArray(json.data) ? json.data : [])
        } catch (e) {
            if (reqId !== searchReqId.current) return
            setSearchRaw([])
            setSearchError('Network or server error')
        } finally {
            if (reqId === searchReqId.current) setSearchLoading(false)
        }
    }

    // Search automatically when the user stops typing
    useEffect(() => {
        if (!trimmedQuery) {
            searchReqId.current++ // cancel any response that is still pending
            setSearchRaw([])
            setSearchLoading(false)
            setSearchError('')
            return undefined
        }
        setSearchLoading(true)
        const t = setTimeout(() => runSearch(trimmedQuery), SEARCH_DEBOUNCE_MS)
        return () => clearTimeout(t)
    }, [trimmedQuery])

    // Deals for the Day: only the first 10 products
    const dealProducts = products.slice(0, DEALS_LIMIT)

    // Open the product details page (id is passed -> /product/[id])
    const openProduct = (productId) => {
        router.push(`/product/${productId}`)
    }

    const openCategory = (cat) => {
        router.push({
            pathname: '/category/[id]',
            params: { id: cat.id, name: (cat.category_name || '').trim() },
        })
    }

    const checking = useRef(false)
    const [pendingId, setPendingId] = useState(null)
    const changeQty = async (item, delta) => {
        if (committing.current || checking.current) return
        Keyboard.dismiss()
        if (delta < 0) {
            setSelection(current => changeSelection(current, current?.item || item, delta))
            return
        }
        checking.current = true
        setPendingId(String(item.id))
        const version = requestVersion.current
        try {
            const latest = await freshProduct(item)
            if (version !== requestVersion.current) return
            const same = selection && String(selection.item.id) === String(item.id)
            const requested = (same ? selection.qty : 0) + 1
            setProducts(rows => rows.map(p => String(p.id) === String(item.id) ? { ...p, stock: latest.stock } : p))
            if (!checkQuantity(latest, requested)) {
                setSelection(current => refreshSelection(current, latest))
                return
            }
            setSelection(current => changeSelection(current, latest, 1))
        } catch {
            if (version === requestVersion.current) stockUnavailable()
        } finally {
            checking.current = false
            setPendingId(null)
        }
    }

    useFocusEffect(React.useCallback(() => {
        if (!selection) return
        const back = BackHandler.addEventListener('hardwareBackPress', () => {
            if (!committing.current && !checking.current) setSelection(null)
            return true
        })
        return () => back.remove()
    }, [selection]))

    const confirmCart = async () => {
        if (!selection || committing.current || checking.current) return
        committing.current = true
        setBusy(true)
        const { item, qty } = selection
        try {
            const latest = await freshProduct(item)
            if (!checkQuantity(latest, qty)) {
                setSelection(current => refreshSelection(current, latest))
                return
            }
            await addItemToCart({ ...latest, price: item.priceNum }, qty, limitFor(latest))
            setSelection(null)
            router.navigate('/(tabs)/bag')
        } catch (error) {
            if (error.code === 'CART_LIMIT') {
                cartLimit(item, error, () => router.navigate('/(tabs)/bag'))
            } else {
                Alert.alert('Cart', 'Could not add this product. Please try again.')
            }
        } finally {
            committing.current = false
            setBusy(false)
        }
    }

    const buyNow = () => {
        if (!selection || committing.current || checking.current) return
        router.push({ pathname: '/product/[id]', params: {
            id: String(selection.item.id), quickQty: String(selection.qty),
        } })
        setSelection(null)
    }

    const renderPicker = (item, deal = false) => {
        if (!limitFor(item)) return <OutOfStock inline={deal} />
        const pending = pendingId === String(item.id)
        if (selection && String(selection.item.id) === String(item.id)) {
            return (
                <View style={deal ? null : { marginTop: 8 }}>
                    <Quantity compact item={item} qty={selection.qty} busy={busy || pending} onChange={changeQty} />
                </View>
            )
        }
        return (
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={'Select quantity for ' + item.name}
                disabled={busy}
                style={deal ? styles.addBtn : styles.gridAddBtn}
                onPress={() => changeQty(item, 1)}
                hitSlop={4}
            >
                <Text style={deal ? styles.addBtnText : styles.gridAddBtnText}>
                    {pending ? '…' : deal ? '+' : 'ADD +'}
                </Text>
            </TouchableOpacity>
        )
    }

    // Auto-slide the banner every 5 seconds (starts after banners are loaded)
    useEffect(() => {
        if (banners.length <= 1) return
        const timer = setInterval(() => {
            const next = (activeSlideRef.current + 1) % banners.length
            activeSlideRef.current = next
            setActiveSlide(next)
            scrollRef.current?.scrollTo({ x: next * SLIDE_W, animated: true })
        }, 5000)
        return () => clearInterval(timer)
    }, [banners.length])

    const handleScroll = (e) => {
        const slide = Math.round(e.nativeEvent.contentOffset.x / SLIDE_W)
        activeSlideRef.current = slide
        setActiveSlide(slide)
    }

    // Shared loading / error / empty state for the product sections
    const renderProductState = () => {
        if (prodLoading) {
            return (
                <View style={styles.prodStateBox}>
                    <ActivityIndicator size="small" color={PRIMARY} />
                    <Text style={styles.catStateText}>Loading products...</Text>
                </View>
            )
        }
        if (prodError) {
            return (
                <View style={styles.prodStateBox}>
                    <Text style={styles.catStateText}>{prodError}</Text>
                    <TouchableOpacity style={styles.retryBtn} onPress={() => fetchProducts()}>
                        <Text style={styles.retryText}>Retry</Text>
                    </TouchableOpacity>
                </View>
            )
        }
        if (products.length === 0) {
            return (
                <View style={styles.prodStateBox}>
                    <Text style={styles.catStateText}>No products available right now</Text>
                </View>
            )
        }
        return null
    }

    // One product card of the 3-column grid (used by "Recommended for You" and by search results)
    const renderGridCard = (item) => (
        <TouchableOpacity
            key={item.id}
            style={styles.gridCard}
            activeOpacity={0.85}
            onPress={() => openProduct(item.id)}
        >
            <View style={styles.gridImageWrap}>
                <Image source={{ uri: item.image }} style={styles.gridImage} resizeMode="cover" />
                {item.discount ? (
                    <View style={styles.gridDiscountBadge}>
                        <Text style={styles.gridDiscountText}>{item.discount}</Text>
                    </View>
                ) : null}
            </View>

            <View style={styles.gridInfo}>
                <Text style={styles.gridName} numberOfLines={2}>{item.name}</Text>
                <PackBadge label={item.packSize} />

                <View style={styles.gridPriceRow}>
                    <Text style={styles.gridPrice}>{item.price}</Text>
                    {item.mrp ? <Text style={styles.gridMrp}>{item.mrp}</Text> : null}
                </View>

                {renderPicker(item)}
            </View>
        </TouchableOpacity>
    )

    const productState = renderProductState()

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }} edges={['left', 'right']}>
            {/* Header is yellow, so the status bar is hidden */}
            <StatusBar hidden={true} />

            {/* Components included start here*/}
            <TopMenu query={query} onChangeQuery={setQuery} />
            {/* Components included end here*/}

            <ScrollView
                style={{ flex: 1 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                contentContainerStyle={{ paddingBottom: 30 }}
            >

                {isSearching ? (
                    /* ================= SEARCH RESULTS ================= */
                    <View>
                        {searchLoading ? (
                            <View style={styles.prodStateBox}>
                                <ActivityIndicator size="small" color={PRIMARY} />
                                <Text style={styles.catStateText}>Searching products...</Text>
                            </View>
                        ) : searchError ? (
                            <View style={styles.prodStateBox}>
                                <Text style={styles.catStateText}>{searchError}</Text>
                                <TouchableOpacity style={styles.retryBtn} onPress={() => runSearch(trimmedQuery)}>
                                    <Text style={styles.retryText}>Retry</Text>
                                </TouchableOpacity>
                            </View>
                        ) : searchResults.length === 0 ? (
                            <View style={styles.prodStateBox}>
                                <Text style={styles.searchEmptyIcon}>🔍</Text>
                                <Text style={styles.catStateText}>No products found for "{trimmedQuery}"</Text>
                            </View>
                        ) : (
                            <>
                                <Text style={styles.searchCount}>
                                    {searchResults.length} product{searchResults.length !== 1 ? 's' : ''} found
                                </Text>
                                <View style={styles.gridWrap}>
                                    {searchResults.map((item) => renderGridCard(item))}
                                    {searchFillers.map((_, i) => (
                                        <View key={`filler-${i}`} style={styles.gridFiller} />
                                    ))}
                                </View>
                            </>
                        )}
                    </View>
                ) : (
                <>
                {/* Categories Row - Horizontal Scroll (Dynamic) */}
                {catLoading ? (
                    <View style={styles.catStateBox}>
                        <ActivityIndicator size="small" color={PRIMARY} />
                        <Text style={styles.catStateText}>Loading categories...</Text>
                    </View>
                ) : catError ? (
                    <View style={styles.catStateBox}>
                        <Text style={styles.catStateText}>{catError}</Text>
                        <TouchableOpacity style={styles.retryBtn} onPress={fetchCategories}>
                            <Text style={styles.retryText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.categoryRow}
                    >
                        {categories.map((cat) => (
                            <TouchableOpacity key={cat.id} style={styles.categoryItem} onPress={() => openCategory(cat)}>
                                <View style={styles.categoryCircle}>
                                    <Image
                                        source={{ uri: CATEGORY_IMG_PATH + cat.image }}
                                        style={styles.categoryImage}
                                    />
                                </View>
                                <Text style={styles.categoryText} numberOfLines={2}>
                                    {(cat.category_name || '').trim()}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                )}

                {/* Banner Slider (Dynamic, images only) */}
                {bannerLoading ? (
                    <View style={styles.bannerStateBox}>
                        <ActivityIndicator size="small" color={PRIMARY} />
                        <Text style={styles.catStateText}>Loading banners...</Text>
                    </View>
                ) : bannerError ? (
                    <View style={styles.bannerStateBox}>
                        <Text style={styles.catStateText}>{bannerError}</Text>
                        <TouchableOpacity style={styles.retryBtn} onPress={fetchBanners}>
                            <Text style={styles.retryText}>Retry</Text>
                        </TouchableOpacity>
                    </View>
                ) : banners.length > 0 ? (
                    <View style={styles.bannerContainer}>
                        <ScrollView
                            ref={scrollRef}
                            horizontal
                            pagingEnabled
                            showsHorizontalScrollIndicator={false}
                            onMomentumScrollEnd={handleScroll}
                        >
                            {banners.map((b) => {
                                const { t1, t2 } = splitTitle(b.title)
                                return (
                                    <View key={b.id} style={styles.slideWrap}>
                                        {/* Image on the right side */}
                                        <Image
                                            source={{ uri: CAROUSEL_IMG_PATH + b.image }}
                                            style={styles.bannerImage}
                                            resizeMode="cover"
                                        />

                                        {/* Left-edge fade: blends the image into the yellow background */}
                                        <View style={styles.fadeWrap} pointerEvents="none">
                                            {FADE_STEPS.map((o, i) => (
                                                <View key={i} style={{ flex: 1, backgroundColor: PRIMARY, opacity: o }} />
                                            ))}
                                        </View>

                                        {/* Title (from API) + button */}
                                        <View style={styles.bannerOverlay}>
                                            <Text style={styles.bannerTitle1} numberOfLines={2}>{t1}</Text>
                                            {t2 ? <Text style={styles.bannerTitle2} numberOfLines={3}>{t2}</Text> : null}
                                            <TouchableOpacity style={styles.orderBtn}>
                                                <Text style={styles.orderBtnText}>ORDER NOW</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                )
                            })}
                        </ScrollView>
                        {/* Dots indicator */}
                        <View style={styles.dotsWrap}>
                            {banners.map((b, i) => (
                                <View key={b.id} style={[styles.dot, i === activeSlide && styles.dotActive]} />
                            ))}
                        </View>
                    </View>
                ) : null}

                {/* Deals for the Day Header */}
                <View style={styles.dealsHeader}>
                    <View style={styles.dealsHeaderLeft}>
                        <Text style={styles.megaphone}>📣</Text>
                        <View style={{ marginLeft: 8 }}>
                            <Text style={styles.dealsHeaderTitle}>Deals for the Day</Text>
                            <Text style={styles.dealsHeaderSub}>Best Deals for you</Text>
                        </View>
                    </View>
                </View>

                {/* Deals Cards - Horizontal Scroll (only 10 products, from API) */}
                {productState ? (
                    productState
                ) : (
                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.dealsScroll}
                    >
                        {dealProducts.map((item) => (
                            <TouchableOpacity
                                key={item.id}
                                style={styles.dealCard}
                                activeOpacity={0.9}
                                onPress={() => openProduct(item.id)}
                            >
                                {item.discount ? (
                                    <View style={styles.discountBadge}>
                                        <Text style={styles.discountText}>{item.discount}</Text>
                                    </View>
                                ) : (
                                    <View style={styles.discountBadgeSpace} />
                                )}
                                <Image source={{ uri: item.image }} style={styles.dealImage} resizeMode="cover" />
                                <Text style={styles.dealName} numberOfLines={2}>{item.name}</Text>
                                <PackBadge label={item.packSize} />
                                <View style={styles.priceRow}>
                                    <View style={{ flex: 1, marginRight: 3 }}>
                                        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.dealPrice}>{item.price}</Text>
                                        <Text numberOfLines={1} adjustsFontSizeToFit style={styles.dealMrp}>{item.mrp || ' '}</Text>
                                    </View>
                                    {renderPicker(item, true)}
                                </View>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                )}

                {/* ================= Recommended for You (all products, 3 per row) ================= */}
                <View style={styles.gridHeaderBanner}>
                    <View style={styles.gridHeaderLeft}>
                        <Text style={styles.gridEmoji}>🛒</Text>
                        <View style={{ marginLeft: 8 }}>
                            <Text style={styles.gridHeaderTitle}>Recommended for You</Text>
                            <Text style={styles.gridHeaderSub}>Handpicked items, just for you</Text>
                        </View>
                    </View>
                    <TouchableOpacity style={styles.seeAllBtn}>
                        <Text style={styles.seeAllText}>See All</Text>
                    </TouchableOpacity>
                </View>

                {productState ? (
                    productState
                ) : (
                    <View style={styles.gridWrap}>
                        {products.map((item) => renderGridCard(item))}
                    </View>
                )}
                {/* ================= END SECTION ================= */}
                </>
                )}

            </ScrollView>
            {selection && (
                <QuickPurchase selection={selection} checking={pendingId !== null} busy={busy} onChange={changeQty}
                    onClose={() => { if (!checking.current) setSelection(null) }} onAdd={confirmCart} onBuy={buyNow} />
            )}
        </SafeAreaView>
    )
}

export default index

const styles = StyleSheet.create({
    categoryRow: {
        paddingHorizontal: 12,
        paddingTop: 16,
        paddingBottom: 8,
    },
    categoryItem: {
        alignItems: 'center',
        marginRight: 16,
        width: 78,
    },
    categoryCircle: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: '#F5F5F5',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: PRIMARY,
    },
    categoryImage: {
        width: '100%',
        height: '100%',
        borderRadius: 32,
    },
    categoryText: {
        fontSize: 15,
        fontWeight: '800',
        textAlign: 'center',
        marginTop: 6,
        color: '#222',
    },
    catStateBox: {
        height: 110,
        justifyContent: 'center',
        alignItems: 'center',
        paddingTop: 8,
    },
    prodStateBox: {
        height: 140,
        justifyContent: 'center',
        alignItems: 'center',
    },
    catStateText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#777',
        marginTop: 8,
    },
    retryBtn: {
        marginTop: 8,
        backgroundColor: PRIMARY,
        paddingHorizontal: 20,
        paddingVertical: 7,
        borderRadius: 18,
    },
    retryText: {
        color: ON_PRIMARY,
        fontWeight: '900',
        fontSize: 14,
    },

    /* ================= SEARCH STYLES ================= */
    searchEmptyIcon: {
        fontSize: 40,
    },
    searchCount: {
        fontSize: 15,
        fontWeight: '900',
        color: ON_PRIMARY_SUB,
        marginHorizontal: 14,
        marginTop: 14,
        marginBottom: 12,
    },
    gridFiller: {
        width: (width - 24 - 16) / 3, // same width as a grid card
    },

    /* ================= BANNER STYLES ================= */
    bannerContainer: {
        marginHorizontal: 12,
        marginTop: 8,
    },
    bannerStateBox: {
        height: 170,
        marginHorizontal: 12,
        marginTop: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    slideWrap: {
        width: SLIDE_W,
        height: 170,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: PRIMARY, // app theme yellow
    },
    bannerImage: {
        position: 'absolute',
        right: 0,
        top: 0,
        bottom: 0,
        width: `${IMG_PERCENT}%`,
    },
    fadeWrap: {
        position: 'absolute',
        left: `${100 - IMG_PERCENT}%`, // fade starts exactly where the image starts
        top: 0,
        bottom: 0,
        width: FADE_W,
        flexDirection: 'row',
    },
    bannerOverlay: {
        position: 'absolute',
        left: 14,
        top: 0,
        bottom: 0,
        width: `${100 - IMG_PERCENT}%`,
        justifyContent: 'center',
    },
    bannerTitle1: {
        color: ON_PRIMARY_SUB,
        fontSize: 15,
        fontWeight: '900',
        fontStyle: 'italic',
    },
    bannerTitle2: {
        color: ON_PRIMARY,
        fontSize: 19,
        fontWeight: '900',
        fontStyle: 'italic',
        marginBottom: 10,
    },
    orderBtn: {
        backgroundColor: ON_PRIMARY,
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: 22,
        alignSelf: 'flex-start',
        marginTop: 6,
    },
    orderBtnText: {
        color: PRIMARY,
        fontWeight: '900',
        fontSize: 14,
    },
    dotsWrap: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: 8,
    },
    dot: {
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: '#DDD',
        marginHorizontal: 3,
    },
    dotActive: {
        backgroundColor: PRIMARY,
        width: 20,
    },

    /* ================= DEALS STYLES ================= */
    dealsHeader: {
        backgroundColor: PRIMARY,
        marginTop: 16,
        marginHorizontal: 12,
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 14,
    },
    dealsHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    megaphone: {
        fontSize: 24,
    },
    dealsHeaderTitle: {
        color: ON_PRIMARY,
        fontSize: 21,
        fontWeight: '900',
    },
    dealsHeaderSub: {
        color: ON_PRIMARY_SUB,
        fontSize: 15,
        fontWeight: '800',
        marginTop: 2,
    },
    dealsScroll: {
        paddingHorizontal: 12,
        paddingTop: 12,
    },
    dealCard: {
        width: 150,
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#EEEEEE',
        padding: 10,
        marginRight: 12,
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    discountBadge: {
        backgroundColor: PRIMARY_LIGHT,
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 4,
        marginBottom: 6,
    },
    discountBadgeSpace: {
        height: 26, // keeps card heights equal when there is no badge
    },
    discountText: {
        color: PRIMARY_TEXT,
        fontSize: 14,
        fontWeight: '900',
    },
    dealImage: {
        width: '100%',
        height: 90,
        borderRadius: 8,
        marginBottom: 6,
        backgroundColor: '#F5F5F5',
    },
    dealName: {
        fontSize: 16,
        color: '#222',
        fontWeight: '800',
        minHeight: 40,
    },
    priceRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    dealPrice: {
        fontSize: 19,
        fontWeight: '900',
        color: '#000',
    },
    dealMrp: {
        fontSize: 13,
        fontWeight: '700',
        color: '#999',
        textDecorationLine: 'line-through',
    },
    addBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
    },
    addBtnText: {
        color: ON_PRIMARY,
        fontSize: 20,
        fontWeight: '900',
        marginTop: -2,
    },
    /* ================= PRODUCT GRID STYLES ================= */
    gridHeaderBanner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 22,
        marginHorizontal: 12,
        marginBottom: 14,
        backgroundColor: PRIMARY_SOFT,
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: PRIMARY_BORDER,
    },
    gridHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    gridEmoji: {
        fontSize: 26,
    },
    gridHeaderTitle: {
        fontSize: 19,
        fontWeight: '900',
        color: ON_PRIMARY,
    },
    gridHeaderSub: {
        fontSize: 13,
        color: ON_PRIMARY_SUB,
        marginTop: 2,
        fontWeight: '800',
    },
    seeAllBtn: {
        backgroundColor: ON_PRIMARY,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 20,
    },
    seeAllText: {
        color: PRIMARY,
        fontSize: 14,
        fontWeight: '900',
    },
    gridWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
    },
    gridCard: {
        width: (width - 24 - 16) / 3, // 12px side padding + 8px gap x2 between 3 cards
        backgroundColor: '#FFFFFF',
        borderRadius: 16,
        marginBottom: 14,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        overflow: 'hidden',
        shadowColor: PRIMARY,
        shadowOpacity: 0.25,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
    },
    gridImageWrap: {
        width: '100%',
        height: 92,
        backgroundColor: PRIMARY_SOFT,
        position: 'relative',
    },
    gridImage: {
        width: '100%',
        height: '100%',
    },
    gridDiscountBadge: {
        position: 'absolute',
        top: 6,
        left: 6,
        backgroundColor: '#FF3D57',
        paddingHorizontal: 6,
        paddingVertical: 3,
        borderRadius: 6,
        shadowColor: '#FF3D57',
        shadowOpacity: 0.4,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 1 },
        elevation: 2,
    },
    gridDiscountText: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '900',
    },
    gridInfo: {
        paddingHorizontal: 8,
        paddingTop: 8,
        paddingBottom: 10,
        backgroundColor: '#FFFFFF',
    },
    gridName: {
        fontSize: 15,
        fontWeight: '800',
        color: '#151515',
        minHeight: 38,
    },
    gridPriceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 6,
    },
    gridPrice: {
        fontSize: 18,
        fontWeight: '900',
        color: '#000',
        marginRight: 5,
    },
    gridMrp: {
        fontSize: 13,
        color: '#8A8299',
        fontWeight: '800',
        textDecorationLine: 'line-through',
    },
    gridAddBtn: {
        marginTop: 8,
        flexDirection: 'row',
        backgroundColor: PRIMARY,
        borderRadius: 10,
        paddingVertical: 7,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: PRIMARY,
        shadowOpacity: 0.45,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
    },
    gridAddBtnText: {
        color: ON_PRIMARY,
        fontSize: 14,
        fontWeight: '900',
        letterSpacing: 0.5,
    },
})