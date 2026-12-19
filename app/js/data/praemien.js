// M13 Prämien: Entwicklung über die Jahre und Jahresauszug für die Steuererklärung (gruppiert nach steuerKategorie der Sparte).
// Die App sagt nichts zur Abzugsfähigkeit; massgebend ist die Wegleitung des Kantons.
import { heuteIso } from "../util/format.js";
import { kurzname } from "../util/versicherer.js";

export const PERIODE = { jaehrlich: 1, halbjaehrlich: 2, vierteljaehrlich: 4, monatlich: 12 };
export const KATEGORIE = { krankenversicherung: "Krankenversicherung (Grund und Zusatz)", lebensversicherung: "Lebensversicherung", saeule_3a: "Säule 3a",
  ueber_lohn: "Über den Lohn abgerechnet", uebrige: "Übrige Versicherungen" };

export const jahresPraemie = (p) => (p.praemie?.total != null ? Math.round(p.praemie.total * (PERIODE[p.praemie.periode] ?? 1) * 100) / 100 : null);

/** Verlauf je Police: praemienVerlauf plus aktuelle Jahresprämie für das laufende Jahr (falls nicht erfasst). */
export function verlauf(policen, heute = heuteIso()) {
  const jahr = Number(heute.slice(0, 4));
  return policen.map((p) => {
    const punkte = [...(p.praemienVerlauf ?? [])].map((v) => ({ jahr: v.jahr, total: v.total }));
    const akt = jahresPraemie(p);
    if (p.status === "aktiv" && akt != null && !punkte.some((x) => x.jahr === jahr)) punkte.push({ jahr, total: akt, aktuell: true });
    punkte.sort((a, b) => a.jahr - b.jahr);
    const v = punkte.length >= 2 ? Math.round(((punkte.at(-1).total - punkte[0].total) / punkte[0].total) * 1000) / 10 : null;
    return { policeId: p.id, name: kurzname(p.versicherer) ?? p.id, status: p.status, sparten: (p.bausteine ?? []).map((b) => b.sparte), punkte, veraenderungProzent: v };
  }).filter((x) => x.punkte.length);
}

/** Prämie einer Police für ein Jahr: aus praemienVerlauf, sonst aktuelle Jahresprämie fürs laufende Jahr. */
function betragImJahr(p, jahr, heute) {
  const v = (p.praemienVerlauf ?? []).find((x) => x.jahr === jahr);
  if (v) return { betrag: v.total, quelle: "Prämienverlauf" };
  if (p.status === "aktiv" && jahr === Number(heute.slice(0, 4)) && jahresPraemie(p) != null) return { betrag: jahresPraemie(p), quelle: "aktuelle Prämie" };
  return null;
}

/** Jahresauszug: Zeilen je Police und Kategorie. Bei Policen mit mehreren Kategorien Aufteilung nach Baustein-Prämien (markiert als aufgeteilt). */
export function jahresauszug(policen, katalog, jahr, heute = heuteIso()) {
  const kat = (sparte) => katalog.sparten.find((s) => s.id === sparte)?.steuerKategorie ?? "uebrige";
  const zeilen = [];
  for (const p of policen) {
    const b = betragImJahr(p, jahr, heute);
    if (!b) continue;
    const anteile = new Map();
    for (const bs of p.bausteine ?? []) anteile.set(kat(bs.sparte), (anteile.get(kat(bs.sparte)) ?? 0) + (bs.praemie ?? 0));
    const summe = [...anteile.values()].reduce((s, x) => s + x, 0);
    const kats = [...anteile.keys()];
    if (kats.length <= 1 || !summe) {
      zeilen.push({ kategorie: kats[0] ?? "uebrige", policeId: p.id, versicherer: kurzname(p.versicherer) ?? p.id, policeNr: p.policeNr ?? "", sparten: (p.bausteine ?? []).map((x) => x.sparte), betrag: b.betrag, quelle: b.quelle, aufgeteilt: false });
    } else {
      let rest = b.betrag;
      kats.forEach((k, i) => {
        const teil = i === kats.length - 1 ? Math.round(rest * 100) / 100 : Math.round((b.betrag * anteile.get(k)) / summe * 100) / 100;
        rest -= teil;
        zeilen.push({ kategorie: k, policeId: p.id, versicherer: kurzname(p.versicherer) ?? p.id, policeNr: p.policeNr ?? "", sparten: (p.bausteine ?? []).filter((x) => kat(x.sparte) === k).map((x) => x.sparte), betrag: teil, quelle: b.quelle, aufgeteilt: true });
      });
    }
  }
  const reihenfolge = Object.keys(KATEGORIE);
  zeilen.sort((a, b) => reihenfolge.indexOf(a.kategorie) - reihenfolge.indexOf(b.kategorie) || a.versicherer.localeCompare(b.versicherer, "de"));
  const summen = {};
  for (const z of zeilen) summen[z.kategorie] = Math.round(((summen[z.kategorie] ?? 0) + z.betrag) * 100) / 100;
  return { jahr, zeilen, summen, total: Math.round(zeilen.reduce((s, z) => s + z.betrag, 0) * 100) / 100 };
}

/** CSV für Excel (Schweiz): Semikolon, UTF-8 mit BOM, Beträge mit Punkt als Dezimaltrennzeichen. */
export function auszugCsv(a, spartenName = (x) => x) {
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const z = [["Jahr", "Kategorie", "Versicherer", "Policen-Nr.", "Sparten", "Prämie CHF", "Grundlage"].map(q).join(";")];
  for (const r of a.zeilen) z.push([a.jahr, KATEGORIE[r.kategorie] ?? r.kategorie, r.versicherer, r.policeNr, r.sparten.map(spartenName).join(", "), r.betrag.toFixed(2), r.quelle + (r.aufgeteilt ? ", aufgeteilt nach Bausteinen" : "")].map((x, i) => (i === 5 ? x : q(x))).join(";"));
  for (const [k, s] of Object.entries(a.summen)) z.push([a.jahr, `Summe ${KATEGORIE[k] ?? k}`, "", "", "", s.toFixed(2), ""].map((x, i) => (i === 5 ? x : q(x))).join(";"));
  z.push([a.jahr, "Total", "", "", "", a.total.toFixed(2), ""].map((x, i) => (i === 5 ? x : q(x))).join(";"));
  return "\ufeff" + z.join("\r\n") + "\r\n";
}

/** Veränderung zum Vorjahr (bzw. zum letzten erfassten Jahr davor) für die Zusatzspalte. */
export function vorjahr(alt, neu) {
  if (!alt || !alt.total) return { extra: "–", extraKlasse: "muted" };
  const pz = Math.round(((neu.total - alt.total) / alt.total) * 1000) / 10;
  const text = `${pz > 0 ? "+" : ""}${pz.toFixed(1)} %${neu.jahr - alt.jahr > 1 ? ` seit ${alt.jahr}` : ""}`;
  return { extra: text, extraKlasse: pz > 0 ? "teurer" : pz < 0 ? "guenstiger" : "muted" };
}
