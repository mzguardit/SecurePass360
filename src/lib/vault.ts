export type Kind = 'login' | 'card' | 'address' | 'note' | 'crypto';
export type Issue = 'leaked' | 'weak' | 'reused';
export interface Row {
  id: string; type: Kind; title: string; subtitle: string; updatedAt: string | null;
  level: 'weak' | 'medium' | 'strong' | null; leaked: boolean; leakCount: number; reused: boolean;
  host: string; site: '' | 'web' | 'app' | 'local';
}
export type VaultAction = { add?: Kind; id?: string; filter?: Issue } | null;
export type Navigate = (tab: string, action?: VaultAction) => void;

export const api = () => (window as any).electronAPI;

export const ISSUES: Record<Issue, { label: string; color: string; advice: string }> = {
  leaked: { label: 'Leaked', color: '#f4525f', advice: 'This password appears in known data breaches. Change it on the site.' },
  weak: { label: 'Weak', color: '#f98a3c', advice: 'This password is easy to guess. Replace it with a generated one.' },
  reused: { label: 'Reused', color: '#e9b949', advice: 'Other entries use this same password. One breach would expose them all.' },
};

export const issueOf = (r: Row): Issue | null => (r.leaked ? 'leaked' : r.level === 'weak' ? 'weak' : r.reused ? 'reused' : null);
export const hasIssue = (r: Row, issue: Issue) => (issue === 'leaked' ? r.leaked : issue === 'weak' ? r.level === 'weak' : r.reused);

export function analyse(rows: Row[]) {
  const logins = rows.filter((r) => r.type === 'login');
  const count = { strong: 0, medium: 0, weak: 0, leaked: 0 };
  logins.forEach((r) => { count[r.leaked ? 'leaked' : r.level || 'weak']++; });
  const score = (c: typeof count) => (logins.length ? Math.round((c.strong * 100 + c.medium * 60 + c.weak * 30) / logins.length) : 100);
  return {
    logins, count, score: score(count),
    withoutLeaks: score({ ...count, leaked: 0, strong: count.strong + count.leaked }),
    withoutWeak: score({ ...count, weak: 0, strong: count.strong + count.weak }),
    reused: logins.filter((r) => r.reused).length,
  };
}

export function ago(time?: number | string | null) {
  if (!time) return 'Never';
  const minutes = Math.round((Date.now() - new Date(time).getTime()) / 60000);
  if (minutes < 2) return 'Just now';
  if (minutes < 60) return `${minutes} minutes ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  const days = Math.round(minutes / 1440);
  return days === 1 ? 'Yesterday' : days < 60 ? `${days} days ago` : new Date(time).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}
