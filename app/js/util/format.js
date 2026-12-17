// Formate D-A-CH (Schweiz): CHF 1'234.50, 31.12.2026.
export function chf(n, { dezimal = true } = {}) {
  if (n == null || Number.isNaN(+n)) return "–";
  const [g, d] = Math.abs(+n).toFixed(dezimal ? 2 : 0).split(".");
  const t = g.replace(/\B(?=(\d{3})+(?!\d))/g, "'");
  return (n < 0 ? "-" : "") + "CHF " + t + (d ? "." + d : "");
}

/** ISO "2026-12-31" → "31.12.2026" (ohne Zeitzonen-Verschiebung). */
export function datum(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "–";
}

/** Heutiges Datum lokal als ISO (nie toISOString). */
export function heuteIso(d = new Date()) {
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function zeitstempel(d = new Date()) {
  const p = (x) => String(x).padStart(2, "0");
  return `${heuteIso(d)}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
