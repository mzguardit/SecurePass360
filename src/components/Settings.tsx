import { useState, useEffect } from 'react';
import { History as HistoryIcon, Info, KeyRound, Palette, Puzzle, RefreshCw, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import Appearance, { AutoLock, Extension } from '@/components/Appearance';
import { Logo } from '@/components/Logo';
import { Btn, Hero, Page, Panel, SettingRow, field } from '@/components/kit';
import History from '@/components/History';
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

const SECTIONS = [
  { id: 'security', label: 'Security', icon: KeyRound }, { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'extension', label: 'Extension', icon: Puzzle }, { id: 'history', label: 'Vault history', icon: HistoryIcon },
  { id: 'general', label: 'General', icon: SlidersHorizontal }, { id: 'about', label: 'About', icon: Info },
];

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

  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'available' | 'error'>('idle');
  const [updateInfo, setUpdateInfo] = useState<any>(null);
  const [section, setSection] = useState('security');

  useEffect(() => {
    loadSettings();
    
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
          toast({ title: 'Could not check for updates', variant: 'destructive' });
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

  const toggle = (key: keyof SettingsState, title: string, text: string) => (
    <SettingRow title={title} text={text}><Switch aria-label={title} checked={!!settings[key]} onCheckedChange={(on) => updateSetting(key, on)} /></SettingRow>
  );

  return (
    <Page title="Settings" text="Security, appearance and how the app behaves">
      <div className="flex items-start gap-6">
        <nav aria-label="Settings sections" className="sticky top-0 w-44 shrink-0 space-y-1 xl:w-52">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setSection(id)} className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-left text-sm font-medium transition-colors ${section === id ? 'nav-active' : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'}`}>
              <Icon className="h-[18px] w-[18px]" />{label}
            </button>
          ))}
        </nav>
        <div className="min-w-0 flex-1 space-y-5">
          {section === 'security' && (
            <>
              <Panel title="Master password" text="It unlocks your vault and encrypts everything in it.">
                <div className="grid gap-4 lg:grid-cols-2">
                  <label className="text-[13px] font-medium text-slate-300">New password<input type="password" className={`${field} mt-1.5`} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></label>
                  <label className="text-[13px] font-medium text-slate-300">Repeat it<input type="password" className={`${field} mt-1.5`} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></label>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-[13px] text-slate-400">You will get a new recovery key to keep.</p>
                  <Btn primary disabled={!newPassword || !confirmPassword} onClick={handlePasswordChangeClick}>Change password</Btn>
                </div>
              </Panel>
              <Panel title="Protection">
                <AutoLock />
                {toggle('antiScreenshot', 'Block screenshots', 'Hides this window from screen capture and recording')}
                {toggle('autoCheckVault', 'Daily breach scan', 'Checks your passwords once a day after you unlock')}
                {toggle('autoEnableProtection', 'Lock browser files at startup', 'Turns browser protection on when the app starts')}
              </Panel>
            </>
          )}
          {section === 'appearance' && <Appearance />}
          {section === 'extension' && <Extension />}
          {section === 'history' && <History />}
          {section === 'general' && (
            <Panel title="General">
              {toggle('startWithWindows', 'Start with Windows', 'Opens the app when you sign in')}
              {toggle('minimizeToTray', 'Keep running in the tray', 'Closing the window leaves the app available to the extension')}
              {toggle('desktopNotifications', 'Desktop notifications', 'Shows security alerts on your desktop')}
              {toggle('autoUpdate', 'Check for updates', 'Installing is always up to you')}
            </Panel>
          )}
          {section === 'about' && (
            <Hero className="p-8">
              <Logo className="h-16 w-16" />
              <h3 className="display mt-5 text-[27px] font-semibold text-white">SecurePass360</h3>
              <p className="mt-1 text-[15px] text-slate-300">Version {updateInfo?.currentVersion || '2.0.9'}. Free for noncommercial use.</p>
              {updateStatus === 'available' && <p className="mt-4 text-sm text-white">Version {updateInfo?.version} is available. {updateInfo?.notes}</p>}
              <div className="mt-6 flex flex-wrap gap-2">
                {updateStatus === 'available' ? <Btn primary onClick={() => window.electronAPI.openExternal('https://mzguard.com')}>Get the update</Btn>
                  : <Btn primary disabled={updateStatus === 'checking'} onClick={checkForUpdates}><RefreshCw className={`h-4 w-4 ${updateStatus === 'checking' ? 'animate-spin' : ''}`} />{updateStatus === 'checking' ? 'Checking…' : 'Check for updates'}</Btn>}
                <Btn onClick={() => window.electronAPI.openExternal('https://mzguard.com')}>mzguard.com</Btn>
              </div>
            </Hero>
          )}
        </div>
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
    </Page>
  );
}
