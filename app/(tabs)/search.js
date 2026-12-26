import { useStockNotice } from '../../components/StockNotice'
import OutOfStock from '../../components/OutOfStock'
import PackBadge from '../../components/PackBadge'
import { packLabel } from '../../lib/pack'
import { useProductPacks } from '../../lib/useProductPacks'
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Alert, StatusBar, View, Text, Image, ScrollView, TouchableOpacity, TextInput, StyleSheet, Dimensions, ActivityIndicator } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { LinearGradient } from 'expo-linear-gradient'
import { addItemToCart } from '../../lib/cart'
import { useRouter, useLocalSearchParams } from 'expo-router'
import AsyncStorage from '@react-native-async-storage/async-storage'

const { width } = Dimensions.get('window')

// ===== THEME COLORS (index wale same) =====
const PRIMARY = '#F8CB46'
const PRIMARY_LIGHT = '#FFF1BF'
const PRIMARY_SOFT = '#FFF8DC'
const PRIMARY_BORDER = '#FFE9A3'
const ON_PRIMARY = '#1A1A1A'
const ON_PRIMARY_SUB = '#5A4300'
const PRIMARY_TEXT = '#7A5A00'
const GREEN = '#1B8E3D'

// ===== API / STORAGE CONFIG =====
const API_URL = process.env.EXPO_PUBLIC_API_URL
// ⚠️ Image ka actual folder path apne server ke hisaab se change kar lena
const IMAGE_BASE_URL = `${API_URL}/admin/products/images/`
const RECENTS_KEY = 'recent_searches'
const MAX_RECENTS = 10
const DEBOUNCE_MS = 400

// API product -> card ka format
const formatPrice = (v) => `₹${parseFloat(v)}`

const mapApiProduct = (p) => {
    const price = parseFloat(p.price)
    const discount = parseFloat(p.discount_price)
    const hasDiscount = !isNaN(discount) && discount > 0 && discount < price
    return {
        id: String(p.id),
        image: `${IMAGE_BASE_URL}${p.image}`,
        name: p.product_name,
        packSize: packLabel(p),
        stock: Number(p.stock),
        categoryName: p.category_name || '',
        priceNum: hasDiscount ? discount : price,
        price: hasDiscount ? formatPrice(discount) : formatPrice(price),
        mrp: hasDiscount ? formatPrice(price) : '',
    }
}

const ProductCard = ({ item, onPress }) => {
    const { cartLimit } = useStockNotice()
    const [added, setAdded] = useState(false)
    const [busy, setBusy] = useState(false)
    useEffect(() => {
        if (!added) return
        const timer = setTimeout(() => setAdded(false), 1200)
        return () => clearTimeout(timer)
    }, [added])

    const add = async () => {
        if (!Number.isFinite(item.stock) || !Number.isFinite(item.priceNum)) return onPress(item.id)
        setBusy(true)
        try {
            await addItemToCart({ ...item, price: item.priceNum }, 1, Math.min(item.stock, 10))
            setAdded(true)
        } catch (error) {
            if (error.code === 'CART_LIMIT') cartLimit(item, error)
            else Alert.alert('Cart', 'Could not add this product. Please try again.')
        } finally {
            setBusy(false)
        }
    }
    return (
    <TouchableOpacity style={styles.gridCard} activeOpacity={0.85} onPress={() => onPress(item.id)}>
        <View style={styles.gridImageWrap}>
            <Image source={{ uri: item.image }} style={styles.gridImage} resizeMode="cover" />
        </View>
        <View style={styles.gridInfo}>
            <Text style={styles.gridName} numberOfLines={2}>{item.name}</Text>
            <PackBadge label={item.packSize} />
            <View style={styles.gridPriceRow}>
                <Text style={styles.gridPrice}>{item.price}</Text>
                {!!item.mrp && <Text style={styles.gridMrp}>{item.mrp}</Text>}
            </View>
            {item.stock <= 0 ? <OutOfStock /> : (
                <TouchableOpacity style={styles.gridAddBtn} disabled={busy} onPress={add} activeOpacity={0.8}>
                    <Text style={styles.gridAddBtnText}>{added ? 'Added' : 'ADD +'}</Text>
                </TouchableOpacity>
            )}
        </View>
    </TouchableOpacity>
    )
}

const Search = () => {
    const router = useRouter()
    const { term } = useLocalSearchParams()
    const [query, setQuery] = useState('')
    useEffect(() => {
        if (typeof term === 'string' && term) {
            setQuery(term)
            router.setParams({ term: '' })
        }
    }, [term])
    const [recents, setRecents] = useState([])
    const [recentsLoaded, setRecentsLoaded] = useState(false)
    const [rawResults, setResults] = useState([])
    const results = useProductPacks(rawResults)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(false)
    const requestId = useRef(0)

    // ===== AsyncStorage: FETCH recents on mount =====
    useEffect(() => {
        const loadRecents = async () => {
            try {
                const stored = await AsyncStorage.getItem(RECENTS_KEY)
                if (stored) {
                    const parsed = JSON.parse(stored)
                    if (Array.isArray(parsed)) setRecents(parsed)
                }
            } catch (e) {
                console.log('Recents load error:', e)
            } finally {
                setRecentsLoaded(true)
            }
        }
        loadRecents()
    }, [])

    // ===== AsyncStorage: STORE recents whenever the list changes =====
    // (load hone se pehle save nahi karte, warna purani history [] se overwrite ho jaati)
    useEffect(() => {
        if (!recentsLoaded) return
        AsyncStorage.setItem(RECENTS_KEY, JSON.stringify(recents)).catch((e) =>
            console.log('Recents save error:', e)
        )
    }, [recents, recentsLoaded])

    // search term ko history me add karo (latest top pe, duplicate nahi)
    const saveRecent = useCallback((term) => {
        const clean = (term || '').trim()
        if (!clean) return
        setRecents((prev) =>
            [clean, ...prev.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_RECENTS)
        )
    }, [])

    // ===== Search API (debounced) =====
    useEffect(() => {
        const keyword = query.trim()

        if (keyword.length === 0) {
            requestId.current += 1
            setResults([])
            setLoading(false)
            setError(false)
            return
        }

        setLoading(true)
        setError(false)

        const timer = setTimeout(async () => {
            const currentId = ++requestId.current
            try {
                const res = await fetch(
                    `${API_URL}/api/admin/search_product.php?keyword=${encodeURIComponent(keyword)}`
                )
                const json = await res.json()
                // purani request ka response ignore karo
                if (currentId !== requestId.current) return
                if (json.success && Array.isArray(json.data)) {
                    setResults(json.data.map(mapApiProduct))
                } else {
                    setResults([])
                }
                setError(false)
            } catch (e) {
                if (currentId !== requestId.current) return
                console.log('Search error:', e)
                setResults([])
                setError(true)
            } finally {
                if (currentId === requestId.current) setLoading(false)
            }
        }, DEBOUNCE_MS)

        return () => clearTimeout(timer)
    }, [query])

    const handleChipPress = (term) => {
        setQuery(term)
        saveRecent(term)
    }
    const handleSubmit = () => saveRecent(query)
    const removeRecent = (term) => setRecents((prev) => prev.filter((r) => r !== term))
    const clearAllRecents = () => setRecents([])
    const clearQuery = () => setQuery('')

    // Open the product details page (/product/[id]) and save the searched term in history
    const openProduct = (productId) => {
        saveRecent(query)
        router.push(`/product/${productId}`)
    }

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: PRIMARY }} edges={['top', 'left', 'right']}>
            <StatusBar barStyle="dark-content" backgroundColor={PRIMARY} />

            {/* Header with search bar */}
            <LinearGradient
                colors={['#F8CB46', '#FADB74', '#FDF0BE']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={styles.header}
            >
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>

                <View style={styles.searchBox}>
                    <Text style={styles.searchIcon}>🔍</Text>
                    <TextInput
                        value={query}
                        onChangeText={setQuery}
                        onSubmitEditing={handleSubmit}
                        returnKeyType="search"
                        placeholder="Search for products, brands and more"
                        placeholderTextColor="#8A8A8A"
                        style={styles.searchInput}
                    />
                    {query.length > 0 && (
                        <TouchableOpacity onPress={clearQuery} style={styles.clearBtn}>
                            <Text style={styles.clearBtnText}>✕</Text>
                        </TouchableOpacity>
                    )}
                </View>
            </LinearGradient>

            <View style={styles.body}>
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >

                    {query.trim().length === 0 ? (
                        <>
                            {/* Recent Searches */}
                            {recents.length > 0 && (
                                <View style={styles.section}>
                                    <View style={styles.sectionHeaderRow}>
                                        <View style={styles.titleWrap}>
                                            <View style={styles.titleBar} />
                                            <Text style={styles.sectionTitle}>Recent Searches</Text>
                                        </View>
                                        <TouchableOpacity onPress={clearAllRecents} hitSlop={8}>
                                            <Text style={styles.clearAllText}>Clear all</Text>
                                        </TouchableOpacity>
                                    </View>
                                    <View style={styles.chipWrap}>
                                        {recents.map((term) => (
                                            <TouchableOpacity
                                                key={term}
                                                style={styles.recentChip}
                                                onPress={() => handleChipPress(term)}
                                                activeOpacity={0.7}
                                            >
                                                <Text style={styles.recentChipIcon}>🕒</Text>
                                                <Text style={styles.recentChipText}>{term}</Text>
                                                <TouchableOpacity onPress={() => removeRecent(term)} hitSlop={8}>
                                                    <Text style={styles.recentChipClose}>✕</Text>
                                                </TouchableOpacity>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                            )}
                        </>
                    ) : loading ? (
                        /* Loading */
                        <View style={styles.loaderWrap}>
                            <ActivityIndicator size="large" color={PRIMARY} />
                        </View>
                    ) : error ? (
                        /* Error */
                        <View style={styles.noResultsWrap}>
                            <View style={styles.noResultsCircle}>
                                <Text style={styles.noResultsIcon}>⚠️</Text>
                            </View>
                            <Text style={styles.noResultsTitle}>Something went wrong</Text>
                            <Text style={styles.noResultsSub}>Check your internet and try again</Text>
                        </View>
                    ) : results.length > 0 ? (
                        /* Search Results */
                        <View style={styles.section}>
                            <View style={styles.sectionHeaderRow}>
                                <View style={styles.titleWrap}>
                                    <View style={styles.titleBar} />
                                    <Text style={styles.sectionTitle}>{results.length} results for "{query}"</Text>
                                </View>
                            </View>
                            <View style={styles.gridWrap}>
                                {results.map((item) => (
                                    <ProductCard key={item.id} item={item} onPress={openProduct} />
                                ))}
                            </View>
                        </View>
                    ) : (
                        /* No results */
                        <View style={styles.noResultsWrap}>
                            <View style={styles.noResultsCircle}>
                                <Text style={styles.noResultsIcon}>🔎</Text>
                            </View>
                            <Text style={styles.noResultsTitle}>No results found</Text>
                            <Text style={styles.noResultsSub}>Try searching for something else</Text>
                        </View>
                    )}

                </ScrollView>
            </View>
        </SafeAreaView>
    )
}

export default Search

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingTop: 14,
        paddingBottom: 16,
        borderBottomLeftRadius: 18,
        borderBottomRightRadius: 18,
    },
    backBtn: {
        paddingRight: 10,
        paddingVertical: 6,
    },
    backArrow: {
        fontSize: 24,
        color: ON_PRIMARY,
        fontWeight: '900',
    },
    searchBox: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        paddingHorizontal: 14,
        height: 48,
        borderWidth: 1.5,
        borderColor: ON_PRIMARY,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
    },
    searchIcon: {
        fontSize: 16,
        marginRight: 8,
    },
    searchInput: {
        flex: 1,
        fontSize: 15,
        fontWeight: '700',
        color: ON_PRIMARY,
        padding: 0,
    },
    clearBtn: {
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 6,
    },
    clearBtnText: {
        fontSize: 11,
        color: ON_PRIMARY,
        fontWeight: '900',
    },

    body: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    scrollContent: {
        paddingBottom: 30,
        paddingTop: 6,
    },
    section: {
        marginTop: 22,
        paddingHorizontal: 16,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    titleWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 1,
    },
    titleBar: {
        width: 4,
        height: 20,
        borderRadius: 2,
        backgroundColor: PRIMARY,
        marginRight: 8,
    },
    sectionTitle: {
        fontSize: 17,
        fontWeight: '900',
        color: ON_PRIMARY,
        letterSpacing: 0.2,
        flexShrink: 1,
    },
    clearAllText: {
        fontSize: 13,
        fontWeight: '800',
        color: PRIMARY_TEXT,
    },

    /* Chips */
    chipWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    recentChip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: PRIMARY_LIGHT,
        borderRadius: 22,
        paddingHorizontal: 14,
        paddingVertical: 8,
        marginRight: 10,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: PRIMARY_BORDER,
    },
    recentChipIcon: {
        fontSize: 12,
        marginRight: 6,
    },
    recentChipText: {
        fontSize: 13,
        fontWeight: '800',
        color: ON_PRIMARY_SUB,
        marginRight: 8,
    },
    recentChipClose: {
        fontSize: 11,
        fontWeight: '900',
        color: PRIMARY_TEXT,
    },

    /* Product grid (compact, used for search results) */
    gridWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    gridCard: {
        width: (width - 32 - 16) / 3,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        marginBottom: 12,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        overflow: 'hidden',
        shadowColor: PRIMARY,
        shadowOpacity: 0.25,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
        elevation: 3,
    },
    gridImageWrap: {
        width: '100%',
        height: 76,
        backgroundColor: PRIMARY_SOFT,
    },
    gridImage: {
        width: '100%',
        height: '100%',
    },
    gridInfo: {
        paddingHorizontal: 7,
        paddingTop: 6,
        paddingBottom: 8,
    },
    gridName: {
        fontSize: 12,
        fontWeight: '800',
        color: '#151515',
        minHeight: 30,
    },
    gridPriceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 5,
    },
    gridPrice: {
        fontSize: 13,
        fontWeight: '900',
        color: '#000',
        marginRight: 4,
    },
    gridMrp: {
        fontSize: 10,
        color: '#8A8299',
        fontWeight: '700',
        textDecorationLine: 'line-through',
    },
    gridAddBtn: {
        marginTop: 7,
        backgroundColor: PRIMARY,
        borderRadius: 8,
        paddingVertical: 5,
        alignItems: 'center',
        shadowColor: PRIMARY,
        shadowOpacity: 0.45,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    gridAddBtnText: {
        color: ON_PRIMARY,
        fontSize: 11,
        fontWeight: '900',
    },

    /* Loader */
    loaderWrap: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 80,
    },

    /* No results */
    noResultsWrap: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 80,
        paddingHorizontal: 30,
    },
    noResultsCircle: {
        width: 96,
        height: 96,
        borderRadius: 48,
        backgroundColor: PRIMARY_LIGHT,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    noResultsIcon: {
        fontSize: 44,
    },
    noResultsTitle: {
        fontSize: 18,
        fontWeight: '900',
        color: ON_PRIMARY,
    },
    noResultsSub: {
        fontSize: 13,
        fontWeight: '600',
        color: '#8A8A8A',
        marginTop: 6,
        textAlign: 'center',
    },
})