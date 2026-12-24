import fs from 'fs';
import path from 'path';
import { app, dialog } from 'electron';
import configService from './config.js';
import vaultService from './vault.js';
import { EventEmitter } from 'events';

class BackupService extends EventEmitter {
  constructor() {
    super();
    this.scheduleInterval = null;
    this.initScheduler();
  }

  getDefaultBackupPath() {
    return path.join(app.getPath('documents'), 'SecurePass360Backups');
  }

  getBackupPath() {
    return configService.get('backupPath') || this.getDefaultBackupPath();
  }

  async setBackupPath(window) {
    const result = await dialog.showOpenDialog(window, {
      title: 'Select Backup Folder',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: this.getBackupPath()
    });

    if (!result.canceled && result.filePaths.length > 0) {
      const newPath = result.filePaths[0];
      configService.set('backupPath', newPath);
      return newPath;
    }
    return null;
  }

  async getStatus() {
    const backupPath = this.getBackupPath();
    
    // Ensure directory exists to read history from disk if needed, 
    // but for now we rely on config history or simple file scan
    let history = [];
    if (fs.existsSync(backupPath)) {
        try {
            const files = fs.readdirSync(backupPath)
                .filter(f => f.startsWith('Backup_') && f.endsWith('.enc'))
                .map(f => {
                    const stat = fs.statSync(path.join(backupPath, f));
                    return {
                        name: f,
                        path: path.join(backupPath, f),
                        date: stat.mtime.toISOString(),
                        size: stat.size
                    };
                })
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
                .slice(0, 10); // Last 10
            history = files;
        } catch (e) {
            console.error('Error reading backup directory:', e);
        }
    }

    return {
      path: backupPath,
      schedule: configService.get('backupSchedule') || 'off',
      history: history,
      lastBackup: configService.get('lastLocalBackup')
    };
  }

  async performBackup() {
    try {
      const backupDir = this.getBackupPath();
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `Backup_${timestamp}.enc`;
      const destPath = path.join(backupDir, fileName);

      // Use vault service to export
      // We can manually copy or use vaultService.exportBackup logic if adapted.
      // Let's do a direct copy here for control.
      const vaultPath = vaultService.vaultPath;
      
      if (!fs.existsSync(vaultPath)) {
          throw new Error('Vault file not found');
      }

      // Read vault content
      const vaultContent = fs.readFileSync(vaultPath, 'utf8');
      
      // Get current salt
      const salt = configService.get('masterPasswordSalt');
      
      // Create backup content with salt header if salt exists
      let backupContent = vaultContent;
      if (salt) {
          backupContent = `SALT:${salt}|${vaultContent}`;
      }

      fs.writeFileSync(destPath, backupContent);

      // Update Config
      configService.set('lastLocalBackup', new Date().toISOString());
      
      this.emit('backup-complete', { success: true, path: destPath });
      return { success: true, path: destPath };

    } catch (error) {
      console.error('Backup failed:', error);
      this.emit('backup-complete', { success: false, error: error.message });
      throw error;
    }
  }

  setSchedule(type) {
    // type: 'daily', 'weekly', 'monthly', 'off'
    configService.set('backupSchedule', type);
    this.initScheduler();
    return { success: true, schedule: type };
  }

  initScheduler() {
    if (this.scheduleInterval) clearInterval(this.scheduleInterval);
    
    const schedule = configService.get('backupSchedule');
    if (!schedule || schedule === 'off') return;


    // Check every hour
    this.scheduleInterval = setInterval(() => {
        this.checkAndRunScheduledBackup();
    }, 60 * 60 * 1000); 
    
    // Also check immediately on startup
    this.checkAndRunScheduledBackup();
  }

  async checkAndRunScheduledBackup() {
    const lastBackup = configService.get('lastLocalBackup');
    const schedule = configService.get('backupSchedule');
    
    if (!schedule || schedule === 'off') return;

    let shouldBackup = false;
    
    if (!lastBackup) {
        shouldBackup = true;
    } else {
        const lastDate = new Date(lastBackup);
        const now = new Date();
        const diffHours = Math.abs(now - lastDate) / 36e5;

        if (schedule === 'daily' && diffHours >= 24) shouldBackup = true;
        if (schedule === 'weekly' && diffHours >= 168) shouldBackup = true;
        if (schedule === 'monthly' && diffHours >= 720) shouldBackup = true;
    }

    if (shouldBackup) {
        await this.performBackup();
    }
  }
}

export default new BackupService();
