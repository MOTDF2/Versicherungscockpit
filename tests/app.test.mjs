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
import { sha256 } from "../app/js/util/hash.js";
import { apply } from "../app/js/data/jsonlogic.js";
import { kontext, auswerten, mitQuittierungen } from "../app/js/data/regeln.js";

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
  const b = auswerten(katalogStd, kontext({ policen: [beispielPolice], profil: beispielProfil, katalog: katalogStd, heute: "2026-12-20" }));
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

console.log(`\n${n} Tests bestanden`);
