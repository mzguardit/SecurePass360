<p align="center"><img src="icon256.png" width="96" alt="SecurePass360 logo"></p>

<h1 align="center">SecurePass360</h1>

<p align="center">A local-first password manager for Windows, with a companion Chrome extension.<br>Your vault stays on your computer. Every feature is free.</p>

![SecurePass360 dashboard](docs/Screenshoot_2.9.png)

<sub>Screenshot from an earlier release; the current interface differs.</sub>

## Highlights

**Vault**
- Logins, cards, addresses, secure notes and crypto wallets
- Search, including inside protected notes without revealing them
- Password generator and strength indicators
- Version history with one-click restore, and encrypted backups

**Security**
- AES-256-GCM encryption, key derived from your master password with scrypt
- The key is never written to disk
- Master password required to reveal or copy secrets; clipboard cleared after 30 seconds
- Auto-lock on inactivity, screen lock and suspend
- Per-entry check against Have I Been Pwned: only the first 5 characters of the password hash are sent

**Browser**
- Chrome extension paired with a one-time code, talking to the app over an encrypted channel on `127.0.0.1`
- Nothing is filled without your click
- Save new logins when you sign in, or from the lock icon at any time
- Optional protection of saved-password files for Chrome, Edge, Brave, Firefox and Opera

**Interface**
- Five themes: Graphite, OLED Black, Midnight, Forest and Sand

## Install

1. Download the installer from the [latest release](../../releases/latest) and run it. Administrator rights are required.
2. Create your master password. Store it safely: without it or your recovery key, the vault cannot be opened.

### Chrome extension

1. In the app, open **Settings → Chrome extension → Open bundled folder**.
2. In `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select that folder.
3. In **Settings**, copy the pairing code and paste it into the extension popup.

The version currently on the Chrome Web Store (1.0) is not compatible with this release.

## Build from source

Requires Windows and Node.js 18 or later.

```bash
npm install
npx vite build
npx electron-builder --win --publish never
```

The helper for importing from Chrome's app-bound encryption is not included in this repository, so that import path is unavailable in self-built copies.

## Security model

SecurePass360 protects your data at rest and against casual access. No password manager can protect you from malware already running with your privileges. This project has not had an independent security audit.

Please report vulnerabilities privately to support@mzguard.com rather than opening a public issue.

## License

[PolyForm Noncommercial License 1.0.0](LICENSE). The source is available: you may use, study, modify and share it for noncommercial purposes. **Commercial use requires written permission** from MZGuard (support@mzguard.com).

Copyright © 2026 MZGuard · [mzguard.com](https://mzguard.com)
