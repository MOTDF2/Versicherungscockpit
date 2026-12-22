// Prämienperiode → Faktor pro Jahr. Eine Stelle für die ganze App. Erlaubte Werte: DATENMODELL 2.
export const PERIODEN = { jaehrlich: 1, halbjaehrlich: 2, vierteljaehrlich: 4, monatlich: 12, zweimonatlich: 6 };
const GLEICH = { quartalsweise: "vierteljaehrlich", quartal: "vierteljaehrlich", jahr: "jaehrlich", jahrespraemie: "jaehrlich", monat: "monatlich", semesterweise: "halbjaehrlich", halbjahr: "halbjaehrlich" };

/** Einheitliche Schreibweise («vierteljährlich», «Quartalsweise» → "vierteljaehrlich"); unbekannt → null. Fehlt der Wert: jaehrlich. */
export function periode(wert) {
  if (wert == null || wert === "") return "jaehrlich";
  const w = String(wert).trim().toLowerCase().replace(/ä/g, "ae");
  const k = GLEICH[w] ?? w;
  return Object.hasOwn(PERIODEN, k) ? k : null;
}

export const PERIODE_TEXT = { jaehrlich: "jährlich", halbjaehrlich: "halbjährlich", vierteljaehrlich: "vierteljährlich", zweimonatlich: "zweimonatlich", monatlich: "monatlich" };

const r2 = (n) => Math.round(n * 100) / 100;

/** Jahresprämie einer Police oder Offerte; null ohne Betrag oder bei unbekannter Periode (nie stillschweigend falsch rechnen). */
export function jahresPraemie(p) {
  if (p?.praemie?.total == null) return null;
  const k = periode(p.praemie.periode);
  return k ? r2(p.praemie.total * PERIODEN[k]) : null;
}

/**
 * Jahresprämie eines Bausteins. Vorgabe: bausteine[].praemie gilt pro Jahr. Entspricht die Summe aller Bausteine
 * der Prämie der Zahlungsperiode (z. B. pro Monat), wird auf ein Jahr umgerechnet.
 */
export function bausteinJahr(p, b) {
  if (b?.praemie == null) return (p.bausteine ?? []).length === 1 ? jahresPraemie(p) : null;
  const f = PERIODEN[periode(p.praemie?.periode)] ?? 1;
  const summe = (p.bausteine ?? []).reduce((s, x) => s + (+x.praemie || 0), 0), total = p.praemie?.total;
  return f > 1 && total != null && Math.abs(summe - total) <= Math.max(1, total * 0.02) ? r2(b.praemie * f) : +b.praemie;
}
