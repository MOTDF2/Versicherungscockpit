// M3 Cockpit (Basis): Kennzahlen, Anteile je Sparte, nächste Fristen, Eingang, offene Bestätigungen.
import { el, balken } from "../util/dom.js";
import { chf, datum } from "../util/format.js";
import { kennzahlen } from "../data/kennzahlen.js";
import { spartenName } from "../main.js";

export async function render(app) {
  const k = kennzahlen(app.policen);
  const link = (p) => el("a", { href: "#policen", onclick: () => sessionStorage.setItem("vc-police", p.id) }, `${p.versicherer?.name ?? "?"} · ${p.policeNr ?? ""}`);
  const diff = k.vorjahr && k.diesesJahr ? k.diesesJahr - k.vorjahr : null;

  const out = [
    el("h1", {}, k.aktiv ? `${k.aktiv} aktive ${k.aktiv === 1 ? "Police" : "Policen"}, ${chf(k.total, { dezimal: false })} pro Jahr` : "Noch keine Policen erfasst"),
    el("div", { className: "kpis" },
      el("div", { className: "kpi" }, el("span", {}, "Jahresprämie total"), el("strong", {}, chf(k.total))),
      el("div", { className: "kpi" }, el("span", {}, "Veränderung zum Vorjahr"), el("strong", {}, diff == null ? "–" : (diff >= 0 ? "+" : "") + chf(diff))),
      el("div", { className: "kpi" }, el("span", {}, "Fristen in 90 Tagen"), el("strong", {}, String(k.naechste.length))),
      el("div", { className: "kpi" }, el("span", {}, "Neu im Eingang"), el("strong", {}, String(app.eingang.length)))),
  ];
  if (app.policenFehler.length) out.push(el("div", { className: "box box-rot" }, "Nicht lesbar: ", app.policenFehler.map((f) => `${f.datei} (${f.text})`).join("; ")));

  out.push(el("h2", {}, "Prämie je Sparte"), k.jeSparte.length ? balken(k.jeSparte.map((x) => ({ label: spartenName(x.sparte), wert: x.wert })), (v) => chf(v, { dezimal: false })) : el("p", { className: "muted" }, "Keine Prämien erfasst."));

  out.push(el("h2", {}, "Nächste Fristen (90 Tage)"), k.naechste.length
    ? el("ul", { className: "list" }, ...k.naechste.map((f) => el("li", {}, el("strong", {}, datum(f.datum)), ` – in ${f.tage} Tagen – ${f.text} – `, link(f.police))))
    : el("p", { className: "muted" }, "Keine Fristen in den nächsten 90 Tagen."));

  out.push(el("h2", {}, "Befunde"), el("p", { className: "muted" }, "Doppeldeckungen und Lücken folgen in Etappe 2."));

  out.push(el("h2", {}, `Zu bestätigen (${k.offen.length})`), k.offen.length
    ? el("ul", { className: "list" }, ...k.offen.map((o) => el("li", { className: o.deckung.sicherheit === "unsicher" ? "gelb" : "" }, `${spartenName(o.sparte)}: ${app.katalog?.risiken.find((r) => r.id === o.deckung.risiko)?.name ?? o.deckung.risiko} (${o.deckung.status}${o.deckung.sicherheit === "unsicher" ? ", ohne Fundstelle" : ""}) – `, link(o.police))))
    : el("p", { className: "muted" }, "Alles bestätigt."));

  if (app.eingang.length) out.push(el("h2", {}, "Eingang"), el("p", {}, `${app.eingang.length} Datei(en) in _eingang – `, el("a", { href: "#eingang" }, "prüfen und Auftrag für den Claude-Chat kopieren")));
  return out;
}
