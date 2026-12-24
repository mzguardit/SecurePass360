// Background Service Worker - Comunica con Electron

const ELECTRON_PORT = 24678; // Porta fissa

const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const base64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const aad = (direction) => new TextEncoder().encode(`sp360:${direction}`);

async function loadKey() {
  const { pairingCode } = await chrome.storage.local.get('pairingCode');
  if (!pairingCode) return null;
  return crypto.subtle.importKey('raw', bytes(pairingCode), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

// Every message is encrypted: the password is decrypted only here, in the browser
async function communicateWithElectron(message) {
  const failed = { error: 'Connection failed', accounts: [] };
  const key = await loadKey().catch(() => null);
  if (!key) return { ...failed, error: 'pairing-required' };
  const id = crypto.randomUUID();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad('c2s') }, key,
    new TextEncoder().encode(JSON.stringify({ id, ts: Date.now(), message })));

  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${ELECTRON_PORT}`);
    const finish = (result) => { clearTimeout(timer); try { ws.close(); } catch (e) {} resolve(result); };
    const timer = setTimeout(() => finish(failed), 4000);
    ws.onopen = () => ws.send(JSON.stringify({ v: 2, iv: base64(iv), data: base64(data) }));
    ws.onerror = () => finish(failed);
    ws.onmessage = async (event) => {
      try {
        const reply = JSON.parse(event.data);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(reply.iv), additionalData: aad('s2c') }, key, bytes(reply.data));
        const body = JSON.parse(new TextDecoder().decode(plain));
        finish(body.id === id ? body.message : failed);
      } catch (e) {
        finish(failed);
      }
    };
  });
}

// The pending login stays in memory only, per tab, for 5 minutes at most, and survives navigation
const PENDING_MS = 5 * 60 * 1000;
const site = (host) => {
  const parts = host.split('.');
  const two = parts.slice(-2).join('.');
  const shared = /^((co|com|net|org|gov|edu|ac)\.[a-z]{2}|github\.io|pages\.dev|web\.app|vercel\.app|netlify\.app)$/;
  return shared.test(two) ? parts.slice(-3).join('.') : two;
};

async function handlePending(message, sender) {
  if (!sender.tab) return {};
  const slot = `pending:${sender.tab.id}`;
  const host = new URL(sender.url).hostname;
  let entry = (await chrome.storage.session.get(slot))[slot];
  if (entry && (Date.now() - entry.ts > PENDING_MS || site(entry.domain) !== site(host))) {
    await chrome.storage.session.remove(slot);
    entry = null;
  }
  const view = (e) => (e?.password ? { prompt: { domain: e.domain, username: e.username, update: e.update } } : {});

  if (message.action === 'stageLogin') {
    // Accessi in due passaggi: ricorda l'utente scritto nella pagina precedente
    const username = message.username || entry?.username || '';
    if (!message.password) {
      if (username) await chrome.storage.session.set({ [slot]: { domain: host, username, ts: Date.now() } });
      return {};
    }
    const check = await communicateWithElectron({ type: 'checkCredential', domain: host, username, password: message.password });
    // If the app does not answer, prompt anyway: the error shows on save
    if (check.shouldPrompt === false && !message.manual) {
      await chrome.storage.session.remove(slot);
      return {};
    }
    const next = { domain: host, username, password: message.password, update: !!check.update, ts: Date.now() };
    await chrome.storage.session.set({ [slot]: next });
    return view(next);
  }
  if (message.action === 'getPending') return view(entry);
  if (message.action === 'savePending') {
    if (!entry?.password) return { success: false };
    const result = await communicateWithElectron({ type: 'savePassword', domain: entry.domain, username: entry.username, password: entry.password });
    if (result.success) await chrome.storage.session.remove(slot);
    return { success: !!result.success };
  }
  await chrome.storage.session.remove(slot);
  return {};
}

// Gestisci richieste dal content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.tab && sender.url) message.domain = new URL(sender.url).hostname;
  if (message.action === 'getPassword' || message.type === 'getPassword') {
    communicateWithElectron({
        type: 'getPassword',
        domain: message.domain,
        username: message.username
    }).then(data => {
        // Normalize response
        const accounts = data.accounts || (data.type === 'passwords' ? data.accounts : []);
        sendResponse({ accounts });
    }).catch(err => {
        console.error('[SecurePass360] Error:', err);
        sendResponse({ accounts: [] });
    });
    return true;
  } else if (message.action === 'getAccountPassword') {
    communicateWithElectron({
        type: 'getAccountPassword',
        domain: message.domain,
        username: message.username
    }).then(data => {
        sendResponse({ account: data.account });
    });
    return true;
  } else if (['stageLogin', 'getPending', 'savePending', 'dismissPending'].includes(message.action)) {
    handlePending(message, sender).then(sendResponse).catch(() => sendResponse({}));
    return true;
  } else if (message.type === 'importPasswords') {
    communicateWithElectron({ type: 'importPasswords' })
        .then(res => sendResponse(res));
    return true;
  } else if (message.type === 'scheduleClipboardClear') {
    // Forward to Electron to handle clearing (persists even if popup closes)
    communicateWithElectron({ 
        type: 'scheduleClipboardClear',
        delay: message.delay 
    });
    return false;
  }
});
