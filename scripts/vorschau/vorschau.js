// Vorschau-Artefakt: startet die echte App mit einem In-Memory-Ordner voller synthetischer Daten.
// Nichts wird gespeichert; ein Neuladen setzt alles zurück. Wird nur im Artefakt verwendet (scripts/artefakt.mjs).
import { createMockHost } from "./host/mock.js";
import { einrichten } from "./data/ordner.js";
import { writeJson } from "./data/store.js";
import { policen, texte, faelle } from "./vorschau-daten.js";

const host = createMockHost({}); host.name = "Beispieldaten";
const exportHost = createMockHost({}); exportHost.name = "Export (Vorschau)";
await einrichten(host);
const hausrat = await (await fetch("beispiele/police.beispiel.json")).json();
hausrat.kuendigung = { ...hausrat.kuendigung };
const profil = await (await fetch("beispiele/profil.beispiel.json")).json();
for (const [ordner, p] of Object.entries(policen(hausrat))) await host.writeText(`${ordner}/police.json`, JSON.stringify(p, null, 2));
for (const [pfad, t] of Object.entries(texte)) await host.writeText(pfad, t);
for (const [pfad, f] of Object.entries(faelle)) { await host.mkdirp(pfad.replace(/fall\.json$/, "belege")); await host.writeText(pfad, JSON.stringify(f, null, 2)); }
await writeJson(host, "_system/profil.json", profil, { wer: "app", aktion: "vorschau" });

const einst = JSON.parse(await host.readText("_system/einstellungen.json"));
einst.backup = { letztes: new Date().toISOString().slice(0, 10), ziel: "Vorschau" };
await writeJson(host, "_system/einstellungen.json", einst, { wer: "app", aktion: "vorschau" });

globalThis.VC_VORSCHAU = { host, exportHost };
const band = document.createElement("div");
band.className = "vorschau-band";
band.textContent = "Vorschau mit Beispieldaten – nichts wird gespeichert, Neuladen setzt zurück. Für die eigenen Daten die App im Browser öffnen.";
document.body.prepend(band);
await import("./main.js");
