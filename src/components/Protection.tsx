import { useEffect, useState } from 'react';
import { ChevronDown, Globe, Lock, Unlock, RefreshCw, ShieldCheck, ShieldOff } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Btn, Hero, Page, Panel, Tag } from '@/components/kit';
import { api } from '@/lib/vault';

const GREEN = '#2fc48d';
const AMBER = '#e9b949';

export default function Protection() {
  const { toast } = useToast();
  const [browsers, setBrowsers] = useState<any[]>([]);
  const [status, setStatus] = useState<any>(null);
  const [icons, setIcons] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const load = async () => {
    try {
      const [found, state] = await Promise.all([api().getBrowserPaths(), api().getProtectionStatus()]);
      setBrowsers(found || []);
      setStatus(state);
    } catch {
      setStatus({ files: [] });
      toast({ title: 'Could not read the protection status', variant: 'destructive' });
    }
  };
  useEffect(() => { load(); api().getBrowserIcons().then((i: any) => i && setIcons(i)).catch(() => {}); }, []);

  if (!status) return <div className="flex h-full items-center justify-center text-sm text-slate-500">Checking your browsers…</div>;

  const files: any[] = status.files || [];
  const locked = files.filter((f) => f.protected).length;
  const active = files.length > 0 && !!status.isProtected;
  const partial = !active && locked > 0;

  const toggle = async () => {
    setAsking(false);
    setBusy(true);
    try {
      const result = active ? await api().disableProtection() : await api().enableProtection();
      toast({ title: result.success ? (active ? 'Protection off' : 'Protection on') : 'Not completed', description: result.message, variant: result.success ? 'default' : 'destructive' });
      await load();
    } catch (error: any) {
      toast({ title: 'Not completed', description: error.message, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title="Protection" text="Lock the files where your browsers keep saved passwords">
      <Hero className="p-8">
        <div className="flex flex-wrap items-center gap-8">
          <span className="flex h-[108px] w-[108px] shrink-0 items-center justify-center rounded-[28px]" style={{ backgroundColor: active ? `${GREEN}26` : `${AMBER}26`, color: active ? GREEN : AMBER }}>
            {active ? <ShieldCheck className="h-14 w-14" strokeWidth={1.6} /> : <ShieldOff className="h-14 w-14" strokeWidth={1.6} />}
          </span>
          <div className="min-w-[280px] max-w-[470px] flex-1">
            <h3 className="display text-[27px] font-semibold leading-[1.15] text-white">
              {active ? 'Browser passwords are locked' : partial ? `${files.length - locked} of ${files.length} files are still open` : files.length ? 'Browser passwords are open' : 'No browser passwords found'}
            </h3>
            <p className="mt-2.5 text-[15px] leading-relaxed text-slate-300">
              {active ? 'The files are encrypted, so a program that copies them cannot read your passwords. Browsers cannot fill their own saved passwords while this is on.'
                : files.length ? 'Any program running on this computer can copy these files. Locking encrypts them until you turn protection off.' : 'There is nothing to protect on this computer right now.'}
            </p>
            {files.length > 0 && (
              <div className="mt-5 flex items-center gap-3">
                {asking ? (
                  <><span className="text-sm text-white">Open browsers will be closed.</span><Btn primary onClick={toggle}>Continue</Btn><Btn onClick={() => setAsking(false)}>Cancel</Btn></>
                ) : (
                  <Btn primary={!active} disabled={busy} className="h-11 px-5 text-[15px]" onClick={() => (active ? toggle() : setAsking(true))}>
                    {busy ? <RefreshCw className="h-[18px] w-[18px] animate-spin" /> : active ? <Unlock className="h-[18px] w-[18px]" /> : <Lock className="h-[18px] w-[18px]" />}
                    {busy ? 'Working…' : active ? 'Turn off' : 'Turn on protection'}
                  </Btn>
                )}
              </div>
            )}
          </div>
        </div>
      </Hero>

      <Panel title="Browsers on this computer" text={files.length ? `${locked} of ${files.length} password files locked` : undefined}
        right={<Btn onClick={load}><RefreshCw className="h-4 w-4" />Refresh</Btn>}>
        <ul className="divide-y divide-slate-800">
          {browsers.map((b) => {
            const own = files.filter((f) => f.browser === b.name);
            const done = own.filter((f) => f.protected).length;
            const ok = own.length > 0 && done === own.length;
            const expanded = open === b.name;
            return (
              <li key={b.id || b.name}>
                <button aria-expanded={expanded} onClick={() => setOpen(expanded ? null : b.name)} className="flex w-full items-center gap-4 py-4 text-left">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[13px] bg-slate-800">
                    {icons[b.name] ? <img src={icons[b.name]} alt="" className="h-7 w-7" /> : <Globe className="h-6 w-6 text-blue-400" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium text-white">{b.name}</span>
                    <span className="mt-1.5 flex items-center gap-3">
                      <span className="flex w-36 gap-1">{own.map((f, i) => <span key={i} className="h-1.5 flex-1 rounded-full" style={{ backgroundColor: f.protected ? GREEN : AMBER }} />)}</span>
                      <span className="text-xs text-slate-400">{own.length === 1 ? '1 file' : `${own.length} files`}</span>
                    </span>
                  </span>
                  <Tag color={ok ? GREEN : AMBER}>{ok ? 'Locked' : done ? `${own.length - done} open` : 'Open'}</Tag>
                  <ChevronDown className={`h-4 w-4 text-slate-500 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
                {expanded && (
                  <ul className="mb-4 space-y-1 rounded-xl bg-slate-950/50 p-3">
                    {own.map((f) => (
                      <li key={f.path} className="flex items-center gap-3 px-2 py-1.5">
                        {f.protected ? <Lock className="h-4 w-4 shrink-0" style={{ color: GREEN }} /> : <Unlock className="h-4 w-4 shrink-0" style={{ color: AMBER }} />}
                        <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-300" title={f.path}>{f.path}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
    </Page>
  );
}
