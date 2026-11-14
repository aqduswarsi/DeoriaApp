import React, { useState, useEffect, useCallback } from 'react'
import {
    View,
    Text,
    TouchableOpacity,
    ScrollView,
    Image,
    StyleSheet,
    ActivityIndicator,
} from 'react-native'
import { useRouter } from 'expo-router'
import Ionicons from '@expo/vector-icons/Ionicons'

// ===== API CONFIG (from .env) =====
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')
const CATEGORY_API = `${BASE_URL}/api/admin/category_get.php`
const CATEGORY_IMG_PATH = `${BASE_URL}/admin/categories/images/`

// ===== THEME COLORS (home page wale same) =====
const PRIMARY = '#F8CB46'
const ON_PRIMARY = '#1A1A1A'
const ON_PRIMARY_SUB = '#5A4300'

// Soft background colors for the image box (cycled)
const BG_COLORS = ['#FFE8D6', '#E3F2DA', '#FFF3D6', '#F1E4D3', '#FFF0C2', '#FDE0D8', '#DDEEFB', '#FCE4EC']

const CategoryIcon = ({ item, index }) => {
    const [failed, setFailed] = useState(false)
    const bg = BG_COLORS[index % BG_COLORS.length]

    return (
        <View style={[styles.iconBox, { backgroundColor: bg }]}>
            {!failed && item.image ? (
                <Image
                    source={{ uri: CATEGORY_IMG_PATH + item.image }}
                    style={styles.photo}
                    resizeMode="cover"
                    onError={() => setFailed(true)}
                />
            ) : (
                <Ionicons name="basket-outline" size={30} color="#4B3B2A" />
            )}
        </View>
    )
}

const Category = () => {
    const router = useRouter()

    const [categories, setCategories] = useState([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    const fetchCategories = useCallback(async () => {
        try {
            setLoading(true)
            setError('')
            const res = await fetch(CATEGORY_API)
            const json = await res.json()
            if (json?.success && Array.isArray(json.data)) {
                setCategories(json.data)
            } else {
                setError('Could not load categories')
            }
        } catch (e) {
            setError('Network or server error')
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchCategories()
    }, [fetchCategories])

    // Opens app/category/[id].js with this category's id and name
    const openCategory = (cat) => {
        router.push({
            pathname: '/category/[id]',
            params: { id: cat.id, name: (cat.category_name || '').trim() },
        })
    }

    return (
        <View style={styles.flex}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 30 }}
            >
                {/* BANNER */}
                <View style={styles.banner}>
                    <View>
                        <Text style={styles.bannerTitle}>Order by Category</Text>
                        <Text style={styles.bannerSubtitle}>All your Groceries</Text>
                    </View>
                    <Ionicons name="basket" size={40} color={ON_PRIMARY} />
                </View>

                {/* CATEGORY GRID */}
                {loading ? (
                    <View style={styles.stateBox}>
                        <ActivityIndicator size="large" color={PRIMARY} />
                    </View>
                ) : error ? (
                    <View style={styles.stateBox}>
                        <Text style={styles.stateText}>{error}</Text>
                        <TouchableOpacity style={styles.retryBtn} onPress={fetchCategories}>
                            <Text style={styles.retryText}>Try Again</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={styles.grid}>
                        {categories.map((item, index) => (
                            <TouchableOpacity
                                key={item.id}
                                style={styles.gridItem}
                                activeOpacity={0.7}
                                onPress={() => openCategory(item)}
                            >
                                <CategoryIcon item={item} index={index} />
                                <Text style={styles.gridLabel} numberOfLines={2}>
                                    {(item.category_name || '').trim()}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                )}
            </ScrollView>
        </View>
    )
}

const styles = StyleSheet.create({
    flex: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },

    /* ---------------- BANNER ---------------- */
    banner: {
        marginHorizontal: 16,
        marginTop: 16,
        backgroundColor: PRIMARY,
        borderRadius: 16,
        padding: 18,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    bannerTitle: {
        color: ON_PRIMARY,
        fontSize: 18,
        fontWeight: '800',
    },
    bannerSubtitle: {
        color: ON_PRIMARY_SUB,
        fontSize: 13,
        fontWeight: '700',
        marginTop: 4,
    },

    /* ---------------- GRID ---------------- */
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: 12,
        marginTop: 18,
    },
    gridItem: {
        width: '25%',
        alignItems: 'center',
        marginBottom: 22,
        paddingHorizontal: 4,
    },
    iconBox: {
        width: 64,
        height: 64,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 6,
        overflow: 'hidden',
        borderWidth: 2,
        borderColor: PRIMARY,
    },
    photo: {
        width: '100%',
        height: '100%',
    },
    gridLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: '#2E2E2E',
        textAlign: 'center',
        lineHeight: 14,
    },

    /* ---------------- STATES ---------------- */
    stateBox: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    stateText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#777',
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
})

export default Category