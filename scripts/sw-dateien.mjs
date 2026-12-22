// Dateiliste für den Service Worker erzeugen (offline ab dem ersten Start). Nach jeder Änderung an app/ ausführen: node scripts/sw-dateien.mjs
// Der Stand (Prüfsumme über alle Dateien) benennt den Cache: Jede Version wird vollständig und einheitlich abgelegt.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

const OHNE = /^(sw\.js|sw-dateien\.js)$|(^|\/)(LICENSE|QUELLE\.txt)$/;

export function swDateien(basis = "app") {
  const dateien = [];
  const lies = (pfad) => { for (const e of readdirSync(`${basis}/${pfad}`, { withFileTypes: true })) { const p = pfad ? `${pfad}/${e.name}` : e.name; e.isDirectory() ? lies(p) : OHNE.test(p) || dateien.push(p); } };
  lies(""); dateien.sort();
  // Zeilenenden zählen nicht (Git unter Windows wandelt sie um)
  const h = createHash("sha256");
  for (const d of [...dateien, "sw.js"]) h.update(d + "\0").update(readFileSync(`${basis}/${d}`, "latin1").replace(/\r/g, ""), "latin1");
  return `// Erzeugt von scripts/sw-dateien.mjs – nicht von Hand ändern.\nself.VC_STAND = "${h.digest("hex").slice(0, 12)}";\nself.VC_DATEIEN = ${JSON.stringify(["./", ...dateien], null, 1)};\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) { writeFileSync("app/sw-dateien.js", swDateien()); console.log("app/sw-dateien.js erzeugt."); }
