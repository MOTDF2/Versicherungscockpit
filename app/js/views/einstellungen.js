// M14 (Basis) + M1: Ordner, Katalog (Standard + eigene), Prüfwarnungen.
import { el, button, meldung } from "../util/dom.js";
import { datenNeuLaden, route, APP_VERSION } from "../main.js";

export async function render(app) {
  const k = app.katalog;
  return [
    el("h1", {}, "Einstellungen"),
    el("h2", {}, "Ordner"),
    el("dl", { className: "facts" },
      el("dt", {}, "Datenordner"), el("dd", {}, app.host?.name ?? "–"),
      el("dt", {}, "Exportordner"), el("dd", {}, app.exportHost?.name ?? "nicht gewählt"),
      el("dt", {}, "App-Version"), el("dd", {}, APP_VERSION),
      el("dt", {}, "Katalog-Stand"), el("dd", {}, k?.stand ?? "–")),
    el("p", {}, el("a", { href: "#einrichten" }, "Ordner ändern oder neu freigeben")),
    el("h2", {}, `Sparten (${k?.sparten.length ?? 0})`),
    el("p", { className: "muted" }, "Eigene Sparten: JSON-Datei in _system/katalog/eigene/sparten/ ablegen (Vorlage: _system/katalog/standard/_vorlage.json), dann «Katalog neu laden»."),
    el("table", { className: "stack" },
      el("thead", {}, el("tr", {}, ...["Sparte", "Gruppe", "Art", "Risiken", "Herkunft"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...(k?.sparten ?? []).map((s) => el("tr", {},
        el("td", {}, s.name), el("td", {}, s.gruppe ?? "–"), el("td", {}, s.art + (s.versteckt ? ", versteckt" : "")),
        el("td", {}, String(s.risiken?.length ?? 0)), el("td", {}, s._eigen ? "eigene" : "Standard"))))),
    el("div", { className: "row" }, button("Katalog neu laden", async () => { await datenNeuLaden(); meldung("Katalog neu geladen.", "ok"); route(); })),
    el("h2", {}, "Katalog-Prüfung"),
    (k?.warnungen.length || k?.fehler.length)
      ? el("ul", { className: "list" }, ...k.fehler.map((f) => el("li", { className: "gelb" }, `${f.datei}: ${f.text}`)), ...k.warnungen.map((w) => el("li", { className: "gelb" }, w)))
      : el("p", {}, "Keine Warnungen."),
  ];
}
