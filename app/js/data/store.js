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

const logKette = new WeakMap();
/** Protokollzeile anhängen. Nacheinander je Ordner: gleichzeitige Schreiber würden sich sonst Zeilen überschreiben. */
export async function log(host, wer, aktion, ziel, details = "") {
  const zeile = JSON.stringify({ zeit: zeitstempel(), wer, aktion, ziel, details }) + "\n";
  const p = (logKette.get(host) ?? Promise.resolve()).catch(() => {}).then(() => host.appendText(LOG, zeile));
  logKette.set(host, p);
  await p;
}

const OHNE_VERGLEICH = new Set(["geaendert", "geaendertVon", "_ordner"]);
const ANHAENGEND = new Set(["verlauf", "ergaenzungen"]); // Listen, die nur wachsen
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Änderung (alt → neu) auf den aktuellen Dateistand anwenden. Was inzwischen jemand anders geändert hat (z. B. der Skill im Chat),
 * bleibt erhalten. Haben beide denselben Abschnitt geändert, wird nichts gespeichert (Regel 2).
 */
export function mische(alt, neu, aktuell, pfad = "Datei") {
  const out = { ...aktuell };
  for (const k of new Set([...Object.keys(alt ?? {}), ...Object.keys(neu)])) {
    if (OHNE_VERGLEICH.has(k)) { if (k in neu) out[k] = neu[k]; continue; }
    if (gleich(alt?.[k], neu[k]) || gleich(aktuell?.[k], neu[k])) continue;
    if (ANHAENGEND.has(k) && Array.isArray(neu[k]) && Array.isArray(aktuell?.[k])) {
      const n = (alt?.[k] ?? []).length;
      if (gleich(neu[k].slice(0, n), alt?.[k] ?? []) && gleich(aktuell[k].slice(0, n), alt?.[k] ?? [])) { out[k] = [...aktuell[k], ...neu[k].slice(n)]; continue; }
    }
    if (!gleich(alt?.[k], aktuell?.[k])) throw new Error(`KONFLIKT: ${pfad} wurde inzwischen geändert (Abschnitt «${k}», z. B. durch den Skill). Nichts gespeichert – Ansicht neu öffnen und Änderung wiederholen.`);
    if (k in neu) out[k] = neu[k]; else delete out[k];
  }
  return out;
}

/** Wie mische(), liest den aktuellen Stand selbst. Ohne alt oder ohne Datei gilt neu. */
export async function mitAktuellem(host, pfad, alt, neu) {
  const aktuell = alt ? await readJson(host, pfad, null) : null;
  return aktuell ? mische(alt, neu, aktuell, pfad) : neu;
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
