// M1: Katalog laden. Standard (mit der App ausgeliefert) + eigene Ergänzungen im Datenordner, Merge per id.
import { readJson, log } from "./store.js";
import { unbekannteOperatoren } from "./jsonlogic.js";

const STD = "_system/katalog/standard";
const EIG = "_system/katalog/eigene";

/** Standardkatalog der App laden. laden(pfad) liefert JSON (im Browser per fetch). */
export async function ladeStandard(laden) {
  const kat = await laden("katalog/katalog.json");
  const sparten = await Promise.all(kat.sparten.map((f) => laden("katalog/" + f)));
  return { stand: kat.stand, sparten, risiken: await laden("katalog/" + kat.risiken), regeln: await laden("katalog/" + kat.regeln), vorlage: await laden("katalog/" + kat.vorlage), lebensereignisse: kat.lebensereignisse ? await laden("katalog/" + kat.lebensereignisse) : { ereignisse: [] },
    lebensbereiche: kat.lebensbereiche ? await laden("katalog/" + kat.lebensbereiche) : { bereiche: [] },
    richtwerte: kat.richtwerte ? await laden("katalog/" + kat.richtwerte) : {} };
}

/** Kopie nach _system/katalog/standard/ (jede neue App-Version). eigene/ wird nie angefasst. */
export async function kopiereStandard(host, std, appVersion) {
  const marke = `${STD}/version.txt`;
  const alt = (await host.exists(marke)) ? (await host.readText(marke)).trim() : "";
  if (alt === appVersion) return false;
  await host.mkdirp(`${STD}/sparten`);
  for (const s of std.sparten) await host.writeText(`${STD}/sparten/${s.id}.json`, JSON.stringify(s, null, 2) + "\n");
  await host.writeText(`${STD}/risiken.json`, JSON.stringify(std.risiken, null, 2) + "\n");
  await host.writeText(`${STD}/regeln.json`, JSON.stringify(std.regeln, null, 2) + "\n");
  await host.writeText(`${STD}/_vorlage.json`, JSON.stringify(std.vorlage, null, 2) + "\n");
  await host.writeText(`${STD}/lebensereignisse.json`, JSON.stringify(std.lebensereignisse, null, 2) + "\n");
  if (std.lebensbereiche) await host.writeText(`${STD}/lebensbereiche.json`, JSON.stringify(std.lebensbereiche, null, 2) + "\n");
  if (std.richtwerte) await host.writeText(`${STD}/richtwerte.json`, JSON.stringify(std.richtwerte, null, 2) + "\n");
  await host.writeText(marke, appVersion + "\n");
  await log(host, "app", "katalog.standard.aktualisiert", STD, `Version ${appVersion}`);
  return true;
}

/** Eigene Sparten, Risiken und Regeln aus dem Datenordner lesen. */
export async function ladeEigene(host) {
  const eigene = { sparten: [], risiken: [], regeln: { kuendigung: [], fristen: [], pruefung: [] }, lebensereignisse: [], lebensbereiche: [], fehler: [] };
  if (await host.exists(`${EIG}/sparten`)) {
    for (const e of await host.readdir(`${EIG}/sparten`)) {
      if (!e.isFile || !e.name.endsWith(".json") || e.name.startsWith("_")) continue;
      try { eigene.sparten.push({ ...(await readJson(host, `${EIG}/sparten/${e.name}`)), _eigen: true }); }
      catch (err) { eigene.fehler.push({ datei: e.name, text: err.message }); }
    }
  }
  try { eigene.lebensereignisse = (await readJson(host, `${EIG}/lebensereignisse.json`, { ereignisse: [] })).ereignisse ?? []; }
  catch (err) { eigene.fehler.push({ datei: "lebensereignisse.json", text: err.message }); }
  try { eigene.lebensbereiche = (await readJson(host, `${EIG}/lebensbereiche.json`, { bereiche: [] })).bereiche ?? []; }
  catch (err) { eigene.fehler.push({ datei: "lebensbereiche.json", text: err.message }); }
  try { eigene.risiken = (await readJson(host, `${EIG}/risiken.json`, { risiken: [] })).risiken ?? []; }
  catch (err) { eigene.fehler.push({ datei: "risiken.json", text: err.message }); }
  try { const r = await readJson(host, `${EIG}/regeln.json`, {}); for (const k of Object.keys(eigene.regeln)) eigene.regeln[k] = r[k] ?? []; }
  catch (err) { eigene.fehler.push({ datei: "regeln.json", text: err.message }); }
  return eigene;
}

/** Merge per id: eigene überschreiben Standard; "deaktiviert": true blendet aus. */
export function mergeListe(std = [], eig = []) {
  const m = new Map(std.map((x) => [x.id, x]));
  for (const x of eig) m.set(x.id, x);
  return [...m.values()].filter((x) => !x.deaktiviert);
}

export function merge(std, eigene) {
  const sparten = mergeListe(std.sparten, eigene.sparten).sort((a, b) => a.name.localeCompare(b.name, "de"));
  const risiken = mergeListe(std.risiken.risiken, eigene.risiken);
  const regeln = { ...std.regeln };
  for (const k of ["kuendigung", "fristen", "pruefung"]) regeln[k] = mergeListe(std.regeln[k], eigene.regeln[k]);
  const lebensereignisse = mergeListe(std.lebensereignisse?.ereignisse ?? [], eigene.lebensereignisse ?? []);
  const lebensbereiche = mergeListe(std.lebensbereiche?.bereiche ?? [], eigene.lebensbereiche ?? []);
  const k = { stand: std.stand, gruppen: std.risiken.gruppen, sparten, risiken, regeln, lebensereignisse, lebensbereiche, richtwerte: std.richtwerte ?? {}, vorlage: std.vorlage, fehler: eigene.fehler ?? [] };
  k.warnungen = pruefeKatalog(k);
  return k;
}

function vars(o, acc = []) {
  if (Array.isArray(o)) o.forEach((x) => vars(x, acc));
  else if (o && typeof o === "object") for (const [key, v] of Object.entries(o)) key === "var" ? acc.push(Array.isArray(v) ? v[0] : v) : vars(v, acc);
  return acc;
}

/** Katalog-Prüfung: unbekannte Risiken/Regeln/Pfade, Vergleiche mit evtl. fehlenden Werten ohne !!-Absicherung. */
export function pruefeKatalog(k) {
  const w = [];
  const rids = new Set(k.risiken.map((r) => r.id));
  const kids = new Set(k.regeln.kuendigung.map((r) => r.id));
  const sp = new Map(k.sparten.map((s) => [s.id, s]));
  for (const s of k.sparten) {
    for (const r of s.risiken ?? []) if (!rids.has(r)) w.push(`Sparte ${s.id}: unbekanntes Risiko ${r}`);
    const kr = typeof s.kuendigungsregel === "string" ? [s.kuendigungsregel] : (s.kuendigungsregel ?? []).map((x) => x.regel);
    for (const r of kr) if (!kids.has(r)) w.push(`Sparte ${s.id}: unbekannte Kündigungsregel ${r}`);
  }
  // Gefährlich ist ein fehlender Wert auf der «kleinen» Seite: 95000 > null ist true.
  // Immer vorhandene Werte: abgeleitet.* und risiko.<id>.<zahl> (DATENMODELL 8)
  const immerDa = (v) => /^abgeleitet\./.test(v) || /^risiko\.[^.]+\.(anzahl|gedeckt|teilweise|bedingt|unklar)$/.test(v);
  for (const r of k.regeln.pruefung) {
    for (const v of vars(r.wenn)) {
      const p = v.split(".");
      if (p[0] === "risiko" && !rids.has(p[1])) w.push(`Regel ${r.id}: unbekanntes Risiko ${p[1]}`);
      if (p[0] === "sparte" || p[0] === "sparten") {
        if (!sp.has(p[1])) w.push(`Regel ${r.id}: unbekannte Sparte ${p[1]}`);
        else if (p[2] === "details" && p[3] && !(sp.get(p[1]).felder ?? []).some((f) => f.key === p[3])) w.push(`Regel ${r.id}: unbekanntes Feld ${p[1]}.${p[3]}`);
      }
    }
    for (const op of unbekannteOperatoren(r.wenn)) w.push(`Regel ${r.id}: unbekannter Operator ${op}`);
    const text = JSON.stringify(r.wenn);
    const vergleiche = [];
    (function such(o) {
      if (Array.isArray(o)) o.forEach(such);
      else if (o && typeof o === "object") for (const [op, a] of Object.entries(o)) { if ((op === ">" || op === ">=") && Array.isArray(a)) vergleiche.push(a[1]);
        if ((op === "<" || op === "<=") && Array.isArray(a)) vergleiche.push(a[0]);
        such(a); }
    })(r.wenn);
    for (const a of vergleiche) {
      for (const v of vars(a)) if (!immerDa(v) && !text.includes(`{"!!":{"var":"${v}"}}`)) w.push(`Regel ${r.id}: Vergleich mit ${v} ohne !!-Absicherung`);
    }
  }
  const gruppen = new Set(k.risiken.map((r) => r.gruppe));
  for (const b of k.lebensbereiche ?? []) for (const g of b.gruppen ?? []) if (!gruppen.has(g)) w.push(`Lebensbereich ${b.id}: unbekannte Risikogruppe ${g}`);
  const regelIds = new Set(k.regeln.pruefung.map((r) => r.id));
  for (const e of k.lebensereignisse ?? []) for (const p of e.punkte ?? []) if (p.regel && !regelIds.has(p.regel)) w.push(`Lebensereignis ${e.id}: unbekannte Regel ${p.regel}`);
  return w;
}
