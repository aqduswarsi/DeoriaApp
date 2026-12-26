import React, { useState, useCallback } from 'react'
import {
    View,
    Text,
    TextInput,
    Image,
    TouchableOpacity,
    StyleSheet,
} from 'react-native'
import { useRouter, useFocusEffect } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import Ionicons from '@expo/vector-icons/Ionicons'
import { currentUser, loadAddressesFor, profilePhoto } from '../lib/customer'

// ===== THEME COLORS =====
const TEXT_DARK = '#1A1A1A'
const LOGO_RD = '#1A1A1A'     // "RD" color (dark)
const LOGO_CLICK = '#C2410C'  // "CLICK" color (deep red-orange)

// Props (all optional, so other screens can still use <TopMenu /> without them):
//   query         -> current search text (controlled by the parent screen)
//   onChangeQuery -> called with the new text every time the user types or clears the field
const TopMenu = ({ query, onChangeQuery }) => {
    const router = useRouter()

    // Fallback state: used only when the parent does not control the search text
    const [localQuery, setLocalQuery] = useState('')
    const value = query !== undefined ? query : localQuery
    const setValue = onChangeQuery || setLocalQuery

    const [address, setAddress] = useState('')
    const [photo, setPhoto] = useState(null)
    const submitSearch = text => {
        if (onChangeQuery) onChangeQuery(text)
        else if (text.trim()) router.navigate({ pathname: '/search', params: { term: text.trim() } })
    }

    useFocusEffect(useCallback(() => {
        let active = true
        setAddress('')
        setPhoto(null)
        currentUser().then(async user => {
            if (!user) return
            const list = await loadAddressesFor(user)
            const a = list.find(item => item.isDefault) || list[0] || user
            if (active) setAddress([a.address, a.city, a.state, a.pincode].filter(Boolean).join(', '))
            const uri = await profilePhoto(user)
            if (active) setPhoto(uri)
        }).catch(() => {})
        return () => { active = false }
    }, []))

    return (
        <LinearGradient
            colors={['#F8CB46', '#FADB74', '#FDF0BE']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.header}
        >
            {/* TOP ROW */}
            <View style={styles.headerTop}>
                <View style={{ flex: 1 }}>
                    <View style={styles.logoWrapper}>
                        <Text style={styles.logoRD}>Mili </Text>
                        <Text style={styles.logoClick}>Shop</Text>
                    </View>

                    <TouchableOpacity style={styles.locationRow} onPress={() => router.push('/deliveryAddress')} activeOpacity={0.7}>
                        <Text style={styles.locationText}>
                            {address || 'Add delivery address'}
                        </Text>
                        <Ionicons name="caret-down" size={14} color={TEXT_DARK} />
                    </TouchableOpacity>
                </View>

                {/* Profile button -> Profile page */}
                <TouchableOpacity
                    style={styles.profileBtn}
                    activeOpacity={0.8}
                    onPress={() => router.push('/profile')}
                >
                    {photo ? <Image source={{ uri: photo }} style={{ width: 46, height: 46, borderRadius: 23 }} /> : <Ionicons name="person" size={24} color={TEXT_DARK} />}
                </TouchableOpacity>
            </View>

            {/* SEARCH BAR */}
            <View style={styles.searchBar}>
                <Ionicons name="search" size={22} color={TEXT_DARK} />
                <TextInput
                    style={styles.searchInput}
                    value={value}
                    onChangeText={setValue}
                    onSubmitEditing={() => submitSearch(value)}
                    placeholder="Search for products, brands and more"
                    placeholderTextColor="#555"
                    returnKeyType="search"
                    autoCorrect={false}
                    autoCapitalize="none"
                />
                {value.length > 0 && (
                    // Clear button (shown only while there is some text)
                    <TouchableOpacity onPress={() => setValue('')} hitSlop={10}>
                        <Ionicons name="close-circle" size={22} color={TEXT_DARK} />
                    </TouchableOpacity>
                )}
            </View>
        </LinearGradient>
    )
}

const styles = StyleSheet.create({
    header: {
        paddingTop: 30,
        paddingBottom: 16,
        borderBottomLeftRadius: 18,
        borderBottomRightRadius: 18,
    },
    headerTop: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
    },
    logoWrapper: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    logoRD: {
        fontSize: 30,
        fontWeight: '900',
        color: LOGO_RD,
        letterSpacing: 1,
    },
    logoClick: {
        fontSize: 30,
        fontWeight: '900',
        color: LOGO_CLICK,
        letterSpacing: 1,
    },
    locationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
        gap: 6,
    },
    locationText: {
        fontSize: 15,
        fontWeight: '600',
        color: TEXT_DARK,
        maxWidth: '85%',
    },
    locationBold: {
        fontWeight: '900',
    },
    profileBtn: {
        width: 46,
        height: 46,
        borderRadius: 23,
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 10,
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
    },
    searchBar: {
        marginTop: 14,
        marginHorizontal: 16,
        backgroundColor: '#FFFFFF',
        borderRadius: 14,
        height: 50,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
    },
    searchInput: {
        flex: 1,
        marginLeft: 10,
        color: TEXT_DARK,
        fontSize: 15,
        fontWeight: '600',
        paddingVertical: 0,
    },
})

export default TopMenu