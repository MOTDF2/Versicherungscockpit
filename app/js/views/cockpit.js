// M3 Cockpit (Basis): Kennzahlen, Anteile je Sparte, nächste Fristen, Eingang, offene Bestätigungen.
import { el, balken } from "../util/dom.js";
import { chf, datum } from "../util/format.js";
import { kennzahlen } from "../data/kennzahlen.js";
import { spartenName } from "../main.js";
import { ampel, befundEintrag } from "./befund.js";
import { kurzname } from "../util/versicherer.js";
import { bereichsAmpel, ampelText } from "../data/lebensbereiche.js";

export async function render(app) {
  const k = kennzahlen(app.policen);
  const link = (p) => el("a", { href: "#policen", onclick: () => sessionStorage.setItem("vc-police", p.id) }, `${kurzname(p.versicherer) ?? "?"} · ${p.policeNr ?? ""}`);
  const diff = k.vorjahr && k.diesesJahr ? k.diesesJahr - k.vorjahr : null;

  const out = [
    [10, 11].includes(new Date().getMonth() + 1) ? el("div", { className: "box" }, "Oktober/November: Zeit für den ", el("a", { href: "#jahrescheck" }, "Jahrescheck"), " (Grundversicherung: Kündigung eintreffend bis letzter Arbeitstag im November).") : null,
    !app.profil?.haushalt?.personen?.length ? el("div", { className: "box" }, "Profil noch leer – für die Lückenanalyse ", el("a", { href: "#luecken" }, "Profil ausfüllen"), ".") : null,
    el("h1", {}, k.aktiv ? `${k.aktiv} aktive ${k.aktiv === 1 ? "Police" : "Policen"}, ${chf(k.total, { dezimal: false })} pro Jahr` : "Noch keine Policen erfasst"),
    el("div", { className: "kpis" },
      el("div", { className: "kpi" }, el("span", {}, "Jahresprämie total"), el("strong", {}, chf(k.total))),
      el("div", { className: "kpi" }, el("span", {}, "Veränderung zum Vorjahr"), el("strong", {}, diff == null ? "–" : (diff >= 0 ? "+" : "") + chf(diff))),
      el("div", { className: "kpi" }, el("span", {}, "Fristen in 90 Tagen"), el("strong", {}, String(k.naechste.length))),
      el("div", { className: "kpi" }, el("span", {}, "Neu im Eingang"), el("strong", {}, String(app.eingang.length)))),
  ];
  const bereiche = bereichsAmpel(app.katalog, app.policen, app.befunde);
  if (bereiche.length) out.push(el("h2", {}, "Deckung je Lebensbereich"),
    el("div", { className: "ampelzeile bereiche" }, ...bereiche.map((a) => el("a", {
      href: "#luecken", className: `ampelkachel stufe-${a.stufe}`, title: a.stufe === "gruen" ? "Keine offenen Befunde – heisst nicht, dass alles gedeckt ist." : "Befunde dieses Bereichs zeigen",
      onclick: () => sessionStorage.setItem("vc-bereich", a.id) }, el("b", {}, a.name), el("span", {}, ampelText(a))))));
  if (app.policenFehler.length) out.push(el("div", { className: "box box-rot" }, "Nicht lesbar: ", app.policenFehler.map((f) => `${f.datei} (${f.text})`).join("; ")));

  out.push(el("h2", {}, "Prämie je Sparte"), k.jeSparte.length ? balken(k.jeSparte.map((x) => ({ label: spartenName(x.sparte), wert: x.wert })), (v) => chf(v, { dezimal: false })) : el("p", { className: "muted" }, "Keine Prämien erfasst."));

  out.push(el("h2", {}, "Nächste Fristen (90 Tage)"), k.naechste.length
    ? el("ul", { className: "list" }, ...k.naechste.map((f) => el("li", {}, el("strong", {}, datum(f.datum)), ` – in ${f.tage} Tagen – ${f.text} – `, link(f.police))))
    : el("p", { className: "muted" }, "Keine Fristen in den nächsten 90 Tagen."));

  const offen = app.befunde.filter((b) => !b.quittiert);
  out.push(el("h2", {}, "Befunde"), ampel(app.befunde),
    offen.length ? el("ul", { className: "befunde" }, ...offen.slice(0, 6).map(befundEintrag)) : el("p", { className: "muted" }, "Keine offenen Befunde."),
    offen.length > 6 ? el("p", {}, el("a", { href: "#luecken" }, `alle ${offen.length} Befunde`)) : null);

  // «Zu bestätigen» einklappbar; Zustand bleibt gespeichert (Standard: eingeklappt).
  const offenGemerkt = localStorage.getItem("vc-zu-bestaetigen-offen") === "1";
  out.push(k.offen.length
    ? el("details", { className: "klapp", open: offenGemerkt, ontoggle: (e) => localStorage.setItem("vc-zu-bestaetigen-offen", e.target.open ? "1" : "0") },
      el("summary", {}, el("h2", {}, `Zu bestätigen (${k.offen.length})`)),
      el("ul", { className: "list" }, ...k.offen.map((o) => el("li", { className: o.deckung.sicherheit === "unsicher" ? "gelb" : "" }, `${spartenName(o.sparte)}: ${app.katalog?.risiken.find((r) => r.id === o.deckung.risiko)?.name ?? o.deckung.risiko} (${o.deckung.status}${o.deckung.sicherheit === "unsicher" ? ", ohne Fundstelle" : ""}) – `, link(o.police)))))
    : el("div", {}, el("h2", {}, "Zu bestätigen (0)"), el("p", { className: "muted" }, "Alles bestätigt.")));

  if (app.eingang.length) out.push(el("h2", {}, "Eingang"), el("p", {}, `${app.eingang.length} Datei(en) in _eingang – `, el("a", { href: "#eingang" }, "prüfen und Auftrag für den Claude-Chat kopieren")));
  return out;
}
