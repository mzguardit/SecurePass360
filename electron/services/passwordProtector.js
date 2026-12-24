import fs from 'fs';
import path from 'path';
import { execSync, exec } from 'child_process';
import util from 'util';
import os from 'os';
import crypto from 'crypto';

const execAsync = util.promisify(exec);
const fsPromises = fs.promises;

// Encryption key derived from the machine (unique per PC)
const ENCRYPTION_KEY = crypto.scryptSync(
  os.hostname() + process.env.COMPUTERNAME,
  'browser-password-protector-salt',
  32
);
const ALGORITHM = 'aes-256-cbc';

class PasswordProtector {
  constructor() {
    this.browserPaths = this.discoverBrowserPaths();
    this.isProtected = false;
  }

  discoverBrowserPaths() {
    const userProfile = process.env.USERPROFILE || os.homedir();
    const appData = process.env.APPDATA;
    const localAppData = process.env.LOCALAPPDATA;

    const chromePaths = this.getChromeAllProfiles(localAppData);
    const firefoxPaths = this.getFirefoxPaths(appData);

    const paths = {
      chrome: {
        name: 'Google Chrome',
        paths: chromePaths,
        icon: '🔵'
      },
      firefox: {
        name: 'Mozilla Firefox',
        paths: firefoxPaths,
        icon: '🦊'
      },
      edge: {
        name: 'Microsoft Edge',
        paths: this.getEdgeAllProfiles(localAppData),
        icon: '🌐'
      },
      brave: {
        name: 'Brave Browser',
        paths: [
          path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'User Data', 'Default', 'Login Data'),
          path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'User Data', 'Default', 'Login Data-journal'),
          path.join(localAppData, 'BraveSoftware', 'Brave-Browser', 'User Data', 'Default', 'Login Data.locked')
        ],
        icon: '🦁'
      },
      opera: {
        name: 'Opera',
        paths: [
          path.join(appData, 'Opera Software', 'Opera Stable', 'Login Data'),
          path.join(appData, 'Opera Software', 'Opera Stable', 'Login Data-journal')
        ],
        icon: '🎭'
      }
    };

    return paths;
  }

  getChromeAllProfiles(localAppData) {
    const chromeBase = path.join(localAppData, 'Google', 'Chrome', 'User Data');
    const profiles = ['Default'];
    const paths = [];
    
    // Trova tutti i profili (Default, Profile 1, Profile 2, etc.)
    try {
      const dirs = fs.readdirSync(chromeBase);
      for (const dir of dirs) {
        if (dir.startsWith('Profile ')) {
          profiles.push(dir);
        }
      }
    } catch (err) {
      // Chrome not installed
    }
    
    // Add the Login Data files of each profile
    for (const profile of profiles) {
      paths.push(
        path.join(chromeBase, profile, 'Login Data'),
        path.join(chromeBase, profile, 'Login Data-journal'),
        path.join(chromeBase, profile, 'Login Data.locked'),
        path.join(chromeBase, profile, 'Login Data For Account')
      );
    }
    
    return paths;
  }

  getEdgeAllProfiles(localAppData) {
    const edgeBase = path.join(localAppData, 'Microsoft', 'Edge', 'User Data');
    const profiles = ['Default'];
    const paths = [];
    
    try {
      const dirs = fs.readdirSync(edgeBase);
      for (const dir of dirs) {
        if (dir.startsWith('Profile ')) {
          profiles.push(dir);
        }
      }
    } catch (err) {
      // Edge not installed
    }
    
    for (const profile of profiles) {
      paths.push(
        path.join(edgeBase, profile, 'Login Data'),
        path.join(edgeBase, profile, 'Login Data-journal'),
        path.join(edgeBase, profile, 'Login Data.locked'),
        path.join(edgeBase, profile, 'Login Data For Account')
      );
    }
    
    return paths;
  }

  getFirefoxPaths(appData) {
    const firefoxProfilePath = path.join(appData, 'Mozilla', 'Firefox', 'Profiles');
    try {
      const profiles = fs.readdirSync(firefoxProfilePath);
      const defaultProfile = profiles.find(p => p.includes('default'));
      if (defaultProfile) {
        return [
          path.join(firefoxProfilePath, defaultProfile, 'logins.json'),
          path.join(firefoxProfilePath, defaultProfile, 'key4.db')
        ];
      }
    } catch (err) {
      // Firefox not installed or no profiles
    }
    return [];
  }

  async getBrowserPaths() {
    const result = [];
    
    for (const [key, browser] of Object.entries(this.browserPaths)) {
      const existingPaths = [];
      
      for (const filePath of browser.paths) {
        try {
          await fsPromises.access(filePath);
          existingPaths.push(filePath);
        } catch (err) {
          // File doesn't exist
        }
      }

      if (existingPaths.length > 0) {
        result.push({
          id: key,
          name: browser.name,
          icon: browser.icon,
          paths: existingPaths,
          filesCount: existingPaths.length
        });
      }
    }

    return result;
  }

  async getProtectionStatus() {
    const browsers = await this.getBrowserPaths();
    const status = [];

    for (const browser of browsers) {
      for (const filePath of browser.paths) {
        const isProtected = await this.checkFileProtection(filePath);
        status.push({
          browser: browser.name,
          file: path.basename(filePath),
          path: filePath,
          protected: isProtected
        });
      }
    }

    this.isProtected = status.every(s => s.protected);
    
    return {
      isProtected: this.isProtected,
      files: status,
      totalFiles: status.length,
      protectedFiles: status.filter(s => s.protected).length
    };
  }

  async checkFileProtection(filePath) {
    if (process.platform === 'win32') {
      try {
        const backupPath = `${filePath}.protected`;
        
        // If the encrypted backup exists, the file is protected
        const isEncrypted = fs.existsSync(backupPath);
        
        if (isEncrypted) {
          return true;
        }
        
        // Otherwise check the ACLs as a fallback (async, so the UI is not blocked)
        try {
            const { stdout } = await execAsync(`icacls "${filePath}"`, { encoding: 'utf8' });
            const result = stdout.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ');
            
            const hasSystem = result.includes('SYSTEM:(F)') || result.includes('NT AUTHORITY\\SYSTEM:(F)');
            const everyoneDenied = result.includes('Everyone:(N)') || result.includes('Everyone:(DENY)');
            
            if (hasSystem && everyoneDenied) {
              return true;
            }
        } catch (e) {
            // Ignora errori icacls
        }
        
        return false;
      } catch (err) {
        console.error(`[ERROR] Check failed: ${err.message}`);
        return false;
      }
    }
    
    return false;
  }

  async enableProtection() {
    try {
      const browsers = await this.getBrowserPaths();
      const results = [];

      for (const browser of browsers) {
        for (const filePath of browser.paths) {
          try {
            // Check if already protected to avoid double encryption/work
            const isAlreadyProtected = await this.checkFileProtection(filePath);
            if (isAlreadyProtected) {
                results.push({ file: filePath, success: true, skipped: true });
                continue;
            }

            await this.protectFile(filePath);
            results.push({ file: filePath, success: true });
          } catch (err) {
            results.push({ file: filePath, success: false, error: err.message });
          }
        }
      }

      const status = await this.getProtectionStatus();
      
      return {
        success: status.isProtected,
        results,
        message: status.isProtected 
          ? '✅ File crittografati - Browser chiusi automaticamente' 
          : 'Alcuni file non possono essere protetti. Esegui come Amministratore.'
      };
    } catch (err) {
      return {
        success: false,
        message: err.message
      };
    }
  }

  async disableProtection() {
    try {
      const browsers = await this.getBrowserPaths();
      const results = [];

      for (const browser of browsers) {
        for (const filePath of browser.paths) {
          try {
            await this.unprotectFile(filePath);
            results.push({ file: filePath, success: true });
          } catch (err) {
            results.push({ file: filePath, success: false, error: err.message });
          }
        }
      }

      return {
        success: true,
        results,
        message: 'Protezione disattivata con successo'
      };
    } catch (err) {
      return {
        success: false,
        message: err.message
      };
    }
  }

  async protectFile(filePath) {
    if (process.platform === 'win32') {
      try {
        // STEP 0: close processes that may keep the file open
        await this.closeProcessesUsingFile(filePath);
        
        // Wait for the processes to release the file
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // STEP 1: move and encrypt the original file (do not copy it)
        const backupPath = `${filePath}.protected`;
        
        // Read the original content
        const originalContent = await fsPromises.readFile(filePath);
        
        // Crittografa e salva
        const iv = crypto.randomBytes(16);
        const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
        const encrypted = Buffer.concat([cipher.update(originalContent), cipher.final()]);
        const encryptedFile = Buffer.concat([iv, encrypted]);
        await fsPromises.writeFile(backupPath, encryptedFile);
        
        // STEP 2: delete the original file
        await fsPromises.unlink(filePath);
        
        // STEP 3: create an empty placeholder so the browser does not break
        // Empty SQLite header: the browser will not crash but finds no data
        const dummyHeader = Buffer.from('SQLite format 3\x00');
        await fsPromises.writeFile(filePath, dummyHeader);
        
        // STEP 4: apply ACLs as an additional lock
        const currentUser = process.env.USERNAME;
        
        try {
            await execAsync(`takeown /f "${filePath}"`, { windowsHide: true });
        } catch (e) { /* Ignore */ }

        try {
            await execAsync(`icacls "${filePath}" /reset`, { windowsHide: true });
            await execAsync(`icacls "${filePath}" /inheritance:r`, { windowsHide: true });
            await execAsync(`icacls "${filePath}" /grant:r "NT AUTHORITY\\SYSTEM:(F)"`, { windowsHide: true });
        } catch (e) { console.error('ACL Error 1:', e.message); }
        
        try {
            await execAsync(`icacls "${filePath}" /remove "${currentUser}"`, { windowsHide: true });
            await execAsync(`icacls "${filePath}" /remove "Administrators"`, { windowsHide: true });
            await execAsync(`icacls "${filePath}" /remove "Users"`, { windowsHide: true });
        } catch (e) { /* Ignore - users might not exist or be removable */ }
        
        try {
            await execAsync(`icacls "${filePath}" /deny "Everyone:(F)"`, { windowsHide: true });
            await execAsync(`attrib +R +H "${filePath}"`, { windowsHide: true });
        } catch (e) { console.error('ACL Error 2:', e.message); }
        
      } catch (err) {
        throw new Error(`Failed to protect file: ${err.message}`);
      }
    }
  }

  async closeProcessesUsingFile(filePath) {
    // Chiudi tutti i browser
    const browsers = ['chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'opera.exe'];
    
    // Chiudi tool di password viewing
    const pwTools = [
      'webbrowserpassview.exe',
      'chromepass.exe', 
      'passwordfox.exe',
      'lazagne.exe',
      'browserpassworddecryptor.exe'
    ];
    
    const allProcesses = [...browsers, ...pwTools];
    
    for (const proc of allProcesses) {
      try {
        execSync(`taskkill /F /IM "${proc}" /T`, { 
          encoding: 'utf8', 
          windowsHide: true,
          stdio: 'ignore' 
        });
      } catch (err) {
        // Process not running
      }
    }
  }

  getBrowserExecutableForFile(filePath) {
    const lowerPath = filePath.toLowerCase();
    
    if (lowerPath.includes('chrome')) {
      return ['chrome.exe'];
    } else if (lowerPath.includes('firefox')) {
      return ['firefox.exe'];
    } else if (lowerPath.includes('edge')) {
      return ['msedge.exe'];
    } else if (lowerPath.includes('brave')) {
      return ['brave.exe'];
    } else if (lowerPath.includes('opera')) {
      return ['opera.exe'];
    }
    
    return [];
  }

  findBrowserExecutable(exeName) {
    const commonPaths = [
      `C:\\Program Files\\Google\\Chrome\\Application\\${exeName}`,
      `C:\\Program Files (x86)\\Google\\Chrome\\Application\\${exeName}`,
      `C:\\Program Files\\Mozilla Firefox\\${exeName}`,
      `C:\\Program Files (x86)\\Mozilla Firefox\\${exeName}`,
      `C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\${exeName}`,
      `C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\${exeName}`,
    ];
    
    for (const path of commonPaths) {
      try {
        if (fs.existsSync(path)) {
          return path;
        }
      } catch (err) {
        // Continue searching
      }
    }
    
    return null;
  }

  async unprotectFile(filePath) {
    if (process.platform === 'win32') {
      try {
        const backupPath = `${filePath}.protected`;
        
        // STEP 1: Rimuovi attributi e ACL dal file dummy
        execSync(`attrib -R -H "${filePath}"`, { 
          encoding: 'utf8',
          windowsHide: true,
          stdio: 'ignore'
        });
        
        execSync(`icacls "${filePath}" /remove:d "Everyone"`, { 
          encoding: 'utf8',
          windowsHide: true,
          stdio: 'ignore'
        });
        
        execSync(`icacls "${filePath}" /reset`, { 
          encoding: 'utf8',
          windowsHide: true,
          stdio: 'ignore'
        });
        
        execSync(`icacls "${filePath}" /inheritance:e`, { 
          encoding: 'utf8',
          windowsHide: true,
          stdio: 'ignore'
        });
        
        // STEP 2: decrypt and restore the original file
        if (fs.existsSync(backupPath)) {
          // Delete the placeholder file
          await fsPromises.unlink(filePath);
          
          // Read the encrypted file
          const encryptedContent = await fsPromises.readFile(backupPath);
          const iv = encryptedContent.slice(0, 16);
          const encrypted = encryptedContent.slice(16);
          
          // Decritta
          const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
          const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
          
          // Restore the original file
          await fsPromises.writeFile(filePath, decrypted);
          
          // Delete the encrypted backup
          await fsPromises.unlink(backupPath);
          
        } else {
        }
      } catch (err) {
        throw new Error(`Failed to unprotect file: ${err.message}`);
      }
    }
  }
}

export default PasswordProtector;
