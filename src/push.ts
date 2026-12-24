import { pb } from './lib/pocketbase.ts'

const vapidKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

const urlBase64ToUint8Array = (base64: string) => {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const normalized = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(normalized)
  const output = new Uint8Array(raw.length)
  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index)
  }
  return output
}

const pushSupported = () =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window

const enablePush = async (userId: string, workspaceId: string) => {
  if (!pushSupported()) throw new Error('Ta przeglądarka nie wspiera Web Push.')
  if (!vapidKey) throw new Error('Brak klucza VAPID w buildzie aplikacji.')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Powiadomienia zostały odrzucone.')
  const registration = await navigator.serviceWorker.ready
  let subscription = await registration.pushManager.getSubscription()
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    })
  }
  const json = subscription.toJSON()
  const endpoint = subscription.endpoint
  const p256dh = json.keys?.p256dh ?? ''
  const auth = json.keys?.auth ?? ''
  if (!p256dh || !auth) throw new Error('Brak kluczy subskrypcji push.')
  const existing = await pb.collection('push_subscriptions').getFullList({
    filter: `user = "${userId}"`,
  })
  const record = existing.find((item) => item.endpoint === endpoint)
  if (record) {
    await pb.collection('push_subscriptions').update(record.id, {
      workspace: workspaceId,
      p256dh,
      auth,
      disabled: false,
    })
  } else {
    await pb.collection('push_subscriptions').create({
      user: userId,
      workspace: workspaceId,
      endpoint,
      p256dh,
      auth,
      disabled: false,
    })
  }
  return subscription
}

const hasPushSubscription = async () => {
  if (!pushSupported()) return false
  const registration = await navigator.serviceWorker.ready
  return Boolean(await registration.pushManager.getSubscription())
}

export { enablePush, hasPushSubscription, pushSupported }
