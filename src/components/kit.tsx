// Shared building blocks: every page uses these, so spacing and type stay consistent
import { useEffect, useState, type ReactNode } from 'react';
import { CreditCard, MapPin, Server, Smartphone, StickyNote, Wallet } from 'lucide-react';
import { api, type Row } from '@/lib/vault';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/Logo';

export const field = 'w-full rounded-[10px] border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white outline-none transition-colors placeholder:text-slate-500 hover:border-slate-600 focus:border-blue-500';

export function Btn({ primary, danger, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; danger?: boolean }) {
  return <button type="button" {...props} className={cn('btn', primary && 'btn-primary', danger && 'btn-danger', className)} />;
}

export function Page({ title, text, actions, children }: { title: string; text: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-[1180px] space-y-5 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="page-title">{title}</h2>
          <p className="mt-1 text-sm text-slate-400">{text}</p>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Panel({ title, text, right, children, className }: { title?: ReactNode; text?: ReactNode; right?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section className={cn('panel-card p-5', className)}>
      {title && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-semibold text-white">{title}</h3>
            {text && <p className="mt-0.5 text-[13px] text-slate-400">{text}</p>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

// The logo's interlocking shape, used as a quiet brand mark on lead panels
export function Hero({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn('hero relative overflow-hidden', className)}>
      <svg viewBox="190 190 645 645" aria-hidden="true" className="pointer-events-none absolute right-6 top-1/2 hidden h-[150px] w-[150px] -translate-y-1/2 lg:block">
        <path d="M190 190 H720 V330 H330 V450 H590 V590 H190 Z" className="hero-mark" />
        <path d="M834 834 H304 V694 H694 V574 H434 V434 H834 Z" className="hero-mark" />
      </svg>
      <div className="relative">{children}</div>
    </section>
  );
}

export function SettingRow({ title, text, children }: { title: string; text?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 border-t border-slate-800 py-4 first-of-type:border-t-0 first-of-type:pt-0 last:pb-0">
      <div>
        <p className="text-sm font-medium text-slate-100">{title}</p>
        {text && <p className="mt-0.5 text-[13px] text-slate-400">{text}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function Tag({ color, children }: { color: string; children: ReactNode }) {
  return <span className="inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none" style={{ color, backgroundColor: `${color}22` }}>{children}</span>;
}

let icons: Record<string, string> = {};
const waiting = new Set<() => void>();
export async function loadSiteIcons() {
  const found = await api()?.getSiteIcons?.().catch(() => null);
  if (found) { icons = found; waiting.forEach((refresh) => refresh()); }
}
function useIcon(host: string) {
  const [, refresh] = useState(0);
  useEffect(() => { const f = () => refresh((n) => n + 1); waiting.add(f); return () => { waiting.delete(f); }; }, []);
  return icons[host];
}

const TINTS = ['#3b6fd8', '#0f8f8a', '#8a5bd6', '#c2577d', '#b8722c', '#3d8f55', '#4a7fb0', '#a3503f', '#6a6fd0', '#7d8a2e'];
const TYPE_ICON = { card: CreditCard, address: MapPin, note: StickyNote, crypto: Wallet } as const;

// White logos need a dark tile
const pale = new Map<string, boolean>();
function isPale(img: HTMLImageElement) {
  const known = pale.get(img.src);
  if (known !== undefined) return known;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 16, 16);
  const px = ctx.getImageData(0, 0, 16, 16).data;
  let light = 0;
  let seen = 0;
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 100) { seen++; if (Math.min(px[i], px[i + 1], px[i + 2]) > 205) light++; }
  const result = seen > 0 && light / seen > 0.85;
  pale.set(img.src, result);
  return result;
}

export function SiteIcon({ row, size = 36 }: { row: Pick<Row, 'type' | 'title' | 'host' | 'site'>; size?: number }) {
  const logo = useIcon(row.host);
  const [dark, setDark] = useState(false);
  const box = { width: size, height: size, borderRadius: size * 0.28 };
  const inner = size * 0.56;
  const base = 'relative flex shrink-0 items-center justify-center font-semibold text-white';
  if (row.type !== 'login') {
    const Icon = TYPE_ICON[row.type];
    return <span className={cn(base, 'bg-blue-500/15 text-blue-400')} style={box}><Icon style={{ width: inner * 0.9, height: inner * 0.9 }} /></span>;
  }
  if (row.site === 'local') return <span className={cn(base, 'bg-slate-800 text-slate-300')} style={box}><Server style={{ width: inner * 0.85, height: inner * 0.85 }} /></span>;
  const tint = TINTS[[...row.title].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) % TINTS.length];
  return (
    <span className={base} style={{ ...box, fontSize: size * 0.42, background: logo ? (dark ? '#1b1f27' : '#f3f5f9') : tint }}>
      {logo ? <img src={logo} alt="" onLoad={(e) => setDark(isPale(e.currentTarget))} style={{ width: inner, height: inner }} /> : (row.title.match(/[a-z0-9]/i)?.[0] || '?').toUpperCase()}
      {row.site === 'app' && <span className="absolute -bottom-1 -right-1 rounded-full border-2 border-slate-900 bg-slate-700 p-[2px]"><Smartphone className="h-2.5 w-2.5" /></span>}
    </span>
  );
}

// Shared frame of the unlock, recovery and setup screens
export function AuthScreen({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  return (
    <div className="auth-shell flex h-[calc(100vh-40px)] items-center justify-center p-6 text-white">
      <div className="panel-card grid w-full max-w-[900px] overflow-hidden md:min-h-[470px] md:grid-cols-[1.05fr_1fr]" style={{ borderRadius: 20 }}>
        <div className="hero relative flex flex-col justify-end overflow-hidden p-8 md:p-10" style={{ border: 0, borderRadius: 0 }}>
          <svg viewBox="190 190 645 645" aria-hidden="true" className="absolute -right-16 -top-16 hidden h-[330px] w-[330px] md:block">
            <path d="M190 190 H720 V330 H330 V450 H590 V590 H190 Z" className="hero-mark" />
            <path d="M834 834 H304 V694 H694 V574 H434 V434 H834 Z" className="hero-mark" />
          </svg>
          <Logo className="absolute left-8 top-8 h-14 w-14 md:left-10 md:top-10" />
          <h1 className="display relative mt-20 text-[32px] font-semibold leading-[1.12]">{title}</h1>
          <p className="relative mt-3 max-w-[330px] text-[15px] leading-relaxed text-slate-300">{text}</p>
        </div>
        <div className="flex flex-col justify-center p-8 md:p-10">{children}</div>
      </div>
    </div>
  );
}
