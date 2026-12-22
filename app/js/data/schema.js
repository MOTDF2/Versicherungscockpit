// Schema-Prüfung für police.json (DATENMODELL 2). Gibt Liste von Fehlern zurück (leer = gültig).
export const POLICE_STATUS = ["aktiv", "gekuendigt", "abgelaufen", "sistiert"];
export const DECKUNG_STATUS = ["gedeckt", "teilweise", "nicht_gedeckt", "bedingt", "unklar"];
export const SICHERHEIT = ["sicher", "unsicher"];
export const DOKUMENT_TYP = ["police", "avb", "zusatzbedingungen", "nachtrag", "praemienrechnung", "praemienanpassung", "offerte", "schadenabrechnung", "korrespondenz", "produktinfo", "sonstiges"];

import { periode, PERIODEN } from "../util/periode.js";

const istDatum = (v) => v == null || v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v);
const istZahl = (v) => v == null || (typeof v === "number" && Number.isFinite(v));

/** Hinweise, die das Speichern nicht verhindern, aber zu falschen Zahlen führen können. */
export function hinweisePolice(p) {
  return periode(p?.praemie?.periode) ? [] : [`praemie.periode unbekannt («${p.praemie.periode}»), Prämie zählt nicht mit – erlaubt: ${Object.keys(PERIODEN).join(", ")}`];
}

export function pruefePolice(p) {
  const f = [];
  if (!p || typeof p !== "object") return ["kein Objekt"];
  if (p.schemaVersion !== 1) f.push("schemaVersion muss 1 sein");
  if (!/^[a-z0-9-]+$/.test(p.id ?? "")) f.push("id: nur a-z, 0-9 und -");
  if (!POLICE_STATUS.includes(p.status)) f.push(`status ungültig: ${p.status}`);
  for (const k of ["beginn", "ablauf"]) if (!istDatum(p[k])) f.push(`${k}: Datum JJJJ-MM-TT`);
  if (p.kuendigung) for (const k of ["naechsterTermin", "spaetestensEingang"]) if (!istDatum(p.kuendigung[k])) f.push(`kuendigung.${k}: Datum JJJJ-MM-TT`);
  if (p.praemie && !istZahl(p.praemie.total)) f.push("praemie.total: Zahl");
  if (!Array.isArray(p.bausteine)) f.push("bausteine: Liste fehlt");
  (p.bausteine ?? []).forEach((b, i) => {
    if (!b.sparte) f.push(`bausteine[${i}].sparte fehlt`);
    if (!istZahl(b.praemie)) f.push(`bausteine[${i}].praemie: Zahl`);
    (b.deckungen ?? []).forEach((d, j) => {
      const w = `bausteine[${i}].deckungen[${j}]`;
      if (!d.risiko) f.push(`${w}.risiko fehlt`);
      if (!DECKUNG_STATUS.includes(d.status)) f.push(`${w}.status ungültig: ${d.status}`);
      if (!SICHERHEIT.includes(d.sicherheit)) f.push(`${w}.sicherheit ungültig: ${d.sicherheit}`);
      if (!istZahl(d.summe) || !istZahl(d.selbstbehalt)) f.push(`${w}: summe/selbstbehalt müssen Zahlen sein`);
      if (d.sicherheit === "sicher" && !d.quelle) f.push(`${w}: «sicher» ohne Fundstelle (Regel 5)`);
    });
  });
  (p.dokumente ?? []).forEach((d, i) => { if (!DOKUMENT_TYP.includes(d.typ)) f.push(`dokumente[${i}].typ ungültig: ${d.typ}`); });
  return f;
}
