const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

/** A short random id, safe to put in a URL. */
export function newId(length = 10): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let id = '';
  for (const b of bytes) id += ALPHABET[b % ALPHABET.length];
  return id;
}
