/**
 * Browser replacement for the Chrome extension APIs Courier used to depend on.
 *
 * The React UI and the Graph code talk to each other over `chrome.runtime` messages, read their
 * settings from `chrome.storage` and run Entra ID sign-in through `chrome.identity`. Inside Nextcloud
 * those APIs do not exist, so this module installs a small `chrome` object on the page that:
 *
 *  - routes `runtime.sendMessage` straight to the registered in-page message handlers;
 *  - stores settings and tokens per Nextcloud user through the app's encrypted state endpoint;
 *  - runs the authorization-code + PKCE flow in a pop-up window that returns to this app page.
 */

type RuntimeListener = (
  message: unknown,
  sender: unknown,
  sendResponse: (response?: unknown) => void
) => boolean | void

type StorageArea = {
  get: (keys?: string | string[] | null) => Promise<Record<string, unknown>>
  set: (items: Record<string, unknown>) => Promise<void>
  remove: (keys: string | string[]) => Promise<void>
}

const listeners: RuntimeListener[] = []

type NextcloudGlobals = {
  OC?: {
    generateUrl?: (path: string, params?: Record<string, string>) => string
    requestToken?: string
  }
}

function oc(): NonNullable<NextcloudGlobals['OC']> {
  return (window as unknown as NextcloudGlobals).OC ?? {}
}

/** Server-wide default Entra application, rendered into the page by the app template. */
export function serverDefaults(): { clientId: string; tenant: string } {
  const root = document.getElementById('courier-root')
  return {
    clientId: root?.getAttribute('data-default-client-id')?.trim() ?? '',
    tenant: root?.getAttribute('data-default-tenant')?.trim() ?? ''
  }
}

/** Absolute URL of the Courier page in this Nextcloud install. */
export function appUrl(): string {
  const generated = oc().generateUrl?.('/apps/courier/') ?? '/index.php/apps/courier/'
  return new URL(generated, window.location.origin).href
}

function endpoint(path: string): URL {
  const generated = oc().generateUrl?.(path) ?? `/index.php${path}`
  return new URL(generated, window.location.origin)
}

function requestHeaders(json: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    requesttoken: oc().requestToken ?? ''
  }
  if (json) headers['Content-Type'] = 'application/json'
  return headers
}

/** Settings and tokens live in Nextcloud user preferences, encrypted by the server. */
function makeServerStorage(): StorageArea {
  const read = async (key: string): Promise<unknown> => {
    const url = endpoint('/apps/courier/api/state')
    url.searchParams.set('key', key)
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: requestHeaders(false),
      credentials: 'same-origin',
      cache: 'no-store'
    })
    if (!response.ok) throw new Error(`Courier could not read its settings (HTTP ${response.status}).`)
    const payload = (await response.json()) as { value?: unknown }
    return payload.value === null ? undefined : payload.value
  }

  const write = async (key: string, value: unknown): Promise<void> => {
    const response = await fetch(endpoint('/apps/courier/api/state').toString(), {
      method: 'POST',
      headers: requestHeaders(true),
      body: JSON.stringify({ key, value }),
      credentials: 'same-origin'
    })
    if (!response.ok) throw new Error(`Courier could not save its settings (HTTP ${response.status}).`)
  }

  const erase = async (key: string): Promise<void> => {
    const url = endpoint('/apps/courier/api/state')
    url.searchParams.set('key', key)
    const response = await fetch(url.toString(), {
      method: 'DELETE',
      headers: requestHeaders(false),
      credentials: 'same-origin'
    })
    if (!response.ok) throw new Error(`Courier could not clear its settings (HTTP ${response.status}).`)
  }

  return {
    async get(keys) {
      if (typeof keys === 'string') {
        const value = await read(keys)
        return value === undefined ? {} : { [keys]: value }
      }
      if (Array.isArray(keys)) {
        const out: Record<string, unknown> = {}
        for (const key of keys) {
          const value = await read(key)
          if (value !== undefined) out[key] = value
        }
        return out
      }
      return {}
    },
    async set(items) {
      for (const [key, value] of Object.entries(items)) await write(key, value)
    },
    async remove(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) await erase(key)
    }
  }
}

/** Per-tab storage, kept in sessionStorage like Chrome's `storage.session` area. */
function makeSessionStorage(): StorageArea {
  const PREFIX = 'courier:session:'
  const readOne = (key: string): unknown => {
    try {
      const raw = window.sessionStorage.getItem(PREFIX + key)
      return raw === null ? undefined : JSON.parse(raw)
    } catch {
      return undefined
    }
  }
  return {
    async get(keys) {
      const list = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : []
      const out: Record<string, unknown> = {}
      for (const key of list) {
        const value = readOne(key)
        if (value !== undefined) out[key] = value
      }
      return out
    },
    async set(items) {
      for (const [key, value] of Object.entries(items)) {
        try {
          window.sessionStorage.setItem(PREFIX + key, JSON.stringify(value))
        } catch {
          // Session storage can be full or refused; the pending value just does not survive.
        }
      }
    },
    async remove(keys) {
      for (const key of Array.isArray(keys) ? keys : [keys]) {
        try {
          window.sessionStorage.removeItem(PREFIX + key)
        } catch {
          // Nothing stored to remove.
        }
      }
    }
  }
}

/**
 * Opens the Entra sign-in page in a pop-up. When Microsoft redirects back to this app page, the page
 * posts its URL to the opener (see `handleOAuthCallback`) and closes itself.
 */
function launchWebAuthFlow(options: { url: string; interactive?: boolean }): Promise<string> {
  return new Promise((resolve, reject) => {
    const popup = window.open(
      options.url,
      'courier-auth',
      'popup=yes,width=520,height=720'
    )
    if (!popup) {
      reject(new Error('The sign-in window was blocked. Allow pop-ups for this site and try again.'))
      return
    }
    let finished = false
    const finish = (action: () => void): void => {
      if (finished) return
      finished = true
      window.removeEventListener('message', onMessage)
      window.clearInterval(timer)
      action()
    }
    const onMessage = (event: MessageEvent): void => {
      if (event.origin !== window.location.origin || event.source !== popup) return
      const data = event.data as { type?: string; url?: string } | null
      if (data?.type === 'courier:oauth' && typeof data.url === 'string') {
        finish(() => resolve(data.url as string))
      }
    }
    window.addEventListener('message', onMessage)
    const timer = window.setInterval(() => {
      if (popup.closed) finish(() => reject(new Error('Sign-in was cancelled.')))
    }, 500)
    try {
      popup.focus()
    } catch {
      // Focusing is best effort; the window is already open.
    }
  })
}

/**
 * Runs in the sign-in pop-up after Microsoft redirects back to the Courier page. Returns true when
 * this page load is that callback, so the app does not start inside the pop-up.
 */
export function handleOAuthCallback(): boolean {
  if (!window.opener) return false
  const params = new URLSearchParams(window.location.search)
  if (!params.has('state') || (!params.has('code') && !params.has('error'))) return false
  try {
    window.opener.postMessage({ type: 'courier:oauth', url: window.location.href }, window.location.origin)
  } catch {
    // The opener went away; there is nobody to hand the answer to.
  }
  window.close()
  return true
}

function sendMessage(message: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let answered = false
    const sendResponse = (response?: unknown): void => {
      if (answered) return
      answered = true
      resolve(response)
    }
    for (const listener of [...listeners]) {
      try {
        const keepOpen = listener(message, {}, sendResponse)
        if (keepOpen === true) return
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)))
        return
      }
    }
    resolve(undefined)
  })
}

/** Installs the `chrome` object the extension code expects. Call once before the app starts. */
export function installChromeShim(): void {
  const local = makeServerStorage()
  const session = makeSessionStorage()
  const shim = {
    runtime: {
      id: 'courier-nextcloud-app',
      getURL: (path: string) => new URL(path, appUrl()).href,
      sendMessage,
      onMessage: {
        addListener: (listener: RuntimeListener) => {
          if (!listeners.includes(listener)) listeners.push(listener)
        },
        removeListener: (listener: RuntimeListener) => {
          const index = listeners.indexOf(listener)
          if (index >= 0) listeners.splice(index, 1)
        }
      }
    },
    storage: { local, session },
    identity: {
      getRedirectURL: () => appUrl(),
      launchWebAuthFlow
    },
    tabs: {
      create: async (options: { url?: string }) => {
        if (options.url) window.open(options.url, '_blank', 'noopener,noreferrer')
        return {}
      }
    },
    permissions: {
      contains: async () => true,
      request: async () => true
    }
  }
  ;(globalThis as unknown as { chrome: unknown }).chrome = shim
}
