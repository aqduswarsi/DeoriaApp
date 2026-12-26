import React, { useCallback, useMemo, useState } from 'react'
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  FlatList,
  Alert,
  ScrollView,
  Platform,
  ActivityIndicator,
  RefreshControl,
  Image,
} from 'react-native'
import { useRouter, useFocusEffect } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { Directory, File } from 'expo-file-system'
import { billHtml } from '../lib/bill'
import AsyncStorage from '@react-native-async-storage/async-storage'

// ===== THEME COLORS (same as Home / Login / Signup / Profile) =====
const PRIMARY = '#F8CB46'
const PRIMARY_LIGHT = '#FFF1BF'
const PRIMARY_SOFT = '#FFF8DC'
const PRIMARY_BORDER = '#FFE9A3'
const ON_PRIMARY = '#1A1A1A'
const ON_PRIMARY_SUB = '#5A4300'
const PRIMARY_TEXT = '#7A5A00'
const GREEN = '#1B8E3D'
const GREEN_BG = '#ECFDF3'
const ERROR = '#DC2626'
const ERROR_BG = '#FEF2F2'
const BLUE = '#1D4ED8'
const BLUE_BG = '#EFF6FF'

// ===== API / STORAGE CONFIG =====
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')
const ORDERS_API = `${BASE_URL}/api/users/get_user_orders.php`
const USER_KEY = 'user'

// ⚠️ Apne server ka real product image folder yaha daalo
const IMAGE_BASE = `${BASE_URL}/admin/products/images/`

// Login page ka route
const LOGIN_ROUTE = '/'

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
]

// Online payment ke "paid" maane jaane wale statuses
const PAID_STATUSES = ['paid', 'confirmed', 'success', 'successful', 'captured', 'completed']
const FAILED_STATUSES = ['failed', 'failure', 'refunded']

/* ---------- Helpers ---------- */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// "2026-10-31 11:45:28" -> "31 Oct 2026, 11:45 AM"
const formatDate = (str) => {
  if (!str) return ''
  const m = String(str).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/)
  if (!m) return String(str)
  const [, y, mo, d, hh, mm] = m
  let h = parseInt(hh, 10)
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${parseInt(d, 10)} ${MONTHS[parseInt(mo, 10) - 1]} ${y}, ${h}:${mm} ${ampm}`
}

// Address kabhi "Name: x\nAddress: y\nLandmark: \n..." aata hai -> khali lines hata do
const cleanAddress = (addr) => {
  if (!addr) return ''
  return String(addr)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^[^:]+:\s*$/.test(l))
    .join('\n')
}

// Full address = cleaned address + city, state - pincode
const buildAddress = (o) => {
  const base = cleanAddress(o.shipping_address)
  const cityLine = [o.city, o.state].filter(Boolean).join(', ')
  const last = [cityLine, o.pincode].filter(Boolean).join(' - ')
  return [base, last].filter(Boolean).join('\n')
}

const money = (n) => `₹${Number(n || 0)}`

const statusStyle = (status) => {
  switch ((status || '').toLowerCase()) {
    case 'delivered':
      return { bg: GREEN_BG, color: GREEN, icon: 'checkmark-circle' }
    case 'shipped':
      return { bg: BLUE_BG, color: BLUE, icon: 'bicycle' }
    case 'cancelled':
    case 'canceled':
      return { bg: ERROR_BG, color: ERROR, icon: 'close-circle' }
    default: // pending / processing / confirmed
      return { bg: PRIMARY_LIGHT, color: PRIMARY_TEXT, icon: 'time' }
  }
}

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')

// COD ya Online (Razorpay bhi online hai)
const isCod = (m) => (m || '').toLowerCase() === 'cod'

const payMethodLabel = (m) => {
  const v = (m || '').toLowerCase()
  if (v === 'cod') return 'Cash on Delivery'
  if (v === 'online' || v === 'razorpay') return 'Online Payment'
  return m || '-'
}

// Payment ka final status: method + payment_status + order_status se nikalta hai
const getPayInfo = (order) => {
  const method = (order.payment_method || '').toLowerCase()
  const pay = (order.payment_status || '').toLowerCase()
  const status = (order.order_status || '').toLowerCase()
  const cod = isCod(method)

  // COD: delivery ke baad paisa mil gaya -> Paid
  if (cod) {
    if (PAID_STATUSES.includes(pay) || status === 'delivered') {
      return { paid: true, label: 'Paid', color: GREEN, icon: 'checkmark-circle' }
    }
    if (status === 'cancelled' || status === 'canceled') {
      return { paid: false, label: 'Cancelled', color: ERROR, icon: 'close-circle' }
    }
    return { paid: false, label: 'Pay on Delivery', color: PRIMARY_TEXT, icon: 'cash-outline' }
  }

  // Online / Razorpay
  if (PAID_STATUSES.includes(pay)) {
    return { paid: true, label: 'Paid', color: GREEN, icon: 'checkmark-circle' }
  }
  if (FAILED_STATUSES.includes(pay)) {
    return {
      paid: false,
      label: pay === 'refunded' ? 'Refunded' : 'Payment Failed',
      color: ERROR,
      icon: 'close-circle',
    }
  }
  return { paid: false, label: 'Payment Pending', color: PRIMARY_TEXT, icon: 'time-outline' }
}

/* ================================================================
   Components - component ke BAHAR defined hain
   ================================================================ */
const DetailRow = ({ icon, label, value, valueColor }) => {
  if (!value) return null
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon} size={18} color={PRIMARY_TEXT} />
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={[styles.detailValue, valueColor && { color: valueColor }]}>
          {value}
        </Text>
      </View>
    </View>
  )
}

const OrderCard = ({ order }) => {
  const [open, setOpen] = useState(false)
  const [makingBill, setMakingBill] = useState(false)

  const st = statusStyle(order.order_status)
  const pay = getPayInfo(order)
  const cod = isCod(order.payment_method)
  const address = buildAddress(order)
  const items = Array.isArray(order.items) ? order.items : []
  const exportBill = async save => {
    if (makingBill) return
    setMakingBill(true)
    try {
      const html = billHtml(order, {
        address, date: formatDate(order.order_date),
        method: payMethodLabel(order.payment_method), payment: pay.label,
      })
      if (Platform.OS === 'web') return await Print.printAsync({ html })
      const { uri } = await Print.printToFileAsync({ html })
      if (save && Platform.OS === 'android') {
        const folder = await Directory.pickDirectoryAsync()
        const id = String(order.order_number || order.order_id).replace(/[^a-z0-9_-]/gi, '_')
        const file = folder.createFile(`Mili-Shop-${id}.pdf`, 'application/pdf')
        await file.write(await new File(uri).bytes())
        Alert.alert('Bill saved', file.name)
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Mili Shop bill' })
      } else {
        await Print.printAsync({ uri })
      }
    } catch (error) {
      if (!/cancel/i.test(error.message || '')) Alert.alert('Bill', 'Could not export this bill. Please try again.')
    } finally {
      setMakingBill(false)
    }
  }

  const totalQty = items.reduce((sum, it) => sum + Number(it.quantity || 0), 0)

  const status = (order.order_status || '').toLowerCase()
  const showOtp =
    !!order.otp &&
    status !== 'delivered' &&
    status !== 'cancelled' &&
    status !== 'canceled'

  // COD me abhi paisa dena baaki hai
  const showAmountDue = cod && !pay.paid && status !== 'cancelled' && status !== 'canceled'

  return (
    <View style={styles.card}>
      {/* Top row: order number + status */}
      <View style={styles.cardTop}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.orderNo} numberOfLines={1}>
            #{order.order_number}
          </Text>
          <Text style={styles.orderDate}>{formatDate(order.order_date)}</Text>
        </View>

        <View style={[styles.badge, { backgroundColor: st.bg }]}>
          <Ionicons name={st.icon} size={14} color={st.color} />
          <Text style={[styles.badgeText, { color: st.color }]}>
            {cap(order.order_status) || 'Pending'}
          </Text>
        </View>
      </View>

      <View style={styles.divider} />

      {/* Items */}
      {items.map((it, idx) => (
        <View key={`${order.order_id}-${it.product_id}-${idx}`} style={styles.itemRow}>
          {it.product_image ? (
            <Image
              source={{ uri: `${IMAGE_BASE}${it.product_image}` }}
              style={styles.itemImg}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.itemIcon}>
              <Ionicons name="basket-outline" size={18} color={PRIMARY_TEXT} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.itemName} numberOfLines={1}>
              {it.product_name}
            </Text>
            <Text style={styles.itemSub}>
              {money(it.price)} x {it.quantity}
            </Text>
          </View>
          <Text style={styles.itemTotal}>{money(it.subtotal)}</Text>
        </View>
      ))}

      <View style={styles.divider} />

      {/* Total + payment */}
      <View style={styles.totalRow}>
        <View>
          <Text style={styles.totalLabel}>
            Total ({totalQty} {totalQty === 1 ? 'item' : 'items'})
          </Text>
          <View style={styles.payRow}>
            <Ionicons name={pay.icon} size={14} color={pay.color} />
            <Text style={[styles.payText, { color: pay.color }]}>
              {payMethodLabel(order.payment_method)} · {pay.label}
            </Text>
          </View>
        </View>
        <Text style={styles.totalAmount}>{money(order.total_amount)}</Text>
      </View>

      {/* Delivery OTP */}
      {showOtp ? (
        <View style={styles.otpBox}>
          <Ionicons name="key-outline" size={18} color={PRIMARY_TEXT} />
          <Text style={styles.otpLabel}>Delivery OTP</Text>
          <Text style={styles.otpValue}>{order.otp}</Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
        {Platform.OS === 'android' && (
          <TouchableOpacity style={styles.detailsBtn} disabled={makingBill} onPress={() => exportBill(true)}>
            <Text style={styles.detailsBtnText}>Save PDF</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.detailsBtn} disabled={makingBill} onPress={() => exportBill(false)}>
          <Ionicons name="receipt-outline" size={18} color={PRIMARY_TEXT} />
          <Text style={styles.detailsBtnText}>{makingBill ? 'Preparing…' : 'Bill PDF'}</Text>
        </TouchableOpacity>
      </View>

      {/* Details toggle */}
      <TouchableOpacity
        style={styles.detailsBtn}
        onPress={() => setOpen((o) => !o)}
        activeOpacity={0.8}
      >
        <Text style={styles.detailsBtnText}>
          {open ? 'Hide Details' : 'View Details'}
        </Text>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={PRIMARY_TEXT}
        />
      </TouchableOpacity>

      {open ? (
        <View style={styles.detailsBox}>
          <DetailRow icon="receipt-outline" label="Order ID" value={`#${order.order_id}`} />
          <DetailRow icon="calendar-outline" label="Order Date" value={formatDate(order.order_date)} />
          <DetailRow
            icon={cod ? 'cash-outline' : 'card-outline'}
            label="Payment Method"
            value={payMethodLabel(order.payment_method)}
          />
          <DetailRow
            icon="wallet-outline"
            label="Payment Status"
            value={pay.label}
            valueColor={pay.color}
          />
          {showAmountDue ? (
            <DetailRow
              icon="cash-outline"
              label="Amount to Pay on Delivery"
              value={money(order.total_amount)}
              valueColor={PRIMARY_TEXT}
            />
          ) : null}
          <DetailRow
            icon="cube-outline"
            label="Order Status"
            value={cap(order.order_status)}
            valueColor={st.color}
          />
          <DetailRow icon="time-outline" label="Delivery Slot" value={order.delivery_slot} />
          <DetailRow icon="location-outline" label="Shipping Address" value={address} />
          <DetailRow
            icon="call-outline"
            label="Phone"
            value={order.phone ? `+91 ${order.phone}` : ''}
          />
        </View>
      ) : null}
    </View>
  )
}

const MyOrders = () => {
  const router = useRouter()

  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [loggedIn, setLoggedIn] = useState(true)
  const [filter, setFilter] = useState('all')

  /* ---------- Orders fetch ---------- */
  const loadOrders = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    setError('')

    let stored = null
    try {
      const raw = await AsyncStorage.getItem(USER_KEY)
      stored = raw ? JSON.parse(raw) : null
    } catch (e) {
      stored = null
    }

    if (!stored?.id) {
      setLoggedIn(false)
      setOrders([])
      setLoading(false)
      setRefreshing(false)
      return
    }
    setLoggedIn(true)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 15000)

    try {
      const res = await fetch(`${ORDERS_API}?user_id=${stored.id}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      })
      const json = await res.json()

      if (json?.success) {
        setOrders(Array.isArray(json.data) ? json.data : [])
      } else {
        setOrders([])
        setError(json?.message || 'Could not load orders.')
      }
    } catch (e) {
      setError(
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

  // Screen har baar focus hone par orders fetch
  useFocusEffect(
    useCallback(() => {
      loadOrders()
    }, [])
  )

  const counts = useMemo(() => {
    const c = { all: orders.length, pending: 0, shipped: 0, delivered: 0 }
    orders.forEach((o) => {
      const s = (o.order_status || '').toLowerCase()
      if (c[s] !== undefined) c[s] += 1
    })
    return c
  }, [orders])

  const filtered = useMemo(() => {
    if (filter === 'all') return orders
    return orders.filter((o) => (o.order_status || '').toLowerCase() === filter)
  }, [orders, filter])

  /* ---------- Empty / error states ---------- */
  const renderEmpty = () => {
    if (!loggedIn) {
      return (
        <View style={styles.emptyBox}>
          <Ionicons name="lock-closed-outline" size={42} color={PRIMARY_TEXT} />
          <Text style={styles.emptyTitle}>You are not logged in</Text>
          <Text style={styles.emptySub}>Login to see your orders.</Text>
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={() => router.push(LOGIN_ROUTE)}
            activeOpacity={0.88}
          >
            <Text style={styles.emptyBtnText}>LOGIN</Text>
          </TouchableOpacity>
        </View>
      )
    }

    if (error) {
      return (
        <View style={styles.emptyBox}>
          <Ionicons name="alert-circle-outline" size={42} color={ERROR} />
          <Text style={styles.emptyTitle}>Oops</Text>
          <Text style={styles.emptySub}>{error}</Text>
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={() => {
              setLoading(true)
              loadOrders()
            }}
            activeOpacity={0.88}
          >
            <Text style={styles.emptyBtnText}>RETRY</Text>
          </TouchableOpacity>
        </View>
      )
    }

    return (
      <View style={styles.emptyBox}>
        <Ionicons name="receipt-outline" size={42} color={PRIMARY_TEXT} />
        <Text style={styles.emptyTitle}>
          {filter === 'all' ? 'No orders yet' : `No ${filter} orders`}
        </Text>
        <Text style={styles.emptySub}>
          {filter === 'all'
            ? 'Your placed orders will show up here.'
            : 'Try a different filter.'}
        </Text>
      </View>
    )
  }

  return (
    <View style={styles.flex}>
      <StatusBar barStyle="dark-content" backgroundColor={PRIMARY} />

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

        <Text style={styles.title}>My Orders</Text>
        <Text style={styles.subtitle}>
          {loggedIn && !loading && !error
            ? `${orders.length} ${orders.length === 1 ? 'order' : 'orders'} placed`
            : 'Track all your orders'}
        </Text>
      </View>

      {/* ===== White Sheet ===== */}
      <View style={styles.sheet}>
        {loading ? (
          <View style={styles.loaderBox}>
            <ActivityIndicator size="large" color={PRIMARY} />
          </View>
        ) : (
          <>
            {/* Filter chips */}
            {loggedIn && orders.length > 0 ? (
              <View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterRow}
                >
                  {FILTERS.map((f) => {
                    const active = filter === f.key
                    return (
                      <TouchableOpacity
                        key={f.key}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setFilter(f.key)}
                        activeOpacity={0.85}
                      >
                        <Text
                          style={[styles.chipText, active && styles.chipTextActive]}
                        >
                          {f.label} ({counts[f.key] || 0})
                        </Text>
                      </TouchableOpacity>
                    )
                  })}
                </ScrollView>
              </View>
            ) : null}

            <FlatList
              data={filtered}
              keyExtractor={(o) => String(o.order_id)}
              renderItem={({ item }) => <OrderCard order={item} />}
              ListEmptyComponent={renderEmpty}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => loadOrders(true)}
                  colors={[PRIMARY]}
                  tintColor={PRIMARY}
                />
              }
            />
          </>
        )}
      </View>
    </View>
  )
}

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
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    marginTop: -28,
    paddingTop: 8,
    overflow: 'hidden',
  },
  loaderBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 40,
  },

  /* Filter chips */
  filterRow: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 8,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    marginRight: 10,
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

  /* ===== Order card ===== */
  card: {
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    borderRadius: 18,
    padding: 14,
    marginTop: 14,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  orderNo: {
    fontSize: 14.5,
    fontWeight: '900',
    color: ON_PRIMARY,
  },
  orderDate: {
    fontSize: 12.5,
    fontWeight: '700',
    color: PRIMARY_TEXT,
    marginTop: 3,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  badgeText: {
    fontSize: 12.5,
    fontWeight: '900',
    marginLeft: 4,
  },
  divider: {
    height: 1,
    backgroundColor: PRIMARY_BORDER,
    marginVertical: 12,
  },

  /* Items */
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  itemIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: PRIMARY_LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  itemImg: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: PRIMARY_LIGHT,
    marginRight: 12,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '800',
    color: ON_PRIMARY,
  },
  itemSub: {
    fontSize: 12.5,
    fontWeight: '700',
    color: PRIMARY_TEXT,
    marginTop: 2,
  },
  itemTotal: {
    fontSize: 15,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginLeft: 8,
  },

  /* Total */
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontSize: 13.5,
    fontWeight: '800',
    color: ON_PRIMARY,
  },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  payText: {
    fontSize: 12.5,
    fontWeight: '800',
    marginLeft: 4,
  },
  totalAmount: {
    fontSize: 22,
    fontWeight: '900',
    color: ON_PRIMARY,
  },

  /* OTP */
  otpBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 12,
  },
  otpLabel: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13.5,
    fontWeight: '800',
    color: PRIMARY_TEXT,
  },
  otpValue: {
    fontSize: 20,
    fontWeight: '900',
    color: ON_PRIMARY,
    letterSpacing: 4,
  },

  /* Details */
  detailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: PRIMARY_LIGHT,
  },
  detailsBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: PRIMARY_TEXT,
    marginRight: 6,
    letterSpacing: 0.3,
  },
  detailsBox: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    borderRadius: 14,
    padding: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: PRIMARY_TEXT,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
    color: ON_PRIMARY,
    lineHeight: 20,
  },

  /* Empty / error */
  emptyBox: {
    alignItems: 'center',
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    borderRadius: 18,
    paddingVertical: 32,
    paddingHorizontal: 20,
    marginTop: 24,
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
  emptyBtn: {
    marginTop: 18,
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingHorizontal: 30,
    height: 46,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyBtnText: {
    color: ON_PRIMARY,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
})

export default MyOrders