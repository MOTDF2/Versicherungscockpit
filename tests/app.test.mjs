// Automatische Tests ohne Browser: node tests/app.test.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { redact } from "../app/js/util/redact.js";
import { chf, datum, heuteIso } from "../app/js/util/format.js";
import { createMockHost } from "../app/js/host/mock.js";
import { einrichten, istEingerichtet, ladePolicen, STRUKTUR } from "../app/js/data/ordner.js";
import { writeJson, readJson, inPapierkorb } from "../app/js/data/store.js";
import { ladeStandard, kopiereStandard, ladeEigene, merge } from "../app/js/data/katalog.js";
import { kennzahlen } from "../app/js/data/kennzahlen.js";
import { pruefeEingang, auftragEinlesen } from "../app/js/data/eingang.js";
import { pruefePolice } from "../app/js/data/schema.js";
import { speicherePolice, bestaetigeDeckung, aendereDeckung, aenderePolice, archiviere } from "../app/js/data/police.js";
import { periode, bausteinJahr } from "../app/js/util/periode.js";
import { gleichePerson } from "../app/js/util/person.js";
import { speichereProfil } from "../app/js/data/profil.js";
import { dateiHinweise } from "../app/js/data/pruefung.js";
import { listeBelege, belegAusEingang, belegHinzufuegen, belegInPapierkorb, freierName } from "../app/js/data/belege.js";
import { schadenmeldungPdf, fehlendeZeichen } from "../app/js/export/schadenmeldung.js";
import { backupHinweis } from "../app/js/data/backup.js";
import { doppelAnzahl } from "../app/js/data/regeln.js";
import { log } from "../app/js/data/store.js";
import { leseFrist } from "../app/js/data/fristen.js";
import { swDateien } from "../scripts/sw-dateien.mjs";
import { sha256 } from "../app/js/util/hash.js";
import { apply } from "../app/js/data/jsonlogic.js";
import { kontext, auswerten, mitQuittierungen, anzahlJePerson } from "../app/js/data/regeln.js";
import { tokens, seiten, baueIndex, suche } from "../app/js/util/search.js";
import { ladeIndex } from "../app/js/data/texte.js";
import { kuendigung, fristen, spaetestensEingang, stufe, ics, naechstesDatum } from "../app/js/data/fristen.js";
import { bewerte, vergleiche } from "../app/js/data/offerten.js";
import { vergleicheFassungen, avbChecks, betraege } from "../app/js/data/avb.js";
import { PdfDokument, umbrechen, kodiere } from "../app/js/export/pdf.js";
import { notfallblattPdf, notfallInhalt, ohneBetraege } from "../app/js/export/notfallblatt.js";
import { uebersichtPdf } from "../app/js/export/uebersicht.js";
import { exportieren, exportInhalte, DATEIEN } from "../app/js/export/export.js";
import { lesekopieHtml } from "../app/js/export/lesekopie.js";
import { kvgRegel, franchisen, kostenbeteiligung, vergleich, guenstigsteBereiche, schaetzePraemien, gruppeFuer, grundversicherungen } from "../app/js/data/franchise.js";
import { personenZahl, richtwert, schaetzung, versicherungssumme, unterversicherung } from "../app/js/data/hausrat.js";
import { bereichsAmpel, bereicheDesBefunds, ampelText } from "../app/js/data/lebensbereiche.js";
import { verlauf, jahresauszug, auszugCsv, jahresPraemie, vorjahr } from "../app/js/data/praemien.js";
import { jahrescheck, auftragJahrescheck } from "../app/js/data/jahrescheck.js";
import { kuendigungsbrief, briefHinweise } from "../app/js/data/brief.js";
import { backup } from "../app/js/data/backup.js";
import { neuerFall, pruefeFall, speichereFall, ladeFaelle, checklisteVorschlaege, nachrechnen, brauchtFachperson, auftragFall, auftragFrage, mitVerlauf, fallInPapierkorb } from "../app/js/data/fall.js";

const APP = new URL("../app/", import.meta.url);
const laden = async (p) => JSON.parse(await readFile(new URL(p, APP), "utf8"));
let n = 0; const test = async (name, fn) => { await fn(); n++; console.log("ok -", name); };

await test("Schwärzung", () => {
  const r = redact("AHV 756.1234.5678.97, IBAN CH93 0076 2011 6238 5295 7, Karte 4111 1111 1111 1111, geb. 01.02.1980");
  assert.ok(!/756\.1234|CH93|4111/.test(r.text));
  assert.ok(r.text.includes("01.02.1980"));
  assert.ok(redact("Police 12.345.678, Tel +41 00 000 00 00").text.includes("12.345.678"));
});

await test("Formate CH", () => {
  assert.equal(chf(1234.5), "CHF 1'234.50");
  assert.equal(chf(80000, { dezimal: false }), "CHF 80'000");
  assert.equal(datum("2026-12-31"), "31.12.2026");
  assert.match(heuteIso(), /^\d{4}-\d{2}-\d{2}$/);
});

await test("M1 Ordnerstruktur anlegen, Bestehendes bleibt", async () => {
  const h = createMockHost({ "_system/profil.json": '{"schemaVersion":1,"eigen":true}' });
  assert.equal(await istEingerichtet(h), false);
  const neu = await einrichten(h);
  for (const d of STRUKTUR) assert.ok(await h.exists(d), d);
  assert.ok(neu.includes("_system/einstellungen.json"));
  assert.ok(!neu.includes("_system/profil.json"));
  assert.equal((await readJson(h, "_system/profil.json")).eigen, true);
  assert.ok((await h.readText("_system/log.jsonl")).includes("ordner.eingerichtet"));
  assert.equal(await istEingerichtet(h), true);
});

await test("Schreiben prüft schemaVersion, Papierkorb statt Löschen", async () => {
  const h = createMockHost();
  await assert.rejects(writeJson(h, "x.json", { a: 1 }), /schemaVersion/);
  await writeJson(h, "policen/a/police.json", { schemaVersion: 1, id: "a" });
  const ziel = await inPapierkorb(h, "policen/a/police.json");
  assert.ok(ziel.startsWith("_papierkorb/"));
  assert.ok(!(await h.exists("policen/a/police.json")));
});

const std = await ladeStandard(laden);

await test("Katalog: Standard vollständig, Prüfung ohne Fehlalarm", () => {
  const k = merge(std, { sparten: [], risiken: [], regeln: { kuendigung: [], fristen: [], pruefung: [] }, lebensereignisse: [] });
  assert.equal(k.sparten.length, 11);
  assert.deepEqual(k.warnungen, []);
});

await test("M1 Abnahme: eigene Sparte reise.json erscheint ohne Codeänderung", async () => {
  const h = createMockHost();
  await einrichten(h);
  assert.equal(await kopiereStandard(h, std, "test-1"), true);
  assert.equal(await kopiereStandard(h, std, "test-1"), false);
  assert.ok(await h.exists("_system/katalog/standard/sparten/hausrat.json"));
  await h.writeText("_system/katalog/eigene/sparten/reise.json", JSON.stringify(std.vorlage));
  const k = merge(std, await ladeEigene(h));
  const reise = k.sparten.find((s) => s.id === "reise");
  assert.ok(reise && reise._eigen);
  assert.equal(k.sparten.length, 12);
  assert.deepEqual(k.warnungen, []);
});

await test("Katalog: deaktiviert blendet aus, eigene Regel überschreibt", async () => {
  const h = createMockHost();
  await einrichten(h);
  await h.writeText("_system/katalog/eigene/sparten/cyber.json", JSON.stringify({ schemaVersion: 1, id: "cyber", deaktiviert: true }));
  await h.writeText("_system/katalog/eigene/regeln.json", JSON.stringify({ schemaVersion: 1, pruefung: [{ id: "R-TIERHALTER", deaktiviert: true }, { id: "R-TEST", stufe: "blau", wenn: { ">": [{ var: "profil.wohnen.hausratNeuwertChf" }, { var: "sparte.hausrat.details.versicherungssumme" }] } }] }));
  const k = merge(std, await ladeEigene(h));
  assert.ok(!k.sparten.some((s) => s.id === "cyber"));
  assert.ok(!k.regeln.pruefung.some((r) => r.id === "R-TIERHALTER"));
  assert.ok(k.warnungen.some((w) => w.includes("R-TEST") && w.includes("!!")));
});

await test("M3 Abnahme: Kennzahlen stimmen mit police.json", async () => {
  const p = await laden("beispiele/police.beispiel.json");
  const h = createMockHost();
  await writeJson(h, `policen/${p.id}/police.json`, p);
  await h.writeText("policen/kaputt/police.json", "{nicht json");
  const { policen, fehler } = await ladePolicen(h);
  assert.equal(policen.length, 1); assert.equal(fehler.length, 1);
  const k = kennzahlen(policen, "2027-08-01");
  assert.equal(k.total, 612.4);
  assert.deepEqual(k.jeSparte.map((x) => [x.sparte, x.wert]), [["hausrat", 410.2], ["privathaftpflicht", 202.2]]);
  assert.equal(k.naechste.length, 1);         // 30.09.2027 liegt 60 Tage nach dem 01.08.2027
  assert.equal(k.naechste[0].tage, 60);
  assert.equal(kennzahlen(policen, "2027-06-01").naechste.length, 0);
  assert.equal(k.offen.length, 2);            // grobfahrlässigkeit unbestätigt + elektronik unsicher
  assert.equal(kennzahlen(policen, "2026-06-01").diesesJahr - kennzahlen(policen, "2026-06-01").vorjahr, 612.4 - 605);
});

const marken = (t) => t.map((x, i) => `=== Seite ${i + 1} ===\n${x}`).join("\n\n");
const fakeExtrahiere = async (bytes) => {
  const s = new TextDecoder().decode(bytes);
  if (s.startsWith("SCAN")) return { seiten: 2, texte: ["", " "], scan: true };
  return { seiten: 1, texte: [s], scan: false };
};

await test("M2 Eingang: neu, Scan, Duplikat, kein PDF, Schwärzung, Index", async () => {
  const bytes = (s) => new TextEncoder().encode(s);
  const h = createMockHost({
    "_eingang/Police Hausrat.pdf": bytes("Police 99.111.222 AHV 756.1234.5678.97 Hausrat"),
    "_eingang/Z-Kopie.pdf": bytes("Police 99.111.222 AHV 756.1234.5678.97 Hausrat"),
    "_eingang/Scan.pdf": bytes("SCAN"),
    "_eingang/notiz.txt": "hallo",
    "_eingang/Alt.pdf": bytes("alt"),
  });
  await einrichten(h);
  const bekannt = { id: "x", _ordner: "policen/x", dokumente: [{ datei: "alt.pdf", typ: "police", sha256: await sha256(bytes("alt")) }] };
  const r = await pruefeEingang(h, { policen: [bekannt], extrahiere: fakeExtrahiere, mitSeitenmarken: marken });
  const st = Object.fromEntries(r.map((e) => [e.datei, e.status]));
  assert.deepEqual(st, { "Alt.pdf": "duplikat", "Z-Kopie.pdf": "duplikat", "notiz.txt": "kein-pdf", "Police Hausrat.pdf": "neu", "Scan.pdf": "scan" });
  assert.equal(r.find((e) => e.datei === "Alt.pdf").duplikatVon, "policen/x/dokumente/alt.pdf");
  const txt = await h.readText("_system/eingang/Police Hausrat.pdf.txt");
  assert.ok(txt.startsWith("=== Seite 1 ===") && txt.includes("[AHV-NR]") && !txt.includes("756.1234"));
  assert.ok((await readJson(h, "_system/index.json")).eingang["Scan.pdf"].scan);
  // zweiter Lauf: unveränderte Dateien werden nicht neu gelesen
  let aufrufe = 0;
  await pruefeEingang(h, { policen: [bekannt], extrahiere: async (b) => { aufrufe++; return fakeExtrahiere(b); }, mitSeitenmarken: marken });
  assert.equal(aufrufe, 0);
  const a = auftragEinlesen(r, { datenordner: "Versicherungen" });
  assert.ok(a.includes("_eingang/Police Hausrat.pdf") && a.includes("_eingang/Scan.pdf") && !a.includes("Z-Kopie.pdf") && !a.includes("notiz.txt"));
  assert.equal(auftragEinlesen(r.filter((e) => e.status === "duplikat")), "");
});

await test("Schema police.json", async () => {
  const p = await laden("beispiele/police.beispiel.json");
  assert.deepEqual(pruefePolice(p), []);
  const kaputt = JSON.parse(JSON.stringify(p)); kaputt.status = "weg"; kaputt.bausteine[0].deckungen[0].status = "vielleicht"; kaputt.bausteine[0].deckungen[0].quelle = null;
  const f = pruefePolice(kaputt);
  assert.equal(f.length, 3);
});

await test("M4 Abnahme: Änderung an Deckung mit geaendertVon hand protokolliert", async () => {
  const p = await laden("beispiele/police.beispiel.json");
  const h = createMockHost(); await einrichten(h);
  await writeJson(h, `policen/${p.id}/police.json`, p);
  let [pol] = (await ladePolicen(h)).policen;
  assert.throws(() => aendereDeckung(pol, 0, 0, { summe: 1 }), /Bestätigte/);   // Regel 2
  const r = aendereDeckung(pol, 0, 0, { summe: 90000 }, { bestaetigteUeberschreiben: true });
  pol = await speicherePolice(h, r.police, { aktion: "deckung.geaendert", details: r.details });
  const gespeichert = await readJson(h, `policen/${p.id}/police.json`);
  assert.equal(gespeichert.bausteine[0].deckungen[0].summe, 90000);
  assert.equal(gespeichert.bausteine[0].deckungen[0].geaendertVon, "hand");
  assert.equal(gespeichert.geaendertVon, "hand");
  assert.ok(!("_ordner" in gespeichert));
  const logZeile = (await h.readText("_system/log.jsonl")).trim().split("\n").map(JSON.parse).at(-1);
  assert.equal(logZeile.wer, "hand"); assert.match(logZeile.details, /summe: 80000 → 90000/);
  // Bestätigen und allgemeine Felder
  const b = bestaetigeDeckung(pol, 0, 3);
  assert.equal(b.police.bausteine[0].deckungen[3].bestaetigt, true);
  const g = aenderePolice(pol, { "versicherer.hotline": "+41 00 000 00 09", notizen: "Test" });
  assert.match(g.details, /hotline/);
  await assert.rejects(speicherePolice(h, { ...g.police, status: "falsch" }), /ungültig/);
});

await test("M4 Archivieren verschiebt Ordner, nichts geht verloren", async () => {
  const p = await laden("beispiele/police.beispiel.json");
  const h = createMockHost(); await einrichten(h);
  await writeJson(h, `policen/${p.id}/police.json`, p);
  await h.writeText(`policen/${p.id}/dokumente/police.pdf`, "PDF");
  const [pol] = (await ladePolicen(h)).policen;
  const ziel = await archiviere(h, pol, "gekuendigt");
  assert.equal(ziel, `archiv/${p.id}`);
  assert.ok(!(await h.exists(`policen/${p.id}/police.json`)));
  assert.equal(await h.readText(`archiv/${p.id}/dokumente/police.pdf`), "PDF");
  assert.equal((await readJson(h, `archiv/${p.id}/police.json`)).status, "gekuendigt");
});

await test("JSON-Logic wie json-logic-js", () => {
  const d = { a: { b: 3 }, leer: [], n: null };
  assert.equal(apply({ var: "a.b" }, d), 3);
  assert.equal(apply({ var: "x.y" }, d), null);
  assert.equal(apply({ var: ["x", 7] }, d), 7);
  assert.equal(apply({ "!!": { var: "leer" } }, d), false);
  assert.equal(apply({ ">": [95000, { var: "n" }] }, d), true);          // die bekannte Falle
  assert.equal(apply({ and: [{ "!!": { var: "n" } }, { ">": [95000, { var: "n" }] }] }, d), false);
  assert.equal(apply({ "==": [{ var: "a.b" }, "3"] }, d), true);
  assert.equal(apply({ if: [false, 1, { or: [0, "x"] }] }, d), "x");
  assert.equal(apply({ in: ["b", ["a", "b"]] }, d), true);
  assert.throws(() => apply({ foo: [1] }, d), /Unbekannter/);
});

const katalogStd = merge(std, { sparten: [], risiken: [], regeln: { kuendigung: [], fristen: [], pruefung: [] }, lebensereignisse: [] });
const beispielPolice = await laden("beispiele/police.beispiel.json");
const beispielProfil = await laden("beispiele/profil.beispiel.json");
const erwartet = await laden("beispiele/befunde.erwartet.json");

await test("Abnahme Etappe 2: Beispieldaten ergeben genau befunde.erwartet.json", () => {
  const b = auswerten(katalogStd, kontext({ policen: [beispielPolice], profil: beispielProfil, katalog: katalogStd, heute: "2026-12-20" }), { policen: [beispielPolice] });
  const ids = [...new Set(b.map((x) => x.regel))].sort();
  assert.deepEqual(ids, [...erwartet.befunde].sort());
  for (const nicht of erwartet.nichtErwartet) assert.ok(!ids.includes(nicht), nicht);
  const uv = b.find((x) => x.regel === "R-HAUSRAT-UNTERVERSICHERUNG");
  assert.equal(uv.bezug.policeId, beispielPolice.id);
});

await test("M5 Abnahme: UVG-NBU + KVG-Unfalldeckung → R-UVG-KVG-SISTIERUNG", () => {
  const kk = { schemaVersion: 1, id: "2026-kk_grund-test-0001", status: "aktiv", bausteine: [{ sparte: "kk_grund", praemie: 400, details: { unfalldeckung: "eingeschlossen" }, deckungen: [] }] };
  const b = auswerten(katalogStd, kontext({ policen: [beispielPolice, kk], profil: beispielProfil, katalog: katalogStd }));
  assert.ok(b.some((x) => x.regel === "R-UVG-KVG-SISTIERUNG" && x.bezug.policeId === kk.id));
});

await test("M6 Abnahme: E-Bike ohne Velo-/Diebstahldeckung → R-VELO-OHNE-DECKUNG", () => {
  const p = JSON.parse(JSON.stringify(beispielPolice));
  p.bausteine[0].deckungen = p.bausteine[0].deckungen.filter((d) => d.risiko !== "diebstahl_einfach_auswaerts");
  const profil = { ...beispielProfil, mobilitaet: { ...beispielProfil.mobilitaet, velos: 0, eBikes: 1 } };
  const b = auswerten(katalogStd, kontext({ policen: [p], profil, katalog: katalogStd }));
  const r = b.find((x) => x.regel === "R-VELO-OHNE-DECKUNG");
  assert.equal(r?.stufe, "rot");
});

await test("Doppeldeckung: Schaden orange, Summe blau, bedingt gelb", () => {
  const zweite = { schemaVersion: 1, id: "2025-karten-test-0002", status: "aktiv", bausteine: [{ sparte: "karten_mitgliedschaften", praemie: 0, details: {}, deckungen: [
    { risiko: "diebstahl_einfach_auswaerts", status: "bedingt", bedingungen: "nur mit Karte bezahlt", sicherheit: "sicher", quelle: { dokument: "k.pdf", seite: 2 }, bestaetigt: true },
    { risiko: "feuer", status: "gedeckt", sicherheit: "sicher", quelle: { dokument: "k.pdf", seite: 3 }, bestaetigt: true } ] }] };
  const b = auswerten(katalogStd, kontext({ policen: [beispielPolice, zweite], profil: beispielProfil, katalog: katalogStd }));
  const d = b.filter((x) => x.regel === "G-DOPPEL-SCHADEN");
  assert.deepEqual(d.map((x) => x.bezug.risiko).sort(), ["diebstahl_einfach_auswaerts", "feuer"]);
  assert.ok(d.every((x) => x.stufe === "orange"));
  assert.ok(b.some((x) => x.regel === "G-BEDINGT" && x.bezug.risiko === "diebstahl_einfach_auswaerts"));
});

await test("Quittierung bleibt bei gleichen Daten, verfällt bei geänderten", () => {
  const ktx = kontext({ policen: [beispielPolice], profil: beispielProfil, katalog: katalogStd });
  const b1 = mitQuittierungen(auswerten(katalogStd, ktx), null);
  const uv = b1.find((x) => x.regel === "R-HAUSRAT-UNTERVERSICHERUNG");
  uv.quittiert = { am: "2026-12-21", begruendung: "Unterversicherungsverzicht vorhanden" };
  const alt = { befunde: b1 };
  const b2 = mitQuittierungen(auswerten(katalogStd, ktx), alt);
  assert.ok(b2.find((x) => x.regel === "R-HAUSRAT-UNTERVERSICHERUNG").quittiert);
  const profil2 = { ...beispielProfil, wohnen: { ...beispielProfil.wohnen, hausratNeuwertChf: 120000 } };
  const b3 = mitQuittierungen(auswerten(katalogStd, kontext({ policen: [beispielPolice], profil: profil2, katalog: katalogStd })), alt);
  assert.equal(b3.find((x) => x.regel === "R-HAUSRAT-UNTERVERSICHERUNG").quittiert, null);
});

await test("Fingerabdrücke eindeutig, auch bei gleicher bedingter Deckung in zwei Bausteinen", () => {
  const d = { risiko: "diebstahl_einfach_auswaerts", status: "bedingt", bedingungen: "x", sicherheit: "sicher", quelle: { dokument: "k.pdf", seite: 2 }, bestaetigt: true };
  const p = { schemaVersion: 1, id: "2025-doppel-test-0003", status: "aktiv", bausteine: [
    { sparte: "karten_mitgliedschaften", praemie: 0, details: {}, deckungen: [d] },
    { sparte: "karten_mitgliedschaften", praemie: 0, details: {}, deckungen: [d] }] };
  const b = mitQuittierungen(auswerten(katalogStd, kontext({ policen: [beispielPolice, p], profil: beispielProfil, katalog: katalogStd })), null);
  const fps = b.map((x) => x.fingerabdruck);
  assert.ok(fps.every((f) => typeof f === "string" && f));
  assert.equal(new Set(fps).size, fps.length);
});

await test("Quittierung überlebt Datumswechsel", () => {
  const k1 = kontext({ policen: [beispielPolice], profil: beispielProfil, katalog: katalogStd, heute: "2026-12-17" });
  const b1 = mitQuittierungen(auswerten(katalogStd, k1), null);
  b1.forEach((x) => (x.quittiert = { am: "2026-12-17", begruendung: "bewusst so" }));
  const k2 = kontext({ policen: [beispielPolice], profil: beispielProfil, katalog: katalogStd, heute: "2026-12-18" });
  const b2 = mitQuittierungen(auswerten(katalogStd, k2), { befunde: b1 });
  assert.ok(b2.every((x) => x.quittiert));
});

// ---------- Etappe 3 ----------
const AVB_TEXT = `=== Seite 1 ===
Allgemeine Versicherungsbedingungen Hausrat und Privathaftpflicht (synthetisch).
=== Seite 4 ===
Ziff. B3 Einfacher Diebstahl auswärts: Versichert ist der Diebstahl ausserhalb der Wohnung. Velos sind nur versichert, wenn sie abgeschlossen waren.
=== Seite 9 ===
Ziff. D2 Privathaftpflicht: Versichert sind Schäden, die versicherte Personen Dritten zufügen, auch durch urteilsunfähige Kinder. Beschädigung eines Handys eines Kollegen ist gedeckt.
=== Seite 12 ===
Ziff. F1 Pflichten im Schadenfall: Diebstahl ist sofort der Polizei zu melden. Der Schaden ist innert 14 Tagen zu melden. Kontakt Max Muster, AHV 756.1234.5678.97.`;

await test("Suche: Tokens normalisieren Umlaute und Endungen", () => {
  assert.deepEqual(tokens("Diebstähle der Velos"), tokens("Diebstahl Velo"));
  assert.equal(seiten(AVB_TEXT).length, 4);
  assert.equal(seiten(AVB_TEXT)[2].seite, 9);
});

await test("M7: BM25 findet die richtige Seite", async () => {
  const h = createMockHost({ "policen/2024-hausrat-musterversicherung-5678/texte/avb_2024-01-01_muster.txt": AVB_TEXT });
  const { index, seiten: n, dokumente } = await ladeIndex(h, [{ ...beispielPolice, _ordner: "policen/2024-hausrat-musterversicherung-5678" }]);
  assert.equal(n, 4); assert.equal(dokumente, 1);
  const t1 = suche(index, "Kind beschädigt Handy eines Kollegen – wer zahlt?");
  assert.equal(t1[0].seite, 9);
  assert.ok(t1[0].auszug.includes("Handy"));
  const t2 = suche(index, "Velo am Bahnhof gestohlen, Meldefrist Polizei");
  assert.ok([4, 12].includes(t2[0].seite));
  assert.deepEqual(suche(index, "Zahnarzt Kieferorthopädie"), []);
});

await test("M7: Frage für Claude ist geschwärzt und enthält Fundstellen-Hinweise", async () => {
  const idx = baueIndex(seiten(AVB_TEXT).map((s) => ({ ...s, policeId: "x", ordner: "policen/x", versicherer: "Muster", dokument: "avb" })));
  const t = suche(idx, "Pflichten Schadenfall Polizei melden");
  const text = auftragFrage("Was muss ich bei Diebstahl tun? Meine AHV 756.1234.5678.97", t.slice(0, 2), { datenordner: "Versicherungscockpit" });
  assert.ok(text.includes("Ablauf B"));
  assert.ok(text.includes("policen/x/texte/avb.txt, Seite 12"));
  assert.ok(!text.includes("756.1234"));
  assert.ok(text.includes("[AHV-NR]"));
});

await test("M8 Abnahme: «Velo auswärts gestohlen» → Checkliste mit Polizeirapport und Meldefrist", async () => {
  const fall = neuerFall({ titel: "Velo am Bahnhof gestohlen", datum: "2026-12-14", ort: "Bahnhof", sachverhalt: "Velo war abgeschlossen am Bahnhof, am Abend weg.", schaetzungChf: 1200, risiko: "diebstahl_einfach_auswaerts" });
  assert.deepEqual(pruefeFall(fall), []);
  assert.equal(fall.id, "2026-12-velo-am-bahnhof-gestohlen");
  const v = checklisteVorschlaege(fall, [beispielPolice], katalogStd);
  assert.ok(v.some((x) => /Polizeirapport/.test(x.text)));
  assert.ok(v.some((x) => /Meldung innert Frist/.test(x.text)));
  assert.ok(v.every((x) => x.quelle === "Sparte Hausratversicherung"));
  const mit = { ...fall, pflichten: v };
  assert.equal(checklisteVorschlaege(mit, [beispielPolice], katalogStd).length, 0);
});

await test("M8: Sachverhalt wird nie umgeschrieben, Fall wird gespeichert und protokolliert", async () => {
  const h = createMockHost({});
  const f = neuerFall({ titel: "Test", datum: "2026-12-01", sachverhalt: "Original" });
  await speichereFall(h, f);
  const geaendert = { ...structuredClone(f), sachverhalt: "Schöner formuliert" };
  await assert.rejects(() => speichereFall(h, geaendert, { alt: f }), /nicht umgeschrieben/);
  const ok = mitVerlauf(f, "Status: gemeldet"); ok.status = "gemeldet";
  await speichereFall(h, ok, { alt: f });
  const { faelle } = await ladeFaelle(h);
  assert.equal(faelle[0].status, "gemeldet");
  assert.equal(faelle[0].sachverhalt, "Original");
  assert.ok(await h.exists("faelle/2026-12-test/belege"));
  assert.ok((await h.readText("_system/log.jsonl")).includes("fall.geaendert"));
});

await test("M8: Abrechnung nachrechnen (Limite, Selbstbehalt, Differenz)", () => {
  const f = neuerFall({ titel: "Velo", datum: "2026-12-14", sachverhalt: "x", schaetzungChf: 2600 });
  f.beurteilung = [{ policeId: "p", baustein: "hausrat", risiko: "diebstahl_einfach_auswaerts", status: "gedeckt", summe: 2000, selbstbehalt: 200, quelle: { dokument: "avb", seite: 4 }, sicherheit: "sicher" }];
  f.abrechnung.betrag = 1500;
  const r = nachrechnen(f);
  assert.equal(r.erwartet, 1800);
  assert.equal(r.differenz, -300);
  assert.ok(r.hinweise.some((h) => /Summe\/Limite/.test(h)));
  assert.ok(r.hinweise.some((h) => /Weniger erhalten/.test(h)));
  assert.equal(nachrechnen({ ...f, beurteilung: [] }).ok, false);
  const vorl = nachrechnen({ ...f, beurteilung: [], risiko: "diebstahl_einfach_auswaerts" }, [beispielPolice]);
  assert.equal(vorl.erwartet, 1800);
  assert.ok(vorl.hinweise.some((h) => /Vorläufig/.test(h)));
  assert.equal(brauchtFachperson(f), false);
  assert.equal(brauchtFachperson({ ...f, status: "abgelehnt" }), true);
  assert.equal(brauchtFachperson({ ...f, schaetzungChf: 8000 }), true);
});

await test("M8: Auftrag Fall nennt fall.json, Redlichkeit, kein Sachverhalt im Chat-Text", () => {
  const f = neuerFall({ titel: "Handy Kollege", datum: "2026-12-10", sachverhalt: "Geheimer Wortlaut mit IBAN CH93 0076 2011 6238 5295 7" });
  const t = auftragFall(f, { datenordner: "Versicherungscockpit" });
  assert.ok(t.includes("faelle/2026-12-handy-kollege/fall.json"));
  assert.ok(t.includes("nie umformulieren"));
  assert.ok(!t.includes("Geheimer Wortlaut"));
  const s = auftragFall({ ...f, art: "simulation" });
  assert.ok(!s.includes("Entwurf der Schadenmeldung"));
});

// ---------- Etappe 4 ----------
const pol = (x) => ({ schemaVersion: 1, id: "2025-hausrat-test-0001", status: "aktiv", versicherer: { name: "Test AG" }, bausteine: [{ sparte: "hausrat", deckungen: [] }], ...x });

await test("M11 Abnahme: Ablauf 31.12., 3 Monate Frist → spätestens 30.09., Erinnerung ab 90 Tagen", () => {
  const p = pol({ beginn: "2025-01-01", ablauf: "2026-12-31", kuendigung: { regel: "vvg_standard", vertraglicheFrist: "3 Monate" } });
  const k = kuendigung(p, katalogStd, "2026-06-01");
  assert.equal(k.termin, "2026-12-31");
  assert.equal(k.spaetestens, "2026-09-30");
  assert.equal(spaetestensEingang("2027-06-30", 3), "2027-03-31");
  const f = fristen({ policen: [p], katalog: katalogStd, heute: "2026-07-02" }).find((x) => x.art === "kuendigung");
  assert.equal(f.tage, 90); assert.equal(stufe(f.tage), 90);
  assert.equal(stufe(91), null); assert.equal(stufe(25), 30); assert.equal(stufe(3), 7);
  // nach dem 30.09. → nächstes Jahr
  assert.equal(kuendigung(p, katalogStd, "2026-10-01").termin, "2027-12-31");
});

await test("M11: VVG ohne Ablauf erst ab Ende 3. Vertragsjahr; KVG letzter Arbeitstag November", () => {
  const p = pol({ beginn: "2025-04-01", kuendigung: {} });
  const k = kuendigung(p, katalogStd, "2025-05-01");
  assert.equal(k.termin, "2028-03-31"); assert.equal(k.spaetestens, "2027-12-31"); assert.equal(k.sicherheit, "unsicher");
  const kk = pol({ beginn: "2020-01-01", bausteine: [{ sparte: "kk_grund", details: { modell: "hmo", ordentlicheFranchise: false }, deckungen: [] }] });
  const kg = kuendigung(kk, katalogStd, "2026-10-01");
  assert.equal(kg.termin, "2026-12-31"); assert.equal(kg.spaetestens, "2026-11-30");
  const kk2 = pol({ beginn: "2020-01-01", bausteine: [{ sparte: "kk_grund", details: { modell: "standard", ordentlicheFranchise: true }, deckungen: [] }] });
  assert.equal(kuendigung(kk2, katalogStd, "2026-01-15").termin, "2026-06-30");
});

await test("M11: Prämie, Offerte, Fall-Fristen und Fristen.ics", () => {
  assert.equal(naechstesDatum("01.01.", "2026-12-17"), "2027-01-01");
  const p = pol({ beginn: "2024-01-01", ablauf: "2026-12-31", praemie: { total: 500, faellig: "01.04." }, kuendigung: { vertraglicheFrist: "3 Monate" } });
  const fall = { id: "f1", art: "schadenfall", titel: "Velo", status: "offen", pflichten: [{ text: "Meldung", frist: "2026-12-28", erledigt: false }] };
  const l = fristen({ policen: [p], offerten: [{ id: "o1", gueltigBis: "2027-01-31" }], faelle: [fall], katalog: katalogStd, heute: "2026-12-17" });
  assert.deepEqual(l.map((x) => x.art).sort(), ["fall", "kuendigung", "offerte", "praemie"]);
  const t = ics(l, { stand: new Date("2026-12-17T10:00:00Z") });
  assert.ok(t.startsWith("BEGIN:VCALENDAR\r\n") && t.trim().endsWith("END:VCALENDAR"));
  assert.equal((t.match(/BEGIN:VEVENT/g) ?? []).length, 4);
  assert.ok(t.includes("DTSTART;VALUE=DATE:20261228"));
  assert.ok(t.includes("TRIGGER:-P90D"));
  assert.ok(t.split("\r\n").every((z) => z.length <= 75));
});

await test("M9 Abnahme: höherer Selbstbehalt in der Offerte → «schlechter»", () => {
  const offerte = { ...structuredClone(beispielPolice), id: "2027-hausrat-andere-0001", vergleichMit: beispielPolice.id, gueltigBis: "2027-01-31", praemie: { total: 550 } };
  offerte.bausteine[0].deckungen.find((d) => d.risiko === "diebstahl_einfach_auswaerts").selbstbehalt = 500;
  const v = vergleiche(offerte, beispielPolice, katalogStd, "2026-12-17");
  const z = v.zeilen.find((x) => x.risiko === "diebstahl_einfach_auswaerts");
  assert.equal(z.bewertung, "schlechter");
  assert.equal(v.zeilen.find((x) => x.thema === "Prämie pro Jahr").bewertung, "besser");
  assert.ok(v.zaehl.schlechter >= 1);
  assert.ok(v.hinweise.some((h) => /Verschlechterung/.test(h)));
  assert.equal(bewerte({ status: "gedeckt", summe: 2000, selbstbehalt: 200 }, { status: "gedeckt", summe: 5000, selbstbehalt: 500 }), "anders");
  assert.equal(bewerte({ status: "bedingt" }, { status: "gedeckt" }), "besser");
  assert.equal(bewerte({ status: "gedeckt" }, null), "schlechter");
});

await test("M10 Abnahme: AVB neu mit gesenkter Limite → roter Befund", async () => {
  const alt = "=== Seite 3 ===\nB3 Einfacher Diebstahl auswärts: Entschädigung bis CHF 5'000 pro Ereignis.\nB4 Selbstbehalt CHF 200.\n";
  const neu = "=== Seite 3 ===\nB3 Einfacher Diebstahl auswärts: Entschädigung bis CHF 2'000 pro Ereignis.\nB4 Selbstbehalt CHF 200.\nB5 Neu: Assistance.\n";
  const r = vergleicheFassungen(alt, neu);
  assert.equal(r.aenderungen[0].stufe, "rot");
  assert.match(r.aenderungen[0].titel, /Limite gesenkt/);
  assert.ok(r.aenderungen.some((a) => a.art === "neu"));
  assert.ok(!r.aenderungen.some((a) => a.ziffer === "B4"));
  const p = { ...structuredClone(beispielPolice), _ordner: "policen/x", dokumente: [
    { typ: "avb", datei: "avb_2024-01-01_muster.pdf", gueltigAb: "2024-01-01" }, { typ: "avb", datei: "avb_2027-01-01_muster.pdf", gueltigAb: "2027-01-01" }] };
  const h = createMockHost({ "policen/x/texte/avb_2024-01-01_muster.txt": alt, "policen/x/texte/avb_2027-01-01_muster.txt": neu });
  const checks = await avbChecks(h, [p]);
  const b = auswerten(katalogStd, kontext({ policen: [p], profil: beispielProfil, katalog: katalogStd }), { avb: checks, policen: [p] });
  const rot = b.find((x) => x.regel === "G-AVB-VERSCHLECHTERUNG");
  assert.equal(rot.stufe, "rot"); assert.match(rot.titel, /Limite gesenkt/);
  assert.deepEqual(betraege("Fr. 200.– und 5 000 Franken"), [200, 5000]);
});

// ---------- Etappe 5 ----------
/** Text aus unseren PDFs (Hex-Strings in unkomprimierten Content-Streams, Windows-1252). */
function pdfText(bytes) {
  const s = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  const dec = new TextDecoder("windows-1252");
  return [...s.matchAll(/<([0-9a-f]+)> Tj/g)].map((m) => dec.decode(new Uint8Array(m[1].match(/../g).map((h) => parseInt(h, 16))))).join("\n");
}

await test("PDF: gültige Struktur, Umlaute, Umbruch", () => {
  const d = new PdfDokument({ titel: "T" });
  d.absatz("Grüezi «Müller» – Prämie", { groesse: 12 });
  const b = d.bytes(), s = new TextDecoder("latin1").decode(b);
  assert.ok(s.startsWith("%PDF-1.4")); assert.ok(s.trimEnd().endsWith("%%EOF"));
  const xref = Number(s.match(/startxref\n(\d+)/)[1]);
  assert.ok(s.slice(xref).startsWith("xref"));
  for (const m of s.matchAll(/^(\d{10}) 00000 n $/gm)) assert.match(s.slice(Number(m[1])), /^\d+ 0 obj/);
  assert.ok(pdfText(b).includes("Grüezi «Müller» – Prämie"));
  assert.deepEqual(kodiere("ä€"), [0xe4, 0x80]);
  assert.ok(umbrechen("Wort ".repeat(100), 200, 10).length > 5);
});

const npolice = { ...structuredClone(beispielPolice), versichertePersonen: ["Max Muster", "Mia Muster"] };
const kkPolice = { schemaVersion: 1, id: "2025-kk-test-0001", status: "aktiv", policeNr: "KK-123", versicherer: { name: "Kasse AG", hotline: "0800 000 000", assistance24h: "+41 00 000 00 09" },
  versichertePersonen: ["Max Muster", "Lea Muster"], praemie: { total: 412.5, periode: "monatlich" }, bausteine: [{ sparte: "kk_grund", details: {}, deckungen: [] }] };

await test("M12 Abnahme: Notfallblatt ohne CHF-Betrag, 1 Seite, mit Nummern und Vornamen KK", () => {
  const { bytes, seiten, inhalt } = notfallblattPdf({ policen: [npolice, kkPolice], katalog: katalogStd, heute: "2026-12-17" });
  const t = pdfText(bytes);
  assert.equal(seiten, 1);
  assert.ok(!/CHF/i.test(t), "kein CHF");
  assert.ok(!/\d['’]\d{3}/.test(t), "keine Apostroph-Tausender");
  assert.ok(t.includes("Stand: 17.12.2026"));
  for (const x of ["12.345.678", "+41 00 000 00 01", "+41 00 000 00 02", "144", "Sanität", "1414", "Rega", "145", "Tox Info Suisse", "Versichert: Max, Lea", "Sofortmassnahmen"]) assert.ok(t.includes(x), x);
  assert.ok(!t.includes("Mia"), "Vornamen nur bei Krankenkasse");
  assert.ok(!/756\.\d{4}/.test(t));
  assert.ok(inhalt.massnahmen.length >= 2);
  assert.equal(ohneBetraege("Franchise CHF 300, Summe 5'000 und Fr. 200.–"), "Franchise Summe und");
});

await test("M12: Notfallblatt bleibt bei vielen Policen auf 1 Seite", () => {
  const viele = Array.from({ length: 14 }, (_, i) => ({ ...structuredClone(npolice), id: "p" + i }));
  assert.equal(notfallblattPdf({ policen: viele, katalog: katalogStd }).seiten, 1);
});

await test("Fall löschen: Ordner samt Belegen in den Papierkorb, Protokoll", async () => {
  const h = createMockHost({ "faelle/2026-12-test/fall.json": "{}", "faelle/2026-12-test/belege/a.pdf": "x" });
  const ziel = await fallInPapierkorb(h, { id: "2026-12-test" });
  assert.ok(ziel.startsWith("_papierkorb/") && ziel.endsWith("faelle-2026-12-test"));
  assert.equal(await h.exists("faelle/2026-12-test/fall.json"), false);
  assert.equal(await h.readText(ziel + "/belege/a.pdf"), "x");
  assert.match(await h.readText("_system/log.jsonl"), /"papierkorb"/);
  await assert.rejects(() => fallInPapierkorb(h, { id: "../policen" }), /Ungültige/);
  const z2 = await fallInPapierkorb(createMockHost({ "faelle/x/fall.json": "{}" }), { id: "x" });
  assert.ok(z2.endsWith("faelle-x"));
});

await test("Notfallblatt: je Versicherer einmal, gleiche Nummern zusammengefasst", () => {
  const a = { ...structuredClone(kkPolice), id: "a", policeNr: "A-1", versicherer: { name: "Kasse AG", hotline: "0800 000 000", schadenHotline: "+41 800 000 000", assistance24h: "+41 00 000 00 09" } };
  const b = { ...structuredClone(kkPolice), id: "b", policeNr: "B-2", bausteine: [{ sparte: "kk_zusatz", details: {}, deckungen: [] }], versicherer: { name: "Kasse AG", hotline: "0800 000 000" } };
  const inh = notfallInhalt({ policen: [a, b], katalog: katalogStd });
  assert.equal(inh.versicherer.length, 1);
  const v = inh.versicherer[0];
  assert.equal(v.policen.length, 2); assert.ok(v.policen[0].includes("A-1") && v.policen[1].includes("B-2"));
  assert.deepEqual(v.nummern, [["Hotline / Schaden", "0800 000 000"], ["24h-Assistance", "+41 00 000 00 09"]]);
  assert.equal(v.versichert, "Max, Lea");
  const t = pdfText(notfallblattPdf({ policen: [a, b], katalog: katalogStd }).bytes);
  assert.equal(t.split("0800 000 000").length - 1, 1, "Hotline nur einmal");
});

await test("M12: Übersicht mit/ohne Beträge", () => {
  const f = fristen({ policen: [npolice, kkPolice], katalog: katalogStd, heute: "2026-12-17" });
  const mit = pdfText(uebersichtPdf({ policen: [npolice, kkPolice], katalog: katalogStd, fristen: f, befunde: [{ stufe: "rot", titel: "Testbefund" }], heute: "2026-12-17" }).bytes);
  assert.ok(mit.includes("CHF 4'950.00"), "KK monatlich × 12");
  assert.ok(mit.includes("Testbefund"));
  assert.ok(mit.includes("Total Prämien pro Jahr"));
  const ohne = pdfText(uebersichtPdf({ policen: [npolice, kkPolice], katalog: katalogStd, fristen: f, mitBetraegen: false, heute: "2026-12-17" }).bytes);
  assert.ok(!/CHF/.test(ohne));
});

await test("M12: Export schreibt nur die Exportdateien und nur bei Änderung", async () => {
  const daten = createMockHost({}), exp = createMockHost({});
  const app = { host: daten, exportHost: exp, policen: [npolice], katalog: katalogStd, befunde: [], fristen: fristen({ policen: [npolice], katalog: katalogStd }), einstellungen: null };
  assert.deepEqual((await exportieren(app)).sort(), [...DATEIEN].sort());
  assert.deepEqual((await exp.readdir("")).map((e) => e.name).sort(), [...DATEIEN].sort());
  assert.deepEqual(await exportieren(app), []);
  app.policen = [{ ...npolice, versicherer: { ...npolice.versicherer, schadenHotline: "+41 00 000 00 77" } }];
  assert.deepEqual(await exportieren(app), ["Notfallblatt.pdf", "Versicherungen.html"]);
  assert.ok(pdfText(await exp.readBytes("Notfallblatt.pdf")).includes("+41 00 000 00 77"));
  assert.ok((await daten.readText("_system/log.jsonl")).includes('"aktion":"export"'));
  app.einstellungen = { export: { uebersicht: false, fristenIcs: false, lesekopie: false } };
  assert.deepEqual(Object.keys(exportInhalte(app)), ["Notfallblatt.pdf"]);
});

// ---------- Etappe 6 ----------
await test("M13: Prämienentwicklung und Jahresauszug nach Kategorien", () => {
  const v = verlauf([npolice, kkPolice], "2026-12-17");
  const m = v.find((x) => x.policeId === npolice.id);
  assert.deepEqual(m.punkte.map((p) => p.jahr), [2024, 2025, 2026]);
  assert.equal(m.veraenderungProzent, 2.4);
  assert.equal(jahresPraemie(kkPolice), 4950);
  const a = jahresauszug([npolice, kkPolice], katalogStd, 2026, "2026-12-17");
  assert.equal(a.summen.krankenversicherung, 4950);
  assert.equal(a.summen.uebrige, 612.4);
  assert.equal(a.total, 5562.4);
  const a25 = jahresauszug([npolice, kkPolice], katalogStd, 2025, "2026-12-17");
  assert.equal(a25.zeilen.length, 1); assert.equal(a25.zeilen[0].quelle, "Prämienverlauf");
  const csv = auszugCsv(a);
  assert.ok(csv.startsWith("\ufeff")); assert.ok(csv.includes(";4950.00;")); assert.ok(csv.includes('"Total";"";"";"";5562.40'));
});

await test("M13: Jahresauszug teilt gemischte Policen nach Bausteinen auf", () => {
  const p = { ...structuredClone(kkPolice), id: "mix", praemie: { total: 100, periode: "monatlich" }, bausteine: [{ sparte: "kk_grund", praemie: 900, deckungen: [] }, { sparte: "leben", praemie: 300, deckungen: [] }] };
  const a = jahresauszug([p], katalogStd, 2026, "2026-12-17");
  assert.equal(a.summen.krankenversicherung, 900); assert.equal(a.summen.lebensversicherung, 300);
  assert.ok(a.zeilen.every((z) => z.aufgeteilt));
});

await test("M13: Jahrescheck-Punkte und Auftrag", () => {
  const f = fristen({ policen: [npolice, kkPolice], katalog: katalogStd, heute: "2026-11-01" });
  const pk = jahrescheck({ policen: [npolice, kkPolice], profil: { geaendert: "2025-01-01" }, befunde: [{ stufe: "rot", titel: "x" }], fristen: f, katalog: katalogStd, heute: "2026-11-01" });
  const id = (x) => pk.find((p) => p.id === x);
  assert.equal(id("kvg:" + kkPolice.id).status, "todo");
  assert.match(id("kvg:" + kkPolice.id).text, /30\.11\.2026/);
  assert.equal(id("vvg3").status, "todo");
  assert.equal(id("profil").status, "todo");
  assert.equal(id("befunde").status, "todo");
  assert.equal(id("praemien").status, "todo");
  const t = auftragJahrescheck(pk, { datenordner: "D", heute: "2026-11-01" });
  assert.ok(t.includes("Ablauf H")); assert.ok(t.includes("Grundversicherung"));
});

await test("M13: Kündigungsbrief mit Termin, Platzhaltern und Hinweisen", () => {
  const b = kuendigungsbrief({ police: npolice, termin: "2027-12-31", spartenNamen: ["Hausrat"], heute: "2026-12-17" });
  assert.ok(b.includes("Kündigung Police Nr. 12.345.678 (Hausrat)"));
  assert.ok(b.includes("fristgerecht auf den 31.12.2027"));
  assert.ok(b.includes("[Vorname Name]") && b.includes("Einschreiben"));
  assert.ok(!/Max|Mia/.test(b), "keine Personendaten");
  const h = briefHinweise({ police: kkPolice, k: { spaetestens: "2027-11-30" }, anlass: "ordentlich", istKrankenkasse: true });
  assert.ok(h.some((x) => x.includes("30.11.2027"))); assert.ok(h.some((x) => /neue Versicherung/.test(x)));
});

await test("M14: Backup kopiert alles in Ordner mit Datum, ohne Überschreiben", async () => {
  const q = createMockHost({ "policen/a/police.json": "{}", "_system/log.jsonl": "x\n", "faelle/f/fall.json": "{}" });
  const z = createMockHost({});
  const r = await backup(q, z, { name: "Versicherungscockpit", heute: "2026-12-17" });
  assert.equal(r.ordner, "Versicherungscockpit-Backup-2026-12-17"); assert.equal(r.dateien, 3);
  assert.equal(await z.readText("Versicherungscockpit-Backup-2026-12-17/policen/a/police.json"), "{}");
  const r2 = await backup(q, z, { name: "Versicherungscockpit", heute: "2026-12-17" });
  assert.equal(r2.ordner, "Versicherungscockpit-Backup-2026-12-17-2");
});

await test("M14: Notfallblatt-Felder abwählbar", () => {
  const ohne = notfallInhalt({ policen: [kkPolice], katalog: katalogStd, felder: ["sparte", "versicherer", "hotline"] });
  assert.equal(ohne.versicherer[0].policen.length, 1); assert.equal(ohne.versicherer[0].versichert, "");
  assert.ok(!ohne.versicherer[0].policen.join(" ").includes("KK-123"), "ohne Policen-Nr.");
  assert.deepEqual(ohne.versicherer[0].nummern.map((x) => x[0]), ["Hotline"]);
  assert.equal(ohne.massnahmen.length, 0);
});

await test("Doppeldeckung je Person: Grundversicherungen verschiedener Personen sind nicht doppelt", () => {
  const kk = (id, personen) => ({ ...structuredClone(kkPolice), id, versichertePersonen: personen, bausteine: [{ sparte: "kk_grund", deckungen: [{ risiko: "krankheit_ambulant", status: "gedeckt", sicherheit: "unsicher" }] }] });
  const a = kk("a", ["Max Muster"]), b = kk("b", ["Mia Muster"]), c = kk("c", ["Max Muster", "Mia Muster"]), h = kk("h", []);
  assert.equal(anzahlJePerson([a, b]), 1);
  assert.equal(anzahlJePerson([a, b, c]), 2);
  assert.equal(anzahlJePerson([a, h]), 2, "Haushaltspolice gilt für alle");
  assert.equal(anzahlJePerson([h, h]), 2);
  const ktx = kontext({ policen: [a, b], katalog: katalogStd });
  assert.equal(ktx.risiko.krankheit_ambulant.anzahl, 1); assert.equal(ktx.risiko.krankheit_ambulant.anzahlBausteine, 2);
  assert.ok(!auswerten(katalogStd, ktx).some((x) => x.bezug?.risiko === "krankheit_ambulant" && /fach gedeckt/.test(x.titel)));
});

await test("Prämien: Veränderung zum Vorjahr", () => {
  assert.deepEqual(vorjahr({ jahr: 2025, total: 100 }, { jahr: 2026, total: 102 }), { extra: "+2.0 %", extraKlasse: "teurer" });
  assert.equal(vorjahr({ jahr: 2023, total: 200 }, { jahr: 2026, total: 190 }).extra, "-5.0 % seit 2023");
  assert.equal(vorjahr(null, { jahr: 2026, total: 1 }).extra, "–");
});

await test("Versicherer: Kurzform", async () => {
  const { kurzname } = await import("../app/js/util/versicherer.js");
  for (const [n, k] of [["Schweizerische Mobiliar Versicherungsgesellschaft AG", "Mobiliar"], ["KPT Krankenkasse AG", "KPT"], ["Sanitas Grundversicherungen AG", "Sanitas"],
    ["CSS Kranken-Versicherung AG", "CSS"], ["Allianz Suisse Versicherungs-Gesellschaft AG", "Allianz"], ["ÖKK Kranken- und Unfallversicherungen AG", "ÖKK"], ["AG", "AG"]]) assert.equal(kurzname({ name: n }), k, n);
  assert.equal(kurzname({ name: "Helsana Versicherungen AG", kurz: "Helsana Zusatz" }), "Helsana Zusatz");
  assert.equal(kurzname({}), null); assert.equal(kurzname(null), null);
});

// ---------- 0.10.0: Rechner, Deckungs-Ampel, Lesekopie ----------
await test("Franchise: Kostenbeteiligung, Vergleich, günstigste Bereiche", () => {
  const r = kvgRegel(katalogStd);
  assert.ok(r && r.quellen.length && r.stand, "Regel mit Quelle und Stand");
  assert.deepEqual(franchisen(r, "erwachsene"), [300, 500, 1000, 1500, 2000, 2500]);
  assert.deepEqual(franchisen(r, "kinder"), [0, 100, 200, 300, 400, 500, 600]);
  assert.equal(kostenbeteiligung(0, 300, r, "erwachsene"), 0);
  assert.equal(kostenbeteiligung(200, 300, r, "erwachsene"), 200);
  assert.equal(kostenbeteiligung(1300, 300, r, "erwachsene"), 400);
  assert.equal(kostenbeteiligung(50000, 2500, r, "erwachsene"), 3200, "Selbstbehalt höchstens 700");
  assert.equal(kostenbeteiligung(50000, 600, r, "kinder"), 950, "Kinder höchstens 350");
  const opt = [{ franchise: 300, praemieMonat: 400 }, { franchise: 2500, praemieMonat: 300 }, { franchise: 1000, praemieMonat: null }];
  const v = vergleich(opt, 0, r, "erwachsene");
  assert.equal(v.length, 2);
  assert.equal(v.find((x) => x.guenstigste).franchise, 2500);
  assert.equal(v.find((x) => x.franchise === 300).mehr, 1200);
  const b = guenstigsteBereiche(opt, r, "erwachsene");
  // 2500 kostet 1200 weniger Prämie: 300er lohnt sich erst, wenn Kostenbeteiligung-Differenz > 1200 → ab Kosten 1500 (Diff = min(k,2500)+… − (300+…))
  assert.equal(b[0].franchise, 2500); assert.equal(b[0].von, 0);
  assert.equal(b[b.length - 1].franchise, 300); assert.equal(b[b.length - 1].bis, null);
  const s = schaetzePraemien(r, "erwachsene", 2500, 300);
  assert.equal(s.find((x) => x.franchise === 300).praemieMonat, 428.33, "0.7 × 2200 / 12 = 128.33 mehr");
  assert.equal(s.find((x) => x.franchise === 2500).praemieMonat, 300);
  assert.equal(gruppeFuer({ geburtsjahr: 2010 }, r, 2026), "kinder");
  assert.equal(gruppeFuer({ geburtsjahr: 2007 }, r, 2026), "erwachsene");
  assert.equal(gruppeFuer({ rolle: "kind" }, r, 2026), "kinder");
  const gv = grundversicherungen([kkPolice]);
  assert.equal(gv.length, 1); assert.ok(gv[0].praemieMonat > 0);
});

await test("Hausrat-Rechner: Richtwert, Personen, Standard, Reserve, Unterversicherung", () => {
  const t = katalogStd.richtwerte.hausrat;
  assert.ok(t.quelle?.url && t.stand, "Richtwerte mit Quelle und Stand");
  for (const z of t.zeilen) assert.ok(z.werte.length <= t.personenSpalten.length && z.werte.every((w, i) => !i || w > z.werte[i - 1]), `Zeile ${z.zimmer} aufsteigend`);
  assert.deepEqual(personenZahl({ haushalt: { personen: [{ rolle: "ich" }, { rolle: "partner" }, { rolle: "kind", geburtsjahr: 2018 }, { rolle: "kind", geburtsjahr: 2008 }] } }, t, 2026), { personen: 3.5, unsicher: 0 });
  assert.deepEqual(personenZahl({ haushalt: { personen: [{ rolle: "ich" }, { rolle: "kind" }] } }, t, 2026), { personen: 1.5, unsicher: 1 });
  assert.equal(personenZahl(null, t, 2026).personen, 1);
  assert.equal(richtwert(t, 3, 2).wert, 79000);
  assert.equal(richtwert(t, 4, 4.5).wert, 130000);
  const k = richtwert(t, 1, 4); assert.equal(k.wert, 43000); assert.ok(k.gekappt);
  assert.equal(richtwert(t, 8, 6).wert, 182000, "mehr als 6 Zimmer = EFH-Zeile");
  const s = schaetzung(t, { zimmer: 3, personen: 2, standard: "gehoben", zusatz: { elektronik: 5000, schmuck: "" } });
  assert.equal(s.basis, 102700); assert.equal(s.zusatz, 5000); assert.equal(s.reserve, 10770); assert.equal(s.total, 119000);
  assert.equal(versicherungssumme([npolice]), 80000);
  assert.equal(versicherungssumme([kkPolice]), null);
  const u = unterversicherung(100000, 80000, 40000);
  assert.equal(u.entschaedigung, 32000); assert.equal(u.fehlbetrag, 20000);
  assert.equal(unterversicherung(100000, 120000).quote, 1);
});

await test("Deckungs-Ampel je Lebensbereich", () => {
  assert.ok(katalogStd.lebensbereiche.length >= 6);
  assert.deepEqual(katalogStd.warnungen.filter((w) => w.startsWith("Lebensbereich")), []);
  const befunde = [
    { stufe: "rot", titel: "PHV fehlt", bezug: { risiko: "haftpflicht_privat" } },
    { stufe: "gelb", titel: "Hausrat unsicher", bezug: { policeId: npolice.id } },
    { stufe: "rot", titel: "quittiert", bezug: { risiko: "heilungskosten_ausland" }, quittiert: { am: "2026-12-19" } },
    { stufe: "blau", titel: "Info", bezug: { policeId: kkPolice.id } },
  ];
  assert.deepEqual(bereicheDesBefunds(befunde[0], katalogStd, [npolice]), ["wohnen"]);
  const a = bereichsAmpel(katalogStd, [npolice, kkPolice], befunde);
  const by = Object.fromEntries(a.map((x) => [x.id, x]));
  assert.equal(by.wohnen.stufe, "rot"); assert.equal(by.wohnen.zaehl.gelb, 1);
  assert.equal(ampelText(by.wohnen), "1 Lücke, 1 zu klären");
  assert.equal(by.gesundheit.stufe, "gruen", "quittierte und Info-Befunde färben nicht");
  assert.equal(by.mobilitaet.stufe, "leer"); assert.equal(ampelText(by.mobilitaet), "keine Police erfasst");
  // eigene Sparte ordnet sich selbst zu
  const kat = { ...katalogStd, sparten: [...katalogStd.sparten, { id: "tier", name: "Tierversicherung", lebensbereich: "vorsorge" }] };
  const tier = { ...structuredClone(npolice), id: "tier-1", bausteine: [{ sparte: "tier", deckungen: [] }] };
  assert.equal(bereichsAmpel(kat, [tier], []).find((x) => x.id === "vorsorge").stufe, "gruen");
});

await test("Lesekopie: statisch, escaped, mit Fundstellen, ohne Beträge abschaltbar", () => {
  const boese = { ...structuredClone(npolice), versicherer: { ...npolice.versicherer, name: "<script>alert(1)</script> AG", kurz: "<img src=x onerror=1>" } };
  const f = fristen({ policen: [boese, kkPolice], katalog: katalogStd, heute: "2026-12-17" });
  const html = lesekopieHtml({ policen: [boese, kkPolice], katalog: katalogStd, fristen: f, befunde: [{ stufe: "rot", titel: "Testbefund <b>" }], heute: "2026-12-17" });
  assert.ok(html.startsWith("<!DOCTYPE html>"));
  assert.ok(!html.includes("<script") && !html.includes("<img") && !html.includes("<b>\n") && !html.includes("Testbefund <b>"), "keine Markup-Injektion");
  assert.ok(html.includes("&lt;script&gt;") || html.includes("&lt;img"), "Werte escaped");
  assert.ok(!/<(link|script|img|iframe)\b/.test(html), "keine externen Inhalte");
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes("Stand 17.12.2026"));
  assert.ok(html.includes("Versichert sind Feuer"), "Zitat der Fundstelle");
  assert.ok(html.includes("CHF"));
  assert.ok(html.includes("Testbefund &lt;b&gt;"));
  const ohne = lesekopieHtml({ policen: [boese, kkPolice], katalog: katalogStd, fristen: f, mitBetraegen: false, heute: "2026-12-17" });
  assert.ok(!/CHF\s*\d/.test(ohne), "keine Beträge");
});

// ---------- 0.11.0 ----------
const profilMuster = JSON.parse(await readFile(new URL("beispiele/profil.beispiel.json", APP), "utf8"));
const kvg = (id, personen, unfall, mehr = {}) => ({ schemaVersion: 1, id, status: "aktiv", _ordner: `policen/${id}`, versicherer: { name: id }, versichertePersonen: personen,
  bausteine: [{ sparte: "kk_grund", praemie: null, details: { unfalldeckung: unfall }, deckungen: [] }], ...mehr });
const befundeFuer = (policen, profil = profilMuster, opt = {}) => auswerten(katalogStd, kontext({ policen, profil, katalog: katalogStd }), { policen, ...opt });

await test("Speichern mischt mit Änderungen des Skills, Konflikt wird gemeldet", async () => {
  const h = createMockHost(); const alt = kvg("a", ["Max Muster"], "sistiert", { notizen: "" });
  const { _ordner, ...roh } = alt; await writeJson(h, "policen/a/police.json", roh);
  await writeJson(h, "policen/a/police.json", { ...roh, offenePunkte: ["vom Skill"] }); // inzwischen im Chat geschrieben
  await speicherePolice(h, { ...alt, notizen: "von Hand" }, { alt });
  const p = await readJson(h, "policen/a/police.json");
  assert.deepEqual(p.offenePunkte, ["vom Skill"]); assert.equal(p.notizen, "von Hand");
  await writeJson(h, "policen/a/police.json", { ...p, notizen: "Skill zuletzt" });
  await assert.rejects(speicherePolice(h, { ...alt, notizen: "zweite" }, { alt: { ...alt, ...p } }), /KONFLIKT/);
  assert.equal((await readJson(h, "policen/a/police.json")).notizen, "Skill zuletzt");
});

await test("Fall: Verlauf von App und Skill bleibt vollständig", async () => {
  const h = createMockHost(); const f = await speichereFall(h, neuerFall({ titel: "Velo", datum: "2026-12-01", sachverhalt: "weg" }));
  const skill = mitVerlauf(f, "Beurteilt"); skill.beurteilung = [{ policeId: "x", status: "gedeckt" }];
  await writeJson(h, `faelle/${f.id}/fall.json`, skill);
  await speichereFall(h, { ...mitVerlauf(f, "Status: gemeldet"), status: "gemeldet" }, { alt: f });
  const g = await readJson(h, `faelle/${f.id}/fall.json`);
  assert.equal(g.beurteilung.length, 1); assert.equal(g.status, "gemeldet");
  assert.deepEqual(g.verlauf.map((v) => v.text), ["Fall erfasst", "Beurteilt", "Status: gemeldet"]);
});

await test("Profil: Skill-Änderung bleibt, defekte Datei wird nicht überschrieben", async () => {
  const h = createMockHost({ "_system/profil.json": JSON.stringify({ ...profilMuster, wohnen: { art: "eigentum" } }) });
  await speichereProfil(h, profilMuster, { ...profilMuster, reisen: { proJahr: 9 } });
  const p = await readJson(h, "_system/profil.json"); assert.equal(p.wohnen.art, "eigentum"); assert.equal(p.reisen.proJahr, 9);
  await h.writeText("_system/profil.json", "{kaputt");
  await assert.rejects(speichereProfil(h, null, profilMuster), /EINVAL/);
  assert.equal(await h.readText("_system/profil.json"), "{kaputt");
});

await test("Protokoll: gleichzeitige Einträge gehen nicht verloren", async () => {
  const h = createMockHost(); const lesen = async () => (h.files.get("l") ?? "");
  h.appendText = async (p, t) => { const v = await lesen(); await new Promise((r) => setTimeout(r, 1)); h.files.set("l", v + t); };
  await Promise.all(Array.from({ length: 10 }, (_, i) => log(h, "app", "t", String(i))));
  assert.equal((await lesen()).trim().split("\n").length, 10);
});

await test("Unfalldeckung je Person und Grundversicherung, Reihenfolge egal", () => {
  const profil = structuredClone(profilMuster); profil.haushalt.personen[1].uvgNichtberufsunfall = false;
  const ps = [kvg("kind", ["Kind 1"], "eingeschlossen"), kvg("mia", ["Mia Muster"], "sistiert"), kvg("max", ["Max Muster"], "eingeschlossen")];
  for (const liste of [ps, [...ps].reverse()]) {
    const b = befundeFuer(liste, profil).filter((x) => /UVG|UNFALL/.test(x.regel));
    assert.deepEqual(b.map((x) => [x.regel, x.bezug.policeId]).sort(), [["R-KVG-UNFALL-EINSCHLIESSEN", "mia"], ["R-UVG-KVG-SISTIERUNG", "max"]]);
  }
  const u = befundeFuer([kvg("mia", ["Mia Muster"], "sistiert")]).filter((x) => /UNFALL/.test(x.regel));
  assert.deepEqual(u.map((x) => [x.regel, x.stufe]), [["R-KVG-UNFALL-UNBEKANNT", "gelb"]]);
});

await test("Lücken je Person, Namen ohne Zuordnung werden gemeldet", () => {
  const mit = kvg("max", ["Max Muster"], "eingeschlossen"); mit.bausteine[0].deckungen = [{ risiko: "heilungskosten_ausland", status: "gedeckt", bestaetigt: true, sicherheit: "sicher", quelle: {} }];
  const b = befundeFuer([mit, kvg("mia", ["Mia Muster"], "eingeschlossen")]);
  assert.deepEqual(b.find((x) => x.regel === "R-AUSLAND-HEILUNGSKOSTEN").bezug.personen, ["Mia Muster"]);
  assert.match(b.find((x) => x.regel === "G-PERSON").titel, /nur im Profil: Kind 1, Kind 2/);
  assert.ok(gleichePerson("Max", "max muster") && !gleichePerson("Max Muster", "Max Meier") && !gleichePerson("", ""));
});

await test("AVB: gleiche Ziffer in Teil A und B wird einzeln verglichen", () => {
  const t = (limite) => `=== Seite 1 ===\n1.1 Diebstahl auswärts\nDie Leistung für Diebstahl auswärts ist auf CHF ${limite} begrenzt.\n=== Seite 2 ===\n1.1 Haftpflicht Mieter\nMieterschäden sind bis CHF 9'000 begrenzt.\n`;
  const r = vergleicheFassungen(t("5'000"), t("2'000"));
  assert.equal(r.aenderungen.length, 1); assert.equal(r.aenderungen[0].stufe, "rot"); assert.match(r.aenderungen[0].titel, /S\. 1/);
  assert.equal(vergleicheFassungen(t("5'000"), t("5'000")).aenderungen.length, 0);
});

await test("Perioden: eine Umrechnung für Cockpit, Prämien und Offerten", () => {
  for (const w of ["vierteljaehrlich", "vierteljährlich", "quartalsweise", "Quartalsweise"]) assert.equal(periode(w), "vierteljaehrlich", w);
  assert.equal(periode("wöchentlich"), null); assert.equal(periode(undefined), "jaehrlich"); assert.equal(periode("constructor"), null);
  const p = kvg("q", [], "", { praemie: { total: 100, periode: "vierteljaehrlich" } });
  assert.equal(kennzahlen([p], "2026-12-17").total, 400); assert.equal(jahresPraemie(p), 400);
  const m = { praemie: { total: 300, periode: "monatlich" }, bausteine: [{ praemie: 200 }, { praemie: 100 }] };
  assert.equal(bausteinJahr(m, m.bausteine[0]), 2400);
  assert.equal(bausteinJahr({ ...m, bausteine: [{ praemie: 2400 }, { praemie: 1200 }] }, { praemie: 2400 }), 2400);
  const v = vergleiche({ id: "o", praemie: { total: 40, periode: "monatlich" }, bausteine: [] }, { id: "b", praemie: { total: 400, periode: "jaehrlich" }, bausteine: [] }, katalogStd, "2026-12-17");
  assert.equal(v.zeilen.find((z) => z.thema === "Prämie pro Jahr").bewertung, "schlechter");
});

await test("Vorjahr nur über Policen mit beiden Jahren", () => {
  const a = kvg("a", [], "", { praemienVerlauf: [{ jahr: 2025, total: 500 }], praemie: { total: 510 } });
  const b = kvg("b", [], "", { praemienVerlauf: [{ jahr: 2025, total: 100 }, { jahr: 2026, total: 110 }] }), c = kvg("c", [], "", { praemienVerlauf: [{ jahr: 2026, total: 900 }] });
  const k = kennzahlen([a, b, c], "2026-12-17"); assert.equal(k.diesesJahr - k.vorjahr, 20); assert.equal(k.vergleichbar, 2);
});

await test("Cockpit zeigt dieselben Fristen wie die Ansicht Fristen", () => {
  const k = kennzahlen([kvg("max", ["Max Muster"], "sistiert")], "2026-10-01", { katalog: katalogStd });
  assert.equal(k.naechste.length, 1); assert.equal(k.naechste[0].datum, "2026-11-30");
});

await test("Kündigungsfrist in Tagen, Wochen, Worten; Unlesbares ist unsicher", () => {
  assert.deepEqual([leseFrist("30 Tage"), leseFrist("6 Wochen"), leseFrist("drei Monate"), leseFrist("1 Jahr"), leseFrist("laut AVB")], [{ tage: 30 }, { tage: 42 }, { monate: 3 }, { monate: 12 }, null]);
  const p = { ...kvg("h", [], ""), beginn: "2020-01-01", bausteine: [{ sparte: "hausrat", deckungen: [] }], kuendigung: { vertraglicheFrist: "30 Tage" } };
  const k = kuendigung(p, katalogStd, "2026-12-17"); assert.equal(k.spaetestens, "2027-12-01"); assert.equal(k.sicherheit, "sicher");
  const u = kuendigung({ ...p, kuendigung: { vertraglicheFrist: "laut AVB" } }, katalogStd, "2026-12-17");
  assert.equal(u.sicherheit, "unsicher"); assert.match(u.hinweise[0], /nicht lesbar/);
});

await test("Unbekannter Status und unbekannte Periode werden gemeldet", () => {
  const h = dateiHinweise({ policen: [kvg("a", [], "", { status: "Aktiv" }), kvg("b", [], "", { praemie: { total: 1, periode: "woche" } })], fehler: [{ datei: "offerten/x/offerte.json", text: "defekt" }] });
  assert.equal(h.length, 3); assert.match(h[1].text, /Aktiv/);
});

await test("Doppeldeckung: Klauseln und KVG mit Zusatz zählen nicht", () => {
  const e = (sparte, personen = ["Max"]) => ({ sparte, police: { versichertePersonen: personen } });
  const klausel = katalogStd.risiken.find((r) => r.id.startsWith("klausel_"));
  assert.equal(doppelAnzahl([e("hausrat"), e("auto")], klausel, katalogStd), 1);
  assert.equal(doppelAnzahl([e("kk_grund"), e("kk_zusatz")], { id: "x" }, katalogStd), 1);
  assert.equal(doppelAnzahl([e("kk_grund"), e("kk_zusatz"), e("kk_zusatz")], { id: "x" }, katalogStd), 2);
  assert.equal(doppelAnzahl([e("kk_zusatz"), e("reise")], { id: "x" }, katalogStd), 2);
});

await test("Prämienerhöhung unter der Schwelle nur als Info", () => {
  const p = kvg("a", ["Max Muster"], "", { praemienVerlauf: [{ jahr: 2025, total: 1000 }, { jahr: 2026, total: 1012 }] });
  const stufeBei = (s) => befundeFuer([p], profilMuster, s == null ? {} : { praemienSchwelle: s }).find((b) => b.regel === "G-PRAEMIE-ERHOEHT").stufe;
  assert.equal(stufeBei(null), "blau"); assert.equal(stufeBei(1), "orange");
});

await test("Fundstelle nachtragen macht die Deckung sicher, bestätigt ohne Fundstelle ist erledigt", () => {
  const p = kvg("a", [], ""); p.bausteine[0].deckungen = [{ risiko: "x", status: "gedeckt", sicherheit: "unsicher", quelle: null, bestaetigt: false }];
  assert.equal(kennzahlen([p]).offen.length, 1);
  assert.equal(kennzahlen([bestaetigeDeckung(p, 0, 0).police]).offen.length, 0);
  const d = aendereDeckung(p, 0, 0, { quelle: { dokument: "avb.pdf", seite: 3, ziffer: "B1", zitat: "" } }).police.bausteine[0].deckungen[0];
  assert.equal(d.sicherheit, "sicher"); assert.equal(d.quelle.seite, 3);
  assert.equal(aendereDeckung(p, 0, 0, { summe: 5 }).police.bausteine[0].deckungen[0].sicherheit, "unsicher");
});

await test("Schwärzung: Krankenkassenkarte (20 Stellen) und AHV-Nr. ohne Abstand", () => {
  const karte = "80756" + "0".repeat(14) + "1", ahv = "756" + "1234567897";
  for (const t of [karte, karte.replace(/(\d{5})(?=\d)/g, "$1 "), "Nr" + karte, "AHV" + ahv]) assert.ok(!/\d{4}/.test(redact(t).text), redact(t).text);
  assert.ok(redact("Police 12.345.678").text.includes("12.345.678"));
});

await test("Backup-Erinnerung nach 30 Tagen", () => {
  assert.match(backupHinweis(null), /Noch kein/); assert.equal(backupHinweis({ backup: { letztes: "2026-12-01" } }, "2026-12-22"), null);
  assert.match(backupHinweis({ backup: { letztes: "2026-10-01" } }, "2026-12-22"), /vor 82 Tagen/);
});

await test("Service Worker: Dateiliste ist aktuell (node scripts/sw-dateien.mjs)", async () => {
  const ist = (await readFile(new URL("sw-dateien.js", APP), "utf8")).replace(/\r/g, "");
  assert.equal(ist, swDateien(new URL("../app", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")));
});

await test("Fotos im Eingang: Status, Duplikat, Auftrag", async () => {
  const h = createMockHost({ "_eingang/a.jpg": "bild", "_eingang/b.PNG": "bild", "_eingang/c.heic": "x" });
  const pruefe = () => pruefeEingang(h, { extrahiere: () => { throw new Error("nie"); } });
  for (let i = 0; i < 2; i++) assert.deepEqual((await pruefe()).map((e) => e.status), ["foto", "duplikat", "heic"]);
  const t = auftragEinlesen(await pruefe()); assert.match(t, /_eingang\/a\.jpg \(FOTO/); assert.ok(!t.includes("b.PNG") && !t.includes("undefined"));
});

await test("Belege: aus Eingang, freier Name, Papierkorb", async () => {
  const h = createMockHost({ "_eingang/foto.jpg": "eins" });
  let f = await speichereFall(h, neuerFall({ titel: "Velo", datum: "2026-12-01", sachverhalt: "weg" }));
  f = await belegAusEingang(h, f, "foto.jpg", "Schloss"); f = await belegHinzufuegen(h, f, "foto.jpg", new Uint8Array([1]));
  assert.deepEqual((await listeBelege(h, f)).map((b) => [b.datei, b.beschreibung, b.art]), [["foto-2.jpg", "", "bild"], ["foto.jpg", "Schloss", "bild"]]);
  assert.ok(!(await h.exists("_eingang/foto.jpg")));
  f = await belegInPapierkorb(h, f, "foto-2.jpg"); assert.equal((await listeBelege(h, f)).length, 1); assert.equal(f.belege.length, 1);
  assert.equal(await freierName(h, "x", "../..\\a:b.jpg"), "_.._a_b.jpg");
});

await test("Schadenmeldung: Wortlaut, Belegliste, Foto; nichts Internes; keine Simulation", () => {
  const f = { ...neuerFall({ titel: "Velo", datum: "2026-12-01", sachverhalt: "Mein Velo war  weg 🚲." }), beurteilung: [{ policeId: "x", status: "INTERN" }] };
  const jpeg = new Uint8Array([0xff, 0xd8, 0, 255, 0xff, 0xd9]);
  const b = schadenmeldungPdf({ fall: f, belege: [{ datei: "foto.jpg", art: "bild", beschreibung: "Schloss", jpeg, breite: 800, hoehe: 600 }, { datei: "quittung.pdf", art: "pdf" }], heute: "2026-12-22" });
  const s = Buffer.from(b).toString("latin1"), hx = (t) => Buffer.from(t, "latin1").toString("hex");
  assert.ok(s.includes(hx("weg")) && s.includes(hx("quittung.pdf")) && !s.includes(hx("INTERN")));
  assert.ok(s.includes("/DCTDecode /Length 6 >>\nstream\n\xff\xd8\x00\xff\xff\xd9\nendstream"));
  const start = Number(s.match(/startxref\n(\d+)/)[1]); assert.equal(s.slice(start, start + 4), "xref");
  assert.deepEqual(fehlendeZeichen(f), ["🚲"]);
  assert.throws(() => schadenmeldungPdf({ fall: { ...f, art: "simulation" } }), /Simulation/);
});

console.log(`\n${n} Tests bestanden`);
