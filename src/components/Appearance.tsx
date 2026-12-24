import { useEffect, useState } from 'react';
import { Check, FolderOpen } from 'lucide-react';
import { Btn, Panel, SettingRow, field } from '@/components/kit';
import { THEMES, applyTheme, currentTheme } from '@/lib/theme';
import { api } from '@/lib/vault';

export default function Appearance() {
  const [theme, setTheme] = useState(currentTheme);
  return (
    <Panel title="Theme" text="Applies to this app. The extension has its own choice in its popup.">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
        {THEMES.map(({ id, name, colors: [back, panel, accent] }) => (
          <button key={id} type="button" aria-pressed={theme === id} onClick={() => { applyTheme(id); setTheme(id); }}
            className={`overflow-hidden rounded-xl border-2 text-left transition-colors ${theme === id ? 'border-blue-500' : 'border-slate-800 hover:border-slate-600'}`}>
            <span className="flex h-[92px] gap-2 p-2.5" style={{ backgroundColor: back }}>
              <span className="w-8 space-y-1.5 rounded-md p-1.5" style={{ backgroundColor: panel }}><span className="block h-1.5 rounded-full" style={{ backgroundColor: accent }} /><span className="block h-1.5 rounded-full bg-white/15" /><span className="block h-1.5 rounded-full bg-white/15" /></span>
              <span className="flex flex-1 flex-col gap-2"><span className="flex h-8 items-center rounded-md px-2" style={{ backgroundColor: panel }}><span className="h-2 w-10 rounded-full" style={{ backgroundColor: accent }} /></span><span className="flex flex-1 gap-2"><span className="flex-1 rounded-md" style={{ backgroundColor: panel }} /><span className="flex-1 rounded-md" style={{ backgroundColor: panel }} /></span></span>
            </span>
            <span className="flex items-center justify-between bg-slate-900 px-3 py-2.5 text-sm font-medium text-white">{name}{theme === id && <Check className="h-4 w-4 text-blue-400" />}</span>
          </button>
        ))}
      </div>
    </Panel>
  );
}

export function AutoLock() {
  const [minutes, setMinutes] = useState(5);
  useEffect(() => { api()?.getConfig().then((c: any) => setMinutes(c?.autoLockMinutes ?? 5)); }, []);
  return (
    <SettingRow title="Lock after inactivity" text="The vault also locks when Windows locks or sleeps">
      <select aria-label="Lock after inactivity" className={`${field} w-36`} value={minutes} onChange={(e) => { const value = Number(e.target.value); setMinutes(value); api()?.saveConfig({ autoLockMinutes: value }); }}>
        {[1, 5, 15, 30, 60].map((m) => <option key={m} value={m}>{m === 1 ? '1 minute' : `${m} minutes`}</option>)}
      </select>
    </SettingRow>
  );
}

const STEPS = [
  ['Open the extensions page', 'In Chrome go to chrome://extensions and turn on Developer mode.'],
  ['Load the folder', 'Choose "Load unpacked" and select the folder that comes with this app.'],
  ['Pair it', 'Copy the pairing code below and paste it into the extension popup.'],
];

export function Extension() {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const copyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const auth = await api().reauth(password);
    setPassword('');
    if (!auth.ok) return setMessage({ ok: false, text: auth.error });
    await api().copyPairingCode();
    setMessage({ ok: true, text: 'Code copied. Paste it into the extension popup within 60 seconds.' });
  };
  return (
    <>
      <Panel title="Install the Chrome extension" text="It fills and saves logins, and talks only to this app."
        right={<Btn onClick={() => api()?.openExtensionFolder()}><FolderOpen className="h-4 w-4" />Open folder</Btn>}>
        <ol className="space-y-4">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-4"><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-sm font-semibold text-blue-400">{i + 1}</span><div><p className="text-sm font-medium text-white">{title}</p><p className="mt-0.5 text-[13px] text-slate-400">{text}</p></div></li>
          ))}
        </ol>
        <p className="mt-5 text-[13px] text-slate-400">Remove the Chrome Web Store version first: 1.0 does not work with this release.</p>
      </Panel>
      <Panel title="Pairing code" text="Needed once for each browser.">
        <form onSubmit={copyCode} className="flex flex-wrap gap-2">
          <input type="password" placeholder="Master password" aria-label="Master password" className={`${field} max-w-[280px] flex-1`} value={password} onChange={(e) => setPassword(e.target.value)} />
          <Btn primary type="submit" disabled={!password} className="h-[42px]">Copy pairing code</Btn>
        </form>
        {message && <p className={`mt-3 text-[13px] ${message.ok ? 'text-emerald-300' : 'text-red-300'}`}>{message.text}</p>}
      </Panel>
    </>
  );
}
