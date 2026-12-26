import React from 'react'
import { Text, StyleSheet } from 'react-native'

export default function PackBadge({ label }) {
  if (!label) return null
  return (
    <Text style={styles.badge} numberOfLines={1} adjustsFontSizeToFit>
      {label}
    </Text>
  )
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start', maxWidth: '100%', overflow: 'hidden',
    backgroundColor: '#FFF1BF', color: '#704D00', borderRadius: 6,
    fontSize: 13, fontWeight: '800', paddingHorizontal: 7, paddingVertical: 3,
    marginTop: 3, marginBottom: 4,
  },
})
