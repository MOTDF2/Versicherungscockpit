// M12 Versicherungen.html: Lesekopie fürs Handy (Exportordner, z. B. OneDrive). Statisches HTML ohne Skripte und ohne externe Inhalte.
// Alle Werte escaped (Regel 4). Suchen über «Auf der Seite suchen» des Browsers.
import { chf, datum, heuteIso, esc } from "../util/format.js";
import { kuendigung } from "../data/fristen.js";
import { kurzname } from "../util/versicherer.js";
import { notfallInhalt, ohneBetraege } from "./notfallblatt.js";
import { jahresPraemie } from "../data/kennzahlen.js";

const STATUS = { gedeckt: "gedeckt", teilweise: "teilweise", nicht_gedeckt: "nicht gedeckt", bedingt: "bedingt", unklar: "unklar" };
const STUFE = { rot: "Lücke/Pflicht", orange: "Doppelt/Sparen", gelb: "prüfen", blau: "Info" };

const CSS = `:root{color-scheme:light dark;--ink:#14191c;--muted:#5a666c;--line:#dbe2e5;--bg:#fff;--panel:#f3f6f7;--acc:#0b5563}
@media (prefers-color-scheme:dark){:root{--ink:#e6ecee;--muted:#93a2a8;--line:#24323a;--bg:#0d1416;--panel:#131c1f;--acc:#4fb3c4}}
body{margin:0 auto;max-width:900px;padding:12px 14px 40px;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
h1{font-size:26px;margin:4px 0}h2{font-size:20px;margin:22px 0 8px;border-bottom:1px solid var(--line);padding-bottom:4px}h3{font-size:16px;margin:12px 0 4px}
.stand{font-size:18px;font-weight:700}.muted{color:var(--muted);font-size:14px}
details{border:1px solid var(--line);border-radius:8px;margin:8px 0;padding:0 12px;background:var(--panel)}
summary{cursor:pointer;padding:10px 0;font-weight:600}details[open]{padding-bottom:10px}
table{border-collapse:collapse;width:100%;font-size:14px;margin:6px 0}th,td{text-align:left;vertical-align:top;padding:5px 6px;border-bottom:1px solid var(--line)}
td.z{text-align:right;white-space:nowrap}.notruf{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}
.notruf div{border:1px solid var(--line);border-radius:8px;padding:6px 10px}.notruf b{font-size:22px;display:block}
a{color:var(--acc)}.unsicher{background:#fff3b0;color:#14191c}.s-nicht_gedeckt{color:#c62828}.s-teilweise,.s-bedingt,.s-unklar{color:#b06000}
.tel{white-space:nowrap}`;

const telLink = (n) => { const t = String(n).replace(/[^\d+]/g, ""); return t.length >= 3 ? `<a class="tel" href="tel:${esc(t)}">${esc(n)}</a>` : esc(n); };

function wertText(f, v, mitBetraegen) {
  if (v == null || v === "") return null;
  if (typeof v === "boolean") return v ? "ja" : "nein";
  if (typeof v === "number") return mitBetraegen ? (/summe|selbstbehalt|franchise|limite|betrag|chf/i.test(`${f.key} ${f.label}`) ? chf(v, { dezimal: false }) : String(v)) : null;
  if (Array.isArray(v)) return v.join(", ");
  return mitBetraegen ? String(v) : ohneBetraege(String(v)) || null;
}

function fundstelle(q) {
  if (!q) return "";
  const teile = [q.dokument, q.seite ? `S. ${q.seite}` : "", q.ziffer ? `Ziff. ${q.ziffer}` : ""].filter(Boolean).join(", ");
  return esc(teile) + (q.zitat ? `<br><i>«${esc(q.zitat)}»</i>` : "");
}

/** HTML als Text (rein, testbar). */
export function lesekopieHtml({ policen, katalog, befunde = [], fristen = [], mitBetraegen = true, felder, heute = heuteIso() }) {
  const sp = (id) => katalog.sparten.find((s) => s.id === id);
  const rn = (id) => katalog.risiken.find((r) => r.id === id)?.name ?? id;
  const aktiv = policen.filter((p) => p.status === "aktiv").sort((a, b) => (kurzname(a.versicherer) ?? "").localeCompare(kurzname(b.versicherer) ?? "", "de"));
  const h = [];
  h.push(`<!DOCTYPE html><html lang="de-CH"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`,
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    `<meta name="robots" content="noindex"><title>Versicherungen – Stand ${esc(datum(heute))}</title><style>${CSS}</style></head><body>`);
  h.push(`<h1>Versicherungen</h1><p class="stand">Stand ${esc(datum(heute))}</p><p class="muted">Lesekopie aus dem Versicherungs-Cockpit. Massgebend sind Police und AVB. Suchen: «Auf der Seite suchen» im Browser.</p>`);

  // Notfall
  const n = notfallInhalt({ policen, katalog, heute, felder });
  h.push(`<h2>Notfall</h2><div class="notruf">${n.notrufe.map(([nr, t]) => `<div><b>${telLink(nr)}</b>${esc(t)}</div>`).join("")}</div>`);
  if (n.versicherer.length) {
    h.push(`<table><thead><tr><th>Versicherer</th><th>Nummern</th></tr></thead><tbody>`);
    for (const v of n.versicherer) h.push(`<tr><td><b>${esc(v.name)}</b>${v.policen.length ? `<br><span class="muted">${esc(v.policen.join("; "))}</span>` : ""}${v.versichert ? `<br><span class="muted">Versichert: ${esc(v.versichert)}</span>` : ""}</td><td>${v.nummern.map(([l, nr]) => `${esc(l)}: ${telLink(nr)}`).join("<br>")}</td></tr>`);
    h.push(`</tbody></table>`);
  }
  for (const [name, m] of n.massnahmen) h.push(`<h3>${esc(name)}: Sofortmassnahmen</h3><ul>${m.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);

  // Policen
  h.push(`<h2>Policen (${aktiv.length})</h2>`);
  for (const p of aktiv) {
    const sparten = (p.bausteine ?? []).map((b) => sp(b.sparte)?.name ?? b.sparte);
    const k = kuendigung(p, katalog, heute);
    const v = p.versicherer ?? {};
    h.push(`<details><summary>${esc(kurzname(v) ?? p.id)} · ${esc(sparten.join(", "))}${p.versichertePersonen?.length ? ` · ${esc(p.versichertePersonen.join(", "))}` : ""}</summary>`);
    const zeilen = [["Policen-Nr.", p.policeNr], ["Versicherungsnehmer", p.versicherungsnehmer], ["Beginn", p.beginn ? datum(p.beginn) : null], ["Ablauf", p.ablauf ? datum(p.ablauf) : null],
      ...(mitBetraegen ? [["Prämie pro Jahr", p.praemie?.total != null ? chf(jahresPraemie(p)) : null]] : []),
      ["Kündigung eintreffend bis", k?.spaetestens ? `${datum(k.spaetestens)} (auf ${datum(k.termin)})${k.sicherheit === "unsicher" ? " – unsicher" : ""}` : null]];
    h.push(`<table><tbody>${zeilen.filter(([, w]) => w).map(([l, w]) => `<tr><th>${esc(l)}</th><td>${esc(w)}</td></tr>`).join("")}`);
    for (const [l, w] of [["Hotline", v.hotline], ["Schaden", v.schadenHotline], ["24h-Assistance", v.assistance24h]]) if (w) h.push(`<tr><th>${esc(l)}</th><td>${telLink(w)}</td></tr>`);
    h.push(`</tbody></table>`);
    for (const b of p.bausteine ?? []) {
      const s = sp(b.sparte);
      h.push(`<h3>${esc(s?.name ?? b.sparte)}</h3>`);
      const det = (s?.felder ?? []).map((f) => [f.label, wertText(f, b.details?.[f.key], mitBetraegen)]).filter(([, w]) => w);
      if (det.length) h.push(`<table><tbody>${det.map(([l, w]) => `<tr><th>${esc(l)}</th><td>${esc(w)}</td></tr>`).join("")}</tbody></table>`);
      if (b.deckungen?.length) {
        h.push(`<table><thead><tr><th>Risiko</th><th>Status</th>${mitBetraegen ? "<th>Summe</th><th>SB</th>" : ""}<th>Fundstelle</th></tr></thead><tbody>`);
        for (const d of b.deckungen) {
          const uns = d.sicherheit === "unsicher" || !d.quelle;
          h.push(`<tr class="${uns ? "unsicher" : ""}"><td>${esc(rn(d.risiko))}${d.bedingungen ? `<br><span class="muted">${esc(mitBetraegen ? d.bedingungen : ohneBetraege(d.bedingungen))}</span>` : ""}</td><td class="s-${esc(d.status)}">${esc(STATUS[d.status] ?? d.status)}${uns ? " (unsicher)" : ""}</td>${mitBetraegen ? `<td class="z">${d.summe != null ? esc(chf(d.summe, { dezimal: false })) : ""}</td><td class="z">${d.selbstbehalt != null ? esc(chf(d.selbstbehalt, { dezimal: false })) : ""}</td>` : ""}<td>${fundstelle(d.quelle)}</td></tr>`);
        }
        h.push(`</tbody></table>`);
      }
    }
    h.push(`</details>`);
  }

  // Fristen und Befunde
  const bald = fristen.filter((f) => f.tage != null && f.tage >= 0 && f.tage <= 120);
  h.push(`<h2>Fristen (120 Tage)</h2>`, bald.length ? `<table><tbody>${bald.map((f) => `<tr><td>${esc(datum(f.datum))}</td><td class="z">${esc(f.tage)} T.</td><td>${esc(f.titel)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">Keine.</p>`);
  const offen = befunde.filter((b) => !b.quittiert);
  h.push(`<h2>Offene Befunde (${offen.length})</h2>`, offen.length ? `<ul>${offen.map((b) => `<li><b>${esc(STUFE[b.stufe] ?? b.stufe)}:</b> ${esc(b.titel)}</li>`).join("")}</ul>` : `<p class="muted">Keine.</p>`);
  h.push(`<p class="muted">Versicherungs-Cockpit · Lesekopie · Stand ${esc(datum(heute))}</p></body></html>\n`);
  return h.join("\n");
}
