// Schwärzung vor jedem Claude-Aufruf (Regel 6, M14).
const MUSTER = {
  ahv: /(?<!\d)756[.\s-]?\d{4}[.\s-]?\d{4}[.\s-]?\d{2}(?!\d)/g,
  iban: /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/g,
  // Versichertenkarte der Krankenkasse (20 Ziffern, beginnt mit 80756) und Kreditkarten (13–19 Ziffern)
  karten: /(?<!\d)80756(?:[ .-]?\d){15}(?!\d)|\b(?:\d[ -]?){13,19}\b/g,
  geburtsdaten: /\b(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\.(?:19|20)\d{2}\b/g,
};
const ERSATZ = { ahv: "[AHV-NR]", iban: "[IBAN]", karten: "[KARTE]", geburtsdaten: "[DATUM]" };

export const STANDARD_SCHWAERZUNG = { ahv: true, iban: true, karten: true, geburtsdaten: false, eigeneMuster: [] };

/** Gibt geschwärzten Text und Anzahl Treffer je Art zurück. */
export function redact(text, opts = STANDARD_SCHWAERZUNG) {
  const o = { ...STANDARD_SCHWAERZUNG, ...(opts ?? {}) };
  let out = String(text ?? "");
  const treffer = {};
  for (const art of ["ahv", "iban", "karten", "geburtsdaten"]) {
    if (!o[art]) continue;
    out = out.replace(MUSTER[art], () => { treffer[art] = (treffer[art] ?? 0) + 1; return ERSATZ[art]; });
  }
  for (const m of o.eigeneMuster ?? []) {
    try { out = out.replace(new RegExp(m, "g"), () => { treffer.eigene = (treffer.eigene ?? 0) + 1; return "[GESCHWÄRZT]"; }); } catch { /* ungültiges Muster ignorieren */ }
  }
  return { text: out, treffer };
}
