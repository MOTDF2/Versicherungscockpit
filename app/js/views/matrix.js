// M5 Deckungsmatrix: Zeilen = Risiken (gruppiert), Spalten = Sparten (mehrere Policen zusammengefasst) oder je Police; Filter nach versicherter Person.
import { el, dialog } from "../util/dom.js";
import { chf } from "../util/format.js";
import { aktiveBausteine, personenVon, deckt, anzahlJePerson, ZAEHLT } from "../data/regeln.js";
import { spartenName } from "../main.js";
import { zurPolice } from "./befund.js";
import { kurzname } from "../util/versicherer.js";

const zustand = { alleRisiken: false, person: "", jePolice: false };
const KURZ = { gedeckt: "ja", teilweise: "teilw.", bedingt: "bedingt", nicht_gedeckt: "nein", unklar: "unklar" };
const betrag = (n) => (n == null ? null : chf(n, { dezimal: false }));
const fundstelle = (q) => (q ? [q.dokument, q.seite && "S. " + q.seite, q.ziffer && "Ziff. " + q.ziffer].filter(Boolean).join(", ") + (q.zitat ? ` – «${q.zitat}»` : "") : "keine Fundstelle");
const neu = () => window.dispatchEvent(new HashChangeEvent("hashchange"));
const vorname = (n) => String(n).split(/\s+/)[0];
const wer = (p) => {
  const ps = personenVon(p), kurz = ps.map(vorname);
  return !ps.length ? "Haushalt" : (new Set(kurz).size === kurz.length ? kurz : ps).join(", ");
};
const policeText = (b) => `${kurzname(b.police.versicherer) ?? "?"}${b.police.policeNr ? " " + b.police.policeNr : ""} (${wer(b.police)})`;

/** Spalten: je Sparte eine (mehrere Policen derselben Sparte zusammengefasst) oder je Baustein eine. */
export function spalten(bausteine, { jePolice = false } = {}) {
  if (jePolice) return bausteine.map((b) => ({ sparte: b.sparte, bausteine: [b] }));
  const m = new Map();
  for (const b of bausteine) { if (!m.has(b.sparte)) m.set(b.sparte, { sparte: b.sparte, bausteine: [] }); m.get(b.sparte).bausteine.push(b); }
  return [...m.values()];
}

function zelleInfo(d) { return [betrag(d.summe), d.selbstbehalt != null ? "SB " + betrag(d.selbstbehalt) : null].filter(Boolean).join(" · "); }

function zelle(app, r, sp) {
  const imKatalog = (app.katalog.sparten.find((s) => s.id === sp.sparte)?.risiken ?? []).includes(r.id);
  const treffer = sp.bausteine.map((b) => ({ b, d: (b.deckungen ?? []).find((y) => y.risiko === r.id) }));
  const da = treffer.filter((t) => t.d);
  if (!da.length) return el("td", { className: "zellen" }, imKatalog ? el("span", { className: "zelle z-fehlt", title: "für diese Sparte typisch, aber nicht erfasst" }, "?") : "");
  const status = [...new Set(da.map((t) => t.d.status))];
  const einheitlich = status.length === 1;
  const unsicher = da.some((t) => t.d.sicherheit === "unsicher");
  const mehrere = sp.bausteine.length > 1;
  const klasse = `zelle z-${einheitlich ? status[0] : "gemischt"}${unsicher ? " unsicher" : ""}`;
  const text = einheitlich ? KURZ[status[0]] ?? status[0] : "versch.";
  const info = !mehrere ? zelleInfo(da[0].d) : da.length < sp.bausteine.length ? `${da.length} von ${sp.bausteine.length} Policen` : `${da.length} Policen`;
  const titel = da.map((t) => `${policeText(t.b)}: ${KURZ[t.d.status]}${zelleInfo(t.d) ? " " + zelleInfo(t.d) : ""}`).join("\n");
  return el("td", { className: "zellen" }, el("button", { type: "button", className: klasse, title: titel, onclick: async () => {
    const zeilen = treffer.map(({ b, d }) => d
      ? [`${policeText(b)}`, `  Status: ${d.status}${d.bestaetigt ? " (bestätigt)" : " (unbestätigt)"}`, d.summe != null ? `  Summe: ${betrag(d.summe)}` : null, d.selbstbehalt != null ? `  Selbstbehalt: ${betrag(d.selbstbehalt)}` : null,
        d.bedingungen ? `  Bedingungen: ${d.bedingungen}` : null, d.ausschluesse ? `  Ausschlüsse: ${d.ausschluesse}` : null, `  Fundstelle: ${fundstelle(d.quelle)}`].filter(Boolean).join("\n")
      : `${policeText(b)}\n  nicht erfasst`);
    const w = await dialog({ titel: `${r.name} – ${spartenName(sp.sparte)}`, ok: "Zur Police", abbrechen: "Schliessen", text: zeilen.join("\n\n"),
      felder: sp.bausteine.length > 1 ? [{ key: "id", label: "Police", typ: "auswahl", wert: da[0].b.policeId, optionen: sp.bausteine.map((b) => [b.policeId, policeText(b)]) }] : [] });
    if (w) zurPolice(w === true ? sp.bausteine[0].policeId : w.id);
  } }, text, info ? el("small", {}, info) : null));
}

export async function render(app) {
  const alle = aktiveBausteine(app.policen).sort((a, b) => {
    const va = app.katalog.sparten.find((s) => s.id === a.sparte)?.versteckt ? 1 : 0, vb = app.katalog.sparten.find((s) => s.id === b.sparte)?.versteckt ? 1 : 0;
    return va - vb || spartenName(a.sparte).localeCompare(spartenName(b.sparte), "de") || wer(a.police).localeCompare(wer(b.police), "de");
  });
  const personen = [...new Set(alle.flatMap((b) => personenVon(b.police)))].sort((a, b) => a.localeCompare(b, "de"));
  if (zustand.person && !personen.includes(zustand.person)) zustand.person = "";
  const bausteine = zustand.person ? alle.filter((b) => deckt(b.police, zustand.person)) : alle;
  const cols = spalten(bausteine, { jePolice: zustand.jePolice });
  const markiert = sessionStorage.getItem("vc-risiko"); sessionStorage.removeItem("vc-risiko");
  const relevant = new Set();
  for (const b of bausteine) {
    for (const r of app.katalog.sparten.find((s) => s.id === b.sparte)?.risiken ?? []) relevant.add(r);
    for (const d of b.deckungen ?? []) relevant.add(d.risiko);
  }
  if (!zustand.person) for (const bf of app.befunde) if (bf.bezug?.risiko) relevant.add(bf.bezug.risiko);
  const risiken = app.katalog.risiken.filter((r) => zustand.alleRisiken || relevant.has(r.id));

  const out = [el("h1", {}, "Deckungsmatrix"),
    el("p", { className: "lead" }, `${bausteine.length} aktive Bausteine in ${cols.length} Spalten, ${risiken.length} von ${app.katalog.risiken.length} Risiken${zustand.person ? `, nur ${zustand.person} (plus Haushaltspolicen)` : ""}. Zelle anklicken für Fundstelle und Details.`),
    el("div", { className: "row filters" },
      el("label", {}, "Versicherte Person", el("select", { id: "m-person", onchange: (e) => { zustand.person = e.target.value; neu(); } },
        el("option", { value: "" }, "alle"), ...personen.map((n) => el("option", { value: n, selected: n === zustand.person }, n)))),
      el("label", { className: "check" }, el("input", { type: "checkbox", checked: zustand.jePolice, onchange: (e) => { zustand.jePolice = e.target.checked; neu(); } }), " je Police eine Spalte"),
      el("label", { className: "check" }, el("input", { type: "checkbox", id: "alle-risiken", checked: zustand.alleRisiken, onchange: (e) => { zustand.alleRisiken = e.target.checked; neu(); } }), " alle Risiken des Katalogs")),
    el("p", { className: "legende" },
      el("span", { className: "zelle z-gedeckt" }, "ja"), " gedeckt ", el("span", { className: "zelle z-teilweise" }, "teilw."), " teilweise ",
      el("span", { className: "zelle z-bedingt" }, "bedingt"), " nur unter Bedingung ", el("span", { className: "zelle z-nicht_gedeckt" }, "nein"), " nicht gedeckt ",
      el("span", { className: "zelle z-unklar" }, "unklar"), " ", el("span", { className: "zelle z-gemischt" }, "versch."), " je Police unterschiedlich ", el("span", { className: "zelle z-fehlt" }, "?"), " nicht erfasst · Zeilenrand: ",
      el("span", { className: "doppel-schaden-mark" }, "orange"), " dieselbe Person doppelt (Schaden), ", el("span", { className: "doppel-summe-mark" }, "blau"), " kumulierbar (Summe)")];

  if (!bausteine.length) { out.push(el("p", { className: "muted" }, "Keine aktiven Policen.")); return out; }

  const kopf = el("tr", {}, el("th", { className: "rk" }, "Risiko"), ...cols.map((sp) => {
    const def = app.katalog.sparten.find((s) => s.id === sp.sparte);
    const link = (b, t) => el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); zurPolice(b.policeId); } }, t);
    return el("th", { className: def?.versteckt ? "versteckt" : "" },
      sp.bausteine.length === 1 ? link(sp.bausteine[0], spartenName(sp.sparte)) : el("span", {}, spartenName(sp.sparte)),
      ...sp.bausteine.map((b) => el("div", { className: "muted" }, sp.bausteine.length === 1 ? `${kurzname(b.police.versicherer) ?? ""} · ${wer(b.police)}` : link(b, `${kurzname(b.police.versicherer) ?? "?"} · ${wer(b.police)}`))));
  }));
  const zeilen = [];
  for (const g of app.katalog.gruppen) {
    const rs = risiken.filter((r) => r.gruppe === g);
    if (!rs.length) continue;
    zeilen.push(el("tr", { className: "gruppe" }, el("th", { colSpan: cols.length + 1 }, g)));
    for (const r of rs) {
      const deckend = bausteine.filter((b) => (b.deckungen ?? []).some((d) => d.risiko === r.id && ZAEHLT.includes(d.status))).map((b) => b.police);
      const anzahl = anzahlJePerson(deckend);
      const doppel = anzahl >= 2 ? (r.art === "summe" ? "doppel-summe" : r.art === "schaden" ? "doppel-schaden" : "doppel-gemischt") : "";
      zeilen.push(el("tr", { className: [doppel, markiert === r.id ? "markiert" : ""].filter(Boolean).join(" "), id: "risiko-" + r.id },
        el("th", { className: "rk", scope: "row" }, r.name, anzahl >= 2 ? el("div", { className: "muted" }, `${anzahl}× für dieselbe Person (${r.art})`) : null),
        ...cols.map((sp) => zelle(app, r, sp))));
    }
  }
  out.push(el("div", { className: "scroll matrixwrap" }, el("table", { className: "matrix" }, el("thead", {}, kopf), el("tbody", {}, ...zeilen))));
  if (markiert) requestAnimationFrame(() => document.getElementById("risiko-" + markiert)?.scrollIntoView({ block: "center" }));
  return out;
}
