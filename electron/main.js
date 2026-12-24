import { app, BrowserWindow, ipcMain, dialog, shell, Tray, Menu, clipboard, powerMonitor } from 'electron';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import os from 'os';
import { fileURLToPath } from 'url';
import { spawn, exec, execSync } from 'child_process';
import isDev from 'electron-is-dev';
import PasswordProtector from './services/passwordProtector.js';
import ExtensionBridge from './services/extensionBridge.js';
import vaultService from './services/vault.js';
import configService from './services/config.js';
import backupService from './services/backupService.js';
import { registerSecretHandlers } from './services/secrets.js';
import { registerSiteHandlers } from './services/sites.js';

// -----------------------------------------------------------------------------
// SECURITY: Anti-Recording & Anti-Screen Capture
// -----------------------------------------------------------------------------
// 1. Block WebRTC to prevent internal screen sharing/recording
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns,WebRTC');

// Prevent crash on uncaught exceptions (like EADDRINUSE)
process.on('uncaughtException', (error) => {
  console.error('[Main] Uncaught Exception:', error);
  // Don't exit the app, just log it. 
  // EADDRINUSE is handled in extensionBridge but this is a safety net.
});

// Register Custom Protocol 'SecurePass360://'
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('SecurePass360', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('SecurePass360');
}

// Single Instance Lock
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (event, commandLine, workingDirectory) => {
    // Someone tried to run a second instance, we should focus our window.
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;

// Niente debugger o porte di ispezione sull'app installata
if (app.isPackaged && process.argv.some(arg => /^--(inspect|remote-debugging|js-flags)/.test(arg))) {
  app.exit(1);
}

// The password verifier must not contain the encryption key
function verifierFor(key) {
  return 'v2:' + crypto.createHmac('sha256', key).update('sp360-verify').digest('hex');
}

// Older versions stored 64 bytes of scrypt: the first 32 are the vault key
function migrateVerifier() {
  const old = configService.getAll().masterPasswordHash;
  if (old && /^[0-9a-f]{128}$/.test(old)) {
    configService.saveConfig({ masterPasswordHash: verifierFor(Buffer.from(old.slice(0, 64), 'hex')) });
  }
}

const sites = registerSiteHandlers(vaultService);
const secrets = registerSecretHandlers(password => {
  const config = configService.getAll();
  if (!config.masterPasswordHash) return true;
  const a = Buffer.from(verifierFor(crypto.scryptSync(password, config.masterPasswordSalt || 'salt', 32)));
  const b = Buffer.from(config.masterPasswordHash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
});

function lockIfProtected() {
  if (!configService.getAll().masterPasswordHash || vaultService.isLocked) return;
  vaultService.lock();
  secrets.forget();
  sites.forget();
  mainWindow?.webContents.send('vault-locked');
}

function startAutoLock() {
  powerMonitor.on('lock-screen', lockIfProtected);
  powerMonitor.on('suspend', lockIfProtected);
  setInterval(() => {
    const minutes = Number(configService.getAll().autoLockMinutes) || 5;
    if (powerMonitor.getSystemIdleTime() >= minutes * 60) lockIfProtected();
  }, 15000);
}
let tray = null;
let protector;
let extensionBridge;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    frame: false,
    backgroundColor: '#0f172a',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      devTools: isDev,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, '../build/icon.ico')
  });

  const startURL = isDev
    ? 'http://localhost:5173'
    : `file://${path.join(__dirname, '../dist/index.html')}`;

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== mainWindow.webContents.getURL()) event.preventDefault();
  });

  mainWindow.loadURL(startURL);

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
  
  if (extensionBridge) {
      extensionBridge.setMainWindow(mainWindow);
  }
  
  // Apply startup settings
  configService.applySettings();
  
  // Apply Content Protection if enabled
  const config = configService.getAll();
  if (config.antiScreenshot) {
      mainWindow.setContentProtection(true);
      
      // 2. Inject JS to disable getDisplayMedia (Screen Sharing API)
      mainWindow.webContents.executeJavaScript(`
        if (navigator.mediaDevices) {
            navigator.mediaDevices.getDisplayMedia = () => {
                return Promise.reject(new Error('Screen capture disabled by security policy'));
            };
        }
      `).catch(err => console.error('[Main] Failed to inject anti-screen script:', err));
  }
}

function createTray() {
  const iconPath = isDev
    ? path.join(__dirname, '../extension/icon16.png')
    : path.join(process.resourcesPath, 'extension/icon16.png');
  
  try {
      if (fs.existsSync(iconPath)) {
        tray = new Tray(iconPath);
        const contextMenu = Menu.buildFromTemplate([
          { label: 'Show SecurePass360', click: () => { if (mainWindow) mainWindow.show(); } },
          { label: 'Hide', click: () => { if (mainWindow) mainWindow.hide(); } },
          { type: 'separator' },
          { label: 'Quit', click: () => {
              app.isQuitting = true;
              app.quit(); 
          }}
        ]);
        tray.setToolTip('SecurePass360 Vault');
        tray.setContextMenu(contextMenu);
        
        tray.on('double-click', () => {
            if (mainWindow) mainWindow.show();
        });
      } else {
      }
  } catch (e) {
  }
}

app.whenReady().then(async () => {
  migrateVerifier();
  startAutoLock();
  // Initialize services FIRST to avoid race conditions with IPC handlers
  protector = new PasswordProtector();
  
  // Start the extension bridge
  extensionBridge = new ExtensionBridge(protector);
  extensionBridge.start().then(() => {
  }).catch(err => {
    console.error('[Main] Errore avvio extension bridge:', err);
  });

  createWindow();
  createTray();
  
  // Auto-Enable Protection if configured (Non-blocking)
  const currentConfig = configService.getAll();
  if (currentConfig.autoEnableProtection && currentConfig.masterPasswordHash) {
      // Run in background, don't await to prevent UI freeze
      protector.enableProtection().then(result => {
      }).catch(err => {
          console.error('[Main] Failed to auto-enable protection:', err);
      });
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Config Handlers
ipcMain.handle('get-config', () => {
    return configService.getAll();
});

ipcMain.handle('save-config', (event, newConfig) => {
    const currentConfig = configService.getAll();
    
    // Enforce Pro Features Lock
    if (newConfig.antiScreenshot === true && !currentConfig.isPro) {
        // If trying to enable antiScreenshot but not Pro, revert it
        newConfig.antiScreenshot = false;
    }

    const success = configService.saveConfig(newConfig);
    if (success && mainWindow) {
        if (newConfig.antiScreenshot !== undefined) {
            mainWindow.setContentProtection(newConfig.antiScreenshot);
            
            if (newConfig.antiScreenshot) {
                // Re-inject if enabled dynamically
                mainWindow.webContents.executeJavaScript(`
                    if (navigator.mediaDevices) {
                        navigator.mediaDevices.getDisplayMedia = () => {
                            return Promise.reject(new Error('Screen capture disabled by security policy'));
                        };
                    }
                `).catch(err => console.error('[Main] Failed to inject anti-screen script:', err));
            } else {
                // Note: We cannot easily "restore" the original function without reloading, 
                // but disabling setContentProtection is the main native fix.
                // A reload would be required to fully restore WebRTC/getDisplayMedia if it was nuked.
            }
        }
    }
    return success;
});

// Backup Service Handlers
ipcMain.handle('backup-status', () => backupService.getStatus());
ipcMain.handle('backup-set-path', () => backupService.setBackupPath(mainWindow));
ipcMain.handle('backup-perform', () => backupService.performBackup());
ipcMain.handle('backup-set-schedule', (event, type) => backupService.setSchedule(type));

// Listen for backup events
backupService.on('backup-complete', (data) => {
    if (mainWindow) {
        mainWindow.webContents.send('backup-complete', data);
    }
});

ipcMain.handle('set-master-password', async (event, password) => {
    try {
        // 1. Re-encrypt vault
        const { backupKey, salt } = vaultService.reEncryptVault(password);
        
        // 2. Save hash for verification
        const hash = verifierFor(crypto.scryptSync(password, salt, 32));
        configService.saveConfig({ masterPasswordHash: hash, masterPasswordSalt: salt });
        
        return { success: true, backupKey };
    } catch (error) {
        console.error('[Main] Failed to set master password:', error);
        throw error;
    }
});

ipcMain.handle('recover-vault', async (event, backupKey) => {
    try {
        const success = vaultService.recoverVault(backupKey);
        if (success) {
             configService.saveConfig({ masterPasswordHash: null });
             return { success: true };
        }
        return { success: false, error: 'Invalid backup key' };
    } catch (error) {
        return { success: false, error: error.message };
    }
});

ipcMain.handle('verify-master-password', async (event, password) => {
    const config = configService.getAll();
    if (!config.masterPasswordHash) return true; // No password set
    
    const salt = config.masterPasswordSalt || 'salt';
    const hash = verifierFor(crypto.scryptSync(password, salt, 32));
    const a = Buffer.from(hash), b = Buffer.from(config.masterPasswordHash);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
});

ipcMain.handle('unlock-vault', async (event, password) => {
    const config = configService.getAll();
    const salt = config.masterPasswordSalt;
    const success = vaultService.unlock(password, salt);
    if (success) {
        mainWindow.webContents.send('vault-unlocked');
    }
    return success;
});

ipcMain.handle('lock-vault', async () => {
    const result = vaultService.lock();
  secrets.forget();
  sites.forget();
    mainWindow.webContents.send('vault-locked');
    return result;
});

ipcMain.handle('list-versions', () => vaultService.listVersions());
ipcMain.handle('restore-version', (event, name) => vaultService.restoreVersion(String(name)));

ipcMain.handle('get-vault-status', async () => {
    const config = configService.getAll();
    return { 
        isLocked: vaultService.isLocked,
        hasMasterPassword: !!config.masterPasswordHash
    };
});

// IPC Handlers
ipcMain.handle('get-browser-paths', async () => {
  return protector.getBrowserPaths();
});

ipcMain.handle('get-protection-status', async () => {
  return protector.getProtectionStatus();
});

ipcMain.handle('enable-protection', async () => {
  return protector.enableProtection();
});

ipcMain.handle('disable-protection', async () => {
  return protector.disableProtection();
});

// Vault Handlers
ipcMain.handle('import-passwords', async () => {
  try {
    // Check protection status first
    const status = await protector.getProtectionStatus();
    if (status.isProtected) {
      return { 
        success: false, 
        error: "Protection is active. Please disable protection in the Protection tab before importing passwords." 
      };
    }

    const result = await extensionBridge.runFullImport();
    return result;
  } catch (error) {
    console.error('[Main] Errore importazione:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('select-import-file', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Password CSV File',
    properties: ['openFile'],
    filters: [{ name: 'CSV Files', extensions: ['csv'] }]
  });
  
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

ipcMain.handle('import-csv-file', async (event, filePath) => {
  try {
    const fs = await import('fs');
    const content = fs.readFileSync(filePath, 'utf8');
    const count = vaultService.importFromCsvContent(content);
    return { success: true, count };
  } catch (error) {
    console.error('[Main] CSV Import Error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('export-backup', async () => {
  try {
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Encrypted Backup',
      defaultPath: 'SecurePass360_Backup.dat',
      filters: [{ name: 'Encrypted Vault', extensions: ['dat'] }]
    });

    if (result.canceled || !result.filePath) return { canceled: true };

    // Copy the vault file directly but add SALT header for portability
    const vaultPath = vaultService.vaultPath;
    if (fs.existsSync(vaultPath)) {
      const vaultContent = fs.readFileSync(vaultPath, 'utf8');
      const config = configService.getAll();
      const salt = config.masterPasswordSalt;
      
      let backupContent = vaultContent;
      if (salt) {
          backupContent = `SALT:${salt}|${vaultContent}`;
      }
      
      fs.writeFileSync(result.filePath, backupContent);
      return { success: true, path: result.filePath };
    } else {
      return { success: false, error: "Vault file not found" };
    }
  } catch (error) {
    console.error('[Main] Export Backup Error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('restore-backup', async (event, { path: filePath, password } = {}) => {
  try {
    let backupPath = filePath;

    if (!backupPath) {
        const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Select Backup File',
        properties: ['openFile'],
        filters: [{ name: 'Encrypted Vault', extensions: ['dat', 'enc'] }]
        });

        if (result.canceled || result.filePaths.length === 0) return { canceled: true };
        backupPath = result.filePaths[0];
    }

    const vaultPath = vaultService.vaultPath;

    // Backup current vault just in case
    if (fs.existsSync(vaultPath)) {
      fs.copyFileSync(vaultPath, vaultPath + '.bak');
    }

    // Verify backup integrity before restoring
    let backupContent = fs.readFileSync(backupPath, 'utf8');
    
    // Check for Salt Header
    let backupSalt = null;
    if (backupContent.startsWith('SALT:')) {
        const parts = backupContent.split('|');
        if (parts.length >= 2) {
            backupSalt = parts[0].split(':')[1];
            backupContent = parts.slice(1).join('|'); // Reassemble content
        }
    }

    // Try decrypting with current key
    let decrypted = vaultService.decrypt(backupContent);
    let usedKey = vaultService.encryptionKey;

    // If failed, try with provided password
    if (!decrypted && password) {
        const config = configService.getAll();
        // Use backup salt if available, otherwise fallback to current or default
        const salt = backupSalt || config.masterPasswordSalt || 'browser-password-protector-salt'; 
        const key = crypto.scryptSync(password, salt, 32);
        
        // We need a way to decrypt with specific key. 
        // Since we can't easily access private helpers of VaultService, 
        // we should probably expose a method or use the merge logic.
        // Actually, let's use a temporary VaultService instance or just implement decrypt here?
        // Better: Add a public helper to VaultService.
        // For now, I'll duplicate the decrypt logic here to avoid breaking VaultService API too much
        // or rely on the fact that I can't easily access it.
        // WAIT: I can just use the same logic I added to mergeBackup.
        // But I can't access it from here.
        // Let's assume I'll add `decryptWithKey` to VaultService public API or just use `mergeBackup` logic?
        // No, `restore` is different.
        
        // Let's use a trick: we can use `vaultService.mergeBackup` logic but clear the vault first?
        // No, that's risky.
        
        // Let's implement the decryption here using crypto directly.
        try {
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
             
             decrypted = decryptWithKey(backupContent, key);
             if (decrypted) usedKey = key;
        } catch(e) {}
    }
    
    if (!decrypted) {
        if (!password) return { success: false, error: "PASSWORD_MISMATCH", path: backupPath };
        return { success: false, error: "Cannot decrypt backup. Password mismatch or corrupted file.", path: backupPath };
    }

    // If keys differ, we need to re-encrypt the whole vault content to the CURRENT key
    // so the user doesn't get locked out with the old password.
    if (usedKey.toString('hex') !== vaultService.encryptionKey.toString('hex')) {
        const entries = JSON.parse(decrypted);
        
        // Helper to re-encrypt (duplicated from vault.js, sorry for code duplication but it's safer than exposing internals)
        const encryptWithKey = (text, k) => {
            const iv = crypto.randomBytes(12);
            const cipher = crypto.createCipheriv('aes-256-gcm', k, iv);
            let encrypted = cipher.update(text, 'utf8', 'hex');
            encrypted += cipher.final('hex');
            const authTag = cipher.getAuthTag().toString('hex');
            return iv.toString('hex') + ':' + authTag + ':' + encrypted;
        };
        
        const decryptWithKey = (text, k) => {
             // ... same as above ...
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

        const reEncryptedEntries = entries.map(entry => {
             const newEntry = { ...entry };
             const fields = ['password', 'cardNumber', 'cvv', 'note', 'seedPhrase'];
             fields.forEach(field => {
                  if (entry[field]) {
                      let plain = decryptWithKey(entry[field], usedKey);
                      
                      if (plain === null) {
                          // Fallback for plain text or corrupted fields
                          if (!entry[field].includes(':')) {
                              plain = entry[field];
                          } else {
                              console.error(`[Main] Failed to decrypt field ${field} during restore.`);
                              plain = "";
                          }
                      }
                      
                      if (plain !== null) {
                          newEntry[field] = encryptWithKey(plain, vaultService.encryptionKey);
                      }
                  }
             });
             return newEntry;
        });
        
        // Save re-encrypted content to vault path
        // We can't use vaultService.saveVault directly because it saves 'this.cache'.
        // So we update cache and then save.
        vaultService.cache = reEncryptedEntries;
        // User-requested restore (the previous vault is already in .bak)
        vaultService.isLocked = false;
        vaultService.saveVault();
    } else {
        // Keys match, just copy file
        fs.copyFileSync(backupPath, vaultPath);
        vaultService.loadVault();
    }
    
    return { success: true };
  } catch (error) {
    console.error('[Main] Restore Backup Error:', error);
    return { success: false, error: error.message };
  }
});


// Redefining the handler properly
ipcMain.handle('merge-backup', async (event, { path: filePath, password } = {}) => {
  try {
    let backupPath = filePath;

    if (!backupPath) {
        const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Select Backup File to Merge',
        properties: ['openFile'],
        filters: [{ name: 'Encrypted Vault', extensions: ['dat', 'enc'] }]
        });

        if (result.canceled || result.filePaths.length === 0) return { canceled: true };
        backupPath = result.filePaths[0];
    }

    const config = configService.getAll();
    const salt = config.masterPasswordSalt;

    const count = vaultService.mergeBackup(backupPath, password, salt);
    
    return { success: true, count, path: backupPath };
  } catch (error) {
    console.error('[Main] Merge Backup Error:', error);
    // Return specific error code
    if (error.message === 'PASSWORD_MISMATCH') {
        return { success: false, error: 'PASSWORD_MISMATCH', path: filePath }; // Return path so frontend can retry
    }
    return { success: false, error: error.message };
  }
});

ipcMain.handle('add-password', async (event, data) => {
  try {
    let result;
    if (data.type) {
        result = vaultService.addEntry(data);
    } else {
        // Fallback or default to login
        result = vaultService.addEntry({ ...data, type: 'login' });
    }
    return { success: !!result, entry: result };
  } catch (error) {
    console.error('[Main] Add Password Error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('update-password', async (event, { id, data }) => {
  try {
    const result = vaultService.updatePassword(id, data);
    return { success: result };
  } catch (error) {
    console.error('[Main] Update Password Error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('delete-password', async (event, id) => {
  try {
    const result = vaultService.deletePassword(id);
    return { success: result };
  } catch (error) {
    console.error('[Main] Delete Password Error:', error);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('open-extension-folder', async () => {
  const extPath = isDev 
    ? path.join(process.cwd(), 'extension')
    : path.join(process.resourcesPath, 'extension');
  shell.openPath(extPath);
  return true;
});

ipcMain.handle('create-chrome-shortcut', async () => {
  try {
    const extensionPath = isDev 
      ? path.join(process.cwd(), 'extension')
      : path.join(process.resourcesPath, 'extension');

    // Ensure absolute path
    const absExtensionPath = path.resolve(extensionPath);

    const command = `
      $WshShell = New-Object -comObject WScript.Shell;
      
      # 1. Find Chrome (Robust Search)
      $ChromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
      if (-not (Test-Path $ChromePath)) { $ChromePath = "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"; }
      if (-not (Test-Path $ChromePath)) { $ChromePath = "$env:LOCALAPPDATA\\Google\\Chrome\\Application\\chrome.exe"; }
      
      if (-not (Test-Path $ChromePath)) {
          Write-Error "Chrome executable not found."
          exit 1
      }

      # 2. Desktop Paths
      $DesktopPaths = @(
          [Environment]::GetFolderPath("Desktop"),
          "$env:USERPROFILE\\Desktop",
          "$env:OneDrive\\Desktop",
          "$env:OneDriveConsumer\\Desktop" 
      ) | Select-Object -Unique | Where-Object { $_ -and (Test-Path $_) }

      $Created = $false
      
      foreach ($DesktopPath in $DesktopPaths) {
          try {
              $ShortcutPath = Join-Path $DesktopPath "Chrome Secure.lnk"
              $Shortcut = $WshShell.CreateShortcut($ShortcutPath)
              $Shortcut.TargetPath = $ChromePath
              # Use single quotes for PowerShell string, double quotes for the argument value
              $Shortcut.Arguments = '--load-extension="${absExtensionPath}" --restore-last-session'
              $Shortcut.Description = "Launch Chrome with SecurePass360 Pro Extension"
              $Shortcut.IconLocation = "$ChromePath,0"
              $Shortcut.Save()
              Write-Host "Success: Created shortcut at $ShortcutPath"
              $Created = $true
          } catch {
              Write-Warning "Failed to create at $DesktopPath: $_"
          }
      }
      
      if (-not $Created) { exit 1 }
    `;

    return new Promise((resolve, reject) => {
      exec(`powershell -Command "${command}"`, (error, stdout, stderr) => {
        if (error) {
          console.error('[Main] Shortcut failed:', stderr);
          reject(error);
        } else {
          resolve(true);
        }
      });
    });
  } catch (error) {
    console.error('[Main] Error creating shortcut:', error);
    return false;
  }
});

ipcMain.handle('minimize-window', () => {
  if (mainWindow) mainWindow.minimize();
});

ipcMain.handle('maximize-window', () => {
  if (mainWindow) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    } else {
      mainWindow.maximize();
    }
  }
});

ipcMain.handle('close-window', () => {
  if (mainWindow) {
      const minimizeToTray = configService.get('minimizeToTray');
      if (minimizeToTray && !app.isQuitting) {
          mainWindow.hide();
          if (!tray) createTray(); // Create tray if not exists when hiding
      } else {
          mainWindow.close();
      }
  }
});

ipcMain.handle('open-external', async (event, url) => {
  if (!/^(https?|mailto):/i.test(String(url))) return;
  await shell.openExternal(url);
});

ipcMain.handle('launch-chrome-with-extension', async () => {
  try {
    const extensionPath = isDev 
      ? path.join(process.cwd(), 'extension')
      : path.join(process.resourcesPath, 'extension');

    const devExtensionPath = path.join(__dirname, '../extension');
    let sourceExtensionPath = isDev ? devExtensionPath : extensionPath;
    
    // Validate source path
    if (!fs.existsSync(path.join(sourceExtensionPath, 'manifest.json'))) {
        const fallbackPath = path.join(process.cwd(), 'extension');
        if (fs.existsSync(path.join(fallbackPath, 'manifest.json'))) {
            sourceExtensionPath = fallbackPath;
        } else {
             throw new Error(`Extension manifest not found at ${sourceExtensionPath}`);
        }
    }

    // COPY EXTENSION TO PUBLIC FOLDER (To avoid path length/permission issues)
    const publicExtensionPath = 'C:\\Users\\Public\\SecurePass360Extension';
    
    // Clean old folder
    if (fs.existsSync(publicExtensionPath)) {
        fs.rmSync(publicExtensionPath, { recursive: true, force: true });
    }
    fs.mkdirSync(publicExtensionPath, { recursive: true });

    // Copy files
    fs.cpSync(sourceExtensionPath, publicExtensionPath, { recursive: true });
    
    // Verify manifest exists in destination
    if (!fs.existsSync(path.join(publicExtensionPath, 'manifest.json'))) {
        throw new Error("Manifest copy failed!");
    }

    // Find Chrome
    let chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    if (!fs.existsSync(chromePath)) chromePath = 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe';
    if (!fs.existsSync(chromePath)) {
      const localAppData = process.env.LOCALAPPDATA;
      if (localAppData) chromePath = path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe');
    }

    if (!fs.existsSync(chromePath)) throw new Error("Chrome executable not found");

    // Use a dedicated User Data Directory
    const userDataDir = path.join(app.getPath('userData'), 'SecureBrowserProfile');
    if (!fs.existsSync(userDataDir)) fs.mkdirSync(userDataDir, { recursive: true });

    // ---------------------------------------------------------
    // STRATEGY: Try Microsoft Edge (Often less restricted than Chrome)
    // ---------------------------------------------------------
    
    // Find Edge
    let browserPath = '';
    let browserName = 'Chrome';
    
    const edgePaths = [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    ];
    
    const chromePaths = [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe')
    ];

    // Try Edge first (since Chrome is managed/blocked)
    for (const p of edgePaths) {
        if (fs.existsSync(p)) {
            browserPath = p;
            browserName = 'Edge';
            break;
        }
    }

    // Fallback to Chrome if Edge not found
    if (!browserPath) {
        for (const p of chromePaths) {
            if (fs.existsSync(p)) {
                browserPath = p;
                browserName = 'Chrome';
                break;
            }
        }
    }

    if (!browserPath) throw new Error("No supported browser (Edge/Chrome) found");


    // Use a FRESH temporary profile
    const profilePath = path.join(app.getPath('temp'), `SecureProfile_${browserName}_${Date.now()}`);
    fs.mkdirSync(profilePath, { recursive: true });

    // Create launch script
    const batPath = path.join(app.getPath('temp'), 'launch_secure_browser.bat');
    
    const batContent = `@echo off
echo Launching Secure Browser (${browserName})...
echo Browser: "${browserPath}"
echo Extension: "${publicExtensionPath}"

start "" "${browserPath}" --load-extension="${publicExtensionPath}" --user-data-dir="${profilePath}" --no-first-run --no-default-browser-check --restore-last-session
`;
    
    fs.writeFileSync(batPath, batContent);
    
    exec(`"${batPath}"`, (error) => {
        if (error) console.error('[Main] Failed to execute batch file:', error);
    });

    return { success: true };
  } catch (error) {
    console.error('[Main] Failed to launch Chrome:', error);
    return { success: false, error: error.message };
  }
});

// Update System
ipcMain.handle('check-for-updates', async () => {
    try {
        const response = await fetch('https://mzguard.com/version.json');
        if (!response.ok) throw new Error('Failed to fetch version info');
        const data = await response.json();
        
        const currentVersion = app.getVersion();
        // Simple semantic version comparison
        // Only a genuinely newer version counts; another product's file is ignored
        const newer = (a, b) => a.localeCompare(b, undefined, { numeric: true }) > 0;
        const hasUpdate = typeof data.version === 'string' && newer(data.version, currentVersion);
        
        return { 
            hasUpdate, 
            version: data.version, 
            notes: data.notes, 
            downloadUrl: data.downloadUrl,
            currentVersion 
        };
    } catch (error) {
        console.error('Update check failed:', error);
        return { hasUpdate: false, error: error.message };
    }
});

// Updates are never downloaded and run by the app: the official site is opened
ipcMain.handle('download-update', async () => {
    await shell.openExternal('https://mzguard.com');
    return { success: true };
});
