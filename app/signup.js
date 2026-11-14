import React, { useState, useRef } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  Keyboard,
  ActivityIndicator,
  Modal,
} from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'

// ===== API / STORAGE CONFIG (Login wale jaisa) =====
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')
const REGISTER_API = `${BASE_URL}/api/register.php`
// Login aur Checkout bhi isi key se user padhte hain
const USER_KEY = 'user'

// ===== THEME COLORS (same as Home / Login) =====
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

// Sirf in PIN codes pe delivery available hai
const SERVICEABLE_PINS = ['221705', '221706']

/* ================================================================
   Field / ReadOnlyField components - Signup ke BAHAR defined hain
   (zaroori hai). Andar define karne par har key press pe remount
   hota hai aur keyboard band ho jaata hai.
   ================================================================ */
const Field = ({
  label,
  icon,
  error,
  prefix,
  right,
  inputRef,
  style,
  ...inputProps
}) => {
  const [focused, setFocused] = useState(false)

  const iconColor = error ? ERROR : focused ? ON_PRIMARY : PRIMARY_TEXT

  return (
    <View style={style}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputWrapper,
          focused && styles.inputWrapperFocused,
          error ? styles.inputWrapperError : null,
        ]}
      >
        <Ionicons name={icon} size={20} color={iconColor} />
        {prefix ? (
          <>
            <Text style={styles.prefix}>{prefix}</Text>
            <View style={styles.vDivider} />
          </>
        ) : null}
        <TextInput
          ref={inputRef}
          style={[styles.input, !prefix && styles.inputNoPrefix]}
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

// Auto-filled (edit na hone wala) field
const ReadOnlyField = ({ label, icon, value, placeholder, style }) => (
  <View style={style}>
    <Text style={styles.label}>{label}</Text>
    <View
      style={[styles.inputWrapper, value ? styles.readOnlyFilled : styles.readOnlyEmpty]}
    >
      <Ionicons name={icon} size={20} color={PRIMARY_TEXT} />
      <Text
        style={[
          styles.input,
          styles.inputNoPrefix,
          styles.selectText,
          !value && { color: '#A8A08A' },
        ]}
        numberOfLines={1}
      >
        {value || placeholder}
      </Text>
      <Ionicons
        name={value ? 'checkmark-circle' : 'lock-closed-outline'}
        size={20}
        color={value ? GREEN : '#B8AE94'}
      />
    </View>
  </View>
)

const Signup = () => {
  const router = useRouter()

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    email: '',
    password: '',
    pincode: '',
    state: '',
    city: '',
  })
  const [errors, setErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)

  // Register API state
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState('')
  const [showSuccess, setShowSuccess] = useState(false)

  // PIN lookup
  // 'idle' | 'loading' | 'ok' | 'unavailable' | 'notfound' | 'error'
  const [pinStatus, setPinStatus] = useState('idle')
  const [districts, setDistricts] = useState([])
  const reqId = useRef(0) // purane (stale) response ignore karne ke liye

  const lastNameRef = useRef(null)
  const phoneRef = useRef(null)
  const emailRef = useRef(null)
  const passwordRef = useRef(null)
  const pincodeRef = useRef(null)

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
      if (id !== reqId.current) return // user ne pin badal diya

      // API array return karti hai: [ { Status, PostOffice: [...] } ]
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

    // Pehle ka sab reset
    reqId.current++
    setDistricts([])
    setForm((f) => ({ ...f, pincode: pin, state: '', city: '' }))
    if (errors.pincode) setErrors((e) => ({ ...e, pincode: '' }))
    if (apiError) setApiError('')

    if (pin.length < 6) {
      setPinStatus('idle')
      return
    }

    // 6 digit poore ho gaye
    if (SERVICEABLE_PINS.includes(pin)) {
      Keyboard.dismiss()
      lookupPin(pin)
    } else {
      // API call nahi, seedha "not available"
      setPinStatus('unavailable')
    }
  }

  // PIN ke neeche dikhne wala error / status message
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

    if (!form.firstName.trim()) e.firstName = 'First name is required'
    else if (form.firstName.trim().length < 2) e.firstName = 'Enter a valid name'

    if (!form.lastName.trim()) e.lastName = 'Last name is required'

    if (!form.phone.trim()) e.phone = 'Phone number is required'
    else if (form.phone.trim().length !== 10)
      e.phone = 'Enter a valid 10-digit phone number'

    if (!form.email.trim()) e.email = 'Email is required'
    else if (!/^\S+@\S+\.\S+$/.test(form.email.trim()))
      e.email = 'Enter a valid email address'

    if (!form.password.trim()) e.password = 'Password is required'
    else if (form.password.length < 6)
      e.password = 'Password must be at least 6 characters'

    if (!form.pincode.trim()) e.pincode = 'PIN code is required'
    else if (form.pincode.length !== 6) e.pincode = 'Enter a valid 6-digit PIN'
    else if (pinStatus === 'loading') e.pincode = 'Fetching details, please wait'
    else if (pinStatus !== 'ok') {
      // unavailable / notfound / error ka message pinMessage() se hi dikhega
      e.pincode = pinMessage() || 'Enter a valid PIN code'
    }

    setErrors(e)
    return Object.keys(e).length === 0
  }

  /* ---------- Register API ---------- */
  const handleSignup = async () => {
    if (submitting) return
    if (!validate()) return

    Keyboard.dismiss()
    setApiError('')
    setSubmitting(true)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 15000)

    try {
      const res = await fetch(REGISTER_API, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          first_name: form.firstName.trim(),
          last_name: form.lastName.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          password: form.password,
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

      if (res.ok && json?.success && json.user) {
        // Login ki tarah user data AsyncStorage me save (auto-login)
        await AsyncStorage.setItem(USER_KEY, JSON.stringify(json.user))
        setShowSuccess(true)
      } else {
        setApiError(
          json?.message || 'Registration failed. Please try again.'
        )
      }
    } catch (err) {
      if (err?.name === 'AbortError') {
        setApiError('Request timed out. Please try again.')
      } else {
        setApiError('Network error. Check your internet and try again.')
      }
    } finally {
      clearTimeout(timer)
      setSubmitting(false)
    }
  }

  const handleSuccessOk = () => {
    setShowSuccess(false)
    router.replace('/home')
  }

  const pinMsg = pinMessage()

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <StatusBar barStyle="dark-content" backgroundColor={PRIMARY} />

      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        {/* ===== Hero ===== */}
        <View style={styles.hero}>
          <View style={styles.circleLarge} />
          <View style={styles.circleSmall} />

          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            activeOpacity={0.85}
          >
            <Ionicons name="arrow-back" size={22} color={PRIMARY} />
          </TouchableOpacity>

          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.subtitle}>Sign up to start shopping</Text>
        </View>

        {/* ===== White Sheet ===== */}
        <View style={styles.sheet}>
          <Field
            label="First Name"
            icon="person-outline"
            placeholder="Enter your first name"
            value={form.firstName}
            onChangeText={(t) => setField('firstName', t)}
            error={errors.firstName}
            autoCapitalize="words"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => lastNameRef.current?.focus()}
          />

          <Field
            label="Last Name"
            icon="person-outline"
            inputRef={lastNameRef}
            placeholder="Enter your last name"
            value={form.lastName}
            onChangeText={(t) => setField('lastName', t)}
            error={errors.lastName}
            autoCapitalize="words"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => phoneRef.current?.focus()}
          />

          <Field
            label="Phone Number"
            icon="call-outline"
            prefix="+91"
            inputRef={phoneRef}
            placeholder="Enter phone number"
            value={form.phone}
            onChangeText={(t) => setField('phone', t.replace(/[^0-9]/g, ''))}
            error={errors.phone}
            keyboardType="phone-pad"
            maxLength={10}
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => emailRef.current?.focus()}
            right={
              form.phone.length === 10 && !errors.phone ? (
                <Ionicons name="checkmark-circle" size={20} color={GREEN} />
              ) : null
            }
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
            onSubmitEditing={() => passwordRef.current?.focus()}
          />

          <Field
            label="Password"
            icon="lock-closed-outline"
            inputRef={passwordRef}
            placeholder="Create password (min 6 characters)"
            value={form.password}
            onChangeText={(t) => setField('password', t)}
            error={errors.password}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() => pincodeRef.current?.focus()}
            right={
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={22}
                  color={PRIMARY_TEXT}
                />
              </TouchableOpacity>
            }
          />

          {/* PIN code (pehle PIN, phir State/City auto-fill) */}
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

          {/* State - sirf ek option (API se aaya hua), edit nahi hota */}
          <ReadOnlyField
            label="State"
            icon="map-outline"
            value={form.state}
            placeholder="Auto-filled from PIN code"
          />

          {/* City = District (API se) */}
          <ReadOnlyField
            label="City / District"
            icon="business-outline"
            value={form.city}
            placeholder="Auto-filled from PIN code"
          />

          {/* Agar ek PIN pe 1 se zyada district aaye to choose karne ke chips */}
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
                Delivery is not available in this pin code. We currently deliver
                only in {SERVICEABLE_PINS.join(' & ')}.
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

          {/* Signup button */}
          <TouchableOpacity
            style={[styles.signupButton, submitting && styles.signupButtonDisabled]}
            onPress={handleSignup}
            activeOpacity={0.88}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator size="small" color={ON_PRIMARY} />
            ) : (
              <>
                <Text style={styles.signupButtonText}>CREATE ACCOUNT</Text>
                <View style={styles.arrowCircle}>
                  <Ionicons name="arrow-forward" size={18} color={PRIMARY} />
                </View>
              </>
            )}
          </TouchableOpacity>

          {/* Back to login */}
          <View style={styles.loginWrapper}>
            <Text style={styles.loginText}>Already have an account? </Text>
            <TouchableOpacity onPress={() => router.back()}>
              <Text style={styles.loginLink}>Login</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* ===== Success Popup ===== */}
      <Modal
        visible={showSuccess}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={handleSuccessOk}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <Ionicons name="checkmark" size={46} color={ON_PRIMARY} />
            </View>

            <Text style={styles.modalTitle}>Success</Text>
            <Text style={styles.modalMessage}>
              Your account has been created successfully. Welcome aboard!
            </Text>

            <TouchableOpacity
              style={styles.modalButton}
              onPress={handleSuccessOk}
              activeOpacity={0.88}
            >
              <Text style={styles.modalButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  // Neeche ka area hamesha white rahe (yellow sirf hero me hai)
  flex: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  container: {
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
  },

  /* ===== Hero ===== */
  hero: {
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 20 : 60,
    paddingBottom: 56,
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
    marginBottom: 20,
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: ON_PRIMARY,
    letterSpacing: 0.2,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 16,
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
    paddingHorizontal: 26,
    paddingTop: 10,
    paddingBottom: 50,
  },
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
  prefix: {
    marginLeft: 10,
    fontSize: 16,
    fontWeight: '800',
    color: ON_PRIMARY,
  },
  vDivider: {
    width: 1.5,
    height: 22,
    backgroundColor: PRIMARY_BORDER,
    marginHorizontal: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: ON_PRIMARY,
    fontWeight: '700',
    paddingVertical: 0,
  },
  inputNoPrefix: {
    marginLeft: 12,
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

  /* Delivery / error notice boxes */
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

  signupButton: {
    flexDirection: 'row',
    backgroundColor: PRIMARY,
    borderRadius: 18,
    height: 58,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 30,
    shadowColor: PRIMARY,
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  signupButtonDisabled: {
    opacity: 0.7,
  },
  signupButtonText: {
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
  loginWrapper: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 26,
  },
  loginText: {
    fontSize: 15,
    color: '#555555',
    fontWeight: '600',
  },
  loginLink: {
    fontSize: 15,
    color: PRIMARY_TEXT,
    fontWeight: '900',
    textDecorationLine: 'underline',
  },

  /* ===== Success popup ===== */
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
    borderRadius: 10,
    paddingHorizontal: 24,
    paddingTop: 62,
    paddingBottom: 26,
    alignItems: 'center',
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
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
    fontSize: 28,
    fontWeight: '800',
    color: ON_PRIMARY,
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  modalMessage: {
    fontSize: 15,
    color: '#555555',
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  modalButton: {
    width: '100%',
    height: 50,
    borderRadius: 6,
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
})

export default Signup