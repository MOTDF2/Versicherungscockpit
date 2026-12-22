// M9 Offertvergleich: Offerte (offerten/<id>/offerte.json, Schema wie Police) gegen bestehende Police derselben Sparte(n).
// Deckungen vergleicht die App selbst; Klauseln/Fazit-Zeilen des Skills (vergleich.zeilen) werden übernommen.
import { readJson } from "./store.js";
import { kuendigung, plusTage } from "./fristen.js";
import { heuteIso, chf, datum } from "../util/format.js";
import { jahresPraemie } from "../util/periode.js";

export const BEWERTUNG = ["besser", "gleich", "schlechter", "anders", "unklar"];
const RANG = { gedeckt: 4, teilweise: 3, bedingt: 2, unklar: 1, nicht_gedeckt: 0 };

export async function ladeOfferten(host) {
  const out = [], fehler = [];
  if (!(await host.exists("offerten"))) return { offerten: out, fehler };
  for (const e of await host.readdir("offerten")) {
    if (!e.isDirectory) continue;
    const p = `offerten/${e.name}/offerte.json`;
    try { if (await host.exists(p)) out.push({ ...(await readJson(host, p)), _ordner: `offerten/${e.name}` }); } catch (err) { fehler.push({ datei: p, text: err.message }); }
  }
  return { offerten: out, fehler };
}

/** Bestehende Police: vergleichMit, sonst aktive Police mit gemeinsamer Sparte. */
export function vergleichsPolice(offerte, policen) {
  if (offerte.vergleichMit) return policen.find((p) => p.id === offerte.vergleichMit) ?? null;
  const sp = new Set((offerte.bausteine ?? []).map((b) => b.sparte));
  return policen.find((p) => p.status === "aktiv" && (p.bausteine ?? []).some((b) => sp.has(b.sparte))) ?? null;
}

function deckungen(x) {
  const m = new Map();
  for (const b of x?.bausteine ?? []) for (const d of b.deckungen ?? []) m.set(d.risiko, { ...d, sparte: b.sparte });
  return m;
}

const text = (d) => (d ? [d.status?.replace("_", " "), d.summe != null ? chf(d.summe, { dezimal: false }) : null, d.selbstbehalt != null ? "SB " + chf(d.selbstbehalt, { dezimal: false }) : null].filter(Boolean).join(", ") : "nicht enthalten");

/** Eine Deckung bewerten: besser | gleich | schlechter | anders | unklar (aus Sicht der Offerte). */
export function bewerte(alt, neu) {
  if (!alt && !neu) return "gleich";
  if (!alt) return neu.status === "nicht_gedeckt" ? "gleich" : neu.sicherheit === "unsicher" ? "unklar" : "besser";
  if (!neu) return alt.status === "nicht_gedeckt" ? "gleich" : "schlechter";
  if (alt.sicherheit === "unsicher" || neu.sicherheit === "unsicher" || alt.status === "unklar" || neu.status === "unklar") return alt.status === neu.status && alt.summe === neu.summe && alt.selbstbehalt === neu.selbstbehalt ? "gleich" : "unklar";
  const signale = [];
  if (RANG[neu.status] !== RANG[alt.status]) signale.push(RANG[neu.status] > RANG[alt.status] ? 1 : -1);
  if (alt.summe != null && neu.summe != null && alt.summe !== neu.summe) signale.push(neu.summe > alt.summe ? 1 : -1);
  if ((alt.selbstbehalt ?? 0) !== (neu.selbstbehalt ?? 0)) signale.push((neu.selbstbehalt ?? 0) < (alt.selbstbehalt ?? 0) ? 1 : -1);
  if ((alt.bedingungen ?? "") !== (neu.bedingungen ?? "") || (alt.ausschluesse ?? "") !== (neu.ausschluesse ?? "")) signale.push(0);
  if (!signale.length) return "gleich";
  if (signale.every((s) => s === 1)) return "besser";
  if (signale.every((s) => s === -1)) return "schlechter";
  return "anders";
}

/** Synopse und Fazit. */
export function vergleiche(offerte, police, katalog, heute = heuteIso()) {
  const name = (id) => katalog.risiken.find((r) => r.id === id)?.name ?? id;
  const a = deckungen(police), n = deckungen(offerte);
  const zeilen = [];
  const pa = jahresPraemie(police), pn = jahresPraemie(offerte);
  zeilen.push({ thema: "Prämie pro Jahr", bestehend: pa == null ? "–" : chf(pa), offerte: pn == null ? "–" : chf(pn),
    bewertung: pa == null || pn == null ? "unklar" : pn < pa ? "besser" : pn > pa ? "schlechter" : "gleich", herkunft: "app" });
  const ids = [...new Set([...a.keys(), ...n.keys()])].sort((x, y) => name(x).localeCompare(name(y), "de"));
  for (const id of ids) {
    const alt = a.get(id), neu = n.get(id);
    zeilen.push({ thema: name(id), risiko: id, bestehend: text(alt), offerte: text(neu), bewertung: bewerte(alt, neu), quelle: neu?.quelle ?? null, quelleAlt: alt?.quelle ?? null, herkunft: "app" });
  }
  for (const z of offerte.vergleich?.zeilen ?? []) if (!zeilen.some((x) => x.thema === z.thema)) zeilen.push({ ...z, herkunft: "skill" });

  const zaehl = Object.fromEntries(BEWERTUNG.map((b) => [b, zeilen.filter((z) => z.bewertung === b).length]));
  const k = police ? kuendigung(police, katalog, heute) : null;
  const wechselAb = k?.termin ? plusTage(k.termin, 1) : offerte.vergleich?.wechselMoeglichAb ?? null;
  const hinweise = [];
  if (zaehl.schlechter) hinweise.push(`${zaehl.schlechter} Verschlechterung(en) – vor einem Wechsel bewusst entscheiden.`);
  if (zaehl.unklar) hinweise.push(`${zaehl.unklar} Punkt(e) unklar – im Chat mit AVB klären lassen.`);
  if (k?.spaetestens) hinweise.push(`Bestehende Police kündbar auf ${datum(k.termin)}, Kündigung muss spätestens am ${datum(k.spaetestens)} eintreffen.`);
  if (wechselAb && offerte.gueltigBis && offerte.gueltigBis < (k?.spaetestens ?? wechselAb)) hinweise.push("Die Offerte läuft vor dem Kündigungstermin ab – neue Offerte mit passendem Beginn verlangen.");
  if (wechselAb) hinweise.push(`Keine Deckungslücke: neue Police auf ${datum(wechselAb)} beginnen lassen; erst kündigen, wenn die neue Police angenommen ist.`);
  return { police, zeilen, zaehl, wechselAb, kuendigung: k, hinweise, fazit: offerte.vergleich?.fazit ?? null };
}
