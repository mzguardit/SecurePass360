import { dialog } from 'electron';
import { pairingKey, open, seal } from './pairing.js';
import http from 'http';
import { WebSocketServer } from 'ws';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import os from 'os';
import initSqlJs from 'sql.js';
import { execSync, exec } from 'child_process';
import { app } from 'electron';
import vaultService from './vault.js';
import configService from './config.js';

const fsPromises = fs.promises;
const ALGORITHM = 'aes-256-cbc';
const ENCRYPTION_KEY = crypto.scryptSync(
  os.hostname() + process.env.COMPUTERNAME,
  'browser-password-protector-salt',
  32
);

class ExtensionBridge {
  constructor(protector) {
    this.httpServer = null;
    this.wsServer = null;
    this.port = 24678;
    this.protector = protector;
    this.chromeKey = null;
  }

  getServicePath(fileName) {
    // Helper to find executables in both Dev and Prod (ASAR unpacked)
    const isDev = !app.isPackaged;
    if (isDev) {
      return path.join(process.cwd(), 'electron', 'services', fileName);
    } else {
      // In production, asarUnpack puts files in resources/app.asar.unpacked
      return path.join(process.resourcesPath, 'app.asar.unpacked', 'electron', 'services', fileName);
    }
  }

  async start() {
    this.httpServer = http.createServer((req, res) => {
      // SECURITY: Origin Validation
      const origin = req.headers.origin;
      // Allow Chrome/Firefox extensions and local dev tools
      const isAllowed = origin && (
          origin.startsWith('chrome-extension://') || 
          origin.startsWith('moz-extension://') ||
          origin === 'http://localhost:5173' // Dev UI
      );

      if (!isAllowed && req.method !== 'GET') { // only approved origins
          // Actually, for local server, sometimes origin is missing (e.g. curl). 
          // But browsers ALWAYS send Origin for CORS/WS.
          if (origin) {
            res.writeHead(403);
            res.end();
            return;
          }
      }

      if (isAllowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
      }
      
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

      if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
      }

      if (req.url === '/status') {
        this.handleStatus(req, res);
      } else if (req.url === '/focus') {
        this.handleFocus(req, res);
      } else {
        res.writeHead(404);
        res.end();
      }
    });

    this.wsServer = new WebSocketServer({ 
        server: this.httpServer,
        verifyClient: (info, cb) => {
            const origin = info.origin;
            // SECURITY: only extensions explicitly approved by the user
            this.approveOrigin(origin).then(ok => ok ? cb(true) : cb(false, 403, 'Forbidden'));
        }
    });
    
    // l'errore di porta occupata e' gia' gestito sul server HTTP
    this.wsServer.on('error', () => {});
    
    this.wsServer.on('connection', (ws) => {
      
      ws.on('message', async (data) => {
        try {
          const key = pairingKey();
          let body;
          try {
            body = open(JSON.parse(data.toString()), key);
          } catch {
            ws.send(JSON.stringify({ type: 'pairing-required' }));
            return;
          }
          const secure = { send: (text) => ws.send(seal(body.id, JSON.parse(text), key)) };
          await this.handleMessage(secure, body.message);
        } catch (err) {
          console.error('[Extension] Errore messaggio:', err);
          ws.send(JSON.stringify({ type: 'error', message: err.message }));
        }
      });
      
      ws.on('close', () => {
      });
      
      ws.on('error', (err) => {
        console.error('[Extension] WebSocket errore:', err);
      });
    });

    return new Promise((resolve, reject) => {
        // Handle server errors (like port in use)
        const errorHandler = (e) => {
            if (e.code === 'EADDRINUSE') {
                // Remove listener to prevent memory leaks if we were to retry
                this.httpServer.removeListener('error', errorHandler);
                resolve(false); // Resolve gracefully, don't crash
            } else {
                console.error('[Extension] Server error:', e);
                reject(e);
            }
        };

        this.httpServer.on('error', errorHandler);

        try {
            // Use 127.0.0.1 explicitly to avoid IPv6 ::1 issues
            this.httpServer.listen(this.port, '127.0.0.1', () => {
                resolve(true);
            });
        } catch (e) {
            errorHandler(e);
        }
    });
  }

  async approveOrigin(origin) {
    if (!/^(chrome|moz)-extension:\/\/[a-z0-9-]+$/i.test(origin || '')) return false;
    // Our extension ID (same as the Chrome Web Store, pinned by "key" in the manifest)
    if (origin === 'chrome-extension://dknkoaonkjneognmbgkgmegagnaopgnp') return true;
    const allowed = configService.getAll().allowedExtensions || [];
    if (allowed.includes(origin)) return true;
    this.denied ??= new Set();
    if (this.denied.has(origin) || this.asking) return false;
    this.asking = true;
    try {
      const { response } = await dialog.showMessageBox({
        type: 'warning',
        buttons: ['Block', 'Allow'],
        defaultId: 0,
        cancelId: 0,
        title: 'SecurePass360',
        message: 'A browser extension is requesting access to your passwords',
        detail: `${origin}\n\nAllow only if you have just installed or used the SecurePass360 extension.`
      });
      if (response !== 1) { this.denied.add(origin); return false; }
      configService.saveConfig({ allowedExtensions: [...allowed, origin] });
      return true;
    } finally {
      this.asking = false;
    }
  }

  async handleMessage(ws, message) {
    
    if (message.type === 'getPassword') {
      // 1. Get passwords from Secure Vault (Priority)
      const vaultPasswords = vaultService.getPasswords(message.domain);
      
      // 2. Get passwords from Chrome (Fallback/Legacy)
      let chromePasswords = [];
      try {
        chromePasswords = await this.getPasswordForDomain(message.domain);
      } catch (e) {
        console.error('[Extension] Error reading Chrome DB:', e);
      }

      // Merge lists (Vault overrides Chrome if same username)
      const merged = [...vaultPasswords];
      for (const cp of chromePasswords) {
        if (!merged.find(vp => vp.username === cp.username)) {
          merged.push(cp);
        }
      }

      
      // Security: If multiple accounts, strip passwords to minimize exposure
      const fullVault = vaultService.loadVault();
      // Force reload config to ensure we have latest Pro status
      const isPro = configService.config.isPro;

      const accountsToSend = merged.map(p => {
          // Check Pro Limit (100 items)
          let isProRestricted = false;
          if (!isPro && p.id) { // Only check vault items if NOT Pro
              const index = fullVault.findIndex(v => v.id === p.id);
              if (index >= 100) {
                  isProRestricted = true;
              }
          }
          
          if (isProRestricted) {
              return {
                  username: p.username,
                  url: p.url,
                  upgradeRequired: true,
                  password: null
              };
          }

          if (p.password !== undefined) { // the password is sent only when you pick the account
              return { 
                  username: p.username, 
                  url: p.url, 
                  requiresFetch: true // Flag to tell frontend to fetch on demand
              };
          }
          // If single account, send everything for instant autofill
          return { 
              username: p.username, 
              password: p.password, 
              url: p.url 
          };
      });

      ws.send(JSON.stringify({
        type: 'passwords',
        accounts: accountsToSend,
        count: merged.length
      }));
    } else if (message.type === 'getCards') {
      const cards = vaultService.getCards();
      ws.send(JSON.stringify({
          type: 'cards',
          cards: cards
      }));
    } else if (message.type === 'getAddresses') {
      const addresses = vaultService.getAddresses();
      ws.send(JSON.stringify({
          type: 'addresses',
          addresses: addresses
      }));
    } else if (message.type === 'getAccountPassword') {
      // On-Demand Password Retrieval
      const vaultPasswords = vaultService.getPasswords(message.domain);
      let chromePasswords = [];
      try {
        chromePasswords = await this.getPasswordForDomain(message.domain);
      } catch (e) {}

      const merged = [...vaultPasswords];
      for (const cp of chromePasswords) {
        if (!merged.find(vp => vp.username === cp.username)) {
          merged.push(cp);
        }
      }
      
      const account = merged.find(p => p.username === message.username);
      
      if (account) {
          let isProRestricted = false;
          const isPro = configService.config.isPro;
          
          if (!isPro && account.id) {
              const fullVault = vaultService.loadVault();
              const index = fullVault.findIndex(v => v.id === account.id);
              if (index >= 100) isProRestricted = true;
          }

          if (isProRestricted) {
              ws.send(JSON.stringify({
                  type: 'error',
                  message: 'Upgrade Required',
                  upgradeRequired: true
              }));
          } else {
              ws.send(JSON.stringify({
                  type: 'accountPassword',
                  account: {
                      username: account.username,
                      password: account.password,
                      url: account.url
                  }
              }));
          }
      } else {
           ws.send(JSON.stringify({ type: 'error', message: 'Account not found' }));
      }
    } else if (message.type === 'checkCredential') {
      const match = vaultService.getPasswords(message.domain).find(a => a.username === message.username);
      const update = !!match && !!message.password && match.password !== message.password;
      ws.send(JSON.stringify({
        type: 'checkCredentialResult',
        shouldPrompt: !match || update,
        update
      }));
    } else if (message.type === 'savePassword') {
      // Se l'account esiste gia' (anche salvato come URL completo) si aggiorna, senza duplicarlo
      const known = vaultService.getPasswords(message.domain).find(a => a.username === message.username);
      if (known?.id) vaultService.updatePassword(known.id, { password: message.password });
      else vaultService.addPassword(message.domain, message.username, message.password);
      ws.send(JSON.stringify({ type: 'saved', success: true }));
    } else if (message.type === 'scheduleClipboardClear') {
      setTimeout(() => {
        const { clipboard } = require('electron');
        clipboard.writeText('');
      }, message.delay || 30000);
    } else if (message.type === 'importPasswords') {
      this.importAllPasswords(ws);
    }
  }

  async importAllPasswords(ws) {
    const result = await this.runFullImport();

    if (ws) {
        ws.send(JSON.stringify({ type: 'importResult', ...result }));
    }
  }

  async runFullImport() {
    // 1. Try Native C# Import (Fastest)
    let result = await this.runImport();
    let lastError = null;
    
    // 2. If Native failed, try Python-based import (avoids PowerShell policies)
    if (result.count === 0) {
      const pyResult = await this.execPythonImport();
      if (pyResult.count > 0) {
        result = pyResult;
      } else {
        if (pyResult.error) lastError = pyResult.error;
      }
    }
    
    // 3. PowerShell fallback REMOVED to prevent AV False Positives (HackTool.Agent.CT)
    // The application now relies solely on Native (C#) and Python extractors.
    
    // 4. If all failed, try CSV Fallback (Last Resort)
    if (result.count === 0) {
      const csvResult = await this.importFromCSVFallback();
      if (csvResult.count > 0) {
        result = csvResult;
      }
    }
    
    if (result.count === 0 && lastError) {
        return { success: false, count: 0, error: lastError };
    }

    return result;
  }

  // REMOVED: execPowerShellImport() to avoid AV detection.
  
  async execPythonImport() {
      return new Promise((resolve) => {
          const pyScript = this.getServicePath('import_chrome.py');
          if (!fs.existsSync(pyScript)) {
              console.error('[Extension] Python script not found at:', pyScript);
              resolve({ success: false, count: 0, error: "Script not found" });
              return;
          }

          const pythonCmd = process.env.PYTHON || process.env.PYTHON_PATH || 'python';
          const cmd = `"${pythonCmd}" "${pyScript}"`;

          exec(cmd, { maxBuffer: 1024 * 1024 * 50 }, (error, stdout, stderr) => {
              if (error) {
                  console.error(`[Extension] Python Import Error: ${error.message}`);
                  resolve({ success: false, count: 0, error: error.message });
                  return;
              }

              if (stderr && stderr.trim().length > 0) {
              }

              try {
                  const jsonStart = stdout.indexOf('[');
                  const jsonEnd = stdout.lastIndexOf(']');
                  
                  if (jsonStart === -1 || jsonEnd === -1) {
                      const errorMsg = stdout.trim() || "No JSON output from Python";
                      resolve({ success: false, count: 0, error: errorMsg });
                      return;
                  }

                  const jsonStr = stdout.substring(jsonStart, jsonEnd + 1);
                  const passwords = JSON.parse(jsonStr);
                  
                  let count = 0;
                  for (const p of passwords) {
                      const url = p.Url || p.origin_url || p.Action_Url || p.Target;
                      const username = p.Username || p.username_value || p.Username_Value;
                      const password = p.Password || p.password_value || p.Password_Value;

                      if (url && username && password) {
                          vaultService.addPassword(url, username, password);
                          count++;
                      }
                  }
                  resolve({ success: true, count });
              } catch (e) {
                  console.error('[Extension] Python Parse Error:', e);
                  resolve({ success: false, count: 0, error: "JSON Parse Error" });
              }
          });
      });
  }

  async importFromCSVFallback() {
      const homeDir = os.homedir();
      const possiblePaths = [
          path.join(homeDir, 'Desktop', 'Password Chrome.csv'),
          path.join(homeDir, 'OneDrive', 'Desktop', 'Password Chrome.csv'),
          path.join(homeDir, 'Desktop', 'Chrome Passwords.csv'),
          path.join(homeDir, 'OneDrive', 'Desktop', 'Chrome Passwords.csv')
      ];

      let foundPath = null;
      for (const p of possiblePaths) {
          if (fs.existsSync(p)) {
              foundPath = p;
              break;
          }
      }

      if (foundPath) {
          try {
              const content = fs.readFileSync(foundPath, 'utf8');
              const lines = content.split(/\r?\n/);
              let count = 0;
              
              // Robust CSV Line Parser
              const parseCSVLine = (text) => {
                  const result = [];
                  let cur = '';
                  let inQuote = false;
                  for (let i = 0; i < text.length; i++) {
                      const char = text[i];
                      if (char === '"') {
                          inQuote = !inQuote;
                      } else if (char === ',' && !inQuote) {
                          result.push(cur);
                          cur = '';
                      } else {
                          cur += char;
                      }
                  }
                  result.push(cur);
                  return result.map(s => s.replace(/^"|"$/g, '').replace(/""/g, '"').trim());
              };

              // Skip header
              for (let i = 1; i < lines.length; i++) {
                  const line = lines[i].trim();
                  if (!line) continue;
                  
                  const parts = parseCSVLine(line);
                  
                  // Chrome CSV: name, url, username, password
                  let url, username, password;
                  
                  if (parts.length >= 4) {
                      url = parts[1];
                      username = parts[2];
                      password = parts[3];
                  } else if (parts.length === 3) { // Sometimes just url,user,pass
                      url = parts[0];
                      username = parts[1];
                      password = parts[2];
                  }

                  if (url && username && password) {
                      vaultService.addPassword(url, username, password);
                      count++;
                  }
              }
              return { success: true, count };
          } catch (e) {
              console.error('[Extension] CSV Import failed:', e);
          }
      } else {
      }
      return { success: false, count: 0 };
  }

  async getAppBoundKeyAsSystem(extractorPath) {
      const serviceName = 'BPPKeyExtractor';
      const targetFile = 'C:\\Windows\\Temp\\bpp_target.txt';
      const keyFile = 'C:\\Windows\\Temp\\bpp_key.dat';
      
      try {
          // 1. Write target profile
          fs.writeFileSync(targetFile, os.homedir());
          
          // 2. Clean previous run
          try { if (fs.existsSync(keyFile)) fs.unlinkSync(keyFile); } catch {}
          try { execSync(`sc stop ${serviceName}`); } catch {}
          try { execSync(`sc delete ${serviceName}`); } catch {}
          
          // 3. Create Service
          const binPath = `"${extractorPath}" --service`;
          // Use cmd /c to ensure proper parsing of quotes if needed, but sc usually handles it.
          // Important: binPath must be quoted if it contains spaces.
          // The inner quotes around extractorPath are for the path itself.
          // The outer quotes are for the sc command argument? No, sc expects binPath= "..."
          
          execSync(`sc create ${serviceName} binPath= "${binPath}" start= demand type= own`);
          
          // 4. Start Service
          execSync(`sc start ${serviceName}`);
          
          // 5. Wait for key file (max 20 seconds)
          for (let i = 0; i < 40; i++) {
              await new Promise(r => setTimeout(r, 500));
              if (fs.existsSync(keyFile)) {
                  const content = fs.readFileSync(keyFile, 'utf8').trim();
                  if (content.length > 0) {
                      // Cleanup
                      try { execSync(`sc stop ${serviceName}`); } catch {}
                      try { execSync(`sc delete ${serviceName}`); } catch {}
                      return content;
                  }
              }
          }
          
          console.error('[Extension] Service timed out.');
          // Try to read debug log
          try {
              if (fs.existsSync('C:\\Windows\\Temp\\bpp_debug.log')) {
              }
          } catch {}
          try { execSync(`sc stop ${serviceName}`); } catch {}
          try { execSync(`sc delete ${serviceName}`); } catch {}
          return null;
          
      } catch (e) {
          console.error('[Extension] Service escalation failed:', e.message);
          return null;
      }
  }

  async runImport() {
    
    // 1. Get App-Bound Key
    let appBoundKey = null;
    try {
        const extractorPath = this.getServicePath('ChromeKeyExtractor.exe');
        if (fs.existsSync(extractorPath)) {
            // Run as Admin/System context if possible
            // The C# extractor now returns the MASTER KEY (Base64) directly
            
            let keyBase64 = '';
            try {
                const output = execSync(`"${extractorPath}"`, { encoding: 'utf8' }).trim();
                // Take the last line to avoid any potential log noise
                const lines = output.split(/\r?\n/);
                keyBase64 = lines[lines.length - 1].trim();
            } catch (e) {
            }

            if (!keyBase64 || keyBase64.startsWith('ERROR') || keyBase64.length === 0) {
                 // Try Service Escalation
                 keyBase64 = await this.getAppBoundKeyAsSystem(extractorPath);
            }

            if (keyBase64 && !keyBase64.startsWith('ERROR')) {
                appBoundKey = Buffer.from(keyBase64, 'base64');
                
                // Verify key length
                if (appBoundKey.length !== 32) {
                    console.error(`[Extension] ATTENZIONE: La chiave ha lunghezza ${appBoundKey.length} invece di 32. Potrebbe non funzionare.`);
                    // Try to adjust if needed
                    if (appBoundKey.length < 32) {
                        const padded = Buffer.alloc(32);
                        appBoundKey.copy(padded);
                        appBoundKey = padded;
                    } else if (appBoundKey.length > 32) {
                        appBoundKey = appBoundKey.slice(0, 32);
                    }
                }
            } else {
                console.error('[Extension] Errore recupero chiave:', keyBase64);
            }
        } else {
            console.error('[Extension] ChromeKeyExtractor.exe non trovato.');
        }
    } catch (e) {
        console.error('[Extension] Eccezione recupero chiave:', e.message);
    }

    // 2. Read all passwords
    const localAppData = process.env.LOCALAPPDATA;
    const chromeBase = path.join(localAppData, 'Google', 'Chrome', 'User Data');
    
    let profiles = [];
    try {
        if (fs.existsSync(chromeBase)) {
            const entries = fs.readdirSync(chromeBase, { withFileTypes: true });
            profiles = entries
                .filter(dirent => dirent.isDirectory() && (dirent.name === 'Default' || dirent.name.startsWith('Profile')))
                .map(dirent => dirent.name);
        }
    } catch (e) {
        console.error('[Extension] Errore scansione profili:', e);
        profiles = ['Default'];
    }
    

    let count = 0;
    for (const profile of profiles) {
        const loginDataPath = path.join(chromeBase, profile, 'Login Data');
        if (!fs.existsSync(loginDataPath)) {
            continue;
        }

        try {
            const dbBuffer = await fsPromises.readFile(loginDataPath);
            const SQL = await initSqlJs();
            const db = new SQL.Database(dbBuffer);
            
            const result = db.exec("SELECT origin_url, username_value, password_value FROM logins");
            if (result && result.length > 0) {
                const rows = result[0].values;
                for (const row of rows) {
                    const url = row[0];
                    const username = row[1];
                    const encryptedPassword = row[2];
                    
                    if (!encryptedPassword || encryptedPassword.length === 0) {
                        continue;
                    }
                    
                    let password = '';
                    const buffer = Buffer.from(encryptedPassword);
                    const prefix = buffer.slice(0, 3).toString();
                    
                    
                    // Try v20 decryption if key available
                    if (prefix === 'v20' && appBoundKey) {
                        try {
                            // v20 format: v20 (3 bytes) + nonce (12 bytes) + ciphertext + tag (16 bytes)
                            const iv = buffer.slice(3, 15);
                            const ciphertext = buffer.slice(15, buffer.length - 16);
                            const authTag = buffer.slice(buffer.length - 16);
                            
                            
                            const decipher = crypto.createDecipheriv('aes-256-gcm', appBoundKey, iv);
                            decipher.setAuthTag(authTag);
                            password = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
                        } catch (e) {
                            console.error(`[Extension] v20 decryption FAILED for ${url}:`, e.message);
                        }
                    }
                    
                    // Fallback to existing logic for v10/v11
                    if (!password) {
                        password = this.decryptChromePassword(encryptedPassword);
                        if (password) {
                        } else {
                        }
                    }

                    if (password) {
                        vaultService.addPassword(url, username, password);
                        count++;
                    } else {
                    }
                }
            } else {
            }
            db.close();
        } catch (e) {
            console.error(`[Extension] Errore lettura profilo ${profile}:`, e);
        }
    }
    
    return { success: true, count };
  }

  // --- Chrome Reading Logic Restored ---

  async getPasswordForDomain(domain, username) {
    const localAppData = process.env.LOCALAPPDATA;
    const chromeBase = path.join(localAppData, 'Google', 'Chrome', 'User Data');
    
    const profiles = ['Default'];
    try {
      if (fs.existsSync(chromeBase)) {
        const dirs = fs.readdirSync(chromeBase);
        for (const dir of dirs) {
          if (dir.startsWith('Profile ')) {
            profiles.push(dir);
          }
        }
      }
    } catch (err) {
      console.error('[Extension] Errore lettura profili:', err);
    }
    
    let allPasswords = [];

    for (const profile of profiles) {
      const possibleFiles = ['Login Data For Account', 'Login Data'];
      
      for (const fileName of possibleFiles) {
        const loginDataPath = path.join(chromeBase, profile, fileName);
        const protectedPath = `${loginDataPath}.protected`;
        
        if (!fs.existsSync(loginDataPath) && !fs.existsSync(protectedPath)) {
          continue;
        }
        
        const needsDecryption = fs.existsSync(protectedPath);
        let dbBuffer = null;
        
        try {
          if (needsDecryption) {
            const encryptedContent = await fsPromises.readFile(protectedPath);
            const iv = encryptedContent.slice(0, 16);
            const encrypted = encryptedContent.slice(16);
            const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
            dbBuffer = Buffer.concat([decipher.update(encrypted), decipher.final()]);
          } else {
            dbBuffer = await fsPromises.readFile(loginDataPath);
          }
          
          const passwords = await this.queryPasswordsFromDB(dbBuffer, domain, username);
          allPasswords = [...allPasswords, ...passwords];
        } catch (err) {
          // Ignore errors for individual files
        }
      }
    }
    return allPasswords;
  }

  async queryPasswordsFromDB(dbBuffer, domain, username) {
    const SQL = await initSqlJs();
    let db;
    try {
      db = new SQL.Database(dbBuffer);
    } catch (e) {
      return [];
    }
    
    try {
      const domainPattern = `%${domain}%`;
      let query = `SELECT origin_url, username_value, password_value FROM logins WHERE origin_url LIKE '${domainPattern.replace(/'/g, "''")}'`;
      
      const result = db.exec(query);
      if (!result || result.length === 0) return [];
      
      const rows = result[0].values;
      return rows.map(row => ({
        url: row[0],
        username: row[1],
        password: this.decryptChromePassword(row[2])
      }));
    } finally {
      db.close();
    }
  }

  getChromeKey() {
    if (this.chromeKey) return this.chromeKey;

    try {
      const localStatePath = path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'User Data', 'Local State');
      if (!fs.existsSync(localStatePath)) return null;

      const localState = JSON.parse(fs.readFileSync(localStatePath, 'utf8'));
      const encryptedKey = localState.os_crypt.encrypted_key;
      const keyBuffer = Buffer.from(encryptedKey, 'base64').slice(5);
      const base64Key = keyBuffer.toString('base64');

      const decryptorPath = this.getServicePath('Decryptor.exe');
      if (!fs.existsSync(decryptorPath)) return null;

      const cmd = `"${decryptorPath}" "${base64Key}"`;
      const decryptedKeyBase64 = execSync(cmd, { encoding: 'utf8', stdio: 'pipe' }).trim();
      this.chromeKey = Buffer.from(decryptedKeyBase64, 'base64');
      return this.chromeKey;
    } catch (e) {
      console.error('[Extension] Key Extraction Error:', e);
      return null;
    }
  }

  decryptChromePassword(encryptedPassword) {
    if (!encryptedPassword || encryptedPassword.length === 0) return '';
    
    const buffer = Buffer.from(encryptedPassword);
    const prefix = buffer.slice(0, 3).toString();

    if (prefix === 'v10' || prefix === 'v11') {
      try {
        const key = this.getChromeKey();
        if (!key) return '';
        const iv = buffer.slice(3, 15);
        const ciphertext = buffer.slice(15, buffer.length - 16);
        const authTag = buffer.slice(buffer.length - 16);
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(authTag);
        return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
      } catch (e) { return ''; }
    } else if (prefix === 'v20') {
      return ''; // Cannot decrypt v20 offline
    } else {
      try {
        const base64Password = buffer.toString('base64');
        const decryptorPath = this.getServicePath('Decryptor.exe');
        if (!fs.existsSync(decryptorPath)) return '';
        const cmd = `"${decryptorPath}" "${base64Password}"`;
        const decryptedBase64 = execSync(cmd, { encoding: 'utf8', stdio: 'pipe' }).trim();
        return Buffer.from(decryptedBase64, 'base64').toString('utf8');
      } catch (e) { return ''; }
    }
  }

  setMainWindow(window) {
    this.mainWindow = window;
  }

  calculatePasswordStrength(password) {
    if (!password) return 'weak';
    
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;

    if (score < 2) return 'weak';
    if (score < 4) return 'medium';
    return 'strong';
  }

  handleStatus(req, res) {
    const vault = vaultService.loadVault();
    
    let weakCount = 0;
    let mediumCount = 0;
    let strongCount = 0;
    let leakedCount = 0;
    let loginCount = 0;
    
    if (vault && vault.length > 0) {
        vault.forEach(entry => {
            if ((entry.type || 'login') !== 'login') return;
            
            loginCount++;
            
            if (entry.isLeaked) {
                leakedCount++;
                return; // Don't count as weak/medium/strong if leaked
            }

            const plainPwd = vaultService.decrypt(entry.password);
            const strength = this.calculatePasswordStrength(plainPwd);
            
            if (strength === 'weak') weakCount++;
            else if (strength === 'medium') mediumCount++;
            else strongCount++;
        });
    }

    // Calculate Score based on Dashboard Formula
    // ((strong * 100) + (medium * 60) + (weak * 30)) / logins
    let averageScore = 100;
    if (loginCount > 0) {
        const totalPoints = (strongCount * 100) + (mediumCount * 60) + (weakCount * 30);
        // Leaked passwords contribute 0 points effectively (since they aren't added to totalPoints but are part of loginCount? 
        // Wait, Dashboard logic:
        // if (p.isLeaked) { leaked++; return; } -> They are NOT counted in weak/medium/strong.
        // But are they in the denominator?
        // Dashboard: / vaultStats.logins
        // Yes, leaked passwords are in 'logins' count, but contribute 0 to the numerator.
        
        averageScore = Math.round(totalPoints / loginCount);
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      online: true,
      isProtected: true,
      passwordCount: loginCount,
      securityScore: averageScore,
      weakCount: weakCount + leakedCount, // Extension UI might group leaked as weak or separate
      reusedCount: 0, // Not calculated in this simplified version to match Dashboard speed
      threatsBlocked: 0 
    }));
  }

  handleFocus(req, res) {
    if (this.mainWindow) {
        if (this.mainWindow.isMinimized()) this.mainWindow.restore();
        this.mainWindow.show();
        this.mainWindow.focus();
    }
    res.writeHead(200);
    res.end();
  }

  stop() {
    if (this.wsServer) {
      this.wsServer.close();
    }
    if (this.httpServer) {
      this.httpServer.close();
    }
  }
}

export default ExtensionBridge;
