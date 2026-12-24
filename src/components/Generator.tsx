import { useEffect, useState } from 'react';
import { Copy, RefreshCw } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/use-toast';
import { Btn, SettingRow } from '@/components/kit';

const SETS = { lower: 'abcdefghijkmnpqrstuvwxyz', upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ', digits: '23456789', symbols: '!@#$%&*-_=+?' };

// Uniform pick from the system's secure generator
function pick(set: string) {
  const buffer = new Uint8Array(1);
  do crypto.getRandomValues(buffer); while (buffer[0] >= 256 - (256 % set.length));
  return set[buffer[0] % set.length];
}

export function generatePassword(length = 20, use = { upper: true, digits: true, symbols: true }) {
  const sets = [SETS.lower, use.upper && SETS.upper, use.digits && SETS.digits, use.symbols && SETS.symbols].filter(Boolean) as string[];
  let out: string;
  do out = Array.from({ length }, () => pick(sets.join(''))).join(''); while (!sets.every((s) => [...out].some((c) => s.includes(c))));
  return out;
}

export default function Generator({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { toast } = useToast();
  const [length, setLength] = useState(20);
  const [use, setUse] = useState({ upper: true, digits: true, symbols: true });
  const [value, setValue] = useState('');
  const renew = () => setValue(generatePassword(length, use));
  useEffect(() => { if (open) renew(); }, [open, length, use]);

  const copy = () => { navigator.clipboard.writeText(value); toast({ title: 'Password copied' }); onOpenChange(false); };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-slate-700 bg-slate-900 text-white sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Password generator</DialogTitle>
          <DialogDescription>Created on this computer with secure randomness.</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-[76px] items-center gap-3 rounded-xl border border-slate-700 bg-slate-950 p-4">
          <span className="flex-1 break-all font-mono text-[17px] leading-snug">
            {[...value].map((c, i) => <span key={i} className={/\d/.test(c) ? 'text-blue-400' : /[a-z]/i.test(c) ? 'text-white' : 'text-amber-300'}>{c}</span>)}
          </span>
          <Btn aria-label="New password" onClick={renew} className="w-9 px-0"><RefreshCw className="h-4 w-4" /></Btn>
        </div>
        <label className="flex items-center gap-4 text-sm text-slate-300">
          <span className="w-24">{length} characters</span>
          <input type="range" min={8} max={48} value={length} onChange={(e) => setLength(Number(e.target.value))} className="flex-1 accent-blue-500" />
        </label>
        <div>
          {([['upper', 'Uppercase letters'], ['digits', 'Numbers'], ['symbols', 'Symbols']] as const).map(([key, label]) => (
            <SettingRow key={key} title={label}><Switch checked={use[key]} onCheckedChange={(on) => setUse({ ...use, [key]: on })} /></SettingRow>
          ))}
        </div>
        <Btn primary onClick={copy} className="h-11 w-full"><Copy className="h-4 w-4" />Copy password</Btn>
      </DialogContent>
    </Dialog>
  );
}
