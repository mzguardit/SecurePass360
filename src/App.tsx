import { useState, useEffect } from 'react';
import { Shield, Activity, Settings, Database, Key, ChevronLeft, ChevronRight, Search } from 'lucide-react';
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

function App() {
  const { toast } = useToast();
  const [authStatus, setAuthStatus] = useState<'loading' | 'setup' | 'locked' | 'authenticated'>('loading');
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem('activeTab') || 'dashboard';
  });
  const [vaultAction, setVaultAction] = useState<'add' | null>(null);

  const handleNavigate = (tab: string, action?: 'add') => {
      setActiveTab(tab);
      if (tab === 'vault' && action) {
          setVaultAction(action);
      }
  };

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
          title: '🚨 Security Alert',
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
        <TitleBar />
      </div>
      
      <div className="flex-1 flex overflow-hidden relative z-0">
        {/* Sidebar */}
        <div className={cn(
          "app-sidebar bg-slate-900/50 border-r border-slate-800 backdrop-blur-xl transition-all duration-300 relative flex flex-col",
          isSidebarOpen ? "w-64" : "w-20"
        )}>
          <Button
            variant="ghost"
            size="icon"
            className="absolute -right-3 top-6 h-6 w-6 rounded-full bg-slate-800 border border-slate-700 text-slate-400 hover:text-white z-10"
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
          >
            {isSidebarOpen ? <ChevronLeft className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </Button>

          <div className="p-6 flex-1">
            <div className={cn("flex items-center gap-3 mb-8 transition-all", !isSidebarOpen && "justify-center")}>
              <Logo className="w-10 h-10 shrink-0" />
              {isSidebarOpen && (
                <div className="overflow-hidden whitespace-nowrap">
                  <h1 className="brand-title font-bold text-lg">SecurePass360</h1>
                  <p className="text-xs text-slate-400">Version 2.0.9</p>
                </div>
              )}
            </div>

            <nav className="space-y-2">
              <NavButton
                icon={Activity}
                label="Dashboard"
                active={activeTab === 'dashboard'}
                onClick={() => setActiveTab('dashboard')}
                collapsed={!isSidebarOpen}
              />
              <NavButton
                icon={Key}
                label="My Vault"
                active={activeTab === 'vault'}
                onClick={() => setActiveTab('vault')}
                collapsed={!isSidebarOpen}
              />
              <NavButton
                icon={Shield}
                label="Protection"
                active={activeTab === 'protection'}
                onClick={() => setActiveTab('protection')}
                collapsed={!isSidebarOpen}
              />
              <NavButton
                icon={Search}
                label="Breach Scan"
                active={activeTab === 'breach-scan'}
                onClick={() => setActiveTab('breach-scan')}
                collapsed={!isSidebarOpen}
              />
              <NavButton
                icon={Database}
                label="Import Data"
                active={activeTab === 'import'}
                onClick={() => setActiveTab('import')}
                collapsed={!isSidebarOpen}
              />
              <NavButton
                icon={Settings}
                label="Settings"
                active={activeTab === 'settings'}
                onClick={() => setActiveTab('settings')}
                collapsed={!isSidebarOpen}
              />
            </nav>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-auto">
          <div className="p-6 h-full">
            {activeTab === 'dashboard' && <Dashboard onNavigate={handleNavigate} />}
            {activeTab === 'vault' && <VaultPage initialAction={vaultAction} onActionConsumed={() => setVaultAction(null)} />}
            {activeTab === 'protection' && <Protection />}
            {activeTab === 'breach-scan' && <BreachScan />}
            {activeTab === 'import' && <ImportManagement />}
            {activeTab === 'settings' && <SettingsPanel />}
          </div>
        </div>
      </div>

      <Toaster />
    </div>
  );
}

function NavButton({ icon: Icon, label, active, onClick, collapsed }: any) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group relative",
        active 
          ? "nav-active" 
          : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200",
        collapsed && "justify-center px-2"
      )}
      title={collapsed ? label : undefined}
    >
      <Icon className={cn("w-5 h-5 shrink-0", active && "animate-pulse")} />
      {!collapsed && <span className="font-medium whitespace-nowrap">{label}</span>}
      {active && !collapsed && (
        <div className="absolute right-4 w-1.5 h-1.5 rounded-full bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.5)]" />
      )}
    </button>
  );
}

export default App;
