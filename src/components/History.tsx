import { History as HistoryIcon } from 'lucide-react';
import { Btn, Panel } from '@/components/kit';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/ui/use-toast';

interface Version { name: string; date: number; count: number | null }

export default function History() {
  const { toast } = useToast();
  const [versions, setVersions] = useState<Version[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const api = (window as any).electronAPI;

  const load = () => api?.listVersions().then((v: Version[]) => setVersions(v || []));
  useEffect(() => { load(); }, []);

  const restore = async (name: string) => {
    const result = await api.restoreVersion(name);
    setPending(null);
    toast(result.success
      ? { title: 'Version restored', description: `${result.count} items in the vault.` }
      : { title: 'Restore failed', description: result.error, variant: 'destructive' });
    load();
  };

  return (
    <Panel title="Vault history" text="A copy is saved before every change. Restoring keeps the current state here too.">
      {versions.length === 0 && <p className="py-6 text-center text-sm text-slate-400">No saved versions yet.</p>}
      <ul className="divide-y divide-slate-800">
        {versions.map((v, i) => {
          const previous = versions[i - 1]?.count;
          const change = v.count !== null && previous != null ? v.count - previous : 0;
          return (
            <li key={v.name} className="flex items-center gap-4 py-3">
              <HistoryIcon className="h-[18px] w-[18px] shrink-0 text-slate-500" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-white">{new Date(v.date).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                <span className="block text-xs text-slate-400">{v.count === null ? 'Encrypted with a previous password' : `${v.count} items${change ? ` (${change > 0 ? '+' : ''}${change})` : ''}`}</span>
              </span>
              {v.count !== null && (pending === v.name
                ? <span className="flex gap-2"><Btn primary onClick={() => restore(v.name)}>Restore this version</Btn><Btn onClick={() => setPending(null)}>Cancel</Btn></span>
                : <Btn onClick={() => setPending(v.name)}>Restore</Btn>)}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
