// M8 Fälle: Schadenfall und Simulation (DATENMODELL 5). Beurteilung, Rückfragen und Entwurf macht der Skill im Chat;
// die App erfasst, zeigt Checkliste, Status und rechnet die Abrechnung nach.
// Redlichkeit (CLAUDE.md Regel 7): Der Sachverhalt wird nie umgeschrieben, nur mit datierten Ergänzungen erweitert.
import { readJson, writeJson, ordnerInPapierkorb, mitAktuellem } from "./store.js";
import { heuteIso, zeitstempel, chf } from "../util/format.js";
import { redact } from "../util/redact.js";

export const FALL_ART = ["schadenfall", "simulation"];
export const FALL_STATUS = ["offen", "gemeldet", "in_bearbeitung", "abgerechnet", "abgelehnt", "abgeschlossen"];
export const STATUS_TEXT = { offen: "offen", gemeldet: "gemeldet", in_bearbeitung: "in Bearbeitung", abgerechnet: "abgerechnet", abgelehnt: "abgelehnt", abgeschlossen: "abgeschlossen" };
/** Offener Schadenfall (Simulationen zählen nicht). */
export const istOffen = (f) => f.art === "schadenfall" && f.status !== "abgeschlossen";
export const FACHPERSON_AB_CHF = 5000;
export const REDLICHKEIT = "Angaben müssen der Wahrheit entsprechen; falsche Angaben gefährden die ganze Leistung.";
const LEISTET = ["gedeckt", "teilweise", "bedingt"];

const slug = (s) => String(s ?? "").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "fall";

export function fallId(titel, datum, vorhanden = []) {
  const basis = `${(datum || heuteIso()).slice(0, 7)}-${slug(titel)}`;
  let id = basis, i = 2;
  while (vorhanden.includes(id)) id = `${basis}-${i++}`;
  return id;
}

export function neuerFall({ art = "schadenfall", titel, datum, ort = "", sachverhalt, betroffenePersonen = [], schaetzungChf = null, risiko = null }, vorhanden = []) {
  return {
    schemaVersion: 1, id: fallId(titel, datum, vorhanden), art, titel: String(titel ?? "").trim(), datum: datum || heuteIso(), ort,
    sachverhalt: String(sachverhalt ?? ""), ergaenzungen: [], betroffenePersonen, schaetzungChf, risiko,
    beurteilung: [], pflichten: [], rueckfragen: [],
    meldung: { an: "", gemeldetAm: null, schadenNr: null, entwurf: "" },
    status: "offen", abrechnung: { betrag: null, schadenChf: null, geprueft: false, bemerkung: "" },
    verlauf: [{ datum: heuteIso(), text: art === "simulation" ? "Simulation erfasst" : "Fall erfasst" }],
  };
}

export function pruefeFall(f) {
  const e = [];
  if (f?.schemaVersion !== 1) e.push("schemaVersion muss 1 sein");
  if (!/^[a-z0-9-]+$/.test(f?.id ?? "")) e.push("id: nur a-z 0-9 -");
  if (!FALL_ART.includes(f?.art)) e.push(`art: ${f?.art}`);
  if (!f?.titel) e.push("titel fehlt");
  if (!f?.sachverhalt?.trim()) e.push("sachverhalt fehlt");
  if (!FALL_STATUS.includes(f?.status)) e.push(`status: ${f?.status}`);
  for (const [k, typ] of [["beurteilung", "array"], ["pflichten", "array"], ["verlauf", "array"]]) if (!Array.isArray(f?.[k])) e.push(`${k} muss ${typ} sein`);
  return e;
}

export async function ladeFaelle(host) {
  const out = [], fehler = [];
  if (!(await host.exists("faelle"))) return { faelle: out, fehler };
  for (const e of await host.readdir("faelle")) {
    if (!e.isDirectory) continue;
    const p = `faelle/${e.name}/fall.json`;
    try { if (await host.exists(p)) out.push(await readJson(host, p)); } catch (err) { fehler.push({ datei: p, text: err.message }); }
  }
  out.sort((a, b) => String(b.datum).localeCompare(String(a.datum)));
  return { faelle: out, fehler };
}

/** Fall löschen = Ordner faelle/<id> samt Belegen in den Papierkorb verschieben (Regel 1, nie endgültig). */
export async function fallInPapierkorb(host, fall, wer = "hand") {
  const id = String(fall?.id ?? "");
  if (!id || /[\\/]/.test(id) || /^\.+$/.test(id)) throw new Error("Ungültige Fall-ID.");
  if (!(await host.exists(`faelle/${id}`))) throw new Error(`Ordner faelle/${id} nicht gefunden.`);
  return ordnerInPapierkorb(host, `faelle/${fall.id}`, wer);
}

/** Speichern mit Prüfung; der ursprüngliche Sachverhalt darf sich nicht ändern. */
export async function speichereFall(host, fall, { wer = "hand", aktion = "fall.geaendert", details = "", alt = null } = {}) {
  if (alt && alt.sachverhalt !== fall.sachverhalt) throw new Error("Der Sachverhalt wird nicht umgeschrieben. Bitte eine datierte Ergänzung hinzufügen.");
  fall = await mitAktuellem(host, `faelle/${fall.id}/fall.json`, alt, fall);
  const fehler = pruefeFall(fall);
  if (fehler.length) throw new Error("Fall ungültig: " + fehler.join("; "));
  fall.geaendert = zeitstempel(); fall.geaendertVon = wer;
  await host.mkdirp(`faelle/${fall.id}/belege`);
  await writeJson(host, `faelle/${fall.id}/fall.json`, fall, { wer, aktion, details: `${fall.id}${details ? ": " + details : ""}` });
  return fall;
}

export function mitVerlauf(fall, text) {
  const f = structuredClone(fall);
  f.verlauf = [...(f.verlauf ?? []), { datum: heuteIso(), text }];
  return f;
}

/** Betroffene Sparten: aus der Beurteilung, sonst aus dem gewählten Hauptrisiko und den aktiven Policen. */
export function betroffeneSparten(fall, policen) {
  const s = new Set();
  for (const b of fall.beurteilung ?? []) if (b.baustein) s.add(b.baustein);
  if (!s.size && fall.risiko) {
    for (const p of policen) if (p.status === "aktiv") for (const b of p.bausteine ?? [])
      if ((b.deckungen ?? []).some((d) => d.risiko === fall.risiko && d.status !== "nicht_gedeckt")) s.add(b.sparte);
  }
  return [...s];
}

/** Checkliste-Vorschläge aus den Sparten-Definitionen (notfall.sofortmassnahmen + schadenCheckliste), ohne Duplikate zu bestehenden Pflichten. */
export function checklisteVorschlaege(fall, policen, katalog) {
  const vorhanden = new Set((fall.pflichten ?? []).map((p) => p.text.trim().toLowerCase()));
  const out = [];
  for (const id of betroffeneSparten(fall, policen)) {
    const sp = katalog.sparten.find((x) => x.id === id);
    if (!sp) continue;
    for (const text of [...(sp.notfall?.sofortmassnahmen ?? []), ...(sp.schadenCheckliste ?? [])]) {
      const k = text.trim().toLowerCase();
      if (vorhanden.has(k)) continue;
      vorhanden.add(k);
      out.push({ text, frist: null, erledigt: false, quelle: `Sparte ${sp.name}` });
    }
  }
  return out;
}

/**
 * Abrechnung nachrechnen: Schaden (abgerechneter Schaden, sonst Schätzung), begrenzt auf die Summe der ersten leistenden Deckung,
 * minus Selbstbehalt. Vergleich mit dem ausbezahlten Betrag. Zeitwert-Abzüge oder Unterversicherung kann die App nicht kennen → Hinweis.
 */
export function nachrechnen(fall, policen = []) {
  const schaden = fall.abrechnung?.schadenChf ?? fall.schaetzungChf ?? null;
  const hinweise = [];
  let d = (fall.beurteilung ?? []).find((b) => LEISTET.includes(b.status));
  if (!d && fall.risiko) {
    // Vorläufig: erste aktive Police, die das Hauptrisiko deckt.
    for (const p of policen) if (!d && p.status === "aktiv") for (const b of p.bausteine ?? []) {
      const x = (b.deckungen ?? []).find((y) => y.risiko === fall.risiko && LEISTET.includes(y.status));
      if (x && !d) d = { ...x, policeId: p.id, baustein: b.sparte };
    }
    if (d) hinweise.push("Vorläufig aus der Police gerechnet (noch keine Beurteilung im Chat).");
  }
  if (schaden == null) return { ok: false, hinweise: ["Schadenbetrag fehlt (Schätzung oder abgerechneter Schaden)."] };
  if (!d) return { ok: false, schaden, hinweise: ["Keine leistende Deckung in der Beurteilung."] };
  const limit = d.summe ?? d.limit ?? null;
  const selbstbehalt = d.selbstbehalt ?? 0;
  const basis = limit != null ? Math.min(schaden, limit) : schaden;
  if (limit != null && schaden > limit) hinweise.push(`Schaden über der Summe/Limite von ${chf(limit)}.`);
  const erwartet = Math.max(0, basis - selbstbehalt);
  const erhalten = fall.abrechnung?.betrag ?? null;
  const differenz = erhalten == null ? null : Math.round((erhalten - erwartet) * 100) / 100;
  if (differenz != null && differenz < 0) hinweise.push("Weniger erhalten als erwartet: Begründung in der Abrechnung prüfen (z. B. Zeitwert, Unterversicherung, Limite, Teilablehnung). Bei Unklarheit beim Versicherer nachfragen.");
  if (d.status !== "gedeckt") hinweise.push(`Deckung ist «${d.status}» – Betrag kann tiefer ausfallen.`);
  if (d.sicherheit === "unsicher" || !d.quelle) hinweise.push("Beurteilung ohne gesicherte Fundstelle – Rechnung nur Richtwert.");
  return { ok: true, schaden, limit, selbstbehalt, erwartet, erhalten, differenz, policeId: d.policeId, hinweise };
}

/** Hinweis auf Fachperson / Ombudsman bei hohen Beträgen oder Ablehnung. */
export function brauchtFachperson(fall) {
  const betrag = Math.max(fall.schaetzungChf ?? 0, fall.abrechnung?.schadenChf ?? 0);
  return fall.art === "schadenfall" && (fall.status === "abgelehnt" || betrag >= FACHPERSON_AB_CHF);
}

/** Auftrag für den Claude-Chat (Skill, Ablauf E). Der Sachverhalt steht in fall.json und wird nicht in den Chat kopiert. */
export function auftragFall(fall, { datenordner = "Versicherungen", schwaerzung } = {}) {
  const sim = fall.art === "simulation";
  const t = `Skill versicherungs-check, Ablauf E «${sim ? "Fall-Simulation (nicht speichern als echten Fall)" : "Schadenfall"}», Datenordner «${datenordner}».

Fall: faelle/${fall.id}/fall.json («${fall.titel}», ${fall.datum})

Vorgaben:
- Sachverhalt aus fall.json unverändert übernehmen, nie umformulieren (auch nicht in der Schadenmeldung). Fehlende Angaben als Rückfragen stellen, nicht annehmen.
- Beurteilung über alle aktiven Policen: welche Police(n), Reihenfolge bei mehreren (z. B. UVG vor Krankenkasse), Status, Summe/Limite, Selbstbehalt; jede Aussage mit Fundstelle {dokument, seite, ziffer, zitat ≤ 15 Wörter}, sonst sicherheit "unsicher".
- Pflichten und Fristen aus AVB (Meldefrist, Polizeirapport, Belege, Schadenminderung) mit Fundstelle.${sim ? "" : `
- Entwurf der Schadenmeldung: vollständig, präzise, sachlich, nur belegte Tatsachen.`}
- Antwortformat: Kurzantwort · wer zahlt · Selbstbehalt/Limit · Pflichten/Fristen · Fundstellen · Unsicherheiten.
- Erst Vorschlag zeigen, nach meinem OK in fall.json schreiben: beurteilung[], pflichten[], rueckfragen[] {frage, antwort:null}${sim ? "" : ", meldung.entwurf"}, verlauf[] ergänzen; sachverhalt nicht ändern; Zeile in _system/log.jsonl (wer "skill").`;
  return redact(t, schwaerzung).text;
}

/** Frage für den Claude-Chat (Skill, Ablauf B) mit Fundstellen-Hinweisen aus der lokalen Suche. */
export function auftragFrage(frage, treffer, { datenordner = "Versicherungen", schwaerzung } = {}) {
  const hinweise = treffer.map((t) => `- ${t.ordner}/texte/${t.dokument}.txt, Seite ${t.seite} (${t.versicherer}): «${t.auszug}»`);
  const t = `Skill versicherungs-check, Ablauf B «Frage beantworten», Datenordner «${datenordner}».

Frage: ${frage.trim()}

${hinweise.length ? `Mögliche Fundstellen aus der lokalen Suche (nur Hinweise, bitte im Text prüfen und weitere Policen berücksichtigen):\n${hinweise.join("\n")}\n\n` : ""}Vorgaben:
- Nur auf Policen, Profil und Texte im Datenordner stützen; jede Aussage mit Fundstelle (Dokument, Seite, Ziffer, Zitat ≤ 15 Wörter). Ohne Fundstelle klar «unklar» sagen.
- Antwortformat: Kurzantwort · wer zahlt · Selbstbehalt/Limit · Pflichten/Fristen · Fundstellen · Unsicherheiten.
- Wenn ich es wünsche, als Simulation speichern: faelle/<id>/fall.json mit art "simulation" (Zeile in _system/log.jsonl, wer "skill").`;
  return redact(t, schwaerzung).text;
}
