import React, { useMemo, useState } from 'react'
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ScrollView,
  Platform,
  Linking,
  Alert,
} from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'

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

// ⚠️ Apni real support details yaha daalo
const SUPPORT_PHONE = '+910000000000' // call ke liye (country code ke saath)
const SUPPORT_WHATSAPP = '910000000000' // WhatsApp ke liye (+ ke bina)
const SUPPORT_EMAIL = 'support@example.com'
const SUPPORT_HOURS = '7:00 AM - 10:00 PM, all days'

const FAQS = [
  {
    q: 'Which areas do you deliver to?',
    a: 'Right now we deliver only in pincodes 221705 and 221706. When you add an address, we check the pincode automatically.',
  },
  {
    q: 'What are the delivery timings?',
    a: 'You can choose a 1 hour delivery slot between 7:00 AM and 10:00 PM at checkout.',
  },
  {
    q: 'What payment methods are available?',
    a: 'You can pay with Cash on Delivery or pay online using UPI, card or netbanking through Razorpay.',
  },
  {
    q: 'What is the Delivery OTP?',
    a: 'Each order gets a 4 digit OTP. Share it with the delivery person only when you receive your order. You can see it in My Orders.',
  },
  {
    q: 'How can I track my order?',
    a: 'Open Profile > My Orders. Every order shows its current status (Pending, Confirmed, Shipped, Delivered) and a progress view.',
  },
  {
    q: 'Can I save more than one address?',
    a: 'Yes. Go to Profile > Delivery Address to add, edit or delete addresses and to set a default one. At checkout you can pick any saved address.',
  },
  {
    q: 'My online payment was deducted but the order failed. What should I do?',
    a: 'Do not pay again. Tap "Retry Order" on the slot screen if it appears, or contact us with your Payment ID and we will sort it out.',
  },
  {
    q: 'How do I cancel or change an order?',
    a: 'Please contact us as soon as possible with your order number. Orders that are already shipped may not be changed.',
  },
]

/* ================================================================
   Components - component ke BAHAR defined hain
   ================================================================ */
const ContactTile = ({ icon, label, sub, color, bg, onPress }) => (
  <TouchableOpacity style={styles.tile} onPress={onPress} activeOpacity={0.85}>
    <View style={[styles.tileIcon, { backgroundColor: bg }]}>
      <Ionicons name={icon} size={22} color={color} />
    </View>
    <Text style={styles.tileLabel}>{label}</Text>
    <Text style={styles.tileSub} numberOfLines={1}>
      {sub}
    </Text>
  </TouchableOpacity>
)

const QuickLink = ({ icon, title, onPress }) => (
  <TouchableOpacity style={styles.quickRow} onPress={onPress} activeOpacity={0.85}>
    <View style={styles.quickIcon}>
      <Ionicons name={icon} size={18} color={ON_PRIMARY} />
    </View>
    <Text style={styles.quickTitle}>{title}</Text>
    <Ionicons name="chevron-forward" size={18} color={PRIMARY_TEXT} />
  </TouchableOpacity>
)

const FaqItem = ({ item, open, onToggle }) => (
  <View style={[styles.faq, open && styles.faqOpen]}>
    <TouchableOpacity style={styles.faqHead} onPress={onToggle} activeOpacity={0.8}>
      <View style={styles.faqQ}>
        <Ionicons name="help-circle" size={20} color={PRIMARY_TEXT} />
        <Text style={styles.faqQText}>{item.q}</Text>
      </View>
      <Ionicons
        name={open ? 'chevron-up' : 'chevron-down'}
        size={20}
        color={PRIMARY_TEXT}
      />
    </TouchableOpacity>
    {open ? <Text style={styles.faqA}>{item.a}</Text> : null}
  </View>
)

/* ================================================================
   Screen
   ================================================================ */
const HelpSupport = () => {
  const router = useRouter()
  const [openIdx, setOpenIdx] = useState(null)
  const [query, setQuery] = useState('')

  const openLink = async (url, failMsg) => {
    try {
      await Linking.openURL(url)
    } catch (e) {
      Alert.alert('Oops', failMsg)
    }
  }

  const onCall = () => openLink(`tel:${SUPPORT_PHONE}`, 'Could not open the dialer.')

  const onWhatsApp = () =>
    openLink(
      `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(
        'Hello, I need help with my order.'
      )}`,
      'WhatsApp is not available on this device.'
    )

  const onEmail = () =>
    openLink(
      `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Help & Support')}`,
      'Could not open the mail app.'
    )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return FAQS
    return FAQS.filter(
      (f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)
    )
  }, [query])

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

        <Text style={styles.title}>Help & Support</Text>
        <Text style={styles.subtitle}>We are here to help you</Text>
      </View>

      {/* ===== Sheet ===== */}
      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Contact tiles */}
          <Text style={styles.sectionTitle}>Contact Us</Text>
          <View style={styles.tileRow}>
            <ContactTile
              icon="call"
              label="Call"
              sub="Talk to us"
              color={ON_PRIMARY}
              bg={PRIMARY}
              onPress={onCall}
            />
            <ContactTile
              icon="logo-whatsapp"
              label="WhatsApp"
              sub="Chat with us"
              color={GREEN}
              bg={GREEN_BG}
              onPress={onWhatsApp}
            />
            <ContactTile
              icon="mail"
              label="Email"
              sub="Write to us"
              color={PRIMARY_TEXT}
              bg={PRIMARY_LIGHT}
              onPress={onEmail}
            />
          </View>

          {/* Hours */}
          <View style={styles.hoursCard}>
            <View style={styles.hoursIcon}>
              <Ionicons name="time" size={20} color={ON_PRIMARY} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.hoursLabel}>Support Hours</Text>
              <Text style={styles.hoursValue}>{SUPPORT_HOURS}</Text>
            </View>
          </View>

          {/* Quick links */}
          <Text style={styles.sectionTitle}>Quick Help</Text>
          <View style={styles.quickCard}>
            <QuickLink
              icon="receipt-outline"
              title="Track my orders"
              onPress={() => router.push('/myOrders')}
            />
            <View style={styles.quickDivider} />
            <QuickLink
              icon="location-outline"
              title="Manage delivery addresses"
              onPress={() => router.push('/deliveryAddress')}
            />
          </View>

          {/* FAQ */}
          <Text style={styles.sectionTitle}>Frequently Asked Questions</Text>

          <View style={styles.searchBox}>
            <Ionicons name="search" size={19} color={PRIMARY_TEXT} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={(t) => {
                setQuery(t)
                setOpenIdx(null)
              }}
              placeholder="Search your question"
              placeholderTextColor="#B5A878"
              returnKeyType="search"
            />
            {query ? (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={10}>
                <Ionicons name="close-circle" size={20} color={PRIMARY_TEXT} />
              </TouchableOpacity>
            ) : null}
          </View>

          {filtered.length === 0 ? (
            <View style={styles.noResult}>
              <Ionicons name="search-outline" size={34} color={PRIMARY_TEXT} />
              <Text style={styles.noResultTitle}>No answers found</Text>
              <Text style={styles.noResultSub}>
                Try different words or contact us directly.
              </Text>
            </View>
          ) : (
            filtered.map((item, i) => (
              <FaqItem
                key={item.q}
                item={item}
                open={openIdx === i}
                onToggle={() => setOpenIdx(openIdx === i ? null : i)}
              />
            ))
          )}

          {/* Still need help */}
          <View style={styles.helpBanner}>
            <Text style={styles.helpBannerTitle}>Still need help?</Text>
            <Text style={styles.helpBannerSub}>
              Our team will be happy to assist you.
            </Text>
            <TouchableOpacity
              style={styles.helpBannerBtn}
              onPress={onWhatsApp}
              activeOpacity={0.88}
            >
              <Ionicons name="chatbubbles" size={18} color={ON_PRIMARY} />
              <Text style={styles.helpBannerBtnText}>CHAT WITH US</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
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
  android: { elevation: 3 },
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
    fontSize: 15,
    color: ON_PRIMARY_SUB,
    fontWeight: '800',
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
  content: {
    padding: 18,
    paddingTop: 22,
    paddingBottom: 50,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginBottom: 12,
    marginTop: 6,
  },

  /* ===== Contact tiles ===== */
  tileRow: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  tile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    paddingVertical: 14,
    paddingHorizontal: 6,
    alignItems: 'center',
    marginRight: 10,
    ...SHADOW,
  },
  tileIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  tileLabel: {
    fontSize: 14.5,
    fontWeight: '900',
    color: ON_PRIMARY,
  },
  tileSub: {
    fontSize: 11.5,
    fontWeight: '700',
    color: PRIMARY_TEXT,
    marginTop: 2,
  },

  /* ===== Hours ===== */
  hoursCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PRIMARY_LIGHT,
    borderRadius: 16,
    padding: 12,
    marginBottom: 20,
  },
  hoursIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  hoursLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY_TEXT,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  hoursValue: {
    fontSize: 14.5,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginTop: 2,
  },

  /* ===== Quick links ===== */
  quickCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    marginBottom: 20,
    ...SHADOW,
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  quickTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '800',
    color: ON_PRIMARY,
  },
  quickDivider: {
    height: 1,
    backgroundColor: PRIMARY_BORDER,
    marginHorizontal: 14,
  },

  /* ===== Search ===== */
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: ON_PRIMARY,
    paddingVertical: 12,
    marginHorizontal: 10,
  },

  /* ===== FAQ ===== */
  faq: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    marginBottom: 10,
    overflow: 'hidden',
  },
  faqOpen: {
    backgroundColor: PRIMARY_SOFT,
    borderColor: PRIMARY,
  },
  faqHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  faqQ: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingRight: 10,
  },
  faqQText: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '800',
    color: ON_PRIMARY,
    lineHeight: 21,
    marginLeft: 8,
  },
  faqA: {
    fontSize: 14,
    fontWeight: '700',
    color: ON_PRIMARY_SUB,
    lineHeight: 21,
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingLeft: 42,
  },

  /* ===== No result ===== */
  noResult: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    borderRadius: 16,
    paddingVertical: 28,
    paddingHorizontal: 18,
  },
  noResultTitle: {
    fontSize: 16.5,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginTop: 10,
  },
  noResultSub: {
    fontSize: 13.5,
    fontWeight: '700',
    color: PRIMARY_TEXT,
    textAlign: 'center',
    marginTop: 4,
  },

  /* ===== Bottom banner ===== */
  helpBanner: {
    backgroundColor: ON_PRIMARY,
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    marginTop: 14,
  },
  helpBannerTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: PRIMARY,
  },
  helpBannerSub: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#E8DCA8',
    marginTop: 4,
    textAlign: 'center',
  },
  helpBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PRIMARY,
    borderRadius: 14,
    paddingHorizontal: 24,
    height: 46,
    marginTop: 14,
  },
  helpBannerBtnText: {
    fontSize: 14.5,
    fontWeight: '900',
    color: ON_PRIMARY,
    letterSpacing: 0.8,
    marginLeft: 8,
  },
})

export default HelpSupport