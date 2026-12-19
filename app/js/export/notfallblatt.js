// M12 Notfallblatt.pdf: 1 Seite A4, gut lesbar auf dem Handy. Keine Beträge, keine AHV-Nr., keine Adressen, keine Geburtsdaten.
import { PdfDokument, breite } from "./pdf.js";
import { datum, heuteIso } from "../util/format.js";
import { redact } from "../util/redact.js";
import { kurzname } from "../util/versicherer.js";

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

/** Nummer vergleichbar machen: nur Ziffern, +41/0041 → 0. */
const nummerKey = (n) => String(n).replace(/[^\d+]/g, "").replace(/^(\+|00)41/, "0");

export function notfallInhalt({ policen, katalog, heute = heuteIso(), felder = Object.keys(FELDER) }) {
  const f = new Set(felder);
  const sp = (id) => katalog.sparten.find((s) => s.id === id);
  const gruppen = new Map(), massnahmen = new Map();
  for (const p of policen.filter((x) => x.status === "aktiv")) {
    const sparten = (p.bausteine ?? []).map((b) => b.sparte);
    if (sparten.length && sparten.every((s) => sp(s)?.notfall?.anzeigen === false)) continue;
    const v = p.versicherer ?? {};
    const name = ohneBetraege(kurzname(v) ?? "") || "Versicherer unbekannt";
    if (!gruppen.has(name)) gruppen.set(name, { name, policen: [], versichert: new Set(), nummern: new Map() });
    const g = gruppen.get(name);
    const spText = sparten.map((s) => sp(s)?.name ?? s).join(" + ");
    const nr = f.has("policeNr") ? ohneBetraege(p.policeNr ?? "") : "";
    if (f.has("sparte") || nr) g.policen.push([f.has("sparte") ? spText : null, nr || null].filter(Boolean).join(": "));
    if (f.has("versichertePersonKk") && sparten.some((s) => KK.has(s)))
      for (const n of p.versichertePersonen ?? []) { const vn = String(n).trim().split(/\s+/)[0]; if (vn) g.versichert.add(vn); }
    for (const [feld, label, wert] of [["hotline", "Hotline", v.hotline], ["schadenHotline", "Schaden", v.schadenHotline], ["assistance24h", "24h-Assistance", v.assistance24h]]) {
      if (!f.has(feld) || !wert) continue;
      const n = ohneBetraege(wert), key = nummerKey(n) || n;
      if (!g.nummern.has(key)) g.nummern.set(key, { nummer: n, labels: [] });
      const x = g.nummern.get(key); if (!x.labels.includes(label)) x.labels.push(label);
    }
    if (f.has("sofortmassnahmen")) for (const s of sparten) {
      const d = sp(s);
      if (d?.notfall?.anzeigen !== false && d?.notfall?.sofortmassnahmen?.length && !massnahmen.has(d.name)) massnahmen.set(d.name, d.notfall.sofortmassnahmen.slice(0, 3).map(ohneBetraege));
    }
  }
  const versicherer = [...gruppen.values()].map((g) => ({
    name: f.has("versicherer") ? g.name : g.policen.join(", ") || "Police",
    policen: [...new Set(g.policen)].filter(Boolean),
    versichert: [...g.versichert].join(", "),
    nummern: [...g.nummern.values()].map((x) => [x.labels.join(" / "), x.nummer]),
  })).sort((a, b) => a.name.localeCompare(b.name, "de"));
  return { stand: datum(heute), versicherer, massnahmen: [...massnahmen.entries()], notrufe: NOTRUFE };
}

const GRAU = [0.4, 0.4, 0.4], DUNKEL = [0.05, 0.3, 0.36], ROT = [0.72, 0.1, 0.1];

function zeichne(inhalt, g) {
  const d = new PdfDokument({ rand: 34, titel: "Notfallblatt Versicherungen" });
  const nb = d.nutzbreite, R = d.rand;
  d.rechteck(0, 841.89 - 64, 595.28, 64, DUNKEL);
  d.text(R, 841.89 - 30, "Notfallblatt Versicherungen", { groesse: 15, fett: true, farbe: [1, 1, 1] });
  d.text(R, 841.89 - 54, `Stand: ${inhalt.stand}`, { groesse: 20, fett: true, farbe: [1, 1, 1] });
  d.y = 841.89 - 64 - 12;

  // Notrufnummern als Kacheln (3 pro Zeile)
  d.absatz("Notruf", { groesse: g + 1.5, fett: true, farbe: ROT, abstand: 3 });
  const sp = 3, gap = 6, kb = (nb - gap * (sp - 1)) / sp, gz = g + 8, gl = g - 1, kh = gz * 1.05 + gl * 1.3 + 12;
  inhalt.notrufe.forEach(([n, t], i) => {
    const x = R + (i % sp) * (kb + gap);
    if (i % sp === 0) { if (i) d.y -= kh + gap; d.platz(kh); }
    d.rechteck(x, d.y - kh, kb, kh, [0.99, 0.93, 0.92]);
    d.text(x + 8, d.y - 6 - gz * 0.85, n, { groesse: gz, fett: true, farbe: ROT });
    d.text(x + 8, d.y - kh + 7, t, { groesse: gl, farbe: [0.2, 0.2, 0.2] });
  });
  d.y -= kh + 12;

  // Versicherer: links Name und Policen, rechts die Nummern (je Nummer einmal)
  d.absatz("Versicherer und Hotlines", { groesse: g + 1.5, fett: true, farbe: DUNKEL, abstand: 2 });
  d.linie(R, d.y, R + nb, d.y, { dicke: 0.8, farbe: DUNKEL });
  const lb = nb * 0.44, rx = R + nb * 0.47, rb = nb * 0.53, gk = g - 1.5;
  for (const e of inhalt.versicherer) {
    const start = d.y - 4;
    d.y = start;
    d.absatz(e.name, { groesse: g + 1, fett: true, breite: lb, abstand: 0 });
    for (const p of e.policen) d.absatz(p, { groesse: gk, farbe: GRAU, breite: lb, abstand: 0 });
    if (e.versichert) d.absatz(`Versichert: ${e.versichert}`, { groesse: gk, farbe: GRAU, breite: lb, abstand: 0 });
    const linksY = d.y;
    let y = start;
    const lw = Math.max(0, ...e.nummern.map(([k]) => breite(k, gk))) + 10;
    for (const [k, n] of e.nummern) {
      const lh = (g + 1) * 1.3;
      y -= lh;
      d.text(rx, y + 3, k, { groesse: gk, farbe: GRAU });
      d.text(rx + Math.min(lw, rb * 0.45), y + 3, n, { groesse: g + 1, fett: true });
    }
    if (!e.nummern.length) { y -= g * 1.3; d.text(rx, y + 3, "keine Nummer erfasst", { groesse: gk, farbe: GRAU }); }
    d.y = Math.min(linksY, y) - 5;
    if (d.y < R) d.neueSeite(); // Überlauf → zweite Seite; notfallblattPdf verkleinert dann die Schrift
    d.linie(R, d.y, R + nb, d.y, { dicke: 0.3 });
  }
  if (!inhalt.versicherer.length) d.absatz("Keine aktiven Policen erfasst.", { groesse: g });

  if (inhalt.massnahmen.length) { d.abstand(8); d.absatz("Sofortmassnahmen", { groesse: g + 1.5, fett: true, farbe: DUNKEL, abstand: 2 }); }
  for (const [name, liste] of inhalt.massnahmen) {
    d.absatz(name, { groesse: g, fett: true, abstand: 0 });
    for (const m of liste) d.absatz("• " + m, { groesse: g - 0.5, einzug: 8, abstand: 0 });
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
