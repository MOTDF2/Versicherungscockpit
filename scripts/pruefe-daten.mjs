// Prüft vor jedem Push, dass keine echten Versicherungsdaten im Repository landen.
// Aufruf: node scripts/pruefe-daten.mjs            (alle Dateien im Git-Index)
// Eigene Muster (z. B. echte Policen-Nummern, Namen) zeilenweise in .privat-muster – die Datei bleibt lokal.
import { execSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";

const dateien = execSync("git ls-files -z", { encoding: "utf8" }).split("\0").filter(Boolean);
const fehler = [];

// 1. Verbotene Dateien
const DATEN = /(^|\/)(police|offerte|fall|profil|einstellungen|befunde|index)\.json$|\.jsonl$|\.pdf$|\.ics$|(^|\/)(_eingang|_system|policen|offerten|faelle|archiv|_nicht-zugeordnet|_papierkorb)\//;
const ERLAUBT = /^app\/beispiele\/[a-z.]+\.(beispiel|erwartet)\.json$|^tests\/fixtures\//;
for (const f of dateien) if (DATEN.test(f) && !ERLAUBT.test(f)) fehler.push(`${f}: Datendatei gehört nicht ins Repository`);

// 2. Inhalte
const MUSTER = [
  ["AHV-Nummer", /\b756[.\s]?\d{4}[.\s]?\d{4}[.\s]?\d{2}\b/],
  ["IBAN", /\bCH\d{2}(?:\s?[0-9A-Z]{4}){4}\s?[0-9A-Z]\b/],
  ["Kartennummer", /\b(?:\d{4}[ -]?){3}\d{4}\b/],
  ["Telefonnummer (nicht Platzhalter)", /\+41\s?(?!00\b)[1-9]\d\s?\d{3}\s?\d{2}\s?\d{2}\b/],
];
// CHF-Beträge nur in Doku, Katalog, Beispielen, Tests und Code-Formatierung erlaubt
const CHF_ERLAUBT = /^(docs\/|app\/katalog\/|app\/beispiele\/|tests\/|skill\/|scripts\/|app\/js\/|CLAUDE\.md|START\.md|README\.md)/;
const eigene = existsSync(".privat-muster")
  ? readFileSync(".privat-muster", "utf8").split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith("#"))
  : [];
// Öffentliche Notrufnummern und Beispiel-Testnummern sind erlaubt
const AUSNAHMEN = ["4111 1111 1111 1111", "756.1234.5678.97", "CH93 0076 2011 6238 5295 7"];

for (const f of dateien) {
  if (/\.(png|jpg|jpeg|gif|webp|ico)$/i.test(f)) continue;
  // Fremdbibliotheken (minifiziert, Zahlenfolgen ohne Bezug zu Daten) – Herkunft und SHA-256 in app/lib/*/QUELLE.txt
  if (f.startsWith("app/lib/")) continue;
  let text; try { text = readFileSync(f, "utf8"); } catch { continue; }
  let sauber = text; for (const a of AUSNAHMEN) sauber = sauber.split(a).join("");
  for (const [name, re] of MUSTER) { const m = sauber.match(re); if (m) fehler.push(`${f}: ${name} gefunden («${m[0]}»)`); }
  if (!CHF_ERLAUBT.test(f) && /CHF\s?\d/.test(sauber)) fehler.push(`${f}: CHF-Betrag ausserhalb von Doku/Katalog/Beispielen`);
  for (const e of eigene) if (sauber.toLowerCase().includes(e.toLowerCase())) fehler.push(`${f}: eigenes Muster aus .privat-muster gefunden`);
}

if (fehler.length) {
  console.error("STOPP – mögliche echte Daten im Repository:\n- " + fehler.join("\n- "));
  console.error("\nDatei entfernen (git rm --cached <datei>) oder Inhalt anonymisieren. Falls Fehlalarm: Ausnahme in scripts/pruefe-daten.mjs begründet ergänzen.");
  process.exit(1);
}
console.log(`Datenprüfung: ${dateien.length} Dateien, keine echten Daten gefunden.${eigene.length ? ` (${eigene.length} eigene Muster geprüft)` : ""}`);
