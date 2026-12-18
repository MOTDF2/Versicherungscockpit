// Synthetische Beispieldaten für das Vorschau-Artefakt. Keine echten Personen, Nummern oder Versicherer.
// Telefonnummern im Platzhalter-Format +41 00 …, Policen-Nummern frei erfunden.
const q = (dokument, seite, ziffer, zitat) => ({ dokument, seite, ziffer, zitat });
// Baustein-Prämie (bausteine[].praemie) = Jahresprämie, auch bei monatlicher Zahlung.
const d = (risiko, status, summe, selbstbehalt, quelle, extra = {}) => ({ risiko, status, summe, selbstbehalt, bedingungen: "", ausschluesse: "", quelle, sicherheit: quelle ? "sicher" : "unsicher", bestaetigt: !!quelle && extra.bestaetigt !== false, ...extra });
const stand = { erstellt: "2026-11-20T10:00:00", geaendert: "2026-11-20T10:00:00", geaendertVon: "app" };

/** Grundversicherung einer Person bzw. der Kinder. verlauf = Jahresprämien 2024–2026. */
function grund(id, versicherer, policeNr, personen, monat, franchise, verlauf) {
  const avb = `avb_2026-01-01_${id.split("-")[3]}.pdf`;
  return { [`policen/${id}`]: {
    schemaVersion: 1, id, status: "aktiv", ...stand,
    versicherer: { name: versicherer, hotline: versicherer.startsWith("Kasse") ? "+41 00 000 10 00" : "+41 00 000 40 00", assistance24h: versicherer.startsWith("Kasse") ? "+41 00 000 10 09" : "+41 00 000 40 09" },
    policeNr, versicherungsnehmer: personen[0].startsWith("Kind") ? "Mia Muster" : personen[0], versichertePersonen: personen,
    beginn: "2026-01-01", ablauf: "2026-12-31", kuendigung: { regel: "kvg_grund" },
    praemie: { total: monat, periode: "monatlich", zahlungsart: "LSV" }, praemienVerlauf: verlauf.map((total, i) => ({ jahr: 2024 + i, total })),
    bausteine: [{ sparte: "kk_grund", praemie: Math.round(monat * 1200) / 100, details: { franchise, modell: "Hausarzt" }, deckungen: [
      d("krankheit_ambulant", "gedeckt", null, franchise, q(avb, 4, "3.1", "Leistungen gemäss KVG nach Abzug von Franchise und Selbstbehalt")),
      d("spital_allgemein_wohnkanton", "gedeckt", null, null, q(avb, 5, "3.4", "allgemeine Abteilung eines Listenspitals im Wohnkanton")),
      d("unfall_heilungskosten", personen[0].startsWith("Kind") ? "gedeckt" : "nicht_gedeckt", null, null, q(avb, 2, "1.3", personen[0].startsWith("Kind") ? "Unfalldeckung eingeschlossen" : "Unfalldeckung sistiert (UVG über Arbeitgeber)")),
      d("rettung_transport", "teilweise", 5000, null, q(avb, 7, "3.9", "50 % der Rettungskosten, höchstens CHF 5'000 pro Jahr")),
    ] }],
    dokumente: [{ datei: avb, typ: "avb", gueltigAb: "2026-01-01", seiten: 18, scan: false }],
  } };
}

export function policen(hausrat) {
  const kkzAvb = "avb_2026-01-01_zusatz.pdf", mfAvb = "avb_2025-04-01_mf.pdf", rsAvb = "avb_2025-07-01_rs.pdf";
  return {
    "policen/2024-hausrat-musterversicherung-5678": hausrat,
    // Grundversicherung: je Person eine Police (zwei Kassen), Kinder gemeinsam – zeigt die zusammengefassten Spalten der Matrix.
    ...grund("2026-kk-grund-max-1001", "Kasse Muster AG", "KM-100.200", ["Max Muster"], 452.3, 2500, [5010, 5290, 5427.6]),
    ...grund("2026-kk-grund-mia-2001", "Gesundplus AG", "GP-55.100", ["Mia Muster"], 398.9, 1500, [4480, 4710, 4786.8]),
    ...grund("2026-kk-grund-kinder-1003", "Kasse Muster AG", "KM-100.210", ["Kind 1", "Kind 2"], 210.4, 0, [2310, 2420, 2524.8]),
    "policen/2026-kk-zusatz-kasse-muster-1002": {
      schemaVersion: 1, id: "2026-kk-zusatz-kasse-muster-1002", status: "aktiv", ...stand,
      versicherer: { name: "Kasse Muster AG", hotline: "+41 00 000 10 00", assistance24h: "+41 00 000 10 09" },
      policeNr: "KM-100.201", versicherungsnehmer: "Max Muster", versichertePersonen: ["Max Muster", "Mia Muster"],
      beginn: "2022-01-01", kuendigung: { regel: "vvg_standard", vertraglicheFrist: "3 Monate" },
      praemie: { total: 96.3, periode: "monatlich", zahlungsart: "LSV" }, praemienVerlauf: [{ jahr: 2024, total: 1110 }, { jahr: 2025, total: 1132.8 }, { jahr: 2026, total: 1155.6 }],
      bausteine: [{ sparte: "kk_zusatz", praemie: 1155.6, details: {}, deckungen: [
        d("spital_allgemein_ganze_schweiz", "gedeckt", null, null, q(kkzAvb, 3, "2.1", "allgemeine Abteilung in der ganzen Schweiz")),
        d("heilungskosten_ausland", "gedeckt", null, null, q(kkzAvb, 6, "4.2", "Notfallbehandlungen im Ausland unbegrenzt")),
        d("rettung_transport", "gedeckt", 30000, null, q(kkzAvb, 6, "4.3", "Rettung und Transport bis CHF 30'000")),
        d("zahnbehandlung", "unklar", null, null, null),
      ] }],
      dokumente: [{ datei: kkzAvb, typ: "avb", gueltigAb: "2026-01-01", seiten: 22, scan: false }],
    },
    "policen/2026-kk-zusatz-kinder-gesundplus-2002": {
      schemaVersion: 1, id: "2026-kk-zusatz-kinder-gesundplus-2002", status: "aktiv", ...stand,
      versicherer: { name: "Gesundplus AG", hotline: "+41 00 000 40 00", assistance24h: "+41 00 000 40 09" },
      policeNr: "GP-55.120", versicherungsnehmer: "Mia Muster", versichertePersonen: ["Kind 1", "Kind 2"],
      beginn: "2021-01-01", kuendigung: { regel: "vvg_standard", vertraglicheFrist: "3 Monate" },
      praemie: { total: 38.5, periode: "monatlich", zahlungsart: "LSV" }, praemienVerlauf: [{ jahr: 2024, total: 444 }, { jahr: 2025, total: 444 }, { jahr: 2026, total: 462 }],
      bausteine: [{ sparte: "kk_zusatz", praemie: 462, details: {}, deckungen: [
        d("zahnbehandlung", "teilweise", 3000, null, q("avb_2026-01-01_gp-zusatz.pdf", 4, "3.2", "Zahnstellungskorrekturen 75 %, höchstens CHF 3'000")),
        d("heilungskosten_ausland", "gedeckt", null, null, q("avb_2026-01-01_gp-zusatz.pdf", 6, "5.1", "Notfälle im Ausland unbegrenzt")),
        d("rettung_transport", "teilweise", 10000, null, q("avb_2026-01-01_gp-zusatz.pdf", 6, "5.3", "Rettung bis CHF 10'000")),
      ] }],
      dokumente: [{ datei: "avb_2026-01-01_gp-zusatz.pdf", typ: "avb", gueltigAb: "2026-01-01", seiten: 20, scan: false }],
    },
    "policen/2025-auto-fahrsicher-3344": {
      schemaVersion: 1, id: "2025-auto-fahrsicher-3344", status: "aktiv", ...stand,
      versicherer: { name: "Fahrsicher Versicherungen AG", hotline: "+41 00 000 20 00", schadenHotline: "+41 00 000 20 01", assistance24h: "+41 00 000 20 02" },
      policeNr: "FS-33.44.55", versicherungsnehmer: "Mia Muster", versichertePersonen: ["Mia Muster"],
      beginn: "2025-04-01", kuendigung: { regel: "vvg_standard", vertraglicheFrist: "3 Monate" },
      praemie: { total: 1245, periode: "jaehrlich", faellig: "01.04.", zahlungsart: "Rechnung" }, praemienVerlauf: [{ jahr: 2025, total: 1190 }, { jahr: 2026, total: 1245 }],
      bausteine: [{ sparte: "motorfahrzeug", praemie: 1245, details: { fahrzeug: "Personenwagen" }, deckungen: [
        d("mfz_haftpflicht", "gedeckt", 100000000, null, q(mfAvb, 3, "A1", "Haftpflicht bis CHF 100 Mio.")),
        d("mfz_kollision", "gedeckt", null, 1000, q(mfAvb, 9, "C1", "Vollkasko, Selbstbehalt CHF 1'000")),
        d("mfz_glasbruch", "gedeckt", null, 0, q(mfAvb, 7, "B4", "Glasbruch ohne Selbstbehalt")),
        d("mfz_parkschaden", "nicht_gedeckt", null, null, q(mfAvb, 2, "Übersicht", "Parkschaden nicht versichert")),
        d("pannenhilfe_assistance", "gedeckt", null, null, q(mfAvb, 12, "E1", "Pannenhilfe Schweiz und Europa rund um die Uhr")),
        d("klausel_grobfahrlaessigkeit", "bedingt", null, null, q(mfAvb, 15, "F3", "Verzicht auf Kürzung, ausser bei Fahrunfähigkeit"), { bestaetigt: false }),
      ] }],
      dokumente: [{ datei: mfAvb, typ: "avb", gueltigAb: "2025-04-01", seiten: 30, scan: false }],
    },
    "policen/2025-rechtsschutz-rechtklar-7788": {
      schemaVersion: 1, id: "2025-rechtsschutz-rechtklar-7788", status: "aktiv", ...stand,
      versicherer: { name: "RechtKlar AG", hotline: "+41 00 000 30 00" },
      policeNr: "RK-77.88", versicherungsnehmer: "Max Muster", versichertePersonen: [],
      beginn: "2025-07-01", kuendigung: { regel: "vvg_standard", vertraglicheFrist: "3 Monate" },
      praemie: { total: 340, periode: "jaehrlich", faellig: "01.07." },
      bausteine: [{ sparte: "rechtsschutz", praemie: 340, details: {}, deckungen: [
        d("recht_verkehr", "gedeckt", 300000, null, q(rsAvb, 4, "2.1", "Verkehrsrechtsschutz bis CHF 300'000")),
        d("recht_miete", "gedeckt", 300000, null, q(rsAvb, 5, "2.3", "Streitigkeiten aus Mietvertrag")),
        d("recht_arbeit", "gedeckt", 300000, null, q(rsAvb, 5, "2.4", "Arbeitsrecht als Arbeitnehmer")),
        d("recht_internet", "unklar", null, null, null),
      ] }],
      dokumente: [{ datei: rsAvb, typ: "avb", gueltigAb: "2025-07-01", seiten: 16, scan: false }],
    },
  };
}

export const texte = {
  "policen/2024-hausrat-musterversicherung-5678/texte/avb_2024-01-01_avb.txt":
`=== Seite 5 ===
B1 Feuer. Versichert sind Feuer, Rauch, Blitz und Explosion sowie Schäden durch abstürzende Luft- und Raumfahrzeuge.
=== Seite 12 ===
B3.2 Einfacher Diebstahl auswärts. Einfacher Diebstahl auswärts ist bis zur vereinbarten Summe versichert. Velos sind nur versichert, wenn sie abgeschlossen waren.
=== Seite 20 ===
D4 Grobfahrlässigkeit. Wir verzichten auf das Recht zur Leistungskürzung bei grobfahrlässig herbeigeführten Schäden, ausser bei Fahrunfähigkeit (Alkohol, Drogen).`,
  "policen/2025-auto-fahrsicher-3344/texte/avb_2025-04-01_mf.txt":
`=== Seite 7 ===
B4 Glasbruch. Versichert sind Bruchschäden an Windschutzscheibe, Seiten- und Heckscheiben. Kein Selbstbehalt bei Reparatur.
=== Seite 12 ===
E1 Pannenhilfe. Bei einer Panne in der Schweiz und in Europa organisieren wir rund um die Uhr Hilfe vor Ort, Abschleppen und Ersatzfahrzeug bis 3 Tage.`,
};

export const faelle = {
  "faelle/2026-11-velo-am-bahnhof-gestohlen/fall.json": {
    schemaVersion: 1, id: "2026-11-velo-am-bahnhof-gestohlen", art: "schadenfall", titel: "Velo am Bahnhof gestohlen", datum: "2026-11-28", ort: "Bahnhof Musterort",
    sachverhalt: "Das abgeschlossene Velo stand am Morgen am Bahnhof. Am Abend war es weg, das Schloss lag nicht mehr dort.",
    ergaenzungen: [], betroffenePersonen: ["Mia Muster"], schaetzungChf: 1400, risiko: "diebstahl_einfach_auswaerts",
    beurteilung: [{ policeId: "2024-hausrat-musterversicherung-5678", baustein: "hausrat", risiko: "diebstahl_einfach_auswaerts", status: "gedeckt", summe: 2000, selbstbehalt: 200,
      quelle: q("avb_2024-01-01_avb.pdf", 12, "B3.2", "Einfacher Diebstahl auswärts bis zur vereinbarten Summe"), sicherheit: "sicher" }],
    pflichten: [{ text: "Diebstahl bei der Polizei anzeigen", frist: "sofort", erledigt: true, quelle: "Sparte Hausratversicherung" },
      { text: "Kaufbeleg des Velos beilegen", frist: null, erledigt: false, quelle: "Sparte Hausratversicherung" }],
    rueckfragen: [{ frage: "War das Velo abgeschlossen?", antwort: "Ja, mit Bügelschloss." }],
    meldung: { an: "Musterversicherung AG", gemeldetAm: "2026-11-29", schadenNr: "S-2026-0815", entwurf: null },
    status: "gemeldet", abrechnung: { betrag: null, schadenChf: null, geprueft: false, bemerkung: "" },
    verlauf: [{ datum: "2026-11-28", text: "Fall erfasst" }, { datum: "2026-11-29", text: "Meldung erfasst (29.11.2026)" }],
  },
  "faelle/2026-12-was-waere-wenn-wasserschaden/fall.json": {
    schemaVersion: 1, id: "2026-12-was-waere-wenn-wasserschaden", art: "simulation", titel: "Was wäre wenn: Wasserschaden in der Wohnung", datum: "2026-12-10", ort: "",
    sachverhalt: "Die Waschmaschine läuft aus, das Parkett im Wohnzimmer und der Teppich sind nass.",
    ergaenzungen: [], betroffenePersonen: [], schaetzungChf: 6000, risiko: "wasser", beurteilung: [], pflichten: [], rueckfragen: [],
    meldung: {}, status: "offen", abrechnung: {}, verlauf: [{ datum: "2026-12-10", text: "Simulation erfasst" }],
  },
};
