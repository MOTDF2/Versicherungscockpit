// M14 Backup: Kopie des Datenordners in einen weiteren freigegebenen Ordner, Unterordner mit Datum im Namen.
import { heuteIso, datum } from "../util/format.js";
import { tageBis } from "./fristen.js";

export const BACKUP_NACH_TAGEN = 30;
/** Hinweistext, wenn kein oder nur ein altes Backup bekannt ist (einstellungen.backup.letztes), sonst null. */
export function backupHinweis(einstellungen, heute = heuteIso()) {
  const l = einstellungen?.backup?.letztes;
  if (!l) return "Noch kein Backup des Datenordners bekannt.";
  const alt = -tageBis(l, heute);
  return alt > BACKUP_NACH_TAGEN ? `Letztes Backup am ${datum(l)} (vor ${alt} Tagen).` : null;
}

/** Rekursiv kopieren (ohne Löschen im Ziel). fortschritt(n) wird je Datei aufgerufen. */
export async function kopiereBaum(quelle, ziel, pfad = "", zielPfad = "", fortschritt = () => {}) {
  let dateien = 0, bytes = 0;
  if (zielPfad) await ziel.mkdirp(zielPfad);
  for (const e of await quelle.readdir(pfad)) {
    const q = pfad ? `${pfad}/${e.name}` : e.name, z = zielPfad ? `${zielPfad}/${e.name}` : e.name;
    if (e.isDirectory) { const r = await kopiereBaum(quelle, ziel, q, z, fortschritt); dateien += r.dateien; bytes += r.bytes; }
    else { const b = await quelle.readBytes(q); await ziel.writeBytes(z, b); dateien++; bytes += b.byteLength ?? b.length; fortschritt(dateien); }
  }
  return { dateien, bytes };
}

async function zaehle(host, pfad) {
  let n = 0;
  for (const e of await host.readdir(pfad)) n += e.isDirectory ? await zaehle(host, pfad ? `${pfad}/${e.name}` : e.name) : 1;
  return n;
}

export async function backup(quelle, ziel, { name = "Versicherungen", heute = heuteIso(), fortschritt } = {}) {
  let ordner = `${name}-Backup-${heute}`, i = 2;
  while (await ziel.exists(ordner)) ordner = `${name}-Backup-${heute}-${i++}`;
  const r = await kopiereBaum(quelle, ziel, "", ordner, fortschritt);
  const kontrolle = await zaehle(ziel, ordner);
  if (kontrolle !== r.dateien) throw new Error(`Backup unvollständig: ${kontrolle} von ${r.dateien} Dateien im Ziel.`);
  return { ordner, ...r };
}
