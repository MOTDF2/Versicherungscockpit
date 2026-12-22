// Baut das Vorschau-Artefakt (App mit Beispieldaten) nach dist/vorschau/. Aufruf: node scripts/artefakt.mjs
// Unterschiede zur echten App: Start über js/vorschau.js (In-Memory-Ordner), kein Manifest, kein Service Worker.
import { cpSync, rmSync, readFileSync, writeFileSync, mkdirSync, readdirSync, renameSync } from "node:fs";

const ziel = "dist/vorschau";
rmSync(ziel, { recursive: true, force: true }); mkdirSync("dist", { recursive: true });
cpSync("app", ziel, { recursive: true, filter: (p) => !/(^|\/)(sw\.js|sw-dateien\.js|manifest\.webmanifest)$/.test(p) });
cpSync("scripts/vorschau/vorschau.js", `${ziel}/js/vorschau.js`);
cpSync("scripts/vorschau/daten.js", `${ziel}/js/vorschau-daten.js`);
// Dateien ohne Endung (z. B. LICENSE) als .txt ausliefern
for (const lib of readdirSync(`${ziel}/lib`)) renameSync(`${ziel}/lib/${lib}/LICENSE`, `${ziel}/lib/${lib}/LICENSE.txt`);
let html = readFileSync(`${ziel}/index.html`, "utf8");
const version = (readFileSync("app/js/main.js", "utf8").match(/APP_VERSION = "([^"]+)"/) ?? [])[1];
html = html
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, "")
  .replace(/<link rel="manifest"[^>]*>\n?/, "")
  .replace(/<title>[^<]*<\/title>/, `<title>Versicherungs-Cockpit (Vorschau)</title>\n<meta name="claude:search" content="Vorschau des Versicherungs-Cockpits mit synthetischen Beispieldaten: Policen, Deckungsmatrix, Lücken, Fälle, Fristen und Prämien eines erfundenen Haushalts. Seitenleiste mit Ansichten, Tabellen und Ampel-Befunden. Nichts wird gespeichert.">`)
  .replace('<link rel="stylesheet" href="css/app.css">', '<link rel="stylesheet" href="css/app.css">\n<link rel="stylesheet" href="css/vorschau.css">')
  .replace('src="js/main.js"', 'src="js/vorschau.js"');
writeFileSync(`${ziel}/index.html`, html);
writeFileSync(`${ziel}/css/vorschau.css`, `.vorschau-band{background:#e07a00;color:#fff;font:600 14px/1.4 "Segoe UI",system-ui,sans-serif;padding:6px 16px;position:sticky;top:0;z-index:20}
.vorschau-band+.shell .side{top:32px;height:calc(100dvh - 32px)}
`);
console.log(`Vorschau ${version} gebaut: ${ziel}`);
