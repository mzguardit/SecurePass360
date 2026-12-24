import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Mail, ScanSearch } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Btn, Hero, Page, Panel, SiteIcon, Tag } from '@/components/kit';
import { ISSUES, ago, api, type Navigate, type Row } from '@/lib/vault';

export default function BreachScan({ onNavigate, onChanged }: { onNavigate: Navigate; onChanged?: () => void }) {
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [last, setLast] = useState<number | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [limit, setLimit] = useState(20);

  const load = async () => {
    const [items, config] = await Promise.all([api().listItems(), api().getConfig()]);
    setRows(Array.isArray(items) ? items : []);
    setLast(config?.lastVaultScan || null);
  };
  useEffect(() => { load().catch(() => setRows([])); return api().onScanProgress(setProgress); }, []);

  const scan = async () => {
    setProgress({ done: 0, total: 0 });
    try {
      const result = await api().scanVault();
      if (result.error) toast({ title: result.error, variant: 'destructive' });
      else toast({ title: result.leaked ? `${result.leaked} leaked passwords found` : 'No leaked passwords found', description: result.failed ? `${result.failed} could not be checked. Run the scan again.` : undefined });
      await load();
      onChanged?.();
    } finally {
      setProgress(null);
    }
  };

  if (!rows) return <div className="flex h-full items-center justify-center text-sm text-slate-500">Loading…</div>;
  const logins = rows.filter((r) => r.type === 'login');
  const leaked = logins.filter((r) => r.leaked).sort((a, b) => b.leakCount - a.leakCount || a.title.localeCompare(b.title));
  const percent = progress?.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <Page title="Breach Scan" text="Check your passwords against known data breaches">
      <Hero className="p-8">
        <div className="flex flex-wrap items-center gap-8">
          <div className="min-w-[150px]">
            <p className="display text-[76px] font-bold leading-none tabular-nums" style={{ color: leaked.length ? ISSUES.leaked.color : '#2fc48d' }}>{leaked.length}</p>
            <p className="mt-2 text-sm text-slate-300">of {logins.length} logins leaked</p>
          </div>
          <div className="min-w-[280px] max-w-[480px] flex-1">
            <h3 className="display text-[25px] font-semibold leading-[1.2] text-white">
              {progress ? 'Checking your passwords…' : !last ? 'Check your whole vault in one go' : leaked.length ? 'Change these passwords first' : 'No password found in known breaches'}
            </h3>
            <p className="mt-2.5 text-[15px] leading-relaxed text-slate-300">
              Each password is turned into a code and only its first 5 characters are sent to Have I Been Pwned. Your passwords never leave this computer.
            </p>
            {progress ? (
              <div className="mt-6" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-950/60"><div className="h-full rounded-full bg-blue-500 transition-[width] duration-200" style={{ width: `${percent}%` }} /></div>
                <p className="mt-2 text-[13px] tabular-nums text-slate-300">{progress.total ? `${progress.done} of ${progress.total} different passwords` : 'Preparing…'}</p>
              </div>
            ) : (
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <Btn primary disabled={!logins.length} onClick={scan} className="h-11 px-5 text-[15px]"><ScanSearch className="h-[18px] w-[18px]" />{last ? 'Scan again' : 'Scan my vault'}</Btn>
                <span className="text-[13px] text-slate-300">{last ? `Last scan: ${ago(last).toLowerCase()}` : 'Never scanned'}</span>
              </div>
            )}
          </div>
        </div>
      </Hero>

      <Panel title="Leaked passwords" text={leaked.length ? 'Most exposed first. Change each one on its site, then update it here.' : undefined}>
        {leaked.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-sm text-slate-400"><CheckCircle2 className="h-10 w-10 text-emerald-400" />{last ? 'Nothing leaked at the last scan.' : 'Run a scan to see the results here.'}</div>
        ) : (
          <>
            <ul className="-mx-2">
              {leaked.slice(0, limit).map((r) => (
                <li key={r.id} className="flex items-center gap-2">
                  <button className="list-row flex-1" onClick={() => onNavigate('vault', { id: r.id, filter: 'leaked' })}>
                    <SiteIcon row={r} size={40} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-white">{r.title}</span><span className="block truncate text-xs text-slate-400">{r.subtitle || 'No username'}</span></span>
                    {r.reused && <Tag color={ISSUES.reused.color}>Reused</Tag>}
                    <Tag color={ISSUES.leaked.color}>{r.leakCount ? `Seen ${r.leakCount.toLocaleString('en-US')}×` : 'Leaked'}</Tag>
                  </button>
                  {r.site === 'web' ? <button className="icon-btn" aria-label={`Open ${r.title}`} title="Open website" onClick={() => api().openExternal(`https://${r.host}`)}><ExternalLink className="h-4 w-4" /></button> : <span className="w-9" />}
                </li>
              ))}
            </ul>
            {leaked.length > limit && <Btn className="mt-4 w-full" onClick={() => setLimit(limit + 50)}>Show more ({leaked.length - limit} left)</Btn>}
          </>
        )}
      </Panel>

      <Panel>
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-[13px] bg-blue-500/15 text-blue-400"><Mail className="h-5 w-5" /></span>
          <div className="min-w-[220px] flex-1"><h3 className="text-[15px] font-semibold text-white">Check an email address</h3><p className="mt-0.5 text-[13px] text-slate-400">See which breaches include your email on the Have I Been Pwned website.</p></div>
          <Btn onClick={() => api().openExternal('https://haveibeenpwned.com/')}>Open website<ExternalLink className="h-4 w-4" /></Btn>
        </div>
      </Panel>
    </Page>
  );
}
