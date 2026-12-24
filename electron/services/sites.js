// Readable site names and logos. Logos come from the local browser cache: nothing is requested online.
import { app, ipcMain } from 'electron';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import initSqlJs from 'sql.js';

const GENERIC = new Set(['com', 'org', 'net', 'it', 'io', 'co', 'uk', 'de', 'eu', 'us', 'android', 'app', 'apps', 'mobile', 'client', 'www']);
const SHARED = /^((co|com|net|org|gov|edu|ac)\.[a-z]{2}|github\.io|pages\.dev|web\.app|vercel\.app|netlify\.app|workers\.dev|trycloudflare\.com)$/;

export function siteDomain(host) {
  const parts = host.split('.');
  return parts.slice(SHARED.test(parts.slice(-2).join('.')) ? -3 : -2).join('.');
}

// { title, host, kind }: Android entries are stored as android://<signature>@<package>/
export function describeSite(url) {
  const raw = String(url || '').trim();
  const android = raw.match(/^android:\/\/[^@]*@([\w.]+)/i);
  if (android) {
    const words = android[1].split('.').filter(w => !GENERIC.has(w.toLowerCase()));
    const name = words[0] || android[1];
    return { title: name[0].toUpperCase() + name.slice(1), host: `${name.toLowerCase()}.com`, kind: 'app' };
  }
  const host = raw.replace(/^[\w+.-]+:\/\//, '').split(/[/?#]/)[0].replace(/^[^@]*@/, '').replace(/:\d+$/, '').replace(/^www\./i, '').toLowerCase();
  if (!host) return { title: '', host: '', kind: 'web' };
  if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1)/.test(host)) return { title: host, host, kind: 'local' };
  return { title: host.length > 34 && host.includes('.') ? siteDomain(host) : host, host, kind: 'web' };
}

const local = process.env.LOCALAPPDATA || '';
const ROOTS = ['Google/Chrome', 'Microsoft/Edge', 'BraveSoftware/Brave-Browser'].map(p => path.join(local, p, 'User Data'));

function faviconFiles() {
  return ROOTS.flatMap(root => {
    try {
      return fs.readdirSync(root).filter(d => d === 'Default' || d.startsWith('Profile ')).map(d => path.join(root, d, 'Favicons'))
        .filter(f => fs.existsSync(f) && fs.statSync(f).size < 80 * 1024 * 1024);
    } catch { return []; }
  });
}

// hosts: array of host names. Returns { host: data URL }
export async function findIcons(hosts, files = faviconFiles()) {
  const byDomain = new Map();
  hosts.forEach(h => { const d = siteDomain(h); byDomain.set(d, [...(byDomain.get(d) || []), h]); });
  const best = new Map();
  const SQL = await initSqlJs();
  for (const file of files) {
    const copy = path.join(os.tmpdir(), `sp360-${crypto.randomUUID()}`);
    let db;
    try {
      fs.copyFileSync(file, copy);
      db = new SQL.Database(fs.readFileSync(copy));
      const votes = new Map();
      const pages = db.prepare('SELECT m.page_url, m.icon_id, f.url FROM icon_mapping m JOIN favicons f ON f.id = m.icon_id');
      while (pages.step()) {
        const [page, icon, iconUrl] = pages.get();
        const host = String(page).split('/')[2]?.replace(/:\d+$/, '').replace(/^www\./, '');
        if (!host) continue;
        for (const h of byDomain.get(siteDomain(host)) || []) {
          const all = votes.get(h) || votes.set(h, new Map()).get(h);
          const v = all.get(icon) || all.set(icon, { count: 0, exact: 0, own: String(iconUrl).split('/')[2]?.endsWith(siteDomain(h)) }).get(icon);
          v.count++;
          if (host === h) v.exact++;
        }
      }
      pages.free();
      const image = db.prepare('SELECT image_data, width FROM favicon_bitmaps WHERE icon_id = ? AND length(image_data) BETWEEN 60 AND 40000 ORDER BY width DESC LIMIT 1');
      for (const [host, all] of votes) {
        const total = [...all.values()].reduce((n, v) => n + v.count, 0);
        const ranked = [...all].filter(([, v]) => v.own || (v.count >= 3 && v.count / total > 0.25))
          .sort(([, a], [, b]) => b.exact - a.exact || b.count - a.count);
        if (!ranked.length) continue;
        const [icon, v] = ranked[0];
        const row = image.getAsObject([icon]);
        const score = (v.own ? 10000 : 0) + (v.exact ? 1000 : 0) + (row.width || 0);
        if (row.image_data && score > (best.get(host)?.score || 0)) best.set(host, { score, url: `data:image/png;base64,${Buffer.from(row.image_data).toString('base64')}` });
      }
      image.free();
    } catch { /* a locked or damaged cache only means no logos from it */ } finally {
      db?.close();
      fs.rmSync(copy, { force: true });
    }
  }
  return Object.fromEntries([...best].map(([host, { url }]) => [host, url]));
}

const BROWSER_EXE = {
  'Google Chrome': 'Google/Chrome/Application/chrome.exe', 'Microsoft Edge': 'Microsoft/Edge/Application/msedge.exe',
  'Brave Browser': 'BraveSoftware/Brave-Browser/Application/brave.exe', 'Mozilla Firefox': 'Mozilla Firefox/firefox.exe', Opera: 'Programs/Opera/opera.exe',
};

export function registerSiteHandlers(vaultService) {
  let cache = {};
  let cachedFor = '';
  ipcMain.handle('site-icons', async () => {
    if (vaultService.isLocked) return {};
    const hosts = [...new Set(vaultService.loadVault().map(e => describeSite(e.url)).filter(s => s.host && s.kind !== 'local').map(s => s.host))];
    const key = hosts.sort().join('|');
    if (key !== cachedFor) { cache = await findIcons(hosts); cachedFor = key; }
    return cache;
  });

  ipcMain.handle('browser-icons', async () => {
    const icons = {};
    for (const [name, rel] of Object.entries(BROWSER_EXE)) {
      const exe = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], local].filter(Boolean).map(r => path.join(r, rel)).find(f => fs.existsSync(f));
      if (exe) try { icons[name] = (await app.getFileIcon(exe, { size: 'large' })).toDataURL(); } catch { /* fallback icon in the UI */ }
    }
    return icons;
  });

  return { forget: () => { cache = {}; cachedFor = ''; } };
}
