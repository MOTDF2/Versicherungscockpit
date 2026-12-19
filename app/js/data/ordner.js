// M1: Struktur des Datenordners gemäss DATENMODELL.md anlegen.
import { readJson, writeJson, log } from "./store.js";
import { heuteIso } from "../util/format.js";

export const STRUKTUR = [
  "_eingang", "_nicht-zugeordnet", "_papierkorb",
  "_system", "_system/katalog/standard/sparten", "_system/katalog/eigene/sparten",
  "policen", "offerten", "faelle", "archiv",
];

export const EINSTELLUNGEN_STANDARD = {
  schemaVersion: 1,
  exportordnerName: "",
  export: { notfallblatt: true, uebersicht: true, fristenIcs: true, lesekopie: true, auto: true, uebersichtMitBetraegen: true },
  notfallblattFelder: ["sparte", "versicherer", "policeNr", "versichertePersonKk", "hotline", "schadenHotline", "assistance24h", "sofortmassnahmen"],
  erinnerungen: { vorlaufTage: [90, 30, 7] },
  schwaerzung: { ahv: true, iban: true, karten: true, geburtsdaten: false, eigeneMuster: [] },
  eingangPollingMinuten: 5,
};

export const PROFIL_STANDARD = {
  schemaVersion: 1,
  haushalt: { personen: [] },
  wohnen: { art: null, kanton: "", hausratNeuwertChf: null },
  erwerb: { status: null, uvgNichtberufsunfall: null, kollektivTaggeld: null },
  mobilitaet: { autos: 0, motorraeder: 0, velos: 0, eBikes: 0, fremdeFahrzeugeLenken: false },
  reisen: { proJahr: 0, ausserhalbEuropa: false },
  besonderes: { haustiere: [], wertsachenChf: null, hobbys: [], onlineEinkaeufe: null },
  geaendert: null,
};

/** Fehlende Ordner und Grunddateien anlegen. Bestehendes bleibt unverändert. Gibt Liste des Angelegten zurück. */
export async function einrichten(host) {
  const neu = [];
  for (const d of STRUKTUR) if (!(await host.exists(d))) { await host.mkdirp(d); neu.push(d + "/"); }
  if (!(await host.exists("_system/einstellungen.json"))) {
    await writeJson(host, "_system/einstellungen.json", EINSTELLUNGEN_STANDARD, { aktion: "einstellungen.erstellt" });
    neu.push("_system/einstellungen.json");
  }
  if (!(await host.exists("_system/profil.json"))) {
    await writeJson(host, "_system/profil.json", { ...PROFIL_STANDARD, geaendert: heuteIso() }, { aktion: "profil.erstellt" });
    neu.push("_system/profil.json");
  }
  if (neu.length) await log(host, "app", "ordner.eingerichtet", ".", neu.join(", "));
  return neu;
}

export async function istEingerichtet(host) {
  for (const d of ["_system", "policen", "_eingang"]) if (!(await host.exists(d))) return false;
  return true;
}

/** Alle Policen lesen (aktive und andere). Fehlerhafte Dateien werden gemeldet, nicht verschluckt. */
export async function ladePolicen(host, ordner = "policen") {
  const out = [], fehler = [];
  if (!(await host.exists(ordner))) return { policen: out, fehler };
  for (const e of await host.readdir(ordner)) {
    if (!e.isDirectory) continue;
    const p = `${ordner}/${e.name}/police.json`;
    try { if (await host.exists(p)) out.push({ ...(await readJson(host, p)), _ordner: `${ordner}/${e.name}` }); }
    catch (err) { fehler.push({ datei: p, text: err.message }); }
  }
  return { policen: out, fehler };
}

export async function eingangDateien(host) {
  if (!(await host.exists("_eingang"))) return [];
  return (await host.readdir("_eingang")).filter((e) => e.isFile && !e.name.startsWith("."));
}
