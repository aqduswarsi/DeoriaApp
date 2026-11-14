import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
    StatusBar,
    View,
    Text,
    Image,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    BackHandler,
    Keyboard,
    TextInput,
    KeyboardAvoidingView,
    Platform,
    Linking,
    ActivityIndicator,
    Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { LinearGradient } from 'expo-linear-gradient'
import { useRouter, useFocusEffect } from 'expo-router'
import { WebView } from 'react-native-webview'
import AsyncStorage from '@react-native-async-storage/async-storage'

// ===== THEME COLORS =====
const PRIMARY = '#F8CB46'
const PRIMARY_LIGHT = '#FFF1BF'
const PRIMARY_SOFT = '#FFF8DC'
const PRIMARY_BORDER = '#FFE9A3'
const ON_PRIMARY = '#1A1A1A'
const ON_PRIMARY_SUB = '#5A4300'
const PRIMARY_TEXT = '#7A5A00'
const ERROR = '#E5334B'

// ===== API CONFIG =====
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '')
const CHECKOUT_API = `${BASE_URL}/api/users/checkout.php`
const COUPON_API = 'https://deoriaapi.kkvmarketing.in/api/admin/get_coupon_bycode.php'
const USER_KEY = 'user'
const LOGIN_ROUTE = '/'

// ===== SAVED ADDRESS CONFIG =====
const ADDRESS_LIST_KEY = 'delivery_addresses' // saare saved addresses (array)
const ADDRESS_DEFAULT_KEY = 'delivery_address' // default address (purana single key)
const ADDRESS_ROUTE = '/deliveryAddress' // address add / manage page

// Pincode API
const PINCODE_API = 'https://api.postalpincode.in/pincode'

// ✅ Only these pincodes are allowed for delivery
const ALLOWED_PINCODES = ['221705', '221706']

const getUserId = async () => {
    try {
        const saved = await AsyncStorage.getItem(USER_KEY)
        if (!saved) return null
        const u = JSON.parse(saved)
        const id = u?.id ?? u?.user_id ?? u?.user?.id
        return id ? Number(id) : null
    } catch (e) {
        return null
    }
}

// ===== RAZORPAY =====
const RAZORPAY_ORDERS_API_URL = 'https://api.razorpay.com/v1/orders'
const RAZORPAY_KEY_ID = process.env.EXPO_PUBLIC_RAZORPAY_KEY_ID
const RAZORPAY_KEY_SECRET = process.env.EXPO_PUBLIC_RAZORPAY_KEY_SECRET
const STORE_NAME = 'DEORIA APP'

// ===== CART STORAGE =====
const CART_KEY = 'cart'

const toBagItem = (s) => {
    const price = Number(s.price) || 0
    const mrpNum = Number(String(s.mrp || '').replace(/[^\d.]/g, '')) || price
    const save = mrpNum > price ? mrpNum - price : 0
    return {
        id: s.id,
        image: s.image,
        name: s.name,
        qtyLabel: s.categoryName || '',
        price,
        mrp: mrpNum > price ? mrpNum : price,
        offBadge: save > 0 ? `₹${save} Off` : '',
        quantity: Number(s.qty) || 1,
    }
}

const toStoredItem = (b) => ({
    id: b.id,
    name: b.name,
    image: b.image,
    categoryName: b.qtyLabel,
    price: b.price,
    mrp: b.mrp > b.price ? `₹${b.mrp}` : '',
    qty: b.quantity,
})

const base64Encode = (str) => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
    let output = ''
    let i = 0
    while (i < str.length) {
        const c1 = str.charCodeAt(i++)
        const c2 = str.charCodeAt(i++)
        const c3 = str.charCodeAt(i++)
        const e1 = c1 >> 2
        const e2 = ((c1 & 3) << 4) | (isNaN(c2) ? 0 : c2 >> 4)
        const e3 = isNaN(c2) ? 64 : ((c2 & 15) << 2) | (isNaN(c3) ? 0 : c3 >> 6)
        const e4 = isNaN(c3) ? 64 : c3 & 63
        output += chars[e1] + chars[e2] + chars[e3] + chars[e4]
    }
    return output
}

// ===== DELIVERY SLOTS =====
const SLOT_FIRST_HOUR = 7
const SLOT_LAST_HOUR = 21

const fmtHour = (h) => {
    const h12 = h % 12 || 12
    return `${h12}:00 ${h < 12 ? 'AM' : 'PM'}`
}
const slotLabel = (h) => `${fmtHour(h)} - ${fmtHour(h + 1)}`

const EMPTY_FORM = {
    name: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: '',
    country: 'India',
    zip_code: '',
    payment_method: 'cod',
    note: '',
}

// Saved address -> checkout form fields
const addressToForm = (a) => ({
    name: a?.name || '',
    phone: a?.phone || '',
    email: a?.email || '',
    address: a?.address || '',
    city: a?.city || '',
    state: a?.state || '',
    country: 'India',
    zip_code: a?.pincode || '',
})

const labelEmoji = (label) => {
    if (label === 'Home') return '🏠'
    if (label === 'Work') return '💼'
    return '📍'
}

const money = (n) => `₹ ${Number(n).toFixed(2).replace(/\.00$/, '')}`

const Bag = () => {
    const router = useRouter()

    // ===== Cart =====
    const [cart, setCart] = useState([])
    const [cartLoading, setCartLoading] = useState(true)
    const cartLoaded = useRef(false)

    // ===== Coupon =====
    const [couponOpen, setCouponOpen] = useState(false) // default: box hidden
    const [couponInput, setCouponInput] = useState('')
    const [appliedCoupon, setAppliedCoupon] = useState(null) // { code, discount_type, discount_value, min_order }
    const [couponLoading, setCouponLoading] = useState(false)
    const [couponError, setCouponError] = useState('')

    // ===== Checkout state =====
    const [checkoutVisible, setCheckoutVisible] = useState(false)
    const [step, setStep] = useState('form')
    const [form, setForm] = useState(EMPTY_FORM)
    const [errors, setErrors] = useState({})
    const [slot, setSlot] = useState(null)
    const [order, setOrder] = useState(null)
    const [payError, setPayError] = useState('')
    const [webLoading, setWebLoading] = useState(true)
    const [creatingRazorpayOrder, setCreatingRazorpayOrder] = useState(false)
    const [razorpayOrderId, setRazorpayOrderId] = useState(null)
    const [placingOrder, setPlacingOrder] = useState(false)
    const [paidInfo, setPaidInfo] = useState(null)
    const [headerH, setHeaderH] = useState(0)
    const [keyboardH, setKeyboardH] = useState(0)
    const [rootH, setRootH] = useState(0)
    const rootFullH = useRef(0)

    // ===== Saved addresses =====
    const [addresses, setAddresses] = useState([])
    const [selectedId, setSelectedId] = useState(null)
    const [addrLoading, setAddrLoading] = useState(true)
    const selectedIdRef = useRef(null)

    // ===== Pincode auto-fill state =====
    const [pincodeLoading, setPincodeLoading] = useState(false)
    const [pincodeError, setPincodeError] = useState('')
    const pincodeTimerRef = useRef(null)
    const lastFetchedPincode = useRef('')

    // ===== Load cart =====
    const loadCart = useCallback(async () => {
        try {
            const saved = await AsyncStorage.getItem(CART_KEY)
            const obj = saved ? JSON.parse(saved) : {}
            setCart(Object.values(obj).map(toBagItem))
        } catch (e) {
            setCart([])
        } finally {
            cartLoaded.current = true
            setCartLoading(false)
        }
    }, [])

    // ===== Load saved addresses =====
    const loadAddresses = useCallback(async () => {
        try {
            let list = []
            const raw = await AsyncStorage.getItem(ADDRESS_LIST_KEY)
            if (raw) {
                const parsed = JSON.parse(raw)
                if (Array.isArray(parsed)) list = parsed
            }
            // Purana single address mila to use bhi dikha do
            if (list.length === 0) {
                const old = await AsyncStorage.getItem(ADDRESS_DEFAULT_KEY)
                if (old) {
                    const o = JSON.parse(old)
                    if (o && o.address) {
                        list = [{ ...o, id: o.id || 'default', label: o.label || 'Home', isDefault: true }]
                    }
                }
            }

            setAddresses(list)

            // Pehle se selected address hai to wahi, warna default, warna pehla
            const current = list.find((a) => a.id === selectedIdRef.current)
            const pick = current || list.find((a) => a.isDefault) || list[0] || null

            if (pick) {
                selectedIdRef.current = pick.id
                setSelectedId(pick.id)
                setForm((prev) => ({ ...prev, ...addressToForm(pick) }))
            } else {
                selectedIdRef.current = null
                setSelectedId(null)
                setForm((prev) => ({
                    ...prev,
                    name: '',
                    phone: '',
                    email: '',
                    address: '',
                    city: '',
                    state: '',
                    zip_code: '',
                }))
            }
            return list
        } catch (e) {
            setAddresses([])
            return []
        } finally {
            setAddrLoading(false)
        }
    }, [])

    useFocusEffect(
        useCallback(() => {
            loadCart()
            loadAddresses() // address page se wapas aane par list refresh
        }, [loadCart, loadAddresses])
    )

    useEffect(() => {
        if (!cartLoaded.current) return
        const obj = {}
        cart.forEach((b) => {
            obj[b.id] = toStoredItem(b)
        })
        AsyncStorage.setItem(CART_KEY, JSON.stringify(obj)).catch(() => {})
    }, [cart])

    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0)

    const increaseQty = (id) => {
        setCart((prev) => prev.map((item) => (item.id === id ? { ...item, quantity: item.quantity + 1 } : item)))
    }

    const decreaseQty = (id) => {
        setCart((prev) =>
            prev
                .map((item) => (item.id === id ? { ...item, quantity: item.quantity - 1 } : item))
                .filter((item) => item.quantity > 0)
        )
    }

    const clearCart = () => {
        setCart([])
        removeCoupon()
    }

    const grossSaleValue = cart.reduce((sum, item) => sum + item.mrp * item.quantity, 0)
    const productDiscount = cart.reduce((sum, item) => sum + (item.mrp - item.price) * item.quantity, 0)
    const itemsTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)

    // ===== Coupon discount calculation =====
    const calcCouponDiscount = (coupon, total) => {
        if (!coupon) return 0
        const value = Number(coupon.discount_value) || 0
        const minOrder = Number(coupon.min_order) || 0
        if (total < minOrder) return 0
        let d = coupon.discount_type === 'percent' ? (total * value) / 100 : value
        d = Math.round(d * 100) / 100
        return Math.max(0, Math.min(d, total))
    }

    const couponDiscount = calcCouponDiscount(appliedCoupon, itemsTotal)
    const payable = Math.max(itemsTotal - couponDiscount, 0)
    const amountInPaise = Math.max(Math.round(payable * 100), 100)

    /* ================= COUPON LOGIC ================= */

    const removeCoupon = () => {
        setAppliedCoupon(null)
        setCouponInput('')
        setCouponError('')
        setCouponOpen(false) // wapas default: sirf "Have a coupon?" dikhega
    }

    const toggleCouponBox = () => {
        if (appliedCoupon) return
        setCouponOpen((o) => !o)
        setCouponError('')
    }

    const applyCoupon = async () => {
        if (couponLoading) return
        const code = couponInput.trim().toUpperCase()
        if (!code) {
            setCouponError('Please enter a coupon code.')
            return
        }

        Keyboard.dismiss()
        setCouponLoading(true)
        setCouponError('')

        try {
            const res = await fetch(`${COUPON_API}?code=${encodeURIComponent(code)}`, {
                headers: { Accept: 'application/json' },
            })
            const json = await res.json()

            if (json?.success && json.data) {
                const c = json.data
                const minOrder = Number(c.min_order) || 0
                if (itemsTotal < minOrder) {
                    setAppliedCoupon(null)
                    setCouponError(`Minimum order of ₹${minOrder} required for this coupon.`)
                } else {
                    setAppliedCoupon({
                        code: c.code || code,
                        discount_type: c.discount_type,
                        discount_value: Number(c.discount_value) || 0,
                        min_order: minOrder,
                    })
                    setCouponInput(c.code || code)
                    setCouponError('')
                }
            } else {
                setAppliedCoupon(null)
                setCouponError(json?.message || 'Invalid coupon code.')
            }
        } catch (e) {
            setAppliedCoupon(null)
            setCouponError('Network error. Please try again.')
        } finally {
            setCouponLoading(false)
        }
    }

    // Cart total min_order se neeche gaya to coupon hata do
    useEffect(() => {
        if (!appliedCoupon) return
        const minOrder = Number(appliedCoupon.min_order) || 0
        if (itemsTotal < minOrder) {
            setAppliedCoupon(null)
            setCouponInput('')
            setCouponOpen(true) // error message dikhane ke liye box khula rakho
            setCouponError(`Coupon removed. Minimum order of ₹${minOrder} required.`)
        }
    }, [itemsTotal, appliedCoupon])

    /* ================= ADDRESS SELECT ================= */

    const selectAddress = (a) => {
        selectedIdRef.current = a.id
        setSelectedId(a.id)
        setForm((prev) => ({ ...prev, ...addressToForm(a) }))
        setErrors({})
    }

    const goToAddAddress = () => {
        router.push(ADDRESS_ROUTE)
    }

    const selectedAddr = addresses.find((a) => a.id === selectedId) || null

    /* ================= PINCODE AUTO-FILL ================= */

    // Fetch city & state from pincode API (only for allowed pincodes)
    const fetchPincodeDetails = async (pincode) => {
        if (!ALLOWED_PINCODES.includes(pincode)) return
        if (pincode === lastFetchedPincode.current) return

        setPincodeLoading(true)
        setPincodeError('')

        try {
            const res = await fetch(`${PINCODE_API}/${pincode}`)
            const json = await res.json()

            if (
                Array.isArray(json) &&
                json[0]?.Status === 'Success' &&
                Array.isArray(json[0]?.PostOffice) &&
                json[0].PostOffice.length > 0
            ) {
                const offices = json[0].PostOffice
                const best =
                    offices.find((o) => o.BranchType === 'Head Post Office') ||
                    offices.find((o) => o.DeliveryStatus === 'Delivery') ||
                    offices[0]

                const city = (best.District || best.Block || best.Name || '').trim()
                const state = (best.State || '').trim()

                setForm((prev) => ({
                    ...prev,
                    city: city || prev.city,
                    state: state || prev.state,
                    country: 'India', // fixed
                }))

                setErrors((prev) => ({ ...prev, city: undefined, state: undefined }))
                lastFetchedPincode.current = pincode
            } else {
                setPincodeError('Could not fetch details for this pincode')
                lastFetchedPincode.current = ''
            }
        } catch (err) {
            setPincodeError('Network error. Please check your internet.')
            lastFetchedPincode.current = ''
        } finally {
            setPincodeLoading(false)
        }
    }

    // Handle zip code changes with debounce + whitelist check
    const handleZipCodeChange = (text) => {
        const digits = text.replace(/\D/g, '').slice(0, 6)

        setForm((prev) => ({ ...prev, zip_code: digits }))
        if (errors.zip_code) setErrors((prev) => ({ ...prev, zip_code: undefined }))
        setPincodeError('')

        // Clear city/state when pincode is incomplete
        if (digits.length < 6) {
            lastFetchedPincode.current = ''
            return
        }

        // ✅ Whitelist check — reject non-allowed pincodes immediately
        if (!ALLOWED_PINCODES.includes(digits)) {
            lastFetchedPincode.current = ''
            setForm((prev) => ({ ...prev, city: '', state: '' }))
            setPincodeError('Sorry, we currently deliver only in 221705 and 221706 areas.')
            return
        }

        // Debounce: wait 500ms after the user stops typing
        if (pincodeTimerRef.current) clearTimeout(pincodeTimerRef.current)
        pincodeTimerRef.current = setTimeout(() => {
            fetchPincodeDetails(digits)
        }, 500)
    }

    useEffect(() => {
        return () => {
            if (pincodeTimerRef.current) clearTimeout(pincodeTimerRef.current)
        }
    }, [])

    /* ================= CHECKOUT LOGIC ================= */

    const openCheckout = async () => {
        const userId = await getUserId()
        if (!userId) {
            router.replace(LOGIN_ROUTE)
            return
        }
        await loadAddresses() // latest saved addresses lo
        setStep('form')
        setPayError('')
        setErrors({})
        setRazorpayOrderId(null)
        setPaidInfo(null)
        setPincodeError('')
        setCheckoutVisible(true)
    }

    const setField = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }))
        if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }))
    }

    const validate = () => {
        const e = {}
        if (form.name.trim().length < 2) e.name = 'Saved address me name sahi nahi hai. Address edit karke theek karo.'
        if (!/^[6-9]\d{9}$/.test(form.phone.trim())) e.phone = 'Saved address me phone number sahi nahi hai.'
        if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) e.email = 'Saved address me email sahi nahi hai.'
        if (form.address.trim().length < 5) e.address = 'Saved address poora nahi hai.'
        if (!form.city.trim()) e.city = 'City missing hai. Address edit karke dobara save karo.'
        if (!form.state.trim()) e.state = 'State missing hai. Address edit karke dobara save karo.'
        if (!/^\d{6}$/.test(form.zip_code.trim())) {
            e.zip_code = 'Saved address ka pincode sahi nahi hai.'
        } else if (!ALLOWED_PINCODES.includes(form.zip_code.trim())) {
            // ✅ Whitelist validation
            e.zip_code = 'Sorry, we deliver only in 221705 and 221706 areas'
        }
        setErrors(e)
        return Object.keys(e).length === 0
    }

    const createRazorpayOrder = async () => {
        try {
            setCreatingRazorpayOrder(true)
            const authHeader = 'Basic ' + base64Encode(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`)
            const response = await fetch(RAZORPAY_ORDERS_API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: authHeader,
                },
                body: JSON.stringify({
                    amount: amountInPaise,
                    currency: 'INR',
                    receipt: `receipt_${Date.now()}`,
                }),
            })
            const data = await response.json()
            if (!response.ok || !data?.id) {
                throw new Error(data?.error?.description || 'Failed to create Razorpay order')
            }
            setRazorpayOrderId(data.id)
            return data.id
        } catch (err) {
            console.error('Razorpay order create error:', err)
            Alert.alert('Payment Error', err.message || 'Could not start payment. Please try again.')
            return null
        } finally {
            setCreatingRazorpayOrder(false)
        }
    }

    const submitOrder = async (method, paid = null) => {
        setPayError('')
        setPlacingOrder(true)

        const fail = (msg) => {
            if (paid) {
                setPayError(
                    `${msg}\nYour payment was received (Payment ID: ${paid.paymentId}). Tap "Retry Order" to place the order again.`
                )
            } else {
                setPayError(msg)
            }
            setStep('slot')
        }

        try {
            const userId = await getUserId()
            if (!userId) {
                if (paid) {
                    fail('Session expired. Please login again and retry the order.')
                } else {
                    setCheckoutVisible(false)
                    router.replace(LOGIN_ROUTE)
                }
                return
            }

            const body = {
                user_id: userId,
                shipping_address: form.address.trim(),
                city: form.city.trim(),
                state: form.state.trim(),
                pincode: form.zip_code.trim(),
                phone: form.phone.trim(),
                delivery_slot: slot !== null ? slotLabel(slot) : '',
                payment_method: method === 'cod' ? 'COD' : 'online',
                coupon_code: appliedCoupon ? appliedCoupon.code : '',
                items: cart.map((i) => ({
                    product_id: Number(i.id),
                    quantity: i.quantity,
                })),
            }

            if (paid) {
                body.razorpay_payment_id = paid.paymentId
                body.razorpay_order_id = paid.rzpOrderId
                body.razorpay_signature = paid.signature
            }

            const res = await fetch(CHECKOUT_API, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify(body),
            })
            const json = await res.json()

            if (json?.success && json.data) {
                const d = json.data
                setOrder({
                    id: d.order_number,
                    amount: d.total_amount,
                    items: totalItems,
                    method: String(d.payment_method).toLowerCase() === 'online' ? 'online' : 'cod',
                    paymentId: paid ? paid.paymentId : null,
                    rzpOrderId: paid ? paid.rzpOrderId : null,
                    signature: paid ? paid.signature : null,
                    slotText: d.delivery_slot || (slot !== null ? slotLabel(slot) : null),
                    otp: d.otp || null,
                    name: form.name.trim(),
                    address: `${form.address.trim()}, ${form.city.trim()}, ${form.state.trim()}, ${form.country.trim()} - ${form.zip_code.trim()}`,
                })
                setPaidInfo(null)
                AsyncStorage.removeItem(CART_KEY).catch(() => {})
                setStep('success')
            } else {
                fail(json?.message || 'Could not place the order')
            }
        } catch (e) {
            fail('Network or server error. Please try again.')
        } finally {
            setPlacingOrder(false)
        }
    }

    const handleContinue = () => {
        // Address select hona zaroori hai
        if (!selectedAddr) {
            setErrors({ addr: 'Please select a delivery address' })
            return
        }
        if (!validate()) return
        setSlot(null)
        setPayError('')
        setStep('slot')
    }

    const handleProceedToPay = async () => {
        if (slot === null) return
        if (creatingRazorpayOrder || placingOrder) return
        setPayError('')
        if (form.payment_method === 'cod') {
            submitOrder('cod')
        } else if (paidInfo) {
            submitOrder('online', paidInfo)
        } else {
            const id = await createRazorpayOrder()
            if (!id) return
            setWebLoading(true)
            setStep('pay')
        }
    }

    const handleWebMessage = (event) => {
        try {
            const data = JSON.parse(event.nativeEvent.data)
            if (data.status === 'ready') {
                setWebLoading(false)
            } else if (data.status === 'success') {
                const paid = {
                    paymentId: data.paymentId,
                    rzpOrderId: data.orderId,
                    signature: data.signature,
                }
                setPaidInfo(paid)
                submitOrder('online', paid)
            } else if (data.status === 'dismiss') {
                setPayError('Payment cancelled. You can try again.')
                setStep('slot')
            } else if (data.status === 'failed') {
                setPayError(data.message || 'Payment failed. Please try again.')
                setStep('slot')
            }
        } catch (err) {
            setPayError('Something went wrong. Please try again.')
            setStep('slot')
        }
    }

    const handleShouldStart = (req) => {
        const url = req.url || ''
        if (url.startsWith('http') || url.startsWith('about:') || url.startsWith('data:')) return true
        Linking.openURL(url).catch(() => {})
        return false
    }

    const buildRazorpayHtml = () => {
        const options = {
            key: RAZORPAY_KEY_ID,
            amount: String(amountInPaise),
            currency: 'INR',
            order_id: razorpayOrderId || '',
            name: STORE_NAME,
            description: `Order payment (${totalItems} item${totalItems !== 1 ? 's' : ''})`,
            timeout: 300,
            prefill: {
                name: form.name.trim(),
                email: form.email.trim(),
                contact: form.phone.trim(),
            },
            notes: {
                delivery_slot: slot !== null ? slotLabel(slot) : '',
                address: `${form.address.trim()}, ${form.city.trim()}, ${form.state.trim()}, ${form.country.trim()} - ${form.zip_code.trim()}`,
                note: form.note.trim(),
                coupon_code: appliedCoupon ? appliedCoupon.code : '',
            },
            theme: { color: '#F8CB46' },
        }
        const optionsJson = JSON.stringify(options).replace(/</g, '\\u003c')

        return `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  html,body{height:100%;margin:0;background:#FFF8DC;font-family:sans-serif;}
  .wrap{height:100%;display:flex;align-items:center;justify-content:center;color:#5A4300;font-weight:700;}
</style>
</head>
<body>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
  function send(obj){ window.ReactNativeWebView.postMessage(JSON.stringify(obj)); }
  var options = ${optionsJson};
  options.handler = function(r){
    send({
      status: 'success',
      paymentId: r.razorpay_payment_id,
      orderId: r.razorpay_order_id,
      signature: r.razorpay_signature
    });
  };
  options.modal = { ondismiss: function(){ send({ status: 'dismiss' }); } };
  window.onload = function(){
    try {
      var rzp = new Razorpay(options);
      rzp.on('payment.failed', function(resp){
        send({ status: 'failed', message: resp && resp.error ? resp.error.description : '' });
      });
      rzp.open();
      setTimeout(function(){ send({ status: 'ready' }); }, 1800);
    } catch (e) {
      send({ status: 'failed', message: 'Unable to open payment window' });
    }
  };
</script>
</body>
</html>`
    }

    const handleModalBack = () => {
        if (creatingRazorpayOrder || placingOrder) return
        if (step === 'form') setCheckoutVisible(false)
        else if (step === 'slot') setStep('form')
        else if (step === 'pay') setStep('slot')
        else if (step === 'success') handleSuccessDone()
    }

    const handleSuccessDone = () => {
        setCart([])
        removeCoupon()
        setCheckoutVisible(false)
        setForm(EMPTY_FORM)
        setSlot(null)
        setOrder(null)
        setRazorpayOrderId(null)
        setPaidInfo(null)
        setStep('form')
        setPincodeError('')
        lastFetchedPincode.current = ''
        router.back()
    }

    useEffect(() => {
        const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow'
        const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide'
        const s = Keyboard.addListener(showEvt, (e) => setKeyboardH(e.endCoordinates.height))
        const h = Keyboard.addListener(hideEvt, () => setKeyboardH(0))
        return () => {
            s.remove()
            h.remove()
        }
    }, [])

    const androidKbOffset =
        Platform.OS === 'android' && keyboardH > 0 && rootH >= rootFullH.current - 40 ? keyboardH : 0

    const scrollKbPad = Platform.OS === 'ios' ? keyboardH : androidKbOffset

    useEffect(() => {
        if (!checkoutVisible) return undefined
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            handleModalBack()
            return true
        })
        return () => sub.remove()
    })

    const slots = []
    for (let h = SLOT_FIRST_HOUR; h <= SLOT_LAST_HOUR; h++) {
        slots.push({ hour: h, available: true })
    }
    const anySlotAvailable = slots.some((s) => s.available)
    const todayText = new Date().toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
    })

    /* ---------- Small render helpers ---------- */
    const renderField = (key, label, props = {}) => (
        <View style={[styles.ckFieldWrap, props.style]}>
            <Text style={styles.ckLabel}>{label}</Text>
            <TextInput
                value={form[key]}
                onChangeText={(t) => setField(key, t)}
                placeholder={props.placeholder}
                placeholderTextColor="#B5A877"
                keyboardType={props.keyboardType || 'default'}
                autoCapitalize={props.autoCapitalize || 'sentences'}
                maxLength={props.maxLength}
                multiline={props.multiline}
                editable={props.editable !== false}
                style={[
                    styles.ckInput,
                    props.multiline && styles.ckInputMulti,
                    errors[key] && styles.ckInputError,
                    props.editable === false && styles.ckInputReadonly,
                ]}
            />
            {errors[key] ? <Text style={styles.ckErrorText}>{errors[key]}</Text> : null}
            {props.children}
        </View>
    )

    const renderModalHeader = (title, sub, onBack) => (
        <View style={styles.ckHeader}>
            <TouchableOpacity onPress={onBack} style={styles.ckBackBtn} hitSlop={10}>
                <Text style={styles.ckBackArrow}>←</Text>
            </TouchableOpacity>
            <View style={styles.headerTitleWrap}>
                <Text style={styles.ckBarTitle}>{title}</Text>
                {sub ? <Text style={styles.ckBarSub}>{sub}</Text> : null}
            </View>
        </View>
    )

    // Saved address card (sirf select, edit nahi)
    const renderAddressCard = (a) => {
        const active = a.id === selectedId
        return (
            <TouchableOpacity
                key={a.id}
                activeOpacity={0.85}
                onPress={() => selectAddress(a)}
                style={[styles.ckAddrCard, active && styles.ckAddrCardActive]}
            >
                <View style={styles.ckAddrTop}>
                    <View style={styles.ckAddrPill}>
                        <Text style={styles.ckAddrPillText}>
                            {labelEmoji(a.label)} {a.label || 'Other'}
                        </Text>
                    </View>
                    {a.isDefault ? (
                        <View style={styles.ckAddrDefault}>
                            <Text style={styles.ckAddrDefaultText}>Default</Text>
                        </View>
                    ) : null}
                    <View style={{ flex: 1 }} />
                    <View style={[styles.ckRadio2, active && styles.ckRadio2Active]}>
                        {active ? <View style={styles.ckRadioDot} /> : null}
                    </View>
                </View>

                <Text style={styles.ckAddrName}>{a.name}</Text>
                <Text style={styles.ckAddrLine}>📞 +91 {a.phone}</Text>
                <Text style={styles.ckAddrLine}>🏠 {a.address}</Text>
                <Text style={styles.ckAddrLine}>
                    📍 {a.city}, {a.state} - {a.pincode}
                </Text>
            </TouchableOpacity>
        )
    }

    const slotBtnBusy = creatingRazorpayOrder || placingOrder
    const firstError = Object.values(errors).find(Boolean)
    const sortedAddresses = [...addresses].sort((x, y) => Number(!!y.isDefault) - Number(!!x.isDefault))
    const totalSaving = productDiscount + couponDiscount

    return (
        <SafeAreaView
            style={{ flex: 1, backgroundColor: '#FFFFFF' }}
            edges={['bottom', 'left', 'right']}
            onLayout={(e) => {
                const h = e.nativeEvent.layout.height
                setRootH(h)
                if (h > rootFullH.current) rootFullH.current = h
            }}
        >
            <StatusBar barStyle="dark-content" backgroundColor={PRIMARY} />

            {/* Header */}
            <LinearGradient
                colors={['#F8CB46', '#FADB74', '#FDF0BE']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={styles.header}
                onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}
            >
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
                    <Text style={styles.backArrow}>←</Text>
                </TouchableOpacity>

                <View style={styles.headerTitleWrap}>
                    <Text style={styles.headerTitle}>Review Cart</Text>
                    <Text style={styles.headerSub}>{totalItems} ITEM{totalItems !== 1 ? 'S' : ''}</Text>
                </View>

                <TouchableOpacity style={styles.clearCartBtn} onPress={clearCart}>
                    <Text style={styles.clearCartText}>Clear Cart</Text>
                    <Text style={styles.cartIcon}>🛒</Text>
                </TouchableOpacity>
            </LinearGradient>

            {cartLoading ? (
                <View style={styles.emptyCartWrap}>
                    <ActivityIndicator size="large" color={PRIMARY} />
                </View>
            ) : cart.length === 0 ? (
                <View style={styles.emptyCartWrap}>
                    <View style={styles.emptyCircle}>
                        <Text style={styles.emptyCartIcon}>🛒</Text>
                    </View>
                    <Text style={styles.emptyCartText}>Your cart is empty</Text>
                </View>
            ) : (
                <>
                    <ScrollView
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                        contentContainerStyle={styles.scrollContent}
                    >
                        {cart.map((item) => (
                            <View key={item.id} style={styles.cartItemRow}>
                                <View style={styles.cartImageWrap}>
                                    {item.offBadge ? (
                                        <View style={styles.offBadge}>
                                            <Text style={styles.offBadgeText}>{item.offBadge}</Text>
                                        </View>
                                    ) : null}
                                    <Image source={{ uri: item.image }} style={styles.cartImage} resizeMode="contain" />
                                </View>

                                <View style={styles.cartInfoWrap}>
                                    <Text style={styles.cartItemName}>{item.name}</Text>
                                    <Text style={styles.cartItemQty}>{item.qtyLabel}</Text>
                                </View>

                                <View style={styles.cartPriceWrap}>
                                    <Text style={styles.cartPrice}>₹ {item.price.toFixed(2)}</Text>
                                    {item.mrp > item.price ? <Text style={styles.cartMrp}>₹ {item.mrp}</Text> : null}

                                    <View style={styles.stepper}>
                                        <TouchableOpacity style={styles.stepperBtn} onPress={() => decreaseQty(item.id)}>
                                            <Text style={styles.stepperBtnText}>−</Text>
                                        </TouchableOpacity>
                                        <Text style={styles.stepperValue}>{item.quantity}</Text>
                                        <TouchableOpacity style={styles.stepperBtn} onPress={() => increaseQty(item.id)}>
                                            <Text style={styles.stepperBtnText}>+</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            </View>
                        ))}

                        {/* ===== Coupon ===== */}
                        <View style={styles.couponCard}>
                            <TouchableOpacity
                                style={styles.couponHeadRow}
                                activeOpacity={appliedCoupon ? 1 : 0.7}
                                onPress={toggleCouponBox}
                            >
                                <Text style={styles.couponHeading}>🏷️ Have a coupon?</Text>
                                {!appliedCoupon ? (
                                    <Text style={styles.couponArrow}>{couponOpen ? '▲' : '▼'}</Text>
                                ) : null}
                            </TouchableOpacity>

                            {appliedCoupon ? (
                                <View style={[styles.couponAppliedRow, styles.couponBody]}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.couponAppliedCode}>✓ {appliedCoupon.code} applied</Text>
                                        <Text style={styles.couponAppliedSub}>
                                            You saved {money(couponDiscount)} on this order
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.couponRemoveBtn}
                                        activeOpacity={0.85}
                                        onPress={removeCoupon}
                                    >
                                        <Text style={styles.couponRemoveText}>Remove</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : couponOpen ? (
                                <View style={[styles.couponInputRow, styles.couponBody]}>
                                    <TextInput
                                        value={couponInput}
                                        onChangeText={(t) => {
                                            setCouponInput(t.toUpperCase())
                                            if (couponError) setCouponError('')
                                        }}
                                        placeholder="Enter coupon code"
                                        placeholderTextColor="#B5A877"
                                        autoCapitalize="characters"
                                        autoCorrect={false}
                                        editable={!couponLoading}
                                        style={[styles.couponInput, couponError ? styles.ckInputError : null]}
                                    />
                                    <TouchableOpacity
                                        style={[styles.couponApplyBtn, couponLoading && styles.ckPrimaryBtnDisabled]}
                                        activeOpacity={0.85}
                                        disabled={couponLoading}
                                        onPress={applyCoupon}
                                    >
                                        {couponLoading ? (
                                            <ActivityIndicator size="small" color={ON_PRIMARY} />
                                        ) : (
                                            <Text style={styles.couponApplyText}>Apply</Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            ) : null}

                            {couponOpen && couponError ? <Text style={styles.ckErrorText}>{couponError}</Text> : null}
                        </View>

                        <View style={styles.billCard}>
                            <Text style={styles.billHeading}>Bill Details</Text>

                            <View style={styles.billRow}>
                                <Text style={styles.billLabel}>Gross Sale Value</Text>
                                <Text style={styles.billValue}>₹ {grossSaleValue.toFixed(2).replace(/\.00$/, '')}</Text>
                            </View>

                            <View style={styles.billRow}>
                                <Text style={styles.billLabel}>Product Discount(-)</Text>
                                <Text style={styles.billValue}>₹ {productDiscount.toFixed(2).replace(/\.00$/, '')}</Text>
                            </View>

                            {couponDiscount > 0 && (
                                <View style={styles.billRow}>
                                    <Text style={styles.billLabel}>Coupon Discount(-)</Text>
                                    <Text style={styles.billValue}>₹ {couponDiscount.toFixed(2).replace(/\.00$/, '')}</Text>
                                </View>
                            )}

                            <View style={styles.billRow}>
                                <Text style={styles.billLabel}>Total Payable</Text>
                                <Text style={styles.billValue}>₹ {payable.toFixed(2).replace(/\.00$/, '')}</Text>
                            </View>

                            {totalSaving > 0 && (
                                <View style={styles.savingBanner}>
                                    <Text style={styles.savingBannerText}>
                                        YOU ARE SAVING ₹ {totalSaving.toFixed(2).replace(/\.00$/, '')}
                                    </Text>
                                </View>
                            )}
                        </View>
                    </ScrollView>

                    <TouchableOpacity style={styles.completeBtn} activeOpacity={0.85} onPress={openCheckout}>
                        <Text style={styles.completeBtnText}>Checkout</Text>
                    </TouchableOpacity>
                </>
            )}

            {/* ================= CHECKOUT MODAL ================= */}
            {checkoutVisible && (
                <View style={[styles.ckOverlay, { top: headerH }]}>

                    {/* ---------- STEP 1: SELECT ADDRESS + PAYMENT ---------- */}
                    {step === 'form' && (
                        <KeyboardAvoidingView style={{ flex: 1 }}>
                            {renderModalHeader('Delivery Details', 'SELECT YOUR ADDRESS', handleModalBack)}

                            <ScrollView
                                showsVerticalScrollIndicator={false}
                                keyboardShouldPersistTaps="handled"
                                contentContainerStyle={[styles.ckScroll, { paddingBottom: 24 + scrollKbPad }]}
                            >
                                <Text style={styles.ckLabel}>Delivery Address</Text>

                                {addrLoading ? (
                                    <View style={styles.ckAddrLoader}>
                                        <ActivityIndicator size="small" color={PRIMARY_TEXT} />
                                    </View>
                                ) : addresses.length === 0 ? (
                                    /* ----- Koi address save nahi ----- */
                                    <View style={styles.ckNoAddr}>
                                        <View style={styles.ckNoAddrCircle}>
                                            <Text style={styles.ckNoAddrIcon}>📍</Text>
                                        </View>
                                        <Text style={styles.ckNoAddrTitle}>No saved address</Text>
                                        <Text style={styles.ckNoAddrSub}>
                                            Add a delivery address to continue with your order.
                                        </Text>
                                        <TouchableOpacity
                                            style={styles.ckNoAddrBtn}
                                            activeOpacity={0.85}
                                            onPress={goToAddAddress}
                                        >
                                            <Text style={styles.ckNoAddrBtnText}>+ Add Address</Text>
                                        </TouchableOpacity>
                                    </View>
                                ) : (
                                    <>
                                        {sortedAddresses.map(renderAddressCard)}

                                        <TouchableOpacity
                                            style={styles.ckAddMore}
                                            activeOpacity={0.85}
                                            onPress={goToAddAddress}
                                        >
                                            <Text style={styles.ckAddMoreText}>+ Add / Manage Addresses</Text>
                                        </TouchableOpacity>
                                    </>
                                )}

                                {firstError ? (
                                    <View style={styles.ckErrorBanner}>
                                        <Text style={styles.ckErrorBannerText}>{firstError}</Text>
                                    </View>
                                ) : null}

                                {/* Payment method */}
                                <Text style={[styles.ckLabel, { marginTop: 8 }]}>Payment Method</Text>
                                <View style={styles.ckPayRow}>
                                    {[
                                        { key: 'cod', title: 'Cash on Delivery', sub: 'Pay when you receive', icon: '💵' },
                                        { key: 'online', title: 'Online Payment', sub: 'UPI / Card / Netbanking', icon: '💳' },
                                    ].map((m) => {
                                        const active = form.payment_method === m.key
                                        return (
                                            <TouchableOpacity
                                                key={m.key}
                                                activeOpacity={0.85}
                                                style={[styles.ckPayCard, active && styles.ckPayCardActive]}
                                                onPress={() => setField('payment_method', m.key)}
                                            >
                                                <Text style={styles.ckPayIcon}>{m.icon}</Text>
                                                <Text style={styles.ckPayTitle}>{m.title}</Text>
                                                <Text style={styles.ckPaySub}>{m.sub}</Text>
                                                <View style={[styles.ckRadio, active && styles.ckRadioActive]}>
                                                    {active ? <View style={styles.ckRadioDot} /> : null}
                                                </View>
                                            </TouchableOpacity>
                                        )
                                    })}
                                </View>

                                {renderField('note', 'Note (optional)', {
                                    placeholder: 'Any instruction for delivery...',
                                    multiline: true,
                                    style: { marginTop: 16 },
                                })}
                            </ScrollView>

                            <View style={styles.ckFooter}>
                                <View>
                                    <Text style={styles.ckFooterLabel}>Total Payable</Text>
                                    <Text style={styles.ckFooterAmount}>{money(payable)}</Text>
                                </View>
                                <TouchableOpacity
                                    style={[styles.ckPrimaryBtn, !selectedAddr && styles.ckPrimaryBtnDisabled]}
                                    activeOpacity={0.85}
                                    disabled={!selectedAddr}
                                    onPress={handleContinue}
                                >
                                    <Text style={styles.ckPrimaryBtnText}>Continue</Text>
                                </TouchableOpacity>
                            </View>
                        </KeyboardAvoidingView>
                    )}

                    {/* ---------- STEP 2: TIME SLOT ---------- */}
                    {step === 'slot' && (
                        <View style={{ flex: 1 }}>
                            {renderModalHeader('Select Delivery Slot', todayText.toUpperCase(), handleModalBack)}

                            <ScrollView contentContainerStyle={styles.ckScroll} showsVerticalScrollIndicator={false}>
                                {payError ? (
                                    <View style={styles.ckErrorBanner}>
                                        <Text style={styles.ckErrorBannerText}>{payError}</Text>
                                    </View>
                                ) : null}

                                <Text style={styles.ckSlotInfo}>
                                    Select a 1 hour delivery slot for today (7:00 AM to 10:00 PM) to continue.
                                </Text>

                                {anySlotAvailable ? (
                                    <View style={styles.ckSlotGrid}>
                                        {slots.map((s) => {
                                            const active = slot === s.hour
                                            return (
                                                <TouchableOpacity
                                                    key={s.hour}
                                                    disabled={!s.available}
                                                    activeOpacity={0.85}
                                                    onPress={() => setSlot(s.hour)}
                                                    style={[
                                                        styles.ckSlot,
                                                        active && styles.ckSlotActive,
                                                        !s.available && styles.ckSlotDisabled,
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.ckSlotText,
                                                            active && styles.ckSlotTextActive,
                                                            !s.available && styles.ckSlotTextDisabled,
                                                        ]}
                                                    >
                                                        {slotLabel(s.hour)}
                                                    </Text>
                                                </TouchableOpacity>
                                            )
                                        })}
                                    </View>
                                ) : (
                                    <View style={styles.ckNoSlot}>
                                        <Text style={styles.ckNoSlotTitle}>No slots left for today</Text>
                                        <Text style={styles.ckNoSlotSub}>
                                            All of today's slots are over. You can choose Cash on Delivery instead.
                                        </Text>
                                    </View>
                                )}
                            </ScrollView>

                            <View style={styles.ckFooter}>
                                <View>
                                    <Text style={styles.ckFooterLabel}>Total Payable</Text>
                                    <Text style={styles.ckFooterAmount}>{money(payable)}</Text>
                                </View>
                                <TouchableOpacity
                                    style={[
                                        styles.ckPrimaryBtn,
                                        (slot === null || slotBtnBusy) && styles.ckPrimaryBtnDisabled,
                                    ]}
                                    activeOpacity={0.85}
                                    disabled={slot === null || slotBtnBusy}
                                    onPress={handleProceedToPay}
                                >
                                    {slotBtnBusy ? (
                                        <ActivityIndicator size="small" color={ON_PRIMARY} />
                                    ) : (
                                        <Text style={styles.ckPrimaryBtnText}>
                                            {form.payment_method === 'cod'
                                                ? 'Place Order'
                                                : paidInfo
                                                ? 'Retry Order'
                                                : 'Pay Now'}
                                        </Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}

                    {/* ---------- STEP 3: RAZORPAY ---------- */}
                    {step === 'pay' && (
                        <View style={{ flex: 1 }}>
                            {renderModalHeader('Secure Payment', 'POWERED BY RAZORPAY', handleModalBack)}
                            <View style={{ flex: 1 }}>
                                <WebView
                                    originWhitelist={['*']}
                                    source={{ html: buildRazorpayHtml(), baseUrl: 'https://checkout.razorpay.com' }}
                                    javaScriptEnabled
                                    domStorageEnabled
                                    onMessage={handleWebMessage}
                                    onError={() => {
                                        setPayError('Network problem. Please check your internet and try again.')
                                        setStep('slot')
                                    }}
                                    onShouldStartLoadWithRequest={handleShouldStart}
                                    setSupportMultipleWindows={false}
                                    style={{ flex: 1, backgroundColor: PRIMARY_SOFT }}
                                />
                            </View>
                        </View>
                    )}

                    {/* ---------- STEP 4: SUCCESS ---------- */}
                    {step === 'success' && order && (
                        <View style={{ flex: 1 }}>
                            <ScrollView
                                contentContainerStyle={styles.ckSuccessScroll}
                                showsVerticalScrollIndicator={false}
                            >
                                <View style={styles.ckSuccessOuter}>
                                    <View style={styles.ckSuccessCircle}>
                                        <Text style={styles.ckSuccessTick}>✓</Text>
                                    </View>
                                </View>

                                <Text style={styles.ckSuccessTitle}>Order Placed Successfully!</Text>
                                <Text style={styles.ckSuccessSub}>
                                    Thank you, {order.name}. Your order has been confirmed and we will deliver it to you soon.
                                </Text>

                                <View style={styles.ckSummaryCard}>
                                    <View style={styles.ckSummaryRow}>
                                        <Text style={styles.ckSummaryKey}>Order ID</Text>
                                        <Text style={styles.ckSummaryVal}>{order.id}</Text>
                                    </View>
                                    <View style={styles.ckSummaryRow}>
                                        <Text style={styles.ckSummaryKey}>Items</Text>
                                        <Text style={styles.ckSummaryVal}>{order.items}</Text>
                                    </View>
                                    <View style={styles.ckSummaryRow}>
                                        <Text style={styles.ckSummaryKey}>Amount</Text>
                                        <Text style={styles.ckSummaryVal}>{money(order.amount)}</Text>
                                    </View>
                                    <View style={styles.ckSummaryRow}>
                                        <Text style={styles.ckSummaryKey}>Payment</Text>
                                        <Text style={styles.ckSummaryVal}>
                                            {order.method === 'cod' ? 'Cash on Delivery' : 'Paid Online'}
                                        </Text>
                                    </View>
                                    {order.paymentId ? (
                                        <View style={styles.ckSummaryRow}>
                                            <Text style={styles.ckSummaryKey}>Payment ID</Text>
                                            <Text style={[styles.ckSummaryVal, { fontSize: 14.5 }]}>{order.paymentId}</Text>
                                        </View>
                                    ) : null}
                                    {order.slotText ? (
                                        <View style={styles.ckSummaryRow}>
                                            <Text style={styles.ckSummaryKey}>Delivery Slot</Text>
                                            <Text style={styles.ckSummaryVal}>{order.slotText}</Text>
                                        </View>
                                    ) : null}
                                    {order.otp ? (
                                        <View style={styles.ckSummaryRow}>
                                            <Text style={styles.ckSummaryKey}>Delivery OTP</Text>
                                            <Text style={styles.ckSummaryVal}>{order.otp}</Text>
                                        </View>
                                    ) : null}
                                    <View style={[styles.ckSummaryRow, { borderBottomWidth: 0, alignItems: 'flex-start' }]}>
                                        <Text style={styles.ckSummaryKey}>Deliver to</Text>
                                        <Text style={[styles.ckSummaryVal, { flex: 1, marginLeft: 20 }]}>{order.address}</Text>
                                    </View>
                                </View>

                                {order.method === 'cod' ? (
                                    <View style={styles.ckSuccessNote}>
                                        <Text style={styles.ckSuccessNoteText}>
                                            Please keep {money(order.amount)} ready to pay in cash at the time of delivery.
                                        </Text>
                                    </View>
                                ) : null}
                            </ScrollView>

                            <View style={styles.ckSuccessFooter}>
                                <TouchableOpacity
                                    style={styles.ckSuccessBtn}
                                    activeOpacity={0.85}
                                    onPress={handleSuccessDone}
                                >
                                    <Text style={styles.ckPrimaryBtnText}>Continue Shopping</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}
                </View>
            )}

            {checkoutVisible && ((step === 'pay' && webLoading) || placingOrder) && (
                <View style={styles.ckWebLoader}>
                    <View style={styles.ckWebLoaderCircle}>
                        <ActivityIndicator size="large" color={ON_PRIMARY} />
                    </View>
                    <Text style={styles.ckWebLoaderText}>
                        {placingOrder ? 'Placing your order...' : 'Opening secure payment...'}
                    </Text>
                </View>
            )}
        </SafeAreaView>
    )
}

export default Bag

const styles = StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingTop: 30,
        paddingBottom: 16,
        borderBottomLeftRadius: 18,
        borderBottomRightRadius: 18,
    },
    backBtn: { paddingTop: 4, paddingRight: 10 },
    backArrow: { fontSize: 28, color: ON_PRIMARY, fontWeight: '900' },
    headerTitleWrap: { flex: 1 },
    headerTitle: { fontSize: 23, fontWeight: '900', color: ON_PRIMARY },
    headerSub: { fontSize: 16, fontWeight: '900', color: ON_PRIMARY_SUB, marginTop: 2 },
    clearCartBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255,255,255,0.55)',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 16,
    },
    clearCartText: { fontSize: 16, fontWeight: '900', color: ON_PRIMARY, marginRight: 6 },
    cartIcon: { fontSize: 18 },

    scrollContent: { paddingBottom: 100 },

    cartItemRow: {
        flexDirection: 'row',
        backgroundColor: PRIMARY_SOFT,
        marginHorizontal: 14,
        marginTop: 16,
        borderRadius: 14,
        padding: 12,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
    },
    cartImageWrap: {
        width: 78,
        height: 78,
        backgroundColor: '#FFFFFF',
        borderRadius: 10,
        position: 'relative',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
    },
    offBadge: {
        position: 'absolute',
        top: 0,
        left: 0,
        backgroundColor: PRIMARY,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderBottomRightRadius: 8,
        zIndex: 2,
    },
    offBadgeText: { color: ON_PRIMARY, fontSize: 11, fontWeight: '900' },
    cartImage: { width: '80%', height: '80%' },
    cartInfoWrap: { flex: 1, marginLeft: 12, justifyContent: 'center' },
    cartItemName: { fontSize: 17, fontWeight: '900', color: ON_PRIMARY, lineHeight: 23 },
    cartItemQty: { fontSize: 14, fontWeight: '900', color: PRIMARY_TEXT, marginTop: 4 },
    cartPriceWrap: { alignItems: 'flex-end', justifyContent: 'center' },
    cartPrice: { fontSize: 18, fontWeight: '900', color: ON_PRIMARY },
    cartMrp: {
        fontSize: 14,
        fontWeight: '900',
        color: '#999',
        textDecorationLine: 'line-through',
        marginTop: 1,
    },
    stepper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: PRIMARY,
        borderRadius: 8,
        marginTop: 8,
        overflow: 'hidden',
    },
    stepperBtn: { width: 26, height: 28, justifyContent: 'center', alignItems: 'center' },
    stepperBtnText: { fontSize: 18, fontWeight: '900', color: ON_PRIMARY },
    stepperValue: { fontSize: 16, fontWeight: '900', color: ON_PRIMARY, minWidth: 20, textAlign: 'center' },

    emptyCartWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    emptyCircle: {
        width: 110,
        height: 110,
        borderRadius: 55,
        backgroundColor: PRIMARY_LIGHT,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 14,
    },
    emptyCartIcon: { fontSize: 54 },
    emptyCartText: { fontSize: 19, fontWeight: '900', color: ON_PRIMARY_SUB },

    /* ===== Coupon ===== */
    couponCard: {
        marginHorizontal: 14,
        marginTop: 20,
        backgroundColor: PRIMARY_SOFT,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        padding: 14,
    },
    couponHeadRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    couponHeading: { fontSize: 17, fontWeight: '900', color: ON_PRIMARY },
    couponArrow: { fontSize: 13, fontWeight: '900', color: PRIMARY_TEXT },
    couponBody: { marginTop: 10 },
    couponInputRow: { flexDirection: 'row', alignItems: 'center' },
    couponInput: {
        flex: 1,
        backgroundColor: '#FFFFFF',
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 11,
        fontSize: 16,
        fontWeight: '900',
        color: ON_PRIMARY,
        marginRight: 10,
    },
    couponApplyBtn: {
        backgroundColor: PRIMARY,
        borderRadius: 12,
        paddingHorizontal: 22,
        paddingVertical: 13,
        minWidth: 84,
        alignItems: 'center',
        justifyContent: 'center',
    },
    couponApplyText: { fontSize: 16, fontWeight: '900', color: ON_PRIMARY },
    couponAppliedRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#ECFDF3',
        borderWidth: 1.5,
        borderColor: '#BFE6CF',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    couponAppliedCode: { fontSize: 16, fontWeight: '900', color: '#1B8E3D' },
    couponAppliedSub: { fontSize: 13.5, fontWeight: '900', color: '#14513A', marginTop: 2 },
    couponRemoveBtn: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1.5,
        borderColor: ERROR,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 6,
        marginLeft: 10,
    },
    couponRemoveText: { fontSize: 14, fontWeight: '900', color: ERROR },

    billCard: {
        marginHorizontal: 14,
        marginTop: 26,
        backgroundColor: PRIMARY_SOFT,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        paddingTop: 14,
        overflow: 'hidden',
    },
    billHeading: { fontSize: 20, fontWeight: '900', color: ON_PRIMARY, marginHorizontal: 14, marginBottom: 12 },
    billRow: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 14, marginBottom: 10 },
    billLabel: { fontSize: 16, fontWeight: '900', color: ON_PRIMARY_SUB },
    billValue: { fontSize: 16, fontWeight: '900', color: ON_PRIMARY },
    savingBanner: { backgroundColor: ON_PRIMARY, paddingVertical: 10, marginTop: 4 },
    savingBannerText: {
        color: PRIMARY,
        fontSize: 16,
        fontWeight: '900',
        textAlign: 'center',
        letterSpacing: 0.5,
    },

    completeBtn: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: PRIMARY,
        paddingVertical: 18,
        alignItems: 'center',
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: -3 },
        elevation: 8,
    },
    completeBtnText: { color: ON_PRIMARY, fontSize: 19, fontWeight: '900', letterSpacing: 0.3 },

    ckOverlay: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: '#FFFFFF',
        zIndex: 20,
        elevation: 20,
    },
    ckHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingTop: 16,
        paddingBottom: 12,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1.5,
        borderBottomColor: PRIMARY_BORDER,
    },
    ckBackBtn: {
        width: 38,
        height: 38,
        borderRadius: 19,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    ckBackArrow: { fontSize: 22, color: ON_PRIMARY, fontWeight: '900', marginTop: -1 },
    ckBarTitle: { fontSize: 20, fontWeight: '900', color: ON_PRIMARY },
    ckBarSub: { fontSize: 14, fontWeight: '900', color: PRIMARY_TEXT, marginTop: 1 },
    ckScroll: { paddingHorizontal: 14, paddingTop: 18, paddingBottom: 24 },
    ckRow: { flexDirection: 'row' },
    ckFieldWrap: { marginBottom: 14 },
    ckLabel: { fontSize: 16, fontWeight: '900', color: ON_PRIMARY, marginBottom: 6 },
    ckInput: {
        backgroundColor: PRIMARY_SOFT,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 17,
        fontWeight: '900',
        color: ON_PRIMARY,
    },
    ckInputMulti: { minHeight: 78, textAlignVertical: 'top' },
    ckInputError: { borderColor: ERROR, backgroundColor: '#FFF5F6' },
    ckInputReadonly: { backgroundColor: '#F2F2F2', color: '#555' },
    ckErrorText: { color: ERROR, fontSize: 14.5, fontWeight: '900', marginTop: 4 },
    ckAutoFillHint: { color: '#2E7D32', fontSize: 13.5, fontWeight: '900', marginTop: 4 },
    ckZipLabelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },

    /* ===== Saved address select ===== */
    ckAddrLoader: { paddingVertical: 28, alignItems: 'center' },
    ckAddrCard: {
        backgroundColor: PRIMARY_SOFT,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        borderRadius: 14,
        padding: 12,
        marginBottom: 12,
    },
    ckAddrCardActive: { backgroundColor: PRIMARY_LIGHT, borderColor: PRIMARY },
    ckAddrTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
    ckAddrPill: {
        backgroundColor: PRIMARY,
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    ckAddrPillText: { fontSize: 13.5, fontWeight: '900', color: ON_PRIMARY },
    ckAddrDefault: {
        backgroundColor: '#ECFDF3',
        borderRadius: 10,
        paddingHorizontal: 8,
        paddingVertical: 3,
        marginLeft: 8,
    },
    ckAddrDefaultText: { fontSize: 12.5, fontWeight: '900', color: '#1B8E3D' },
    ckRadio2: {
        width: 22,
        height: 22,
        borderRadius: 11,
        borderWidth: 2,
        borderColor: PRIMARY_BORDER,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
    },
    ckRadio2Active: { borderColor: ON_PRIMARY },
    ckAddrName: { fontSize: 17, fontWeight: '900', color: ON_PRIMARY, marginBottom: 4 },
    ckAddrLine: { fontSize: 15, fontWeight: '900', color: ON_PRIMARY_SUB, lineHeight: 22, marginTop: 2 },
    ckAddMore: {
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: PRIMARY,
        backgroundColor: PRIMARY_SOFT,
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        marginBottom: 6,
    },
    ckAddMoreText: { fontSize: 15.5, fontWeight: '900', color: PRIMARY_TEXT },

    ckNoAddr: {
        backgroundColor: PRIMARY_SOFT,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        borderRadius: 16,
        paddingVertical: 26,
        paddingHorizontal: 18,
        alignItems: 'center',
        marginBottom: 8,
    },
    ckNoAddrCircle: {
        width: 70,
        height: 70,
        borderRadius: 35,
        backgroundColor: PRIMARY_LIGHT,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    ckNoAddrIcon: { fontSize: 32 },
    ckNoAddrTitle: { fontSize: 18, fontWeight: '900', color: ON_PRIMARY },
    ckNoAddrSub: {
        fontSize: 15,
        fontWeight: '900',
        color: ON_PRIMARY_SUB,
        textAlign: 'center',
        lineHeight: 22,
        marginTop: 6,
    },
    ckNoAddrBtn: {
        backgroundColor: PRIMARY,
        borderRadius: 14,
        paddingHorizontal: 28,
        paddingVertical: 13,
        marginTop: 16,
    },
    ckNoAddrBtnText: { fontSize: 16.5, fontWeight: '900', color: ON_PRIMARY, letterSpacing: 0.3 },

    ckPayRow: { flexDirection: 'row', marginTop: 2 },
    ckPayCard: {
        flex: 1,
        backgroundColor: PRIMARY_SOFT,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        borderRadius: 14,
        padding: 12,
        marginRight: 10,
    },
    ckPayCardActive: { backgroundColor: PRIMARY_LIGHT, borderColor: PRIMARY },
    ckPayIcon: { fontSize: 26 },
    ckPayTitle: { fontSize: 16.5, fontWeight: '900', color: ON_PRIMARY, marginTop: 6 },
    ckPaySub: { fontSize: 14, fontWeight: '900', color: PRIMARY_TEXT, marginTop: 2 },
    ckRadio: {
        position: 'absolute',
        top: 10,
        right: 10,
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 2,
        borderColor: PRIMARY_BORDER,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
    },
    ckRadioActive: { borderColor: ON_PRIMARY },
    ckRadioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: ON_PRIMARY },

    ckFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: Platform.OS === 'ios' ? 30 : 14,
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
        backgroundColor: '#FFFFFF',
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: -3 },
        elevation: 10,
    },
    ckFooterLabel: { fontSize: 14.5, fontWeight: '900', color: PRIMARY_TEXT },
    ckFooterAmount: { fontSize: 23, fontWeight: '900', color: ON_PRIMARY },
    ckPrimaryBtn: {
        backgroundColor: PRIMARY,
        borderRadius: 14,
        paddingHorizontal: 34,
        paddingVertical: 15,
        minWidth: 140,
        alignItems: 'center',
        shadowColor: PRIMARY,
        shadowOpacity: 0.5,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
        elevation: 3,
    },
    ckPrimaryBtnDisabled: { opacity: 0.45 },
    ckPrimaryBtnText: { color: ON_PRIMARY, fontSize: 18, fontWeight: '900', letterSpacing: 0.3 },

    ckSlotInfo: { fontSize: 16, fontWeight: '900', color: ON_PRIMARY_SUB, marginBottom: 16, lineHeight: 23 },
    ckSlotGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
    ckSlot: {
        width: '48%',
        backgroundColor: PRIMARY_SOFT,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginBottom: 12,
    },
    ckSlotActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
    ckSlotDisabled: { backgroundColor: '#F4F4F4', borderColor: '#E6E6E6' },
    ckSlotText: { fontSize: 15.5, fontWeight: '900', color: ON_PRIMARY },
    ckSlotTextActive: { color: ON_PRIMARY },
    ckSlotTextDisabled: { color: '#B5B5B5', textDecorationLine: 'line-through' },
    ckNoSlot: {
        backgroundColor: PRIMARY_SOFT,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        borderRadius: 14,
        padding: 18,
        alignItems: 'center',
    },
    ckNoSlotTitle: { fontSize: 18, fontWeight: '900', color: ON_PRIMARY },
    ckNoSlotSub: {
        fontSize: 15.5,
        fontWeight: '900',
        color: ON_PRIMARY_SUB,
        marginTop: 6,
        textAlign: 'center',
        lineHeight: 22,
    },
    ckErrorBanner: {
        backgroundColor: '#FFF0F2',
        borderWidth: 1.5,
        borderColor: '#FFC9D0',
        borderRadius: 12,
        padding: 12,
        marginBottom: 14,
    },
    ckErrorBannerText: { color: ERROR, fontSize: 15.5, fontWeight: '900' },

    ckWebLoader: {
        ...StyleSheet.absoluteFillObject,
        zIndex: 40,
        elevation: 40,
        backgroundColor: PRIMARY_SOFT,
        justifyContent: 'center',
        alignItems: 'center',
    },
    ckWebLoaderCircle: {
        width: 84,
        height: 84,
        borderRadius: 42,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: PRIMARY,
        shadowOpacity: 0.6,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
        elevation: 6,
    },
    ckWebLoaderText: { marginTop: 16, fontSize: 17, fontWeight: '900', color: ON_PRIMARY_SUB },

    ckSuccessScroll: { paddingHorizontal: 18, paddingTop: 28, paddingBottom: 24, alignItems: 'center' },
    ckSuccessOuter: {
        width: 130,
        height: 130,
        borderRadius: 65,
        backgroundColor: PRIMARY_LIGHT,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 22,
    },
    ckSuccessCircle: {
        width: 94,
        height: 94,
        borderRadius: 47,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: PRIMARY,
        shadowOpacity: 0.6,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
    },
    ckSuccessTick: { fontSize: 54, fontWeight: '900', color: ON_PRIMARY, marginTop: -4 },
    ckSuccessTitle: { fontSize: 26, fontWeight: '900', color: ON_PRIMARY, textAlign: 'center' },
    ckSuccessSub: {
        fontSize: 16.5,
        fontWeight: '900',
        color: ON_PRIMARY_SUB,
        textAlign: 'center',
        marginTop: 8,
        lineHeight: 24,
        paddingHorizontal: 6,
    },
    ckSummaryCard: {
        alignSelf: 'stretch',
        backgroundColor: PRIMARY_SOFT,
        borderWidth: 1.5,
        borderColor: PRIMARY_BORDER,
        borderRadius: 16,
        marginTop: 24,
        overflow: 'hidden',
    },
    ckSummaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 13,
        borderBottomWidth: 1,
        borderBottomColor: PRIMARY_BORDER,
    },
    ckSummaryKey: { fontSize: 16, fontWeight: '900', color: PRIMARY_TEXT },
    ckSummaryVal: { fontSize: 16.5, fontWeight: '900', color: ON_PRIMARY, textAlign: 'right' },
    ckSuccessNote: {
        alignSelf: 'stretch',
        backgroundColor: ON_PRIMARY,
        borderRadius: 12,
        padding: 14,
        marginTop: 16,
    },
    ckSuccessNoteText: {
        color: PRIMARY,
        fontSize: 15.5,
        fontWeight: '900',
        textAlign: 'center',
        lineHeight: 22,
    },
    ckSuccessFooter: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 30 : 16 },
    ckSuccessBtn: {
        backgroundColor: PRIMARY,
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
        shadowColor: PRIMARY,
        shadowOpacity: 0.5,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
        elevation: 3,
    },
})