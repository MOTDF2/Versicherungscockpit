// M14 (Basis) + M1: Ordner, Katalog (Standard + eigene), Prüfwarnungen.
import { el, button, meldung } from "../util/dom.js";
import { datenNeuLaden, route, APP_VERSION } from "../main.js";
import { readJson, writeJson } from "../data/store.js";
import { exportieren, DATEIEN } from "../export/export.js";
import { EINSTELLUNGEN_STANDARD } from "../data/ordner.js";

const EXPORT_TEXT = { notfallblatt: "Notfallblatt.pdf", uebersicht: "Uebersicht.pdf", fristenIcs: "Fristen.ics", uebersichtMitBetraegen: "Beträge in der Übersicht", auto: "automatisch 10 s nach jeder Änderung" };

async function setzeExport(app, key, wert) {
  const e = (await readJson(app.host, "_system/einstellungen.json", null)) ?? structuredClone(EINSTELLUNGEN_STANDARD);
  e.export = { ...EINSTELLUNGEN_STANDARD.export, ...(e.export ?? {}), [key]: wert };
  await writeJson(app.host, "_system/einstellungen.json", e, { wer: "hand", aktion: "einstellungen.export", details: `${key}: ${wert}` });
  app.einstellungen = e;
}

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
    el("h2", {}, "Export fürs Handy"),
    el("p", { className: "muted" }, `In den Exportordner (z. B. OneDrive) werden nur ${DATEIEN.join(", ")} geschrieben, jeweils vollständig ersetzt. Das Notfallblatt enthält keine Beträge und keine Personendaten ausser Vornamen bei der Krankenkasse.`),
    ...Object.entries(EXPORT_TEXT).map(([key, text]) => el("label", { className: "check" },
      el("input", { type: "checkbox", checked: ({ ...EINSTELLUNGEN_STANDARD.export, ...(app.einstellungen?.export ?? {}) })[key] !== false, onchange: (ev) => setzeExport(app, key, ev.target.checked) }), text)),
    el("div", { className: "row" }, button("Jetzt exportieren", async () => {
      const d = await exportieren(app, { erzwingen: true });
      await route(); meldung(`Exportiert in «${app.exportHost.name}»: ${d.join(", ")}`, "ok");
    }, { sec: !app.exportHost })),
    el("p", { className: "muted" }, app.exportHost
      ? (app.letzterExport ? `Letzter Export ${app.letzterExport.zeit.toLocaleTimeString("de-CH")}: ${app.letzterExport.dateien.join(", ") || "keine Änderung"}` : "Noch kein Export in dieser Sitzung.")
      : "Kein Exportordner freigegeben – unter «Einrichten» wählen.", app.exportFehler ? ` Fehler: ${app.exportFehler}` : ""),
    el("h2", {}, `Sparten (${k?.sparten.length ?? 0})`),
    el("p", { className: "muted" }, "Eigene Sparten: JSON-Datei in _system/katalog/eigene/sparten/ ablegen (Vorlage: _system/katalog/standard/_vorlage.json), dann «Katalog neu laden»."),
    el("table", { className: "stack" },
      el("thead", {}, el("tr", {}, ...["Sparte", "Gruppe", "Art", "Risiken", "Herkunft"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...(k?.sparten ?? []).map((s) => el("tr", {},
        el("td", {}, s.name), el("td", {}, s.gruppe ?? "–"), el("td", {}, s.art + (s.versteckt ? ", versteckt" : "")),
        el("td", {}, String(s.risiken?.length ?? 0)), el("td", {}, s._eigen ? "eigene" : "Standard"))))),
    el("div", { className: "row" }, button("Katalog neu laden", async () => { await datenNeuLaden(); await route(); meldung("Katalog neu geladen.", "ok"); })),
    el("h2", {}, "Katalog-Prüfung"),
    (k?.warnungen.length || k?.fehler.length)
      ? el("ul", { className: "list" }, ...k.fehler.map((f) => el("li", { className: "gelb" }, `${f.datei}: ${f.text}`)), ...k.warnungen.map((w) => el("li", { className: "gelb" }, w)))
      : el("p", {}, "Keine Warnungen."),
  ];
}
