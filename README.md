# SecurePass360

A local password manager for Windows with a Chrome extension. Built with Electron, React and TypeScript.

## Features

- Vault encrypted with AES-256-GCM, key derived from your master password with scrypt
- Logins, cards, addresses, secure notes and wallets
- Master password required to reveal or copy secrets; clipboard cleared after 30 seconds
- Vault history with restore, and encrypted backups
- Chrome extension over a paired, encrypted local channel; nothing is filled without your click
- Breach check through Have I Been Pwned (only a partial hash is sent)

Data stays on your computer. No software can protect you from malware already running with your privileges.

## Build

Requires Windows and Node.js 18 or later.

```bash
npm install
npx vite build
npx electron-builder --win --publish never
```

The browser import helper for Chrome's app-bound encryption is not included in this repository.

## License

[PolyForm Noncommercial 1.0.0](LICENSE). Source available: free for noncommercial use; commercial use requires written permission from MZGuard.
