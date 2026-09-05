const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** ArrayBuffer → base64 without Node's Buffer (Hermes has no Buffer global). */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    const triplet = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += CHARS[(triplet >> 18) & 63]! + CHARS[(triplet >> 12) & 63]! + (b === undefined ? '=' : CHARS[(triplet >> 6) & 63]!) + (c === undefined ? '=' : CHARS[triplet & 63]!);
  }
  return out;
}
