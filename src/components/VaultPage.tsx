import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Eye, EyeOff, Plus, Search, Trash2, Pencil, KeyRound, CreditCard, MapPin, StickyNote, Wallet, Layers, Wand2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

type Kind = 'login' | 'card' | 'address' | 'note' | 'crypto';
interface Row { id: string; type: Kind; title: string; subtitle: string; updatedAt: string | null; strength: number | null; reused: boolean }

const KINDS: { id: Kind | 'all'; label: string; icon: any }[] = [
  { id: 'all', label: 'All Items', icon: Layers }, { id: 'login', label: 'Logins', icon: KeyRound },
  { id: 'card', label: 'Cards', icon: CreditCard }, { id: 'address', label: 'Addresses', icon: MapPin },
  { id: 'note', label: 'Notes', icon: StickyNote }, { id: 'crypto', label: 'Wallets', icon: Wallet },
];

// [campo, etichetta, segreto]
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

const tint = (text: string) => `hsl(${[...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7)} 32% 30%)`;
const generate = () => {
  const set = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*-_=+?';
  const out: string[] = [];
  const buf = new Uint8Array(1);
  while (out.length < 20) { crypto.getRandomValues(buf); if (buf[0] < 256 - (256 % set.length)) out.push(set[buf[0] % set.length]); }
  return out.join('');
};
const button = 'inline-flex h-8 items-center gap-2 border border-slate-700 px-3 text-xs text-slate-200 hover:bg-slate-800';
const input = 'w-full border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500';

export default function VaultPage({ initialAction, onActionConsumed }: { initialAction?: 'add' | null; onActionConsumed?: () => void }) {
  const api = (window as any).electronAPI;
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [query, setQuery] = useState('');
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
    if (initialAction === 'add') { setForm({ type: 'login' }); onActionConsumed?.(); }
  }, [initialAction]);
  useEffect(() => {
    setRevealed({}); setLeak(''); setConfirmDelete(false); setDetails(null);
    if (selected) api.getPublicItem(selected).then(setDetails);
  }, [selected]);
  useEffect(() => () => window.clearTimeout(hideTimer.current), []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter(r => (kind === 'all' || r.type === kind) && (!q || `${r.title} ${r.subtitle}`.toLowerCase().includes(q) || r.id in noteHits))
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [rows, kind, query, noteHits]);
  const row = rows.find(r => r.id === selected);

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
    setLeak(r.error || (r.count ? `Found ${r.count.toLocaleString('en-US')} times in data breaches: change it.` : 'Not found in known breaches.'));
  };

  return (
    <div className="flex h-full min-h-0 border border-slate-800">
      <nav className="w-11 xl:w-40 shrink-0 border-r border-slate-800 py-2">
        {KINDS.map(k => (
          <button key={k.id} title={k.label} onClick={() => setKind(k.id)}
            className={`flex w-full items-center gap-2 px-3 py-2 text-sm ${kind === k.id ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'}`}>
            <k.icon className="h-4 w-4" /><span className="hidden flex-1 text-left xl:inline">{k.label}</span>
            <span className="hidden text-xs tabular-nums text-slate-500 xl:inline">{k.id === 'all' ? rows.length : rows.filter(r => r.type === k.id).length}</span>
          </button>
        ))}
      </nav>

      <section className="flex w-56 xl:w-72 shrink-0 flex-col border-r border-slate-800">
        <div className="flex gap-2 border-b border-slate-800 p-2">
          <div className="relative flex-1">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-slate-500" />
            <input className={`${input} pl-8`} placeholder="Search vault..." value={query} onChange={e => setQuery(e.target.value)} />
          </div>
          <button aria-label="Add entry" className="w-9 bg-blue-600 text-white" onClick={() => setForm({ type: kind === 'all' ? 'login' : kind })}>
            <Plus className="mx-auto h-4 w-4" />
          </button>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {shown.length === 0 && <li className="p-4 text-sm text-slate-500">No items.</li>}
          {shown.map(r => (
            <li key={r.id}>
              <button onClick={() => { setSelected(r.id); setForm(null); }}
                className={`flex w-full items-center gap-3 border-b border-slate-800/60 px-3 py-2 text-left ${selected === r.id ? 'bg-slate-800' : 'hover:bg-slate-900'}`}>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center text-sm font-semibold uppercase text-white" style={{ backgroundColor: tint(r.title) }}>{r.title[0]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-100">{r.title}</span>
                  <span className={`block truncate text-xs ${r.id in noteHits ? 'text-amber-400' : 'text-slate-500'}`}>{r.id in noteHits ? 'Match in protected text' : r.subtitle}</span>
                </span>
                {(r.reused || (r.strength !== null && r.strength < 50)) && <span title="Needs attention" className="h-2 w-2 bg-amber-500" />}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="min-w-0 flex-1 overflow-y-auto p-4 xl:p-6">
        {form ? (
          <form onSubmit={save} className="max-w-xl space-y-4">
            <h2 className="text-xl font-semibold text-white">{form.id ? 'Edit entry' : 'New entry'}</h2>
            {!form.id && (
              <select className={input} value={form.type} onChange={e => setForm({ type: e.target.value })}>
                {KINDS.slice(1).map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            )}
            {FIELDS[(form.type || 'login') as Kind].map(([field, label]) => (
              <label key={field} className="block text-xs text-slate-400">
                {label}
                {field === 'note' || field === 'seedPhrase' ? (
                  <textarea className={`${input} mt-1 h-40`} value={form[field] || ''} onChange={e => setForm({ ...form, [field]: e.target.value })} />
                ) : (
                  <span className="mt-1 flex gap-2">
                    <input className={input} value={form[field] || ''} onChange={e => setForm({ ...form, [field]: e.target.value })} />
                    {field === 'password' && <button type="button" className={button} onClick={() => setForm({ ...form, password: generate() })}><Wand2 className="h-3.5 w-3.5" />Generate</button>}
                  </span>
                )}
              </label>
            ))}
            <div className="flex gap-2">
              <button type="submit" className="h-9 bg-blue-600 px-4 text-sm text-white">Save</button>
              <button type="button" className={`${button} h-9`} onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        ) : row && details ? (
          <div className="max-w-xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center text-xl font-semibold uppercase text-white" style={{ backgroundColor: tint(row.title) }}>{row.title[0]}</span>
              <div className="min-w-[10rem] flex-1">
                <h2 className="truncate text-xl font-semibold text-white">{row.title}</h2>
                <p className="text-xs text-slate-500">{row.updatedAt ? `Updated ${new Date(row.updatedAt).toLocaleDateString('en-US')}` : ''}</p>
              </div>
              <button className={button} onClick={edit}><Pencil className="h-3.5 w-3.5" />Edit</button>
              <button className={button} onClick={() => confirmDelete ? remove() : setConfirmDelete(true)}>
                <Trash2 className="h-3.5 w-3.5" />{confirmDelete ? 'Confirm' : 'Delete'}
              </button>
            </div>

            <dl className="mt-6 border border-slate-800">
              {FIELDS[row.type].filter(([f, , secret]) => secret || details[f]).map(([field, label, secret]) => (
                <div key={field} className="flex flex-wrap items-start gap-2 border-b border-slate-800 px-3 py-3 last:border-b-0">
                  <dt className="w-full shrink-0 text-xs text-slate-500 xl:w-28 xl:pt-1">{label}</dt>
                  <dd className="min-w-0 flex-1 whitespace-pre-wrap break-words pt-0.5 text-sm text-slate-100">
                    {!secret ? details[field]
                      : field in revealed ? <span className="font-mono">{field === 'note' ? <Marked text={revealed[field]} query={query} /> : revealed[field]}</span>
                      : field === 'note' && row.id in noteHits ? <span className="block max-h-60 overflow-y-auto text-slate-500"><Marked text={noteHits[row.id]} query={query} /></span>
                      : <span className="tracking-widest text-slate-500">••••••••••</span>}
                  </dd>
                  {secret && <button aria-label={`Show ${label}`} className="p-1 text-slate-400 hover:text-white" onClick={() => reveal(field)}>{field in revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>}
                  <button aria-label={`Copy ${label}`} className="p-1 text-slate-400 hover:text-white" onClick={() => copy(field, label)}><Copy className="h-4 w-4" /></button>
                </div>
              ))}
            </dl>

            {row.type === 'login' && row.strength !== null && (
              <div className="mt-4 space-y-2 text-sm">
                <div className="h-1 bg-slate-800"><div className={`h-1 ${row.strength < 50 ? 'bg-red-500' : row.strength < 75 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${row.strength}%` }} /></div>
                <p className="text-slate-400">{row.strength < 50 ? 'Weak password.' : row.strength < 75 ? 'Fair password.' : 'Strong password.'}{row.reused && ' Also used by other entries.'}</p>
                <button className={button} onClick={checkLeak}>Check breaches</button>
                {leak && <p className="text-slate-300">{leak}</p>}
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Select an item from the list.</p>
        )}
      </section>

      {ask && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70">
          <form onSubmit={submitPassword} className="w-80 space-y-3 border border-slate-700 bg-slate-900 p-5">
            <h3 className="font-semibold text-white">Confirm your master password</h3>
            <input autoFocus type="password" className={input} value={password} onChange={e => setPassword(e.target.value)} />
            {authError && <p className="text-xs text-red-400">{authError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={button} onClick={() => { setAsk(null); setPassword(''); setAuthError(''); }}>Cancel</button>
              <button type="submit" className="h-8 bg-blue-600 px-4 text-xs text-white">Confirm</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
