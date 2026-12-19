// M12 Uebersicht.pdf: Policen, Prämien (abschaltbar), Kündigungstermine, nächste Fristen, offene Befunde. Ohne Dokumenttexte.
import { PdfDokument } from "./pdf.js";
import { chf, datum, heuteIso } from "../util/format.js";
import { kuendigung } from "../data/fristen.js";
import { kurzname } from "../util/versicherer.js";

const PERIODE = { jaehrlich: 1, halbjaehrlich: 2, vierteljaehrlich: 4, monatlich: 12 };
const STUFE = { rot: "Lücke/Pflicht", orange: "Doppelt/Sparen", gelb: "prüfen", blau: "Info" };

export function uebersichtPdf({ policen, katalog, befunde = [], fristen = [], mitBetraegen = true, heute = heuteIso() }) {
  const d = new PdfDokument({ titel: "Übersicht Versicherungen" });
  const sp = (id) => katalog.sparten.find((s) => s.id === id)?.name ?? id;
  d.absatz("Übersicht Versicherungen", { groesse: 18, fett: true, abstand: 0 });
  d.absatz(`Stand: ${datum(heute)}`, { groesse: 12, fett: true, abstand: 8 });

  const aktiv = policen.filter((p) => p.status === "aktiv");
  const spalten = [{ titel: "Versicherer", breite: 2 }, { titel: "Sparten", breite: 3 }, { titel: "Policen-Nr.", breite: 1.6 },
    ...(mitBetraegen ? [{ titel: "Prämie/Jahr", breite: 1.4, rechts: true }] : []), { titel: "Kündigung eintreffend bis", breite: 1.8 }];
  let total = 0;
  const zeilen = aktiv.map((p) => {
    const k = kuendigung(p, katalog, heute);
    const jahr = p.praemie?.total != null ? p.praemie.total * (PERIODE[p.praemie.periode] ?? 1) : null;
    if (jahr != null) total += jahr;
    return [kurzname(p.versicherer) ?? p.id, (p.bausteine ?? []).map((b) => sp(b.sparte)).join(", "), p.policeNr ?? "–",
      ...(mitBetraegen ? [jahr != null ? chf(jahr) : "–"] : []),
      k?.spaetestens ? `${datum(k.spaetestens)} (auf ${datum(k.termin)})${k.sicherheit === "unsicher" ? " ?" : ""}` : "unbekannt"];
  });
  d.absatz(`Aktive Policen (${aktiv.length})`, { groesse: 13, fett: true, abstand: 4 });
  d.tabelle(spalten, zeilen);
  if (mitBetraegen) d.absatz(`Total Prämien pro Jahr: ${chf(total)}`, { groesse: 11, fett: true, abstand: 10 });

  const bald = fristen.filter((f) => f.tage != null && f.tage >= 0 && f.tage <= 90);
  d.absatz("Fristen der nächsten 90 Tage", { groesse: 13, fett: true, abstand: 4 });
  if (bald.length) d.tabelle([{ titel: "Datum", breite: 1 }, { titel: "Tage", breite: 0.6, rechts: true }, { titel: "Was", breite: 5 }],
    bald.map((f) => [datum(f.datum), String(f.tage), f.titel + (f.art === "praemie" && mitBetraegen && f.betrag ? ` (${chf(f.betrag)})` : "")]));
  else d.absatz("Keine.", { abstand: 10 });

  const offen = befunde.filter((b) => !b.quittiert);
  d.absatz(`Offene Befunde (${offen.length})`, { groesse: 13, fett: true, abstand: 4 });
  if (offen.length) d.tabelle([{ titel: "Stufe", breite: 1.2 }, { titel: "Befund", breite: 5 }], offen.map((b) => [STUFE[b.stufe] ?? b.stufe, b.titel]));
  else d.absatz("Keine.");
  d.fusszeile((i, n) => `Versicherungs-Cockpit · Übersicht · Stand ${datum(heute)} · Seite ${i}/${n}`);
  return { bytes: d.bytes(), seiten: d.seiten.length };
}
