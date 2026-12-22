// Dateitypen nach Endung (Eingang, Belege).
const MIME = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", txt: "text/plain" };
export const endung = (n) => (String(n).match(/\.([a-z0-9]+)$/i)?.[1] ?? "").toLowerCase();
export const mimeTyp = (n) => MIME[endung(n)] ?? "application/octet-stream";
export const istBild = (n) => ["jpg", "jpeg", "png", "webp"].includes(endung(n));
export const istHeic = (n) => ["heic", "heif"].includes(endung(n));
export const groesseText = (b) => (b == null ? "–" : b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);
