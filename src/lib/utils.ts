import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export async function checkPwnedPassword(password: string): Promise<number> {
  if (!password) return 0;

  try {
    // 1. Hash password with SHA-1
    const msgBuffer = new TextEncoder().encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-1', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();

    // 2. Get first 5 chars (prefix)
    const prefix = hashHex.substring(0, 5);
    const suffix = hashHex.substring(5);

    // 3. Call API with k-Anonymity
    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`);
    if (!response.ok) return 0;

    const text = await response.text();
    
    // 4. Check if suffix exists in response
    const lines = text.split('\n');
    for (const line of lines) {
      const [lineSuffix, count] = line.split(':');
      if (lineSuffix.trim() === suffix) {
        return parseInt(count, 10);
      }
    }

    return 0;
  } catch (e) {
    console.error("Failed to check password leak:", e);
    return 0;
  }
}
