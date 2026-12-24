import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Lock, Key, ArrowLeft } from 'lucide-react';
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
        <div className="auth-shell h-screen flex items-center justify-center p-6 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
          <Card className="w-full max-w-md bg-slate-900/50 border-slate-800 backdrop-blur-xl">
            <CardHeader className="text-center">
              <div className="mx-auto w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mb-4">
                <Key className="w-8 h-8 text-red-500" />
              </div>
              <CardTitle className="text-2xl font-bold text-white">Recover Vault</CardTitle>
              <CardDescription className="text-slate-400">
                Enter your recovery key to reset access.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleRecovery} className="space-y-4">
                <div className="space-y-2">
                  <div className="relative">
                    <Key className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                    <Input
                      type="text"
                      placeholder="Enter Recovery Key"
                      className="pl-9 bg-slate-950 border-slate-800 text-white font-mono"
                      value={backupKey}
                      onChange={(e) => setBackupKey(e.target.value)}
                      autoFocus
                    />
                  </div>
                </div>
                
                <Button 
                  type="submit"
                  className="w-full bg-red-600 hover:bg-red-700 text-white"
                  disabled={isLoading || !backupKey}
                >
                  {isLoading ? "Recovering..." : "Recover Vault"}
                </Button>
                <Button 
                    variant="ghost" 
                    className="w-full text-slate-400 hover:text-white"
                    onClick={() => setIsRecovery(false)}
                >
                    <ArrowLeft className="w-4 h-4 mr-2" /> Back to Login
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      );
  }

  return (
    <div className="auth-shell h-screen flex items-center justify-center p-6 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950">
      <Card className="w-full max-w-md bg-slate-900/50 border-slate-800 backdrop-blur-xl">
        <CardHeader className="text-center">
          <div className="mx-auto w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center mb-4">
            <Lock className="w-8 h-8 text-emerald-500" />
          </div>
          <CardTitle className="text-2xl font-bold text-white">Unlock Vault</CardTitle>
          <CardDescription className="text-slate-400">
            Enter your master password to access your data.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <Input
                  type="password"
                  placeholder="Master Password"
                  className="pl-9 bg-slate-950 border-slate-800 text-white"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoFocus
                />
              </div>
            </div>
            
            <Button 
              type="submit"
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={isLoading || !password}
            >
              {isLoading ? "Unlocking..." : "Unlock Vault"}
            </Button>
            <div className="text-center">
                <Button 
                    variant="link" 
                    className="text-xs text-slate-500 hover:text-slate-400"
                    onClick={() => setIsRecovery(true)}
                    type="button"
                >
                    Forgot Password?
                </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
