import React from 'react'
import { StyleSheet, Text, View } from 'react-native'

export default function OutOfStock({ inline = false }) {
  return (
    <View style={[styles.badge, inline && styles.inline]}>
      <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit>Out of stock</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    marginTop: 8,
    paddingHorizontal: 5,
    minHeight: 32,
    borderRadius: 9,
    justifyContent: 'center',
    backgroundColor: '#FFF0ED',
  },
  inline: { marginTop: 0, width: '62%', minHeight: 28, paddingHorizontal: 4 },
  label: { color: '#A12C1D', fontSize: 12, fontWeight: '700', textAlign: 'center' },
})
