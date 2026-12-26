import React, { useCallback, useRef, useState } from 'react'
import {
  View,
  Text,
  TextInput,
  Image,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ScrollView,
  Platform,
  ActivityIndicator,
  Modal,
  Alert,
  RefreshControl,
  KeyboardAvoidingView,
  Keyboard,
} from 'react-native'
import { useRouter, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'
import { profilePhoto, savePhoto } from '../lib/customer'
import AsyncStorage from '@react-native-async-storage/async-storage'

// ===== THEME COLORS (same as Home / Login / Signup) =====
const PRIMARY = '#F8CB46'
const PRIMARY_LIGHT = '#FFF1BF'
const PRIMARY_SOFT = '#FFF8DC'
const PRIMARY_BORDER = '#FFE9A3'
const ON_PRIMARY = '#1A1A1A'
const ON_PRIMARY_SUB = '#5A4300'
const PRIMARY_TEXT = '#7A5A00'
const GREEN = '#1B8E3D'
const ERROR = '#DC2626'
const ERROR_BG = '#FEF2F2'

// ===== API / STORAGE CONFIG =====
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')
const PROFILE_API = `${BASE_URL}/api/users/get_profile.php`
const UPDATE_API = `${BASE_URL}/api/users/updateProfile.php`
const CHANGE_PASSWORD_API = `${BASE_URL}/api/users/user_change_password.php`
// Login / Signup / Checkout isi key se user padhte hain
const USER_KEY = 'user'

// Login page ka route (logout ke baad yahan jayega) - apne route ke hisaab se badal lena
const LOGIN_ROUTE = '/'

// Sirf in PIN codes pe delivery available hai
const SERVICEABLE_PINS = ['221705', '221706']

/* ================================================================
   Chhote components - Profile ke BAHAR defined hain
   (andar define karne par har key press pe keyboard band ho jata hai)
   ================================================================ */
const InfoRow = ({ icon, label, value }) => (
  <View style={styles.infoRow}>
    <View style={styles.infoIcon}>
      <Ionicons name={icon} size={20} color={PRIMARY_TEXT} />
    </View>
    <View style={{ flex: 1 }}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value || '-'}</Text>
    </View>
  </View>
)

const MenuItem = ({ icon, title, onPress, last }) => (
  <TouchableOpacity
    style={[styles.menuItem, !last && styles.menuItemBorder]}
    onPress={onPress}
    activeOpacity={0.7}
  >
    <View style={styles.menuIcon}>
      <Ionicons name={icon} size={20} color={PRIMARY_TEXT} />
    </View>
    <Text style={styles.menuText}>{title}</Text>
    <Ionicons name="chevron-forward" size={20} color="#B8AE94" />
  </TouchableOpacity>
)

// Edit mode ka input field
const Field = ({ label, icon, error, right, inputRef, ...inputProps }) => {
  const [focused, setFocused] = useState(false)
  const iconColor = error ? ERROR : focused ? ON_PRIMARY : PRIMARY_TEXT

  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputWrapper,
          focused && styles.inputWrapperFocused,
          error ? styles.inputWrapperError : null,
        ]}
      >
        <Ionicons name={icon} size={20} color={iconColor} />
        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholderTextColor="#A8A08A"
          autoCorrect={false}
          importantForAutofill="no"
          autoComplete="off"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          {...inputProps}
        />
        {right}
      </View>
      {error ? (
        <View style={styles.errorRow}>
          <Ionicons name="alert-circle" size={15} color={ERROR} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
    </View>
  )
}

// Edit na hone wala field (phone / auto-filled state, city)
const ReadOnlyField = ({ label, icon, value, placeholder, locked }) => (
  <View>
    <Text style={styles.label}>{label}</Text>
    <View
      style={[
        styles.inputWrapper,
        value ? styles.readOnlyFilled : styles.readOnlyEmpty,
      ]}
    >
      <Ionicons name={icon} size={20} color={PRIMARY_TEXT} />
      <Text
        style={[styles.input, styles.selectText, !value && { color: '#A8A08A' }]}
        numberOfLines={1}
      >
        {value || placeholder}
      </Text>
      <Ionicons
        name={locked || !value ? 'lock-closed-outline' : 'checkmark-circle'}
        size={20}
        color={locked || !value ? '#B8AE94' : GREEN}
      />
    </View>
  </View>
)

const Profile = () => {
  const router = useRouter()

  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [fetchError, setFetchError] = useState('')
  const [logoutVisible, setLogoutVisible] = useState(false)

  // ---- Edit mode state ----
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState({
    name: '',
    email: '',
    pincode: '',
    state: '',
    city: '',
  })
  const [errors, setErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [saving, setSaving] = useState(false)
  const [successVisible, setSuccessVisible] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')

  // ---- Change password state ----
  const EMPTY_PW = { current: '', next: '', confirm: '' }
  const [pwVisible, setPwVisible] = useState(false)
  const [pw, setPw] = useState(EMPTY_PW)
  const [pwShow, setPwShow] = useState({ current: false, next: false, confirm: false })
  const [pwErrors, setPwErrors] = useState({})
  const [pwApiError, setPwApiError] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const newPwRef = useRef(null)
  const confirmPwRef = useRef(null)

  // PIN lookup
  // 'idle' | 'loading' | 'ok' | 'unavailable' | 'notfound' | 'error'
  const [pinStatus, setPinStatus] = useState('idle')
  const [districts, setDistricts] = useState([])
  const reqId = useRef(0)

  const emailRef = useRef(null)
  const pincodeRef = useRef(null)

  /* ---------- Profile fetch ----------
     1. AsyncStorage se user.id nikalo (login/signup ke time save hua tha)
     2. get_profile.php?id=<id> se fresh data lao
     3. Fail ho jaye to saved data hi dikha do + error message */
  const loadProfile = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    setFetchError('')

    let stored = null
    try {
      const raw = await AsyncStorage.getItem(USER_KEY)
      stored = raw ? JSON.parse(raw) : null
    } catch (e) {
      stored = null
    }

    // Login hi nahi hai
    if (!stored?.id) {
      setUser(null)
      setLoading(false)
      setRefreshing(false)
      return
    }

    // Pehle saved data turant dikha do (screen khali na rahe)
    setUser((prev) => prev || stored)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 15000)

    try {
      const res = await fetch(`${PROFILE_API}?id=${stored.id}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      })
      const json = await res.json()

      if (json?.success && json.data) {
        const fresh = { ...stored, ...json.data }
        setUser(fresh)
        // Fresh data wapas save, taaki baaki pages (checkout etc.) ko bhi mile
        await AsyncStorage.setItem(USER_KEY, JSON.stringify(fresh))
      } else {
        setFetchError(json?.message || 'Could not load profile.')
      }
    } catch (e) {
      setFetchError(
        e?.name === 'AbortError'
          ? 'Request timed out. Pull down to retry.'
          : 'Network error. Pull down to retry.'
      )
    } finally {
      clearTimeout(timer)
      setLoading(false)
      setRefreshing(false)
    }
  }

  // Screen har baar focus hone par profile fetch
  useFocusEffect(
    useCallback(() => {
      loadProfile()
    }, [])
  )

  const [photo, setPhoto] = useState(null)
  const [picking, setPicking] = useState(false)
  React.useEffect(() => {
    let active = true
    setPhoto(null)
    profilePhoto(user).then(uri => { if (active) setPhoto(uri) }).catch(() => {})
    return () => { active = false }
  }, [user?.id])

  const choosePhoto = async () => {
    setPicking(true)
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7,
      })
      if (!result.canceled) setPhoto(await savePhoto(user, result.assets[0].uri))
    } catch {
      Alert.alert('Profile photo', 'Could not save the photo. Please try another image.')
    } finally {
      setPicking(false)
    }
  }

  const fullName = user
    ? `${user.first_name || ''} ${user.last_name || ''}`.trim()
    : ''

  const initials = user
    ? `${(user.first_name || '').charAt(0)}${(user.last_name || '').charAt(0)}`.toUpperCase() ||
    'U'
    : ''

  const address = user
    ? [user.city, user.state, user.pincode].filter(Boolean).join(', ')
    : ''

  const phoneText = user?.phone ? String(user.phone) : ''

  /* ================= EDIT MODE ================= */

  const startEdit = () => {
    if (!user) return
    reqId.current++
    setForm({
      name: fullName,
      email: user.email || '',
      pincode: user.pincode ? String(user.pincode) : '',
      state: user.state || '',
      city: user.city || '',
    })
    setErrors({})
    setApiError('')
    setDistricts([])
    // Purana pincode already verified hai, dobara API call nahi
    setPinStatus(user.pincode && user.state && user.city ? 'ok' : 'idle')
    setEditing(true)
  }

  const cancelEdit = () => {
    Keyboard.dismiss()
    reqId.current++
    setEditing(false)
    setErrors({})
    setApiError('')
  }

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: '' }))
    if (apiError) setApiError('')
  }

  /* ---------- PIN code API ---------- */
  const lookupPin = async (pin) => {
    const id = ++reqId.current
    setPinStatus('loading')

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10000)

    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
        signal: controller.signal,
      })
      const json = await res.json()
      if (id !== reqId.current) return

      const data = Array.isArray(json) ? json[0] : json

      if (data?.Status === 'Success' && data?.PostOffice?.length) {
        const state = data.PostOffice[0].State
        const list = [
          ...new Set(data.PostOffice.map((p) => p.District).filter(Boolean)),
        ]

        setDistricts(list)
        setForm((f) => ({ ...f, state, city: list[0] || '' }))
        setErrors((e) => ({ ...e, pincode: '' }))
        setPinStatus('ok')
      } else {
        setPinStatus('notfound')
      }
    } catch (err) {
      if (id === reqId.current) setPinStatus('error')
    } finally {
      clearTimeout(timer)
    }
  }

  const handlePincodeChange = (text) => {
    const pin = text.replace(/[^0-9]/g, '')

    reqId.current++
    setDistricts([])
    setForm((f) => ({ ...f, pincode: pin, state: '', city: '' }))
    if (errors.pincode) setErrors((e) => ({ ...e, pincode: '' }))
    if (apiError) setApiError('')

    if (pin.length < 6) {
      setPinStatus('idle')
      return
    }

    if (SERVICEABLE_PINS.includes(pin)) {
      Keyboard.dismiss()
      lookupPin(pin)
    } else {
      setPinStatus('unavailable')
    }
  }

  const pinMessage = () => {
    if (errors.pincode) return errors.pincode
    if (pinStatus === 'unavailable')
      return 'Delivery is not available in this pin code'
    if (pinStatus === 'notfound') return 'PIN code details not found'
    if (pinStatus === 'error')
      return 'Could not fetch details. Check internet and retry'
    return ''
  }

  const pinRight = () => {
    if (pinStatus === 'loading')
      return <ActivityIndicator size="small" color={ON_PRIMARY} />
    if (pinStatus === 'ok')
      return <Ionicons name="checkmark-circle" size={20} color={GREEN} />
    if (pinStatus === 'unavailable' || pinStatus === 'notfound')
      return <Ionicons name="close-circle" size={20} color={ERROR} />
    if (pinStatus === 'error')
      return (
        <TouchableOpacity
          onPress={() => lookupPin(form.pincode)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="refresh-circle" size={24} color={PRIMARY_TEXT} />
        </TouchableOpacity>
      )
    return null
  }

  /* ---------- Validation ---------- */
  const validate = () => {
    const e = {}

    if (!form.name.trim()) e.name = 'Full name is required'
    else if (form.name.trim().length < 3) e.name = 'Enter your full name'

    if (!form.email.trim()) e.email = 'Email is required'
    else if (!/^\S+@\S+\.\S+$/.test(form.email.trim()))
      e.email = 'Enter a valid email address'

    if (!form.pincode.trim()) e.pincode = 'PIN code is required'
    else if (form.pincode.length !== 6) e.pincode = 'Enter a valid 6-digit PIN'
    else if (pinStatus === 'loading') e.pincode = 'Fetching details, please wait'
    else if (pinStatus !== 'ok')
      e.pincode = pinMessage() || 'Enter a valid PIN code'

    setErrors(e)
    return Object.keys(e).length === 0
  }

  /* ---------- Update API ---------- */
  const handleSave = async () => {
    if (saving) return
    if (!user?.id) {
      setApiError('Session expired. Please login again.')
      return
    }
    if (!validate()) return

    Keyboard.dismiss()
    setApiError('')
    setSaving(true)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 15000)

    try {
      const res = await fetch(`${UPDATE_API}?id=${user.id}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        // phone yahan nahi bheja jata - number edit nahi hota
        body: JSON.stringify({
          first_name: form.name.trim(),
          email: form.email.trim(),
          city: form.city,
          state: form.state,
          pincode: form.pincode,
        }),
        signal: controller.signal,
      })

      let json = null
      try {
        json = await res.json()
      } catch (_) {
        json = null
      }

      if (res.ok && json?.success) {
        // Purane user ke upar naya data merge
        // (API me poora naam first_name me jata hai, isliye last_name khali)
        const updated = { ...user, ...(json.data || {}), last_name: '' }
        setUser(updated)
        try {
          await AsyncStorage.setItem(USER_KEY, JSON.stringify(updated))
        } catch (_) { }

        setEditing(false)
        setSuccessMsg('Your profile has been updated successfully.')
        setSuccessVisible(true)
      } else {
        setApiError(json?.message || 'Update failed. Please try again.')
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        setApiError('Request timed out. Please try again.')
      } else {
        setApiError('Network error. Check your internet and try again.')
      }
    } finally {
      clearTimeout(timer)
      setSaving(false)
    }
  }

  /* ================= CHANGE PASSWORD ================= */
  const openPassword = () => {
    setPw(EMPTY_PW)
    setPwShow({ current: false, next: false, confirm: false })
    setPwErrors({})
    setPwApiError('')
    setPwVisible(true)
  }

  const closePassword = () => {
    if (pwSaving) return
    Keyboard.dismiss()
    setPwVisible(false)
  }

  const setPwField = (key, value) => {
    setPw((p) => ({ ...p, [key]: value }))
    if (pwErrors[key]) setPwErrors((e) => ({ ...e, [key]: '' }))
    if (pwApiError) setPwApiError('')
  }

  const togglePwShow = (key) => setPwShow((s) => ({ ...s, [key]: !s[key] }))

  const eyeBtn = (key) => (
    <TouchableOpacity
      onPress={() => togglePwShow(key)}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <Ionicons
        name={pwShow[key] ? 'eye-off-outline' : 'eye-outline'}
        size={22}
        color={PRIMARY_TEXT}
      />
    </TouchableOpacity>
  )

  const validatePassword = () => {
    const e = {}

    if (!pw.current) e.current = 'Current password is required'

    if (!pw.next) e.next = 'New password is required'
    else if (pw.next.length < 6)
      e.next = 'Password must be at least 6 characters'
    else if (pw.next === pw.current)
      e.next = 'New password must be different from current'

    if (!pw.confirm) e.confirm = 'Please confirm your new password'
    else if (pw.confirm !== pw.next) e.confirm = 'Passwords do not match'

    setPwErrors(e)
    return Object.keys(e).length === 0
  }

  const handleChangePassword = async () => {
    if (pwSaving) return
    if (!user?.id) {
      setPwApiError('Session expired. Please login again.')
      return
    }
    if (!validatePassword()) return

    Keyboard.dismiss()
    setPwApiError('')
    setPwSaving(true)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 15000)

    try {
      const res = await fetch(CHANGE_PASSWORD_API, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          user_id: Number(user.id),
          old_password: pw.current,
          new_password: pw.next,
        }),
        signal: controller.signal,
      })

      let json = null
      try {
        json = await res.json()
      } catch (_) {
        json = null
      }

      if (res.ok && json?.success) {
        setPwVisible(false)
        setPw(EMPTY_PW)
        setSuccessMsg('Your password has been changed successfully.')
        setSuccessVisible(true)
      } else {
        setPwApiError(json?.message || 'Could not change password. Please try again.')
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        setPwApiError('Request timed out. Please try again.')
      } else {
        setPwApiError('Network error. Check your internet and try again.')
      }
    } finally {
      clearTimeout(timer)
      setPwSaving(false)
    }
  }

  /* ================= LOGOUT ================= */
  const handleLogout = async () => {
    try {
      await AsyncStorage.removeItem(USER_KEY)
    } catch (e) { }
    setLogoutVisible(false)
    setUser(null)
    router.replace(LOGIN_ROUTE)
  }


  const handleBack = () => {
    if (editing) cancelEdit()
    else router.back()
  }

  const pinMsg = pinMessage()

  /* ---------- Loading ---------- */
  if (loading) {
    return (
      <View style={styles.center}>
        <StatusBar barStyle="dark-content" backgroundColor={PRIMARY} />
        <ActivityIndicator size="large" color={PRIMARY} />
      </View>
    )
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <StatusBar barStyle="dark-content" backgroundColor={PRIMARY} />

      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        refreshControl={
          editing ? undefined : (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadProfile(true)}
              colors={[PRIMARY]}
              tintColor={PRIMARY}
            />
          )
        }
      >
        {/* ===== Hero ===== */}
        <View style={styles.hero}>
          <View style={styles.circleLarge} />
          <View style={styles.circleSmall} />

          <TouchableOpacity
            style={styles.backBtn}
            onPress={handleBack}
            activeOpacity={0.85}
          >
            <Ionicons name="arrow-back" size={22} color={PRIMARY} />
          </TouchableOpacity>

          {user ? (
            <View style={styles.heroUser}>
              <TouchableOpacity style={styles.avatarOuter} accessibilityLabel="Change profile photo"
                accessibilityRole="button" disabled={picking} onPress={choosePhoto}>
                <View style={styles.avatar}>
                  {picking ? <ActivityIndicator color={PRIMARY} /> : photo
                    ? <Image source={{ uri: photo }} style={styles.avatar} />
                    : <Text style={styles.avatarText}>{initials}</Text>}
                </View>
                <Ionicons name="camera" size={21} color={ON_PRIMARY}
                  style={{ position: 'absolute', bottom: 0, right: 0, backgroundColor: 'white', borderRadius: 16, padding: 5 }} />
              </TouchableOpacity>
              <Text style={styles.name} numberOfLines={1}>
                {fullName || 'User'}
              </Text>
              <Text style={styles.phoneSub}>+91 {phoneText}</Text>
            </View>
          ) : (
            <View style={styles.heroUser}>
              <View style={styles.avatarOuter}>
                <View style={styles.avatar}>
                  <Ionicons name="person" size={34} color={PRIMARY} />
                </View>
              </View>
              <Text style={styles.name}>Welcome</Text>
              <Text style={styles.phoneSub}>Login to see your profile</Text>
            </View>
          )}
        </View>

        {/* ===== White Sheet ===== */}
        <View style={styles.sheet}>
          {user && editing ? (
            /* ---------------- EDIT FORM (isi page par) ---------------- */
            <>
              <View style={styles.sectionRow}>
                <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>
                  Edit Details
                </Text>
              </View>

              <Field
                label="Full Name"
                icon="person-outline"
                placeholder="Enter your full name"
                value={form.name}
                onChangeText={(t) => setField('name', t)}
                error={errors.name}
                autoCapitalize="words"
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => emailRef.current?.focus()}
              />

              {/* Phone - edit nahi hota */}
              <ReadOnlyField
                label="Phone Number (cannot be changed)"
                icon="call-outline"
                value={phoneText ? `+91 ${phoneText}` : ''}
                placeholder="-"
                locked
              />

              <Field
                label="Email"
                icon="mail-outline"
                inputRef={emailRef}
                placeholder="Enter email address"
                value={form.email}
                onChangeText={(t) => setField('email', t)}
                error={errors.email}
                keyboardType="email-address"
                autoCapitalize="none"
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => pincodeRef.current?.focus()}
              />

              <Field
                label="PIN Code"
                icon="location-outline"
                inputRef={pincodeRef}
                placeholder="Enter 6-digit PIN code"
                value={form.pincode}
                onChangeText={handlePincodeChange}
                error={pinMsg}
                keyboardType="number-pad"
                maxLength={6}
                returnKeyType="done"
                right={pinRight()}
              />

              <ReadOnlyField
                label="State"
                icon="map-outline"
                value={form.state}
                placeholder="Auto-filled from PIN code"
              />

              <ReadOnlyField
                label="City / District"
                icon="business-outline"
                value={form.city}
                placeholder="Auto-filled from PIN code"
              />

              {/* Ek PIN pe 1 se zyada district aaye to choose karne ke chips */}
              {districts.length > 1 ? (
                <View style={styles.chipsWrap}>
                  {districts.map((d) => {
                    const active = form.city === d
                    return (
                      <TouchableOpacity
                        key={d}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setField('city', d)}
                        activeOpacity={0.85}
                      >
                        <Text
                          style={[styles.chipText, active && styles.chipTextActive]}
                        >
                          {d}
                        </Text>
                      </TouchableOpacity>
                    )
                  })}
                </View>
              ) : null}

              {/* Delivery info box */}
              {pinStatus === 'unavailable' ? (
                <View style={styles.noticeBoxError}>
                  <Ionicons name="alert-circle" size={20} color={ERROR} />
                  <Text style={styles.noticeTextError}>
                    Delivery is not available in this pin code. We currently
                    deliver only in {SERVICEABLE_PINS.join(' & ')}.
                  </Text>
                </View>
              ) : pinStatus === 'ok' ? (
                <View style={styles.noticeBoxOk}>
                  <Ionicons name="checkmark-circle" size={20} color={GREEN} />
                  <Text style={styles.noticeTextOk}>
                    Great! Delivery is available in your area.
                  </Text>
                </View>
              ) : null}

              {/* Server / network error */}
              {apiError ? (
                <View style={styles.noticeBoxError}>
                  <Ionicons name="alert-circle" size={20} color={ERROR} />
                  <Text style={styles.noticeTextError}>{apiError}</Text>
                </View>
              ) : null}

              {/* Save */}
              <TouchableOpacity
                style={[styles.primaryButton, saving && { opacity: 0.7 }]}
                onPress={handleSave}
                activeOpacity={0.88}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={ON_PRIMARY} />
                ) : (
                  <>
                    <Text style={styles.primaryButtonText}>SAVE CHANGES</Text>
                    <View style={styles.arrowCircle}>
                      <Ionicons name="checkmark" size={18} color={PRIMARY} />
                    </View>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelWrapper}
                onPress={cancelEdit}
                disabled={saving}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
            </>
          ) : user ? (
            /* ---------------- VIEW MODE ---------------- */
            <>
              {/* Fetch error banner */}
              {fetchError ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle" size={20} color={ERROR} />
                  <Text style={styles.errorBannerText}>{fetchError}</Text>
                </View>
              ) : null}

              {/* Personal details */}
              <View style={styles.sectionRow}>
                <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>
                  Personal Details
                </Text>
                <TouchableOpacity
                  style={styles.editPill}
                  onPress={startEdit}
                  activeOpacity={0.85}
                >
                  <Ionicons name="create-outline" size={16} color={ON_PRIMARY} />
                  <Text style={styles.editPillText}>EDIT</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.card}>
                <InfoRow icon="person-outline" label="Full Name" value={fullName} />
                <View style={styles.rowDivider} />
                <InfoRow
                  icon="call-outline"
                  label="Phone Number"
                  value={phoneText ? `+91 ${phoneText}` : ''}
                />
                <View style={styles.rowDivider} />
                <InfoRow icon="mail-outline" label="Email" value={user.email} />
                <View style={styles.rowDivider} />
                <InfoRow
                  icon="location-outline"
                  label="Delivery Area"
                  value={address}
                />
              </View>

              {/* Menu */}
              <Text style={styles.sectionTitle}>More</Text>
              <View style={styles.card}>
                <MenuItem
                  icon="receipt-outline"
                  title="My Orders"
                  onPress={() => router.push('/myOrders')}
                />
                <MenuItem
                  icon="location-outline"
                  title="Delivery Address"
                  onPress={() => router.push('/deliveryAddress')}
                />
                <MenuItem
                  icon="help-circle-outline"
                  title="Help & Support"
                  onPress={() => router.push('/helpsupport')}
                />
                <MenuItem
                  icon="information-circle-outline"
                  title="About Us"
                 onPress={() => router.push('/aboutus')}
                />
                <MenuItem
                  icon="lock-closed-outline"
                  title="Change Password"
                  onPress={openPassword}
                  last
                />
              </View>

              {/* Logout */}
              <TouchableOpacity
                style={styles.logoutButton}
                onPress={() => setLogoutVisible(true)}
                activeOpacity={0.88}
              >
                <Ionicons name="log-out-outline" size={22} color={ERROR} />
                <Text style={styles.logoutText}>LOGOUT</Text>
              </TouchableOpacity>
            </>
          ) : (
            /* ---------------- NOT LOGGED IN ---------------- */
            <>
              <View style={styles.emptyBox}>
                <Ionicons name="lock-closed-outline" size={40} color={PRIMARY_TEXT} />
                <Text style={styles.emptyTitle}>You are not logged in</Text>
                <Text style={styles.emptySub}>
                  Login or create an account to view your profile and orders.
                </Text>
              </View>

              <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => router.push(LOGIN_ROUTE)}
                activeOpacity={0.88}
              >
                <Text style={styles.primaryButtonText}>LOGIN</Text>
                <View style={styles.arrowCircle}>
                  <Ionicons name="arrow-forward" size={18} color={PRIMARY} />
                </View>
              </TouchableOpacity>

              <View style={styles.signupWrapper}>
                <Text style={styles.signupText}>Don't have an account? </Text>
                <TouchableOpacity onPress={() => router.push('/signup')}>
                  <Text style={styles.signupLink}>Sign Up</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </ScrollView>

      {/* ===== Change password popup ===== */}
      <Modal
        visible={pwVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closePassword}
      >
        <KeyboardAvoidingView style={styles.pwOverlay} behavior="padding">
          <View style={styles.pwCard}>
            <View style={styles.pwHeader}>
              <Text style={styles.pwTitle}>Change Password</Text>
              <TouchableOpacity
                onPress={closePassword}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="close" size={24} color={ON_PRIMARY} />
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Field
                label="Current Password"
                icon="lock-closed-outline"
                placeholder="Enter current password"
                value={pw.current}
                onChangeText={(t) => setPwField('current', t)}
                error={pwErrors.current}
                secureTextEntry={!pwShow.current}
                autoCapitalize="none"
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => newPwRef.current?.focus()}
                right={eyeBtn('current')}
              />

              <Field
                label="New Password"
                icon="key-outline"
                inputRef={newPwRef}
                placeholder="Min 6 characters"
                value={pw.next}
                onChangeText={(t) => setPwField('next', t)}
                error={pwErrors.next}
                secureTextEntry={!pwShow.next}
                autoCapitalize="none"
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => confirmPwRef.current?.focus()}
                right={eyeBtn('next')}
              />

              <Field
                label="Confirm New Password"
                icon="checkmark-done-outline"
                inputRef={confirmPwRef}
                placeholder="Re-enter new password"
                value={pw.confirm}
                onChangeText={(t) => setPwField('confirm', t)}
                error={pwErrors.confirm}
                secureTextEntry={!pwShow.confirm}
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={handleChangePassword}
                right={eyeBtn('confirm')}
              />

              {pwApiError ? (
                <View style={styles.noticeBoxError}>
                  <Ionicons name="alert-circle" size={20} color={ERROR} />
                  <Text style={styles.noticeTextError}>{pwApiError}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[styles.pwButton, pwSaving && { opacity: 0.7 }]}
                onPress={handleChangePassword}
                activeOpacity={0.88}
                disabled={pwSaving}
              >
                {pwSaving ? (
                  <ActivityIndicator size="small" color={ON_PRIMARY} />
                ) : (
                  <Text style={styles.pwButtonText}>UPDATE PASSWORD</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ===== Update success popup ===== */}
      <Modal
        visible={successVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSuccessVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <Ionicons name="checkmark" size={46} color={ON_PRIMARY} />
            </View>

            <Text style={styles.modalTitle}>Success</Text>
            <Text style={styles.modalMessage}>{successMsg}</Text>

            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => setSuccessVisible(false)}
              activeOpacity={0.88}
            >
              <Text style={styles.modalButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ===== Logout confirm popup ===== */}
      <Modal
        visible={logoutVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setLogoutVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <Ionicons name="log-out-outline" size={40} color={ON_PRIMARY} />
            </View>

            <Text style={styles.modalTitle}>Logout?</Text>
            <Text style={styles.modalMessage}>
              Are you sure you want to logout from your account?
            </Text>

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setLogoutVisible(false)}
                activeOpacity={0.88}
              >
                <Text style={styles.modalBtnCancelText}>CANCEL</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnOk]}
                onPress={handleLogout}
                activeOpacity={0.88}
              >
                <Text style={styles.modalBtnOkText}>LOGOUT</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  )
}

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
  },
  container: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
  },

  /* ===== Hero ===== */
  hero: {
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 20 : 60,
    paddingBottom: 64,
    paddingHorizontal: 26,
    backgroundColor: PRIMARY,
    overflow: 'hidden',
  },
  circleLarge: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: '#FFFFFF',
    opacity: 0.22,
    top: -80,
    right: -70,
  },
  circleSmall: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: ON_PRIMARY_SUB,
    opacity: 0.12,
    bottom: -30,
    left: -40,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: ON_PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroUser: {
    alignItems: 'center',
    marginTop: 4,
  },
  avatarOuter: {
    padding: 6,
    borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.4)',
    marginBottom: 14,
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: ON_PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: {
    color: PRIMARY,
    fontSize: 32,
    fontWeight: '900',
    letterSpacing: 1,
  },
  name: {
    fontSize: 26,
    fontWeight: '900',
    color: ON_PRIMARY,
    letterSpacing: 0.2,
    marginBottom: 4,
    maxWidth: '90%',
  },
  phoneSub: {
    fontSize: 15,
    color: ON_PRIMARY_SUB,
    fontWeight: '800',
  },

  /* ===== Sheet ===== */
  sheet: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    marginTop: -32,
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 50,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginTop: 22,
    marginBottom: 10,
    letterSpacing: 0.2,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 10,
  },
  sectionTitleInRow: {
    marginTop: 0,
    marginBottom: 0,
  },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PRIMARY,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  editPillText: {
    color: ON_PRIMARY,
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
    marginLeft: 5,
  },
  card: {
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    borderRadius: 18,
    paddingHorizontal: 14,
  },

  /* Info rows */
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  infoIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: PRIMARY_LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  infoLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: PRIMARY_TEXT,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 15.5,
    fontWeight: '800',
    color: ON_PRIMARY,
  },
  rowDivider: {
    height: 1,
    backgroundColor: PRIMARY_BORDER,
  },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ERROR_BG,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    borderRadius: 14,
    padding: 12,
    marginTop: 20,
  },
  errorBannerText: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '700',
    color: ERROR,
    lineHeight: 20,
  },

  /* ===== Edit form fields ===== */
  label: {
    fontSize: 15,
    fontWeight: '800',
    color: ON_PRIMARY,
    marginBottom: 8,
    marginTop: 18,
    letterSpacing: 0.2,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    borderRadius: 16,
    paddingHorizontal: 16,
    height: 58,
    backgroundColor: PRIMARY_SOFT,
  },
  inputWrapperFocused: {
    borderColor: PRIMARY,
    backgroundColor: '#FFFFFF',
  },
  inputWrapperError: {
    borderColor: ERROR,
    backgroundColor: ERROR_BG,
  },
  readOnlyEmpty: {
    backgroundColor: '#F6F3EA',
    borderColor: '#EFE9D6',
  },
  readOnlyFilled: {
    backgroundColor: PRIMARY_LIGHT,
    borderColor: PRIMARY,
  },
  input: {
    flex: 1,
    marginLeft: 12,
    fontSize: 16,
    color: ON_PRIMARY,
    fontWeight: '700',
    paddingVertical: 0,
  },
  selectText: {
    lineHeight: 22,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 7,
    marginLeft: 4,
  },
  errorText: {
    fontSize: 13,
    color: ERROR,
    fontWeight: '700',
    marginLeft: 5,
    flexShrink: 1,
  },

  /* District chips */
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 10,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    marginRight: 8,
    marginBottom: 8,
  },
  chipActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  chipText: {
    fontSize: 14,
    fontWeight: '700',
    color: PRIMARY_TEXT,
  },
  chipTextActive: {
    color: ON_PRIMARY,
    fontWeight: '900',
  },

  /* Notice boxes */
  noticeBoxError: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: ERROR_BG,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    borderRadius: 14,
    padding: 12,
    marginTop: 16,
  },
  noticeTextError: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '700',
    color: ERROR,
    lineHeight: 20,
  },
  noticeBoxOk: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF3',
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    padding: 12,
    marginTop: 16,
  },
  noticeTextOk: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    fontWeight: '800',
    color: GREEN,
  },
  cancelWrapper: {
    alignSelf: 'center',
    marginTop: 22,
    padding: 6,
  },
  cancelText: {
    fontSize: 15,
    color: PRIMARY_TEXT,
    fontWeight: '900',
    textDecorationLine: 'underline',
  },

  /* Menu */
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  menuItemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: PRIMARY_BORDER,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: PRIMARY_LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  menuText: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '800',
    color: ON_PRIMARY,
  },

  /* Logout button */
  logoutButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 56,
    borderRadius: 18,
    backgroundColor: ERROR_BG,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    marginTop: 28,
  },
  logoutText: {
    color: ERROR,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginLeft: 10,
  },

  /* Not logged in */
  emptyBox: {
    alignItems: 'center',
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    borderRadius: 18,
    paddingVertical: 28,
    paddingHorizontal: 20,
    marginTop: 26,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginTop: 12,
  },
  emptySub: {
    fontSize: 14,
    fontWeight: '600',
    color: '#555555',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
  },
  primaryButton: {
    flexDirection: 'row',
    backgroundColor: PRIMARY,
    borderRadius: 18,
    height: 58,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 28,
    shadowColor: PRIMARY,
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  primaryButtonText: {
    color: ON_PRIMARY,
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginRight: 12,
  },
  arrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: ON_PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  signupWrapper: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 26,
  },
  signupText: {
    fontSize: 15,
    color: '#555555',
    fontWeight: '600',
  },
  signupLink: {
    fontSize: 15,
    color: PRIMARY_TEXT,
    fontWeight: '900',
    textDecorationLine: 'underline',
  },

  /* ===== Change password popup ===== */
  pwOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  pwCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 22,
    maxHeight: '88%',
    elevation: 12,
  },
  pwHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pwTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: ON_PRIMARY,
  },
  pwButton: {
    height: 54,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  pwButtonText: {
    color: ON_PRIMARY,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.8,
  },

  /* ===== Popups ===== */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 22,
    paddingTop: 58,
    paddingBottom: 22,
    alignItems: 'center',
    elevation: 12,
  },
  modalIconCircle: {
    position: 'absolute',
    top: -42,
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
  },
  modalTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginBottom: 8,
  },
  modalMessage: {
    fontSize: 15,
    color: '#555555',
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 22,
  },
  modalButton: {
    width: '100%',
    height: 50,
    borderRadius: 10,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalButtonText: {
    fontSize: 17,
    fontWeight: '900',
    color: ON_PRIMARY,
    letterSpacing: 0.8,
  },
  modalBtnRow: {
    flexDirection: 'row',
    width: '100%',
  },
  modalBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBtnCancel: {
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    marginRight: 10,
  },
  modalBtnCancelText: {
    color: PRIMARY_TEXT,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  modalBtnOk: {
    backgroundColor: PRIMARY,
  },
  modalBtnOkText: {
    color: ON_PRIMARY,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
})

export default Profile