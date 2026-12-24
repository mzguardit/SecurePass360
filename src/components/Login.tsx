import { useState } from 'react';
import { ArrowLeft, Unlock } from 'lucide-react';
import { AuthScreen, Btn, field } from '@/components/kit';
import { useToast } from '@/components/ui/use-toast';

export default function Login({ onLogin }: { onLogin: () => void }) {
  const [password, setPassword] = useState('');
  const [backupKey, setBackupKey] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  const { toast } = useToast();

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!password) return;

    setIsLoading(true);
    try {
      // @ts-ignore
      const success = await window.electronAPI.unlockVault(password);
      if (success) {
        onLogin();
      } else {
        toast({
          title: "Access Denied",
          description: "Incorrect master password.",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.error(error);
      toast({
        title: "Error",
        description: "An error occurred while unlocking the vault.",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRecovery = async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      if (!backupKey) return;

      setIsLoading(true);
      try {
          // @ts-ignore
          const result = await window.electronAPI.recoverVault(backupKey);
          if (result.success) {
              toast({ title: "Vault Recovered", description: "Please set a new master password immediately." });
              onLogin();
          } else {
              toast({ title: "Recovery Failed", description: "Invalid recovery key.", variant: "destructive" });
          }
      } catch (error) {
          console.error(error);
          toast({ title: "Error", description: "Recovery failed.", variant: "destructive" });
      } finally {
          setIsLoading(false);
      }
  };

  if (isRecovery) {
    return (
      <AuthScreen title="Recover your vault" text="Use the recovery key you saved when you created your master password.">
        <form onSubmit={handleRecovery} className="space-y-4">
          <label className="block text-[13px] font-medium text-slate-300">Recovery key<input autoFocus className={`${field} mt-1.5 h-12 font-mono`} value={backupKey} onChange={(e) => setBackupKey(e.target.value)} /></label>
          <Btn primary type="submit" className="h-12 w-full text-[15px]" disabled={isLoading || !backupKey}>{isLoading ? 'Recovering…' : 'Recover vault'}</Btn>
          <button type="button" className="flex w-full items-center justify-center gap-2 text-[13px] text-slate-400 hover:text-white" onClick={() => setIsRecovery(false)}><ArrowLeft className="h-4 w-4" />Back to unlock</button>
        </form>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Welcome back" text="Your vault is locked and encrypted on this computer.">
      <form onSubmit={handleLogin} className="space-y-4">
        <label className="block text-[13px] font-medium text-slate-300">Master password<input autoFocus type="password" className={`${field} mt-1.5 h-12`} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <Btn primary type="submit" className="h-12 w-full text-[15px]" disabled={isLoading || !password}><Unlock className="h-[18px] w-[18px]" />{isLoading ? 'Unlocking…' : 'Unlock'}</Btn>
        <button type="button" className="block w-full text-center text-[13px] text-slate-400 hover:text-white" onClick={() => setIsRecovery(true)}>Forgot your password?</button>
      </form>
    </AuthScreen>
  );
}
