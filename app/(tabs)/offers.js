import React, { useState, useEffect, useCallback } from 'react'
import { StatusBar, View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { LinearGradient } from 'expo-linear-gradient'
import { useRouter } from 'expo-router'

// ===== API CONFIG (from .env) =====
// In .env: EXPO_PUBLIC_API_URL=https://deoriaapi.kkvmarketing.in
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')
const COUPON_API = `${BASE_URL}/api/admin/get_all_coupon.php`

// ===== THEME COLORS (index wale same) =====
const PRIMARY = '#F8CB46'
const PRIMARY_LIGHT = '#FFF1BF'
const PRIMARY_BORDER = '#FFE9A3'
const ON_PRIMARY = '#1A1A1A'
const ON_PRIMARY_SUB = '#5A4300'
const PRIMARY_TEXT = '#7A5A00'
const PAGE_BG = '#FFFBEA'

// Card colors - coupons get these one after another (add more if you like)
const CARD_COLORS = [
    { bgColor: '#7A0F3D', accentColor: '#C21858' },
    { bgColor: '#FF8A00', accentColor: '#FF6B00' },
    { bgColor: '#0F7A5C', accentColor: '#14A37D' },
    { bgColor: '#1B2A6B', accentColor: '#3149B4' },
    { bgColor: '#6A1B9A', accentColor: '#9C27B0' },
    { bgColor: '#B71C1C', accentColor: '#E53935' },
    { bgColor: '#004D40', accentColor: '#00897B' },
    { bgColor: '#E65100', accentColor: '#FF9800' },
]
const EXPIRED_COLOR = { bgColor: '#6B6B6B', accentColor: '#9A9A9A' }

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "2026-11-11" -> Date at the END of that day (coupon works through the expiry day)
const parseExpiry = (str) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str || '')
    if (!m) return null
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 59)
}

// "2026-11-11" -> "11 Nov 2026"
const formatDate = (str) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str || '')
    if (!m) return ''
    return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`
}

// Converts an API coupon into the shape the card needs
const formatCoupon = (c) => {
    const value = Number(c.discount_value) || 0
    const isPercent = String(c.discount_type).toLowerCase() === 'percent'
    const minOrder = Number(c.min_order_amount) || 0
    const expiry = parseExpiry(c.expiry_date)
    const expired = expiry ? expiry.getTime() < Date.now() : false
    const active = Number(c.status) === 1 && !expired
    return {
        id: c.id,
        code: (c.code || '').trim(),
        title: isPercent ? `${value}% OFF` : `₹${value} OFF`,
        minOrder,
        expiryText: formatDate(c.expiry_date),
        expired,
        inactive: Number(c.status) !== 1,
        active,
    }
}

const Offers = () => {
    const router = useRouter()

    const [coupons, setCoupons] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    const fetchCoupons = useCallback(async () => {
        try {
            setLoading(true)
            setError('')
            const res = await fetch(COUPON_API)
            const json = await res.json()
            if (json?.success && Array.isArray(json.data)) {
                const list = json.data.map(formatCoupon)
                // usable coupons first, expired / inactive ones at the end
                list.sort((a, b) => Number(b.active) - Number(a.active))
                setCoupons(list)
            } else {
                setCoupons([])
                setError('Could not load offers')
            }
        } catch (e) {
            setError('Network or server error')
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchCoupons()
    }, [fetchCoupons])

    const activeCount = coupons.filter((c) => c.active).length

    const renderBody = () => {
        if (loading) {
            return (
                <View style={styles.stateBox}>
                    <ActivityIndicator size="large" color={PRIMARY} />
                    <Text style={styles.stateText}>Loading offers...</Text>
                </View>
            )
        }
        if (error) {
            return (
                <View style={styles.stateBox}>
                    <Text style={styles.stateEmoji}>😕</Text>
                    <Text style={styles.stateTitle}>Oops!</Text>
                    <Text style={styles.stateText}>{error}</Text>
                    <TouchableOpacity style={styles.retryBtn} onPress={fetchCoupons}>
                        <Text style={styles.retryText}>Try Again</Text>
                    </TouchableOpacity>
                </View>
            )
        }
        if (coupons.length === 0) {
            return (
                <View style={styles.stateBox}>
                    <Text style={styles.stateEmoji}>🎟️</Text>
                    <Text style={styles.stateTitle}>No offers right now</Text>
                    <Text style={styles.stateText}>Check back soon for new coupons</Text>
                </View>
            )
        }

        return (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                {coupons.map((item, index) => {
                    const color = item.active ? CARD_COLORS[index % CARD_COLORS.length] : EXPIRED_COLOR
                    return (
                        <View
                            key={item.id}
                            style={[
                                styles.card,
                                { backgroundColor: color.bgColor },
                                !item.active && styles.cardInactive,
                            ]}
                        >
                            {/* Decorative glow circles */}
                            <View style={[styles.decorCircleLarge, { backgroundColor: color.accentColor }]} />
                            <View style={[styles.decorCircleSmall, { backgroundColor: color.accentColor }]} />

                            <View style={styles.cardRow}>
                                <View style={styles.percentWrap}>
                                    <Text style={styles.percentText}>{item.title}</Text>
                                    <Text style={styles.percentSub}>
                                        {item.active ? 'Use code on the right' : item.expired ? 'This offer has expired' : 'Currently unavailable'}
                                    </Text>
                                </View>

                                <View style={[styles.codeBox, !item.active && styles.codeBoxInactive]}>
                                    <Text style={styles.codeLabel}>CODE</Text>
                                    <Text style={styles.codeText}>{item.code}</Text>
                                </View>
                            </View>

                            {/* Terms row */}
                            <View style={styles.termsRow}>
                                {item.minOrder > 0 ? (
                                    <View style={styles.termChip}>
                                        <Text style={styles.termText}>Min order ₹{item.minOrder}</Text>
                                    </View>
                                ) : (
                                    <View style={styles.termChip}>
                                        <Text style={styles.termText}>No minimum order</Text>
                                    </View>
                                )}
                                {item.expiryText ? (
                                    <View style={[styles.termChip, item.expired && styles.termChipExpired]}>
                                        <Text style={styles.termText}>
                                            {item.expired ? 'Expired' : 'Valid till'} {item.expiryText}
                                        </Text>
                                    </View>
                                ) : null}
                            </View>
                        </View>
                    )
                })}
            </ScrollView>
        )
    }

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: PAGE_BG }} edges={['bottom', 'left', 'right']}>
            <StatusBar barStyle="dark-content" backgroundColor={PRIMARY} />

            {/* Header */}
            <LinearGradient
                colors={['#F8CB46', '#FADB74', '#FDF0BE']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={styles.header}
            >
                <View style={styles.headerRow}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
                        <Text style={styles.backArrow}>←</Text>
                    </TouchableOpacity>
                    <View>
                        <Text style={styles.headerTitle}>Mili Shop Promotions</Text>
                        <Text style={styles.headerSub}>
                            {loading || error
                                ? 'Save more on every order 🎉'
                                : `${activeCount} offer${activeCount === 1 ? '' : 's'} available 🎉`}
                        </Text>
                    </View>
                </View>
            </LinearGradient>

            {renderBody()}
        </SafeAreaView>
    )
}

export default Offers

const styles = StyleSheet.create({
    header: {
        paddingTop: 30,
        paddingBottom: 16,
        paddingHorizontal: 14,
        borderBottomLeftRadius: 18,
        borderBottomRightRadius: 18,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    backBtn: {
        marginRight: 14,
        padding: 4,
    },
    backArrow: {
        fontSize: 26,
        color: ON_PRIMARY,
        fontWeight: '900',
    },
    headerTitle: {
        fontSize: 21,
        fontWeight: '900',
        color: ON_PRIMARY,
    },
    headerSub: {
        fontSize: 13,
        fontWeight: '800',
        color: ON_PRIMARY_SUB,
        marginTop: 2,
    },
    scrollContent: {
        paddingHorizontal: 14,
        paddingTop: 18,
        paddingBottom: 30,
    },

    /* States */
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
        color: ON_PRIMARY,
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

    /* Coupon card */
    card: {
        borderRadius: 18,
        marginBottom: 16,
        overflow: 'hidden',
        position: 'relative',
        paddingVertical: 20,
        paddingHorizontal: 18,
        borderWidth: 2,
        borderColor: PRIMARY,
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 5,
    },
    cardInactive: {
        borderColor: '#BDBDBD',
        opacity: 0.8,
    },
    decorCircleLarge: {
        position: 'absolute',
        width: 200,
        height: 200,
        borderRadius: 100,
        opacity: 0.22,
        top: -70,
        right: -50,
    },
    decorCircleSmall: {
        position: 'absolute',
        width: 120,
        height: 120,
        borderRadius: 60,
        opacity: 0.18,
        bottom: -40,
        left: -20,
    },

    cardRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        zIndex: 2,
    },
    percentWrap: {
        flex: 1,
        paddingRight: 10,
    },
    percentText: {
        color: '#FFFFFF',
        fontSize: 30,
        fontWeight: '900',
    },
    percentSub: {
        color: PRIMARY,
        fontSize: 13,
        fontWeight: '800',
        marginTop: 4,
    },

    codeBox: {
        backgroundColor: PRIMARY_LIGHT,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: PRIMARY,
        borderStyle: 'dashed',
    },
    codeBoxInactive: {
        backgroundColor: '#E8E8E8',
        borderColor: '#BDBDBD',
    },
    codeLabel: {
        fontSize: 9,
        fontWeight: '800',
        color: PRIMARY_TEXT,
        letterSpacing: 1,
        marginBottom: 2,
    },
    codeText: {
        color: ON_PRIMARY,
        fontSize: 16,
        fontWeight: '900',
        letterSpacing: 0.5,
    },

    /* Terms */
    termsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginTop: 14,
        zIndex: 2,
    },
    termChip: {
        backgroundColor: 'rgba(255,255,255,0.18)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        marginRight: 8,
        marginTop: 4,
    },
    termChipExpired: {
        backgroundColor: 'rgba(255,61,87,0.45)',
    },
    termText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '800',
    },
})