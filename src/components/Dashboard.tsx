import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronRight, Clock, CreditCard, KeyRound, MapPin, Plus, ScanSearch, ShieldCheck, StickyNote, HardDrive, Wallet, Wand2 } from 'lucide-react';
import { Btn, Hero, Page, Panel, SiteIcon, Tag } from '@/components/kit';
import Generator from '@/components/Generator';
import { ISSUES, ago, analyse, api, hasIssue, type Issue, type Navigate, type Row } from '@/lib/vault';

const LEVELS = [
  { key: 'strong', label: 'Strong', color: '#2fc48d' }, { key: 'medium', label: 'Fair', color: '#5b8def' },
  { key: 'weak', label: 'Weak', color: ISSUES.weak.color }, { key: 'leaked', label: 'Leaked', color: ISSUES.leaked.color },
] as const;

function Gauge({ score }: { score: number }) {
  const color = score >= 80 ? '#2fc48d' : score >= 50 ? '#e9b949' : '#f4525f';
  const marks = 48;
  return (
    <div className="relative h-[196px] w-[196px] shrink-0" role="img" aria-label={`Security score ${score} out of 100`}>
      <svg viewBox="0 0 200 200" className="h-full w-full">
        {Array.from({ length: marks }, (_, i) => {
          const on = i < Math.round((score / 100) * marks);
          return <line key={i} x1="100" y1="8" x2="100" y2={on ? 27 : 23} strokeWidth="4.6" strokeLinecap="round" stroke={on ? color : undefined}
            className={on ? undefined : 'stroke-slate-700'} transform={`rotate(${-135 + (i * 270) / (marks - 1)} 100 100)`} />;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
        <span className="display text-[60px] font-bold leading-none tabular-nums text-white">{score}</span>
        <span className="mt-1.5 text-xs text-slate-400">of 100</span>
      </div>
    </div>
  );
}

function Donut({ parts, total }: { parts: { color: string; value: number }[]; total: number }) {
  const length = 2 * Math.PI * 46;
  let offset = 0;
  return (
    <div className="relative h-[132px] w-[132px] shrink-0">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        {parts.filter((p) => p.value > 0).map((p) => {
          const size = (p.value / Math.max(total, 1)) * length;
          const arc = <circle key={p.color} cx="60" cy="60" r="46" fill="none" stroke={p.color} strokeWidth="15" strokeDasharray={`${Math.max(size - 2.5, 1)} ${length}`} strokeDashoffset={-offset} />;
          offset += size;
          return arc;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="display text-2xl font-bold tabular-nums text-white">{total}</span>
        <span className="text-[11px] text-slate-400">logins</span>
      </div>
    </div>
  );
}

export default function Dashboard({ onNavigate }: { onNavigate: Navigate }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [status, setStatus] = useState<{ protection?: any; backup?: any; config?: any }>({});
  const [tab, setTab] = useState<Issue>('leaked');
  const [generator, setGenerator] = useState(false);

  useEffect(() => {
    const load = async () => {
      const [items, protection, backup, config] = await Promise.all([api().listItems(), api().getProtectionStatus(), api().getBackupStatus(), api().getConfig()].map((p) => p.catch(() => null)));
      setRows(Array.isArray(items) ? items : []);
      setStatus({ protection, backup, config });
    };
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, []);

  const data = useMemo(() => analyse(rows || []), [rows]);
  if (!rows) return <div className="flex h-full items-center justify-center text-sm text-slate-500">Loading your vault…</div>;

  const { count, logins, score, reused } = data;
  const total = logins.length;
  const by: Record<Issue, number> = { leaked: count.leaked, weak: logins.filter((r) => r.level === 'weak').length, reused };
  const current: Issue = by[tab] ? tab : (['leaked', 'weak', 'reused'] as Issue[]).find((i) => by[i]) || 'leaked';
  const listed = logins.filter((r) => hasIssue(r, current)).sort((a, b) => b.leakCount - a.leakCount || a.title.localeCompare(b.title));
  const next: Issue | null = by.leaked ? 'leaked' : by.weak ? 'weak' : by.reused ? 'reused' : null;
  const gain = next === 'leaked' ? data.withoutLeaks : next === 'weak' ? data.withoutWeak : null;
  const kinds = (type: Row['type']) => rows.filter((r) => r.type === type).length;
  const isProtected = !!status.protection?.isProtected;
  const scheduled = status.backup?.schedule && status.backup.schedule !== 'off';

  const safeguards = [
    { icon: ShieldCheck, title: 'Browser protection', text: isProtected ? `${status.protection?.protectedFiles ?? 0} password files encrypted` : 'Browser password files are open', ok: isProtected, tab: 'protection' },
    { icon: ScanSearch, title: 'Breach scan', text: status.config?.lastVaultScan ? `Last run ${ago(status.config.lastVaultScan).toLowerCase()}` : 'Never run on this vault', ok: !!status.config?.lastVaultScan, tab: 'breach-scan' },
    { icon: HardDrive, title: 'Backup', text: status.backup?.lastBackup ? `Last copy ${ago(status.backup.lastBackup).toLowerCase()}${scheduled ? `, ${status.backup.schedule}` : ''}` : 'No backup yet', ok: !!status.backup?.lastBackup, tab: 'import' },
    { icon: Clock, title: 'Auto-lock', text: `After ${status.config?.autoLockMinutes ?? 5} minutes of inactivity`, ok: true, tab: 'settings' },
  ];

  return (
    <Page title="Dashboard" text={`${rows.length} items encrypted on this computer`}
      actions={<><Btn onClick={() => setGenerator(true)}><Wand2 className="h-4 w-4" />Generator</Btn><Btn primary onClick={() => onNavigate('vault', { add: 'login' })}><Plus className="h-4 w-4" />Add item</Btn></>}>

      <Hero className="p-7">
        <div className="flex flex-wrap items-center gap-x-9 gap-y-6">
          <Gauge score={score} />
          <div className="min-w-[280px] max-w-[460px] flex-1">
            <h3 className="display text-[27px] font-semibold leading-[1.15] text-white">
              {score >= 80 ? 'Your passwords are in good shape' : score >= 50 ? 'A few fixes would make a big difference' : 'Your passwords need attention'}
            </h3>
            <p className="mt-2.5 text-[15px] leading-relaxed text-slate-300">
              {next && gain ? <>Replacing {by[next] === 1 ? 'the' : `the ${by[next]}`} {next} password{by[next] === 1 ? '' : 's'} would raise your score from {score} to <strong className="font-semibold text-white">{gain}</strong>.</>
                : next ? `${by[next]} logins share a password with another account.` : 'No leaked, weak or reused passwords found.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {next && <Btn primary onClick={() => onNavigate('vault', { filter: next })}>Review {next} passwords<ArrowRight className="h-4 w-4" /></Btn>}
              <Btn onClick={() => onNavigate('breach-scan')}><ScanSearch className="h-4 w-4" />Scan for breaches</Btn>
            </div>
          </div>
        </div>
      </Hero>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel title="Fix these first" className="flex flex-col"
          right={
            <div className="flex rounded-[10px] bg-slate-950/60 p-1">
              {(Object.keys(ISSUES) as Issue[]).map((i) => (
                <button key={i} onClick={() => setTab(i)} disabled={!by[i]}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${current === i && by[i] ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'}`}>
                  {ISSUES[i].label} <span className="tabular-nums" style={{ color: ISSUES[i].color }}>{by[i]}</span>
                </button>
              ))}
            </div>
          }>
          {listed.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-sm text-slate-400"><CheckCircle2 className="h-9 w-9 text-emerald-400" />Nothing to fix right now.</div>
          ) : (
            <>
              <ul className="-mx-2 flex-1">
                {listed.slice(0, 7).map((r) => (
                  <li key={r.id}>
                    <button onClick={() => onNavigate('vault', { id: r.id, filter: current })} className="list-row">
                      <SiteIcon row={r} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-white">{r.title}</span>
                        <span className="block truncate text-xs text-slate-400">{r.subtitle || 'No username'}</span>
                      </span>
                      <Tag color={ISSUES[current].color}>{current === 'leaked' && r.leakCount ? `Seen ${r.leakCount.toLocaleString('en-US')}×` : ISSUES[current].label}</Tag>
                    </button>
                  </li>
                ))}
              </ul>
              {listed.length > 7 && <button onClick={() => onNavigate('vault', { filter: current })} className="mt-3 flex items-center gap-1 self-start text-[13px] font-medium text-blue-400 hover:text-white">See all {listed.length}<ChevronRight className="h-4 w-4" /></button>}
            </>
          )}
        </Panel>

        <div className="flex flex-col gap-5">
          <Panel title="Password strength">
            <div className="flex items-center gap-6">
              <Donut total={total} parts={LEVELS.map((l) => ({ color: l.color, value: count[l.key] }))} />
              <ul className="flex-1 space-y-2.5">
                {LEVELS.map((l) => (
                  <li key={l.key} className="flex items-center gap-2.5 text-[13px]">
                    <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: l.color }} />
                    <span className="flex-1 text-slate-300">{l.label}</span>
                    <span className="font-semibold tabular-nums text-white">{count[l.key]}</span>
                    <span className="w-9 text-right tabular-nums text-slate-500">{total ? Math.round((count[l.key] / total) * 100) : 0}%</span>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
          <Panel title="Safeguards" className="flex-1">
            <ul className="-mx-2 -mb-2">
              {safeguards.map(({ icon: Icon, title, text, ok, tab: target }) => (
                <li key={title}>
                  <button onClick={() => onNavigate(target)} className="list-row">
                    <Icon className={`h-5 w-5 shrink-0 ${ok ? 'text-emerald-400' : 'text-amber-400'}`} />
                    <span className="min-w-0 flex-1"><span className="block text-sm font-medium text-white">{title}</span><span className="block truncate text-xs text-slate-400">{text}</span></span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-600" />
                  </button>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <section className="panel-card grid grid-cols-5 divide-x divide-slate-800">
        {([[KeyRound, 'Logins', 'login'], [StickyNote, 'Secure notes', 'note'], [CreditCard, 'Cards', 'card'], [MapPin, 'Addresses', 'address'], [Wallet, 'Wallets', 'crypto']] as const).map(([Icon, label, type]) => (
          <button key={type} onClick={() => onNavigate('vault', kinds(type) ? null : { add: type })} className="group flex items-center gap-3 px-4 py-4 text-left first:rounded-l-[14px] last:rounded-r-[14px] hover:bg-slate-800/40">
            <Icon className="hidden h-5 w-5 shrink-0 text-blue-400 lg:block" />
            <span><span className="display block text-xl font-semibold leading-tight tabular-nums text-white">{kinds(type)}</span><span className="text-xs text-slate-400">{label}</span></span>
          </button>
        ))}
      </section>

      <Generator open={generator} onOpenChange={setGenerator} />
    </Page>
  );
}
