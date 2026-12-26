import React, { createContext, useContext, useMemo, useState } from 'react'
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { limitFor, stockMessage } from '../lib/selection'

const StockContext = createContext(null)
export const useStockNotice = () => useContext(StockContext)

export function StockNoticeProvider({ children }) {
  const [notice, show] = useState(null)
  const actions = useMemo(() => ({
    checkQuantity(item, requested) {
      if (requested <= limitFor(item)) return true
      show({ item, title: stockMessage(item) })
      return false
    },
    cartLimit(item, error, viewBag) {
      show({
        item,
        title: 'Quantity limit reached',
        message: error.remaining
          ? `You have ${error.existing} in your bag. You can add ${error.remaining} more.`
          : 'Your bag already has the maximum available quantity.',
        viewBag,
      })
    },
    stockUnavailable() {
      show({ title: 'Couldn’t check stock', message: 'Check your connection and try again.' })
    },
  }), [])

  return (
    <StockContext.Provider value={actions}>
      {children}
      {notice && <StockDialog notice={notice} close={() => show(null)} />}
    </StockContext.Provider>
  )
}

function StockDialog({ notice, close }) {
  const { item, title, message, viewBag } = notice
  const image = item?.image || item?.images?.[0]
  const [failed, setFailed] = useState(false)
  return (
    <Modal transparent visible animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} />
        <View style={styles.card} accessibilityViewIsModal>
          <ScrollView bounces={false} contentContainerStyle={styles.body}>
            <View style={styles.halo}>
              {image && !failed ? (
                <Image source={{ uri: image }} resizeMode="cover" style={styles.photo} onError={() => setFailed(true)} />
              ) : (
                <Ionicons name={item ? 'basket-outline' : 'cloud-offline-outline'} size={40} color="#865000" />
              )}
              {item && (
                <View style={styles.badge}>
                  <Ionicons name="alert" size={20} color="#fff" />
                </View>
              )}
            </View>
            {item && (
              <Text style={styles.product}>
                {item.name}{item.packSize ? '  ·  ' + item.packSize : ''}
              </Text>
            )}
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            {!!message && <Text style={styles.message}>{message}</Text>}
            <Pressable accessibilityRole="button" onPress={close}
              style={({ pressed }) => [styles.primary, pressed && styles.pressed]}>
              <Text style={styles.label}>Got it</Text>
            </Pressable>
            {!!viewBag && (
              <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => { close(); viewBag() }}>
                <Text style={styles.link}>View Bag</Text>
              </Pressable>
            )}
          </ScrollView>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close}
            style={styles.close} hitSlop={6}>
            <Ionicons name="close" size={20} color="#514B41" />
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(22, 18, 10, 0.46)', padding: 24, alignItems: 'center', justifyContent: 'center' },
  card: {
    width: '100%', maxWidth: 360, maxHeight: '88%', backgroundColor: '#FFF',
    borderRadius: 26, shadowColor: '#261A00', shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18, shadowRadius: 24, elevation: 12,
  },
  body: { alignItems: 'center', paddingHorizontal: 22, paddingTop: 26, paddingBottom: 20 },
  close: { position: 'absolute', right: 14, top: 14, width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#F5F4F0' },
  halo: { width: 94, height: 94, borderRadius: 47, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFF3C9', marginBottom: 16 },
  photo: { width: 82, height: 82, borderRadius: 41, backgroundColor: '#fff' },
  badge: { position: 'absolute', bottom: 0, right: 0, width: 32, height: 32, borderRadius: 16,
    backgroundColor: '#D95B12', borderWidth: 3, borderColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  product: { fontSize: 15, fontWeight: '600', color: '#716550', textAlign: 'center', marginBottom: 5 },
  title: { fontSize: 23, fontWeight: '800', letterSpacing: -0.5, color: '#201D17', textAlign: 'center' },
  message: { marginTop: 9, textAlign: 'center', color: '#645F55', fontSize: 15, lineHeight: 21 },
  primary: { alignSelf: 'stretch', minHeight: 50, marginTop: 22, padding: 12,
    backgroundColor: '#F8CB46', borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: '#EDB931' },
  label: { color: '#201D17', fontSize: 17, fontWeight: '800' },
  secondary: { paddingTop: 14, paddingBottom: 4, paddingHorizontal: 20 },
  link: { color: '#156534', fontSize: 15, fontWeight: '700' },
})
