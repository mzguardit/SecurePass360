# SecurePass360 2.0.9

All features are now free, and the source is available under PolyForm Noncommercial 1.0.0.

## Security
- The encryption key is no longer stored on disk; the master password is asked at each launch
- A locked or unreadable vault can no longer be overwritten with an empty one
- Master password required to reveal or copy secrets
- New encrypted, paired channel between app and extension
- Auto-lock, hardened application window, stricter domain matching

## New
- Vault history and restore
- Redesigned vault, five themes and a new logo
- Search inside protected notes
- Redesigned extension with account picker and persistent "Save password" prompt

## Fixed
- Data loss caused by saving while the vault was locked
- Extension popup opening by itself on some sites
- Username not filled on some login forms

## Upgrading
- Back up your vault before installing.
- Reload the extension in `chrome://extensions` and pair it with the code from Settings.
- The Chrome Web Store version 1.0 is not compatible.

## Known limitations
- The uninstaller is not code-signed.
- The online breach-scan page depends on a service that is not yet available.
