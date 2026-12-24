import { useEffect, useState } from 'react';
import { Shield, AlertTriangle, CheckCircle2, Key, Lock, Plus, Import, RefreshCw, FileText, CreditCard, MapPin, Search, BarChart3, Mail, User, Globe, Copy } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, AreaChart, Area, Legend } from 'recharts';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/use-toast";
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

export default function Dashboard({ onNavigate }: { onNavigate: (tab: string, action?: 'add') => void }) {
  const [protectionStatus, setProtectionStatus] = useState<any>(null);
  const [vaultStats, setVaultStats] = useState<any>({ total: 0, leaked: 0, weak: 0, strong: 0, medium: 0, logins: 0, cards: 0, addresses: 0, notes: 0 });
  const [loading, setLoading] = useState(true);
  const [isPro, setIsPro] = useState(false);
  const [showUpgradeDialog, setShowUpgradeDialog] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [scanHistory, setScanHistory] = useState<any[]>([]);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      const [protection, passwords, config] = await Promise.all([
        window.electronAPI.getProtectionStatus(),
        // @ts-ignore
        window.electronAPI.getAllPasswords(),
        // @ts-ignore
        window.electronAPI.getConfig()
      ]);
      setProtectionStatus(protection);
      if (config && config.isPro) setIsPro(true);
      if (config && config.scanHistory) setScanHistory(config.scanHistory);
      
      let leaked = 0, weak = 0, medium = 0, strong = 0;
      let logins = 0, cards = 0, addresses = 0, notes = 0;

      passwords.forEach((p: any) => {
          const type = p.type || 'login';
          if (type === 'login') {
              logins++;
              
              if (p.isLeaked) {
                  leaked++;
                  return; // Don't count as weak/medium/strong if leaked
              }

              const pass = p.password || '';
              let score = 0;
              if (pass.length >= 8) score += 1;
              if (/[A-Z]/.test(pass)) score += 1;
              if (/[0-9]/.test(pass)) score += 1;
              if (/[^A-Za-z0-9]/.test(pass)) score += 1;

              if (score < 2) weak++;
              else if (score < 4) medium++;
              else strong++;
          } else if (type === 'card') cards++;
          else if (type === 'address') addresses++;
          else if (type === 'note') notes++;
      });

      setVaultStats({
        total: passwords.length,
        leaked, weak, medium, strong,
        logins, cards, addresses, notes
      });
      setLoading(false);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center h-full">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
    </div>;
  }

  const isProtected = protectionStatus?.isProtected;
  const securityScore = vaultStats.logins > 0 
    ? Math.round(((vaultStats.strong * 100) + (vaultStats.medium * 60) + (vaultStats.weak * 30)) / vaultStats.logins)
    : 100;

  const strengthData = [
    { name: 'Leaked', value: vaultStats.leaked, color: '#ef4444' },
    { name: 'Weak', value: vaultStats.weak, color: '#f97316' },
    { name: 'Medium', value: vaultStats.medium, color: '#eab308' },
    { name: 'Strong', value: vaultStats.strong, color: '#10b981' },
  ];

  // Prepare data for Breach Intelligence Graph
  const breachHistoryData = (scanHistory.length > 0 ? scanHistory : (vaultStats.leaked > 0 ? Array.from({ length: 7 }).map((_, i) => ({
      date: new Date(Date.now() - (6 - i) * 86400000).getTime(),
      leakedPasswords: 0,
      leakedEmails: 0,
      leakedUsernames: 0,
      leakedDomains: 0
  })) : [])).slice(-14).map((item: any) => ({
      date: new Date(item.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      passwords: item.leakedPasswords || 0,
      emails: item.leakedEmails || 0,
      usernames: item.leakedUsernames || 0,
      domains: item.leakedDomains || 0,
      vaultLeaks: vaultStats.leaked
  }));

  return (
    <div className="space-y-6 p-6 animate-in fade-in duration-500 h-full overflow-y-auto">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-white">Dashboard</h2>
          <p className="text-slate-400 mt-1">Overview of your digital security</p>
        </div>
        <Button onClick={() => onNavigate('vault', 'add')} className="bg-blue-600 hover:bg-blue-700">
          <Plus className="w-4 h-4 mr-2" /> Add Item
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="bg-slate-900 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-400">Security Score</CardTitle>
            <Shield className={`h-4 w-4 ${securityScore >= 80 ? 'text-green-500' : securityScore >= 50 ? 'text-yellow-500' : 'text-red-500'}`} />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${securityScore >= 80 ? 'text-green-500' : securityScore >= 50 ? 'text-yellow-500' : 'text-red-500'}`}>
              {securityScore}/100
            </div>
            <p className="text-xs text-slate-500 mt-1">Based on password strength & leaks</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-900 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-400">Total Items</CardTitle>
            <Key className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-white">{vaultStats.total}</div>
            <div className="flex gap-2 mt-1">
                <span className="text-xs text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">{vaultStats.logins} Logins</span>
                <span className="text-xs text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">{vaultStats.cards} Cards</span>
            </div>
          </CardContent>
        </Card>
        <Card className="bg-slate-900 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-400">Compromised</CardTitle>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-500">{vaultStats.leaked}</div>
            <p className="text-xs text-slate-500 mt-1">Accounts found in data breaches</p>
          </CardContent>
        </Card>
        <Card className="bg-slate-900 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-slate-400">Protection Status</CardTitle>
            {isProtected ? <CheckCircle2 className="h-4 w-4 text-green-500" /> : <AlertTriangle className="h-4 w-4 text-yellow-500" />}
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${isProtected ? 'text-green-500' : 'text-yellow-500'}`}>
              {isProtected ? 'Active' : 'Inactive'}
            </div>
            <p className="text-xs text-slate-500 mt-1">Real-time browser protection</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
          {/* Password Strength Analysis */}
          <Card className="bg-slate-900 border-slate-800 col-span-2 lg:col-span-1">
              <CardHeader>
                  <CardTitle className="text-lg font-medium text-white">Password Strength Analysis</CardTitle>
              </CardHeader>
              <CardContent>
                  <div className="h-[300px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={strengthData} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                              <XAxis type="number" stroke="#64748b" fontSize={12} />
                              <YAxis dataKey="name" type="category" stroke="#64748b" fontSize={12} width={60} />
                              <Tooltip 
                                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', color: '#fff' }}
                                  cursor={{ fill: '#1e293b', opacity: 0.4 }}
                              />
                              <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={32}>
                                  {strengthData.map((entry, index) => (
                                      <Cell key={`cell-${index}`} fill={entry.color} />
                                  ))}
                              </Bar>
                          </BarChart>
                      </ResponsiveContainer>
                  </div>
              </CardContent>
          </Card>

          {/* Breach Intelligence Trends */}
          <Card className="bg-slate-900 border-slate-800 col-span-2 lg:col-span-1">
              <CardHeader>
                  <CardTitle className="text-lg font-medium text-white flex items-center gap-2">
                      <BarChart3 className="h-5 w-5 text-blue-500" />
                      Breach Intelligence Trends
                  </CardTitle>
                  <CardDescription>Detected leaks over time by category</CardDescription>
              </CardHeader>
              <CardContent>
                  <div className="h-[300px] w-full">
                      {breachHistoryData.length > 0 ? (
                          <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={breachHistoryData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                  <XAxis dataKey="date" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                                  <YAxis stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} />
                                  <Tooltip 
                                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', color: '#fff' }}
                                      itemStyle={{ fontSize: '12px' }}
                                      cursor={{ fill: '#1e293b', opacity: 0.4 }}
                                  />
                                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                                  <Bar dataKey="passwords" name="Passwords" stackId="a" fill="#ef4444" radius={[0, 0, 0, 0]} />
                                  <Bar dataKey="emails" name="Emails" stackId="a" fill="#3b82f6" radius={[0, 0, 0, 0]} />
                                  <Bar dataKey="usernames" name="Usernames" stackId="a" fill="#a855f7" radius={[0, 0, 0, 0]} />
                                  <Bar dataKey="domains" name="Domains" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                                  <Bar dataKey="vaultLeaks" name="Vault Leaks" stackId="a" fill="#6366f1" radius={[4, 4, 0, 0]} />
                              </BarChart>
                          </ResponsiveContainer>
                      ) : (
                          <div className="h-full flex flex-col items-center justify-center text-slate-500 border border-dashed border-slate-800 rounded-lg bg-slate-950/30">
                              <BarChart3 className="h-10 w-10 mb-2 opacity-20" />
                              <p>No breach history available yet.</p>
                              <Button variant="link" onClick={() => onNavigate('breach-scan')} className="text-blue-500 h-auto p-0 mt-1">
                                  Run a scan
                              </Button>
                          </div>
                      )}
                  </div>
              </CardContent>
          </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
          <div className="col-span-2 md:col-span-1">
              <Card className="bg-slate-900 border-slate-800 h-full">
                  <CardHeader>
                      <CardTitle className="text-lg font-medium text-white">Quick Actions</CardTitle>
                  </CardHeader>
                  <CardContent className="grid grid-cols-2 gap-4">
                      <Button 
                          variant="outline" 
                          className="h-24 flex flex-col items-center justify-center gap-2 bg-slate-950 border-slate-800 hover:bg-slate-800 hover:text-white transition-all"
                          onClick={() => onNavigate('vault', 'add')}
                      >
                          <Plus className="w-6 h-6 text-blue-500" />
                          <span>Add Password</span>
                      </Button>
                      <Button 
                          variant="outline" 
                          className="h-24 flex flex-col items-center justify-center gap-2 bg-slate-950 border-slate-800 hover:bg-slate-800 hover:text-white transition-all"
                          onClick={() => onNavigate('breach-scan')}
                      >
                          <Search className="w-6 h-6 text-purple-500" />
                          <span>Check Breaches</span>
                      </Button>
                      <Button 
                          variant="outline" 
                          className="h-24 flex flex-col items-center justify-center gap-2 bg-slate-950 border-slate-800 hover:bg-slate-800 hover:text-white transition-all"
                          onClick={() => setShowGenerator(true)}
                      >
                          <RefreshCw className="w-6 h-6 text-green-500" />
                          <span>Generator</span>
                      </Button>
                      <Button 
                          variant="outline" 
                          className="h-24 flex flex-col items-center justify-center gap-2 bg-slate-950 border-slate-800 hover:bg-slate-800 hover:text-white transition-all"
                          onClick={() => onNavigate('import')}
                      >
                          <Import className="w-6 h-6 text-indigo-500" />
                          <span>Import CSV</span>
                      </Button>
                  </CardContent>
              </Card>
          </div>

          <div className="col-span-2 md:col-span-1">
              <Card className="bg-slate-900 border-slate-800 h-full">
                  <CardHeader>
                      <CardTitle className="text-lg font-medium text-white">Vault Summary</CardTitle>
                  </CardHeader>
                  <CardContent>
                      <div className="space-y-4">
                          <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-slate-300">
                                  <div className="p-1.5 bg-blue-500/10 rounded text-blue-400"><Key className="w-3 h-3" /></div>
                                  <span className="text-sm">Logins</span>
                              </div>
                              <span className="font-mono text-white">{vaultStats.logins}</span>
                          </div>
                          <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-slate-300">
                                  <div className="p-1.5 bg-purple-500/10 rounded text-purple-400"><CreditCard className="w-3 h-3" /></div>
                                  <span className="text-sm">Cards</span>
                              </div>
                              <span className="font-mono text-white">{vaultStats.cards}</span>
                          </div>
                          <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-slate-300">
                                  <div className="p-1.5 bg-green-500/10 rounded text-green-400"><MapPin className="w-3 h-3" /></div>
                                  <span className="text-sm">Addresses</span>
                              </div>
                              <span className="font-mono text-white">{vaultStats.addresses}</span>
                          </div>
                          <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 text-slate-300">
                                  <div className="p-1.5 bg-yellow-500/10 rounded text-yellow-400"><FileText className="w-3 h-3" /></div>
                                  <span className="text-sm">Notes</span>
                              </div>
                              <span className="font-mono text-white">{vaultStats.notes}</span>
                          </div>
                      </div>
                  </CardContent>
              </Card>
          </div>
      </div>

      <AlertDialog open={showUpgradeDialog} onOpenChange={setShowUpgradeDialog}>
        <AlertDialogContent className="bg-slate-900 border-slate-800 text-white">
          <AlertDialogHeader>
            <AlertDialogTitle>Upgrade to Pro</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              You have reached the limit of 100 items for the free version. Upgrade to Pro for unlimited storage and advanced features.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="bg-slate-800 text-white hover:bg-slate-700 border-slate-700">Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-blue-600 hover:bg-blue-700" onClick={() => {
                // @ts-ignore
                window.electronAPI.openExternal('https://mzguard.com/pricing');
            }}>Upgrade Now</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PasswordGeneratorDialog open={showGenerator} onOpenChange={setShowGenerator} />
    </div>
  );
}

function PasswordGeneratorDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
    const [password, setPassword] = useState('');
    const [length, setLength] = useState(16);
    const [useSpecial, setUseSpecial] = useState(true);
    const [useNumbers, setUseNumbers] = useState(true);
    const [useCaps, setUseCaps] = useState(true);
    const { toast } = useToast();

    const generate = () => {
        const lower = 'abcdefghijklmnopqrstuvwxyz';
        const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const nums = '0123456789';
        const special = '!@#$%^&*()_+-=[]{}|;:,.<>?';
        
        let chars = lower;
        if (useCaps) chars += upper;
        if (useNumbers) chars += nums;
        if (useSpecial) chars += special;
        
        if (!chars) chars = lower;

        let newPass = '';
        for (let i = 0; i < length; i++) {
            newPass += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        setPassword(newPass);
    };

    useEffect(() => {
        if (open) generate();
    }, [open, length, useSpecial, useNumbers, useCaps]);

    const copyToClipboard = () => {
        navigator.clipboard.writeText(password);
        toast({ title: "Copied", description: "Password copied to clipboard" });
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="bg-slate-900 border-slate-800 text-white sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Password Generator</DialogTitle>
                    <DialogDescription>Generate a strong, secure password.</DialogDescription>
                </DialogHeader>
                <div className="space-y-6 py-4">
                    <div className="p-4 bg-slate-950 rounded-lg border border-slate-800 flex items-center justify-between break-all">
                        <span className="font-mono text-lg text-blue-400">{password}</span>
                        <Button size="icon" variant="ghost" onClick={generate} className="hover:bg-slate-800 hover:text-white"><RefreshCw className="h-4 w-4" /></Button>
                    </div>
                    
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <Label>Length: {length}</Label>
                            <input 
                                type="range" 
                                min="8" 
                                max="64" 
                                value={length} 
                                onChange={(e) => setLength(parseInt(e.target.value))}
                                className="w-1/2 accent-blue-500 h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer"
                            />
                        </div>
                        
                        <div className="flex items-center justify-between">
                            <Label>Uppercase (A-Z)</Label>
                            <Switch checked={useCaps} onCheckedChange={setUseCaps} />
                        </div>
                        <div className="flex items-center justify-between">
                            <Label>Numbers (0-9)</Label>
                            <Switch checked={useNumbers} onCheckedChange={setUseNumbers} />
                        </div>
                        <div className="flex items-center justify-between">
                            <Label>Special Characters (!@#)</Label>
                            <Switch checked={useSpecial} onCheckedChange={setUseSpecial} />
                        </div>
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)} className="border-slate-700 hover:bg-slate-800 text-slate-300">Close</Button>
                    <Button onClick={copyToClipboard} className="bg-blue-600 hover:bg-blue-700 text-white">
                        <Copy className="w-4 h-4 mr-2" /> Copy Password
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
