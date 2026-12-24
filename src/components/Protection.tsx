import { useEffect, useState } from 'react';
import { Shield, Lock, Unlock, RefreshCw, CheckCircle2, XCircle, AlertTriangle, Chrome, Globe } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Switch } from '@/components/ui/switch';

const BrowserIcons: Record<string, React.ReactNode> = {
  'Google Chrome': <Chrome className="w-10 h-10 text-blue-500" />,
  'Mozilla Firefox': (
    <svg viewBox="0 0 24 24" className="w-10 h-10 text-orange-500" fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" opacity="0"/>
      <path d="M20.43 10.5c-.16-.6-.4-1.17-.7-1.71-.3-.54-.67-1.03-1.1-1.47-.43-.44-.92-.82-1.45-1.13-.53-.31-1.1-.55-1.7-.7-.6-.15-1.22-.22-1.85-.22-1.26 0-2.45.26-3.55.73-1.1.47-2.08 1.14-2.9 1.98-.82.84-1.47 1.84-1.92 2.95-.45 1.11-.68 2.31-.68 3.57 0 1.26.23 2.46.68 3.57.45 1.11 1.1 2.11 1.92 2.95.82.84 1.8 1.51 2.9 1.98 1.1.47 2.29.73 3.55.73.63 0 1.25-.07 1.85-.22.6-.15 1.17-.39 1.7-.7.53-.31 1.02-.69 1.45-1.13.43-.44.8-.93 1.1-1.47.3-.54.54-1.11.7-1.71.16-.6.24-1.22.24-1.85 0-.63-.08-1.25-.24-1.85zM12 18c-3.31 0-6-2.69-6-6s2.69-6 6-6 6 2.69 6 6-2.69 6-6 6z" fill="none"/>
      <path d="M12.5 2C14.5 2 16.5 2.5 18.5 3.5C19.5 4 20.5 4.8 21.2 5.8C21.9 6.8 22.2 8 22 9.2C21.8 10.4 21.2 11.5 20.4 12.4C19.6 13.3 18.6 14 17.5 14.5C16.4 15 15.2 15.2 14 15.2C12.8 15.2 11.6 15 10.5 14.5C9.4 14 8.4 13.3 7.6 12.4C6.8 11.5 6.2 10.4 6 9.2C5.8 8 6.1 6.8 6.8 5.8C7.5 4.8 8.5 4 9.5 3.5C11.5 2.5 13.5 2 15.5 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M19.07 10.5C19.07 10.5 18.5 11.5 17.5 12C16.5 12.5 15.5 12.5 15.5 12.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M12 22C6.477 22 2 17.523 2 12S6.477 2 12 2c1.5 0 3 .5 4.5 1.5-1.5-1-3-1.5-4.5-1.5-5.523 0-10 4.477-10 10s4.477 10 10 10c4.5 0 8.5-3 9.5-7.5-.5 3.5-3.5 6-7.5 6z" />
      <path d="M21.5 7.5c-1 2-3 3.5-5.5 3.5-1.5 0-3-.5-4-1.5 1 2 3 3.5 5.5 3.5 3.5 0 6-3 6-6 0-.5-.1-1-.2-1.5.1.5.2 1 .2 1.5 0 .2 0 .3-.1.5z" opacity="0.5"/>
    </svg>
  ),
  'Microsoft Edge': (
    <svg viewBox="0 0 24 24" className="w-10 h-10 text-blue-400" fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
    </svg>
  ),
  'Brave Browser': (
    <svg viewBox="0 0 24 24" className="w-10 h-10 text-orange-600" fill="currentColor">
      <path d="M12 2L2 7l10 15 10-15-10-5zm0 2.18L19.09 7 12 19.82 4.91 7 12 4.18z"/>
    </svg>
  ),
  'Opera': (
    <svg viewBox="0 0 24 24" className="w-10 h-10 text-red-500" fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm0-14c-2.21 0-4 2.69-4 6s1.79 6 4 6 4-2.69 4-6-1.79-6-4-6z"/>
    </svg>
  )
};

export default function Protection() {
  const { toast } = useToast();
  const [browsers, setBrowsers] = useState<any[]>([]);
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [protecting, setProtecting] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [browsersData, statusData] = await Promise.all([
        window.electronAPI.getBrowserPaths(),
        window.electronAPI.getProtectionStatus()
      ]);
      setBrowsers(browsersData);
      setStatus(statusData);
      setLoading(false);
    } catch (err) {
      console.error('Failed to load protection data:', err);
      toast({
        title: 'Error',
        description: 'Failed to load protection status',
        variant: 'destructive',
      });
    }
  };

  const toggleProtection = async () => {
    setProtecting(true);
    try {
      const result = status.isProtected
        ? await window.electronAPI.disableProtection()
        : await window.electronAPI.enableProtection();

      toast({
        title: result.success ? 'Success' : 'Warning',
        description: result.message,
        variant: result.success ? 'default' : 'destructive',
      });

      await loadData();
    } catch (err: any) {
      toast({
        title: 'Error',
        description: err.message || 'Operation failed',
        variant: 'destructive',
      });
    } finally {
      setProtecting(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center h-full">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
    </div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold mb-2">Password Protection</h2>
        <p className="text-slate-400">Manage browser password file security</p>
      </div>

      {/* Main Protection Toggle */}
      <Card className="relative overflow-hidden border-0 shadow-2xl bg-slate-900">
        <div className="absolute inset-0 bg-gradient-to-br from-blue-600/20 via-purple-600/10 to-slate-900/50 z-0" />
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl -mr-16 -mt-16" />
        
        <CardContent className="relative z-10 p-8">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="flex items-center gap-8 w-full md:w-auto">
              <div className="relative group">
                <div className={`absolute inset-0 rounded-2xl blur-xl transition-all duration-500 ${status?.isProtected ? 'bg-green-500/30' : 'bg-blue-500/20 group-hover:bg-blue-500/30'}`} />
                <div className={`relative w-24 h-24 rounded-2xl flex items-center justify-center shadow-2xl border transition-all duration-300 ${status?.isProtected ? 'bg-slate-900/80 border-green-500/30' : 'bg-slate-900/80 border-blue-500/30'}`}>
                  <Shield className={`w-12 h-12 transition-colors duration-300 ${status?.isProtected ? 'text-green-400' : 'text-blue-400'}`} />
                </div>
                {status?.isProtected && (
                  <div className="absolute -bottom-2 -right-2 bg-green-500 text-slate-900 rounded-full p-1.5 shadow-lg border-2 border-slate-900">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                )}
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <h3 className="text-3xl font-bold text-white tracking-tight">Master Protection</h3>
                  <div className={`px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase border ${
                    status?.isProtected 
                      ? 'bg-green-500/10 text-green-400 border-green-500/20' 
                      : 'bg-red-500/10 text-red-400 border-red-500/20'
                  }`}>
                    {status?.isProtected ? 'Active' : 'Disabled'}
                  </div>
                </div>
                <p className="text-slate-400 max-w-md text-lg leading-relaxed">
                  {status?.isProtected 
                    ? 'Your digital identity is secure. All browser password files are encrypted and locked.' 
                    : 'Your passwords are currently vulnerable to extraction tools. Enable protection to secure them.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-6 w-full md:w-auto justify-end">
              <Button
                size="lg"
                onClick={toggleProtection}
                disabled={protecting}
                className={`relative h-14 px-8 text-lg font-semibold transition-all duration-300 shadow-xl hover:scale-105 active:scale-95 w-full md:w-auto ${
                  status?.isProtected
                    ? 'bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 shadow-red-500/20 border border-red-400/20'
                    : 'bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 shadow-blue-500/20 border border-blue-400/20'
                }`}
              >
                {protecting ? (
                  <div className="flex items-center gap-3">
                    <RefreshCw className="w-6 h-6 animate-spin" />
                    <span>Processing...</span>
                  </div>
                ) : status?.isProtected ? (
                  <div className="flex items-center gap-3">
                    <Unlock className="w-6 h-6" />
                    <span>Disable Protection</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <Lock className="w-6 h-6" />
                    <span>Enable Protection</span>
                  </div>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Detected Browsers */}
      <Card className="bg-slate-900/40 border-slate-800/60 backdrop-blur-xl">
        <CardHeader>
          <CardTitle>Detected Browsers</CardTitle>
          <CardDescription>
            Found {browsers.length} browsers with password files
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {browsers.map((browser) => (
              <div
                key={browser.id}
                className="flex items-center justify-between p-5 rounded-xl bg-slate-800/40 border border-slate-700/50 hover:border-blue-500/30 hover:bg-slate-800/60 transition-all duration-200"
              >
                <div className="flex items-center gap-4">
                  <div className="filter drop-shadow-lg">
                    {BrowserIcons[browser.name] || <Globe className="w-10 h-10 text-slate-400" />}
                  </div>
                  <div>
                    <h4 className="font-semibold text-lg text-white">{browser.name}</h4>
                    <p className="text-sm text-slate-400">
                      {browser.filesCount} password files found
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {status?.files
                    ?.filter((f: any) => f.browser === browser.name)
                    .every((f: any) => f.protected) ? (
                    <span className="flex items-center gap-2 text-sm font-medium text-green-400 bg-green-500/10 px-3 py-1.5 rounded-full border border-green-500/20">
                      <CheckCircle2 className="w-4 h-4" />
                      Protected
                    </span>
                  ) : (
                    <span className="flex items-center gap-2 text-sm font-medium text-red-400 bg-red-500/10 px-3 py-1.5 rounded-full border border-red-500/20">
                      <XCircle className="w-4 h-4" />
                      Unprotected
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Protected Files Details */}
      <Card className="bg-slate-900/40 border-slate-800/60 backdrop-blur-xl">
        <CardHeader>
          <CardTitle>File Details</CardTitle>
          <CardDescription>
            Detailed protection status for each file
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {status?.files?.map((file: any, index: number) => (
              <div
                key={index}
                className="flex items-center justify-between p-4 rounded-lg bg-slate-800/20 border border-slate-800 hover:border-slate-700 transition-colors"
              >
                <div className="flex-1 min-w-0 mr-4">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="text-sm font-medium text-slate-200">{file.file}</p>
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-500 border border-slate-700">{file.browser}</span>
                  </div>
                  <p className="text-xs text-slate-500 truncate font-mono">{file.path}</p>
                </div>
                <div className="flex items-center gap-2">
                  {file.protected ? (
                    <span className="flex items-center gap-1.5 text-xs font-medium text-green-400 bg-green-500/10 px-2.5 py-1 rounded-md border border-green-500/20">
                      <Lock className="w-3.5 h-3.5" />
                      Locked
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-xs font-medium text-red-400 bg-red-500/10 px-2.5 py-1 rounded-md border border-red-500/20">
                      <Unlock className="w-3.5 h-3.5" />
                      Open
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
