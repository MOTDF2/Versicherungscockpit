// SHA-256 als Hex (Web Crypto, auch in Node verfügbar).
export async function sha256(bytes) {
  const d = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
