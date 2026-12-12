import { extractErrorMessage } from '../../../shared/api/httpClient'
import { authApi, type AuthApi } from '../../auth/api/authApi'

export type BrowserPushState =
  | 'loading'
  | 'unsupported'
  | 'server_disabled'
  | 'permission_denied'
  | 'subscribed'
  | 'unsubscribed'

export interface BrowserPushStatus {
  state: BrowserPushState
  serverEnabled: boolean
  publicKey: string | null
  endpoint: string | null
  message?: string
}

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  )
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const buffer = new ArrayBuffer(rawData.length)
  const outputArray = new Uint8Array(buffer)
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export async function getBrowserPushStatus(
  token: string,
  api: Pick<AuthApi, 'getPushConfig'> = authApi,
): Promise<BrowserPushStatus> {
  if (!isPushSupported()) {
    return {
      state: 'unsupported',
      serverEnabled: false,
      publicKey: null,
      endpoint: null,
      message: 'This browser does not support Web Push notifications.',
    }
  }

  try {
    const config = await api.getPushConfig(token)
    if (!config.enabled || !config.publicKey) {
      return {
        state: 'server_disabled',
        serverEnabled: false,
        publicKey: null,
        endpoint: null,
        message: 'Web push notifications are not configured on the server yet.',
      }
    }

    if (Notification.permission === 'denied') {
      return {
        state: 'permission_denied',
        serverEnabled: true,
        publicKey: config.publicKey,
        endpoint: null,
        message: 'Notifications are blocked in your browser site settings.',
      }
    }

    const registration = await navigator.serviceWorker.getRegistration('/sw.js')
    const existing = await registration?.pushManager.getSubscription()

    return {
      state: existing ? 'subscribed' : 'unsubscribed',
      serverEnabled: true,
      publicKey: config.publicKey,
      endpoint: existing?.endpoint ?? null,
    }
  } catch (cause) {
    return {
      state: 'server_disabled',
      serverEnabled: false,
      publicKey: null,
      endpoint: null,
      message: extractErrorMessage(cause, 'Unable to check push notification status.'),
    }
  }
}

export async function enableBrowserPush(
  token: string,
  api: Pick<AuthApi, 'getPushConfig' | 'subscribePush'> = authApi,
): Promise<{ ok: boolean; status?: BrowserPushStatus; message: string }> {
  if (!isPushSupported()) {
    return { ok: false, message: 'This browser does not support Web Push notifications.' }
  }

  try {
    const config = await api.getPushConfig(token)
    if (!config.enabled || !config.publicKey) {
      return { ok: false, message: 'Web push notifications are not enabled on the server.' }
    }

    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      return {
        ok: false,
        status: {
          state: permission === 'denied' ? 'permission_denied' : 'unsubscribed',
          serverEnabled: true,
          publicKey: config.publicKey,
          endpoint: null,
        },
        message:
          permission === 'denied'
            ? 'Browser notification permission was denied. Enable notifications in site settings.'
            : 'Notification permission was dismissed.',
      }
    }

    const registration = await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready

    let subscription = await registration.pushManager.getSubscription()
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey),
      })
    }

    const json = subscription.toJSON()
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      throw new Error('Browser returned an incomplete push subscription.')
    }

    await api.subscribePush(token, {
      endpoint: json.endpoint,
      keys: {
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      },
    })

    return {
      ok: true,
      status: {
        state: 'subscribed',
        serverEnabled: true,
        publicKey: config.publicKey,
        endpoint: json.endpoint,
      },
      message: 'Browser push notifications enabled on this device.',
    }
  } catch (cause) {
    return {
      ok: false,
      message: extractErrorMessage(cause, 'Unable to enable browser push notifications.'),
    }
  }
}

export async function disableBrowserPush(
  token: string,
  api: Pick<AuthApi, 'unsubscribePush'> = authApi,
): Promise<{ ok: boolean; message: string }> {
  if (!isPushSupported()) {
    return { ok: true, message: 'Browser push notifications turned off.' }
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration('/sw.js')
    const subscription = await registration?.pushManager.getSubscription()
    const endpoint = subscription?.endpoint

    if (endpoint) {
      await api.unsubscribePush(token, endpoint)
    }
    if (subscription) {
      await subscription.unsubscribe()
    }

    return { ok: true, message: 'Browser push notifications turned off for this device.' }
  } catch (cause) {
    return {
      ok: false,
      message: extractErrorMessage(cause, 'Unable to turn off browser push notifications.'),
    }
  }
}
