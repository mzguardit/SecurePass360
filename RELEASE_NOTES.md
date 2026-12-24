# SecurePass360 2.0.9

A major release: stronger security, a redesigned app and Chrome extension, and **every feature is now free**.

## Highlights
- All features unlocked for everyone, no license key needed
- Source available under the PolyForm Noncommercial License 1.0.0
- Every page redesigned, with five themes and a new logo
- Whole-vault breach scan that works, with no account needed
- Vault history with one-click restore
- Encrypted, paired connection between the app and the browser extension

## Security
- The encryption key is no longer stored on disk; the master password is required at every launch
- Stronger password verifier that no longer exposes key material
- Master password required to reveal or copy passwords, card data, notes and recovery phrases
- Temporary lockout after repeated wrong attempts
- Clipboard cleared 30 seconds after copying
- Secrets are kept out of the vault list and loaded only when requested
- Configurable auto-lock, plus lock on screen lock and suspend
- Hardened application window: sandbox on, developer tools and external navigation blocked
- The installed app refuses to start with debugging switches
- The app no longer downloads and runs updates by itself

## Dashboard and breach scan
- Security score, with the fix that improves it most
- Leaked, weak and reused passwords listed together; each opens its entry
- Breach Scan checks every login against Have I Been Pwned. Only the first 5 characters of each password's hash are sent
- Optional daily scan after unlocking

## Vault
- Accounts on the same site are grouped, with filters for leaked, weak and reused passwords
- Site logos read from your browser's local cache: nothing is downloaded
- Readable names for Android app entries
- New layout with categories, list and detail view
- Search inside protected notes: the match is highlighted while the rest stays hidden
- Password strength, reuse warnings and a per-entry breach check (Have I Been Pwned)
- Password generator in the entry editor
- History: the last 30 versions, plus one per day for the last 30 days with changes
- Restoring keeps the current state in history too

## Chrome extension
- Redesigned popup and account picker, with search and matching themes
- One-time pairing code; only approved extensions can connect
- The picker opens only when you click the lock icon: no more unwanted popups
- "Save password?" stays on screen after the page changes, until you save or dismiss it
- Save the current login at any time from the lock icon
- Detects changed passwords and offers to update them
- Works with two-step and button-only login forms
- Stricter domain matching against look-alike and shared-hosting sites
- Password generator now uses cryptographically secure randomness

## Fixed
- Data loss when a locked vault was saved as empty
- Vault writes are now atomic, so an interrupted save cannot leave a partial file
- Username left empty on some login forms
- Crash when the local port was already in use
- False update notifications

## Changed
- New app, installer and extension icon
- Title is now simply "SecurePass360"
- "System Active" indicator removed from the sidebar

## Before you upgrade
1. Back up your vault.
2. Make sure you know your master password.
3. Reload the extension in `chrome://extensions` and pair it with the code from **Settings**.

## Known limitations
- The Chrome Web Store version (1.0) is not compatible: use the bundled extension.
- Versions saved with a previous master password cannot be opened after you change it.
- The uninstaller is not code-signed.
- No software can protect you from malware already running with your privileges.
