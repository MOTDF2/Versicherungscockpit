// M5/M6: Kontext bauen (DATENMODELL 8), Prüfregeln und generische Befunde auswerten, Quittierungen übernehmen.
import { apply, varPfade, getVar } from "./jsonlogic.js";
import { heuteIso, zeitstempel, datum } from "../util/format.js";
import { kurzname } from "../util/versicherer.js";
import { gleichePerson } from "../util/person.js";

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
export const deckt = (p, person) => { const ps = personenVon(p); return !ps.length || ps.some((n) => gleichePerson(n, person)); };

/** Wie oft ist dieselbe Person gedeckt (Maximum über alle Personen)? policen: je deckendem Baustein die Police.
 *  Mehrere Grundversicherungen für verschiedene Personen sind so keine Doppeldeckung. */
export function anzahlJePerson(policen) {
  const namen = [...new Set(policen.flatMap(personenVon))];
  if (!namen.length) return policen.length;
  return Math.max(...namen.map((n) => policen.filter((p) => deckt(p, n)).length));
}

/**
 * Mehrfachdeckung für den Hinweis «doppelt». eintraege: [{ police, sparte }] der deckenden Bausteine. Keine Doppeldeckung sind:
 * Klauseln (Risiko mit keineDoppeldeckung) und Sparten, die eine andere nur ergänzt (Sparte mit ergaenztDurch, z. B. KVG durch Zusatz).
 */
export function doppelAnzahl(eintraege, risiko, katalog) {
  if (risiko?.keineDoppeldeckung) return Math.min(1, eintraege.length);
  const ergaenzt = (s) => katalog.sparten.find((x) => x.id === s)?.ergaenztDurch ?? [];
  const zaehle = (l) => { const da = new Set(l.map((e) => e.sparte)); return l.filter((e) => !ergaenzt(e.sparte).some((s) => da.has(s))).length; };
  const namen = [...new Set(eintraege.flatMap((e) => personenVon(e.police)))];
  if (!namen.length) return zaehle(eintraege);
  return Math.max(...namen.map((n) => zaehle(eintraege.filter((e) => deckt(e.police, n)))));
}

/** Zähler je Risiko über die gegebenen Bausteine. */
function risikoZaehler(bausteine, katalog) {
  const risiko = {};
  const leer = (art) => ({ anzahl: 0, gedeckt: 0, teilweise: 0, bedingt: 0, unklar: 0, nicht_gedeckt: 0, policen: [], art });
  for (const r of katalog.risiken) risiko[r.id] = leer(r.art);
  const deckend = new Map();
  for (const b of bausteine) for (const d of b.deckungen ?? []) {
    const x = (risiko[d.risiko] ??= leer("gemischt"));
    if (d.status in x) x[d.status]++;
    if (ZAEHLT.includes(d.status)) {
      if (!deckend.has(d.risiko)) deckend.set(d.risiko, []);
      deckend.get(d.risiko).push({ police: b.police, sparte: b.sparte });
      x.policen.push({ policeId: b.policeId, sparte: b.sparte, status: d.status });
    }
  }
  // anzahl = Mehrfachdeckung derselben Person; anzahlBausteine = alle deckenden Bausteine; doppel = davon wirklich doppelt
  for (const [id, x] of Object.entries(risiko)) {
    const l = deckend.get(id) ?? [];
    x.anzahlBausteine = l.length; x.anzahl = l.length ? anzahlJePerson(l.map((e) => e.police)) : 0;
    x.doppel = doppelAnzahl(l, katalog.risiken.find((r) => r.id === id), katalog);
  }
  return risiko;
}

/** Angaben zu einer Person für Regeln mit "je": "baustein" (person.*). Ohne Namen gilt die Person «ich» bzw. profil.erwerb. */
function personKontext(profil, name) {
  const alle = (profil?.haushalt?.personen ?? []).filter((p) => p.name);
  const p = name ? alle.find((x) => gleichePerson(x.name, name)) : null;
  const allgemein = profil?.erwerb?.uvgNichtberufsunfall ?? null;
  if (!name || !alle.length) return { name: null, uvgNichtberufsunfall: allgemein };
  return { name: p?.name ?? name, rolle: p?.rolle ?? null, uvgNichtberufsunfall: p?.uvgNichtberufsunfall ?? (p?.rolle === "ich" ? allgemein : null) };
}

/** Namen, die nur im Profil oder nur in Policen vorkommen; dort sind Prüfungen je Person nicht möglich. */
export function personenAbgleich(profil, bausteine) {
  const profilNamen = (profil?.haushalt?.personen ?? []).map((p) => String(p.name ?? "").trim()).filter(Boolean);
  const policenNamen = [...new Set(bausteine.flatMap((b) => personenVon(b.police)))];
  if (!profilNamen.length || !policenNamen.length) return { bekannt: [], nurProfil: [], nurPolicen: [] };
  const hat = (l, n) => l.some((x) => gleichePerson(x, n));
  return { bekannt: profilNamen.filter((n) => hat(policenNamen, n)), nurProfil: profilNamen.filter((n) => !hat(policenNamen, n)), nurPolicen: policenNamen.filter((n) => !hat(profilNamen, n)) };
}

export function kontext({ policen = [], profil = {}, katalog, heute = heuteIso() }) {
  const bausteine = aktiveBausteine(policen);
  const sparten = {}, sparte = {};
  for (const b of bausteine) {
    const eintrag = { details: b.details ?? {}, deckungen: b.deckungen ?? [], policeId: b.policeId, praemie: b.praemie };
    (sparten[b.sparte] ??= []).push(eintrag);
    sparte[b.sparte] ??= eintrag;
  }
  const risiko = risikoZaehler(bausteine, katalog);
  const pers = profil?.haushalt?.personen ?? [];
  const m = profil?.mobilitaet ?? {};
  const abgeleitet = {
    anzahlKinder: pers.filter((p) => p.rolle === "kind").length,
    anzahlMotorfahrzeuge: (+m.autos || 0) + (+m.motorraeder || 0),
    anzahlVelos: (+m.velos || 0) + (+m.eBikes || 0),
    anzahlHaustiere: (profil?.besonderes?.haustiere ?? []).length,
  };
  return { profil: profil ?? {}, sparte, sparten, risiko, abgeleitet, heute, bausteine, personen: personenAbgleich(profil, bausteine) };
}

/** Fingerabdruck: Regel + Bezug + die Werte, auf denen der Befund beruht. Ändern sich Daten, erscheint der Befund wieder. */
function fingerabdruck(regel, bezug, werte) {
  return JSON.stringify([regel, bezug ?? null, werte ?? null]);
}

/**
 * Fälle, in denen eine Regel zutrifft: [{ ktx, bezug, personen, teil }].
 *  - ohne "je": einmal über alle Policen
 *  - "je": "person": trifft sie nicht für alle zu, je Person aus dem Profil (nur deren Policen) – z. B. Deckung fehlt nur bei einer Person
 *  - "je": "baustein" mit "jeSparte": je aktivem Baustein dieser Sparte und versicherter Person – z. B. jede Grundversicherung
 */
function faelleDerRegel(r, ktx, katalog) {
  const ja = (k) => { const t = apply(r.wenn, k); return !(!t || (Array.isArray(t) && !t.length)); };
  if (r.je === "baustein") {
    const out = [];
    for (const b of ktx.bausteine.filter((x) => x.sparte === r.jeSparte)) {
      const eintrag = { details: b.details ?? {}, deckungen: b.deckungen ?? [], policeId: b.policeId, praemie: b.praemie };
      const namen = personenVon(b.police);
      const treffer = (namen.length ? namen : [null]).map((n) => ({ n, k: { ...ktx, sparte: { ...ktx.sparte, [r.jeSparte]: eintrag }, person: personKontext(ktx.profil, n) } })).filter((x) => ja(x.k));
      if (treffer.length) out.push({ ktx: treffer[0].k, bezug: { policeId: b.policeId }, personen: treffer.map((x) => x.n).filter(Boolean) });
    }
    return out;
  }
  if (ja(ktx)) return [{ ktx, personen: [] }];
  if (r.je === "person" && ktx.personen.bekannt.length > 1) {
    const personen = ktx.personen.bekannt.filter((n) => ja({ ...ktx, risiko: risikoZaehler(ktx.bausteine.filter((b) => deckt(b.police, n)), katalog) }));
    if (personen.length) return [{ ktx, personen, teil: true }];
  }
  return [];
}

export const PRAEMIEN_SCHWELLE = 5; // Prozent; darunter nur Info (einstellungen.befunde.praemienSchwelleProzent)

export function auswerten(katalog, ktx, { avb = [], policen = [], praemienSchwelle = PRAEMIEN_SCHWELLE } = {}) {
  const befunde = [];
  const generisch = Object.fromEntries((katalog.regeln.generisch ?? []).map((g) => [g.id, g]));

  // 1. Prüfregeln aus regeln.json
  for (const r of katalog.regeln.pruefung) {
    let treffer;
    try { treffer = faelleDerRegel(r, ktx, katalog); } catch (e) { befunde.push({ regel: r.id, stufe: "gelb", titel: `Regel ${r.id} nicht auswertbar`, text: e.message, bezug: {}, quelle: null, _fp: fingerabdruck(r.id, { fehler: true }, e.message) }); continue; }
    for (const t of treffer) {
    const pfade = varPfade(r.wenn);
    // «heute» gehört nicht in den Fingerabdruck, sonst ginge jede Quittierung am nächsten Tag verloren.
    const werte = Object.fromEntries(pfade.filter((p) => p !== "heute" && !p.startsWith("heute.")).map((p) => [p, getVar(t.ktx, p)]));
    const spartePfad = pfade.find((p) => p.startsWith("sparte."));
    const bezug = { ...(t.bezug ?? {}) };
    if (spartePfad && !bezug.policeId) { const id = getVar(ktx, spartePfad.split(".").slice(0, 2).join(".") + ".policeId"); if (id) bezug.policeId = id; }
    const risikoPfad = pfade.find((p) => p.startsWith("risiko."));
    if (risikoPfad) bezug.risiko = risikoPfad.split(".")[1];
    if (t.personen.length) bezug.personen = t.personen;
    befunde.push({ regel: r.id, stufe: (t.teil && r.stufeTeil) || r.stufe, titel: t.personen.length ? `${r.titel} (${t.personen.join(", ")})` : r.titel, text: r.text, bezug, quelle: r.quelle ?? null, stand: r.stand, verifizieren: !!r.verifizieren, _fp: fingerabdruck(r.id, bezug, werte) });
    }
  }

  // 2. Doppeldeckung je Risiko nach Art (schaden | summe | gemischt)
  const art2regel = { schaden: "G-DOPPEL-SCHADEN", summe: "G-KUMUL-SUMME", gemischt: "G-DOPPEL-GEMISCHT" };
  for (const r of katalog.risiken) {
    const x = ktx.risiko[r.id];
    if (!x || x.doppel < 2) continue;
    const g = generisch[art2regel[r.art] ?? "G-DOPPEL-GEMISCHT"];
    if (!g) continue;
    const ids = [...new Set(x.policen.map((p) => p.policeId))].sort();
    befunde.push({ regel: g.id, stufe: g.stufe, titel: `${r.name}: ${x.doppel}-fach gedeckt`, text: g.text, bezug: { risiko: r.id, policen: ids }, quelle: null, _fp: fingerabdruck(g.id, { risiko: r.id }, x.policen) });
  }

  // 3. Bedingte Deckungen und unsichere/unbestätigte Werte
  const policenMitUnsicher = new Map(), unbestaetigt = new Map();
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
          if (!d.bestaetigt) unbestaetigt.set(b.policeId, (unbestaetigt.get(b.policeId) ?? 0) + 1);
        }
      }
    }
  }
  if (generisch["G-UNSICHER"]) for (const [policeId, liste] of policenMitUnsicher) {
    befunde.push({ regel: "G-UNSICHER", stufe: generisch["G-UNSICHER"].stufe, titel: unbestaetigt.get(policeId) ? `${liste.length} Deckung(en) unbestätigt oder ohne Fundstelle` : `${liste.length} bestätigte Deckung(en) ohne Fundstelle`, text: generisch["G-UNSICHER"].text, bezug: { policeId }, quelle: null, _fp: fingerabdruck("G-UNSICHER", { policeId }, liste) });
  }

  const { nurProfil = [], nurPolicen = [] } = ktx.personen ?? {};
  if (generisch["G-PERSON"] && (nurProfil.length || nurPolicen.length)) {
    const teile = [nurProfil.length ? `nur im Profil: ${nurProfil.join(", ")}` : null, nurPolicen.length ? `nur in Policen: ${nurPolicen.join(", ")}` : null].filter(Boolean);
    befunde.push({ regel: "G-PERSON", stufe: generisch["G-PERSON"].stufe, titel: `Personen nicht zugeordnet – ${teile.join("; ")}`, text: generisch["G-PERSON"].text, bezug: {}, quelle: null, _fp: fingerabdruck("G-PERSON", null, [nurProfil, nurPolicen]) });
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
      befunde.push({ regel: g.id, stufe: pz >= praemienSchwelle ? g.stufe : "blau", titel: `Prämie ${kurzname(p.versicherer) ?? p.id} ${v[1].jahr}: +${pz} %`, text: g.text, bezug: { policeId: p.id }, quelle: null, _fp: fingerabdruck(g.id, { policeId: p.id }, v) });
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
