// M5/M6: Kontext bauen (DATENMODELL 8), Prüfregeln und generische Befunde auswerten, Quittierungen übernehmen.
import { apply, varPfade, getVar } from "./jsonlogic.js";
import { heuteIso, zeitstempel, datum } from "../util/format.js";
import { kurzname } from "../util/versicherer.js";

export const ZAEHLT = ["gedeckt", "teilweise", "bedingt"];
export const STUFEN = ["rot", "orange", "gelb", "blau"];

/** Alle aktiven Bausteine mit Police-Bezug. */
export function aktiveBausteine(policen) {
  const out = [];
  for (const p of policen) {
    if (p.status !== "aktiv") continue;
    (p.bausteine ?? []).forEach((b, bi) => out.push({ ...b, policeId: p.id, bi, police: p }));
  }
  return out;
}

/** Versicherte Personen einer Police (leer = ganzer Haushalt, z. B. Hausrat oder Privathaftpflicht). */
export const personenVon = (p) => (p?.versichertePersonen ?? []).map((n) => String(n).trim()).filter(Boolean);
/** Deckt die Police diese Person? Policen ohne Personen gelten für alle. */
export const deckt = (p, person) => { const ps = personenVon(p); return !ps.length || ps.includes(person); };

/** Wie oft ist dieselbe Person gedeckt (Maximum über alle Personen)? policen: je deckendem Baustein die Police.
 *  Mehrere Grundversicherungen für verschiedene Personen sind so keine Doppeldeckung. */
export function anzahlJePerson(policen) {
  const namen = [...new Set(policen.flatMap(personenVon))];
  if (!namen.length) return policen.length;
  return Math.max(...namen.map((n) => policen.filter((p) => deckt(p, n)).length));
}

export function kontext({ policen = [], profil = {}, katalog, heute = heuteIso() }) {
  const bausteine = aktiveBausteine(policen);
  const sparten = {}, sparte = {};
  for (const b of bausteine) {
    const eintrag = { details: b.details ?? {}, deckungen: b.deckungen ?? [], policeId: b.policeId, praemie: b.praemie };
    (sparten[b.sparte] ??= []).push(eintrag);
    sparte[b.sparte] ??= eintrag;
  }
  const risiko = {};
  for (const r of katalog.risiken) risiko[r.id] = { anzahl: 0, gedeckt: 0, teilweise: 0, bedingt: 0, unklar: 0, nicht_gedeckt: 0, policen: [], art: r.art };
  for (const b of bausteine) {
    for (const d of b.deckungen ?? []) {
      const x = (risiko[d.risiko] ??= { anzahl: 0, gedeckt: 0, teilweise: 0, bedingt: 0, unklar: 0, nicht_gedeckt: 0, policen: [], art: "gemischt" });
      if (d.status in x) x[d.status]++;
      if (ZAEHLT.includes(d.status)) { (x._p ??= []).push(b.police); x.policen.push({ policeId: b.policeId, sparte: b.sparte, status: d.status }); }
    }
  }
  // anzahl = Mehrfachdeckung derselben Person; anzahlBausteine = alle deckenden Bausteine
  for (const x of Object.values(risiko)) { x.anzahlBausteine = x._p?.length ?? 0; x.anzahl = x._p ? anzahlJePerson(x._p) : 0; delete x._p; }
  const pers = profil?.haushalt?.personen ?? [];
  const m = profil?.mobilitaet ?? {};
  const abgeleitet = {
    anzahlKinder: pers.filter((p) => p.rolle === "kind").length,
    anzahlMotorfahrzeuge: (+m.autos || 0) + (+m.motorraeder || 0),
    anzahlVelos: (+m.velos || 0) + (+m.eBikes || 0),
    anzahlHaustiere: (profil?.besonderes?.haustiere ?? []).length,
  };
  return { profil: profil ?? {}, sparte, sparten, risiko, abgeleitet, heute };
}

/** Fingerabdruck: Regel + Bezug + die Werte, auf denen der Befund beruht. Ändern sich Daten, erscheint der Befund wieder. */
function fingerabdruck(regel, bezug, werte) {
  return JSON.stringify([regel, bezug ?? null, werte ?? null]);
}

export function auswerten(katalog, ktx, { avb = [], policen = [] } = {}) {
  const befunde = [];
  const generisch = Object.fromEntries((katalog.regeln.generisch ?? []).map((g) => [g.id, g]));

  // 1. Prüfregeln aus regeln.json
  for (const r of katalog.regeln.pruefung) {
    let treffer;
    try { treffer = apply(r.wenn, ktx); } catch (e) { befunde.push({ regel: r.id, stufe: "gelb", titel: `Regel ${r.id} nicht auswertbar`, text: e.message, bezug: {}, quelle: null, _fp: fingerabdruck(r.id, { fehler: true }, e.message) }); continue; }
    if (!treffer || (Array.isArray(treffer) && !treffer.length)) continue;
    const pfade = varPfade(r.wenn);
    // «heute» gehört nicht in den Fingerabdruck, sonst ginge jede Quittierung am nächsten Tag verloren.
    const werte = Object.fromEntries(pfade.filter((p) => p !== "heute" && !p.startsWith("heute.")).map((p) => [p, getVar(ktx, p)]));
    const spartePfad = pfade.find((p) => p.startsWith("sparte."));
    const bezug = {};
    if (spartePfad) { const id = getVar(ktx, spartePfad.split(".").slice(0, 2).join(".") + ".policeId"); if (id) bezug.policeId = id; }
    const risikoPfad = pfade.find((p) => p.startsWith("risiko."));
    if (risikoPfad) bezug.risiko = risikoPfad.split(".")[1];
    befunde.push({ regel: r.id, stufe: r.stufe, titel: r.titel, text: r.text, bezug, quelle: r.quelle ?? null, stand: r.stand, verifizieren: !!r.verifizieren, _fp: fingerabdruck(r.id, bezug, werte) });
  }

  // 2. Doppeldeckung je Risiko nach Art (schaden | summe | gemischt)
  const art2regel = { schaden: "G-DOPPEL-SCHADEN", summe: "G-KUMUL-SUMME", gemischt: "G-DOPPEL-GEMISCHT" };
  for (const r of katalog.risiken) {
    const x = ktx.risiko[r.id];
    if (!x || x.anzahl < 2) continue;
    const g = generisch[art2regel[r.art] ?? "G-DOPPEL-GEMISCHT"];
    if (!g) continue;
    const ids = [...new Set(x.policen.map((p) => p.policeId))].sort();
    befunde.push({ regel: g.id, stufe: g.stufe, titel: `${r.name}: ${x.anzahl}-fach gedeckt`, text: g.text, bezug: { risiko: r.id, policen: ids }, quelle: null, _fp: fingerabdruck(g.id, { risiko: r.id }, x.policen) });
  }

  // 3. Bedingte Deckungen und unsichere/unbestätigte Werte
  const policenMitUnsicher = new Map();
  for (const [sp, liste] of Object.entries(ktx.sparten)) {
    for (const b of liste) {
      for (const d of b.deckungen) {
        if (d.status === "bedingt" && generisch["G-BEDINGT"]) {
          const name = katalog.risiken.find((r) => r.id === d.risiko)?.name ?? d.risiko;
          befunde.push({ regel: "G-BEDINGT", stufe: generisch["G-BEDINGT"].stufe, titel: `${name}: nur bedingt gedeckt`, text: `${generisch["G-BEDINGT"].text}${d.bedingungen ? " Bedingung: " + d.bedingungen : ""}`, bezug: { policeId: b.policeId, risiko: d.risiko }, quelle: d.quelle ?? null, _fp: fingerabdruck("G-BEDINGT", { policeId: b.policeId, risiko: d.risiko }, d.bedingungen) });
        }
        if (d.sicherheit === "unsicher" || !d.bestaetigt) {
          const m = policenMitUnsicher.get(b.policeId) ?? [];
          m.push(`${sp}/${d.risiko}`); policenMitUnsicher.set(b.policeId, m);
        }
      }
    }
  }
  if (generisch["G-UNSICHER"]) for (const [policeId, liste] of policenMitUnsicher) {
    befunde.push({ regel: "G-UNSICHER", stufe: generisch["G-UNSICHER"].stufe, titel: `${liste.length} Deckung(en) unbestätigt oder ohne Fundstelle`, text: generisch["G-UNSICHER"].text, bezug: { policeId }, quelle: null, _fp: fingerabdruck("G-UNSICHER", { policeId }, liste) });
  }

  // 4. Änderungs-Check AVB alt/neu (M10) und Prämienerhöhung
  for (const c of avb) {
    const rot = c.aenderungen.filter((a) => a.stufe === "rot");
    const g = generisch[rot.length ? "G-AVB-VERSCHLECHTERUNG" : "G-AVB-AENDERUNG"];
    if (!g || !c.aenderungen.length) continue;
    const liste = (rot.length ? rot : c.aenderungen).map((a) => a.titel);
    befunde.push({ regel: g.id, stufe: g.stufe, titel: `AVB ab ${datum(c.neu.gueltigAb)}: ${rot.length ? liste.join("; ") : c.aenderungen.length + " Änderung(en)"}`, text: g.text,
      bezug: { policeId: c.policeId }, quelle: { dokument: c.neu.datei, seite: rot[0]?.neu?.seite ?? null }, _fp: fingerabdruck(g.id, { policeId: c.policeId, neu: c.neu.datei }, liste) });
  }
  if (generisch["G-PRAEMIE-ERHOEHT"]) for (const p of policen.filter((x) => x.status === "aktiv")) {
    const v = [...(p.praemienVerlauf ?? [])].sort((a, b) => a.jahr - b.jahr).slice(-2);
    if (v.length === 2 && v[1].total > v[0].total) {
      const g = generisch["G-PRAEMIE-ERHOEHT"], pz = Math.round(((v[1].total - v[0].total) / v[0].total) * 1000) / 10;
      befunde.push({ regel: g.id, stufe: g.stufe, titel: `Prämie ${kurzname(p.versicherer) ?? p.id} ${v[1].jahr}: +${pz} %`, text: g.text, bezug: { policeId: p.id }, quelle: null, _fp: fingerabdruck(g.id, { policeId: p.id }, v) });
    }
  }

  // Fingerabdrücke eindeutig machen (z. B. gleiche bedingte Deckung in zwei Bausteinen derselben Police).
  const gesehen = new Map();
  for (const b of befunde) {
    const n = gesehen.get(b._fp) ?? 0;
    gesehen.set(b._fp, n + 1);
    if (n) b._fp = `${b._fp}#${n + 1}`;
  }
  return befunde.sort((a, b) => STUFEN.indexOf(a.stufe) - STUFEN.indexOf(b.stufe));
}

/** Quittierungen aus der alten befunde.json übernehmen, solange der Fingerabdruck gleich ist. */
export function mitQuittierungen(neu, alt) {
  const q = new Map((alt?.befunde ?? []).filter((b) => b.quittiert).map((b) => [b.fingerabdruck, b.quittiert]));
  return neu.map(({ _fp, ...b }) => ({ ...b, fingerabdruck: _fp, quittiert: q.get(_fp) ?? null }));
}

export function befundeDatei(befunde) {
  return { schemaVersion: 1, erstellt: zeitstempel(), befunde };
}

/** true, wenn sich die Befunde (ohne Zeitstempel) geändert haben. */
export function geaendert(alt, neu) {
  return JSON.stringify(alt?.befunde ?? null) !== JSON.stringify(neu);
}
