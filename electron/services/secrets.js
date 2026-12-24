// Secrets stay in the main process: the UI gets them only after the password is re-entered
import { ipcMain, clipboard } from 'electron';
import crypto from 'crypto';
import vaultService from './vault.js';
import configService from './config.js';
import { pairingKey } from './pairing.js';
import { describeSite } from './sites.js';

const FIELDS = ['password', 'cardNumber', 'cvv', 'note', 'seedPhrase'];
const GRACE_MS = 60_000;
const CLIPBOARD_MS = 30_000;
let authUntil = 0;
let failures = 0;
let blockedUntil = 0;
let clipboardTimer;

const needsAuth = () => !!configService.getAll().masterPasswordHash && Date.now() > authUntil;
const find = id => (vaultService.isLocked ? null : vaultService.loadVault().find(e => e.id === id));
const plain = (entry, field) => (FIELDS.includes(field) ? (entry[field] ? vaultService.decrypt(entry[field]) : '') : entry[field] || '');

// Mask all text except the parts matching the search: the position shows, not the content
export function maskMatches(text, query) {
  const low = text.toLowerCase();
  const q = query.toLowerCase();
  if (!low.includes(q)) return null;
  const out = [...text].length === text.length ? text.split('') : [...text];
  const visible = new Set();
  for (let i = low.indexOf(q); i !== -1; i = low.indexOf(q, i + q.length)) {
    for (let j = i; j < i + q.length; j++) visible.add(j);
  }
  return out.map((c, i) => (visible.has(i) || /\s/.test(c) ? c : '•')).join('');
}

// Same scale as the extension popup
function strengthLevel(p) {
  const met = [p.length >= 8, /[A-Z]/.test(p), /[0-9]/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;
  return met < 2 ? 'weak' : met < 4 ? 'medium' : 'strong';
}

const sha1 = value => crypto.createHash('sha1').update(value).digest('hex').toUpperCase();

// Have I Been Pwned: only the 5-character hash prefix is sent, never the password
async function breachCount(hash) {
  const res = await fetch(`https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const line = (await res.text()).split('\n').find(l => l.startsWith(hash.slice(5)));
  return line ? Number(line.split(':')[1]) : 0;
}

export function registerSecretHandlers(verifyPassword) {
  ipcMain.handle('list-items', () => {
    const entries = vaultService.loadVault();
    if (vaultService.isLocked) return [];
    const uses = new Map();
    const rows = entries.map(e => {
      const type = e.type || 'login';
      const secret = type === 'login' ? plain(e, 'password') || '' : '';
      const digest = secret && crypto.createHash('sha256').update(secret).digest('hex');
      if (digest) uses.set(digest, (uses.get(digest) || 0) + 1);
      const site = describeSite(e.url);
      const last4 = type === 'card' ? (plain(e, 'cardNumber') || '').slice(-4) : '';
      const title = { login: site.title, card: e.cardHolder, address: e.fullName, note: e.name, crypto: e.walletName }[type];
      const subtitle = { login: e.username, card: last4 && `•••• ${last4}`, address: e.city, note: 'Protected content', crypto: e.network }[type];
      return { id: e.id, type, title: title || { card: 'Card', address: 'Address', note: 'Secure Note', crypto: 'Wallet' }[type] || 'Untitled',
        subtitle: subtitle || '', updatedAt: e.updatedAt || e.createdAt || null, level: secret ? strengthLevel(secret) : null, leaked: type === 'login' && !!e.isLeaked,
        leakCount: e.leakCount || 0, host: type === 'login' ? site.host : '', site: type === 'login' ? site.kind : '', digest };
    });
    return rows.map(({ digest, ...r }) => ({ ...r, reused: !!digest && uses.get(digest) > 1 }));
  });

  // Search notes without handing their text to the UI (3 characters minimum)
  ipcMain.handle('search-notes', (event, query) => {
    const q = String(query || '').trim();
    if (q.length < 3 || vaultService.isLocked) return {};
    const found = {};
    for (const e of vaultService.loadVault()) {
      const masked = e.note && maskMatches(plain(e, 'note') || '', q);
      if (masked) found[e.id] = masked;
    }
    return found;
  });

  ipcMain.handle('reauth', (event, password) => {
    if (Date.now() < blockedUntil) return { ok: false, error: 'Too many attempts: wait 30 seconds.' };
    if (!verifyPassword(String(password))) {
      if (++failures >= 5) { blockedUntil = Date.now() + 30_000; failures = 0; }
      return { ok: false, error: 'Incorrect password.' };
    }
    failures = 0;
    authUntil = Date.now() + GRACE_MS;
    return { ok: true };
  });

  ipcMain.handle('get-item', (event, id) => {
    if (needsAuth()) return { needsAuth: true };
    const entry = find(id);
    if (!entry) return { error: 'Item not available' };
    const item = { ...entry };
    for (const f of FIELDS) if (item[f]) item[f] = plain(entry, f) ?? '';
    return { item };
  });

  ipcMain.handle('get-public-item', (event, id) => {
    const entry = find(id);
    if (!entry) return null;
    return Object.fromEntries(Object.entries(entry).filter(([k]) => !FIELDS.includes(k)));
  });

  ipcMain.handle('copy-field', (event, id, field) => {
    if (FIELDS.includes(field) && needsAuth()) return { needsAuth: true };
    const entry = find(id);
    const value = entry && plain(entry, String(field));
    if (!value) return { error: 'Nothing to copy' };
    clipboard.writeText(String(value));
    clearTimeout(clipboardTimer);
    clipboardTimer = setTimeout(() => { if (clipboard.readText() === String(value)) clipboard.clear(); }, CLIPBOARD_MS);
    return { ok: true };
  });

  ipcMain.handle('check-leak', async (event, id) => {
    const entry = find(id);
    const secret = entry && plain(entry, 'password');
    if (!secret) return { error: 'No password' };
    try {
      const count = await breachCount(sha1(secret));
      vaultService.setLeaks({ [id]: count });
      return { count };
    } catch {
      return { error: 'Check failed: verify your connection.' };
    }
  });

  let scanning = false;
  ipcMain.handle('scan-vault', async (event) => {
    if (scanning) return { error: 'A scan is already running.' };
    if (vaultService.isLocked) return { error: 'Vault locked' };
    const idsByHash = new Map();
    for (const e of vaultService.loadVault()) {
      const secret = (e.type || 'login') === 'login' && plain(e, 'password');
      if (secret) { const h = sha1(secret); idsByHash.set(h, [...(idsByHash.get(h) || []), e.id]); }
    }
    scanning = true;
    const queue = [...idsByHash.keys()];
    const total = queue.length;
    const results = {};
    let done = 0;
    let failed = 0;
    const worker = async () => {
      for (let hash; (hash = queue.pop()) && !vaultService.isLocked;) {
        try { const count = await breachCount(hash); idsByHash.get(hash).forEach(id => { results[id] = count; }); } catch { failed++; }
        if (!event.sender.isDestroyed()) event.sender.send('scan-progress', { done: ++done, total });
      }
    };
    try { await Promise.all(Array.from({ length: 6 }, worker)); } finally { scanning = false; }
    if (vaultService.isLocked) return { error: 'The vault was locked during the scan.' };
    if (total && failed === total) return { error: 'Scan failed: verify your connection.' };
    vaultService.setLeaks(results);
    configService.saveConfig({ lastVaultScan: Date.now() });
    return { checked: total - failed, failed, leaked: Object.values(results).filter(Boolean).length };
  });

  ipcMain.handle('copy-pairing-code', () => {
    if (needsAuth()) return { needsAuth: true };
    const code = pairingKey().toString('base64');
    clipboard.writeText(code);
    clearTimeout(clipboardTimer);
    clipboardTimer = setTimeout(() => { if (clipboard.readText() === code) clipboard.clear(); }, 60_000);
    return { ok: true };
  });

  return { forget: () => { authUntil = 0; clipboard.clear(); } };
}
