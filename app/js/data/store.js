// Lesen/Schreiben im Datenordner mit Protokoll (Regeln 1–3).
import { zeitstempel, heuteIso } from "../util/format.js";

export const LOG = "_system/log.jsonl";
export const PAPIERKORB = "_papierkorb";

export function validiere(obj, pfad) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw new Error(`EINVAL: ${pfad}: kein JSON-Objekt`);
  if (!Number.isInteger(obj.schemaVersion)) throw new Error(`EINVAL: ${pfad}: schemaVersion fehlt`);
  return obj;
}

export async function readJson(host, pfad, fallback) {
  let text;
  try { text = await host.readText(pfad); }
  catch (e) { if (fallback !== undefined && /^ENOENT/.test(e.message)) return fallback; throw e; }
  try { return JSON.parse(text); } catch (e) { throw new Error(`EINVAL: ${pfad}: ungültiges JSON (${e.message})`); }
}

export async function log(host, wer, aktion, ziel, details = "") {
  await host.appendText(LOG, JSON.stringify({ zeit: zeitstempel(), wer, aktion, ziel, details }) + "\n");
}

const beobachter = new Set();
/** Benachrichtigung nach jedem Schreiben (z. B. für den automatischen Export). fn(pfad, wer) */
export function aufAenderung(fn) { beobachter.add(fn); return () => beobachter.delete(fn); }

/** Schreibt JSON nach Prüfung und protokolliert. wer: app | skill | hand */
export async function writeJson(host, pfad, obj, { wer = "app", aktion = "geschrieben", details = "" } = {}) {
  validiere(obj, pfad);
  await host.writeText(pfad, JSON.stringify(obj, null, 2) + "\n");
  await log(host, wer, aktion, pfad, details);
  for (const fn of beobachter) { try { fn(pfad, wer); } catch (e) { console.warn(e); } }
}

/** «Löschen» = in den Papierkorb des Datenordners verschieben (nie endgültig). Aufrufer holt Bestätigung ein. */
export async function inPapierkorb(host, pfad, wer = "app") {
  const name = pfad.split("/").pop();
  let ziel = `${PAPIERKORB}/${heuteIso()}/${name}`, i = 1;
  while (await host.exists(ziel)) ziel = `${PAPIERKORB}/${heuteIso()}/${i++}-${name}`;
  await host.move(pfad, ziel);
  await log(host, wer, "papierkorb", pfad, "nach " + ziel);
  return ziel;
}

/** Ganzen Ordner in den Papierkorb verschieben (z. B. einen Fall mit Belegen). Aufrufer holt Bestätigung ein. */
export async function ordnerInPapierkorb(host, pfad, wer = "app") {
  const name = pfad.split("/").filter(Boolean).join("-");
  let ziel = `${PAPIERKORB}/${heuteIso()}/${name}`, i = 1;
  while (await host.exists(ziel)) ziel = `${PAPIERKORB}/${heuteIso()}/${i++}-${name}`;
  await host.moveDir(pfad, ziel);
  await log(host, wer, "papierkorb", pfad, "nach " + ziel);
  return ziel;
}
