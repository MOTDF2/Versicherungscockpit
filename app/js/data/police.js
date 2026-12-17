// M4: Police bearbeiten, bestätigen, archivieren – mit Protokoll (Regeln 2, 3).
import { writeJson, log } from "./store.js";
import { pruefePolice } from "./schema.js";
import { zeitstempel } from "../util/format.js";

const kopie = (o) => JSON.parse(JSON.stringify(o));

/** Speichert eine Police nach Schema-Prüfung. Interne Felder (_ordner) werden nicht geschrieben. */
export async function speicherePolice(host, police, { wer = "hand", aktion = "police.geaendert", details = "" } = {}) {
  const { _ordner, ...p } = police;
  if (!_ordner) throw new Error("EINVAL: Ordner der Police unbekannt");
  p.geaendert = zeitstempel();
  p.geaendertVon = wer;
  const fehler = pruefePolice(p);
  if (fehler.length) throw new Error("Police ungültig: " + fehler.join("; "));
  await writeJson(host, `${_ordner}/police.json`, p, { wer, aktion, details: `${p.id}${details ? ": " + details : ""}` });
  return { ...p, _ordner };
}

export function bestaetigeDeckung(police, bi, di) {
  const p = kopie(police);
  const d = p.bausteine[bi].deckungen[di];
  d.bestaetigt = true;
  d.geaendertVon = "hand";
  return { police: p, details: `${p.bausteine[bi].sparte}/${d.risiko} bestätigt` };
}

/** Änderung einer Deckung. Bestätigte Deckungen nur mit ausdrücklicher Freigabe (Regel 2). */
export function aendereDeckung(police, bi, di, werte, { bestaetigteUeberschreiben = false } = {}) {
  const p = kopie(police);
  const d = p.bausteine[bi].deckungen[di];
  if (d.bestaetigt && !bestaetigteUeberschreiben) throw new Error("Bestätigte Deckung: Überschreiben erst nach Rückfrage");
  const vorher = { status: d.status, summe: d.summe, selbstbehalt: d.selbstbehalt, bedingungen: d.bedingungen };
  for (const k of ["status", "summe", "selbstbehalt", "bedingungen", "ausschluesse"]) if (k in werte) d[k] = werte[k];
  if (!d.quelle) d.sicherheit = "unsicher";
  d.geaendertVon = "hand";
  d.bestaetigt = true;   // von Hand gesetzte Werte gelten als bestätigt
  const diff = Object.keys(vorher).filter((k) => JSON.stringify(vorher[k]) !== JSON.stringify(d[k])).map((k) => `${k}: ${vorher[k] ?? "–"} → ${d[k] ?? "–"}`);
  return { police: p, details: `${p.bausteine[bi].sparte}/${d.risiko} ${diff.join(", ") || "unverändert"}` };
}

/** Allgemeine Felder (Status, Hotlines, Kündigung, Notizen). Pfade wie "versicherer.hotline". */
export function aenderePolice(police, werte) {
  const p = kopie(police);
  const diff = [];
  for (const [pfad, wert] of Object.entries(werte)) {
    const teile = pfad.split("."); let o = p;
    for (const t of teile.slice(0, -1)) o = o[t] ??= {};
    const k = teile.at(-1);
    if ((o[k] ?? "") !== (wert ?? "")) { diff.push(`${pfad}: ${o[k] ?? "–"} → ${wert || "–"}`); o[k] = wert; }
  }
  return { police: p, details: diff.join(", ") };
}

/** Archivieren: Status setzen, Ordner nach archiv/ verschieben. */
export async function archiviere(host, police, status = "gekuendigt") {
  const name = police._ordner.split("/").pop();
  const ziel = `archiv/${name}`;
  const p = await speicherePolice(host, { ...kopie(police), _ordner: police._ordner, status }, { aktion: "police.status", details: `Status ${status}` });
  await host.moveDir(police._ordner, ziel);
  await log(host, "hand", "police.archiviert", police._ordner, `→ ${ziel} (${p.id})`);
  return ziel;
}
