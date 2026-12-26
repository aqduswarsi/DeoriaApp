import React, { useEffect, useRef } from 'react'
import { Animated, Image, StyleSheet, Text, TouchableOpacity, View, ActivityIndicator } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { limitFor } from '../lib/selection'

const ink = '#201C15'
const yellow = '#F8CB46'

export function Quantity({ item, qty, onChange, busy, compact = false }) {
  const max = qty >= limitFor(item)
  const control = (delta, label, icon, disabled) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label + ' ' + item.name}
      disabled={busy}
      hitSlop={compact ? { top: 5, bottom: 5, left: 2, right: 2 } : 2}
      onPress={() => onChange(item, delta)}
      style={[styles.control, compact && styles.small, disabled && { opacity: 0.35 }]}
    >
      <Ionicons name={icon} size={compact ? 16 : 21} color={ink} />
    </TouchableOpacity>
  )
  return (
    <View style={[styles.counter, compact && styles.compact]}>
      {control(-1, 'Decrease', 'remove', false)}
      <Text accessibilityLiveRegion="polite" style={[styles.qty, compact && styles.smallQty]}>{qty}</Text>
      {control(1, 'Increase', 'add', max)}
    </View>
  )
}

export default function QuickPurchase({ selection, onChange, onClose, onAdd, onBuy, busy, checking }) {
  const { item, qty } = selection
  const offset = useRef(new Animated.Value(36)).current
  useEffect(() => {
    const slide = Animated.timing(offset, { toValue: 0, duration: 170, useNativeDriver: true })
    slide.start()
    return () => slide.stop()
  }, [offset])
  const total = Number((item.priceNum * qty).toFixed(2))
  return (
    <Animated.View style={[styles.panel, { transform: [{ translateY: offset }] }]}>
      <View style={styles.line}>
        <Image source={{ uri: item.image }} style={styles.photo} />
        <View style={styles.details}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          {!!item.packSize && <Text style={styles.pack} numberOfLines={1} adjustsFontSizeToFit>{checking ? "Checking stock…" : item.packSize + " × " + qty}</Text>}
          <Text style={styles.price} numberOfLines={1} adjustsFontSizeToFit>
            {qty} × {item.price}  ·  <Text style={styles.total}>₹{total}</Text>
          </Text>
        </View>
        <Quantity {...selection} onChange={onChange} busy={busy || checking} />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close selection"
          onPress={onClose} disabled={busy || checking} style={styles.close} hitSlop={4}>
          <Ionicons name="close" size={20} color="#655D50" />
        </TouchableOpacity>
      </View>
      <View style={styles.line}>
        <TouchableOpacity accessibilityRole="button" onPress={onAdd} disabled={busy || checking} style={styles.action}>
          {busy ? <ActivityIndicator color={ink} /> : <>
            <Ionicons name="cart-outline" size={20} color={ink} />
            <Text style={styles.label}>Add to Cart</Text>
          </>}
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" onPress={onBuy} disabled={busy || checking} style={[styles.action, styles.buy]}>
          <Text style={[styles.label, { color: 'white' }]}>Buy Now</Text>
          <Ionicons name="arrow-forward" size={18} color="white" />
        </TouchableOpacity>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: 'white', padding: 14, gap: 12, borderTopLeftRadius: 22, borderTopRightRadius: 22,
    borderColor: '#F1E7CF', borderWidth: 1, shadowColor: '#503C0C', shadowOpacity: 0.15,
    shadowRadius: 14, shadowOffset: { width: 0, height: -5 }, elevation: 14,
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  photo: { width: 42, height: 42, borderRadius: 10, backgroundColor: '#FAF8F1' },
  details: { flex: 1, gap: 3 },
  name: { fontWeight: '800', fontSize: 15, color: ink },
  pack: { fontSize: 13, color: "#704D00", fontWeight: "800" },
  price: { fontSize: 13, color: '#6E6556', fontWeight: '600' },
  total: { fontWeight: '900', color: ink, fontSize: 15 },
  counter: { flexDirection: 'row', alignItems: 'center', backgroundColor: yellow, borderRadius: 12 },
  control: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 24, textAlign: 'center', color: ink, fontWeight: '900', fontSize: 17 },
  compact: { borderRadius: 10, justifyContent: 'space-between' },
  small: { width: 26, height: 34 },
  smallQty: { minWidth: 20, fontSize: 14 },
  close: { width: 28, height: 36, alignItems: 'center', justifyContent: 'center' },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    minHeight: 46, borderRadius: 13, backgroundColor: yellow, gap: 6, paddingHorizontal: 6 },
  label: { color: ink, fontWeight: '800', fontSize: 15, flexShrink: 1 },
  buy: { backgroundColor: '#16753B' },
})
