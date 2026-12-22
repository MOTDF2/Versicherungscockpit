// Kennzahlen aus police.json – reine Funktionen (testbar ohne Browser).
import { heuteIso } from "../util/format.js";
import { jahresPraemie, bausteinJahr } from "../util/periode.js";
import { fristen as alleFristen } from "./fristen.js";
export { jahresPraemie };

/** Prämie im Jahr: aus praemienVerlauf, fürs laufende Jahr sonst die aktuelle Jahresprämie. */
const imJahr = (p, j, laufend) => p.praemienVerlauf?.find((v) => v.jahr === j)?.total ?? (j === laufend ? jahresPraemie(p) : null);

/**
 * Abnahme M3: alle Zahlen stammen direkt aus den police.json. fristen: Liste aus data/fristen.js (gleiche Quelle wie die Ansicht «Fristen»);
 * ohne Angabe werden sie mit dem Katalog berechnet.
 */
export function kennzahlen(policen, heute = heuteIso(), { fristen = null, katalog = null } = {}) {
  const aktiv = policen.filter((p) => p.status === "aktiv");
  const total = aktiv.reduce((s, p) => s + (jahresPraemie(p) ?? 0), 0);
  const jeSparte = new Map();
  for (const p of aktiv) for (const b of p.bausteine ?? []) jeSparte.set(b.sparte, (jeSparte.get(b.sparte) ?? 0) + (bausteinJahr(p, b) ?? 0));
  // Vorjahresvergleich nur über Policen, für die beide Jahre bekannt sind – sonst entstünden Scheinveränderungen.
  const jahr = +heute.slice(0, 4);
  let vorjahr = 0, diesesJahr = 0, vergleichbar = 0;
  for (const p of aktiv) {
    const a = imJahr(p, jahr - 1, jahr), n = imJahr(p, jahr, jahr);
    if (a != null && n != null) { vorjahr += a; diesesJahr += n; vergleichbar++; }
  }
  const liste = fristen ?? alleFristen({ policen, katalog: katalog ?? { sparten: [], regeln: { kuendigung: [] } }, heute });
  const naechste = liste.filter((f) => f.tage != null && f.tage >= 0 && f.tage <= 90).sort((a, b) => a.tage - b.tage);
  const offen = [];
  for (const p of aktiv) for (const b of p.bausteine ?? []) for (const d of b.deckungen ?? []) {
    if (!d.bestaetigt) offen.push({ police: p, sparte: b.sparte, deckung: d });
  }
  return { aktiv: aktiv.length, total, jeSparte: [...jeSparte].map(([sparte, wert]) => ({ sparte, wert })).sort((a, b) => b.wert - a.wert), vorjahr, diesesJahr, vergleichbar, naechste, offen };
}
