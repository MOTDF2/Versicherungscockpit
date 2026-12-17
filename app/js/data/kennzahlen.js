// Kennzahlen aus police.json – reine Funktionen (testbar ohne Browser).
import { datum, heuteIso } from "../util/format.js";

const FAKTOR = { jaehrlich: 1, halbjaehrlich: 2, quartalsweise: 4, monatlich: 12 };
export const jahresPraemie = (p) => (+p.praemie?.total || 0) * (FAKTOR[p.praemie?.periode] ?? 1);

export function tageBis(iso, heute = heuteIso()) {
  return Math.round((Date.parse(iso + "T00:00:00Z") - Date.parse(heute + "T00:00:00Z")) / 86400000);
}

/** Abnahme M3: alle Zahlen stammen direkt aus den police.json. */
export function kennzahlen(policen, heute = heuteIso()) {
  const aktiv = policen.filter((p) => p.status === "aktiv");
  const total = aktiv.reduce((s, p) => s + jahresPraemie(p), 0);
  const jeSparte = new Map();
  for (const p of aktiv) for (const b of p.bausteine ?? []) jeSparte.set(b.sparte, (jeSparte.get(b.sparte) ?? 0) + (+b.praemie || 0));
  const jahr = +heute.slice(0, 4);
  const summeJahr = (j) => aktiv.reduce((s, p) => s + (p.praemienVerlauf?.find((v) => v.jahr === j)?.total ?? 0), 0);
  const vorjahr = summeJahr(jahr - 1), diesesJahr = summeJahr(jahr);
  const fristen = [];
  for (const p of aktiv) {
    const k = p.kuendigung;
    if (k?.spaetestensEingang) fristen.push({ datum: k.spaetestensEingang, text: `Kündigung eingetroffen bis (auf ${datum(k.naechsterTermin)})`, police: p });
  }
  const naechste = fristen.map((f) => ({ ...f, tage: tageBis(f.datum, heute) })).filter((f) => f.tage >= 0 && f.tage <= 90).sort((a, b) => a.tage - b.tage);
  const offen = [];
  for (const p of aktiv) for (const b of p.bausteine ?? []) for (const d of b.deckungen ?? []) {
    if (!d.bestaetigt || d.sicherheit === "unsicher") offen.push({ police: p, sparte: b.sparte, deckung: d });
  }
  return { aktiv: aktiv.length, total, jeSparte: [...jeSparte].map(([sparte, wert]) => ({ sparte, wert })).sort((a, b) => b.wert - a.wert), vorjahr, diesesJahr, naechste, offen };
}

