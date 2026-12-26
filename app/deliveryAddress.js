import React, { useEffect, useRef, useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ScrollView,
  Platform,
  ActivityIndicator,
  Alert,
  Keyboard,
  BackHandler,
} from 'react-native'
import { useFocusEffect, useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { currentUser, loadAddressesFor, saveAddresses } from '../lib/customer'
import AsyncStorage from '@react-native-async-storage/async-storage'

// ===== THEME COLORS =====
const PRIMARY = '#F8CB46'
const PRIMARY_LIGHT = '#FFF1BF'
const PRIMARY_SOFT = '#FFF8DC'
const PRIMARY_BORDER = '#FFE9A3'
const ON_PRIMARY = '#1A1A1A'
const ON_PRIMARY_SUB = '#5A4300'
const PRIMARY_TEXT = '#7A5A00'
const PAGE_BG = '#FFFCF2'
const GREEN = '#1B8E3D'
const GREEN_BG = '#ECFDF3'
const ERROR = '#DC2626'
const ERROR_BG = '#FEF2F2'

// ===== CONFIG =====

const USER_KEY = 'user'
const PINCODE_API = 'https://api.postalpincode.in/pincode/'
const ALLOWED_PINS = ['221705', '221706']
const FALLBACK_CITY = 'Mau'
const FALLBACK_STATE = 'Uttar Pradesh'
const MAX_ADDRESSES = 5

const LABELS = [
  { key: 'Home', icon: 'home-outline' },
  { key: 'Work', icon: 'briefcase-outline' },
  { key: 'Other', icon: 'location-outline' },
]

const labelIcon = (label) => LABELS.find((l) => l.key === label)?.icon || 'location-outline'

const EMPTY_FORM = {
  label: 'Home',
  name: '',
  phone: '',
  email: '',
  address: '',
  pincode: '',
  city: '',
  state: '',
  makeDefault: false,
}

/* ---------- Helpers ---------- */
const digitsOnly = (s) => String(s || '').replace(/\D/g, '')

const validate = (f) => {
  const e = {}
  if (f.name.trim().length < 2) e.name = 'Enter your full name'
  if (!/^[6-9]\d{9}$/.test(f.phone)) e.phone = 'Enter a valid 10 digit mobile number'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = 'Enter a valid email'
  if (f.address.trim().length < 8) e.address = 'Enter your full address (house no, area, landmark)'
  if (!ALLOWED_PINS.includes(f.pincode)) e.pincode = 'Delivery is available only in 221705 & 221706'
  if (!f.city || !f.state) e.pincode = e.pincode || 'City / State not found for this pincode'
  return e
}

/* ================================================================
   Components - sab component ke BAHAR
   ================================================================ */
const Field = ({
  label,
  icon,
  value,
  onChangeText,
  error,
  placeholder,
  keyboardType,
  maxLength,
  multiline,
  locked,
  right,
  autoCapitalize,
}) => (
  <View style={styles.fieldWrap}>
    <Text style={styles.label}>{label}</Text>
    <View
      style={[
        styles.inputBox,
        multiline && styles.inputBoxMulti,
        locked && styles.inputLocked,
        !!error && styles.inputError,
      ]}
    >
      <Ionicons
        name={icon}
        size={19}
        color={error ? ERROR : PRIMARY_TEXT}
        style={multiline ? { marginTop: 14 } : null}
      />
      <TextInput
        style={[styles.input, multiline && styles.inputMulti]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#B5A878"
        keyboardType={keyboardType}
        maxLength={maxLength}
        multiline={multiline}
        editable={!locked}
        autoCapitalize={autoCapitalize}
        textAlignVertical={multiline ? 'top' : 'center'}
        scrollEnabled={multiline ? false : undefined}
      />
      {right}
    </View>
    {error ? <Text style={styles.errorText}>{error}</Text> : null}
  </View>
)

const InfoLine = ({ icon, text }) =>
  text ? (
    <View style={styles.infoLine}>
      <Ionicons name={icon} size={15} color={PRIMARY_TEXT} />
      <Text style={styles.infoLineText}>{text}</Text>
    </View>
  ) : null

const AddressCard = ({ item, onEdit, onDelete, onMakeDefault, selected, onSelect }) => (
  <View style={[styles.addrCard, (onSelect ? selected : item.isDefault) && styles.addrCardDefault]}>
    <TouchableOpacity
      disabled={!onSelect}
      accessibilityRole={onSelect ? 'radio' : undefined}
      accessibilityState={onSelect ? { checked: selected } : undefined}
      onPress={() => onSelect(item.id)}
    >
    <View style={styles.addrTop}>
      {onSelect && (
        <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22}
          color={selected ? PRIMARY_TEXT : '#908775'} style={{ marginRight: 8 }} />
      )}
      <View style={styles.labelPill}>
        <Ionicons name={labelIcon(item.label)} size={14} color={ON_PRIMARY} />
        <Text style={styles.labelPillText}>{item.label || 'Other'}</Text>
      </View>
      <View style={{ flex: 1 }} />
      {item.isDefault ? (
        <View style={styles.defaultTag}>
          <Ionicons name="checkmark-circle" size={13} color={GREEN} />
          <Text style={styles.defaultTagText}>Default</Text>
        </View>
      ) : null}
    </View>

    <Text style={styles.addrName}>{item.name}</Text>

    <InfoLine icon="call-outline" text={`+91 ${item.phone}`} />
    <InfoLine icon="mail-outline" text={item.email} />
    <InfoLine icon="home-outline" text={item.address} />
    <InfoLine
      icon="map-outline"
      text={`${item.city}, ${item.state} - ${item.pincode}`}
    />

    </TouchableOpacity>

    <View style={styles.addrActions}>
      {!item.isDefault ? (
        <TouchableOpacity
          style={styles.linkBtn}
          onPress={() => onMakeDefault(item.id)}
          activeOpacity={0.8}
        >
          <Ionicons name="star-outline" size={16} color={PRIMARY_TEXT} />
          <Text style={styles.linkBtnText}>Set default</Text>
        </TouchableOpacity>
      ) : (
        <View style={{ flex: 1 }} />
      )}

      <TouchableOpacity
        style={[styles.smallBtn, styles.smallEdit]}
        onPress={() => onEdit(item)}
        activeOpacity={0.85}
      >
        <Ionicons name="create-outline" size={16} color={ON_PRIMARY} />
        <Text style={styles.smallEditText}>Edit</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.smallBtn, styles.smallDelete]}
        onPress={() => onDelete(item)}
        activeOpacity={0.85}
      >
        <Ionicons name="trash-outline" size={16} color={ERROR} />
      </TouchableOpacity>
    </View>
  </View>
)

/* ================================================================
   Screen
   ================================================================ */
const DeliveryAddress = ({ onContinue, onExit, initialId } = {}) => {
  const insets = useSafeAreaInsets()
  const [chosenId, setChosenId] = useState(initialId)
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [addresses, setAddresses] = useState([])
  const chosen = addresses.find(a => a.id === chosenId) ||
    addresses.find(a => a.isDefault) || addresses[0]
  const [mode, setMode] = useState('list') // 'list' | 'form'
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [errors, setErrors] = useState({})
  const [pinStatus, setPinStatus] = useState('idle') // idle | checking | ok | bad
  const [kbHeight, setKbHeight] = useState(0)
  const latestPin = useRef('')

  /* ---------- Keyboard height track ---------- */
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'

    const showSub = Keyboard.addListener(showEvt, (e) =>
      setKbHeight(e?.endCoordinates?.height || 0)
    )
    const hideSub = Keyboard.addListener(hideEvt, () => setKbHeight(0))

    return () => {
      showSub.remove()
      hideSub.remove()
    }
  }, [])

  /* ---------- Storage ---------- */
  const persist = saveAddresses

  const prefillFromUser = async () => {
    try {
      const u = await AsyncStorage.getItem(USER_KEY)
      const user = u ? JSON.parse(u) : null
      if (user) {
        setForm((f) => ({
          ...f,
          name: user.name || user.full_name || '',
          phone: digitsOnly(user.phone || user.mobile || '').slice(-10),
          email: user.email || '',
        }))
      }
    } catch (e) {}
  }

  useEffect(() => {
    const init = async () => {
      let list = []
      try {
        list = await loadAddressesFor(await currentUser())
      } catch (e) {
        list = []
      }

      setAddresses(list)
      if (list.length === 0) {
        await prefillFromUser()
        setMode('form')
      } else {
        setMode('list')
      }
      setLoading(false)
    }
    init()
  }, [])

  /* ---------- Form helpers ---------- */
  const setField = (key) => (val) => {
    setForm((f) => ({ ...f, [key]: val }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const openAdd = async () => {
    if (addresses.length >= MAX_ADDRESSES) {
      Alert.alert('Limit reached', `You can save up to ${MAX_ADDRESSES} addresses.`)
      return
    }
    setEditingId(null)
    setErrors({})
    setPinStatus('idle')
    setForm({ ...EMPTY_FORM, makeDefault: addresses.length === 0 })
    await prefillFromUser()
    setMode('form')
  }

  const openEdit = (item) => {
    setEditingId(item.id)
    setErrors({})
    setPinStatus('ok')
    setForm({ ...EMPTY_FORM, ...item, makeDefault: !!item.isDefault })
    setMode('form')
  }

  const closeForm = () => {
    Keyboard.dismiss()
    setErrors({})
    setEditingId(null)
    setMode('list')
  }

  const onBack = React.useCallback(() => {
    if (saving) return
    if (mode === 'form' && addresses.length > 0) closeForm()
    else if (onExit) onExit()
    else router.back()
  }, [saving, mode, addresses.length, onExit, router])

  useFocusEffect(React.useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack()
      return true
    })
    return () => sub.remove()
  }, [onBack]))

  /* ---------- Pincode -> city/state ---------- */
  const onPincodeChange = async (text) => {
    const pin = digitsOnly(text).slice(0, 6)
    latestPin.current = pin
    setErrors((e) => ({ ...e, pincode: undefined }))

    if (pin.length < 6) {
      setForm((f) => ({ ...f, pincode: pin, city: '', state: '' }))
      setPinStatus('idle')
      return
    }

    if (!ALLOWED_PINS.includes(pin)) {
      setForm((f) => ({ ...f, pincode: pin, city: '', state: '' }))
      setPinStatus('bad')
      return
    }

    setForm((f) => ({ ...f, pincode: pin, city: '', state: '' }))
    setPinStatus('checking')

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10000)
    let city = FALLBACK_CITY
    let state = FALLBACK_STATE

    try {
      const res = await fetch(`${PINCODE_API}${pin}`, { signal: controller.signal })
      const json = await res.json()
      const po = json?.[0]?.PostOffice?.[0]
      if (json?.[0]?.Status === 'Success' && po) {
        city = po.District || city
        state = po.State || state
      }
    } catch (e) {
      // fallback values
    } finally {
      clearTimeout(timer)
    }

    if (latestPin.current !== pin) return
    setForm((f) => ({ ...f, pincode: pin, city, state }))
    setPinStatus('ok')
  }

  /* ---------- Save (add / update) ---------- */
  const onSave = async () => {
    if (saving || pinStatus === 'checking') return
    Keyboard.dismiss()
    const e = validate(form)
    setErrors(e)
    if (Object.keys(e).length) return

    setSaving(true)
    try {
      const base = {
        label: form.label,
        name: form.name.trim(),
        phone: form.phone,
        email: form.email.trim(),
        address: form.address.trim(),
        pincode: form.pincode,
        city: form.city,
        state: form.state,
        updatedAt: new Date().toISOString(),
      }

      let list
      if (editingId) {
        list = addresses.map((a) =>
          a.id === editingId ? { ...a, ...base, isDefault: a.isDefault } : a
        )
      } else {
        list = [...addresses, { ...base, id: String(Date.now()), isDefault: false }]
      }

      // default decide
      const targetId = editingId || list[list.length - 1].id
      if (form.makeDefault || list.length === 1) {
        list = list.map((a) => ({ ...a, isDefault: a.id === targetId }))
      } else if (!list.some((a) => a.isDefault)) {
        list = list.map((a, i) => ({ ...a, isDefault: i === 0 }))
      }

      await persist(list)
      if (onContinue) {
        onContinue(list.find(a => a.id === targetId))
        return
      }
      setAddresses(list)
      setEditingId(null)
      setMode('list')
    } catch (err) {
      Alert.alert('Error', 'Could not save address. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  /* ---------- Default / Delete ---------- */
  const onMakeDefault = async (id) => {
    try {
      const list = addresses.map((a) => ({ ...a, isDefault: a.id === id }))
      await persist(list)
      setAddresses(list)
    } catch (e) {
      Alert.alert('Error', 'Could not update default address.')
    }
  }

  const onDelete = (item) => {
    Alert.alert('Delete address', `Remove "${item.label}" address of ${item.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            let list = addresses.filter((a) => a.id !== item.id)
            // default delete hua to pehla address default bana do
            if (list.length > 0 && !list.some((a) => a.isDefault)) {
              list = list.map((a, i) => ({ ...a, isDefault: i === 0 }))
            }
            await persist(list)
            setAddresses(list)
            if (list.length === 0) {
              setEditingId(null)
              setErrors({})
              setPinStatus('idle')
              setForm(EMPTY_FORM)
              await prefillFromUser()
              setMode('form')
            }
          } catch (e) {
            Alert.alert('Error', 'Could not delete address.')
          }
        },
      },
    ])
  }

  /* ---------- Pincode indicator ---------- */
  const pinRight =
    pinStatus === 'checking' ? (
      <ActivityIndicator size="small" color={PRIMARY_TEXT} />
    ) : pinStatus === 'ok' ? (
      <Ionicons name="checkmark-circle" size={22} color={GREEN} />
    ) : pinStatus === 'bad' ? (
      <Ionicons name="close-circle" size={22} color={ERROR} />
    ) : null

  const pinError =
    errors.pincode ||
    (pinStatus === 'bad' ? 'Delivery is available only in 221705 & 221706' : '')

  /* ---------- Render ---------- */
  return (
    <View style={styles.flex}>
      <StatusBar barStyle="dark-content" backgroundColor={PRIMARY} />

      {/* ===== Hero ===== */}
      <View style={styles.hero}>
        <View style={styles.circleLarge} />
        <View style={styles.circleSmall} />

        <TouchableOpacity style={styles.backBtn} onPress={onBack} activeOpacity={0.85}>
          <Ionicons name="arrow-back" size={22} color={PRIMARY} />
        </TouchableOpacity>

        <Text style={styles.title}>
          {mode === 'form'
            ? editingId
              ? 'Edit Address'
              : 'Add Address'
            : 'Delivery Address'}
        </Text>
        <Text style={styles.subtitle}>
          {mode === 'form'
            ? 'We deliver only in 221705 & 221706'
            : `${addresses.length} of ${MAX_ADDRESSES} addresses saved`}
        </Text>
      </View>

      {/* ===== Sheet ===== */}
      <View style={styles.sheet}>
        {loading ? (
          <View style={styles.loaderBox}>
            <ActivityIndicator size="large" color={PRIMARY} />
          </View>
        ) : (
          <ScrollView
            key={mode}
            style={{ flex: 1 }}
            contentContainerStyle={[styles.content, { paddingBottom: 60 + kbHeight }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="none"
            nestedScrollEnabled
          >
            {mode === 'list' ? (
              /* ===== LIST ===== */
              <>
                {addresses.map((item) => (
                  <AddressCard
                    key={item.id}
                    item={item}
                    onEdit={openEdit}
                    onDelete={onDelete}
                    onMakeDefault={onMakeDefault}
                    selected={chosen?.id === item.id}
                    onSelect={onContinue ? setChosenId : undefined}
                  />
                ))}

                <TouchableOpacity
                  style={[
                    styles.addBtn,
                    addresses.length >= MAX_ADDRESSES && { opacity: 0.5 },
                  ]}
                  onPress={openAdd}
                  activeOpacity={0.88}
                >
                  <Ionicons name="add-circle" size={22} color={ON_PRIMARY} />
                  <Text style={styles.addBtnText}>ADD NEW ADDRESS</Text>
                </TouchableOpacity>
              </>
            ) : (
              /* ===== FORM ===== */
              <View style={styles.formCard}>
                {/* Label chips */}
                <Text style={styles.label}>Save as</Text>
                <View style={styles.labelRow}>
                  {LABELS.map((l) => {
                    const active = form.label === l.key
                    return (
                      <TouchableOpacity
                        key={l.key}
                        style={[styles.labelChip, active && styles.labelChipActive]}
                        onPress={() => setField('label')(l.key)}
                        activeOpacity={0.85}
                      >
                        <Ionicons
                          name={l.icon}
                          size={16}
                          color={active ? ON_PRIMARY : PRIMARY_TEXT}
                        />
                        <Text
                          style={[styles.labelChipText, active && styles.labelChipTextActive]}
                        >
                          {l.key}
                        </Text>
                      </TouchableOpacity>
                    )
                  })}
                </View>

                <Field
                  label="Full Name"
                  icon="person-outline"
                  value={form.name}
                  onChangeText={setField('name')}
                  error={errors.name}
                  placeholder="Enter your name"
                  autoCapitalize="words"
                />

                <Field
                  label="Phone Number"
                  icon="call-outline"
                  value={form.phone}
                  onChangeText={(t) => setField('phone')(digitsOnly(t).slice(0, 10))}
                  error={errors.phone}
                  placeholder="10 digit mobile number"
                  keyboardType="number-pad"
                  maxLength={10}
                />

                <Field
                  label="Email"
                  icon="mail-outline"
                  value={form.email}
                  onChangeText={setField('email')}
                  error={errors.email}
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                />

                <Field
                  label="Full Address"
                  icon="home-outline"
                  value={form.address}
                  onChangeText={setField('address')}
                  error={errors.address}
                  placeholder="House no, street, area, landmark"
                  multiline
                />

                <Field
                  label="Pincode"
                  icon="pin-outline"
                  value={form.pincode}
                  onChangeText={onPincodeChange}
                  error={pinError}
                  placeholder="221705 or 221706"
                  keyboardType="number-pad"
                  maxLength={6}
                  right={pinRight}
                />

                <View style={styles.twoCol}>
                  <View style={{ flex: 1, marginRight: 10 }}>
                    <Field
                      label="City"
                      icon="business-outline"
                      value={form.city}
                      onChangeText={() => {}}
                      placeholder="Auto"
                      locked
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field
                      label="State"
                      icon="flag-outline"
                      value={form.state}
                      onChangeText={() => {}}
                      placeholder="Auto"
                      locked
                    />
                  </View>
                </View>

                {/* Default checkbox */}
                {(() => {
                  const isOnlyOne = addresses.length === 0
                  const alreadyDefault =
                    editingId && addresses.find((a) => a.id === editingId)?.isDefault
                  const forced = isOnlyOne || alreadyDefault
                  const checked = forced || form.makeDefault
                  return (
                    <TouchableOpacity
                      style={styles.checkRow}
                      onPress={() => !forced && setField('makeDefault')(!form.makeDefault)}
                      activeOpacity={forced ? 1 : 0.8}
                    >
                      <View style={[styles.checkBox, checked && styles.checkBoxOn]}>
                        {checked ? (
                          <Ionicons name="checkmark" size={16} color={ON_PRIMARY} />
                        ) : null}
                      </View>
                      <Text style={styles.checkText}>Make this my default address</Text>
                    </TouchableOpacity>
                  )
                })()}

                <TouchableOpacity
                  style={[
                    styles.saveBtn,
                    (saving || pinStatus === 'checking') && { opacity: 0.7 },
                  ]}
                  onPress={onSave}
                  disabled={saving || pinStatus === 'checking'}
                  activeOpacity={0.88}
                >
                  {saving ? (
                    <ActivityIndicator color={ON_PRIMARY} />
                  ) : (
                    <>
                      <Ionicons name="save-outline" size={20} color={ON_PRIMARY} />
                      <Text style={styles.saveBtnText}>
                        {onContinue ? 'Save & Continue' : editingId ? 'UPDATE ADDRESS' : 'SAVE ADDRESS'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                {addresses.length > 0 ? (
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    disabled={saving}
                    onPress={closeForm}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
          </ScrollView>
        )}
        {!loading && mode === 'list' && chosen && (
          <View style={[styles.footer, { paddingBottom: Math.max(12, insets.bottom) }]}>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.saveBtn}
              onPress={() => onContinue ? onContinue(chosen) : onBack()}
            >
              <Text style={styles.saveBtnText}>{onContinue ? 'Continue' : 'Done'}</Text>
              <Ionicons name={onContinue ? 'arrow-forward' : 'checkmark'} size={20} color={ON_PRIMARY} />
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  )
}

const SHADOW = Platform.select({
  ios: {
    shadowColor: '#7A5A00',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
  },
  android: { elevation: 4 },
})

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: PRIMARY,
  },

  /* ===== Hero ===== */
  hero: {
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 20 : 60,
    paddingBottom: 50,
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
    marginBottom: 18,
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: ON_PRIMARY,
    letterSpacing: 0.2,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14.5,
    color: ON_PRIMARY_SUB,
    fontWeight: '700',
  },

  /* ===== Sheet ===== */
  sheet: {
    flex: 1,
    backgroundColor: PAGE_BG,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    marginTop: -28,
    overflow: 'hidden',
  },
  loaderBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    padding: 18,
    paddingTop: 22,
  },

  /* ===== Address card ===== */
  addrCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    padding: 14,
    marginBottom: 14,
    ...SHADOW,
  },
  addrCardDefault: {
    borderColor: PRIMARY,
    backgroundColor: PRIMARY_SOFT,
  },
  addrTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  labelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  labelPillText: {
    fontSize: 12.5,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginLeft: 5,
  },
  defaultTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: GREEN_BG,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  defaultTagText: {
    fontSize: 11.5,
    fontWeight: '900',
    color: GREEN,
    marginLeft: 4,
  },
  addrName: {
    fontSize: 17,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginBottom: 8,
  },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  infoLineText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#3A3A3A',
    lineHeight: 20,
    marginLeft: 8,
  },
  addrActions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: PRIMARY_BORDER,
  },
  linkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  linkBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: PRIMARY_TEXT,
    marginLeft: 5,
  },
  smallBtn: {
    height: 38,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  smallEdit: {
    backgroundColor: PRIMARY,
    marginRight: 8,
  },
  smallEditText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginLeft: 5,
  },
  smallDelete: {
    backgroundColor: ERROR_BG,
    borderWidth: 1.5,
    borderColor: '#FECACA',
    paddingHorizontal: 11,
  },

  /* Add button */
  addBtn: {
    flexDirection: 'row',
    height: 54,
    borderRadius: 16,
    backgroundColor: PRIMARY_LIGHT,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  addBtnText: {
    color: ON_PRIMARY,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginLeft: 8,
  },

  /* ===== Form ===== */
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: PRIMARY_BORDER,
    padding: 16,
    ...SHADOW,
  },
  labelRow: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  labelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    marginRight: 10,
  },
  labelChipActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  labelChipText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: PRIMARY_TEXT,
    marginLeft: 6,
  },
  labelChipTextActive: {
    color: ON_PRIMARY,
    fontWeight: '900',
  },

  /* ===== Field ===== */
  fieldWrap: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '800',
    color: PRIMARY_TEXT,
    marginBottom: 6,
    marginLeft: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 50,
  },
  inputBoxMulti: {
    alignItems: 'flex-start',
  },
  inputLocked: {
    backgroundColor: '#F6F1DC',
    opacity: 0.85,
  },
  inputError: {
    borderColor: ERROR,
    backgroundColor: ERROR_BG,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: ON_PRIMARY,
    marginLeft: 10,
    paddingVertical: 12,
  },
  inputMulti: {
    minHeight: 84,
    paddingTop: 12,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: ERROR,
    marginTop: 5,
    marginLeft: 3,
  },
  twoCol: {
    flexDirection: 'row',
  },

  /* Checkbox */
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 2,
  },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: PRIMARY,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  checkBoxOn: {
    backgroundColor: PRIMARY,
  },
  checkText: {
    fontSize: 14,
    fontWeight: '800',
    color: ON_PRIMARY,
  },

  footer: {
    padding: 14,
    backgroundColor: PAGE_BG,
    borderTopWidth: 1,
    borderTopColor: PRIMARY_BORDER,
  },
  /* Buttons */
  saveBtn: {
    flexDirection: 'row',
    height: 54,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: {
    color: ON_PRIMARY,
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginLeft: 8,
  },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  cancelBtnText: {
    fontSize: 14.5,
    fontWeight: '800',
    color: PRIMARY_TEXT,
  },
})

export default DeliveryAddress