import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FileText, Upload, CheckCircle, AlertCircle, ArrowRight, Lock, ShieldCheck, Cloud, Download, RefreshCw, Link, Calendar, Clock, History, Folder, HardDrive } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Progress } from '@/components/ui/progress';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function ImportManagement() {
  const { toast } = useToast();
  const [isImporting, setIsImporting] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [vaultStatus, setVaultStatus] = useState<{isLocked: boolean, hasMasterPassword: boolean} | null>(null);
  const [backupStatus, setBackupStatus] = useState<{path: string, schedule: string, history: any[], lastBackup: string | null}>({path: '', schedule: 'off', history: [], lastBackup: null});
  
  // Master Password Setup State
  const [showMasterPasswordModal, setShowMasterPasswordModal] = useState(false);
  const [newMasterPassword, setNewMasterPassword] = useState('');
  const [confirmMasterPassword, setConfirmMasterPassword] = useState('');
  const [backupKey, setBackupKey] = useState<string | null>(null);
  const [isPro, setIsPro] = useState(false);
  const [passwordCount, setPasswordCount] = useState(0);

  useEffect(() => {
    checkVaultStatus();
    checkBackupStatus();
    checkProStatus();

    // Listen for backup completion
    // @ts-ignore
    if (window.electronAPI.onBackupComplete) {
        // @ts-ignore
        window.electronAPI.onBackupComplete((data) => {
            if (data.success) {
                toast({
                    title: "Backup Successful",
                    description: `Backup saved to: ${data.path}`,
                    className: "bg-green-500/10 border-green-500/20 text-green-400"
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

  const checkProStatus = async () => {
    try {
      // @ts-ignore
      const config = await window.electronAPI.getConfig();
      if (config && config.isPro) setIsPro(true);
      
      // @ts-ignore
      const passwords = await window.electronAPI.getAllPasswords();
      if (passwords) setPasswordCount(passwords.length);
    } catch (e) {
      console.error("Failed to check pro status", e);
    }
  };

  const handleCsvImport = async () => {
    if (!isPro && passwordCount >= 100) {
        toast({
            title: "Limit Reached",
            description: "Free version is limited to 100 items. Please upgrade to Pro to import items.",
            variant: "destructive"
        });
        return;
    }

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
        if (!config.isPro && result.count > 100) {
             toast({
                title: "Import Successful (Limit Reached)",
                description: `Imported ${result.count} passwords. Free version manages first 100. Upgrade to Pro to unlock all.`,
                className: "bg-amber-500/10 border-amber-500/20 text-amber-400"
             });
        } else {
            toast({
              title: "Import Successful",
              description: `Successfully imported ${result.count} passwords to your vault.`,
              className: "bg-green-500/10 border-green-500/20 text-green-400"
            });
        }
        
        checkVaultStatus();
        checkProStatus();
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
          description: `Vault backup saved to: ${result.path}`,
          className: "bg-green-500/10 border-green-500/20 text-green-400"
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
    if (!isPro && passwordCount >= 100) {
        toast({
            title: "Limit Reached",
            description: "Free version is limited to 100 items. Please upgrade to Pro to merge backups.",
            variant: "destructive"
        });
        return;
    }
    try {
      // @ts-ignore
      const result = await window.electronAPI.mergeBackup({ path, password });
      
      if (result.success) {
        toast({
          title: "Merge Successful",
          description: `Successfully merged ${result.count} passwords from backup.`,
          className: "bg-green-500/10 border-green-500/20 text-green-400"
        });
        checkVaultStatus();
        checkProStatus();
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
          description: "Your vault has been restored from backup. Please restart the application.",
          className: "bg-green-500/10 border-green-500/20 text-green-400"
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

  return (
    <div className="space-y-6 h-full flex flex-col overflow-y-auto p-1">
      <div>
        <h2 className="text-3xl font-bold mb-2 text-white">Data Management</h2>
        <p className="text-slate-400">Import, export, and backup your secure vault</p>
      </div>

      {/* Vault Status Card */}
      <Card className="bg-slate-900/40 border-slate-800/60 backdrop-blur-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-500" />
            Vault Status
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-sm font-medium text-white">
                Container Status: <span className="text-emerald-400">Protected</span>
              </p>
              <p className="text-xs text-slate-400">
                Your data is encrypted using <span className="text-slate-300 font-mono">AES-256-GCM</span> encryption.
              </p>
            </div>
            <div className="flex items-center gap-2">
               {vaultStatus?.hasMasterPassword ? (
                 <span className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-xs border border-emerald-500/20 flex items-center gap-1">
                   <Lock className="w-3 h-3" /> Master Password Set
                 </span>
               ) : (
                 <span className="px-3 py-1 rounded-full bg-yellow-500/10 text-yellow-400 text-xs border border-yellow-500/20 flex items-center gap-1">
                   <AlertCircle className="w-3 h-3" /> No Master Password
                 </span>
               )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        {/* CSV Import Card */}
        <Card className="bg-slate-900/40 border-slate-800/60 backdrop-blur-xl overflow-hidden relative group">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-500/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
          
          <CardHeader>
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center mb-4 text-blue-400">
              <FileText className="w-6 h-6" />
            </div>
            <CardTitle className="text-xl">CSV File Import</CardTitle>
            <CardDescription>Import passwords from a standard CSV file</CardDescription>
          </CardHeader>
          
          <CardContent className="space-y-6">
            <div 
              className={cn(
                "border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer",
                dragActive 
                  ? "border-blue-500 bg-blue-500/5" 
                  : "border-slate-700 hover:border-slate-600 hover:bg-slate-800/30"
              )}
              onClick={handleCsvImport}
              onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleCsvImport(); // In a real app we'd handle the file object directly
              }}
            >
              <div className="flex flex-col items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center">
                  <Upload className="w-6 h-6 text-slate-400" />
                </div>
                <div className="space-y-1">
                  <p className="font-medium text-slate-200">Click to select file</p>
                  <p className="text-xs text-slate-500">or drag and drop CSV here</p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">Supported Formats</p>
              <div className="grid grid-cols-2 gap-2">
                {['Google Chrome', 'Firefox', 'LastPass', '1Password'].map((browser) => (
                  <div key={browser} className="flex items-center gap-2 p-2 rounded-lg bg-slate-950/50 border border-slate-800/50">
                    <CheckCircle className="w-3 h-3 text-emerald-500" />
                    <span className="text-xs text-slate-300">{browser}</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Backup & Restore Card */}
        <Card className="bg-slate-900/40 border-slate-800/60 backdrop-blur-xl overflow-hidden relative group">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-teal-500/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
          
          <CardHeader>
            <div className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center mb-4 text-emerald-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <CardTitle className="text-xl">Backup & Restore</CardTitle>
            <CardDescription>Securely backup your encrypted vault</CardDescription>
          </CardHeader>
          
          <CardContent className="space-y-6">
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-slate-950/50 border border-slate-800/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400">
                      <Download className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Manual Export</p>
                      <p className="text-xs text-slate-400">Save encrypted vault file</p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={handleExportBackup}>
                    Export
                  </Button>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-slate-950/50 border border-slate-800/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
                      <RefreshCw className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Restore Backup</p>
                      <p className="text-xs text-slate-400">Restore from file</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => handleMergeBackup()} className="text-xs" title="Add data from backup to current vault">
                        Merge
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleRestoreBackup()} className="text-xs" title="Overwrite vault with backup">
                        Restore
                      </Button>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-lg bg-slate-950/50 border border-slate-800/50 space-y-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-orange-500/10 text-orange-400">
                      <HardDrive className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">Local Backup Scheduler</p>
                      <p className="text-xs text-slate-400">
                        {backupStatus.lastBackup 
                              ? `Last backup: ${new Date(backupStatus.lastBackup).toLocaleDateString()} ${new Date(backupStatus.lastBackup).toLocaleTimeString()}` 
                              : "No backups yet"}
                      </p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={handlePerformBackup}>
                      Backup Now
                  </Button>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-800/50">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                            <Folder className="w-3 h-3" />
                            <span className="truncate max-w-[150px]" title={backupStatus.path}>{backupStatus.path || 'Default Folder'}</span>
                        </div>
                        <Button variant="ghost" size="sm" className="h-6 text-[10px]" onClick={handleSetBackupPath}>
                            Change Folder
                        </Button>
                    </div>

                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                            <Clock className="w-3 h-3" />
                            <span>Auto-Backup Schedule</span>
                        </div>
                        <Select value={backupStatus.schedule} onValueChange={handleScheduleChange}>
                            <SelectTrigger className="w-[100px] h-7 text-xs bg-slate-900 border-slate-800">
                                <SelectValue placeholder="Select" />
                            </SelectTrigger>
                            <SelectContent className="bg-slate-900 border-slate-800">
                                <SelectItem value="off">Off</SelectItem>
                                <SelectItem value="daily">Daily</SelectItem>
                                <SelectItem value="weekly">Weekly</SelectItem>
                                <SelectItem value="monthly">Monthly</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {backupStatus.history && backupStatus.history.length > 0 && (
                        <div className="space-y-2 pt-2">
                            <div className="flex items-center gap-2 text-xs text-slate-400">
                                <History className="w-3 h-3" />
                                <span>Recent Backups</span>
                            </div>
                            <div className="space-y-1 max-h-32 overflow-y-auto pr-1 custom-scrollbar">
                                {backupStatus.history.map((backup: any) => (
                                    <div key={backup.name} className="flex items-center justify-between p-2 rounded bg-slate-900/50 text-xs">
                                        <div className="flex items-center gap-2">
                                            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                            <span className="text-slate-300">{new Date(backup.date).toLocaleDateString()}</span>
                                        </div>
                                        <span className="text-slate-500">{(backup.size / 1024).toFixed(1)} KB</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Instructions Card */}
      <Card className="bg-slate-900/40 border-slate-800/60 backdrop-blur-xl">
        <CardHeader>
          <CardTitle className="text-lg">Import Instructions</CardTitle>
          <CardDescription>How to prepare your data for import</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            <div className="flex gap-4">
              <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center shrink-0 text-sm font-bold text-slate-400">1</div>
              <div className="space-y-1">
                <h4 className="font-medium text-slate-200">Export your passwords</h4>
                <p className="text-sm text-slate-400">Open your current password manager or browser and look for the "Export" option in settings.</p>
              </div>
            </div>
            <div className="flex gap-4">
              <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center shrink-0 text-sm font-bold text-slate-400">2</div>
              <div className="space-y-1">
                <h4 className="font-medium text-slate-200">Select CSV format</h4>
                <p className="text-sm text-slate-400">Ensure you choose "CSV" as the file format. We automatically detect the column structure.</p>
              </div>
            </div>
            <div className="flex gap-4">
              <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center shrink-0 text-sm font-bold text-slate-400">3</div>
              <div className="space-y-1">
                <h4 className="font-medium text-slate-200">Import to Vault</h4>
                <p className="text-sm text-slate-400">Upload the file here. We'll encrypt and store your passwords locally.</p>
              </div>
            </div>
            
            <div className="mt-6 p-4 rounded-lg bg-yellow-500/10 border border-yellow-500/20 flex gap-3">
              <AlertCircle className="w-5 h-5 text-yellow-500 shrink-0" />
              <p className="text-sm text-yellow-200/80">
                <span className="font-medium text-yellow-500">Security Note:</span> Delete the unencrypted CSV file from your computer immediately after importing to ensure your passwords remain secure.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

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
    </div>
  );
}
