declare global {
  interface Window {
    electronAPI: {
      getBrowserPaths: () => Promise<any[]>;
      getProtectionStatus: () => Promise<any>;
      enableProtection: () => Promise<any>;
      disableProtection: () => Promise<any>;
      getMonitoringStats: () => Promise<any>;
      getWhitelist: () => Promise<string[]>;
      addToWhitelist: (processName: string) => Promise<any>;
      removeFromWhitelist: (processName: string) => Promise<any>;
      getConfig: () => Promise<any>;
      saveConfig: (config: any) => Promise<boolean>;
      onSecurityAlert: (callback: (alert: any) => void) => void;
      importPasswords: () => Promise<{ success: boolean; count: number; error?: string }>;
      selectImportFile: () => Promise<string | null>;
      importCsvFile: (filePath: string) => Promise<{ success: boolean; count: number; error?: string }>;
      addPassword: (data: { url: string; username: string; password: string }) => Promise<{ success: boolean; error?: string }>;
      updatePassword: (id: string, data: { url?: string; username?: string; password?: string }) => Promise<{ success: boolean; error?: string }>;
      deletePassword: (id: string) => Promise<{ success: boolean; error?: string }>;
      verifyMasterPassword: (password: string) => Promise<boolean>;
  verifyMasterPassword: (password: string) => Promise<boolean>;
  setMasterPassword: (password: string) => Promise<{ success: boolean; backupKey?: string; error?: string }>;
      minimizeWindow: () => void;
      maximizeWindow: () => void;
      closeWindow: () => void;
      openExternal: (url: string) => Promise<void>;
      launchChromeWithExtension: () => Promise<void>;
      openExtensionFolder: () => Promise<void>;
      createChromeShortcut: () => Promise<boolean>;
    };
  }
}

export {};
