import { useState } from 'react';
import { Copy } from 'lucide-react';
import { AuthScreen, Btn, field } from '@/components/kit';
import { useToast } from '@/components/ui/use-toast';

export default function Onboarding({ onComplete }: { onComplete: () => void }) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [backupKey, setBackupKey] = useState<string | null>(null);
  const { toast } = useToast();

  const handleSetPassword = async () => {
    if (password.length < 8) {
      toast({
        title: "Password too weak",
        description: "Password must be at least 8 characters long.",
        variant: "destructive"
      });
      return;
    }

    if (password !== confirmPassword) {
      toast({
        title: "Passwords do not match",
        description: "Please ensure both passwords match.",
        variant: "destructive"
      });
      return;
    }

    setIsLoading(true);
    try {
      // @ts-ignore
      const result = await window.electronAPI.setMasterPassword(password);
      
      if (result.success && result.backupKey) {
          setBackupKey(result.backupKey);
          toast({
            title: "Vault Secured",
            description: "Please save your recovery key safely.",
          });
      } else {
          // Fallback
          onComplete();
      }
    } catch (error) {
      console.error(error);
      toast({
        title: "Error",
        description: "Failed to set master password.",
        variant: "destructive"
      });
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = () => {
      if (backupKey) {
          navigator.clipboard.writeText(backupKey);
          toast({ title: "Copied to clipboard" });
      }
  };

  if (backupKey) {
    return (
      <AuthScreen title="Save your recovery key" text="It is the only way back in if you forget your master password. Keep it on paper or on another device.">
        <p className="select-all break-all rounded-xl border border-slate-700 bg-slate-950 p-4 font-mono text-[15px] leading-relaxed text-emerald-300">{backupKey}</p>
        <Btn className="mt-4 h-11 w-full" onClick={copyToClipboard}><Copy className="h-4 w-4" />Copy</Btn>
        <Btn primary className="mt-2 h-12 w-full text-[15px]" onClick={onComplete}>I have saved it</Btn>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Create your master password" text="One password protects all the others. Make it long and use it nowhere else.">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); handleSetPassword(); }}>
        <label className="block text-[13px] font-medium text-slate-300">Master password<input autoFocus type="password" className={`${field} mt-1.5 h-12`} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <label className="block text-[13px] font-medium text-slate-300">Repeat it<input type="password" className={`${field} mt-1.5 h-12`} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></label>
        <Btn primary type="submit" className="h-12 w-full text-[15px]" disabled={isLoading || !password || !confirmPassword}>{isLoading ? 'Encrypting…' : 'Create vault'}</Btn>
        <p className="text-center text-[13px] text-slate-400">At least 8 characters.</p>
      </form>
    </AuthScreen>
  );
}
