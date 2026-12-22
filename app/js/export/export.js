// M12 Export in den Exportordner: Notfallblatt.pdf, Uebersicht.pdf, Fristen.ics, Versicherungen.html. Nur diese Dateien; atomar (createWritable).
import { notfallblattPdf } from "./notfallblatt.js";
import { uebersichtPdf } from "./uebersicht.js";
import { lesekopieHtml } from "./lesekopie.js";
import { ics } from "../data/fristen.js";
import { log } from "../data/store.js";

export const DATEIEN = ["Notfallblatt.pdf", "Uebersicht.pdf", "Fristen.ics", "Versicherungen.html"];
let letzte = {}; // Inhalt je Datei der letzten Schreibung (nur bei Änderung neu schreiben)

/** Inhalte erzeugen (rein). */
export function exportInhalte(app) {
  const e = { notfallblatt: true, uebersicht: true, fristenIcs: true, lesekopie: true, uebersichtMitBetraegen: true, ...(app.einstellungen?.export ?? {}) };
  const out = {};
  if (e.notfallblatt) out["Notfallblatt.pdf"] = notfallblattPdf({ policen: app.policen, katalog: app.katalog, felder: app.einstellungen?.notfallblattFelder }).bytes;
  if (e.uebersicht) out["Uebersicht.pdf"] = uebersichtPdf({ policen: app.policen, katalog: app.katalog, befunde: app.befunde, fristen: app.fristen, mitBetraegen: e.uebersichtMitBetraegen }).bytes;
  if (e.fristenIcs) out["Fristen.ics"] = new TextEncoder().encode(ics(app.fristen, { vorlauf: app.einstellungen?.erinnerungen?.vorlaufTage ?? [90, 30, 7], stand: new Date(Date.UTC(2000, 0, 1)) }));
  if (e.lesekopie) out["Versicherungen.html"] = new TextEncoder().encode(lesekopieHtml({ policen: app.policen, katalog: app.katalog, befunde: app.befunde, fristen: app.fristen, mitBetraegen: e.uebersichtMitBetraegen, felder: app.einstellungen?.notfallblattFelder }));
  return out;
}

const gleich = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);

/** Schreibt geänderte Dateien in den Exportordner. erzwingen: auch unveränderte. Gibt die geschriebenen Dateinamen zurück. */
export async function exportieren(app, { erzwingen = false } = {}) {
  if (!app.exportHost) throw new Error("Kein Exportordner freigegeben (Einrichten → Exportordner).");
  const geschrieben = [];
  for (const [name, bytes] of Object.entries(exportInhalte(app))) {
    if (!erzwingen && letzte[name] === undefined) letzte[name] = await app.exportHost.readBytes(name).then((b) => new Uint8Array(b)).catch(() => null);
    if (!erzwingen && gleich(letzte[name], bytes)) continue;
    await app.exportHost.writeBytes(name, bytes);
    letzte[name] = bytes;
    geschrieben.push(name);
  }
  if (geschrieben.length) await log(app.host, "app", "export", "Exportordner", geschrieben.join(", "));
  app.exportFehler = null;
  app.letzterExport = { zeit: new Date(), dateien: geschrieben };
  return geschrieben;
}
