import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { THEMES, applyTheme, currentTheme } from '@/lib/theme';

export default function Appearance() {
  const [theme, setTheme] = useState(currentTheme);
  const [minutes, setMinutes] = useState(5);
  const [password, setPassword] = useState('');
  const [pairing, setPairing] = useState('');

  const copyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const api = (window as any).electronAPI;
    const auth = await api.reauth(password);
    setPassword('');
    if (!auth.ok) return setPairing(auth.error);
    await api.copyPairingCode();
    setPairing('Code copied: paste it into the extension popup within 60 seconds.');
  };

  useEffect(() => {
    window.electronAPI?.getConfig().then((c: any) => setMinutes(c.autoLockMinutes ?? 5));
  }, []);

  return (
    <Card className="bg-slate-900 border-slate-800">
      <CardHeader>
        <CardTitle className="text-lg font-medium text-white">Appearance & Lock</CardTitle>
        <CardDescription>App theme and automatic vault lock</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-wrap gap-3">
          {THEMES.map(t => (
            <button
              key={t.id}
              type="button"
              aria-pressed={theme === t.id}
              onClick={() => { applyTheme(t.id); setTheme(t.id); }}
              className={`w-32 border p-2 text-left ${theme === t.id ? 'border-blue-500' : 'border-slate-700'}`}
            >
              <span className="flex h-8">
                {t.colors.map(c => <span key={c} className="flex-1" style={{ backgroundColor: c }} />)}
              </span>
              <span className="mt-2 block text-sm text-slate-200">{t.name}</span>
            </button>
          ))}
        </div>
        <div className="space-y-2 text-sm text-slate-300">
          <p>Chrome extension</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="border border-slate-700 px-3 py-2 hover:bg-slate-800"
              onClick={() => window.electronAPI?.openExternal('https://chromewebstore.google.com/detail/securepass360/dknkoaonkjneognmbgkgmegagnaopgnp')}>
              Chrome Web Store page (version 1.0, incompatible until you update it)
            </button>
            <button type="button" className="border border-slate-700 px-3 py-2 hover:bg-slate-800"
              onClick={() => window.electronAPI?.openExtensionFolder()}>
              Open bundled folder (2.0.9)
            </button>
          </div>
          <p className="text-xs text-slate-500">
            For the bundled version: in chrome://extensions turn on "Developer mode", remove the Store one and choose "Load unpacked".
          </p>
        </div>
        <form onSubmit={copyCode} className="space-y-2 text-sm text-slate-300">
          <p>Pair the extension (one time only)</p>
          <div className="flex gap-2">
            <input type="password" placeholder="Master password" value={password} onChange={e => setPassword(e.target.value)}
              className="bg-slate-950 border border-slate-700 px-3 py-2 text-white" />
            <button type="submit" className="border border-slate-700 px-3 py-2 hover:bg-slate-800">Copy pairing code</button>
          </div>
          {pairing && <p className="text-xs text-slate-400">{pairing}</p>}
        </form>
        <label className="flex items-center justify-between text-sm text-slate-300">
          Lock vault after inactivity
          <select
            className="bg-slate-950 border border-slate-700 px-3 py-2 text-white"
            value={minutes}
            onChange={e => {
              const value = Number(e.target.value);
              setMinutes(value);
              window.electronAPI?.saveConfig({ autoLockMinutes: value });
            }}
          >
            {[1, 5, 15, 30, 60].map(m => <option key={m} value={m}>{m === 1 ? '1 minute' : `${m} minutes`}</option>)}
          </select>
        </label>
      </CardContent>
    </Card>
  );
}
