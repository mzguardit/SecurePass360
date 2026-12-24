import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Shield, Lock, CheckCircle2, Key, Copy } from 'lucide-react';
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
        <div className="auth-shell h-screen flex items-center justify-center p-6 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
          <Card className="w-full max-w-md bg-slate-900/50 border-slate-800 backdrop-blur-xl">
            <CardHeader className="text-center">
              <div className="mx-auto w-16 h-16 bg-green-500/10 rounded-full flex items-center justify-center mb-4">
                <Key className="w-8 h-8 text-green-500" />
              </div>
              <CardTitle className="text-2xl font-bold text-white">Recovery Key</CardTitle>
              <CardDescription className="text-slate-400">
                Save this key in a safe place. It is the ONLY way to recover your vault if you lose your password.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="p-4 bg-slate-950 rounded-lg border border-slate-800 break-all font-mono text-center text-lg text-green-400">
                  {backupKey}
              </div>
              <Button variant="outline" className="w-full border-slate-700 text-slate-300 hover:bg-slate-800" onClick={copyToClipboard}>
                  <Copy className="w-4 h-4 mr-2" /> Copy to Clipboard
              </Button>
            </CardContent>
            <CardFooter>
                <Button className="w-full bg-green-600 hover:bg-green-700 text-white" onClick={onComplete}>
                    I have saved my key
                </Button>
            </CardFooter>
          </Card>
        </div>
      );
  }

  return (
    <div className="auth-shell h-screen flex items-center justify-center p-6 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <Card className="w-full max-w-md bg-slate-900/50 border-slate-800 backdrop-blur-xl">
        <CardHeader className="text-center">
          <div className="mx-auto w-16 h-16 bg-blue-500/10 rounded-full flex items-center justify-center mb-4">
            <Shield className="w-8 h-8 text-blue-500" />
          </div>
          <CardTitle className="text-2xl font-bold text-white">Welcome to SecurePass360</CardTitle>
          <CardDescription className="text-slate-400">
            Let's secure your vault with a master password.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-300">Master Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
              <Input
                type="password"
                placeholder="Enter a strong password"
                className="pl-9 bg-slate-950 border-slate-800 text-white"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-300">Confirm Password</label>
            <div className="relative">
              <CheckCircle2 className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
              <Input
                type="password"
                placeholder="Confirm your password"
                className="pl-9 bg-slate-950 border-slate-800 text-white"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>
          
          <div className="pt-4">
            <Button 
              className="w-full bg-blue-600 hover:bg-blue-700 text-white"
              onClick={handleSetPassword}
              disabled={isLoading || !password || !confirmPassword}
            >
              {isLoading ? "Securing Vault..." : "Create Master Password"}
            </Button>
            <p className="text-xs text-center text-slate-500 mt-4">
              Important: If you lose this password, your data cannot be recovered without the backup key.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
