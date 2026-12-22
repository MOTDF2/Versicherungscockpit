// M11 Fristen: Kündigungstermine aus Police + Kündigungsregel (regeln.json), weitere Fristen, Erinnerungsstufen, ICS.
// Rein und testbar; Datumswerte als ISO-Strings (JJJJ-MM-TT), gerechnet in UTC, damit keine Zeitzonen-Verschiebung entsteht.
import { apply } from "./jsonlogic.js";
import { heuteIso, datum } from "../util/format.js";
import { kurzname } from "../util/versicherer.js";

const D = (iso) => new Date(iso + "T00:00:00Z");
const iso = (d) => d.toISOString().slice(0, 10);
export const plusTage = (s, n) => { const d = D(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export function plusMonate(s, n) {
  const d = D(s), tag = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const letzter = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(tag, letzter));
  return iso(d);
}
export const plusJahre = (s, n) => plusMonate(s, 12 * n);
export const tageBis = (s, heute = heuteIso()) => Math.round((D(s) - D(heute)) / 86400000);

/** Letzter Tag, an dem die Kündigung eintreffen muss: (Termin + 1 Tag) − Frist − 1 Tag. 31.12. mit 3 Monaten → 30.09. */
export function spaetestensEingang(termin, frist) {
  if (frist && typeof frist === "object") return frist.tage != null ? plusTage(termin, -frist.tage) : spaetestensEingang(termin, frist.monate);
  const fristMonate = frist;
  return plusTage(plusMonate(plusTage(termin, 1), -fristMonate), -1);
}

/** Letzter Arbeitstag (Mo–Fr) eines Monats; Feiertage nicht berücksichtigt. */
export function letzterArbeitstag(jahr, monat) {
  const d = new Date(Date.UTC(jahr, monat, 0));
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() - 1);
  return iso(d);
}

const ZAHLWORT = { ein: 1, eine: 1, einen: 1, einem: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, zwölf: 12 };

/** Vertragliche Frist lesen: «3 Monate», «drei Monate», «30 Tage», «6 Wochen», «1 Jahr» → { monate } oder { tage }; nicht lesbar → null. */
export function leseFrist(text) {
  const m = String(text ?? "").toLowerCase().match(/(\d+|[a-zäöü]+)[\s-]*(monat|tag|woche|jahr)/);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? Number(m[1]) : ZAHLWORT[m[1]];
  if (!n) return null;
  return { monat: { monate: n }, tag: { tage: n }, woche: { tage: 7 * n }, jahr: { monate: 12 * n } }[m[2]];
}

/** Kündigungsregel-ID für eine Police: Police vor Sparte; Spartenregel als Liste [{wenn, regel}] mit JSON-Logic auf die Baustein-Details. */
export function regelFuer(police, katalog) {
  if (police.kuendigung?.regel) return police.kuendigung.regel;
  const b = police.bausteine?.[0];
  const r = katalog.sparten.find((s) => s.id === b?.sparte)?.kuendigungsregel;
  if (Array.isArray(r)) {
    for (const x of r) if (!x.wenn || apply(x.wenn, { details: b.details ?? {} })) return x.regel;
    return "vertraglich";
  }
  return r ?? "vertraglich";
}

/**
 * Nächster Kündigungstermin einer aktiven Police ab heute.
 * Ergebnis { termin, spaetestens, regel, grundlage, sicherheit, hinweise[] } oder null.
 */
export function kuendigung(police, katalog, heute = heuteIso()) {
  const regelId = regelFuer(police, katalog);
  const regel = katalog.regeln.kuendigung.find((k) => k.id === regelId);
  const k = police.kuendigung ?? {};
  const hinweise = [...(regel?.hinweise ?? [])];
  const kandidaten = [];

  // 1. Vertraglich in der Police erfasst
  if (k.spaetestensEingang && k.naechsterTermin && k.spaetestensEingang >= heute)
    kandidaten.push({ termin: k.naechsterTermin, spaetestens: k.spaetestensEingang, grundlage: "Police", sicherheit: k.quelle ? "sicher" : "unsicher" });

  if (regelId === "kvg_grund" && regel) {
    const b = police.bausteine?.find((x) => x.sparte === "kk_grund") ?? police.bausteine?.[0];
    for (let j = Number(heute.slice(0, 4)); j <= Number(heute.slice(0, 4)) + 1; j++) {
      for (const t of regel.termine ?? []) {
        if (t.bedingung && !apply(t.bedingung, { details: b?.details ?? {} })) continue;
        const [tt, mm] = t.auf.split(".").map(Number);
        const monat = /November/.test(t.eingangBis) ? 11 : /März/.test(t.eingangBis) ? 3 : null;
        if (!monat) continue;
        kandidaten.push({ termin: iso(new Date(Date.UTC(j, mm - 1, tt))), spaetestens: letzterArbeitstag(j, monat), grundlage: `Regel ${regel.titel}`, sicherheit: "sicher" });
      }
    }
  } else if (regel?.berechnung && !regel.berechnung.vertraglich && police.beginn) {
    // 2. VVG: Ende Versicherungsjahr; ab Vertragsjahr N (Art. 35a VVG); vertragliche Frist/Ablauf gehen vor, wenn günstiger
    const gelesen = leseFrist(k.vertraglicheFrist);
    const frist = gelesen ?? { monate: regel.berechnung.fristMonate };
    if (k.vertraglicheFrist && !gelesen) hinweise.unshift(`Vertragliche Frist «${k.vertraglicheFrist}» nicht lesbar – mit ${regel.berechnung.fristMonate} Monaten gerechnet, bitte prüfen.`);
    const ab = regel.berechnung.abVertragsjahr ?? 1;
    for (let n = 1; n <= 60; n++) {
      const ende = plusTage(plusJahre(police.beginn, n), -1);
      const vertraglich = police.ablauf && ende >= police.ablauf; // ab vertraglichem Ablauf jährlich kündbar
      if (n < ab && !vertraglich) continue;
      const sp = spaetestensEingang(ende, frist);
      if (sp < heute) continue;
      kandidaten.push({ termin: ende, spaetestens: sp, grundlage: vertraglich && n < ab ? "Vertragsablauf laut Police" : `Regel ${regel.titel}`, sicherheit: gelesen ? "sicher" : "unsicher" });
      break;
    }
  }
  const gueltig = kandidaten.filter((x) => x.spaetestens >= heute).sort((a, b) => a.spaetestens.localeCompare(b.spaetestens));
  if (!gueltig.length) return regel?.berechnung?.vertraglich || !regel
    ? { termin: null, spaetestens: null, regel: regelId, grundlage: "nur vertraglich", sicherheit: "unsicher", hinweise: ["Termin und Frist fehlen in der Police – im Chat aus Police/AVB ergänzen lassen.", ...hinweise] }
    : null;
  return { ...gueltig[0], regel: regelId, hinweise };
}

/** Nächstes Datum für eine Fälligkeit «TT.MM.» ab heute. */
export function naechstesDatum(ttmm, heute = heuteIso()) {
  const m = String(ttmm ?? "").match(/^(\d{1,2})\.(\d{1,2})\.?$/);
  if (!m) return null;
  let d = `${heute.slice(0, 4)}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  if (d < heute) d = `${Number(heute.slice(0, 4)) + 1}${d.slice(4)}`;
  return d;
}

/** Alle Fristen: Kündigung, Prämie, Offertgültigkeit, Pflichten offener Fälle, Widerruf neuer Policen. */
export function fristen({ policen = [], offerten = [], faelle = [], katalog, heute = heuteIso() }) {
  const out = [];
  for (const p of policen.filter((x) => x.status === "aktiv")) {
    const name = `${kurzname(p.versicherer) ?? p.id}`;
    const k = kuendigung(p, katalog, heute);
    if (k?.spaetestens) out.push({ id: `kuendigung:${p.id}:${k.termin}`, art: "kuendigung", titel: `Kündigung ${name} auf ${datum(k.termin)}`, datum: k.spaetestens, termin: k.termin, policeId: p.id, grundlage: k.grundlage, sicherheit: k.sicherheit, hinweise: k.hinweise });
    else if (k) out.push({ id: `kuendigung:${p.id}:offen`, art: "kuendigung", titel: `Kündigungstermin ${name} unbekannt`, datum: null, policeId: p.id, grundlage: k.grundlage, sicherheit: "unsicher", hinweise: k.hinweise });
    const f = naechstesDatum(p.praemie?.faellig, heute);
    if (f) out.push({ id: `praemie:${p.id}:${f}`, art: "praemie", titel: `Prämie ${name}`, datum: f, betrag: p.praemie?.total ?? null, policeId: p.id, sicherheit: "sicher" });
    if (p.beginn && p.beginn <= heute && tageBis(p.beginn, heute) > -14) {
      const w = plusTage(p.antragAm ?? p.beginn, 14);
      out.push({ id: `widerruf:${p.id}`, art: "widerruf", titel: `Widerrufsfrist ${name} (14 Tage)`, datum: w, policeId: p.id, sicherheit: p.antragAm ? "sicher" : "unsicher", hinweise: ["Frist läuft ab Antrag bzw. Annahmeerklärung; ohne Antragsdatum ab Vertragsbeginn geschätzt."] });
    }
  }
  for (const o of offerten) if (o.gueltigBis) out.push({ id: `offerte:${o.id}`, art: "offerte", titel: `Offerte ${kurzname(o.versicherer) ?? o.id} gültig bis`, datum: o.gueltigBis, offerteId: o.id, sicherheit: "sicher" });
  for (const f of faelle.filter((x) => x.art === "schadenfall" && !["abgeschlossen", "abgelehnt"].includes(x.status)))
    (f.pflichten ?? []).forEach((p, i) => { if (!p.erledigt && /^\d{4}-\d{2}-\d{2}$/.test(p.frist ?? "")) out.push({ id: `fall:${f.id}:${i}`, art: "fall", titel: `${f.titel}: ${p.text}`, datum: p.frist, fallId: f.id, sicherheit: p.quelle ? "sicher" : "unsicher" }); });
  for (const x of out) x.tage = x.datum ? tageBis(x.datum, heute) : null;
  return out.filter((x) => x.tage == null || x.tage >= -30).sort((a, b) => (a.datum ?? "9999").localeCompare(b.datum ?? "9999"));
}

/** Erinnerungsstufe: kleinste Vorlaufgrenze, die erreicht ist (z. B. 30 bei 25 Tagen), sonst null. */
export function stufe(tage, vorlauf = [90, 30, 7]) {
  if (tage == null || tage < 0) return null;
  const s = [...vorlauf].sort((a, b) => a - b).find((v) => tage <= v);
  return s ?? null;
}

const icsText = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsDatum = (s) => s.replace(/-/g, "");
function falten(zeile) { const out = []; let z = zeile; while (z.length > 74) { out.push(z.slice(0, 74)); z = " " + z.slice(74); } out.push(z); return out.join("\r\n"); }

/** Fristen.ics: ganztägige Termine mit Erinnerungen (Vorlauf in Tagen). */
export function ics(liste, { vorlauf = [90, 30, 7], stand = new Date() } = {}) {
  const dtstamp = stand.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const z = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Versicherungs-Cockpit//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Versicherungs-Fristen"];
  for (const f of liste.filter((x) => x.datum)) {
    z.push("BEGIN:VEVENT", `UID:${icsText(f.id)}@versicherungs-cockpit`, `DTSTAMP:${dtstamp}`,
      `DTSTART;VALUE=DATE:${icsDatum(f.datum)}`, `DTEND;VALUE=DATE:${icsDatum(plusTage(f.datum, 1))}`,
      `SUMMARY:${icsText(f.titel)}`, `DESCRIPTION:${icsText([f.termin ? "Termin: " + f.termin : "", f.grundlage ?? "", ...(f.hinweise ?? [])].filter(Boolean).join("\n"))}`);
    for (const v of vorlauf) z.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(f.titel)}`, `TRIGGER:-P${v}D`, "END:VALARM");
    z.push("END:VEVENT");
  }
  z.push("END:VCALENDAR");
  return z.map(falten).join("\r\n") + "\r\n";
}
