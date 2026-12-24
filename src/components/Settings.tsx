import { useState, useEffect } from 'react';
import { Settings as SettingsIcon, Shield, Bell, Info, Key, Save, Monitor, Volume2, Mail, Lock, ShieldCheck, RefreshCw, Download } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import Appearance from '@/components/Appearance';
import History from '@/components/History';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/components/ui/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface SettingsState {
  startWithWindows: boolean;
  minimizeToTray: boolean;
  autoUpdate: boolean;
  autoEnableProtection: boolean;
  realTimeMonitoring: boolean;
  blockSuspicious: boolean;
  desktopNotifications: boolean;
  soundAlerts: boolean;
  antiScreenshot: boolean;
  autoCheckVault: boolean;
  isPro?: boolean;
  licenseKey?: string | null;
}

const DEFAULT_SETTINGS: SettingsState = {
  startWithWindows: false,
  minimizeToTray: true,
  autoUpdate: true,
  autoEnableProtection: true,
  realTimeMonitoring: true,
  blockSuspicious: true,
  desktopNotifications: true,
  soundAlerts: false,
  antiScreenshot: false,
  autoCheckVault: false,
  isPro: false,
  licenseKey: null
};

export default function SettingsPanel() {
  const { toast } = useToast();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [backupKey, setBackupKey] = useState<string | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS);

  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'error'>('idle');
  const [updateInfo, setUpdateInfo] = useState<any>(null);
  const [downloadProgress, setDownloadProgress] = useState(0);

  useEffect(() => {
    loadSettings();
    
    // Listen for update progress
    // @ts-ignore
    if (window.electronAPI?.onUpdateProgress) {
        // @ts-ignore
        window.electronAPI.onUpdateProgress((progress) => {
            setDownloadProgress(progress);
        });
    }
  }, []);

  const checkForUpdates = async () => {
      setUpdateStatus('checking');
      try {
          // @ts-ignore
          const result = await window.electronAPI.checkForUpdates();
          if (result.hasUpdate) {
              setUpdateInfo(result);
              setUpdateStatus('available');
          } else {
              setUpdateStatus('idle');
              toast({
                  title: "Up to date",
                  description: "You are using the latest version.",
              });
          }
      } catch (error) {
          setUpdateStatus('error');
          console.error(error);
      }
  };

  const startDownload = async () => {
      if (!updateInfo?.downloadUrl) return;
      setUpdateStatus('downloading');
      setDownloadProgress(0);
      try {
          // @ts-ignore
          await window.electronAPI.downloadUpdate(updateInfo.downloadUrl);
          setUpdateStatus('ready');
      } catch (error) {
          setUpdateStatus('error');
          toast({
              title: "Download Failed",
              description: "Could not download update.",
              variant: "destructive"
          });
      }
  };

  const loadSettings = async () => {
    try {
      // @ts-ignore
      const config = await window.electronAPI.getConfig();
      if (config) {
        setSettings(prev => ({ ...prev, ...config }));
      }
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  };

  const updateSetting = async (key: keyof SettingsState, value: boolean) => {
    const newSettings = { ...settings, [key]: value };
    setSettings(newSettings);
    
    try {
      // @ts-ignore
      await window.electronAPI.saveConfig({ [key]: value });
    } catch (error) {
      console.error('Failed to save setting:', error);
      toast({
        title: "Error",
        description: "Failed to save setting",
        variant: "destructive"
      });
    }
  };

  const handlePasswordChangeClick = () => {
    if (!newPassword) {
      toast({
        title: "Error",
        description: "Password cannot be empty",
        variant: "destructive"
      });
      return;
    }
    
    if (newPassword !== confirmPassword) {
      toast({
        title: "Error",
        description: "Passwords do not match",
        variant: "destructive"
      });
      return;
    }

    setIsPasswordModalOpen(true);
  };

  const performPasswordUpdate = async () => {
    try {
      // Verify current password first
      const isValid = await window.electronAPI.verifyMasterPassword(currentPassword);
      
      if (!isValid) {
        toast({
          title: "Error",
          description: "Incorrect current password",
          variant: "destructive"
        });
        return;
      }

      // Check protection status and disable if active
      // @ts-ignore
      const protectionStatus = await window.electronAPI.getProtectionStatus();
      const wasProtected = protectionStatus.isProtected;

      if (wasProtected) {
          // @ts-ignore
          await window.electronAPI.disableProtection();
      }

      // @ts-ignore
      const result = await window.electronAPI.setMasterPassword(newPassword);

      // Re-enable protection if it was active
      if (wasProtected) {
          // @ts-ignore
          await window.electronAPI.enableProtection();
      }
      
      if (result.success && result.backupKey) {
          setBackupKey(result.backupKey);
          toast({
            title: "Success",
            description: "Master password updated successfully. Please save your new recovery key.",
          });
      } else {
          toast({
            title: "Success",
            description: "Master password updated successfully",
          });
      }
      
      setNewPassword('');
      setConfirmPassword('');
      setCurrentPassword('');
      setIsPasswordModalOpen(false);
    } catch (error) {
      console.error(error);
      toast({
        title: "Error",
        description: "Failed to update password",
        variant: "destructive"
      });
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-950 text-slate-100 p-8 space-y-8">
      
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white">Settings</h1>
        <p className="text-slate-400">Configure application preferences and security</p>
      </div>

      <div className="grid gap-8 w-full">

        
        {/* Security Settings */}
        <Card className="bg-slate-900 border-slate-800">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                <Key className="w-5 h-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-medium text-white">Security Settings</CardTitle>
                <CardDescription>Manage your master password and vault security</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 p-4 rounded-lg bg-slate-950/50 border border-slate-800/50">
              <div className="space-y-2">
                <Label htmlFor="new-password">New Master Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <Input 
                    id="new-password"
                    type="password" 
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="pl-10 bg-slate-900 border-slate-800 focus:border-blue-500"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <Input 
                    id="confirm-password"
                    type="password" 
                    placeholder="Confirm new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="pl-10 bg-slate-900 border-slate-800 focus:border-blue-500"
                  />
                </div>
              </div>
              <Button onClick={handlePasswordChangeClick} className="w-full bg-blue-600 hover:bg-blue-500">
                Update Master Password
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Update Settings */}
        <Card className="bg-slate-900 border-slate-800">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-medium text-white">Updates</CardTitle>
                <CardDescription>Check for application updates</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="text-base text-slate-200">Auto-Update</Label>
                <p className="text-sm text-slate-500">Automatically download and install updates</p>
              </div>
              <Switch 
                checked={settings.autoUpdate}
                onCheckedChange={(c) => updateSetting('autoUpdate', c)}
              />
            </div>
            
            <div className="bg-slate-950/50 rounded-lg p-4 border border-slate-800/50">
                <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-slate-300">Current Version</span>
                    <span className="text-sm font-mono text-slate-400">v{updateInfo?.currentVersion || '1.0.0'}</span>
                </div>
                
                {updateStatus === 'available' && (
                    <div className="mt-4 space-y-4">
                        <div className="bg-blue-500/10 border border-blue-500/20 rounded p-3">
                            <p className="text-sm font-bold text-blue-400 mb-1">New Version Available: v{updateInfo.version}</p>
                            <p className="text-xs text-slate-400">{updateInfo.notes}</p>
                        </div>
                        <Button onClick={startDownload} className="w-full bg-blue-600 hover:bg-blue-500">
                            <Download className="mr-2 h-4 w-4" />
                            Download & Install
                        </Button>
                    </div>
                )}

                {updateStatus === 'downloading' && (
                    <div className="mt-4 space-y-2">
                        <div className="flex justify-between text-xs text-slate-400">
                            <span>Downloading update...</span>
                            <span>{downloadProgress}%</span>
                        </div>
                        <Progress value={downloadProgress} className="h-2" />
                    </div>
                )}

                {updateStatus === 'ready' && (
                    <div className="mt-4">
                        <Button className="w-full bg-green-600 hover:bg-green-500" disabled>
                            Update Ready to Install
                        </Button>
                        <p className="text-xs text-center text-slate-500 mt-2">Installer will launch shortly...</p>
                    </div>
                )}

                {updateStatus === 'idle' || updateStatus === 'checking' || updateStatus === 'error' ? (
                    <Button 
                        variant="outline" 
                        onClick={checkForUpdates} 
                        disabled={updateStatus === 'checking'}
                        className="w-full mt-2 border-slate-700 hover:bg-slate-800"
                    >
                        {updateStatus === 'checking' ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
                        {updateStatus === 'checking' ? 'Checking...' : 'Check for Updates'}
                    </Button>
                ) : null}
            </div>
          </CardContent>
        </Card>

        {/* General Settings */}
        <Appearance />

        <History />

        <Card className="bg-slate-900 border-slate-800">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-slate-800 text-slate-400">
                <SettingsIcon className="w-5 h-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-medium text-white">General Settings</CardTitle>
                <CardDescription>Application behavior and startup options</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="text-base text-slate-200">Start with Windows</Label>
                <p className="text-sm text-slate-500">Launch application automatically when you sign in</p>
              </div>
              <Switch 
                checked={settings.startWithWindows}
                onCheckedChange={(c) => updateSetting('startWithWindows', c)}
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="text-base text-slate-200">Minimize to Tray</Label>
                <p className="text-sm text-slate-500">Keep running in the background when window is closed</p>
              </div>
              <Switch 
                checked={settings.minimizeToTray}
                onCheckedChange={(c) => updateSetting('minimizeToTray', c)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Protection Settings */}
        <Card className="bg-slate-900 border-slate-800">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-medium text-white">Protection Settings</CardTitle>
                <CardDescription>Configure real-time security features</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="text-base text-slate-200">Auto-Enable Protection</Label>
                <p className="text-sm text-slate-500">Start protection engine automatically</p>
              </div>
              <Switch 
                checked={settings.autoEnableProtection}
                onCheckedChange={(c) => updateSetting('autoEnableProtection', c)}
              />
            </div>
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                    <Label className="text-base text-slate-200">Anti-Screenshot Protection</Label>
                    {!settings.isPro && <Lock className="w-3 h-3 text-amber-500" />}
                </div>
                <p className="text-sm text-slate-500">Prevent screen capture and recording</p>
              </div>
              {settings.isPro ? (
                  <Switch 
                    checked={settings.antiScreenshot}
                    onCheckedChange={(c) => updateSetting('antiScreenshot', c)}
                  />
              ) : (
                  <div className="flex items-center gap-2">
                      <span className="text-xs text-amber-500 font-medium">PRO ONLY</span>
                      <Switch disabled checked={false} />
                  </div>
              )}
            </div>

            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                    <Label className="text-base text-slate-200">Auto-Check Vault</Label>
                    {!settings.isPro && <Lock className="w-3 h-3 text-amber-500" />}
                </div>
                <p className="text-sm text-slate-500">Check passwords against data breaches (k-anonymity)</p>
              </div>
              {settings.isPro ? (
                  <Switch 
                    checked={settings.autoCheckVault}
                    onCheckedChange={(c) => updateSetting('autoCheckVault', c)}
                  />
              ) : (
                  <div className="flex items-center gap-2">
                      <span className="text-xs text-amber-500 font-medium">PRO ONLY</span>
                      <Switch disabled checked={false} />
                  </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Notifications */}
        <Card className="bg-slate-900 border-slate-800">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
                <Bell className="w-5 h-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-medium text-white">Notifications</CardTitle>
                <CardDescription>Customize how you receive alerts</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Monitor className="w-4 h-4 text-slate-500" />
                <div className="space-y-0.5">
                  <Label className="text-base text-slate-200">Desktop Notifications</Label>
                  <p className="text-sm text-slate-500">Show alerts on your desktop</p>
                </div>
              </div>
              <Switch 
                checked={settings.desktopNotifications}
                onCheckedChange={(c) => updateSetting('desktopNotifications', c)}
              />
            </div>
          </CardContent>
        </Card>

        {/* About */}
        <Card className="bg-slate-900 border-slate-800">
          <CardHeader>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-slate-800 text-slate-400">
                <Info className="w-5 h-5" />
              </div>
              <div>
                <CardTitle className="text-lg font-medium text-white">About</CardTitle>
                <CardDescription>Version information</CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex justify-between items-center p-4 rounded-lg bg-slate-950/50 border border-slate-800/50">
              <div>
                <p className="font-medium text-white">SecurePass360</p>
                <p className="text-xs text-slate-500">Version 2.0.9</p>
              </div>
            </div>
          </CardContent>
        </Card>

      </div>

      {/* Password Confirmation Modal */}
      <AlertDialog open={isPasswordModalOpen} onOpenChange={setIsPasswordModalOpen}>
        <AlertDialogContent className="bg-slate-900 border-slate-800 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Password Change</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              Please enter your <strong>current</strong> master password to confirm this change.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
              <Label htmlFor="current-password" className="mb-2 block">Current Password</Label>
              <Input 
                id="current-password"
                type="password" 
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="bg-slate-950 border-slate-800"
                autoFocus
              />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-transparent border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white">Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => {
                e.preventDefault(); // Prevent auto-close
                performPasswordUpdate();
            }} className="bg-blue-600 hover:bg-blue-700">
              Confirm Update
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Recovery Key Modal */}
      <AlertDialog open={!!backupKey} onOpenChange={() => setBackupKey(null)}>
        <AlertDialogContent className="bg-slate-900 border-slate-800 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-green-500" />
                Recovery Key
            </AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              Your vault is now encrypted with a new key. Please save this recovery key in a safe place. It is the <strong>ONLY</strong> way to recover your vault if you lose your password.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="p-4 bg-slate-950 rounded-lg border border-slate-800 font-mono text-sm break-all text-green-400 select-all">
              {backupKey}
          </div>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => {
                navigator.clipboard.writeText(backupKey || '');
                toast({ title: "Copied to clipboard" });
                setBackupKey(null);
            }} className="bg-green-600 hover:bg-green-700">
              Copy & Close
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
