# Courier (Nextcloud app)

Courier is a Nextcloud app for Microsoft 365: mail, calendar, tasks and contacts in a three-pane
layout, with support for **delegated/shared mailboxes** and **sending as other users**.

It talks to **Microsoft Graph** directly from the browser, so mail never passes through a third-party
server. The Nextcloud app supplies the page, the per-user settings store and the Content Security
Policy that lets the browser reach Microsoft; the UI and Graph code are the same as the original
Chrome extension.

## Features

- **Mail**: folder tree with unread counts, message list, reading pane, search, reply /
  reply all / forward, delete, flag, mark unread, attachment download, and drag-and-drop of a
  message onto any folder in your own or a delegated mailbox.
- **Favourites**: star any folder — in your own mailbox or a delegated one — to pin it above the
  tree and jump straight to it.
- **Junk and phishing**: report from the reading pane; the message is moved to Junk Email and the
  folder counts update.
- **Mail templates**: save named subject/body snippets in Settings and drop them into a new message,
  reply or forward from the template button in the composer; the body goes in at the cursor and the
  subject only fills in when the subject field is still empty. Templates support placeholders —
  `{first name}`, `{recipient}`, `{sender}`, `{me}`, `{subject}`, `{date}`, `{time}` — resolved from the
  message being written when the template is inserted; unrecognised placeholders are left as typed.
- **Categories**: every open message lists its Outlook categories as chips; add or remove them from
  the tag button, picking from the mailbox's category list or typing a new name. Category colours are not
  rendered.
- **Reactions**: messages other Outlook users reacted to show their emoji as chips under the sender
  details. Outlook keeps reactions in Exchange properties outside the Graph API, so Courier can read
  them but not add one.
- **Emoji reply**: the React button sends one of Outlook's six reaction emoji as a reply.
- **Quick actions**: define reusable jobs in Settings — forward to fixed recipients, file the message
  into a folder across your own and delegated mailboxes, and/or call an http(s) endpoint — then run
  them from the lightning button in the reading pane or with a single key. Endpoint URLs and POST
  bodies are templates over the message (`{{subject}}`, `{{from}}`, `{{to}}`, `{{received}}`,
  `{{body}}` and friends). The endpoint must allow cross-origin requests (CORS) from the Nextcloud
  site.
- **Compose**: rich text, To/Cc/Bcc, attachments, a **From identity picker**, and separate HTML
  signatures for new messages, replies and forwards.
- **Delegated mailboxes**: add shared mailboxes (or mailboxes you have Full Access to) and
  read/send from them. Folders, calendar and contacts all follow the selected mailbox.
- **Send as / send on behalf**: add extra addresses to send from without opening that mailbox.
- **Calendar**: month or week grid with an agenda for the selected day and event creation with
  attendees. Every calendar in the mailbox — and in its delegated mailboxes — can be shown or hidden
  from the toolbar above the grid, with colour-coded events.
- **Contacts**: searchable contact list with a detail card, compose shortcut, and create/edit/delete.
- **Tasks**: Microsoft To Do lists with open and completed tasks — add, edit, complete and delete,
  with a due date, importance and notes.
- **Multiple accounts** signed in at once, with an account switcher.
- **New mail alerts**: while the Courier page is open, the active account's Inbox — and every
  delegated mailbox — is checked once a minute. A dot in the tab title marks unseen mail and a short
  chime plays for each new message.
- Light and dark appearance with the toggle in the top bar.

## Requirements

- Nextcloud 31 to 35
- A Microsoft 365 / Exchange Online mailbox
- Ability to register an application in Microsoft Entra ID (or get a client ID from an admin)
- Node.js 20+ (only for building the front-end assets)

## 1. Build and install

```bash
bun install        # or: npm install
bun run build      # or: npm run build
```

The build writes `js/courier-app.js` and `css/courier-app-v2.css`. Both are committed, so a prebuilt copy works
without building first.

Copy or clone this folder into your Nextcloud `apps/` directory as `courier`, then enable it:

```bash
occ app:enable courier
```

The app then appears in the Nextcloud app menu as **Courier**.

## 2. Register the Entra application

1. Open the [Microsoft Entra admin center](https://entra.microsoft.com) → **App registrations**
   → **New registration**.
2. Name it (for example `Courier`), choose **Accounts in this organizational directory only**,
   and create it.
3. **Authentication** → **Add a platform** → **Single-page application** and add the redirect URI
   exactly as the Courier Settings page shows it:

   ```
   https://<your-nextcloud-host>/index.php/apps/courier/
   ```

   It must be registered as a **Single-page application** (not "Mobile and desktop"): that is what
   lets the browser redeem the authorization code with PKCE, without a client secret. The exact form
   of the URL depends on your Nextcloud web root and pretty-URL setting; copy it from Settings.
4. **API permissions** → **Add a permission** → **Microsoft Graph** → **Delegated permissions**
   and add:

   | Permission | Why |
   | --- | --- |
   | `User.Read` | Read the signed-in profile |
   | `Mail.ReadWrite` | Read and manage your mail |
   | `Mail.Send` | Send mail |
   | `Calendars.ReadWrite` | Read and create calendar events |
   | `Contacts.ReadWrite` | Read contacts |
   | `Tasks.ReadWrite` | Read and manage Microsoft To Do tasks |
   | `Mail.ReadWrite.Shared` | Read/write delegated mailboxes |
   | `Mail.Send.Shared` | Send from delegated mailboxes and send as others |
   | `Calendars.ReadWrite.Shared` | Delegated calendars |
   | `Contacts.ReadWrite.Shared` | Delegated contacts |
   | `MailboxSettings.ReadWrite` | Read the master category list for category suggestions |

5. If your tenant does not allow user consent, click **Grant admin consent**. If you are not a
   tenant administrator, Settings shows a tenant-wide admin consent link to send them.
6. Copy the **Application (client) ID** from the overview page.

## 3. Sign in

Open **Courier** from the Nextcloud app menu. Paste the client ID (tenant defaults to
`organizations`) in Settings, then **Sign in with Microsoft**. Microsoft's sign-in page opens in a
pop-up window; allow pop-ups for your Nextcloud site. When sign-in finishes, the pop-up closes and
the app is ready.

A Nextcloud administrator can set a server-wide default Entra application in **Administration
settings → Courier** (application (client) ID and directory (tenant)). Users who leave those fields
empty in Courier Settings use the server default. A value a user saves in Courier Settings replaces
the server default for that user.

## 4. Delegated mailboxes and send-as

**Delegated mailboxes** (Settings → Delegated mailboxes): add the mailbox's SMTP address. You need
Exchange **Full Access** (or folder-level delegation) to that mailbox.

**Send as** (Settings → Send as): add addresses you can send from. Exchange decides between Send As,
Send on Behalf, or denies the send; a denial is shown verbatim in the composer.

## Storage and security

- Settings, accounts, templates, quick actions, favourites and Microsoft sign-in tokens are stored
  **per Nextcloud user** in Nextcloud's user preferences (`oc_preferences`, app `courier`), encrypted
  with the instance secret. They follow the Nextcloud account across browsers.
- The app page runs under Nextcloud's Content Security Policy; the Courier page adds permission to
  reach Microsoft Graph and the Entra sign-in endpoints (`https:` connections, images and frames).
- Message HTML is sanitized with DOMPurify and rendered in a sandboxed iframe with a strict CSP.
  Remote images are blocked until you choose to load them, unless the sender is on the trusted
  senders list.
- Every request validates that the mailbox and From address belong to the signed-in account.

## Differences from the Chrome extension

- **No polling while the page is closed.** The extension had a background worker; the Nextcloud app
  only checks for new mail while the Courier page is open. The alert marker is a dot in the browser
  tab title instead of a badge on a toolbar icon, and the chime can be blocked by the browser's
  autoplay rules until you interact with the page.
- **No `mailto:` link interception.** Opening `.../apps/courier/?mailto=mailto:...` still opens the
  composer with the link's fields.
- **Quick action endpoints must allow CORS** from the Nextcloud origin. The extension could ask for a
  host permission instead.
- **Pop-ups are required** for Microsoft sign-in and silent session renewal. If the browser blocks
  the pop-up, sign in again from Settings.
- Settings and tokens live in Nextcloud instead of one browser profile, and are encrypted at rest.

## Develop

```bash
bun run watch      # rebuild js/ and css/ on change (then run the build step once to place files)
bun run typecheck
```

`vite build` writes the bundle to `build/`; the `build` script moves it into `js/courier-app.js` and
`css/courier-app-v2.css`, which Nextcloud loads through the app template. Hard-reload the page after a
rebuild: Nextcloud app assets carry long cache headers.

### Layout

```
appinfo/info.xml            App id, navigation entry, Nextcloud version range
appinfo/routes.php          Page route and the state API routes
lib/Controller/             PageController (page + CSP), StateController (encrypted per-user store)
templates/index.php         App mount point; loads js/courier-app.js and css/courier-app-v2.css
src/renderer/src/           React app page
  platform/chrome-shim.ts   Browser replacement for chrome.runtime/storage/identity/tabs/permissions
src/background/             Graph client, auth, config, handlers, notifications, quick actions
src/shared/                 Types shared by the UI and the Graph code
```

## Known limitations

- Graph delegated access does not support change notifications for shared mailboxes; Courier polls
  the open folder every 90 seconds.
- Inline (`cid:`) images in received mail are resolved from their attachments and displayed with the
  message, within 4 MB per image and 10 MB per message.
- Attachments up to 3 MB go inline with the send request. Larger files use a Graph upload session;
  one message can carry up to 150 MB (Graph's session ceiling), though the tenant's own message-size
  limit usually applies first.
- No offline cache: the message list is read from Graph each time.
- Exchange on-premises is not supported — Graph requires Exchange Online.
- Archive mailboxes are not accessible through the mail API (a Graph limitation).
- **Report junk** and **Report phishing** move the message to Junk Email but submit nothing to
  Microsoft.
- Messages can only be dragged between folders of the same mailbox.
- **Print** uses the browser print dialog on a print-only sheet; **Save as PDF** writes a PDF file
  directly.

## Licence

MIT
