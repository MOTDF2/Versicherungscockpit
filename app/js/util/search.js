// Lokale Volltextsuche (BM25) über extrahierte Texte. Rein, testbar, ohne Bibliothek.

const STOPP = new Set(("aber alle als also am an auch auf aus bei bin bis bzw da damit dann das dass dem den der des die dies diese dieser dieses doch dort du durch ein eine einem einen einer eines er es für hat hatte ich ihr im in ist ja je jede jeder kann man mit nach nicht noch nur ob oder ohne sich sie sind so über um und uns unter vom von vor wann war was weil wenn wer wie wird wo zu zum zur " +
  "gilt gelten werden wurde sowie gemäss resp").split(" "));

/** Normalisieren: Kleinbuchstaben, ß→ss, Umlaute → Grundvokal (Diebstähle ≈ Diebstahl), leichte Stammform. */
export function tokens(text) {
  return String(text ?? "").toLowerCase()
    .replace(/ß/g, "ss").replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPP.has(t))
    .map(stamm);
}

/** Sehr leichte deutsche Endungs-Kürzung (Velos→velo, Diebstahls→diebstahl, Versicherungen→versicherung). */
export function stamm(t) {
  if (t.length <= 4 || /^\d+$/.test(t)) return t;
  for (const e of ["ungen", "heiten", "keiten", "ern", "en", "es", "er", "em", "e", "s", "n"]) {
    if (t.endsWith(e) && t.length - e.length >= 4) return t.slice(0, -e.length) + (e === "ungen" ? "ung" : e === "heiten" ? "heit" : e === "keiten" ? "keit" : "");
  }
  return t;
}

/** Seiten aus Text mit Seitenmarken «=== Seite N ===». */
export function seiten(text) {
  const teile = String(text ?? "").split(/^=== Seite (\d+) ===\s*$/m);
  if (teile.length === 1) return [{ seite: 1, text: teile[0] }];
  const out = [];
  for (let i = 1; i < teile.length; i += 2) out.push({ seite: Number(teile[i]), text: teile[i + 1] ?? "" });
  return out;
}

/** docs: [{ ...meta, text }] → Index */
export function baueIndex(docs) {
  const eintraege = docs.map((d) => {
    const tf = new Map();
    const ts = tokens(d.text);
    for (const t of ts) tf.set(t, (tf.get(t) ?? 0) + 1);
    return { d, tf, len: ts.length };
  });
  const df = new Map();
  for (const e of eintraege) for (const t of e.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const avg = eintraege.reduce((s, e) => s + e.len, 0) / (eintraege.length || 1);
  return { eintraege, df, avg, n: eintraege.length };
}

/** BM25-Suche, k1 = 1.2, b = 0.75. Gibt [{ ...meta, score, auszug }] zurück. */
export function suche(index, frage, { max = 10 } = {}) {
  const q = [...new Set(tokens(frage))];
  if (!q.length || !index.n) return [];
  const k1 = 1.2, b = 0.75;
  const res = [];
  for (const e of index.eintraege) {
    let score = 0;
    for (const t of q) {
      const f = e.tf.get(t);
      if (!f) continue;
      const idf = Math.log(1 + (index.n - index.df.get(t) + 0.5) / (index.df.get(t) + 0.5));
      score += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * (e.len / (index.avg || 1))));
    }
    if (score > 0) res.push({ ...e.d, score, auszug: auszug(e.d.text, q) });
  }
  return res.sort((a, b) => b.score - a.score).slice(0, max).map(({ text, ...r }) => r);
}

/** Kurzer Textauszug um den ersten Treffer (max. ~240 Zeichen). */
export function auszug(text, qTokens, laenge = 240) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  const worte = t.split(" ");
  let pos = worte.findIndex((w) => qTokens.includes(tokens(w)[0]));
  if (pos < 0) pos = 0;
  let start = Math.max(0, pos - 12), s = "";
  for (let i = start; i < worte.length && s.length < laenge; i++) s += (s ? " " : "") + worte[i];
  return (start > 0 ? "… " : "") + s + (s.length < t.length ? " …" : "");
}

/** Für die Hervorhebung: Text in Teile [{text, treffer}] zerlegen (Einsetzen per textContent). */
export function markiere(text, frage) {
  const q = new Set(tokens(frage));
  return String(text).split(/(\s+)/).map((w) => ({ text: w, treffer: !!tokens(w).find((t) => q.has(t)) }));
}
