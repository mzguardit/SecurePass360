import { exec } from 'child_process';
import fs from 'fs';
import path from 'path';

class ProcessMonitor {
  constructor() {
    this.monitoringInterval = null;
    this.stats = {
      totalScans: 0,
      threatsBlocked: 0,
      lastScan: null,
      alerts: []
    };
    
    this.whitelist = [
      'chrome.exe',
      'firefox.exe',
      'msedge.exe',
      'brave.exe',
      'opera.exe',
      'iexplore.exe'
    ];
    
    this.suspiciousProcesses = [
      'lazagne',
      'mimikatz',
      'browserdecrypt',
      'browserpassworddecryptor',
      'passworddump',
      'credentialmanager',
      'chromepass',
      'webbrowserpassview',
      'passwordfox',
      'hack',
      'stealer',
      'nirsoft'
    ];

    this.loadWhitelist();
  }

  loadWhitelist() {
    try {
      const configPath = path.join(process.env.APPDATA, 'SecurePass360', 'whitelist.json');
      if (fs.existsSync(configPath)) {
        const data = fs.readFileSync(configPath, 'utf8');
        this.whitelist = JSON.parse(data);
      }
    } catch (err) {
      console.error('Failed to load whitelist:', err);
    }
  }

  saveWhitelist() {
    try {
      const configDir = path.join(process.env.APPDATA, 'SecurePass360');
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }
      const configPath = path.join(configDir, 'whitelist.json');
      fs.writeFileSync(configPath, JSON.stringify(this.whitelist, null, 2));
    } catch (err) {
      console.error('Failed to save whitelist:', err);
    }
  }

  startMonitoring(alertCallback) {
    this.alertCallback = alertCallback;
    
    // Initial scan
    this.scanProcesses();
    
    // ULTRA-FAST SCAN: Every 500ms for maximum protection
    this.monitoringInterval = setInterval(() => {
      this.scanProcesses();
    }, 500);
  }

  stopMonitoring() {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }
  }

  async scanProcesses() {
    if (process.platform !== 'win32') return;

    try {
      const processes = await this.getRunningProcesses();
      this.stats.totalScans++;
      this.stats.lastScan = new Date().toISOString();

      for (const proc of processes) {
        if (this.isSuspicious(proc) && !this.isWhitelisted(proc)) {
          this.handleThreat(proc);
        }
      }
    } catch (err) {
      console.error('Scan error:', err);
    }
  }

  getRunningProcesses() {
    return new Promise((resolve, reject) => {
      exec('tasklist /FO CSV /NH', (error, stdout) => {
        if (error) {
          reject(error);
          return;
        }

        const processes = stdout
          .split('\n')
          .filter(line => line.trim())
          .map(line => {
            const parts = line.split(',');
            return {
              name: parts[0]?.replace(/"/g, '').toLowerCase() || '',
              pid: parts[1]?.replace(/"/g, '') || '',
              memory: parts[4]?.replace(/"/g, '') || ''
            };
          })
          .filter(p => p.name);

        resolve(processes);
      });
    });
  }

  isSuspicious(process) {
    const name = process.name.toLowerCase();
    return this.suspiciousProcesses.some(sus => name.includes(sus));
  }

  isWhitelisted(process) {
    const name = process.name.toLowerCase();
    return this.whitelist.some(wl => name === wl.toLowerCase());
  }

  handleThreat(process) {
    const alert = {
      id: Date.now(),
      timestamp: new Date().toISOString(),
      type: 'suspicious-process',
      severity: 'high',
      process: process.name,
      pid: process.pid,
      message: `Suspicious process detected: ${process.name}`,
      action: 'Terminated'
    };

    this.stats.threatsBlocked++;
    this.stats.alerts.unshift(alert);
    
    // Keep only last 50 alerts
    if (this.stats.alerts.length > 50) {
      this.stats.alerts = this.stats.alerts.slice(0, 50);
    }

    // KILL THE SUSPICIOUS PROCESS
    try {
      exec(`taskkill /F /PID ${process.pid}`, (error) => {
        if (error) {
          console.error(`Failed to kill process ${process.name} (PID: ${process.pid})`);
          alert.action = 'Detection Only';
        } else {
          alert.action = 'Terminated';
        }
      });
    } catch (err) {
      console.error('Failed to terminate process:', err);
      alert.action = 'Detection Only';
    }

    if (this.alertCallback) {
      this.alertCallback(alert);
    }
  }

  getStats() {
    return {
      ...this.stats,
      isMonitoring: !!this.monitoringInterval,
      whitelistSize: this.whitelist.length
    };
  }

  getWhitelist() {
    return this.whitelist;
  }

  addToWhitelist(processName) {
    if (!this.whitelist.includes(processName)) {
      this.whitelist.push(processName);
      this.saveWhitelist();
      return { success: true, message: 'Process added to whitelist' };
    }
    return { success: false, message: 'Process already in whitelist' };
  }

  removeFromWhitelist(processName) {
    const index = this.whitelist.indexOf(processName);
    if (index > -1) {
      this.whitelist.splice(index, 1);
      this.saveWhitelist();
      return { success: true, message: 'Process removed from whitelist' };
    }
    return { success: false, message: 'Process not found in whitelist' };
  }
}

export default ProcessMonitor;
