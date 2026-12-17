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
  const k = merge(std, { sparten: [], risiken: [], regeln: { kuendigung: [], fristen: [], pruefung: [] } });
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

console.log(`\n${n} Tests bestanden`);
