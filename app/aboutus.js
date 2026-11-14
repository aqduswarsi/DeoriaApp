import React from 'react'
import {
  View,
  Text,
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

// ⚠️ Apni real details yaha daalo
const APP_NAME = 'DEORIA APP'
const APP_TAGLINE = 'Fresh groceries, delivered to your door'
const APP_VERSION = '1.0.0'
const SUPPORT_PHONE = '+910000000000'
const SUPPORT_EMAIL = 'support@example.com'
const WEBSITE = 'https://example.com'
const ADDRESS = 'Mau, Uttar Pradesh'

const STATS = [
  { value: '1 hr', label: 'Delivery Slots' },
  { value: '2', label: 'Pincodes Served' },
  { value: '100%', label: 'Fresh Focus' },
]

const FEATURES = [
  {
    icon: 'leaf-outline',
    title: 'Fresh Products',
    text: 'Fruits, vegetables and daily essentials picked with care.',
  },
  {
    icon: 'time-outline',
    title: 'Pick Your Slot',
    text: 'Choose a 1 hour delivery slot that suits you, from 7 AM to 10 PM.',
  },
  {
    icon: 'card-outline',
    title: 'Easy Payments',
    text: 'Pay with Cash on Delivery or online using UPI, card or netbanking.',
  },
  {
    icon: 'shield-checkmark-outline',
    title: 'Safe Delivery',
    text: 'Every order has a delivery OTP so it reaches the right person.',
  },
]

const STEPS = [
  { icon: 'cart-outline', title: 'Add to cart', text: 'Browse categories and add what you need.' },
  { icon: 'location-outline', title: 'Select address', text: 'Pick one of your saved delivery addresses.' },
  { icon: 'calendar-outline', title: 'Choose a slot', text: 'Select a delivery time that works for you.' },
  { icon: 'bicycle-outline', title: 'Get it delivered', text: 'Share the OTP and receive your order.' },
]

/* ================================================================
   Components - component ke BAHAR defined hain
   ================================================================ */
const SectionTitle = ({ children }) => <Text style={styles.sectionTitle}>{children}</Text>

const FeatureCard = ({ icon, title, text }) => (
  <View style={styles.featureCard}>
    <View style={styles.featureIcon}>
      <Ionicons name={icon} size={22} color={ON_PRIMARY} />
    </View>
    <Text style={styles.featureTitle}>{title}</Text>
    <Text style={styles.featureText}>{text}</Text>
  </View>
)

const StepRow = ({ index, icon, title, text, last }) => (
  <View style={styles.stepRow}>
    <View style={styles.stepLeft}>
      <View style={styles.stepNum}>
        <Text style={styles.stepNumText}>{index}</Text>
      </View>
      {!last ? <View style={styles.stepLine} /> : null}
    </View>
    <View style={[styles.stepBody, last && { paddingBottom: 0 }]}>
      <View style={styles.stepTitleRow}>
        <Ionicons name={icon} size={17} color={PRIMARY_TEXT} />
        <Text style={styles.stepTitle}>{title}</Text>
      </View>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  </View>
)

const ContactRow = ({ icon, label, value, onPress, last }) => (
  <>
    <TouchableOpacity
      style={styles.contactRow}
      onPress={onPress}
      activeOpacity={onPress ? 0.8 : 1}
    >
      <View style={styles.contactIcon}>
        <Ionicons name={icon} size={18} color={ON_PRIMARY} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.contactLabel}>{label}</Text>
        <Text style={styles.contactValue}>{value}</Text>
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={18} color={PRIMARY_TEXT} /> : null}
    </TouchableOpacity>
    {!last ? <View style={styles.contactDivider} /> : null}
  </>
)

/* ================================================================
   Screen
   ================================================================ */
const AboutUs = () => {
  const router = useRouter()

  const openLink = async (url, failMsg) => {
    try {
      await Linking.openURL(url)
    } catch (e) {
      Alert.alert('Oops', failMsg)
    }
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

        <Text style={styles.title}>About Us</Text>
        <Text style={styles.subtitle}>Know more about {APP_NAME}</Text>
      </View>

      {/* ===== Sheet ===== */}
      <View style={styles.sheet}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Brand card */}
          <View style={styles.brandCard}>
            <View style={styles.logoOuter}>
              <View style={styles.logoInner}>
                <Ionicons name="basket" size={38} color={ON_PRIMARY} />
              </View>
            </View>
            <Text style={styles.brandName}>{APP_NAME}</Text>
            <Text style={styles.brandTagline}>{APP_TAGLINE}</Text>
            <View style={styles.versionPill}>
              <Text style={styles.versionText}>Version {APP_VERSION}</Text>
            </View>
          </View>

          {/* Who we are */}
          <SectionTitle>Who We Are</SectionTitle>
          <View style={styles.textCard}>
            <Text style={styles.paragraph}>
              {APP_NAME} is a local grocery delivery app made for our community. We bring
              fresh fruits, vegetables and everyday essentials from our store straight to
              your home, so you can skip the queue and save your time.
            </Text>
            <Text style={[styles.paragraph, { marginTop: 10 }]}>
              Our goal is simple: good quality products, fair prices and on time delivery,
              every single day.
            </Text>
          </View>

          {/* Stats */}
          <View style={styles.statsRow}>
            {STATS.map((s, i) => (
              <View
                key={s.label}
                style={[styles.statCard, i === STATS.length - 1 && { marginRight: 0 }]}
              >
                <Text style={styles.statValue}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            ))}
          </View>

          {/* Why choose us */}
          <SectionTitle>Why Choose Us</SectionTitle>
          <View style={styles.featureGrid}>
            {FEATURES.map((f) => (
              <FeatureCard key={f.title} {...f} />
            ))}
          </View>

          {/* How it works */}
          <SectionTitle>How It Works</SectionTitle>
          <View style={styles.stepsCard}>
            {STEPS.map((s, i) => (
              <StepRow key={s.title} index={i + 1} {...s} last={i === STEPS.length - 1} />
            ))}
          </View>

          {/* Delivery area */}
          <View style={styles.areaCard}>
            <View style={styles.areaIcon}>
              <Ionicons name="navigate" size={20} color={ON_PRIMARY} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.areaTitle}>Delivery Area</Text>
              <Text style={styles.areaText}>
                Currently serving pincodes 221705 and 221706. We will keep adding more areas soon.
              </Text>
            </View>
          </View>

          {/* Contact */}
          <SectionTitle>Get In Touch</SectionTitle>
          <View style={styles.contactCard}>
            <ContactRow
              icon="call-outline"
              label="Phone"
              value={SUPPORT_PHONE}
              onPress={() => openLink(`tel:${SUPPORT_PHONE}`, 'Could not open the dialer.')}
            />
            <ContactRow
              icon="mail-outline"
              label="Email"
              value={SUPPORT_EMAIL}
              onPress={() => openLink(`mailto:${SUPPORT_EMAIL}`, 'Could not open the mail app.')}
            />
            <ContactRow
              icon="globe-outline"
              label="Website"
              value={WEBSITE.replace(/^https?:\/\//, '')}
              onPress={() => openLink(WEBSITE, 'Could not open the website.')}
            />
            <ContactRow icon="location-outline" label="Address" value={ADDRESS} last />
          </View>

          {/* Help button */}
          <TouchableOpacity
            style={styles.helpBtn}
            onPress={() => router.push('/helpsupport')}
            activeOpacity={0.88}
          >
            <Ionicons name="help-circle-outline" size={20} color={ON_PRIMARY} />
            <Text style={styles.helpBtnText}>NEED HELP? VISIT SUPPORT</Text>
          </TouchableOpacity>

          <Text style={styles.footer}>Made with ❤️ in Uttar Pradesh</Text>
          <Text style={styles.footerSub}>
            © {new Date().getFullYear()} {APP_NAME}. All rights reserved.
          </Text>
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
    marginTop: 8,
  },

  /* ===== Brand card ===== */
  brandCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 18,
    marginBottom: 12,
    ...SHADOW,
  },
  logoOuter: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: PRIMARY_LIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  logoInner: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandName: {
    fontSize: 24,
    fontWeight: '900',
    color: ON_PRIMARY,
    letterSpacing: 0.5,
  },
  brandTagline: {
    fontSize: 14,
    fontWeight: '700',
    color: PRIMARY_TEXT,
    textAlign: 'center',
    marginTop: 5,
  },
  versionPill: {
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1,
    borderColor: PRIMARY_BORDER,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginTop: 12,
  },
  versionText: {
    fontSize: 12,
    fontWeight: '800',
    color: PRIMARY_TEXT,
  },

  /* ===== Text card ===== */
  textCard: {
    backgroundColor: PRIMARY_SOFT,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    padding: 16,
  },
  paragraph: {
    fontSize: 14.5,
    fontWeight: '700',
    color: ON_PRIMARY_SUB,
    lineHeight: 22,
  },

  /* ===== Stats ===== */
  statsRow: {
    flexDirection: 'row',
    marginTop: 14,
    marginBottom: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: PRIMARY,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: 'center',
    marginRight: 10,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '900',
    color: ON_PRIMARY,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: ON_PRIMARY_SUB,
    marginTop: 2,
    textAlign: 'center',
  },

  /* ===== Features ===== */
  featureGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  featureCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    padding: 14,
    marginBottom: 12,
    ...SHADOW,
  },
  featureIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  featureTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginBottom: 4,
  },
  featureText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: PRIMARY_TEXT,
    lineHeight: 18,
  },

  /* ===== Steps ===== */
  stepsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    padding: 16,
    marginBottom: 14,
    ...SHADOW,
  },
  stepRow: {
    flexDirection: 'row',
  },
  stepLeft: {
    alignItems: 'center',
    width: 34,
    marginRight: 12,
  },
  stepNum: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepNumText: {
    fontSize: 14,
    fontWeight: '900',
    color: ON_PRIMARY,
  },
  stepLine: {
    flex: 1,
    width: 2,
    backgroundColor: PRIMARY_BORDER,
    marginVertical: 4,
  },
  stepBody: {
    flex: 1,
    paddingBottom: 18,
  },
  stepTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: ON_PRIMARY,
    marginLeft: 6,
  },
  stepText: {
    fontSize: 13,
    fontWeight: '700',
    color: PRIMARY_TEXT,
    lineHeight: 19,
    marginTop: 3,
  },

  /* ===== Delivery area ===== */
  areaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PRIMARY_LIGHT,
    borderRadius: 18,
    padding: 14,
    marginBottom: 6,
  },
  areaIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  areaTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: ON_PRIMARY,
  },
  areaText: {
    fontSize: 13,
    fontWeight: '700',
    color: ON_PRIMARY_SUB,
    lineHeight: 19,
    marginTop: 3,
  },

  /* ===== Contact ===== */
  contactCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: PRIMARY_BORDER,
    marginBottom: 16,
    ...SHADOW,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  contactIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  contactLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    color: PRIMARY_TEXT,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  contactValue: {
    fontSize: 14.5,
    fontWeight: '800',
    color: ON_PRIMARY,
    marginTop: 2,
  },
  contactDivider: {
    height: 1,
    backgroundColor: PRIMARY_BORDER,
    marginHorizontal: 14,
  },

  /* ===== Help button ===== */
  helpBtn: {
    flexDirection: 'row',
    height: 52,
    borderRadius: 16,
    backgroundColor: PRIMARY,
    justifyContent: 'center',
    alignItems: 'center',
  },
  helpBtnText: {
    fontSize: 14.5,
    fontWeight: '900',
    color: ON_PRIMARY,
    letterSpacing: 0.8,
    marginLeft: 8,
  },

  /* ===== Footer ===== */
  footer: {
    textAlign: 'center',
    fontSize: 13.5,
    fontWeight: '800',
    color: PRIMARY_TEXT,
    marginTop: 22,
  },
  footerSub: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: '#A89A6A',
    marginTop: 4,
  },
})

export default AboutUs