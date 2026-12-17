// M12 Notfallblatt.pdf: 1 Seite A4, gut lesbar auf dem Handy. Keine Beträge, keine AHV-Nr., keine Adressen, keine Geburtsdaten.
import { PdfDokument } from "./pdf.js";
import { datum, heuteIso } from "../util/format.js";
import { redact } from "../util/redact.js";

export const NOTRUFE = [["112", "Notruf international"], ["117", "Polizei"], ["118", "Feuerwehr"], ["144", "Sanität"], ["1414", "Rega"], ["145", "Tox Info Suisse"]];
const KK = new Set(["kk_grund", "kk_zusatz"]);

/** Beträge und Personendaten entfernen: CHF-Beträge, Zahlen mit Apostroph-Tausendertrennung, AHV, IBAN, Karten, Geburtsdaten. */
export function ohneBetraege(text) {
  const t = String(text ?? "")
    .replace(/(?:CHF|Fr\.)\s*[\d'’.,]+[.–-]*/gi, "")
    .replace(/[\d'’.,]+\s*(?:CHF|Franken)/gi, "")
    .replace(/\b\d{1,3}(?:['’]\d{3})+(?:\.\d+)?\b/g, "")
    .replace(/\bCHF\b/gi, "");
  return redact(t, { ahv: true, iban: true, karten: true, geburtsdaten: true }).text.replace(/\s{2,}/g, " ").trim();
}

/** Inhalt als Daten (rein, testbar). */
export const FELDER = { sparte: "Sparte", versicherer: "Versicherer", policeNr: "Policen-Nr.", versichertePersonKk: "Vornamen bei Krankenkasse", hotline: "Hotline", schadenHotline: "Schaden-Hotline", assistance24h: "24h-Assistance", sofortmassnahmen: "Sofortmassnahmen" };

export function notfallInhalt({ policen, katalog, heute = heuteIso(), felder = Object.keys(FELDER) }) {
  const f = new Set(felder);
  const sp = (id) => katalog.sparten.find((s) => s.id === id);
  const eintraege = [], massnahmen = new Map();
  for (const p of policen.filter((x) => x.status === "aktiv")) {
    const sparten = (p.bausteine ?? []).map((b) => b.sparte);
    if (sparten.length && sparten.every((s) => sp(s)?.notfall?.anzeigen === false)) continue;
    const v = p.versicherer ?? {};
    const vornamen = sparten.some((s) => KK.has(s)) ? (p.versichertePersonen ?? []).map((n) => String(n).trim().split(/\s+/)[0]).filter(Boolean) : [];
    eintraege.push({
      titel: ohneBetraege([f.has("sparte") ? sparten.map((s) => sp(s)?.name ?? s).join(" + ") : null, f.has("versicherer") ? v.name ?? "?" : null].filter(Boolean).join(" · ") || "Police"),
      policeNr: f.has("policeNr") ? ohneBetraege(p.policeNr ?? "") || "–" : null, versichert: f.has("versichertePersonKk") ? vornamen.join(", ") : "",
      nummern: [["Hotline", f.has("hotline") && v.hotline], ["Schaden", f.has("schadenHotline") && v.schadenHotline], ["24h-Assistance", f.has("assistance24h") && v.assistance24h]].filter(([, n]) => n).map(([k, n]) => [k, ohneBetraege(n)]),
    });
    if (f.has("sofortmassnahmen")) for (const s of sparten) {
      const d = sp(s);
      if (d?.notfall?.anzeigen !== false && d?.notfall?.sofortmassnahmen?.length && !massnahmen.has(d.name)) massnahmen.set(d.name, d.notfall.sofortmassnahmen.slice(0, 3).map(ohneBetraege));
    }
  }
  return { stand: datum(heute), eintraege, massnahmen: [...massnahmen.entries()], notrufe: NOTRUFE };
}

function zeichne(inhalt, g) {
  const d = new PdfDokument({ rand: 34, titel: "Notfallblatt Versicherungen" });
  const dunkel = [0.05, 0.3, 0.36];
  d.rechteck(0, 841.89 - 64, 595.28, 64, dunkel);
  d.text(34, 841.89 - 30, "Notfallblatt Versicherungen", { groesse: 15, fett: true, farbe: [1, 1, 1] });
  d.text(34, 841.89 - 54, `Stand: ${inhalt.stand}`, { groesse: 20, fett: true, farbe: [1, 1, 1] });
  d.y = 841.89 - 64 - 14;
  const nb = (t) => String(t).replace(/ /g, "\u00a0"); // geschütztes Leerzeichen: kein Umbruch innerhalb einer Nummer
  d.absatz("Notrufnummern: " + inhalt.notrufe.map(([n, t]) => nb(`${n} ${t}`)).join(" · "), { groesse: g + 1, fett: true, abstand: 6 });
  d.trennlinie();
  for (const e of inhalt.eintraege) {
    d.absatz(e.titel, { groesse: g + 1.5, fett: true, abstand: 1 });
    const info = [e.policeNr ? nb(`Policen-Nr. ${e.policeNr}`) : null, e.versichert ? `Versichert: ${e.versichert}` : null].filter(Boolean);
    if (info.length) d.absatz(info.join("   ·   "), { groesse: g, abstand: 0 });
    if (e.nummern.length) d.absatz(e.nummern.map(([k, n]) => nb(`${k}: ${n}`)).join("   ·   "), { groesse: g, fett: true, abstand: 5 });
    else d.abstand(5);
  }
  if (!inhalt.eintraege.length) d.absatz("Keine aktiven Policen erfasst.", { groesse: g });
  if (inhalt.massnahmen.length) { d.trennlinie(); d.absatz("Sofortmassnahmen", { groesse: g + 1.5, fett: true, abstand: 2 }); }
  for (const [name, liste] of inhalt.massnahmen) {
    d.absatz(name, { groesse: g, fett: true, abstand: 0 });
    for (const m of liste) d.absatz("• " + m, { groesse: g, einzug: 8, abstand: 0 });
    d.abstand(3);
  }
  d.fusszeile(() => `Versicherungs-Cockpit · Stand ${inhalt.stand} · ohne Beträge und Personendaten`);
  return d;
}

/** PDF-Bytes; Schrift wird verkleinert, bis alles auf eine Seite passt (mind. 7 pt). */
export function notfallblattPdf(daten) {
  const inhalt = notfallInhalt(daten);
  let d;
  for (const g of [13, 12, 11, 10, 9, 8, 7]) { d = zeichne(inhalt, g); if (d.seiten.length === 1) break; }
  return { bytes: d.bytes(), seiten: d.seiten.length, inhalt };
}
