// M13 Prämien: Entwicklung je Police (Grafik) und Jahresauszug für die Steuererklärung (CSV/PDF zum Herunterladen).
import { el, button, balken, meldung } from "../util/dom.js";
import { chf, heuteIso, datum } from "../util/format.js";
import { spartenName, route } from "../main.js";
import { verlauf, jahresauszug, auszugCsv, KATEGORIE, vorjahr } from "../data/praemien.js";
import { PdfDokument } from "../export/pdf.js";
import { herunterladen } from "../util/kopieren.js";
import { log } from "../data/store.js";

const zustand = { jahr: null, archiv: true };

/** « · Max, Mia» für Policen mit erfassten Personen (unterscheidet z. B. mehrere Grundversicherungen). */
function personen(app, id) {
  const ps = app.policen.find((p) => p.id === id)?.versichertePersonen ?? [];
  return ps.length && ps.length <= 3 ? " · " + ps.join(", ") : "";
}

function auszugPdf(a) {
  const d = new PdfDokument({ titel: `Prämien ${a.jahr}` });
  d.absatz(`Versicherungsprämien ${a.jahr}`, { groesse: 18, fett: true, abstand: 0 });
  d.absatz(`Erstellt am ${datum(heuteIso())} · Grundlage: Prämienverlauf bzw. aktuelle Prämie laut Police`, { groesse: 9, abstand: 8 });
  for (const k of Object.keys(KATEGORIE)) {
    const z = a.zeilen.filter((x) => x.kategorie === k);
    if (!z.length) continue;
    d.absatz(KATEGORIE[k], { groesse: 12, fett: true, abstand: 3 });
    d.tabelle([{ titel: "Versicherer", breite: 2 }, { titel: "Policen-Nr.", breite: 1.4 }, { titel: "Sparten", breite: 2.6 }, { titel: "Prämie", breite: 1.2, rechts: true }],
      [...z.map((r) => [r.versicherer, r.policeNr || "–", r.sparten.map(spartenName).join(", ") + (r.aufgeteilt ? " (aufgeteilt)" : ""), chf(r.betrag)]), ["Summe", "", "", chf(a.summen[k])]]);
  }
  d.absatz(`Total ${chf(a.total)}`, { groesse: 12, fett: true, abstand: 8 });
  d.absatz("Hinweis: Welche Prämien abzugsfähig sind und bis zu welchem Betrag, regelt die Wegleitung zur Steuererklärung des Kantons. Massgebend sind die Bescheinigungen der Versicherer.", { groesse: 9 });
  d.fusszeile((i, n) => `Versicherungs-Cockpit · Prämien ${a.jahr} · Seite ${i}/${n}`);
  return d.bytes();
}

export async function render(app) {
  const heute = heuteIso();
  const jahre = [...new Set([Number(heute.slice(0, 4)), ...app.policen.flatMap((p) => (p.praemienVerlauf ?? []).map((v) => v.jahr))])].sort((a, b) => b - a);
  zustand.jahr ??= jahre.includes(Number(heute.slice(0, 4)) - 1) ? Number(heute.slice(0, 4)) - 1 : jahre[0];
  const policen = app.policen.filter((p) => zustand.archiv || p.status === "aktiv");
  const v = verlauf(policen, heute);
  const a = jahresauszug(app.policen, app.katalog, zustand.jahr, heute);

  return [
    el("h1", {}, "Prämien"),
    el("h2", {}, "Entwicklung je Police"),
    el("label", { className: "check" }, el("input", { type: "checkbox", checked: zustand.archiv, onchange: (e) => { zustand.archiv = e.target.checked; route(); } }), "archivierte Policen zeigen"),
    v.length ? el("div", { className: "verlauf" }, ...v.map((x) => el("div", { className: "verlauf-police" },
      el("h3", {}, `${x.name} · ${x.sparten.map(spartenName).join(", ")}${personen(app, x.policeId)}${x.status !== "aktiv" ? " (" + x.status + ")" : ""}`,
        x.veraenderungProzent != null ? el("span", { className: x.veraenderungProzent > 0 ? "teurer" : "guenstiger" }, ` ${x.veraenderungProzent > 0 ? "+" : ""}${x.veraenderungProzent} % seit ${x.punkte[0].jahr}`) : null),
      balken(x.punkte.map((p, i) => ({ label: String(p.jahr) + (p.aktuell ? "*" : ""), wert: p.total, ...vorjahr(x.punkte[i - 1], p) })), (w) => chf(w)))))
      : el("p", { className: "muted" }, "Keine Prämien erfasst."),
    el("p", { className: "muted" }, "* aktuelle Jahresprämie laut Police (noch nicht im Prämienverlauf). Prämien pro Jahr in police.json unter praemienVerlauf nachführen (macht der Skill beim Einlesen von Prämienrechnungen)."),

    el("h2", {}, "Jahresauszug für die Steuererklärung"),
    el("div", { className: "row" },
      el("label", {}, "Jahr ", el("select", { onchange: (e) => { zustand.jahr = Number(e.target.value); route(); } }, ...jahre.map((j) => el("option", { value: j, selected: j === zustand.jahr }, String(j))))),
      button("CSV herunterladen", async () => { herunterladen(auszugCsv(a, spartenName), `Praemien-${a.jahr}.csv`, "text/csv;charset=utf-8"); await log(app.host, "hand", "auszug.csv", `Praemien-${a.jahr}.csv`, chf(a.total)); }, { sec: true }),
      button("PDF herunterladen", async () => { herunterladen(auszugPdf(a), `Praemien-${a.jahr}.pdf`, "application/pdf"); await log(app.host, "hand", "auszug.pdf", `Praemien-${a.jahr}.pdf`, chf(a.total)); }, { sec: true })),
    a.zeilen.length ? el("div", { className: "scroll" }, el("table", { className: "stack" },
      el("thead", {}, el("tr", {}, ...["Kategorie", "Versicherer", "Policen-Nr.", "Sparten", "Prämie", "Grundlage"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...a.zeilen.map((r) => el("tr", {},
        el("td", {}, KATEGORIE[r.kategorie] ?? r.kategorie), el("td", {}, r.versicherer), el("td", {}, r.policeNr || "–"),
        el("td", {}, r.sparten.map(spartenName).join(", ")), el("td", { className: "zahl" }, chf(r.betrag)),
        el("td", { className: "muted" }, r.quelle + (r.aufgeteilt ? ", aufgeteilt nach Bausteinen" : "")))),
        ...Object.entries(a.summen).map(([k, s]) => el("tr", { className: "summe" }, el("td", {}, "Summe " + (KATEGORIE[k] ?? k)), el("td", {}), el("td", {}), el("td", {}), el("td", { className: "zahl" }, chf(s)), el("td", {}))),
        el("tr", { className: "summe" }, el("td", {}, el("strong", {}, "Total")), el("td", {}), el("td", {}), el("td", {}), el("td", { className: "zahl" }, el("strong", {}, chf(a.total))), el("td", {}))))
      ) : el("p", { className: "muted" }, `Für ${zustand.jahr} sind keine Prämien erfasst.`),
    el("p", { className: "muted" }, "Die Einteilung folgt dem Feld steuerKategorie der Sparte. Ob und wie viel abzugsfähig ist, regelt die kantonale Wegleitung; massgebend sind die Bescheinigungen der Versicherer. Der Auszug wird nur heruntergeladen, nicht in den Exportordner gelegt."),
  ];
}
