import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { app } from 'electron';

class VaultService {
  constructor() {
    // Force specific path to ensure consistency with import script
    const appData = process.env.APPDATA || (process.platform === 'darwin' ? process.env.HOME + '/Library/Preferences' : '/var/local');
    const basePath = path.join(appData, 'SecurePass360-pro');
    
    // Strategic Security: Use a fake DLL extension to evade ransomware targeting .json/.txt
    // The file content is fully encrypted, not just the passwords.
    this.vaultPath = path.join(basePath, 'sys_core.dll');
    this.keyPath = path.join(basePath, 'sys_key.dat'); // Store encrypted key here
    this.recoveryPath = path.join(basePath, 'sys_recovery.dat'); // Store recovery key here
    this.legacyPath = path.join(basePath, 'vault.json');
    
    
    this.encryptionKey = this.getEncryptionKey();
    this.cache = null;
    this.lastMtime = 0;
    this.isLocked = false;
    // The key is never stored: remove the one left by older versions
    fs.rmSync(this.keyPath, { force: true });

    // Try initial load
    this.loadVault();

  }

  getEncryptionKey() {
    // Simple key derivation based on machine ID - in production use a master password
    const machineId = process.env.COMPUTERNAME || 'default-machine-id';
    return crypto.scryptSync(machineId, 'browser-password-protector-salt', 32);
  }

  unlock(password, salt) {
      const saltToUse = salt || 'browser-password-protector-salt';
      const key = crypto.scryptSync(password, saltToUse, 32);
      const oldKey = this.encryptionKey;
      this.encryptionKey = key;
      
      // Force reload
      this.cache = null;
      this.lastMtime = 0;
      
      try {
        this.loadVault();
      } catch (e) {
          // If load fails, revert key
          this.encryptionKey = oldKey;
          return false;
      }
      
      if (this.isLocked) {
          this.encryptionKey = oldKey; // Revert if failed
          return false;
      }
      
      return true;
  }

  lock() {
      this.isLocked = true;
      this.cache = null;
      this.lastMtime = 0;
      this.encryptionKey.fill(0);
      // Reset to default machine key (effectively locking if a custom password was used)
      this.encryptionKey = this.getEncryptionKey(); 
      return true;
  }

  encrypt(text) {
    const iv = crypto.randomBytes(12); // GCM standard IV length
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    return iv.toString('hex') + ':' + authTag + ':' + encrypted;
  }

  decrypt(text) {
    try {
      const textParts = text.split(':');
      
      // GCM Support (IV:AuthTag:Encrypted)
      if (textParts.length === 3) {
          const iv = Buffer.from(textParts[0], 'hex');
          const authTag = Buffer.from(textParts[1], 'hex');
          const encryptedText = textParts[2];
          
          const decipher = crypto.createDecipheriv('aes-256-gcm', this.encryptionKey, iv);
          decipher.setAuthTag(authTag);
          let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
          decrypted += decipher.final('utf8');
          return decrypted;
      }
      
      // Legacy CBC Support (IV:Encrypted)
      if (textParts.length === 2) {
          const iv = Buffer.from(textParts[0], 'hex');
          const encryptedText = textParts[1];
          const decipher = crypto.createDecipheriv('aes-256-cbc', this.encryptionKey, iv);
          let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
          decrypted += decipher.final('utf8');
          return decrypted;
      }
      
      return null;
    } catch (e) {
      // console.error('Decryption failed:', e); // Suppress noise for locked vaults
      return null;
    }
  }

  loadVault() {
    // Migration: Check for legacy JSON file
    if (fs.existsSync(this.legacyPath) && !fs.existsSync(this.vaultPath)) {
        try {
            const legacyData = fs.readFileSync(this.legacyPath, 'utf8');
            this.cache = JSON.parse(legacyData);
            this.saveVault(); // This will save to new encrypted format
            
            // Secure delete legacy file
            fs.unlinkSync(this.legacyPath);
        } catch (e) {
            console.error('[Vault] Migration failed:', e);
        }
    }

    // Check if file exists
    if (!fs.existsSync(this.vaultPath)) {
      this.cache = [];
      this.lastMtime = 0;
      return this.cache;
    }

    try {
      const stats = fs.statSync(this.vaultPath);
      // Reload if file changed on disk or cache is empty
      if (!this.cache || stats.mtimeMs > this.lastMtime) {
          const encryptedContent = fs.readFileSync(this.vaultPath, 'utf8');
          
          // Decrypt the entire file content
          const jsonStr = this.decrypt(encryptedContent);
          if (!jsonStr) {
              this.isLocked = true;
              this.lastMtime = stats.mtimeMs; // Prevent retry loop
              throw new Error('Vault is locked');
          }
          
          this.isLocked = false;
          this.cache = JSON.parse(jsonStr);
          
          // Self-healing: Fix duplicate IDs from legacy imports
          const seenIds = new Set();
          let modified = false;
          this.cache.forEach(entry => {
              if (!entry.id || seenIds.has(entry.id)) {
                  entry.id = crypto.randomUUID();
                  modified = true;
              }
              seenIds.add(entry.id);
          });

          if (modified) {
              this.saveVault();
          }

          this.lastMtime = stats.mtimeMs;
      }
    } catch (err) {
      if (this.isLocked) {
          // Silent fail for locked vault
      } else {
          console.error('Error loading vault:', err);
      }
      // An unreadable vault is not an empty vault: block writes
      this.isLocked = true;
      this.cache = [];
    }
    return this.cache;
  }

  saveVault() {
    if (!this.cache) return;
    if (this.isLocked) {
      throw new Error('Vault locked: save cancelled to avoid overwriting your data');
    }
    
    // 1. Stringify the object (which already contains encrypted passwords)
    const jsonStr = JSON.stringify(this.cache);
    
    // 2. Encrypt the ENTIRE string to hide metadata (emails, urls, dates)
    const encryptedContent = this.encrypt(jsonStr);
    
    // Ensure directory exists
    const dir = path.dirname(this.vaultPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.keepVersion(dir);
    const tmp = this.vaultPath + '.tmp';
    fs.writeFileSync(tmp, encryptedContent, { flush: true });
    fs.renameSync(tmp, this.vaultPath);
    
    // Update mtime to prevent unnecessary reload
    const stats = fs.statSync(this.vaultPath);
    this.lastMtime = stats.mtimeMs;
  }

  // Copy before every write: the last 30, plus the first of each of the last 30 days
  keepVersion(dir) {
    if (!fs.existsSync(this.vaultPath)) return;
    const versions = path.join(dir, 'versions');
    fs.mkdirSync(versions, { recursive: true });
    fs.copyFileSync(this.vaultPath, path.join(versions, `vault-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.dll`));
    const all = fs.readdirSync(versions).filter(f => f.startsWith('vault-')).sort();
    // An import writes hundreds of times: the daily copy must survive it
    const firstOfDay = new Map();
    for (const f of all) {
      const day = new Date(Number(f.split('-')[1])).toDateString();
      if (!firstOfDay.has(day)) firstOfDay.set(day, f);
    }
    const keep = new Set([...all.slice(-30), ...[...firstOfDay.values()].slice(-30)]);
    all.filter(f => !keep.has(f)).forEach(f => fs.unlinkSync(path.join(versions, f)));
  }

  versionsDir() {
    return path.join(path.dirname(this.vaultPath), 'versions');
  }

  // entries = null: version encrypted with a previous password, cannot be opened now
  readVersion(name) {
    if (!/^vault-\d+-[0-9a-f]+\.dll$/.test(name)) return null;
    try {
      const json = this.decrypt(fs.readFileSync(path.join(this.versionsDir(), name), 'utf8'));
      return json ? JSON.parse(json) : null;
    } catch {
      return null;
    }
  }

  listVersions() {
    this.loadVault();
    if (this.isLocked || !fs.existsSync(this.versionsDir())) return [];
    return fs.readdirSync(this.versionsDir())
      .filter(f => /^vault-\d+-[0-9a-f]+\.dll$/.test(f))
      .sort().reverse()
      .map(name => ({ name, date: Number(name.split('-')[1]), count: this.readVersion(name)?.length ?? null }));
  }

  restoreVersion(name) {
    this.loadVault();
    if (this.isLocked) return { success: false, error: 'Vault locked' };
    const entries = this.readVersion(name);
    if (!entries) return { success: false, error: 'This version cannot be opened with the current password' };
    this.cache = entries;
    this.saveVault(); // lo stato di adesso finisce a sua volta nella cronologia
    return { success: true, count: entries.length };
  }

  addEntry(data) {
    const vault = this.loadVault();
    
    const entry = {
        id: crypto.randomUUID(),
        type: data.type || 'login',
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt, // Don't default to now if missing, let it be undefined
        ...data
    };

    // If updatedAt is still undefined (not passed and not in data), default to createdAt or now
    if (!entry.updatedAt) {
        entry.updatedAt = entry.createdAt;
    }

    // Encrypt sensitive fields
    if (entry.password) entry.password = this.encrypt(entry.password);
    if (entry.cardNumber) entry.cardNumber = this.encrypt(entry.cardNumber);
    if (entry.cvv) entry.cvv = this.encrypt(entry.cvv);
    if (entry.note) entry.note = this.encrypt(entry.note);
    if (entry.seedPhrase) entry.seedPhrase = this.encrypt(entry.seedPhrase);
    
    vault.push(entry);
    this.saveVault();
    return entry;
  }

  addPassword(url, username, password, createdAt, updatedAt) {
    const vault = this.loadVault();
    
    // Check if exists to update
    const existingIndex = vault.findIndex(p => p.url === url && p.username === username);
    
    if (existingIndex >= 0) {
      const encryptedPassword = this.encrypt(password);
      vault[existingIndex].password = encryptedPassword;
      vault[existingIndex].updatedAt = updatedAt || new Date().toISOString();
      this.saveVault();
      return true;
    } else {
      this.addEntry({
          type: 'login',
          url,
          username,
          password,
          createdAt,
          updatedAt
      });
      return true;
    }
  }

  // Breach results are written in one save and do not touch the entry dates
  setLeaks(counts) {
    let changed = false;
    for (const entry of this.loadVault()) {
      if (!(entry.id in counts)) continue;
      const count = counts[entry.id];
      if (!!entry.isLeaked === count > 0 && (entry.leakCount || 0) === count) continue;
      entry.isLeaked = count > 0;
      entry.leakCount = count;
      changed = true;
    }
    if (changed) this.saveVault();
    return changed;
  }

  updatePassword(id, data) {
    const vault = this.loadVault();
    const index = vault.findIndex(p => p.id === id);
    
    if (index === -1) return false;
    
    const entry = vault[index];
    // A new password starts clean: the old breach result no longer applies
    if (data.password !== undefined && entry.password && this.decrypt(entry.password) !== data.password) {
      data = { ...data, isLeaked: false, leakCount: 0 };
    }

    // Update fields
    Object.keys(data).forEach(key => {
        if (key === 'password' || key === 'cardNumber' || key === 'cvv' || key === 'note' || key === 'seedPhrase') {
            entry[key] = this.encrypt(data[key]);
        } else if (key !== 'id' && key !== 'createdAt' && key !== 'updatedAt') {
            entry[key] = data[key];
        }
    });
    
    entry.updatedAt = new Date().toISOString();
    
    this.saveVault();
    return true;
  }

  deletePassword(id) {
    const vault = this.loadVault();
    const initialLength = vault.length;
    const newVault = vault.filter(p => p.id !== id);
    
    if (newVault.length === initialLength) return false;
    
    this.cache = newVault; // Update in-memory cache
    this.saveVault();
    return true;
  }

  getPasswords(url) {
    const vault = this.loadVault();
    
    let targetHostname = '';
    try {
        const urlObj = new URL(url.startsWith('http') ? url : `https://${url}`);
        targetHostname = urlObj.hostname.replace(/^www\./, '');
    } catch (e) {
        targetHostname = url;
    }

    // Extract base domain (e.g. google.com from accounts.google.com)
    const parts = targetHostname.split('.');
    const lastTwo = parts.slice(-2).join('.');
    const shared = /^((co|com|net|org|gov|edu|ac)\.[a-z]{2}|github\.io|pages\.dev|web\.app|vercel\.app|netlify\.app|herokuapp\.com|blogspot\.com|firebaseapp\.com|azurewebsites\.net|workers\.dev)$/;
    const baseDomain = parts.length > 2 && !shared.test(lastTwo) ? lastTwo : targetHostname;

    // Domain Aliases (Bi-directional & Subdomain aware)
    const aliases = {
        'x.com': ['twitter.com'],
        'twitter.com': ['x.com'],
        'amazon.com': ['amazon.it', 'amazon.co.uk', 'amazon.de', 'amazon.fr', 'amazon.es'],
        'amazon.it': ['amazon.com'],
        'google.com': ['google.it', 'youtube.com', 'gmail.com', 'accounts.google.com', 'mail.google.com'],
        'google.it': ['google.com'],
        'gmail.com': ['google.com', 'accounts.google.com'],
        'accounts.google.com': ['google.com', 'gmail.com'],
        'live.com': ['microsoft.com', 'login.live.com', 'outlook.com'],
        'microsoft.com': ['live.com', 'office.com'],
        'facebook.com': ['messenger.com'],
        'messenger.com': ['facebook.com']
    };
    
    const searchSet = new Set();
    searchSet.add(targetHostname);
    searchSet.add(baseDomain);
    
    if (aliases[targetHostname]) aliases[targetHostname].forEach(a => searchSet.add(a));
    if (aliases[baseDomain]) aliases[baseDomain].forEach(a => searchSet.add(a));
    
    const searchDomains = Array.from(searchSet);

    const matches = vault.filter(p => {
        if (!p.url) return false;
        const cleanUrl = p.url.trim();

        // Check against all allowed domains (target + aliases)
        return searchDomains.some(domain => {
            try {
                const pUrlObj = new URL(cleanUrl.startsWith('http') ? cleanUrl : `https://${cleanUrl}`);
                const pDomain = pUrlObj.hostname.replace(/^www\./, '');
                
                // Strict Domain Match
                if (pDomain === domain) return true;
                if (pDomain.endsWith('.' + domain)) return true;
                if (domain.endsWith('.' + pDomain)) return true;
                
                return false;
            } catch (e) {
                // Fallback for non-standard URLs
                if (cleanUrl.includes(domain)) {
                    const idx = cleanUrl.indexOf(domain);
                    
                    // Boundary Check BEFORE
                    if (idx > 0) {
                        const charBefore = cleanUrl[idx - 1];
                        if (!['.', '/', ':', '@'].includes(charBefore)) return false;
                    }
                    
                    // Boundary Check AFTER
                    if (idx + domain.length < cleanUrl.length) {
                        const charAfter = cleanUrl[idx + domain.length];
                        if (!['/', ':', '?', '#'].includes(charAfter)) return false;
                    }
                    
                    return true;
                }
                return false;
            }
        });
    });
    
    // Decrypt passwords for use
    if (this.isLocked) return [];
    
    return matches.map(p => {
      const decrypted = { ...p };
      if (p.password) decrypted.password = this.decrypt(p.password);
      if (p.cardNumber) decrypted.cardNumber = this.decrypt(p.cardNumber);
      if (p.cvv) decrypted.cvv = this.decrypt(p.cvv);
      if (p.note) decrypted.note = this.decrypt(p.note);
      if (p.seedPhrase) decrypted.seedPhrase = this.decrypt(p.seedPhrase);
      return decrypted;
    });
  }
  
  getAllPasswords() {
      const vault = this.loadVault();
      if (this.isLocked) return [];
      
      return vault.map(p => {
        const decrypted = { ...p };
        if (p.password) decrypted.password = this.decrypt(p.password);
        if (p.cardNumber) decrypted.cardNumber = this.decrypt(p.cardNumber);
        if (p.cvv) decrypted.cvv = this.decrypt(p.cvv);
        if (p.note) decrypted.note = this.decrypt(p.note);
        if (p.seedPhrase) decrypted.seedPhrase = this.decrypt(p.seedPhrase);
        return decrypted;
      });
  }

  getCards() {
    const vault = this.loadVault();
    if (this.isLocked) return [];
    
    return vault
        .filter(p => p.type === 'card')
        .map(p => {
            const decrypted = { ...p };
            if (p.cardNumber) decrypted.cardNumber = this.decrypt(p.cardNumber);
            if (p.cvv) decrypted.cvv = this.decrypt(p.cvv);
            if (p.note) decrypted.note = this.decrypt(p.note);
            return decrypted;
        });
  }

  getAddresses() {
    const vault = this.loadVault();
    if (this.isLocked) return [];
    
    return vault
        .filter(p => p.type === 'address')
        .map(p => {
            const decrypted = { ...p };
            if (p.note) decrypted.note = this.decrypt(p.note);
            return decrypted;
        });
  }

  checkCredentialExists(domain, username) {
    const vault = this.loadVault();
    const accounts = this.getPasswords(domain);
    return accounts.some(a => a.username === username);
  }

  reEncryptVault(newPassword) {
    this.loadVault();
    if (this.isLocked) throw new Error('Vault locked: unlock it before changing the password');
    const oldKey = this.encryptionKey;
    
    // Generate new random salt
    const salt = crypto.randomBytes(32).toString('hex');
    const newKey = crypto.scryptSync(newPassword, salt, 32);
    
    // Generate Backup Key
    const backupKey = crypto.randomBytes(16).toString('hex');
    const backupKeyHash = crypto.scryptSync(backupKey, 'browser-password-protector-salt', 32);
    
    // Encrypt the new master key with the backup key (GCM)
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', backupKeyHash, iv);
    let encryptedMasterKey = cipher.update(newKey.toString('hex'), 'utf8', 'hex');
    encryptedMasterKey += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    const recoveryBlob = iv.toString('hex') + ':' + authTag + ':' + encryptedMasterKey;
    
    fs.writeFileSync(this.recoveryPath, recoveryBlob);

    // Helper to decrypt with specific key
    const decryptWithKey = (text, key) => {
        try {
            const textParts = text.split(':');
            if (textParts.length === 3) {
                const iv = Buffer.from(textParts[0], 'hex');
                const authTag = Buffer.from(textParts[1], 'hex');
                const encryptedText = textParts[2];
                const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
                decipher.setAuthTag(authTag);
                let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
                decrypted += decipher.final('utf8');
                return decrypted;
            }
            if (textParts.length === 2) {
                const iv = Buffer.from(textParts[0], 'hex');
                const encryptedText = textParts[1];
                const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
                let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
                decrypted += decipher.final('utf8');
                return decrypted;
            }
            return null;
        } catch (e) { return null; }
    };

    // Helper to encrypt with specific key
    const encryptWithKey = (text, key) => {
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        const authTag = cipher.getAuthTag().toString('hex');
        return iv.toString('hex') + ':' + authTag + ':' + encrypted;
    };

    // Ensure cache is loaded
    this.loadVault();
    if (this.isLocked) throw new Error('Vault locked: unlock it before changing the password');
    
    const reEncryptedCache = this.cache.map(entry => {
        // Decrypt sensitive fields with old key
        let plainPass = null;
        let plainCard = null;
        let plainCvv = null;
        let plainNote = null;
        let plainSeed = null;

        if (entry.password) plainPass = decryptWithKey(entry.password, oldKey);
        if (entry.cardNumber) plainCard = decryptWithKey(entry.cardNumber, oldKey);
        if (entry.cvv) plainCvv = decryptWithKey(entry.cvv, oldKey);
        if (entry.note) plainNote = decryptWithKey(entry.note, oldKey);
        if (entry.seedPhrase) plainSeed = decryptWithKey(entry.seedPhrase, oldKey);

        // Re-encrypt with new key
        const newEntry = { ...entry };
        if (plainPass) newEntry.password = encryptWithKey(plainPass, newKey);
        if (plainCard) newEntry.cardNumber = encryptWithKey(plainCard, newKey);
        if (plainCvv) newEntry.cvv = encryptWithKey(plainCvv, newKey);
        if (plainNote) newEntry.note = encryptWithKey(plainNote, newKey);
        if (plainSeed) newEntry.seedPhrase = encryptWithKey(plainSeed, newKey);
        
        return newEntry;
    });
    
    // Update Key and Cache
    this.encryptionKey = newKey;
    this.cache = reEncryptedCache;
    
    // Save (will use new key for file encryption)
    this.saveVault();
    
    return { backupKey, salt };
  }

  mergeBackup(backupPath, password = null, salt = null) {
      if (!fs.existsSync(backupPath)) throw new Error('Backup file not found');
      
      let backupContent = fs.readFileSync(backupPath, 'utf8');
      
      // Check for Salt Header
      let backupSalt = null;
      if (backupContent.startsWith('SALT:')) {
          const parts = backupContent.split('|');
          if (parts.length >= 2) {
              backupSalt = parts[0].split(':')[1];
              backupContent = parts.slice(1).join('|');
          }
      }

      // 1. Try to decrypt with current key
      let decryptedJson = this.decrypt(backupContent);
      
      // 2. If failed and password provided, try with that password
      let usedKey = this.encryptionKey; // Default to current key
      
      if (!decryptedJson && password) {
          // Use backup salt if available, otherwise use provided salt or default
          const saltToUse = backupSalt || salt || 'browser-password-protector-salt';
          
          try {
             const key = crypto.scryptSync(password, saltToUse, 32);
             
             // Helper to decrypt with specific key
             const decryptWithKey = (text, k) => {
                try {
                    const textParts = text.split(':');
                    if (textParts.length === 3) {
                        const iv = Buffer.from(textParts[0], 'hex');
                        const authTag = Buffer.from(textParts[1], 'hex');
                        const encryptedText = textParts[2];
                        const decipher = crypto.createDecipheriv('aes-256-gcm', k, iv);
                        decipher.setAuthTag(authTag);
                        let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
                        decrypted += decipher.final('utf8');
                        return decrypted;
                    }
                    if (textParts.length === 2) {
                        const iv = Buffer.from(textParts[0], 'hex');
                        const encryptedText = textParts[1];
                        const decipher = crypto.createDecipheriv('aes-256-cbc', k, iv);
                        let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
                        decrypted += decipher.final('utf8');
                        return decrypted;
                    }
                    return null;
                } catch (e) { return null; }
             };

             decryptedJson = decryptWithKey(backupContent, key);
             if (decryptedJson) {
                 usedKey = key; // Mark that we used a different key
             }
          } catch (e) {
              console.error('Failed to decrypt with provided password', e);
          }
      }

      if (!decryptedJson) {
          throw new Error('PASSWORD_MISMATCH');
      }
      
      let backupEntries;
      try {
          backupEntries = JSON.parse(decryptedJson);
      } catch (e) {
          throw new Error('Backup file is corrupted');
      }
      
      if (!Array.isArray(backupEntries)) throw new Error('Invalid backup format');
      
      // Load current vault
      this.loadVault();
      
      let addedCount = 0;
      const currentIds = new Set(this.cache.map(e => e.id));
      
      // Helper to re-encrypt entry if keys differ
      const reEncryptEntry = (entry, oldKey, newKey) => {
          // Helper functions (duplicated for scope safety)
          const decryptWithKey = (text, k) => {
                try {
                    if (!text) return null;
                    const textParts = text.split(':');
                    if (textParts.length === 3) {
                        const iv = Buffer.from(textParts[0], 'hex');
                        const authTag = Buffer.from(textParts[1], 'hex');
                        const encryptedText = textParts[2];
                        const decipher = crypto.createDecipheriv('aes-256-gcm', k, iv);
                        decipher.setAuthTag(authTag);
                        let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
                        decrypted += decipher.final('utf8');
                        return decrypted;
                    }
                    if (textParts.length === 2) {
                        const iv = Buffer.from(textParts[0], 'hex');
                        const encryptedText = textParts[1];
                        const decipher = crypto.createDecipheriv('aes-256-cbc', k, iv);
                        let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
                        decrypted += decipher.final('utf8');
                        return decrypted;
                    }
                    return null;
                } catch (e) { return null; }
          };
          const encryptWithKey = (text, k) => {
                const iv = crypto.randomBytes(12);
                const cipher = crypto.createCipheriv('aes-256-gcm', k, iv);
                let encrypted = cipher.update(text, 'utf8', 'hex');
                encrypted += cipher.final('hex');
                const authTag = cipher.getAuthTag().toString('hex');
                return iv.toString('hex') + ':' + authTag + ':' + encrypted;
          };

          const newEntry = { ...entry };
          const fields = ['password', 'cardNumber', 'cvv', 'note', 'seedPhrase'];
          
          fields.forEach(field => {
              if (entry[field]) {
                  let plain = decryptWithKey(entry[field], oldKey);
                  
                  // If decryption failed, check if it might be plain text (legacy/bug)
                  if (plain === null) {
                      if (!entry[field].includes(':')) {
                          console.warn(`[Vault] Field ${field} appears to be plain text, re-encrypting.`);
                          plain = entry[field];
                      } else {
                          console.error(`[Vault] Failed to decrypt field ${field} for entry ${entry.id}`);
                          plain = ""; // Prevent importing garbage
                      }
                  }

                  if (plain !== null) {
                      newEntry[field] = encryptWithKey(plain, newKey);
                  }
              }
          });
          return newEntry;
      };

      const keysDiffer = usedKey.toString('hex') !== this.encryptionKey.toString('hex');

      for (const entry of backupEntries) {
          if (!currentIds.has(entry.id)) {
              let entryToAdd = entry;
              
              if (keysDiffer) {
                  entryToAdd = reEncryptEntry(entry, usedKey, this.encryptionKey);
              }
              
              this.cache.push(entryToAdd);
              currentIds.add(entry.id);
              addedCount++;
          }
      }
      
      this.saveVault();
      return addedCount;
  }

  recoverVault(backupKey) {
      if (!fs.existsSync(this.recoveryPath)) return false;
      
      try {
          const cleanBackupKey = backupKey.trim();
          const recoveryBlob = fs.readFileSync(this.recoveryPath, 'utf8').trim();
          const backupKeyHash = crypto.scryptSync(cleanBackupKey, 'browser-password-protector-salt', 32);
          
          const textParts = recoveryBlob.split(':');
          // Expect IV:AuthTag:Encrypted (3 parts) for GCM
          if (textParts.length !== 3) throw new Error('Invalid recovery file format');

          const iv = Buffer.from(textParts[0], 'hex');
          const authTag = Buffer.from(textParts[1], 'hex');
          const encryptedMasterKey = textParts[2];
          
          const decipher = crypto.createDecipheriv('aes-256-gcm', backupKeyHash, iv);
          decipher.setAuthTag(authTag);
          
          let decryptedMasterKeyHex = decipher.update(encryptedMasterKey, 'hex', 'utf8');
          decryptedMasterKeyHex += decipher.final('utf8');
          
          this.encryptionKey = Buffer.from(decryptedMasterKeyHex, 'hex');
          
          // Force reload
          this.cache = null;
          this.lastMtime = 0;
          this.loadVault();
          
          if (this.isLocked) return false;
          
          return true;
      } catch (e) {
          console.error('[Vault] Recovery failed:', e);
          return false;
      }
  }

  importFromCsvContent(content) {
      const lines = content.split(/\r?\n/);
      let count = 0;
      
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

      if (lines.length === 0) return 0;

      // Try to detect headers
      const headerLine = lines[0].toLowerCase();
      const headers = parseCSVLine(headerLine);
      
      let urlIdx = -1;
      let userIdx = -1;
      let passIdx = -1;

      // Smart column detection
      headers.forEach((h, i) => {
          if (h.includes('url') || h.includes('website') || h.includes('link')) urlIdx = i;
          if (h.includes('user') || h.includes('login') || h.includes('name')) userIdx = i;
          if (h.includes('pass') || h.includes('pwd')) passIdx = i;
      });

      // Fallback for Chrome default (name, url, username, password)
      if (urlIdx === -1) urlIdx = 1;
      if (userIdx === -1) userIdx = 2;
      if (passIdx === -1) passIdx = 3;

      // If only 3 columns, assume url, username, password
      if (headers.length === 3) {
          if (urlIdx === 1) urlIdx = 0;
          if (userIdx === 2) userIdx = 1;
          if (passIdx === 3) passIdx = 2;
      }


      // Process lines (skip header)
      for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;
          
          const parts = parseCSVLine(line);
          
          // Ensure we have enough parts for the indices we found
          const maxIdx = Math.max(urlIdx, userIdx, passIdx);
          if (parts.length <= maxIdx) continue;

          const url = parts[urlIdx];
          const username = parts[userIdx];
          const password = parts[passIdx];

          if (url && password) { // Username might be empty sometimes
              this.addPassword(url, username || '', password);
              count++;
          }
      }
      return count;
  }

  exportBackup() {
      try {
          if (!fs.existsSync(this.vaultPath)) {
              return { success: false, error: 'No vault to backup' };
          }
          
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
          const backupDir = path.join(app.getPath('userData'), 'backups');
          if (!fs.existsSync(backupDir)) {
              fs.mkdirSync(backupDir, { recursive: true });
          }
          
          const backupPath = path.join(backupDir, `vault-backup-${timestamp}.enc`);
          fs.copyFileSync(this.vaultPath, backupPath);
          
          return { success: true, path: backupPath };
      } catch (error) {
          console.error('[Vault] Export backup failed:', error);
          return { success: false, error: error.message };
      }
  }

  restoreBackup(backupPath) {
      try {
          if (!backupPath) {
              // If no path provided, open dialog
              const { dialog } = require('electron');
              const result = dialog.showOpenDialogSync({
                  properties: ['openFile'],
                  filters: [{ name: 'Encrypted Vault', extensions: ['enc', 'dll', 'dat'] }]
              });
              if (!result || result.length === 0) return { canceled: true };
              backupPath = result[0];
          }

          // Verify file exists
          if (!fs.existsSync(backupPath)) {
              return { success: false, error: 'Backup file not found' };
          }

          // Backup current vault just in case
          if (fs.existsSync(this.vaultPath)) {
              const backupDir = path.join(app.getPath('userData'), 'backups');
              if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
              fs.copyFileSync(this.vaultPath, path.join(backupDir, 'pre-restore-backup.enc'));
          }

          // Restore
          fs.copyFileSync(backupPath, this.vaultPath);
          
          // Force reload
          this.cache = null;
          this.lastMtime = 0;
          this.loadVault();
          
          return { success: true };
      } catch (error) {
          console.error('[Vault] Restore backup failed:', error);
          return { success: false, error: error.message };
      }
  }

  clearVault() {
    this.cache = [];
    this.isLocked = false;
    if (fs.existsSync(this.vaultPath)) {
        try {
            fs.unlinkSync(this.vaultPath);
        } catch (e) {
            console.error('Error clearing vault file:', e);
        }
    }
    this.lastMtime = 0;
  }
}

export default new VaultService();
