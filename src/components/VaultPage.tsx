import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, Copy, ExternalLink, Eye, EyeOff, Plus, Search, Trash2, Pencil, KeyRound, CreditCard, MapPin, StickyNote, Wallet, Layers, ScanSearch, Wand2, X } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import { Btn, SiteIcon, Tag, field as input } from '@/components/kit';
import { generatePassword } from '@/components/Generator';
import { ISSUES, analyse, hasIssue, issueOf, type Issue, type Kind, type Row, type VaultAction } from '@/lib/vault';

const KINDS: { id: Kind | 'all'; label: string; icon: any }[] = [
  { id: 'all', label: 'All', icon: Layers }, { id: 'login', label: 'Logins', icon: KeyRound },
  { id: 'card', label: 'Cards', icon: CreditCard }, { id: 'address', label: 'Addresses', icon: MapPin },
  { id: 'note', label: 'Notes', icon: StickyNote }, { id: 'crypto', label: 'Wallets', icon: Wallet },
];

// Named sites first, then numeric and local addresses
const rank = (r: Row) => (r.site === 'local' ? 2 : /^[a-z]/i.test(r.title) ? 0 : 1);

// [field, label, secret]
const FIELDS: Record<Kind, [string, string, boolean?][]> = {
  login: [['url', 'Website'], ['username', 'Username'], ['password', 'Password', true]],
  card: [['cardHolder', 'Cardholder'], ['cardNumber', 'Number', true], ['expiry', 'Expiry'], ['cvv', 'CVV', true]],
  address: [['fullName', 'Name'], ['street', 'Street'], ['city', 'City'], ['zip', 'ZIP'], ['country', 'Country']],
  note: [['name', 'Title'], ['note', 'Note', true]],
  crypto: [['walletName', 'Wallet'], ['network', 'Network'], ['seedPhrase', 'Recovery phrase', true]],
};

// Highlight the search term and scroll to the first match
function Marked({ text, query }: { text: string; query: string }) {
  const first = useRef<HTMLElement>(null);
  useEffect(() => { first.current?.scrollIntoView({ block: 'center' }); }, [text, query]);
  const q = query.trim().toLowerCase();
  if (q.length < 3) return <>{text}</>;
  const parts: JSX.Element[] = [];
  const low = text.toLowerCase();
  let from = 0;
  for (let i = low.indexOf(q); i !== -1; i = low.indexOf(q, from)) {
    parts.push(<span key={`t${i}`}>{text.slice(from, i)}</span>);
    parts.push(<mark key={i} ref={from === 0 ? first : undefined} className="bg-amber-400 px-0.5 text-black">{text.slice(i, i + q.length)}</mark>);
    from = i + q.length;
  }
  return <>{parts}<span>{text.slice(from)}</span></>;
}

export default function VaultPage({ initialAction, onActionConsumed }: { initialAction?: VaultAction; onActionConsumed?: () => void }) {
  const api = (window as any).electronAPI;
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [query, setQuery] = useState('');
  const [issue, setIssue] = useState<Issue | null>(null);
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [noteHits, setNoteHits] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [details, setDetails] = useState<any>(null);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [leak, setLeak] = useState<string>('');
  const [form, setForm] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [ask, setAsk] = useState<null | (() => void)>(null);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const hideTimer = useRef<number>();

  const load = () => api?.listItems().then((r: Row[]) => setRows(r || []));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    let current = true;
    const timer = window.setTimeout(() => api?.searchNotes(query).then((hits: any) => current && setNoteHits(hits || {})), 200);
    return () => { current = false; window.clearTimeout(timer); };
  }, [query, rows]);
  useEffect(() => {
    if (!initialAction) return;
    if (initialAction.add) setForm({ type: initialAction.add });
    if (initialAction.filter) setIssue(initialAction.filter);
    if (initialAction.id) setSelected(initialAction.id);
    onActionConsumed?.();
  }, [initialAction]);
  useEffect(() => {
    setRevealed({}); setLeak(''); setConfirmDelete(false); setDetails(null);
    if (selected) api.getPublicItem(selected).then(setDetails);
  }, [selected]);
  useEffect(() => () => window.clearTimeout(hideTimer.current), []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter(r => (kind === 'all' || r.type === kind) && (!issue || (r.type === 'login' && hasIssue(r, issue))) && (!q || `${r.title} ${r.subtitle}`.toLowerCase().includes(q) || r.id in noteHits))
      .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title) || a.subtitle.localeCompare(b.subtitle));
  }, [rows, kind, query, noteHits, issue]);
  // Accounts of the same site share one expandable row
  const groups = useMemo(() => {
    const map = new Map<string, Row[]>();
    shown.forEach(r => { const key = r.type === 'login' ? `login:${r.title}` : r.id; map.set(key, [...(map.get(key) || []), r]); });
    return [...map];
  }, [shown]);
  const stats = useMemo(() => analyse(rows), [rows]);
  const row = rows.find(r => r.id === selected);
  const siblings = row?.type === 'login' ? rows.filter(r => r.type === 'login' && r.title === row.title && r.id !== row.id) : [];
  const problem = row ? issueOf(row) : null;
  const select = (id: string) => { setSelected(id); setForm(null); };
  useEffect(() => { document.querySelector('[data-selected=true]')?.scrollIntoView({ block: 'nearest' }); }, [selected, rows.length]);

  // Run the action; if the main process asks for the password, prompt and retry
  const guarded = async (action: () => Promise<any>, done: (result: any) => void) => {
    const result = await action();
    if (result?.needsAuth) return setAsk(() => () => guarded(action, done));
    if (result?.error) return toast({ title: result.error, variant: 'destructive' });
    done(result);
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const result = await api.reauth(password);
    setPassword('');
    if (!result.ok) return setAuthError(result.error);
    const next = ask; setAsk(null); setAuthError(''); next?.();
  };

  const copy = (field: string, label: string) =>
    guarded(() => api.copyField(selected, field), () =>
      toast({ title: `${label} copied`, description: 'The clipboard clears in 30 seconds.' }));

  const reveal = (field: string) => {
    if (field in revealed) return setRevealed(({ [field]: _, ...rest }) => rest);
    guarded(() => api.getItem(selected), ({ item }) => {
      setRevealed(r => ({ ...r, [field]: item[field] || '' }));
      window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => setRevealed({}), 30000);
    });
  };

  const edit = () => guarded(() => api.getItem(selected), ({ item }) => setForm(item));

  const remove = () => guarded(() => api.getItem(selected), async () => {
    await api.deletePassword(selected);
    setSelected(null); load();
  });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const { id, ...data } = form;
    try {
      if (id) await api.updatePassword(id, data); else await api.addPassword(data);
      setForm(null); setRevealed({}); await load();
      if (id) api.getPublicItem(id).then(setDetails);
      toast({ title: 'Saved' });
    } catch (error: any) {
      toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
    }
  };

  const checkLeak = async () => {
    setLeak('Checking…');
    const r = await api.checkLeak(selected);
    if (!r.error) load();
    setLeak(r.error || (r.count ? `Found ${r.count.toLocaleString('en-US')} times in data breaches: change it.` : 'Not found in known breaches.'));
  };

  const item = (r: Row, nested = false) => {
    const flag = issueOf(r);
    return (
      <button key={r.id} onClick={() => select(r.id)} data-selected={selected === r.id} className={`list-row ${nested ? 'pl-[22px]' : ''} ${selected === r.id ? 'nav-active' : ''}`}>
        {nested ? <span className="h-8 w-[2px] shrink-0 rounded bg-slate-700" /> : <SiteIcon row={r} />}
        <span className="min-w-0 flex-1">
          {!nested && <span className="block truncate text-sm font-medium text-white">{r.title}</span>}
          <span className={`block truncate ${nested ? 'text-[13px]' : 'text-xs'} ${r.id in noteHits ? 'text-amber-300' : nested ? 'text-slate-200' : 'text-slate-400'}`}>{r.id in noteHits ? 'Match in protected text' : r.subtitle || 'No username'}</span>
        </span>
        {flag && <span title={ISSUES[flag].label} className="mr-1 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: ISSUES[flag].color }} />}
      </button>
    );
  };

  let letter = '';
  const heading = (r: Row) => {
    const next = r.site === 'local' ? 'Local addresses' : /^[a-z]/i.test(r.title) ? r.title[0].toUpperCase() : '#';
    if (next === letter) return null;
    letter = next;
    return <p className="sticky top-0 z-10 bg-slate-900 px-2 pb-1 pt-2.5 text-xs font-semibold text-slate-500">{next}</p>;
  };

  return (
    <div className="mx-auto flex h-full min-h-0 max-w-[1280px] flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="page-title">My Vault</h2>
        <nav className="flex gap-1" aria-label="Item type">
          {KINDS.map(k => {
            const n = k.id === 'all' ? rows.length : rows.filter(r => r.type === k.id).length;
            return (
              <button key={k.id} title={k.label} onClick={() => { setKind(k.id); if (k.id !== 'all' && k.id !== 'login') setIssue(null); }}
                className={`flex h-9 items-center gap-2 rounded-[10px] px-3 text-[13px] font-medium transition-colors ${kind === k.id ? 'nav-active' : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'}`}>
                <k.icon className="h-4 w-4" /><span className={kind === k.id ? '' : 'hidden xl:inline'}>{k.label}</span><span className="text-xs tabular-nums text-slate-500">{n}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <div className="flex min-h-0 flex-1 gap-4">
        <section className="panel-card flex w-[270px] shrink-0 lg:w-[320px] flex-col overflow-hidden xl:w-[370px]">
          <div className="space-y-2.5 border-b border-slate-800 p-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <input className={`${input} pl-9 pr-8`} placeholder="Search vault..." value={query} onChange={e => setQuery(e.target.value)} />
                {query && <button aria-label="Clear search" className="absolute right-2.5 top-3 text-slate-500 hover:text-white" onClick={() => setQuery('')}><X className="h-4 w-4" /></button>}
              </div>
              <Btn primary aria-label="Add entry" className="h-[42px] w-[42px] px-0" onClick={() => setForm({ type: kind === 'all' ? 'login' : kind })}><Plus className="h-[18px] w-[18px]" /></Btn>
            </div>
            <div className="flex gap-1.5">
              {(Object.keys(ISSUES) as Issue[]).map(i => (
                <button key={i} aria-pressed={issue === i} onClick={() => setIssue(issue === i ? null : i)}
                  className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${issue === i ? 'border-slate-500 bg-slate-700 text-white' : 'border-slate-700 text-slate-400 hover:text-white'}`}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ISSUES[i].color }} />{ISSUES[i].label}
                </button>
              ))}
              <span className="ml-auto hidden self-center text-xs lg:inline tabular-nums text-slate-500">{shown.length}</span>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {shown.length === 0 && <p className="p-6 text-center text-sm text-slate-400">{rows.length ? 'Nothing matches.' : 'Your vault is empty. Add your first item.'}</p>}
            {groups.map(([key, list]) => {
              const first = list[0];
              if (list.length === 1) return <div key={key}>{heading(first)}{item(first)}</div>;
              const open = opened.has(key) || !!query.trim() || list.some(r => r.id === selected);
              const flags = (Object.keys(ISSUES) as Issue[]).filter(i => list.some(r => issueOf(r) === i));
              return (
                <div key={key}>
                  {heading(first)}
                  <button aria-expanded={open} className="list-row" onClick={() => setOpened(old => { const n = new Set(old); if (!n.delete(key)) n.add(key); return n; })}>
                    <SiteIcon row={first} />
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-white">{first.title}</span><span className="block text-xs text-slate-400">{list.length} accounts</span></span>
                    {flags.map(f => <span key={f} title={ISSUES[f].label} className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: ISSUES[f].color }} />)}
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
                  </button>
                  {open && <div className="mb-1">{list.map(r => item(r, true))}</div>}
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel-card min-w-0 flex-1 overflow-y-auto">
          {form ? (
            <form onSubmit={save} className="mx-auto max-w-xl space-y-4 p-7">
              <h3 className="display text-2xl font-semibold text-white">{form.id ? 'Edit item' : 'New item'}</h3>
              {!form.id && (
                <div className="grid grid-cols-5 gap-2">
                  {KINDS.slice(1).map(k => (
                    <button key={k.id} type="button" onClick={() => setForm({ type: k.id })} className={`flex flex-col items-center gap-1.5 rounded-[10px] border py-3 text-xs font-medium ${form.type === k.id ? 'border-blue-500 bg-blue-500/10 text-white' : 'border-slate-700 text-slate-400 hover:text-white'}`}>
                      <k.icon className="h-[18px] w-[18px]" />{k.label}
                    </button>
                  ))}
                </div>
              )}
              {FIELDS[(form.type || 'login') as Kind].map(([field, label]) => (
                <label key={field} className="block text-[13px] font-medium text-slate-300">
                  {label}
                  {field === 'note' || field === 'seedPhrase' ? (
                    <textarea className={`${input} mt-1.5 h-44 font-normal`} value={form[field] || ''} onChange={e => setForm({ ...form, [field]: e.target.value })} />
                  ) : (
                    <span className="mt-1.5 flex gap-2">
                      <input className={`${input} font-normal ${field === 'password' ? 'font-mono' : ''}`} value={form[field] || ''} onChange={e => setForm({ ...form, [field]: e.target.value })} />
                      {field === 'password' && <Btn className="h-[42px]" onClick={() => setForm({ ...form, password: generatePassword() })}><Wand2 className="h-4 w-4" />Generate</Btn>}
                    </span>
                  )}
                </label>
              ))}
              <div className="flex gap-2 pt-2">
                <Btn primary type="submit" className="px-6">Save</Btn>
                <Btn onClick={() => setForm(null)}>Cancel</Btn>
              </div>
            </form>
          ) : row && details ? (
            <div className="mx-auto max-w-2xl p-5 lg:p-7">
              <div className="flex flex-wrap items-center gap-4">
                <SiteIcon row={row} size={60} />
                <div className="min-w-[9rem] flex-1">
                  <h3 className="display truncate text-[25px] font-semibold leading-tight text-white">{row.title}</h3>
                  <p className="mt-0.5 text-[13px] text-slate-400">{row.updatedAt ? `Updated ${new Date(row.updatedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}` : row.subtitle}</p>
                </div>
                <div className="flex gap-2">
                  {row.site === 'web' && <Btn title="Open website" aria-label="Open website" className="w-[38px] px-0" onClick={() => api.openExternal(`https://${row.host}`)}><ExternalLink className="h-4 w-4" /></Btn>}
                  <Btn onClick={edit}><Pencil className="h-4 w-4" />Edit</Btn>
                  <Btn danger aria-label="Delete" className={confirmDelete ? '' : 'w-[38px] px-0'} onClick={() => confirmDelete ? remove() : setConfirmDelete(true)}><Trash2 className="h-4 w-4" />{confirmDelete && 'Confirm'}</Btn>
                </div>
              </div>

              {problem && (
                <div className="mt-6 flex items-center gap-3 rounded-xl p-4" style={{ backgroundColor: `${ISSUES[problem].color}1c` }}>
                  <AlertTriangle className="h-5 w-5 shrink-0" style={{ color: ISSUES[problem].color }} />
                  <p className="flex-1 text-sm text-slate-100">{ISSUES[problem].advice}</p>
                </div>
              )}

              <dl className="mt-6 divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-800">
                {FIELDS[row.type].filter(([f, , secret]) => secret || details[f]).map(([field, label, secret]) => (
                  <div key={field} className="flex items-center gap-1 px-4 py-3.5 hover:bg-slate-800/30">
                    <div className="min-w-0 flex-1">
                      <dt className="text-xs text-slate-400">{label}</dt>
                      <dd className="mt-1 whitespace-pre-wrap break-words text-[15px] text-white">
                        {!secret ? (field === 'url' && row.site === 'app' ? `${row.title} (Android app)` : details[field])
                          : field in revealed ? <span className="font-mono">{field === 'note' ? <Marked text={revealed[field]} query={query} /> : revealed[field]}</span>
                          : field === 'note' && row.id in noteHits ? <span className="block max-h-60 overflow-y-auto text-slate-500"><Marked text={noteHits[row.id]} query={query} /></span>
                          : <span className="tracking-[0.2em] text-slate-400">••••••••••</span>}
                      </dd>
                    </div>
                    {secret && <button aria-label={`Show ${label}`} className="icon-btn" onClick={() => reveal(field)}>{field in revealed ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}</button>}
                    <button aria-label={`Copy ${label}`} className="icon-btn" onClick={() => copy(field, label)}><Copy className="h-[18px] w-[18px]" /></button>
                  </div>
                ))}
              </dl>

              {row.type === 'login' && row.level && (
                <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-800 p-4">
                  <div className="min-w-[180px] flex-1">
                    <p className="text-sm font-medium text-white">{{ weak: 'Weak password', medium: 'Fair password', strong: 'Strong password' }[row.level]}</p>
                    <div className="mt-2 flex gap-1.5">
                      {[1, 2, 3].map(n => <span key={n} className="h-1.5 flex-1 rounded-full bg-slate-800" style={n <= { weak: 1, medium: 2, strong: 3 }[row.level!] ? { backgroundColor: { weak: '#f98a3c', medium: '#5b8def', strong: '#2fc48d' }[row.level!] } : undefined} />)}
                    </div>
                    {leak && <p className="mt-2.5 text-[13px] text-slate-300">{leak}</p>}
                  </div>
                  <Btn onClick={checkLeak}><ScanSearch className="h-4 w-4" />Check breaches</Btn>
                </div>
              )}

              {siblings.length > 0 && (
                <div className="mt-6">
                  <h4 className="mb-1.5 text-[13px] font-medium text-slate-400">Other accounts on {row.title}</h4>
                  <ul className="-mx-2">
                    {siblings.slice(0, 5).map(r => { const f = issueOf(r); return (
                      <li key={r.id}><button className="list-row" onClick={() => select(r.id)}><KeyRound className="ml-1 h-4 w-4 text-slate-500" /><span className="flex-1 truncate text-sm text-slate-200">{r.subtitle || 'No username'}</span>{f && <Tag color={ISSUES[f].color}>{ISSUES[f].label}</Tag>}</button></li>
                    ); })}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <div className="flex min-h-full flex-col justify-center p-8">
              <div className="mx-auto w-full max-w-md">
                <h3 className="display text-[26px] font-semibold leading-tight text-white">{stats.logins.length} logins across {new Set(stats.logins.map(r => r.title)).size} sites</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">Pick an item to see it. Passwords and notes stay hidden until you enter your master password.</p>
                <div className="mt-6 space-y-2">
                  {(Object.keys(ISSUES) as Issue[]).map(i => {
                    const n = rows.filter(r => r.type === 'login' && hasIssue(r, i)).length;
                    return (
                      <button key={i} disabled={!n} onClick={() => setIssue(i)} className="block w-full rounded-xl border border-slate-800 px-4 py-3.5 text-left transition-colors hover:border-slate-600 disabled:opacity-50">
                        <span className="flex items-baseline justify-between"><span className="text-sm font-medium text-white">{ISSUES[i].label} passwords</span><span className="display text-xl font-semibold tabular-nums text-white">{n}</span></span>
                        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-800"><span className="block h-full rounded-full" style={{ width: `${(n / Math.max(stats.logins.length, 1)) * 100}%`, backgroundColor: ISSUES[i].color }} /></span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {ask && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/65">
          <form onSubmit={submitPassword} className="panel-card w-[360px] space-y-4 p-6">
            <div>
              <h3 className="text-lg font-semibold text-white">Enter your master password</h3>
              <p className="mt-1 text-[13px] text-slate-400">You won't be asked again for one minute.</p>
            </div>
            <input autoFocus type="password" className={input} value={password} onChange={e => setPassword(e.target.value)} />
            {authError && <p className="text-[13px] text-red-300">{authError}</p>}
            <div className="flex justify-end gap-2">
              <Btn onClick={() => { setAsk(null); setPassword(''); setAuthError(''); }}>Cancel</Btn>
              <Btn primary type="submit">Continue</Btn>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
