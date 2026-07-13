/** Every page of a pub lives under #/g/<code>, so links and QR codes open the right pub. */
export function pubHref(code: string, path = ''): string {
  return `#/g/${encodeURIComponent(code)}${path ? `/${path}` : ''}`;
}

export function goToPub(code: string, path = ''): void {
  location.hash = pubHref(code, path);
}

// The pub this phone last opened, so the plain address goes straight back to it.
const LAST_PUB = 'cue-ball:last-pub';

export function lastPub(): string | null {
  try {
    return localStorage.getItem(LAST_PUB);
  } catch {
    return null;
  }
}

export function rememberPub(code: string | null): void {
  try {
    if (code) localStorage.setItem(LAST_PUB, code);
    else localStorage.removeItem(LAST_PUB);
  } catch {
    // Private browsing can refuse storage: the pub code is just asked again.
  }
}
