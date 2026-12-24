import { useState, useEffect } from 'react';
import { Shield, AlertTriangle, CheckCircle2, Lock, Activity, Mail, User, Globe, Key, ExternalLink, Download, RefreshCw, Database, Zap, CreditCard, Info, Copy, Check, Clock, List, LayoutGrid, Eye, EyeOff, Plus, Trash2, BarChart3 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type SearchType = 'email' | 'username' | 'domain';

interface BreachResult {
    status: 'safe' | 'breached';
    count: number;
    breaches: any[];
    searchType: SearchType;
    searchValue: string;
    riskScore?: number;
    affectedPasswords?: string[];
}

interface MonitoredItem {
    id: string;
    type: SearchType;
    value: string;
    lastCheck: number;
    status: 'safe' | 'breached' | 'pending';
    breachCount: number;
}

interface ScanHistoryItem {
    date: number;
    leakedPasswords: number;
    leakedEmails: number;
    leakedUsernames: number;
    leakedDomains: number;
}

// Helper function to generate secure password
function generateSecurePassword(length = 20): string {
    const lowercase = 'abcdefghjkmnpqrstuvwxyz';
    const uppercase = 'ABCDEFGHJKMNPQRSTUVWXYZ';
    const numbers = '23456789';
    const symbols = '!@#$%^&*-_=+';
    const all = lowercase + uppercase + numbers + symbols;
    
    let password = '';
    password += lowercase[Math.floor(Math.random() * lowercase.length)];
    password += uppercase[Math.floor(Math.random() * uppercase.length)];
    password += numbers[Math.floor(Math.random() * numbers.length)];
    password += symbols[Math.floor(Math.random() * symbols.length)];
    
    for (let i = password.length; i < length; i++) {
        password += all[Math.floor(Math.random() * all.length)];
    }
    
    return password.split('').sort(() => Math.random() - 0.5).join('');
}

// Component for each account card in sanitize wizard
function SanitizeAccountCard({ account, isPro: _isPro }: { account: any; isPro: boolean }) {
    const [newPassword, setNewPassword] = useState('');
    const [copied, setCopied] = useState(false);
    const [done, setDone] = useState(false);

    const handleGeneratePassword = () => {
        const pwd = generateSecurePassword();
        setNewPassword(pwd);
        setCopied(false);
    };

    const handleCopyPassword = () => {
        navigator.clipboard.writeText(newPassword);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const getPasswordChangeUrl = (url: string) => {
        try {
            const hostname = new URL(url).hostname;
            // Common password change patterns
            if (hostname.includes('google')) return 'https://myaccount.google.com/security';
            if (hostname.includes('facebook')) return 'https://www.facebook.com/settings?tab=security';
            if (hostname.includes('twitter') || hostname.includes('x.com')) return 'https://twitter.com/settings/password';
            if (hostname.includes('instagram')) return 'https://www.instagram.com/accounts/password/change/';
            if (hostname.includes('linkedin')) return 'https://www.linkedin.com/psettings/change-password';
            if (hostname.includes('microsoft')) return 'https://account.microsoft.com/security';
            if (hostname.includes('apple')) return 'https://appleid.apple.com/';
            if (hostname.includes('amazon')) return 'https://www.amazon.com/ap/cnep';
            if (hostname.includes('netflix')) return 'https://www.netflix.com/password';
            if (hostname.includes('spotify')) return 'https://www.spotify.com/account/change-password/';
            
            // Default: try common patterns
            return `${url}/settings/security`;
        } catch {
            return url;
        }
    };

    return (
        <Card className={`border transition-all ${done ? 'bg-green-950/20 border-green-900/50' : 'bg-slate-800/50 border-slate-700'}`}>
            <CardContent className="p-5">
                <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                            <Globe className="h-5 w-5 text-slate-400" />
                            <span className="font-bold text-white text-lg">
                                {account.url ? new URL(account.url).hostname : account.username || 'Unknown Site'}
                            </span>
                            {done && <Check className="h-5 w-5 text-green-400" />}
                        </div>
                        <div className="text-sm text-slate-400">
                            <span className="font-semibold">Username:</span> {account.username || 'N/A'}
                        </div>
                        {account.email && (
                            <div className="text-sm text-slate-400">
                                <span className="font-semibold">Email:</span> {account.email}
                            </div>
                        )}
                    </div>
                    <div className="flex items-center gap-1 px-2 py-0.5 bg-red-500/20 border border-red-500/50 rounded-full">
                        <AlertTriangle className="h-3 w-3 text-red-400" />
                        <span className="text-[10px] font-bold text-red-400">LEAKED</span>
                    </div>
                </div>

                {newPassword && (
                    <div className="mb-4 p-3 bg-blue-950/30 border border-blue-900/50 rounded-lg">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold text-blue-300">NEW SECURE PASSWORD</span>
                            <span className="text-xs text-slate-400">{newPassword.length} characters</span>
                        </div>
                        <div className="font-mono text-sm bg-slate-950/50 p-2 rounded border border-slate-700 text-green-400 break-all">
                            {newPassword}
                        </div>
                    </div>
                )}

                <div className="flex flex-wrap gap-2">
                    <Button
                        size="sm"
                        onClick={handleGeneratePassword}
                        className="bg-blue-600 hover:bg-blue-700 flex-1 min-w-[140px]"
                        disabled={done}
                    >
                        <Key className="h-4 w-4 mr-1.5" />
                        {newPassword ? 'Regenerate' : 'Generate Password'}
                    </Button>

                    {newPassword && (
                        <>
                            <Button
                                size="sm"
                                onClick={handleCopyPassword}
                                variant="outline"
                                className="border-blue-500 text-blue-400 hover:bg-blue-950 flex-1 min-w-[100px]"
                                disabled={done}
                            >
                                {copied ? <Check className="h-4 w-4 mr-1.5" /> : <Copy className="h-4 w-4 mr-1.5" />}
                                {copied ? 'Copied!' : 'Copy'}
                            </Button>

                            <Button
                                size="sm"
                                onClick={() => window.open(getPasswordChangeUrl(account.url), '_blank')}
                                variant="outline"
                                className="border-purple-500 text-purple-400 hover:bg-purple-950 flex-1 min-w-[140px]"
                                disabled={done}
                            >
                                <ExternalLink className="h-4 w-4 mr-1.5" />
                                Change Password
                            </Button>

                            <Button
                                size="sm"
                                onClick={async () => {
                                    setDone(true);
                                    // Update password in vault - backend will handle isLeaked flag reset
                                    await window.electronAPI.updatePassword(account.id, {
                                        password: newPassword
                                    });
                                }}
                                className={`${done ? 'bg-green-600' : 'bg-slate-600 hover:bg-slate-700'} flex-1 min-w-[100px]`}
                                disabled={done}
                            >
                                <CheckCircle2 className="h-4 w-4 mr-1.5" />
                                {done ? 'Done!' : 'Mark Done'}
                            </Button>
                        </>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

function VaultBreachItem({ account, isPro }: { account: any; isPro: boolean }) {
    const [showPassword, setShowPassword] = useState(false);

    return (
        <div className="bg-slate-950/50 border border-red-900/30 rounded-lg p-3 hover:border-red-800/50 transition-all">
            <div className="flex items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                        <Globe className="h-3.5 w-3.5 text-slate-400 flex-shrink-0" />
                        <span className="font-semibold text-white truncate text-sm">
                            {account.url ? new URL(account.url).hostname : 'Unknown Site'}
                        </span>
                        <span className="px-1.5 py-0.5 bg-red-500/20 text-red-400 text-[10px] rounded-full font-bold flex-shrink-0">
                            LEAKED
                        </span>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-1.5 text-xs text-slate-400 truncate">
                            <User className="h-3 w-3" />
                            <span className="truncate max-w-[150px]">{account.username || 'No username'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-2 text-xs text-red-400/80 font-mono bg-red-950/20 px-2 py-0.5 rounded border border-red-900/20">
                                <Key className="h-3 w-3" />
                                <span>••••••••</span>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 w-6 p-0 text-slate-400 hover:text-white hover:bg-slate-800"
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            </Button>
                        </div>
                    </div>
                </div>
                <div className="flex-shrink-0">
                    {isPro ? (
                        <Button 
                            size="sm" 
                            className="bg-blue-600 hover:bg-blue-700 text-white text-xs h-8 px-3 shadow-lg shadow-blue-900/20"
                            onClick={() => window.open(account.url || `https://${account.domain}`, '_blank')}
                        >
                            <ExternalLink className="mr-1.5 h-3 w-3" />
                            Fix Now
                        </Button>
                    ) : (
                        <div className="px-2 py-1 bg-slate-800 border border-slate-700 rounded text-[10px] text-slate-400 flex items-center gap-1">
                            <Lock className="h-3 w-3" />
                            PRO
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function BreachScan() {
    const { toast } = useToast();
    const [activeTab, setActiveTab] = useState<'search' | 'monitoring'>('search');
    const [searchType, setSearchType] = useState<SearchType>('email');
    const [searchValue, setSearchValue] = useState('');
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState<BreachResult | null>(null);
    const [error, setError] = useState('');
    const [bulkScan, setBulkScan] = useState(false);
    const [vaultResults, setVaultResults] = useState<any[]>([]);
    const [showVaultResults, setShowVaultResults] = useState(false);
    const [showSanitizeWizard, setShowSanitizeWizard] = useState(false);
    const [isPro, setIsPro] = useState(false);
    const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
    
    // Monitoring State
    const [monitoringList, setMonitoringList] = useState<MonitoredItem[]>([]);
    const [scanHistory, setScanHistory] = useState<ScanHistoryItem[]>([]);
    const [newItemType, setNewItemType] = useState<SearchType>('email');
    const [newItemValue, setNewItemValue] = useState('');

    useEffect(() => {
        const initData = async () => {
            try {
                // @ts-ignore
                const config = await window.electronAPI.getConfig();
                setIsPro(config?.isPro || false);
                
                if (config?.monitoringList) setMonitoringList(config.monitoringList);
                if (config?.scanHistory) setScanHistory(config.scanHistory);

                // Fetch vault stats silently
                // @ts-ignore
                const passwords = await window.electronAPI.getAllPasswords();
                const leakedAccounts = passwords.filter((p: any) => 
                    (p.type === 'login' || !p.type) && p.isLeaked
                );
                setVaultResults(leakedAccounts);
                
                // Check for monitoring updates (every 2 hours logic)
                checkMonitoringUpdates(config?.monitoringList || []);

            } catch (e) {
                console.error("Failed to init data", e);
                setIsPro(false);
            }
        };
        initData();
    }, []);

    // Periodic monitoring check
    useEffect(() => {
        const interval = setInterval(() => {
            if (monitoringList.length > 0) {
                checkMonitoringUpdates(monitoringList);
            }
        }, 30 * 60 * 1000); // Check every 30 mins
        return () => clearInterval(interval);
    }, [monitoringList]);

    const checkMonitoringUpdates = async (items: MonitoredItem[]) => {
        const TWO_HOURS = 2 * 60 * 60 * 1000;
        const now = Date.now();
        let updated = false;
        const newItems = [...items];

        for (let i = 0; i < newItems.length; i++) {
            const item = newItems[i];
            if (now - item.lastCheck > TWO_HOURS) {
                // Perform scan
                try {
                    const response = await fetch('https://mzguard.com/api/scan', {
                        method: 'POST',
                        headers: { 
                            'Content-Type': 'application/json', 
                            'X-Client-App': 'SecurePass360-Desktop',
                            'X-Is-Pro': isPro ? 'true' : 'false'
                        },
                        body: JSON.stringify({ searchType: item.type, searchValue: item.value })
                    });
                    const data = await response.json();
                    
                    if (data.status === 'breached' && data.count > item.breachCount) {
                        // New breach detected!
                        toast({
                            title: "🚨 New Breach Detected!",
                            description: `New breach found for ${item.value}. Check Monitoring tab.`,
                            variant: "destructive"
                        });
                        // Here we would trigger a system notification via Electron
                    }

                    newItems[i] = {
                        ...item,
                        lastCheck: now,
                        status: data.status,
                        breachCount: data.count || 0
                    };
                    updated = true;
                } catch (e) {
                    console.error(`Failed to monitor ${item.value}`, e);
                }
            }
        }

        if (updated) {
            setMonitoringList(newItems);
            saveMonitoringData(newItems, scanHistory);
        }
    };

    const saveMonitoringData = async (list: MonitoredItem[], history: ScanHistoryItem[]) => {
        try {
            // @ts-ignore
            await window.electronAPI.saveConfig({
                monitoringList: list,
                scanHistory: history
            });
        } catch (e) {
            console.error("Failed to save monitoring data", e);
        }
    };

    const handleAddToMonitor = async () => {
        if (!newItemValue) return;
        
        const newItem: MonitoredItem = {
            id: Date.now().toString(),
            type: newItemType,
            value: newItemValue,
            lastCheck: 0, // Force immediate check
            status: 'pending',
            breachCount: 0
        };

        const newList = [...monitoringList, newItem];
        setMonitoringList(newList);
        setNewItemValue('');
        
        await saveMonitoringData(newList, scanHistory);
        checkMonitoringUpdates(newList);
        
        toast({
            title: "Added to Monitoring",
            description: `${newItemValue} is now being monitored for breaches.`,
        });
    };

    const handleRemoveFromMonitor = async (id: string) => {
        const newList = monitoringList.filter(item => item.id !== id);
        setMonitoringList(newList);
        await saveMonitoringData(newList, scanHistory);
    };

    // Update history when a manual scan finds breaches
    useEffect(() => {
        if (result && result.status === 'breached') {
            const today = new Date().setHours(0,0,0,0);
            const newHistory = [...scanHistory];
            const existingEntryIndex = newHistory.findIndex(h => h.date === today);
            
            // Estimate leaked passwords/emails based on breach data classes
            const hasPassword = result.breaches.some(b => b.DataClasses?.includes('Passwords'));
            const hasEmail = result.searchType === 'email';
            const hasUsername = result.searchType === 'username';
            const hasDomain = result.searchType === 'domain';

            if (existingEntryIndex >= 0) {
                // Update existing
                // Only increment if this is a new search (simplified logic for demo)
                newHistory[existingEntryIndex].leakedPasswords += hasPassword ? result.count : 0;
                if (hasEmail) newHistory[existingEntryIndex].leakedEmails += 1;
                if (hasUsername) newHistory[existingEntryIndex].leakedUsernames += 1;
                if (hasDomain) newHistory[existingEntryIndex].leakedDomains += 1;
            } else {
                newHistory.push({
                    date: today,
                    leakedPasswords: hasPassword ? result.count : 0,
                    leakedEmails: hasEmail ? 1 : 0, // Count unique emails found
                    leakedUsernames: hasUsername ? 1 : 0,
                    leakedDomains: hasDomain ? 1 : 0
                });
                // Keep last 30 days
                if (newHistory.length > 30) newHistory.shift();
                setScanHistory(newHistory);
                saveMonitoringData(monitoringList, newHistory);
            }
        }
    }, [result]);

    // Clear input when changing search type
    useEffect(() => {
        setSearchValue('');
        setError('');
    }, [searchType]);

    const calculateRiskScore = (breaches: any[]) => {
        if (!breaches || breaches.length === 0) return 0;
        
        let score = 0;
        const currentYear = new Date().getFullYear();
        
        breaches.forEach(breach => {
            const breachYear = new Date(breach.BreachDate).getFullYear();
            const recency = currentYear - breachYear;
            
            // Recent breaches are more critical
            if (recency <= 1) score += 30;
            else if (recency <= 3) score += 20;
            else if (recency <= 5) score += 10;
            else score += 5;
            
            // Sensitive data types
            const sensitiveData = ['Passwords', 'Credit cards', 'Social security numbers', 'Bank account numbers'];
            if (breach.DataClasses?.some((dc: string) => sensitiveData.some(sd => dc.toLowerCase().includes(sd.toLowerCase())))) {
                score += 25;
            }
        });
        
        return Math.min(100, score);
    };

    const getSearchPlaceholder = () => {
        switch (searchType) {
            case 'email': return 'name@example.com';
            case 'username': return 'username123';
            case 'domain': return 'example.com';
        }
    };

    const getSearchIcon = () => {
        switch (searchType) {
            case 'email': return <Mail className="h-5 w-5" />;
            case 'username': return <User className="h-5 w-5" />;
            case 'domain': return <Globe className="h-5 w-5" />;
        }
    };

    const handleScan = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!searchValue) return;

        setLoading(true);
        setError('');
        setResult(null);

        try {
            // Real API Call with enhanced parameters
            const response = await fetch('https://mzguard.com/api/scan', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Client-App': 'SecurePass360-Desktop',
                    'X-Is-Pro': isPro ? 'true' : 'false'
                },
                body: JSON.stringify({ 
                    searchType,
                    searchValue,
                    includeDetails: true
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Scan failed');
            }
            
            const riskScore = calculateRiskScore(data.breaches || []);
            
            setResult({
                ...data,
                searchType,
                searchValue,
                riskScore
            });
        } catch (err: any) {
            setError(err.message || 'An error occurred during the scan. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleBulkScanFromVault = async () => {
        setBulkScan(true);
        setVaultResults([]);
        
        try {
            // @ts-ignore
            const passwords = await window.electronAPI.getAllPasswords();
            const leakedAccounts = passwords.filter((p: any) => 
                (p.type === 'login' || !p.type) && p.isLeaked
            );
            
            setVaultResults(leakedAccounts);
            setShowVaultResults(true);
            
            if (leakedAccounts.length === 0) {
                toast({
                    title: "Vault is Secure",
                    description: "No leaked passwords found in your vault.",
                });
            } else {
                toast({
                    title: `⚠️ ${leakedAccounts.length} Accounts Compromised!`,
                    description: "Immediate action required to secure your accounts.",
                    variant: "destructive"
                });
            }
        } catch (err) {
            toast({
                title: "Error",
                description: "Failed to scan vault. Please try again.",
                variant: "destructive"
            });
        } finally {
            setBulkScan(false);
        }
    };

    const handlePasswordChange = (_breachName: string) => {
        setShowSanitizeWizard(true);
    };

    const handleSanitizeIdentity = () => {
        if (!isPro) {
            toast({
                title: "PRO Feature Locked",
                description: "Upgrade to PRO for automated password sanitization wizard.",
                variant: "default"
            });
            return;
        }
        setShowSanitizeWizard(true);
    };

    const exportReport = () => {
        if (!result) return;
        
        const reportData = {
            timestamp: new Date().toISOString(),
            searchType: result.searchType,
            searchValue: result.searchValue,
            status: result.status,
            breachCount: result.count,
            riskScore: result.riskScore,
            breaches: result.breaches
        };
        
        const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `breach-report-${Date.now()}.json`;
        a.click();
    };

    return (
        <div className="space-y-6 p-6 animate-in fade-in duration-500">
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-3xl font-bold tracking-tight text-white">Breach Intelligence</h2>
                    <p className="text-slate-400 mt-1">Multi-dimensional threat detection across breach databases.</p>
                </div>
                <div className="flex gap-2">
                    <Button 
                        variant="outline" 
                        onClick={handleBulkScanFromVault}
                        disabled={bulkScan}
                        className="bg-slate-800 border-slate-700 hover:bg-slate-700 text-white"
                    >
                        <Database className="mr-2 h-4 w-4" />
                        {bulkScan ? 'Scanning...' : 'Scan Vault'}
                    </Button>
                </div>
            </div>

            <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'search' | 'monitoring')} className="w-full">
                <TabsList className="grid w-full grid-cols-2 bg-slate-900 border border-slate-800 mb-6">
                    <TabsTrigger value="search" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                        <Activity className="mr-2 h-4 w-4" />
                        One-time Scan
                    </TabsTrigger>
                    <TabsTrigger value="monitoring" className="data-[state=active]:bg-blue-600 data-[state=active]:text-white">
                        <Shield className="mr-2 h-4 w-4" />
                        Active Monitoring
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="search" className="space-y-6">
                    <Card className="bg-slate-900 border-slate-800 overflow-hidden">
                <CardHeader className="pb-4">
                    <CardTitle className="flex items-center gap-2 text-xl">
                        <Activity className="h-6 w-6 text-blue-500" />
                        Advanced Search
                    </CardTitle>
                    <CardDescription>
                        Search across multiple data types in breach databases
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Tabs value={searchType} onValueChange={(v) => setSearchType(v as SearchType)} className="mb-4">
                        <TabsList className="grid w-full grid-cols-3 bg-slate-800">
                            <TabsTrigger value="email" className="data-[state=active]:bg-blue-600">
                                <Mail className="h-4 w-4 mr-2" />
                                Email
                            </TabsTrigger>
                            <TabsTrigger value="username" className="data-[state=active]:bg-blue-600">
                                <User className="h-4 w-4 mr-2" />
                                Username
                            </TabsTrigger>
                            <TabsTrigger value="domain" className="data-[state=active]:bg-blue-600">
                                <Globe className="h-4 w-4 mr-2" />
                                Domain
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>

                    {(searchType !== 'email') && (
                        <Alert className="mb-4 bg-blue-950/30 border-blue-900/50">
                            <Info className="h-4 w-4 text-blue-400" />
                            <AlertTitle className="text-blue-400">Feature Coming Soon</AlertTitle>
                            <AlertDescription className="text-slate-300">
                                Currently only <strong>Email</strong> breach scanning is available. Phone, Username, and Domain scanning will be added in a future update.
                            </AlertDescription>
                        </Alert>
                    )}

                    <form onSubmit={handleScan} className="flex gap-4">
                        <div className="flex-1 relative">
                            <div className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400">
                                {getSearchIcon()}
                            </div>
                            <Input 
                                type="text" 
                                placeholder={getSearchPlaceholder()}
                                value={searchValue}
                                onChange={(e) => setSearchValue(e.target.value)}
                                className="bg-slate-950 border-slate-800 text-white h-12 text-lg pl-12"
                                required
                            />
                        </div>
                        <Button type="submit" disabled={loading} className="bg-blue-600 hover:bg-blue-700 text-white min-w-[140px] h-12 text-lg font-semibold shadow-lg shadow-blue-900/20">
                            {loading ? 'Scanning...' : 'Check Now'}
                        </Button>
                    </form>

                    {error && (
                        <Alert variant="destructive" className="mt-4 bg-red-950 border-red-800">
                            <AlertTriangle className="h-4 w-4" />
                            <AlertTitle>Error</AlertTitle>
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}
                </CardContent>
            </Card>

            {loading && (
                <div className="py-12 flex flex-col items-center justify-center animate-in fade-in duration-300">
                    <div className="relative w-24 h-24 mb-6">
                        <div className="absolute inset-0 rounded-full border-2 border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.2)]"></div>
                        <div className="absolute inset-0 rounded-full border-t-2 border-blue-500 animate-spin"></div>
                        <div className="absolute top-1/2 left-1/2 w-2 h-2 bg-blue-400 rounded-full transform -translate-x-1/2 -translate-y-1/2 shadow-[0_0_10px_#60a5fa] animate-pulse"></div>
                    </div>
                    <p className="text-lg font-semibold text-blue-400 tracking-wide uppercase">Scanning Dark Web Databases...</p>
                </div>
            )}

            {result && !loading && (
                <div className="animate-in slide-in-from-bottom-8 duration-700">
                    {result.status === 'safe' ? (
                        <div className="bg-slate-900 border border-green-500/30 rounded-2xl overflow-hidden shadow-2xl shadow-green-900/20">
                            <div className="bg-green-500/10 border-b border-green-500/20 p-6 flex justify-between items-center">
                                <div className="flex items-center gap-3">
                                    <Shield className="h-6 w-6 text-green-400" />
                                    <span className="font-bold text-green-400 tracking-wider">SECUREPASS360 INTELLIGENCE</span>
                                </div>
                                <span className="px-4 py-1 bg-green-500/20 text-green-400 border border-green-500/30 rounded-full text-sm font-bold uppercase shadow-[0_0_15px_rgba(74,222,128,0.2)]">
                                    SECURE
                                </span>
                            </div>
                            <div className="p-10 text-center">
                                <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-green-500/10 text-green-400 mb-6">
                                    <CheckCircle2 className="h-10 w-10" />
                                </div>
                                <h3 className="text-3xl font-bold text-white mb-4">No Threats Detected</h3>
                                <p className="text-slate-400 text-lg max-w-2xl mx-auto">
                                    Deep analysis of <strong className="text-white">{result.searchValue}</strong> ({result.searchType}) found no presence in known criminal databases.
                                </p>
                                <div className="mt-6 inline-flex items-center gap-2 px-4 py-2 bg-green-950/50 rounded-lg border border-green-800/30">
                                    <Shield className="h-5 w-5 text-green-400" />
                                    <span className="text-green-400 font-semibold">Risk Score: {result.riskScore || 0}/100</span>
                                </div>
                            </div>
                            <div className="bg-slate-950/50 p-6 text-center border-t border-slate-800">
                                <p className="text-slate-400 mb-4">Maintain this security status with active monitoring.</p>
                                <div className="flex gap-3 justify-center">
                                    <Button className="bg-green-600 hover:bg-green-700 text-white font-bold py-6 px-8 rounded-xl shadow-lg shadow-green-900/20">
                                        <Shield className="mr-2 h-5 w-5" />
                                        Activate Monitoring
                                    </Button>
                                    <Button onClick={exportReport} variant="outline" className="border-slate-700 text-white hover:bg-slate-800 py-6 px-6 rounded-xl">
                                        <Download className="mr-2 h-5 w-5" />
                                        Export Report
                                    </Button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="bg-slate-900 border border-red-500/30 rounded-2xl overflow-hidden shadow-2xl shadow-red-900/20">
                            <div className="bg-red-500/10 border-b border-red-500/20 p-6 flex justify-between items-center">
                                <div className="flex items-center gap-3">
                                    <Shield className="h-6 w-6 text-red-400" />
                                    <span className="font-bold text-red-400 tracking-wider">SECUREPASS360 INTELLIGENCE</span>
                                </div>
                                <span className="px-4 py-1 bg-red-500/20 text-red-400 border border-red-500/30 rounded-full text-sm font-bold uppercase shadow-[0_0_15px_rgba(248,113,113,0.2)]">
                                    CRITICAL
                                </span>
                            </div>
                            
                            <div className="p-8">
                                <div className="flex flex-col md:flex-row items-center justify-center gap-8 md:gap-16 mb-8">
                                    <div className="text-center">
                                        <div className="text-5xl font-bold text-red-500 mb-1">
                                            {result.count}
                                        </div>
                                        <div className="text-sm text-slate-400 font-medium uppercase tracking-wide">Breaches Detected</div>
                                    </div>
                                    
                                    <div className="h-12 w-px bg-slate-800 hidden md:block"></div>

                                    {/* Vault Breaches */}
                                    <div className="text-center cursor-pointer hover:opacity-80 transition-opacity" onClick={() => setShowVaultResults(true)}>
                                        <div className="text-5xl font-bold text-orange-500 mb-1">
                                            {vaultResults.length}
                                        </div>
                                        <div className="text-sm text-slate-400 font-medium uppercase tracking-wide flex items-center justify-center gap-2">
                                            Vault Breaches
                                            <ExternalLink className="h-3 w-3 opacity-50" />
                                        </div>
                                    </div>

                                    <div className="h-12 w-px bg-slate-800 hidden md:block"></div>

                                    {/* Risk Score Linear */}
                                    <div className="flex flex-col items-center">
                                        <span className="text-xs text-slate-400 uppercase tracking-wider mb-2">Risk Score</span>
                                        <div className="flex items-center gap-4">
                                            <div className="w-48 h-3 bg-slate-800 rounded-full overflow-hidden shadow-inner">
                                                <div 
                                                    className="h-full bg-gradient-to-r from-yellow-500 via-orange-500 to-red-500 transition-all duration-700 shadow-[0_0_10px_rgba(239,68,68,0.5)]"
                                                    style={{ width: `${result.riskScore || 0}%` }}
                                                />
                                            </div>
                                            <span className="text-3xl font-bold text-red-500">{result.riskScore || 0}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                                    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 hover:bg-slate-800 transition-colors">
                                        <span className="text-xs text-slate-400 uppercase tracking-wider block mb-1">Target</span>
                                        <div className="flex items-center gap-2">
                                            {getSearchIcon()}
                                            <span className="text-white font-semibold break-all text-sm">{result.searchValue}</span>
                                        </div>
                                        <span className="text-xs text-slate-500 mt-1 block capitalize">{result.searchType}</span>
                                    </div>
                                    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 hover:bg-slate-800 transition-colors">
                                        <span className="text-xs text-slate-400 uppercase tracking-wider block mb-1">Exposed Data</span>
                                        <span className="text-white font-semibold text-sm">
                                            {result.breaches && result.breaches.length > 0 
                                                ? Array.from(new Set(result.breaches.flatMap((b: any) => b.DataClasses))).slice(0, 3).join(', ') + (new Set(result.breaches.flatMap((b: any) => b.DataClasses)).size > 3 ? '...' : '')
                                                : 'Unknown'}
                                        </span>
                                    </div>
                                    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 hover:bg-slate-800 transition-colors">
                                        <span className="text-xs text-slate-400 uppercase tracking-wider block mb-1">Latest Incident</span>
                                        <span className="text-white font-semibold">
                                            {result.breaches && result.breaches.length > 0 
                                                ? new Date(result.breaches.sort((a: any, b: any) => new Date(b.BreachDate).getTime() - new Date(a.BreachDate).getTime())[0].BreachDate).getFullYear()
                                                : 'N/A'}
                                        </span>
                                    </div>
                                </div>

                                {/* Detailed Breach List with Action Buttons */}
                                <div className="mt-8 space-y-4 text-left mb-8">
                                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                                        <h4 className="text-lg font-semibold text-white">Detailed Incident Report</h4>
                                        <div className="flex gap-1 bg-slate-800 rounded-lg p-1">
                                            <button
                                                onClick={() => setViewMode('list')}
                                                className={`px-3 py-1.5 rounded flex items-center gap-2 transition-all ${
                                                    viewMode === 'list' 
                                                        ? 'bg-blue-600 text-white' 
                                                        : 'text-slate-400 hover:text-white'
                                                }`}
                                            >
                                                <List className="h-4 w-4" />
                                                <span className="text-sm font-medium">List</span>
                                            </button>
                                            <button
                                                onClick={() => setViewMode('grid')}
                                                className={`px-3 py-1.5 rounded flex items-center gap-2 transition-all ${
                                                    viewMode === 'grid' 
                                                        ? 'bg-blue-600 text-white' 
                                                        : 'text-slate-400 hover:text-white'
                                                }`}
                                            >
                                                <LayoutGrid className="h-4 w-4" />
                                                <span className="text-sm font-medium">Grid</span>
                                            </button>
                                        </div>
                                    </div>
                                    
                                    {/* List View */}
                                    {viewMode === 'list' && (
                                        <div className="max-h-96 overflow-y-auto pr-2 space-y-3 custom-scrollbar">
                                            {result.breaches.map((breach: any, index: number) => (
                                                <div key={index} className="bg-slate-950/50 p-5 rounded-lg border border-slate-800 hover:border-red-900/50 transition-all group">
                                                    <div className="flex justify-between items-start mb-3">
                                                        <div className="flex-1">
                                                            <div className="flex items-center gap-3 mb-2 flex-wrap">
                                                                <h5 className="font-bold text-white text-base">{breach.Name}</h5>
                                                                <span className="text-xs text-slate-400 bg-slate-900 px-2 py-1 rounded border border-slate-800">{breach.BreachDate}</span>
                                                                {breach.Domain && (
                                                                    <a 
                                                                        href={`https://${breach.Domain}`} 
                                                                        target="_blank" 
                                                                        rel="noopener noreferrer"
                                                                        className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1 bg-blue-950/30 px-2 py-1 rounded border border-blue-900/30"
                                                                    >
                                                                        <Globe className="h-3 w-3" />
                                                                        Visit Site
                                                                        <ExternalLink className="h-3 w-3" />
                                                                    </a>
                                                                )}
                                                            </div>
                                                            <div className="text-sm text-slate-400 mb-3 leading-relaxed" dangerouslySetInnerHTML={{ __html: breach.Description }} />
                                                        </div>
                                                    </div>
                                                    <div className="flex flex-wrap gap-2 mb-3">
                                                        {breach.DataClasses?.map((dc: string, i: number) => (
                                                            <span key={i} className="text-xs bg-red-500/10 text-red-400 px-2 py-0.5 rounded border border-red-500/20">
                                                                {dc}
                                                            </span>
                                                        ))}
                                                    </div>
                                                    
                                                    {/* Action Buttons */}
                                                    <div className="flex gap-2 mt-4 pt-3 border-t border-slate-800/50 flex-wrap">
                                                        <Button 
                                                            size="sm"
                                                            onClick={() => handlePasswordChange(breach.Name)}
                                                            className="bg-blue-600 hover:bg-blue-700 text-white text-xs"
                                                        >
                                                            <Key className="mr-1 h-3 w-3" />
                                                            Change Password
                                                        </Button>
                                                        {breach.Domain && (
                                                            <Button 
                                                                size="sm"
                                                                variant="outline"
                                                                className="border-slate-700 text-slate-300 hover:bg-slate-800 text-xs"
                                                                onClick={() => window.open(`https://${breach.Domain}/account/security`, '_blank')}
                                                            >
                                                                <Shield className="mr-1 h-3 w-3" />
                                                                Security Center
                                                            </Button>
                                                        )}
                                                        <Button 
                                                            size="sm"
                                                            variant="outline"
                                                            className="border-slate-700 text-slate-300 hover:bg-slate-800 text-xs"
                                                            onClick={() => window.open(`https://haveibeenpwned.com/PwnedWebsites#${breach.Name}`, '_blank')}
                                                        >
                                                            <ExternalLink className="mr-1 h-3 w-3" />
                                                            More Info
                                                        </Button>
                                                        {breach.Domain && (
                                                            <Button 
                                                                size="sm"
                                                                variant="outline"
                                                                className="border-slate-700 text-slate-300 hover:bg-slate-800 text-xs"
                                                                onClick={() => window.open(`https://${breach.Domain}`, '_blank')}
                                                            >
                                                                <Globe className="mr-1 h-3 w-3" />
                                                                Visit Site
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    
                                    {/* Grid View */}
                                    {viewMode === 'grid' && (
                                        <div className="max-h-96 overflow-y-auto pr-2 custom-scrollbar">
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                {result.breaches.map((breach: any, index: number) => (
                                                    <Card key={index} className="bg-slate-950/50 border-slate-800 hover:border-red-900/50 transition-all group overflow-hidden">
                                                        <CardContent className="p-5">
                                                            {/* Header */}
                                                            <div className="flex items-start justify-between mb-3">
                                                                <div className="flex-1">
                                                                    <h5 className="font-bold text-white text-base mb-1">{breach.Name}</h5>
                                                                    <span className="text-xs text-slate-400">{breach.BreachDate}</span>
                                                                </div>
                                                                {breach.Domain && (
                                                                    <a 
                                                                        href={`https://${breach.Domain}`} 
                                                                        target="_blank" 
                                                                        rel="noopener noreferrer"
                                                                        className="p-2 bg-blue-950/30 rounded border border-blue-900/30 hover:bg-blue-900/30 transition-colors"
                                                                        title="Visit Site"
                                                                    >
                                                                        <Globe className="h-4 w-4 text-blue-400" />
                                                                    </a>
                                                                )}
                                                            </div>
                                                            
                                                            {/* Description - Limited height for grid */}
                                                            <div className="text-sm text-slate-400 mb-3 leading-relaxed line-clamp-3" dangerouslySetInnerHTML={{ __html: breach.Description }} />
                                                            
                                                            {/* Data Classes - Show first 4 */}
                                                            <div className="flex flex-wrap gap-2 mb-4">
                                                                {breach.DataClasses?.slice(0, 4).map((dc: string, i: number) => (
                                                                    <span key={i} className="text-xs bg-red-500/10 text-red-400 px-2 py-0.5 rounded border border-red-500/20">
                                                                        {dc}
                                                                    </span>
                                                                ))}
                                                                {breach.DataClasses?.length > 4 && (
                                                                    <span className="text-xs bg-slate-800 text-slate-400 px-2 py-0.5 rounded border border-slate-700">
                                                                        +{breach.DataClasses.length - 4} more
                                                                    </span>
                                                                )}
                                                            </div>
                                                            
                                                            {/* Action Buttons - Compact for grid */}
                                                            <div className="flex gap-2 pt-3 border-t border-slate-800/50">
                                                                <Button 
                                                                    size="sm"
                                                                    onClick={() => handlePasswordChange(breach.Name)}
                                                                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs flex-1"
                                                                >
                                                                    <Key className="mr-1 h-3 w-3" />
                                                                    Change
                                                                </Button>
                                                                <Button 
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="border-slate-700 text-slate-300 hover:bg-slate-800 text-xs"
                                                                    onClick={() => window.open(`https://haveibeenpwned.com/PwnedWebsites#${breach.Name}`, '_blank')}
                                                                    title="More Info"
                                                                >
                                                                    <ExternalLink className="h-3 w-3" />
                                                                </Button>
                                                            </div>
                                                        </CardContent>
                                                    </Card>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                </div>

                                <div className="text-center pt-6 border-t border-slate-800/50">
                                    <div className="flex gap-3 justify-center flex-wrap">
                                        <Button 
                                            onClick={handleSanitizeIdentity}
                                            className="bg-red-600 hover:bg-red-700 text-white font-bold py-6 px-8 rounded-xl shadow-lg shadow-red-900/20 transition-all hover:scale-105 relative"
                                        >
                                            <Lock className="mr-2 h-5 w-5" />
                                            Sanitize Identity Now
                                            {!isPro && (
                                                <span className="absolute -top-2 -right-2 px-2 py-0.5 bg-amber-500 text-xs font-bold rounded-full animate-pulse">
                                                    PRO
                                                </span>
                                            )}
                                        </Button>
                                        <Button 
                                            onClick={exportReport}
                                            variant="outline" 
                                            className="border-slate-700 text-white hover:bg-slate-800 py-6 px-6 rounded-xl"
                                        >
                                            <Download className="mr-2 h-5 w-5" />
                                            Export Report
                                        </Button>
                                        <Button 
                                            onClick={() => {
                                                setResult(null);
                                                setSearchValue('');
                                            }}
                                            variant="outline" 
                                            className="border-slate-700 text-white hover:bg-slate-800 py-6 px-6 rounded-xl"
                                        >
                                            <RefreshCw className="mr-2 h-5 w-5" />
                                            New Search
                                        </Button>
                                    </div>
                                </div>
                            </div>

                        </div>
                    )}
                </div>
            )}

                </TabsContent>

                <TabsContent value="monitoring" className="space-y-6">
                    <div className="relative">
                        {!isPro && (
                            <div className="absolute inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center text-center p-6 rounded-lg border border-slate-800/50">
                                <div className="p-4 bg-blue-500/10 rounded-full mb-4 ring-1 ring-blue-500/20">
                                    <Shield className="h-12 w-12 text-blue-500" />
                                </div>
                                <h3 className="text-2xl font-bold text-white mb-2">Active Monitoring is a PRO Feature</h3>
                                <p className="text-slate-400 max-w-md mb-6">
                                    Upgrade to SecurePass360 PRO to automatically monitor your accounts for new breaches 24/7.
                                </p>
                                <Button 
                                    onClick={() => window.electronAPI.openExternal('https://mzguard.com/pricing')}
                                    className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white font-bold py-6 px-8 rounded-xl shadow-lg shadow-blue-900/20"
                                >
                                    <Zap className="mr-2 h-5 w-5" />
                                    Upgrade to PRO
                                </Button>
                            </div>
                        )}
                        {/* Monitoring List */}
                        <Card className={`bg-slate-900 border-slate-800 ${!isPro ? 'opacity-20 pointer-events-none select-none filter blur-[1px]' : ''}`}>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle className="flex items-center gap-2">
                                    <Shield className="h-5 w-5 text-green-500" />
                                    Active Monitoring Targets
                                </CardTitle>
                                <CardDescription>
                                    We automatically scan these targets every 2 hours for new breaches.
                                </CardDescription>
                            </div>
                            <div className="flex gap-2">
                                <Select value={newItemType} onValueChange={(v) => setNewItemType(v as SearchType)}>
                                    <SelectTrigger className="w-[120px] bg-slate-950 border-slate-700">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="email">Email</SelectItem>
                                        <SelectItem value="username">Username</SelectItem>
                                        <SelectItem value="domain">Domain</SelectItem>
                                    </SelectContent>
                                </Select>
                                <Input 
                                    placeholder="Value to monitor..." 
                                    value={newItemValue}
                                    onChange={(e) => setNewItemValue(e.target.value)}
                                    className="w-[200px] bg-slate-950 border-slate-700"
                                />
                                <Button onClick={handleAddToMonitor} className="bg-blue-600 hover:bg-blue-700">
                                    <Plus className="h-4 w-4" />
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="relative w-full overflow-auto">
                                <table className="w-full caption-bottom text-sm text-left">
                                    <thead className="[&_tr]:border-b">
                                        <tr className="border-slate-800 hover:bg-transparent border-b transition-colors data-[state=selected]:bg-muted">
                                            <th className="h-12 px-4 text-left align-middle font-medium text-slate-400">Type</th>
                                            <th className="h-12 px-4 text-left align-middle font-medium text-slate-400">Target</th>
                                            <th className="h-12 px-4 text-left align-middle font-medium text-slate-400">Status</th>
                                            <th className="h-12 px-4 text-left align-middle font-medium text-slate-400">Last Check</th>
                                            <th className="h-12 px-4 text-right align-middle font-medium text-slate-400">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="[&_tr:last-child]:border-0">
                                        {monitoringList.length === 0 ? (
                                            <tr className="border-b border-slate-800 transition-colors hover:bg-slate-800/50 data-[state=selected]:bg-muted">
                                                <td colSpan={5} className="p-4 align-middle text-center py-8 text-slate-500">
                                                    No targets monitored. Add one above to start protection.
                                                </td>
                                            </tr>
                                        ) : (
                                            monitoringList.map((item) => (
                                                <tr key={item.id} className="border-b border-slate-800 transition-colors hover:bg-slate-800/50 data-[state=selected]:bg-muted">
                                                    <td className="p-4 align-middle capitalize text-slate-300">{item.type}</td>
                                                    <td className="p-4 align-middle font-medium text-white">{item.value}</td>
                                                    <td className="p-4 align-middle">
                                                        {item.status === 'safe' && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-green-500/10 text-green-400 text-xs font-medium border border-green-500/20">
                                                                <CheckCircle2 className="h-3 w-3" /> Safe
                                                            </span>
                                                        )}
                                                        {item.status === 'breached' && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-red-500/10 text-red-400 text-xs font-medium border border-red-500/20">
                                                                <AlertTriangle className="h-3 w-3" /> {item.breachCount} Breaches
                                                            </span>
                                                        )}
                                                        {item.status === 'pending' && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-slate-500/10 text-slate-400 text-xs font-medium border border-slate-500/20">
                                                                <Clock className="h-3 w-3" /> Pending
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-4 align-middle text-slate-400 text-xs">
                                                        {item.lastCheck > 0 ? new Date(item.lastCheck).toLocaleString() : 'Never'}
                                                    </td>
                                                    <td className="p-4 align-middle text-right">
                                                        <Button 
                                                            variant="ghost" 
                                                            size="sm" 
                                                            onClick={() => handleRemoveFromMonitor(item.id)}
                                                            className="text-slate-400 hover:text-red-400 hover:bg-red-950/30"
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </CardContent>
                    </Card>
                    </div>
                </TabsContent>
            </Tabs>

            {/* Vault Scan Results Dialog */}
            <Dialog open={showVaultResults} onOpenChange={setShowVaultResults}>
                <DialogContent className="bg-slate-900 border-slate-800 text-white max-w-4xl max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-3 text-2xl">
                            <div className="p-2 bg-red-500/10 rounded-lg">
                                <AlertTriangle className="h-6 w-6 text-red-500" />
                            </div>
                            <span>Vault Breach Report</span>
                            {vaultResults.length > 0 && (
                                <span className="px-3 py-1 bg-red-500/20 text-red-400 rounded-full text-sm font-bold">
                                    {vaultResults.length} CRITICAL
                                </span>
                            )}
                        </DialogTitle>
                        <DialogDescription className="text-slate-400">
                            {vaultResults.length === 0 
                                ? "Great news! No compromised accounts found in your vault."
                                : `${vaultResults.length} accounts have been found in data breaches. Immediate action required.`
                            }
                        </DialogDescription>
                    </DialogHeader>

                    {vaultResults.length > 0 ? (
                        <div className="space-y-4 mt-4">
                            {/* Scary Warning Box */}
                            <div className="bg-red-950/30 border-2 border-red-900/50 rounded-xl p-5">
                                <div className="flex items-start gap-4">
                                    <div className="p-3 bg-red-500/20 rounded-full animate-pulse">
                                        <AlertTriangle className="h-8 w-8 text-red-400" />
                                    </div>
                                    <div className="flex-1">
                                        <h3 className="text-lg font-bold text-red-400 mb-2">YOUR ACCOUNTS ARE ACTIVELY AT RISK</h3>
                                        <p className="text-slate-300 text-sm mb-3">
                                            These passwords have been exposed in public data breaches. Hackers are actively using them to access accounts.
                                        </p>
                                        <div className="grid grid-cols-2 gap-3 text-xs">
                                            <div className="bg-slate-900/50 p-3 rounded-lg border border-red-900/30">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <Activity className="h-4 w-4 text-red-400" />
                                                    <div className="text-red-400 font-bold">Attack Surface</div>
                                                </div>
                                                <div className="text-slate-400">{vaultResults.length} vulnerable entry points</div>
                                            </div>
                                            <div className="bg-slate-900/50 p-3 rounded-lg border border-red-900/30">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <Clock className="h-4 w-4 text-red-400" />
                                                    <div className="text-red-400 font-bold">Time to Attack</div>
                                                </div>
                                                <div className="text-slate-400">Minutes to hours</div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* FREE User Limitation */}
                            {!isPro && (
                                <div className="bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/30 rounded-xl p-4">
                                    <div className="flex items-center gap-3 mb-3">
                                        <Lock className="h-5 w-5 text-amber-400" />
                                        <h4 className="font-bold text-amber-400">Limited Free Account</h4>
                                    </div>
                                    <p className="text-sm text-slate-300 mb-3">
                                        You can see <strong>first 3 compromised accounts</strong> only. Upgrade to PRO to:
                                    </p>
                                    <ul className="text-xs text-slate-400 space-y-1 mb-4">
                                        <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-green-400" /> View ALL {vaultResults.length} compromised accounts</li>
                                        <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-green-400" /> One-click password change wizard</li>
                                        <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-green-400" /> Automated breach monitoring</li>
                                        <li className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-green-400" /> Priority security alerts</li>
                                    </ul>
                                    <Button className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold">
                                        <Zap className="mr-2 h-4 w-4" />
                                        Upgrade to PRO Now - Protect {vaultResults.length} Accounts
                                    </Button>
                                </div>
                            )}

                            {/* Compromised Accounts List */}
                            <div className="space-y-3">
                                <h4 className="font-semibold text-white flex items-center gap-2">
                                    <Database className="h-4 w-4" />
                                    Compromised Accounts
                                </h4>
                                {vaultResults.slice(0, isPro ? undefined : 3).map((account) => (
                                    <VaultBreachItem key={account.id} account={account} isPro={isPro} />
                                ))}
                                
                                {!isPro && vaultResults.length > 3 && (
                                    <div className="bg-slate-900/50 border-2 border-amber-500/30 rounded-lg p-6 text-center">
                                        <Lock className="h-12 w-12 text-amber-400 mx-auto mb-3" />
                                        <p className="text-lg font-bold text-amber-400 mb-2">
                                            +{vaultResults.length - 3} More Accounts Hidden
                                        </p>
                                        <p className="text-sm text-slate-400 mb-4">
                                            Unlock all compromised accounts and get instant fixes with PRO
                                        </p>
                                        <Button className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold">
                                            <CreditCard className="mr-2 h-4 w-4" />
                                            Upgrade to View All
                                        </Button>
                                    </div>
                                )}
                            </div>

                            {/* Action Buttons */}
                            <div className="flex gap-3 pt-4 border-t border-slate-800">
                                <Button 
                                    onClick={() => setShowVaultResults(false)}
                                    variant="outline" 
                                    className="flex-1 border-slate-700"
                                >
                                    Close
                                </Button>
                                {isPro && (
                                    <Button 
                                        onClick={handleSanitizeIdentity}
                                        className="flex-1 bg-red-600 hover:bg-red-700"
                                    >
                                        <Lock className="mr-2 h-4 w-4" />
                                        Fix All Accounts
                                    </Button>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="text-center py-8">
                            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-500/10 mb-4">
                                <CheckCircle2 className="h-8 w-8 text-green-400" />
                            </div>
                            <h3 className="text-xl font-bold text-white mb-2">Vault is Secure!</h3>
                            <p className="text-slate-400">No compromised passwords found in your vault.</p>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* Sanitize Wizard Dialog */}
            <Dialog open={showSanitizeWizard} onOpenChange={setShowSanitizeWizard}>
                <DialogContent className="bg-slate-900 border-blue-900/50 max-w-4xl max-h-[85vh] flex flex-col p-0 gap-0 overflow-hidden">
                    <div className="p-6 border-b border-slate-800 bg-slate-900/50 backdrop-blur-sm z-10">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-3 text-2xl">
                                <Shield className="h-7 w-7 text-blue-500 animate-pulse" />
                                Identity Sanitization Wizard
                            </DialogTitle>
                            <DialogDescription className="text-slate-300 text-base">
                                Secure your compromised accounts with new ultra-strong passwords
                            </DialogDescription>
                        </DialogHeader>

                        <div className="mt-4 grid grid-cols-3 gap-4 text-xs text-slate-400 bg-slate-950/50 p-3 rounded-lg border border-slate-800">
                            <div className="flex items-center gap-2">
                                <div className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-[10px]">1</div>
                                <span>Generate new password</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-[10px]">2</div>
                                <span>Update on website</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-[10px]">3</div>
                                <span>Mark as done</span>
                            </div>
                        </div>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto p-6 space-y-6">
                        {!isPro && (
                            <Alert className="bg-gradient-to-r from-blue-950/50 to-purple-950/50 border-blue-500/50">
                                <Zap className="h-5 w-5 text-yellow-400" />
                                <AlertTitle className="text-blue-300 text-lg">FREE Version Limitations</AlertTitle>
                                <AlertDescription className="text-slate-300">
                                    You can only sanitize <span className="font-bold text-white">3 accounts</span> with the FREE version.
                                    <br/>
                                    <span className="text-yellow-400 font-semibold">Upgrade to PRO</span> to secure ALL your compromised accounts automatically.
                                </AlertDescription>
                            </Alert>
                        )}

                        <div className="space-y-4">
                            {vaultResults.slice(0, isPro ? undefined : 3).map((account) => (
                                <SanitizeAccountCard 
                                    key={account.id} 
                                    account={account}
                                    isPro={isPro}
                                />
                            ))}
                            
                            {!isPro && vaultResults.length > 3 && (
                                <div className="relative">
                                    <div className="absolute inset-0 bg-gradient-to-b from-transparent via-slate-900/50 to-slate-900 z-10 flex items-center justify-center">
                                        <Card className="bg-gradient-to-r from-blue-600 to-purple-600 border-none shadow-2xl">
                                            <CardContent className="p-6 text-center">
                                                <Lock className="h-12 w-12 mx-auto mb-3 text-white animate-bounce" />
                                                <h3 className="text-xl font-bold text-white mb-2">
                                                    {vaultResults.length - 3} More Accounts Need Protection!
                                                </h3>
                                                <p className="text-white/90 mb-4">
                                                    Upgrade to PRO to sanitize ALL your compromised accounts
                                                </p>
                                                <Button className="bg-white text-blue-600 hover:bg-slate-100 font-bold">
                                                    <CreditCard className="h-4 w-4 mr-2" />
                                                    Upgrade to PRO - $4.99/month
                                                </Button>
                                            </CardContent>
                                        </Card>
                                    </div>
                                    <div className="blur-sm pointer-events-none opacity-30">
                                        {vaultResults.slice(3, 6).map((account) => (
                                            <div key={account.id} className="bg-slate-800 border border-slate-700 rounded-lg p-4 mb-4">
                                                <div className="h-20"></div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="flex gap-3 pt-4 border-t border-slate-700">
                            <Button 
                                onClick={() => setShowSanitizeWizard(false)}
                                variant="outline"
                                className="flex-1 border-slate-600 hover:bg-slate-800"
                            >
                                Close
                            </Button>
                            {isPro && (
                                <Button 
                                    className="flex-1 bg-green-600 hover:bg-green-700 font-semibold"
                                    onClick={() => {
                                        toast({
                                            title: "All accounts sanitized!",
                                            description: "Your vault has been updated with new secure passwords.",
                                        });
                                        setShowSanitizeWizard(false);
                                    }}
                                >
                                    <CheckCircle2 className="h-4 w-4 mr-2" />
                                    Complete Sanitization
                                </Button>
                            )}
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
