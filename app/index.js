import React, { useState, useEffect, useRef } from 'react'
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
  Animated,
  ActivityIndicator,
  Modal,
} from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import AsyncStorage from '@react-native-async-storage/async-storage'

// ===== THEME COLORS (same as Home page) =====
const PRIMARY = '#F8CB46'        // main yellow
const PRIMARY_SOFT = '#FFF8DC'   // very light yellow bg
const PRIMARY_BORDER = '#FFE9A3' // light yellow border
const ON_PRIMARY = '#1A1A1A'     // yellow ke upar text/icon
const ON_PRIMARY_SUB = '#5A4300' // yellow ke upar subtitle (dark brown)
const PRIMARY_TEXT = '#7A5A00'   // light yellow bg pe text
const GREEN = '#1B8E3D'          // success tick
const ERROR = '#DC2626'
const ERROR_BG = '#FEF2F2'

// ===== API / STORAGE CONFIG =====
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')
const LOGIN_API = `${BASE_URL}/api/login.php`
// Checkout page bhi isi key se user_id padhta hai
const USER_KEY = 'user'

const Login = () => {
  const router = useRouter()

  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [focused, setFocused] = useState(null) // 'phone' | 'password' | null
  const [errors, setErrors] = useState({ phone: '', password: '' })

  // API states
  const [loading, setLoading] = useState(false)
  const [apiError, setApiError] = useState('')
  const [successVisible, setSuccessVisible] = useState(false)

  // Input refs (phone -> password manually focus karne ke liye)
  const passwordRef = useRef(null)

  // Entrance animation (sirf header pe, form pe nahi - taaki keyboard/focus na bigde)
  const fade = useRef(new Animated.Value(0)).current

  // Tabs (Home) ko pehle se load kar lo, taaki login pe turant khule
  useEffect(() => {
    router.prefetch('/home')

    Animated.timing(fade, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start()
  }, [])

  const validate = () => {
    const newErrors = { phone: '', password: '' }
    let isValid = true

    if (!phone.trim()) {
      newErrors.phone = 'Phone number is required'
      isValid = false
    } else if (phone.trim().length !== 10) {
      newErrors.phone = 'Enter a valid 10-digit phone number'
      isValid = false
    }

    if (!password.trim()) {
      newErrors.password = 'Password is required'
      isValid = false
    }

    setErrors(newErrors)
    return isValid
  }

  const handleLogin = async () => {
    if (loading) return
    if (!validate()) return

    Keyboard.dismiss()
    setApiError('')

    try {
      setLoading(true)
      const res = await fetch(LOGIN_API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          phone: phone.trim(),
          password: password,
        }),
      })
      const json = await res.json()

      if (json?.success && json.user) {
        // user data AsyncStorage me save
        await AsyncStorage.setItem(USER_KEY, JSON.stringify(json.user))
        setSuccessVisible(true)
      } else {
        setApiError(json?.message || 'Login failed. Please try again.')
      }
    } catch (e) {
      setApiError('Network or server error. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Done / X dabane par Home tab pe, back dabane par login pe wapas nahi aayega
  const handleDone = () => {
    setSuccessVisible(false)
    router.replace('/home')
  }

  const fieldStyle = (name) => [
    styles.inputWrapper,
    focused === name && styles.inputWrapperFocused,
    errors[name] ? styles.inputWrapperError : null,
  ]

  const iconColor = (name) =>
    errors[name] ? ERROR : focused === name ? ON_PRIMARY : PRIMARY_TEXT

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior="padding"
    >
      {/* Yellow header hai, isliye dark-content */}
      <StatusBar barStyle="dark-content" backgroundColor={PRIMARY} />

      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        {/* ===== Hero (yellow) ===== */}
        <View style={styles.hero}>
          <View style={styles.circleLarge} />
          <View style={styles.circleSmall} />

          <Animated.View style={[styles.heroContent, { opacity: fade }]}>
            <View style={styles.logoOuter}>
              <View style={styles.logoCircle}>
                <Text style={styles.logoText}>A</Text>
              </View>
            </View>
            <Text style={styles.title}>Welcome Back</Text>
            <Text style={styles.subtitle}>Login to continue shopping</Text>
          </Animated.View>
        </View>

        {/* ===== White Sheet (plain View, no animation/transform) ===== */}
        <View style={styles.sheet}>
          {/* Phone */}
          <Text style={styles.label}>Phone Number</Text>
          <View style={fieldStyle('phone')}>
            <Ionicons name="call-outline" size={20} color={iconColor('phone')} />
            <Text style={styles.prefix}>+91</Text>
            <View style={styles.vDivider} />
            <TextInput
              style={styles.input}
              autoComplete="off"
              importantForAutofill="no"
              textContentType="none"
              autoCorrect={false}
              placeholder="Enter phone number"
              placeholderTextColor="#A8A08A"
              keyboardType="phone-pad"
              maxLength={10}
              value={phone}
              onFocus={() => setFocused('phone')}
              onBlur={() => setFocused(null)}
              onChangeText={(text) => {
                setPhone(text.replace(/[^0-9]/g, ''))
                if (errors.phone) setErrors((e) => ({ ...e, phone: '' }))
                if (apiError) setApiError('')
              }}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
            {phone.length === 10 && !errors.phone ? (
              <Ionicons name="checkmark-circle" size={20} color={GREEN} />
            ) : null}
          </View>
          {errors.phone ? (
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle" size={15} color={ERROR} />
              <Text style={styles.errorText}>{errors.phone}</Text>
            </View>
          ) : null}

          {/* Password */}
          <Text style={styles.label}>Password</Text>
          <View style={fieldStyle('password')}>
            <Ionicons
              name="lock-closed-outline"
              size={20}
              color={iconColor('password')}
            />
            <TextInput
              ref={passwordRef}
              style={[styles.input, styles.inputNoPrefix]}
              autoComplete="off"
              importantForAutofill="no"
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Enter password"
              placeholderTextColor="#A8A08A"
              secureTextEntry={!showPassword}
              value={password}
              onFocus={() => setFocused('password')}
              onBlur={() => setFocused(null)}
              onChangeText={(text) => {
                setPassword(text)
                if (errors.password) setErrors((e) => ({ ...e, password: '' }))
                if (apiError) setApiError('')
              }}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />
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
          </View>
          {errors.password ? (
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle" size={15} color={ERROR} />
              <Text style={styles.errorText}>{errors.password}</Text>
            </View>
          ) : null}

          {/* API error (wrong password / network etc.) */}
          {apiError ? (
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle" size={15} color={ERROR} />
              <Text style={styles.errorText}>{apiError}</Text>
            </View>
          ) : null}

          <TouchableOpacity style={styles.forgotWrapper}>
            <Text style={styles.forgotText}>Forgot Password?</Text>
          </TouchableOpacity>

          {/* Login button */}
          <TouchableOpacity
            style={[styles.loginButton, loading && { opacity: 0.75 }]}
            onPress={handleLogin}
            activeOpacity={0.88}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator size="small" color={ON_PRIMARY} />
            ) : (
              <>
                <Text style={styles.loginButtonText}>LOGIN</Text>
                <View style={styles.arrowCircle}>
                  <Ionicons name="arrow-forward" size={18} color={PRIMARY} />
                </View>
              </>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.dividerWrapper}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.divider} />
          </View>

          {/* Sign up */}
          <View style={styles.signupWrapper}>
            <Text style={styles.signupText}>Don't have an account? </Text>
            <TouchableOpacity onPress={() => router.push('/signup')}>
              <Text style={styles.signupLink}>Sign Up</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* ===== SUCCESS ALERT ===== */}
      <Modal
        visible={successVisible}
        transparent
        animationType="fade"
        onRequestClose={handleDone}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.alertCard}>
            {/* Close (X) */}
            <TouchableOpacity style={styles.alertClose} onPress={handleDone} hitSlop={12}>
              <Ionicons name="close" size={22} color="#8A8A8A" />
            </TouchableOpacity>

            {/* Green tick with soft ring + small dots */}
            <View style={styles.badgeArea}>
              <View style={[styles.alertDot, { width: 8, height: 8, left: 22, top: 38 }]} />
              <View style={[styles.alertDot, { width: 5, height: 5, left: 10, top: 62 }]} />
              <View style={[styles.alertDot, { width: 6, height: 6, right: 14, top: 28 }]} />
              <View style={[styles.alertDot, { width: 4, height: 4, right: 30, top: 70 }]} />

              <View style={styles.ringOuter}>
                <View style={styles.ringInner}>
                  <Ionicons name="checkmark" size={46} color="#FFFFFF" />
                </View>
              </View>
            </View>

            <Text style={styles.alertTitle}>Success!</Text>
            <Text style={styles.alertMsg}>
              Your action was completed{'\n'}successfully.
            </Text>

            {/* Done button */}
            <TouchableOpacity activeOpacity={0.85} onPress={handleDone} style={styles.doneWrap}>
              <LinearGradient
                colors={['#F8CB46', '#F8CB46']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.doneBtn}
              >
                <Text style={styles.doneText}>Done</Text>
              </LinearGradient>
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
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 36 : 70,
    paddingBottom: 64,
    paddingHorizontal: 26,
    backgroundColor: PRIMARY,
    overflow: 'hidden',
  },
  circleLarge: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: '#FFFFFF',
    opacity: 0.22,
    top: -90,
    right: -80,
  },
  circleSmall: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: ON_PRIMARY_SUB,
    opacity: 0.12,
    bottom: -30,
    left: -40,
  },
  heroContent: {
    alignItems: 'flex-start',
  },
  logoOuter: {
    padding: 6,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.4)',
    marginBottom: 22,
  },
  logoCircle: {
    width: 62,
    height: 62,
    borderRadius: 24,
    backgroundColor: ON_PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: {
    color: PRIMARY,
    fontSize: 32,
    fontWeight: '900',
  },
  title: {
    fontSize: 32,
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
    paddingTop: 14,
    paddingBottom: 50,
  },
  label: {
    fontSize: 15,
    fontWeight: '800',
    color: ON_PRIMARY,
    marginBottom: 8,
    marginTop: 20,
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
  // Focus pe sirf border/bg badalta hai (elevation/shadow nahi, taaki layout stable rahe)
  inputWrapperFocused: {
    borderColor: PRIMARY,
    backgroundColor: '#FFFFFF',
  },
  inputWrapperError: {
    borderColor: ERROR,
    backgroundColor: ERROR_BG,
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
    fontSize: 16.5,
    color: ON_PRIMARY,
    fontWeight: '700',
    paddingVertical: 0,
  },
  inputNoPrefix: {
    marginLeft: 12,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 7,
    marginLeft: 4,
  },
  errorText: {
    fontSize: 13.5,
    color: ERROR,
    fontWeight: '700',
    marginLeft: 5,
  },
  forgotWrapper: {
    alignSelf: 'flex-end',
    marginTop: 14,
  },
  forgotText: {
    fontSize: 14.5,
    color: PRIMARY_TEXT,
    fontWeight: '800',
  },
  loginButton: {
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
  loginButtonText: {
    color: ON_PRIMARY,
    fontSize: 18,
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
  dividerWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 28,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: PRIMARY_BORDER,
  },
  dividerText: {
    marginHorizontal: 14,
    color: PRIMARY_TEXT,
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 1,
  },
  signupWrapper: {
    flexDirection: 'row',
    justifyContent: 'center',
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

  /* ===== Success alert ===== */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  alertCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingTop: 22,
    paddingBottom: 22,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  alertClose: {
    position: 'absolute',
    top: 12,
    right: 14,
    zIndex: 5,
  },
  badgeArea: {
    width: 200,
    height: 130,
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertDot: {
    position: 'absolute',
    borderRadius: 10,
    backgroundColor: '#CDEFD6',
  },
  ringOuter: {
    width: 104,
    height: 104,
    borderRadius: 52,
    backgroundColor: '#DDF3E3',
    justifyContent: 'center',
    alignItems: 'center',
  },
  ringInner: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: '#22B24C',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#FFE9A3',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  alertTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F1B3D',
    marginTop: 4,
  },
  alertMsg: {
    fontSize: 14,
    fontWeight: '500',
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 10,
  },
  doneWrap: {
    width: '100%',
    marginTop: 22,
  },
  doneBtn: {
    height: 46,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  doneText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
})

export default Login