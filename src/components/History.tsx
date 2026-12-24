import { useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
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
    <Card className="bg-slate-900 border-slate-800">
      <CardHeader>
        <CardTitle className="text-lg font-medium text-white">Vault history</CardTitle>
        <CardDescription>
          A copy is saved before every change. When you restore, the current state is kept in history too.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {versions.length === 0 && <p className="text-sm text-slate-400">No saved versions yet.</p>}
        <ul className="max-h-72 overflow-y-auto divide-y divide-slate-800">
          {versions.map(v => (
            <li key={v.name} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="text-slate-200">{new Date(v.date).toLocaleString('en-US')}</span>
              <span className="flex-1 text-slate-400">
                {v.count === null ? 'encrypted with a previous password' : `${v.count} items`}
              </span>
              {v.count !== null && (pending === v.name ? (
                <span className="flex gap-2">
                  <Button size="sm" onClick={() => restore(v.name)}>Confirm</Button>
                  <Button size="sm" variant="ghost" onClick={() => setPending(null)}>Cancel</Button>
                </span>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setPending(v.name)}>Restore</Button>
              ))}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
