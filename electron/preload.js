const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Browser Paths
  getBrowserPaths: () => ipcRenderer.invoke('get-browser-paths'),
  
  // Protection
  getProtectionStatus: () => ipcRenderer.invoke('get-protection-status'),
  enableProtection: () => ipcRenderer.invoke('enable-protection'),
  disableProtection: () => ipcRenderer.invoke('disable-protection'),
  
  // Vault
  importPasswords: () => ipcRenderer.invoke('import-passwords'),
  selectImportFile: () => ipcRenderer.invoke('select-import-file'),
  importCsvFile: (filePath) => ipcRenderer.invoke('import-csv-file', filePath),
  addPassword: (data) => ipcRenderer.invoke('add-password', data),
  updatePassword: (id, data) => ipcRenderer.invoke('update-password', { id, data }),
  deletePassword: (id) => ipcRenderer.invoke('delete-password', id),
  setMasterPassword: (password) => ipcRenderer.invoke('set-master-password', password),
  verifyMasterPassword: (password) => ipcRenderer.invoke('verify-master-password', password),
  recoverVault: (backupKey) => ipcRenderer.invoke('recover-vault', backupKey),
  unlockVault: (password) => ipcRenderer.invoke('unlock-vault', password),
  lockVault: () => ipcRenderer.invoke('lock-vault'),
  listVersions: () => ipcRenderer.invoke('list-versions'),
  restoreVersion: (name) => ipcRenderer.invoke('restore-version', name),
  listItems: () => ipcRenderer.invoke('list-items'),
  getPublicItem: (id) => ipcRenderer.invoke('get-public-item', id),
  getItem: (id) => ipcRenderer.invoke('get-item', id),
  copyField: (id, field) => ipcRenderer.invoke('copy-field', id, field),
  reauth: (password) => ipcRenderer.invoke('reauth', password),
  checkLeak: (id) => ipcRenderer.invoke('check-leak', id),
  copyPairingCode: () => ipcRenderer.invoke('copy-pairing-code'),
  scanVault: () => ipcRenderer.invoke('scan-vault'),
  onScanProgress: (callback) => {
    const listener = (event, progress) => callback(progress);
    ipcRenderer.on('scan-progress', listener);
    return () => ipcRenderer.removeListener('scan-progress', listener);
  },
  getSiteIcons: () => ipcRenderer.invoke('site-icons'),
  getBrowserIcons: () => ipcRenderer.invoke('browser-icons'),
  searchNotes: (query) => ipcRenderer.invoke('search-notes', query),
  getVaultStatus: () => ipcRenderer.invoke('get-vault-status'),
  exportBackup: () => ipcRenderer.invoke('export-backup'),
  restoreBackup: (data) => ipcRenderer.invoke('restore-backup', data),
  mergeBackup: (data) => ipcRenderer.invoke('merge-backup', data),
  
  // Config
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (newConfig) => ipcRenderer.invoke('save-config', newConfig),

  // Local Backup
  getBackupStatus: () => ipcRenderer.invoke('backup-status'),
  setBackupPath: () => ipcRenderer.invoke('backup-set-path'),
  performBackup: () => ipcRenderer.invoke('backup-perform'),
  setBackupSchedule: (type) => ipcRenderer.invoke('backup-set-schedule', type),
  onBackupComplete: (callback) => ipcRenderer.on('backup-complete', (event, data) => callback(data)),

  // Security Alerts
  onSecurityAlert: (callback) => {
    ipcRenderer.on('security-alert', (event, alert) => callback(alert));
  },
  onVaultLocked: (callback) => ipcRenderer.on('vault-locked', () => callback()),
  onVaultUnlocked: (callback) => ipcRenderer.on('vault-unlocked', () => callback()),
  
  // Window Controls
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  maximizeWindow: () => ipcRenderer.invoke('maximize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),

  // Extension
  launchChromeWithExtension: () => ipcRenderer.invoke('launch-chrome-with-extension'),
  openExtensionFolder: () => ipcRenderer.invoke('open-extension-folder'),
  createChromeShortcut: () => ipcRenderer.invoke('create-chrome-shortcut'),

  // Updates
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
  downloadUpdate: (url) => ipcRenderer.invoke('download-update', url),
  onUpdateProgress: (callback) => ipcRenderer.on('update-progress', (event, progress) => callback(progress))
});
