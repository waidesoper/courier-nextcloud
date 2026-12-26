import type { AccountConfig } from '@shared/types'
import { accessTokenFor } from './auth'
import { loadConfig, loadTokens, saveTokens } from './config'
import { Graph, mailboxBase, sameAddress } from './graph'

/**
 * New-mail alerts: Graph has no push channel for this app (subscriptions need a public webhook), so
 * while the page is open it polls the active account's Inbox once a minute — its own and every
 * delegated mailbox — marks the page title with a dot when mail arrived since that mailbox was last
 * looked at, and chimes for each new message.
 */

const STATE_KEY = 'courier:newMail'

type MailboxAlert = {
  /** Newest Inbox message seen by the last check, used to detect an arrival for the chime. */
  latestReceived: string
  /** When that mailbox was last shown; the dot only covers mail newer than this. */
  seenAt: string
}

type AlertState = {
  accountId: string
  /** Keyed by mailbox: '' for the signed-in user, the SMTP address for a delegated mailbox. */
  mailboxes: Record<string, MailboxAlert>
}

let baseTitle = 'Courier'

/** '' plus every delegated mailbox added to the account. */
function monitoredMailboxes(account: AccountConfig): string[] {
  return ['', ...account.sharedMailboxes.map((item) => item.address)]
}

async function createGraph(account: AccountConfig): Promise<Graph | null> {
  const stored = await loadTokens(account.id)
  if (!stored) return null
  const { accessToken, tokens } = await accessTokenFor(stored)
  if (tokens !== stored) await saveTokens(tokens)
  return new Graph(() => Promise.resolve(accessToken))
}

async function newestInboxMessage(graph: Graph, mailbox: string): Promise<string> {
  const page = await graph.request<{ value?: Array<{ receivedDateTime?: string }> }>(
    `${mailboxBase(mailbox)}/mailFolders/inbox/messages?$top=1&$select=receivedDateTime&$orderby=receivedDateTime desc`
  )
  return page.value?.[0]?.receivedDateTime ?? ''
}

/** A dot in the tab title marks unseen mail: the Nextcloud header holds the app icon, not the tab. */
function setMarker(show: boolean): void {
  document.title = show ? `● ${baseTitle}` : baseTitle
}

/** A short two-tone chime for a new message. Browsers may block sound until the user interacts. */
function chime(): void {
  try {
    const context = new AudioContext()
    void context.resume()
    const master = context.createGain()
    master.gain.value = 0.12
    master.connect(context.destination)
    const now = context.currentTime
    for (const [index, frequency] of [880, 1174.66].entries()) {
      const start = now + index * 0.15
      const oscillator = context.createOscillator()
      const envelope = context.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.value = frequency
      envelope.gain.setValueAtTime(0.0001, start)
      envelope.gain.exponentialRampToValueAtTime(0.6, start + 0.02)
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.4)
      oscillator.connect(envelope)
      envelope.connect(master)
      oscillator.start(start)
      oscillator.stop(start + 0.45)
    }
    window.setTimeout(() => void context.close(), 1200)
  } catch {
    // A missing chime must never break polling.
  }
}

async function readState(): Promise<AlertState | undefined> {
  const stored = await chrome.storage.local.get(STATE_KEY)
  return stored[STATE_KEY] as AlertState | undefined
}

async function poll(): Promise<void> {
  const config = await loadConfig()
  const account = config.accounts.find((item) => item.id === config.activeAccountId)
  if (!account) {
    setMarker(false)
    return
  }

  let graph: Graph | null
  try {
    graph = await createGraph(account)
  } catch {
    return
  }
  if (!graph) return

  const previous = await readState()
  const sameAccount = previous?.accountId === account.id
  // State written by an older build has no per-mailbox map; start those mailboxes from scratch.
  const known = (sameAccount && previous?.mailboxes) || {}
  const now = Date.now()

  const results = await Promise.all(
    monitoredMailboxes(account).map(async (mailbox) => {
      try {
        return { mailbox, latest: await newestInboxMessage(graph, mailbox) }
      } catch {
        // A mailbox the tenant does not grant access to must not stop the others from reporting.
        return null
      }
    })
  )

  const answered = results.filter((item): item is { mailbox: string; latest: string } => item !== null)
  // The own mailbox failing means signed out, offline or throttled: leave everything as it was.
  if (!answered.some((item) => item.mailbox === '')) return

  let unseen = false
  let arrived = false
  const mailboxes: Record<string, MailboxAlert> = { ...known }

  for (const item of answered) {
    const before = known[item.mailbox]
    const newest = item.latest ? new Date(item.latest).getTime() : 0
    // A mailbox seen for the first time starts from "now", so its existing mail is not announced.
    const seenAt = before?.seenAt ? new Date(before.seenAt).getTime() : now
    if (newest > 0 && newest > seenAt) unseen = true
    if (before && newest > new Date(before.latestReceived || 0).getTime()) arrived = true
    mailboxes[item.mailbox] = {
      latestReceived: item.latest || before?.latestReceived || '',
      seenAt: new Date(seenAt).toISOString()
    }
  }

  setMarker(unseen)
  const state: AlertState = { accountId: account.id, mailboxes }
  await chrome.storage.local.set({ [STATE_KEY]: state })

  if (arrived) chime()
}

/** The configured address for `mailbox`, so stored keys keep a stable spelling; '' for the own mailbox. */
function canonicalMailbox(account: AccountConfig, mailbox: string): string {
  if (!mailbox) return ''
  const match = account.sharedMailboxes.find((item) => sameAddress(item.address, mailbox))
  return match?.address ?? ''
}

/** Called when the app shows a mailbox: its Inbox has now been looked at, so its dot clears. */
export async function markMailSeen(mailbox = ''): Promise<void> {
  const config = await loadConfig()
  const account = config.accounts.find((item) => item.id === config.activeAccountId)
  if (!account) return
  const target = canonicalMailbox(account, mailbox)
  const previous = await readState()
  const known = (previous?.accountId === account.id && previous?.mailboxes) || {}
  const mailboxes: Record<string, MailboxAlert> = {
    ...known,
    [target]: { latestReceived: known[target]?.latestReceived ?? '', seenAt: new Date().toISOString() }
  }
  const state: AlertState = { accountId: account.id, mailboxes }
  await chrome.storage.local.set({ [STATE_KEY]: state })

  // Only clear the marker when nothing else is waiting; other mailboxes may still be unseen.
  const stillUnseen = Object.entries(mailboxes).some(([key, alert]) => {
    if (key === target) return false
    return alert.latestReceived ? new Date(alert.latestReceived).getTime() > new Date(alert.seenAt).getTime() : false
  })
  if (!stillUnseen) setMarker(false)
}

/** Starts polling while the page is open: immediately, then once a minute and when the tab returns. */
export function startMailPolling(): void {
  baseTitle = document.title.replace(/^●\s*/, '') || 'Courier'
  void poll()
  window.setInterval(() => void poll(), 60_000)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void poll()
  })
}
