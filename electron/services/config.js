import fs from 'fs';
import path from 'path';
import { app } from 'electron';

class ConfigService {
  constructor() {
    const appData = process.env.APPDATA || (process.platform === 'darwin' ? process.env.HOME + '/Library/Preferences' : '/var/local');
    this.configPath = path.join(appData, 'SecurePass360-pro', 'config.json');
    // All features are free for everyone: there is no license to activate
    this.config = { ...this.loadConfig(), isPro: true };
  }

  loadConfig() {
    try {
      if (fs.existsSync(this.configPath)) {
        const data = fs.readFileSync(this.configPath, 'utf8');
        return JSON.parse(data);
      }
    } catch (error) {
      console.error('[Config] Failed to load config:', error);
    }
    
    // Default configuration
    return {
      startWithWindows: false,
      minimizeToTray: true,
      autoUpdate: true,
      autoEnableProtection: false,
      realTimeMonitoring: true,
      blockSuspicious: true,
      desktopNotifications: true,
      soundAlerts: false,
      antiScreenshot: false,
      masterPasswordHash: null, // Store hash, not plain text
      isPro: true
    };
  }

  saveConfig(newConfig) {
    try {
      this.config = { ...this.config, ...newConfig, isPro: true };
      
      const dir = path.dirname(this.configPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2));
      this.applySettings(); // Apply side effects
      return true;
    } catch (error) {
      console.error('[Config] Failed to save config:', error);
      return false;
    }
  }

  get(key) {
    return this.config[key];
  }

  getAll() {
    return this.config;
  }

  set(key, value) {
    this.saveConfig({ [key]: value });
  }

  // Apply system-level settings based on config
  applySettings() {
    // 1. Start with Windows
    if (process.platform === 'win32') {
        app.setLoginItemSettings({
            openAtLogin: this.config.startWithWindows,
            path: process.execPath,
            args: ['--hidden']
        });
    }
  }
}

export default new ConfigService();
