// Encrypted channel: without the pairing code no program can read or impersonate the extension
import crypto from 'crypto';
import { safeStorage } from 'electron';
import configService from './config.js';

const seen = new Map();

export function pairingKey() {
  const stored = configService.getAll().bridgeKey;
  if (stored) {
    try { return Buffer.from(safeStorage.decryptString(Buffer.from(stored, 'base64')), 'base64'); } catch { /* rigenerata sotto */ }
  }
  const key = crypto.randomBytes(32);
  configService.saveConfig({ bridgeKey: safeStorage.encryptString(key.toString('base64')).toString('base64') });
  return key;
}

export function open(envelope, key) {
  const raw = Buffer.from(envelope.data, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
  d.setAAD(Buffer.from('sp360:c2s'));
  d.setAuthTag(raw.subarray(-16));
  const body = JSON.parse(Buffer.concat([d.update(raw.subarray(0, -16)), d.final()]).toString('utf8'));
  const now = Date.now();
  for (const [id, ts] of seen) if (now - ts > 60_000) seen.delete(id);
  if (Math.abs(now - body.ts) > 30_000 || seen.has(body.id)) throw new Error('Messaggio scaduto o ripetuto');
  seen.set(body.id, now);
  return body;
}

export function seal(id, message, key) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from('sp360:s2c'));
  const data = Buffer.concat([c.update(JSON.stringify({ id, message }), 'utf8'), c.final(), c.getAuthTag()]);
  return JSON.stringify({ v: 2, iv: iv.toString('base64'), data: data.toString('base64') });
}
