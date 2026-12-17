// M5 Deckungsmatrix: Zeilen = Risiken (gruppiert), Spalten = aktive Bausteine inkl. versteckter Deckungen.
import { el, dialog } from "../util/dom.js";
import { chf } from "../util/format.js";
import { aktiveBausteine } from "../data/regeln.js";
import { spartenName } from "../main.js";
import { zurPolice } from "./befund.js";

let alleRisiken = false;
const KURZ = { gedeckt: "ja", teilweise: "teilw.", bedingt: "bedingt", nicht_gedeckt: "nein", unklar: "unklar" };
const betrag = (n) => (n == null ? null : chf(n, { dezimal: false }));
const fundstelle = (q) => (q ? [q.dokument, q.seite && "S. " + q.seite, q.ziffer && "Ziff. " + q.ziffer].filter(Boolean).join(", ") + (q.zitat ? ` – «${q.zitat}»` : "") : "keine Fundstelle");

export async function render(app) {
  const bausteine = aktiveBausteine(app.policen).sort((a, b) => {
    const va = app.katalog.sparten.find((s) => s.id === a.sparte)?.versteckt ? 1 : 0, vb = app.katalog.sparten.find((s) => s.id === b.sparte)?.versteckt ? 1 : 0;
    return va - vb || spartenName(a.sparte).localeCompare(spartenName(b.sparte), "de");
  });
  const ktx = app.kontext;
  const markiert = sessionStorage.getItem("vc-risiko"); sessionStorage.removeItem("vc-risiko");
  const relevant = new Set();
  for (const b of bausteine) {
    for (const r of app.katalog.sparten.find((s) => s.id === b.sparte)?.risiken ?? []) relevant.add(r);
    for (const d of b.deckungen ?? []) relevant.add(d.risiko);
  }
  for (const bf of app.befunde) if (bf.bezug?.risiko) relevant.add(bf.bezug.risiko);
  const risiken = app.katalog.risiken.filter((r) => alleRisiken || relevant.has(r.id));

  const out = [el("h1", {}, "Deckungsmatrix"),
    el("p", { className: "lead" }, `${bausteine.length} aktive Bausteine, ${risiken.length} von ${app.katalog.risiken.length} Risiken. Zelle anklicken für Fundstelle und Details.`),
    el("div", { className: "row" },
      el("label", { className: "check" }, el("input", { type: "checkbox", id: "alle-risiken", checked: alleRisiken, onchange: (e) => { alleRisiken = e.target.checked; window.dispatchEvent(new HashChangeEvent("hashchange")); } }), " alle Risiken des Katalogs zeigen")),
    el("p", { className: "legende" },
      el("span", { className: "zelle z-gedeckt" }, "ja"), " gedeckt ", el("span", { className: "zelle z-teilweise" }, "teilw."), " teilweise ",
      el("span", { className: "zelle z-bedingt" }, "bedingt"), " nur unter Bedingung ", el("span", { className: "zelle z-nicht_gedeckt" }, "nein"), " nicht gedeckt ",
      el("span", { className: "zelle z-unklar" }, "unklar"), " ", el("span", { className: "zelle z-fehlt" }, "?"), " nicht erfasst · Zeilenrand: ",
      el("span", { className: "doppel-schaden-mark" }, "orange"), " doppelt (Schaden), ", el("span", { className: "doppel-summe-mark" }, "blau"), " kumulierbar (Summe)")];

  if (!bausteine.length) { out.push(el("p", { className: "muted" }, "Keine aktiven Policen.")); return out; }

  const kopf = el("tr", {}, el("th", { className: "rk" }, "Risiko"), ...bausteine.map((b) => {
    const sp = app.katalog.sparten.find((s) => s.id === b.sparte);
    return el("th", { className: sp?.versteckt ? "versteckt" : "" }, el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); zurPolice(b.policeId); } }, spartenName(b.sparte)), el("div", { className: "muted" }, b.police.versicherer?.name ?? ""));
  }));
  const zeilen = [];
  for (const g of app.katalog.gruppen) {
    const rs = risiken.filter((r) => r.gruppe === g);
    if (!rs.length) continue;
    zeilen.push(el("tr", { className: "gruppe" }, el("th", { colSpan: bausteine.length + 1 }, g)));
    for (const r of rs) {
      const x = ktx.risiko[r.id];
      const doppel = x?.anzahl >= 2 ? (r.art === "summe" ? "doppel-summe" : r.art === "schaden" ? "doppel-schaden" : "doppel-gemischt") : "";
      zeilen.push(el("tr", { className: [doppel, markiert === r.id ? "markiert" : ""].filter(Boolean).join(" "), id: "risiko-" + r.id },
        el("th", { className: "rk", scope: "row" }, r.name, x?.anzahl >= 2 ? el("div", { className: "muted" }, `${x.anzahl}× gedeckt (${r.art})`) : null),
        ...bausteine.map((b) => {
          const d = (b.deckungen ?? []).find((y) => y.risiko === r.id);
          const imKatalog = (app.katalog.sparten.find((s) => s.id === b.sparte)?.risiken ?? []).includes(r.id);
          if (!d) return el("td", { className: "zellen" }, imKatalog ? el("span", { className: "zelle z-fehlt", title: "für diese Sparte typisch, aber nicht erfasst" }, "?") : "");
          const info = [betrag(d.summe), d.selbstbehalt != null ? "SB " + betrag(d.selbstbehalt) : null].filter(Boolean).join(" · ");
          return el("td", { className: "zellen" }, el("button", {
            type: "button", className: `zelle z-${d.status}${d.sicherheit === "unsicher" ? " unsicher" : ""}`, title: `${KURZ[d.status]} – ${fundstelle(d.quelle)}`,
            onclick: async () => {
              const ok = await dialog({ titel: `${r.name} – ${spartenName(b.sparte)}`, ok: "Zur Police", abbrechen: "Schliessen",
                text: [`Status: ${d.status}${d.bestaetigt ? " (bestätigt)" : " (unbestätigt)"}`, d.summe != null ? `Summe: ${betrag(d.summe)}` : null, d.selbstbehalt != null ? `Selbstbehalt: ${betrag(d.selbstbehalt)}` : null,
                  d.bedingungen ? `Bedingungen: ${d.bedingungen}` : null, d.ausschluesse ? `Ausschlüsse: ${d.ausschluesse}` : null, `Fundstelle: ${fundstelle(d.quelle)}`, `Police: ${b.police.versicherer?.name ?? ""} ${b.police.policeNr ?? ""}`].filter(Boolean).join("\n") });
              if (ok) zurPolice(b.policeId);
            } }, KURZ[d.status] ?? d.status, info ? el("small", {}, info) : null));
        })));
    }
  }
  out.push(el("div", { className: "scroll matrixwrap" }, el("table", { className: "matrix" }, el("thead", {}, kopf), el("tbody", {}, ...zeilen))));
  if (markiert) requestAnimationFrame(() => document.getElementById("risiko-" + markiert)?.scrollIntoView({ block: "center" }));
  return out;
}
