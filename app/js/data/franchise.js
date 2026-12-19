// Franchise-Rechner Grundversicherung (rein, testbar). Werte aus regeln.json → kostenbeteiligung (Quelle BAG).

/** Regel aus dem Katalog (erste Kostenbeteiligungs-Regel). */
export const kvgRegel = (katalog) => (katalog?.regeln?.kostenbeteiligung ?? [])[0] ?? null;

/** Wählbare Franchisen der Gruppe ("erwachsene" | "kinder"), aufsteigend, ordentliche zuerst. */
export function franchisen(regel, gruppe) {
  const g = regel?.[gruppe];
  if (!g) return [];
  return [...new Set([g.ordentlicheFranchise, ...(g.wahlfranchisen ?? [])])].sort((a, b) => a - b);
}

/** Kostenbeteiligung pro Jahr: Franchise + Selbstbehalt (Prozent der Kosten über der Franchise, gedeckelt). */
export function kostenbeteiligung(kosten, franchise, regel, gruppe) {
  const g = regel[gruppe];
  const k = Math.max(0, +kosten || 0);
  const sb = Math.min(Math.max(0, k - franchise) * g.selbstbehaltProzent / 100, g.selbstbehaltMax);
  return Math.min(k, franchise) + sb;
}

/** Gesamtkosten je Franchise bei erwarteten Kosten. optionen: [{ franchise, praemieMonat }]. */
export function vergleich(optionen, kosten, regel, gruppe) {
  const z = optionen.filter((o) => o.praemieMonat != null && Number.isFinite(+o.praemieMonat)).map((o) => {
    const praemieJahr = Math.round(o.praemieMonat * 12 * 100) / 100;
    const kb = Math.round(kostenbeteiligung(kosten, o.franchise, regel, gruppe) * 100) / 100;
    return { franchise: o.franchise, praemieJahr, kostenbeteiligung: kb, total: Math.round((praemieJahr + kb) * 100) / 100 };
  });
  const min = Math.min(...z.map((x) => x.total));
  return z.map((x) => ({ ...x, guenstigste: x.total === min, mehr: Math.round((x.total - min) * 100) / 100 }));
}

/**
 * Bereiche der Gesundheitskosten, in denen jede Franchise am günstigsten ist.
 * Abtastung in Schritten (Standard CHF 50) von 0 bis «bis». Ergebnis: [{ franchise, von, bis }] (bis = null: auch darüber).
 */
export function guenstigsteBereiche(optionen, regel, gruppe, { bis = 20000, schritt = 50 } = {}) {
  const gueltig = optionen.filter((o) => o.praemieMonat != null && Number.isFinite(+o.praemieMonat));
  if (!gueltig.length) return [];
  const out = [];
  for (let k = 0; k <= bis; k += schritt) {
    let best = null;
    for (const o of gueltig) {
      const t = o.praemieMonat * 12 + kostenbeteiligung(k, o.franchise, regel, gruppe);
      // Bei Gleichstand die tiefere Franchise (weniger Risiko)
      if (!best || t < best.t - 0.005 || (Math.abs(t - best.t) <= 0.005 && o.franchise < best.f)) best = { f: o.franchise, t };
    }
    const letzte = out[out.length - 1];
    if (letzte && letzte.franchise === best.f) letzte.bis = k;
    else out.push({ franchise: best.f, von: k, bis: k });
  }
  out[out.length - 1].bis = null;
  return out;
}

/**
 * Schätzung der Monatsprämien aller Franchisen aus einer bekannten Prämie, unter der Annahme,
 * dass der Versicherer den höchsten zulässigen Rabatt gewährt (rabattMaxProzent des zusätzlichen Risikos).
 * Echte Prämien (priminfo.admin.ch, Offerte) können höher sein.
 */
export function schaetzePraemien(regel, gruppe, franchiseIst, praemieMonatIst) {
  const g = regel[gruppe], q = (regel.rabattMaxProzent ?? 0) / 100;
  const ordentlich = +praemieMonatIst + q * (franchiseIst - g.ordentlicheFranchise) / 12;
  return franchisen(regel, gruppe).map((f) => ({ franchise: f, praemieMonat: Math.max(0, Math.round((ordentlich - q * (f - g.ordentlicheFranchise) / 12) * 100) / 100) }));
}

/** Gruppe einer Person nach Geburtsjahr (Kind bis kindBisAlter im laufenden Jahr). Unbekannt → nach Rolle. */
export function gruppeFuer(person, regel, jahr) {
  if (person?.geburtsjahr) return jahr - person.geburtsjahr <= (regel.kindBisAlter ?? 18) ? "kinder" : "erwachsene";
  return person?.rolle === "kind" ? "kinder" : "erwachsene";
}

/** Aktive Grundversicherungen mit Franchise und Monatsprämie (aus dem Baustein, sonst aus der Police). */
export function grundversicherungen(policen) {
  const FAKTOR = { jaehrlich: 1, halbjaehrlich: 2, quartalsweise: 4, vierteljaehrlich: 4, monatlich: 12 };
  const out = [];
  for (const p of policen.filter((x) => x.status === "aktiv")) for (const b of p.bausteine ?? []) {
    if (b.sparte !== "kk_grund") continue;
    const jahr = b.praemie != null ? +b.praemie : (p.bausteine.length === 1 && p.praemie?.total != null ? p.praemie.total * (FAKTOR[p.praemie.periode] ?? 1) : null);
    out.push({ policeId: p.id, versicherer: p.versicherer, personen: p.versichertePersonen ?? [], franchise: b.details?.franchise ?? null, modell: b.details?.modell ?? null, praemieMonat: jahr != null ? Math.round(jahr / 12 * 100) / 100 : null });
  }
  return out;
}
