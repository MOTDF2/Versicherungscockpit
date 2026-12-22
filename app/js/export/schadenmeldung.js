// Schadenmeldungs-Paket: ein PDF mit den Angaben zum Fall, dem Sachverhalt im Wortlaut (Regel 7: nie umformuliert) und der Belegliste.
// Interne Angaben (Beurteilung, Deckung, Rückrechnung, Verlauf) kommen nicht hinein.
import { PdfDokument, A4, nichtDarstellbar } from "./pdf.js";
import { chf, datum, heuteIso } from "../util/format.js";

const ART = { bild: "Foto, unten eingefügt", pdf: "PDF, separat beilegen", heic: "Foto (HEIC), separat beilegen", andere: "separat beilegen" };

/** belege: Einträge aus listeBelege, Fotos zusätzlich mit { jpeg, breite, hoehe }. sparten: Namen der betroffenen Bausteine. */
export function schadenmeldungPdf({ fall, police = null, belege = [], sparten = [], heute = heuteIso() }) {
  if (fall.art !== "schadenfall") throw new Error("Simulationen werden nicht gemeldet.");
  const d = new PdfDokument({ rand: 50, titel: `Schadenmeldung ${fall.titel}` });
  const titel = (t) => { d.abstand(8); d.platz(40); d.absatz(t, { groesse: 12.5, fett: true, abstand: 3 }); };
  d.absatz("Schadenmeldung", { groesse: 20, fett: true, abstand: 2 });
  d.absatz(fall.titel, { groesse: 12, abstand: 8 });
  const zeilen = [
    ["An", fall.meldung?.an || police?.versicherer?.name], ["Police", [police?.policeNr, sparten.join(", ")].filter(Boolean).join(" · ")],
    ["Versicherungsnehmer/in", police?.versicherungsnehmer], ["Schaden-Nr.", fall.meldung?.schadenNr],
    ["Datum des Ereignisses", datum(fall.datum)], ["Ort", fall.ort], ["Betroffene Personen", (fall.betroffenePersonen ?? []).join(", ")],
    ["Geschätzter Schaden", fall.schaetzungChf != null ? chf(fall.schaetzungChf) : null],
  ].filter(([, v]) => v && v !== "–");
  d.tabelle([{ titel: "Angabe", breite: 1.2 }, { titel: "", breite: 3 }], zeilen, { groesse: 10 });
  titel("Sachverhalt");
  d.absatz(fall.sachverhalt, { groesse: 10.5, abstand: 4 });
  for (const x of fall.ergaenzungen ?? []) { d.absatz(`Ergänzung vom ${datum(x.datum)}`, { groesse: 10, fett: true, abstand: 1 }); d.absatz(x.text, { groesse: 10.5, abstand: 4 }); }
  const antworten = (fall.rueckfragen ?? []).filter((r) => r.antwort);
  if (antworten.length) {
    titel("Weitere Angaben");
    for (const r of antworten) { d.absatz(r.frage, { groesse: 10, fett: true, abstand: 1 }); d.absatz(r.antwort, { groesse: 10.5, abstand: 4 }); }
  }
  titel(`Belege (${belege.length})`);
  if (belege.length) d.tabelle([{ titel: "Nr.", breite: 0.4 }, { titel: "Datei", breite: 2 }, { titel: "Beschreibung", breite: 2.4 }, { titel: "Form", breite: 1.6 }],
    belege.map((b, i) => [String(i + 1), b.datei, b.beschreibung || "–", b.art === "bild" && !b.jpeg ? "Foto, separat beilegen" : ART[b.art]]));
  else d.absatz("Keine Belege beigelegt.", { groesse: 10 });
  d.abstand(26); d.platz(30);
  d.absatz("Ort, Datum: ______________________________     Unterschrift: ______________________________", { groesse: 10 });

  belege.forEach((b, i) => {
    if (!b.jpeg) return;
    const maxB = d.nutzbreite, maxH = (A4.hoehe - 2 * d.rand) / 2 - 40;
    const f = Math.min(maxB / b.breite, maxH / b.hoehe, 1), w = b.breite * f, h = b.hoehe * f;
    if (!d.fotoseite) { d.neueSeite(); d.fotoseite = true; } else d.platz(h + 34);
    d.absatz(`Beleg ${i + 1}: ${b.datei}${b.beschreibung ? " – " + b.beschreibung : ""}`, { groesse: 10, fett: true, abstand: 4 });
    d.bild(b.jpeg, b.breite, b.hoehe, w, h); d.abstand(12);
  });
  d.fusszeile((i, n) => `Schadenmeldung ${fall.titel} · erstellt ${datum(heute)} · Seite ${i}/${n}`);
  return d.bytes();
}

/** Zeichen im Wortlaut, die das PDF nicht darstellen kann (z. B. Emojis) und deshalb als «?» erscheinen. */
export function fehlendeZeichen(fall) {
  return nichtDarstellbar([fall.titel, fall.sachverhalt, ...(fall.ergaenzungen ?? []).map((x) => x.text), ...(fall.rueckfragen ?? []).map((r) => r.antwort)].filter(Boolean).join(" "));
}
