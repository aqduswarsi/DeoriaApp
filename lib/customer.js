import AsyncStorage from '@react-native-async-storage/async-storage'
import { File, Paths } from 'expo-file-system'

export const currentUser = async () => JSON.parse(await AsyncStorage.getItem('user') || 'null')
const customerId = user => user?.id ?? user?.user_id ?? user?.user?.id
const addressKey = user => 'delivery_addresses:' + customerId(user)

export async function saveAddresses(list) {
  const user = await currentUser()
  if (!customerId(user)) throw new Error('Login required')
  await AsyncStorage.setItem(addressKey(user), JSON.stringify(list))
}

export async function loadAddressesFor(user) {
  if (!customerId(user)) return []
  const saved = await AsyncStorage.getItem(addressKey(user))
  if (saved) return JSON.parse(saved)

  // Older versions used a device-wide address book. Only show matching contacts.
  const phone = value => String(value || '').replace(/\D/g, '').slice(-10)
  const number = phone(user.phone || user.mobile)
  const email = String(user.email || '').trim().toLowerCase()
  let list = JSON.parse(await AsyncStorage.getItem('delivery_addresses') || '[]')
  if (!list.length) {
    const old = JSON.parse(await AsyncStorage.getItem('delivery_address') || 'null')
    if (old?.address) list = [{ ...old, id: old.id || 'default', isDefault: true }]
  }
  const matches = list.filter(a => (number && phone(a.phone) === number) ||
    (email && String(a.email || '').trim().toLowerCase() === email))
  if (matches.length && !matches.some(a => a.isDefault)) matches[0].isDefault = true
  return matches
}

const photoKey = user => 'photo:' + customerId(user)

export async function profilePhoto(user) {
  if (!customerId(user)) return null
  const name = await AsyncStorage.getItem(photoKey(user))
  if (!name || !/^avatar-\d+\.[a-z0-9]+$/.test(name)) return null
  const file = new File(Paths.document, name)
  return file.exists ? file.uri : null
}

export async function savePhoto(user, uri) {
  if (!customerId(user)) throw new Error('Login required')
  const previous = await profilePhoto(user)
  const source = new File(uri)
  const ext = source.extension.toLowerCase()
  const name = 'avatar-' + Date.now() + (/^\.[a-z0-9]+$/.test(ext) ? ext : '.jpg')
  const destination = new File(Paths.document, name)
  await source.copy(destination)
  await AsyncStorage.setItem(photoKey(user), name)
  if (previous) {
    try { new File(previous).delete() } catch {}
  }
  return destination.uri
}
