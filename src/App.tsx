import { useState, useEffect } from 'react';
import { Shield, LayoutDashboard, Settings, Database, Key, ChevronLeft, ChevronRight, ScanSearch } from 'lucide-react';
import { Toaster } from '@/components/ui/toaster';
import { useToast } from '@/components/ui/use-toast';
import TitleBar from '@/components/TitleBar';
import Dashboard from '@/components/Dashboard';
import Protection from '@/components/Protection';
import BreachScan from '@/components/BreachScan';
import ImportManagement from '@/components/ImportManagement';
import VaultPage from '@/components/VaultPage';
import SettingsPanel from '@/components/Settings';
import Onboarding from '@/components/Onboarding';
import Login from '@/components/Login';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { loadSiteIcons } from '@/components/kit';
import { analyse, api, type VaultAction } from '@/lib/vault';

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'vault', label: 'My Vault', icon: Key },
  { id: 'protection', label: 'Protection', icon: Shield },
  { id: 'breach-scan', label: 'Breach Scan', icon: ScanSearch },
  { id: 'import', label: 'Import & Backup', icon: Database },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function App() {
  const { toast } = useToast();
  const [authStatus, setAuthStatus] = useState<'loading' | 'setup' | 'locked' | 'authenticated'>('loading');
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem('activeTab') || 'dashboard';
  });
  const [vaultAction, setVaultAction] = useState<VaultAction>(null);

  const [badges, setBadges] = useState<Record<string, number>>({});

  const handleNavigate = (tab: string, action: VaultAction = null) => {
    setVaultAction(action);
    setActiveTab(tab);
  };

  // Logos and sidebar counts are refreshed after unlocking and on every page change
  useEffect(() => { if (authStatus === 'authenticated') loadSiteIcons(); }, [authStatus]);
  const refreshBadges = () => {
    api()?.listItems().then((rows: any) => {
      if (Array.isArray(rows)) setBadges({ vault: rows.length, 'breach-scan': analyse(rows).count.leaked });
    });
  };
  useEffect(() => { if (authStatus === 'authenticated') refreshBadges(); }, [authStatus, activeTab]);
  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    // Optional daily check of the whole vault
    api()?.getConfig().then((c: any) => {
      if (c?.autoCheckVault && Date.now() - (c.lastVaultScan || 0) > 86400000) api().scanVault().then(refreshBadges);
    });
  }, [authStatus]);

  const [isSidebarOpen, setIsSidebarOpen] = useState(() => {
    const saved = localStorage.getItem('sidebarOpen');
    return saved !== null ? JSON.parse(saved) : true;
  });

  useEffect(() => {
    const checkAuth = async () => {
      try {
        // @ts-ignore
        if (window.electronAPI) {
          // @ts-ignore
          const status = await window.electronAPI.getVaultStatus();
          if (!status.hasMasterPassword) {
            setAuthStatus('setup');
          } else if (status.isLocked) {
            setAuthStatus('locked');
          } else {
            setAuthStatus('authenticated');
          }
        } else {
          // Dev mode without electron
          setAuthStatus('authenticated');
        }
      } catch (error) {
        console.error("Failed to check auth status:", error);
        setAuthStatus('authenticated'); 
      }
    };
    checkAuth();
  }, []);

  useEffect(() => {
    localStorage.setItem('activeTab', activeTab);
  }, [activeTab]);

  useEffect(() => {
    localStorage.setItem('sidebarOpen', JSON.stringify(isSidebarOpen));
  }, [isSidebarOpen]);

  useEffect(() => {
    // Listen for security alerts and vault status
    if (window.electronAPI) {
      // @ts-ignore
      window.electronAPI.onSecurityAlert((alert: any) => {
        toast({
          title: 'Security alert',
          description: alert.message,
          variant: 'destructive',
        });
      });

      // @ts-ignore
      window.electronAPI.onVaultLocked(() => {
          setAuthStatus('locked');
      });

      // @ts-ignore
      window.electronAPI.onVaultUnlocked(() => {
          setAuthStatus('authenticated');
      });
    }
  }, [toast]);

  if (authStatus === 'loading') {
    return <div className="h-screen bg-slate-950 flex items-center justify-center text-white">Loading...</div>;
  }

  if (authStatus === 'setup') {
    return (
      <>
        <TitleBar />
        <Onboarding onComplete={() => setAuthStatus('authenticated')} />
        <Toaster />
      </>
    );
  }

  if (authStatus === 'locked') {
    return (
      <>
        <TitleBar />
        <Login onLogin={() => setAuthStatus('authenticated')} />
        <Toaster />
      </>
    );
  }

  return (
    <div className="app-shell h-screen flex flex-col bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white">
      <div className="relative z-[9999]">
        <TitleBar unlocked />
      </div>
      
      <div className="flex-1 flex overflow-hidden relative z-0">
        {/* Sidebar */}
        <div className={cn(
          "app-sidebar bg-slate-900/50 border-r border-slate-800 backdrop-blur-xl transition-all duration-300 relative flex flex-col",
          isSidebarOpen ? "w-60" : "w-20"
        )}>
          <Button
            variant="ghost"
            size="icon"
            className="absolute -right-3 top-6 h-6 w-6 rounded-full bg-slate-800 border border-slate-700 text-slate-400 hover:text-white z-10"
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          >
            {isSidebarOpen ? <ChevronLeft className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </Button>

          <div className="flex-1 p-4 pt-6">
            <div className={cn("mb-7 flex items-center gap-3 px-2 transition-all", !isSidebarOpen && "justify-center")}>
              <Logo className="w-10 h-10 shrink-0" />
              {isSidebarOpen && (
                <div className="overflow-hidden whitespace-nowrap">
                  <h1 className="brand-title font-bold text-lg">SecurePass360</h1>
                  <p className="text-xs text-slate-400">Version 2.0.9</p>
                </div>
              )}
            </div>

            <nav className="space-y-1">
              {NAV.map(({ id, label, icon }) => (
                <NavButton key={id} icon={icon} label={label} active={activeTab === id} count={badges[id]} alert={id === 'breach-scan'}
                  onClick={() => handleNavigate(id)} collapsed={!isSidebarOpen} />
              ))}
            </nav>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-auto">
          <div className="h-full p-7">
            {activeTab === 'dashboard' && <Dashboard onNavigate={handleNavigate} />}
            {activeTab === 'vault' && <VaultPage initialAction={vaultAction} onActionConsumed={() => setVaultAction(null)} />}
            {activeTab === 'protection' && <Protection />}
            {activeTab === 'breach-scan' && <BreachScan onNavigate={handleNavigate} onChanged={refreshBadges} />}
            {activeTab === 'import' && <ImportManagement />}
            {activeTab === 'settings' && <SettingsPanel />}
          </div>
        </div>
      </div>

      <Toaster />
    </div>
  );
}

function NavButton({ icon: Icon, label, active, onClick, collapsed, count, alert }: any) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-[10px] text-sm transition-all duration-200 group relative",
        active 
          ? "nav-active" 
          : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200",
        collapsed && "justify-center px-2"
      )}
      title={collapsed ? label : undefined}
    >
      <Icon className="w-[18px] h-[18px] shrink-0" />
      {!collapsed && <span className="flex-1 whitespace-nowrap text-left font-medium">{label}</span>}
      {!collapsed && !!count && <span className={cn("text-xs font-semibold tabular-nums", alert ? "rounded-full bg-red-500/15 px-2 py-0.5 text-red-300" : "text-slate-500")}>{count}</span>}
    </button>
  );
}

export default App;
