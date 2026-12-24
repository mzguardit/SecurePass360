import { useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { FileSpreadsheet, FolderOpen, HardDrive, RefreshCw, RotateCcw, Merge, Save, ShieldCheck, AlertTriangle } from 'lucide-react';
import { Btn, Hero, Page, Panel, SettingRow, field } from '@/components/kit';
import { ago } from '@/lib/vault';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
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
export default function ImportManagement() {
  const { toast } = useToast();
  const [isImporting, setIsImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [, setVaultStatus] = useState<{isLocked: boolean, hasMasterPassword: boolean} | null>(null);
  const [backupStatus, setBackupStatus] = useState<{path: string, schedule: string, history: any[], lastBackup: string | null}>({path: '', schedule: 'off', history: [], lastBackup: null});
  
  // Master Password Setup State
  const [showMasterPasswordModal, setShowMasterPasswordModal] = useState(false);
  const [newMasterPassword, setNewMasterPassword] = useState('');
  const [confirmMasterPassword, setConfirmMasterPassword] = useState('');
  const [backupKey, setBackupKey] = useState<string | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);

  useEffect(() => {
    checkVaultStatus();
    checkBackupStatus();

    // Listen for backup completion
    // @ts-ignore
    if (window.electronAPI.onBackupComplete) {
        // @ts-ignore
        window.electronAPI.onBackupComplete((data) => {
            if (data.success) {
                toast({
                    title: "Backup Successful",
                    description: `Backup saved to: ${data.path}`
                });
                checkBackupStatus();
            } else {
                toast({
                    title: "Backup Failed",
                    description: data.error,
                    variant: "destructive"
                });
            }
        });
    }
  }, []);

  const checkVaultStatus = async () => {
    try {
      // @ts-ignore
      const status = await window.electronAPI.getVaultStatus();
      setVaultStatus(status);
    } catch (e) {
      console.error("Failed to get vault status", e);
    }
  };

  const checkBackupStatus = async () => {
    try {
      // @ts-ignore
      if (window.electronAPI.getBackupStatus) {
        // @ts-ignore
        const status = await window.electronAPI.getBackupStatus();
        setBackupStatus(status);
      }
    } catch (e) {
      console.error("Failed to get Backup status", e);
    }
  };

  const handleCsvImport = async () => {

    try {
      // @ts-ignore
      const filePath = await window.electronAPI.selectImportFile();
      if (!filePath) return;

      setIsImporting(true);
      // @ts-ignore
      const result = await window.electronAPI.importCsvFile(filePath);
      
      // @ts-ignore
      const config = await window.electronAPI.getConfig();

      if (result.success) {
        toast({ title: 'Import complete', description: `${result.count} passwords added to your vault. Now delete the CSV file: it is not encrypted.` });

        checkVaultStatus();
        // Check if Master Password is set
        if (!config.masterPasswordHash) {
            setShowMasterPasswordModal(true);
        }

      } else {
        throw new Error(result.error);
      }
    } catch (error: any) {
      toast({
        title: "Import Failed",
        description: error.message || "Could not parse the CSV file.",
        variant: "destructive"
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      // @ts-ignore
      const result = await window.electronAPI.exportBackup();
      if (result.success) {
        toast({
          title: "Backup Created",
          description: `Vault backup saved to: ${result.path}`
        });
        return result.path;
      } else if (!result.canceled) {
        throw new Error(result.error);
      }
    } catch (error: any) {
      toast({
        title: "Backup Failed",
        description: error.message,
        variant: "destructive"
      });
      throw error;
    }
  };

  // State for Backup Password Modal
  const [showBackupPasswordModal, setShowBackupPasswordModal] = useState(false);
  const [backupPassword, setBackupPassword] = useState('');
  const [pendingBackupPath, setPendingBackupPath] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<'merge' | 'restore' | null>(null);

  const handleMergeBackup = async (path?: string, password?: string) => {
    try {
      // @ts-ignore
      const result = await window.electronAPI.mergeBackup({ path, password });
      
      if (result.success) {
        toast({
          title: "Merge Successful",
          description: `Successfully merged ${result.count} passwords from backup.`
        });
        checkVaultStatus();
        setBackupPassword(''); // Clear password
        setPendingAction(null);
      } else if (result.error === 'PASSWORD_MISMATCH') {
          // Show Password Prompt
          setPendingBackupPath(result.path || path); // Store path to retry
          setPendingAction('merge');
          setShowBackupPasswordModal(true);
      } else if (!result.canceled) {
        throw new Error(result.error);
      }
    } catch (error: any) {
      toast({
        title: "Merge Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  };

  const handleRetryBackupAction = () => {
      if (pendingBackupPath && backupPassword && pendingAction) {
          if (pendingAction === 'merge') {
              handleMergeBackup(pendingBackupPath, backupPassword);
          } else if (pendingAction === 'restore') {
              handleRestoreBackup(pendingBackupPath, backupPassword);
          }
          setShowBackupPasswordModal(false);
      }
  };

  const handleRestoreBackup = async (path?: string, password?: string) => {
    try {
      // @ts-ignore
      const result = await window.electronAPI.restoreBackup({ path, password });
      if (result.success) {
        toast({
          title: "Restore Successful",
          description: "Your vault has been restored from backup. Please restart the application."
        });
        setBackupPassword('');
        setPendingAction(null);
      } else if (result.error === 'PASSWORD_MISMATCH') {
          // Show Password Prompt
          setPendingBackupPath(result.path || path);
          setPendingAction('restore');
          setShowBackupPasswordModal(true);
      } else if (!result.canceled) {
        throw new Error(result.error);
      }
    } catch (error: any) {
      toast({
        title: "Restore Failed",
        description: error.message,
        variant: "destructive"
      });
    }
  };



  const handleSetBackupPath = async () => {
      try {
          // @ts-ignore
          const newPath = await window.electronAPI.setBackupPath();
          if (newPath) {
              checkBackupStatus();
              toast({
                  title: "Backup Location Updated",
                  description: `Backups will be saved to: ${newPath}`,
              });
          }
      } catch (e) {
          console.error(e);
      }
  };

  const handlePerformBackup = async () => {
      try {
          // @ts-ignore
          await window.electronAPI.performBackup();
          // Toast handled by event listener
      } catch (e) {
          console.error(e);
      }
  };

  const handleScheduleChange = async (value: string) => {
      try {
          // @ts-ignore
          await window.electronAPI.setBackupSchedule(value);
          checkBackupStatus();
          toast({
              title: "Schedule Updated",
              description: `Backup schedule set to: ${value}`,
          });
      } catch (e) {
          console.error(e);
      }
  };

  const handleSetMasterPassword = async () => {
      if (!newMasterPassword) {
          toast({ title: "Error", description: "Password cannot be empty", variant: "destructive" });
          return;
      }
      if (newMasterPassword !== confirmMasterPassword) {
          toast({ title: "Error", description: "Passwords do not match", variant: "destructive" });
          return;
      }

      try {
          // @ts-ignore
          const result = await window.electronAPI.setMasterPassword(newMasterPassword);
          
          if (result.success && result.backupKey) {
              setBackupKey(result.backupKey);
              toast({
                  title: "Success",
                  description: "Master Password set successfully. Your vault is now encrypted.",
              });
          } else {
              toast({
                  title: "Success",
                  description: "Master Password set successfully.",
              });
          }
          
          setShowMasterPasswordModal(false);
          checkVaultStatus();
      } catch (e) {
          toast({ title: "Error", description: "Failed to set password", variant: "destructive" });
      }
  };

  const history: any[] = backupStatus.history || [];

  return (
    <Page title="Import & Backup" text="Bring passwords in, and keep a safe copy of your vault">
      <Hero className="p-8">
        <div className="flex flex-wrap items-center gap-8">
          <span className="flex h-[92px] w-[92px] shrink-0 items-center justify-center rounded-[24px] bg-blue-500/20 text-blue-400"><HardDrive className="h-11 w-11" strokeWidth={1.6} /></span>
          <div className="min-w-[280px] flex-1">
            <h3 className="display text-[25px] font-semibold leading-tight text-white">{backupStatus.lastBackup ? `Last backup: ${ago(backupStatus.lastBackup).toLowerCase()}` : 'You have no backup yet'}</h3>
            <p className="mt-2 max-w-[460px] text-[15px] leading-relaxed text-slate-300">Backups are encrypted with your master password. Keep one on another drive in case this computer fails.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Btn primary onClick={handlePerformBackup}><Save className="h-4 w-4" />Back up now</Btn>
              <Btn onClick={() => handleExportBackup().catch(() => {})}><FolderOpen className="h-4 w-4" />Save a copy elsewhere</Btn>
            </div>
          </div>
        </div>
      </Hero>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Import from a browser or password manager" text="Export a CSV file there, then choose it here.">
          <button onClick={handleCsvImport} disabled={isImporting}
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }} onDragLeave={() => setDragActive(false)}
            onDrop={(e) => { e.preventDefault(); setDragActive(false); handleCsvImport(); }}
            className={cn('flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-9 transition-colors', dragActive ? 'border-blue-500 bg-blue-500/10' : 'border-slate-700 hover:border-slate-500 hover:bg-slate-800/30')}>
            {isImporting ? <RefreshCw className="h-9 w-9 animate-spin text-blue-400" /> : <FileSpreadsheet className="h-9 w-9 text-blue-400" strokeWidth={1.6} />}
            <span className="mt-1 text-[15px] font-medium text-white">{isImporting ? 'Importing…' : 'Choose a CSV file'}</span>
            <span className="text-[13px] text-slate-400">Chrome, Edge, Firefox, LastPass, 1Password</span>
          </button>
          <p className="mt-4 flex gap-2.5 text-[13px] leading-relaxed text-slate-300"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />A CSV file is readable by anyone. Delete it as soon as the import is done.</p>
        </Panel>

        <Panel title="Automatic backup">
          <SettingRow title="How often" text="Runs while the app is open">
            <select aria-label="Backup schedule" className={cn(field, 'w-32')} value={backupStatus.schedule || 'off'} onChange={(e) => handleScheduleChange(e.target.value)}>
              {['off', 'daily', 'weekly', 'monthly'].map((v) => <option key={v} value={v}>{v[0].toUpperCase() + v.slice(1)}</option>)}
            </select>
          </SettingRow>
          <SettingRow title="Folder" text={<span className="block max-w-[260px] truncate" title={backupStatus.path}>{backupStatus.path || 'Default folder'}</span>}>
            <Btn onClick={handleSetBackupPath}>Change</Btn>
          </SettingRow>
          {history.length > 0 && (
            <div className="border-t border-slate-800 pt-4">
              <p className="mb-2 text-sm font-medium text-slate-100">Recent copies</p>
              <ul className="max-h-36 space-y-0.5 overflow-y-auto">
                {history.map((b) => (
                  <li key={b.name} className="flex items-center gap-2.5 py-1 text-[13px]"><ShieldCheck className="h-4 w-4 text-emerald-400" /><span className="flex-1 text-slate-200">{new Date(b.date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</span><span className="tabular-nums text-slate-500">{(b.size / 1024).toFixed(0)} KB</span></li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Recover from a backup file">
        <SettingRow title="Merge into this vault" text="Adds what is missing and keeps everything you have now."><Btn onClick={() => handleMergeBackup()}><Merge className="h-4 w-4" />Merge</Btn></SettingRow>
        <SettingRow title="Replace this vault" text={confirmRestore ? 'Your current items will be replaced. A copy stays in the vault history.' : 'Goes back to exactly what the backup contains.'}>
          {confirmRestore ? <span className="flex gap-2"><Btn danger onClick={() => { setConfirmRestore(false); handleRestoreBackup(); }}>Choose file and replace</Btn><Btn onClick={() => setConfirmRestore(false)}>Cancel</Btn></span>
            : <Btn onClick={() => setConfirmRestore(true)}><RotateCcw className="h-4 w-4" />Replace</Btn>}
        </SettingRow>
      </Panel>

      <AlertDialog open={showMasterPasswordModal} onOpenChange={setShowMasterPasswordModal}>
        <AlertDialogContent className="bg-slate-900 border-slate-800 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Set Master Password</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              To secure your imported passwords, you must set a Master Password. This password will be required to access your vault.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-4">
              <div className="space-y-2">
                  <label className="text-sm font-medium">Master Password</label>
                  <Input 
                      type="password" 
                      value={newMasterPassword}
                      onChange={(e) => setNewMasterPassword(e.target.value)}
                      className="bg-slate-950 border-slate-800"
                  />
              </div>
              <div className="space-y-2">
                  <label className="text-sm font-medium">Confirm Password</label>
                  <Input 
                      type="password" 
                      value={confirmMasterPassword}
                      onChange={(e) => setConfirmMasterPassword(e.target.value)}
                      className="bg-slate-950 border-slate-800"
                  />
              </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogAction onClick={handleSetMasterPassword} className="bg-blue-600 hover:bg-blue-700">
              Set Password & Secure Vault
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
              Your vault is now encrypted. Please save this recovery key in a safe place. It is the <strong>ONLY</strong> way to recover your vault if you lose your password.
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

      {/* Backup Password Modal */}
      <AlertDialog open={showBackupPasswordModal} onOpenChange={setShowBackupPasswordModal}>
        <AlertDialogContent className="bg-slate-900 border-slate-800 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Backup Password Required</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              The password for this backup file is different from your current vault password. Please enter the password used when this backup was created.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-4 py-4">
              <div className="space-y-2">
                  <label className="text-sm font-medium">Backup Password</label>
                  <Input 
                      type="password" 
                      value={backupPassword}
                      onChange={(e) => setBackupPassword(e.target.value)}
                      className="bg-slate-950 border-slate-800"
                      placeholder="Enter password..."
                  />
              </div>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
                setShowBackupPasswordModal(false);
                setBackupPassword('');
                setPendingBackupPath(null);
                setPendingAction(null);
            }}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleRetryBackupAction} className="bg-blue-600 hover:bg-blue-700">
              {pendingAction === 'merge' ? 'Decrypt & Merge' : 'Decrypt & Restore'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}
