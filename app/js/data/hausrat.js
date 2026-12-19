// Hausrat-Rechner: Versicherungssumme nach Richtwerten schätzen (rein, testbar). Richtwerte aus katalog/richtwerte.json.

/** Personenzahl laut Richtwert-Tabelle: Erwachsene 1, Kinder unter 14 Jahren ½ (Geburtsjahr unbekannt: Rolle «kind» = ½). */
export function personenZahl(profil, tabelle, jahr) {
  const ps = profil?.haushalt?.personen ?? [];
  let n = 0, unsicher = 0;
  for (const p of ps) {
    if (p.geburtsjahr) n += jahr - p.geburtsjahr <= (tabelle.kindHalbBisAlter ?? 13) ? 0.5 : 1;
    else if (p.rolle === "kind") { n += 0.5; unsicher++; }
    else n += 1;
  }
  return { personen: n || 1, unsicher };
}

/** Richtwert für Zimmer und Personen. Mehr Personen als in der Zeile vorgesehen → letzter Wert der Zeile (Hinweis). */
export function richtwert(tabelle, zimmer, personen) {
  const zeilen = tabelle.zeilen;
  const zeile = [...zeilen].reverse().find((z) => z.zimmer <= zimmer) ?? zeilen[0];
  const spalten = tabelle.personenSpalten;
  let i = spalten.findIndex((s) => s >= personen);
  if (i < 0) i = spalten.length - 1;
  const gekappt = i >= zeile.werte.length;
  return { wert: zeile.werte[Math.min(i, zeile.werte.length - 1)], zimmer: zeile.zimmer, personen: spalten[Math.min(i, zeile.werte.length - 1)], gekappt };
}

/** Schätzung total. eingabe: { zimmer, personen, standard, zusatz: { id: CHF }, reserveProzent } */
export function schaetzung(tabelle, eingabe) {
  const r = richtwert(tabelle, eingabe.zimmer, eingabe.personen);
  const faktor = tabelle.standard.find((s) => s.id === eingabe.standard)?.faktor ?? 1;
  const basis = Math.round(r.wert * faktor);
  const zusatz = Object.values(eingabe.zusatz ?? {}).reduce((s, v) => s + (Math.max(0, +v) || 0), 0);
  const prozent = eingabe.reserveProzent ?? tabelle.reserveProzent ?? 0;
  const reserve = Math.round((basis + zusatz) * prozent / 100);
  const total = Math.ceil((basis + zusatz + reserve) / 1000) * 1000;
  return { richtwert: r, faktor, basis, zusatz, reserve, reserveProzent: prozent, total };
}

/** Summe der Versicherungssummen aller aktiven Hausrat-Bausteine. */
export function versicherungssumme(policen) {
  let summe = 0, anzahl = 0;
  for (const p of policen.filter((x) => x.status === "aktiv")) for (const b of p.bausteine ?? []) {
    if (b.sparte === "hausrat" && b.details?.versicherungssumme != null) { summe += +b.details.versicherungssumme; anzahl++; }
  }
  return anzahl ? summe : null;
}

/** Unterversicherung: Entschädigung im Verhältnis Versicherungssumme zu Wert (ohne Verzicht auf Unterversicherung). */
export function unterversicherung(wert, summe, schaden = 10000) {
  if (!wert || summe == null) return null;
  const quote = Math.min(1, summe / wert);
  return { quote, prozent: Math.round(quote * 100), schaden, entschaedigung: Math.round(schaden * quote), fehlbetrag: Math.max(0, wert - summe) };
}
