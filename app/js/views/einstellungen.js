// M14 (Basis) + M1: Ordner, Katalog (Standard + eigene), Prüfwarnungen.
import { el, button, meldung } from "../util/dom.js";
import { datenNeuLaden, route, APP_VERSION } from "../main.js";
import { readJson, writeJson } from "../data/store.js";
import { exportieren, DATEIEN } from "../export/export.js";
import { EINSTELLUNGEN_STANDARD } from "../data/ordner.js";
import { FELDER } from "../export/notfallblatt.js";
import { backup } from "../data/backup.js";
import { ordnerWaehlen, gemerkterOrdner, berechtigung, createFsaHost } from "../host/fsa.js";
import { log } from "../data/store.js";
import { heuteIso, datum } from "../util/format.js";
import { PRAEMIEN_SCHWELLE } from "../data/regeln.js";
import { redact } from "../util/redact.js";

async function aendere(app, fn, details) {
  const e = (await readJson(app.host, "_system/einstellungen.json", null)) ?? structuredClone(EINSTELLUNGEN_STANDARD);
  fn(e);
  await writeJson(app.host, "_system/einstellungen.json", e, { wer: "hand", aktion: "einstellungen.geaendert", details });
  app.einstellungen = e;
}

const SCHWAERZ = { ahv: "AHV-Nr. (756.xxxx.xxxx.xx)", iban: "IBAN", karten: "Kartennummern (Kreditkarten, Krankenkassenkarte)", geburtsdaten: "Geburtsdaten (TT.MM.JJJJ)" };

function schwaerzung(app) {
  const sw = { ahv: true, iban: true, karten: true, geburtsdaten: false, eigeneMuster: [], ...(app.einstellungen?.schwaerzung ?? {}) };
  const muster = el("textarea", { rows: 3, value: (sw.eigeneMuster ?? []).join("\n"), placeholder: "ein regulärer Ausdruck pro Zeile, z. B. Muster(mann|frau)" });
  const probe = el("input", { type: "text", placeholder: "Testtext, z. B. AHV 756.1234.5678.97" });
  const ergebnis = el("p", { className: "muted" });
  probe.addEventListener("input", () => { const m = muster.value.split("\n").map((x) => x.trim()).filter(Boolean); ergebnis.textContent = redact(probe.value, { ...sw, eigeneMuster: m }).text; });
  return [
    el("h2", {}, "Schwärzung"),
    el("p", { className: "muted" }, "Gilt für alle Texte, die die App für den Claude-Chat vorbereitet (Eingang, Fragen, Fälle, Offerten, Jahrescheck). Vor jedem Kopieren erscheint eine Vorschau."),
    ...Object.entries(SCHWAERZ).map(([k, t]) => el("label", { className: "check" },
      el("input", { type: "checkbox", checked: !!sw[k], onchange: (ev) => aendere(app, (e) => { e.schwaerzung = { ...sw, ...(e.schwaerzung ?? {}), [k]: ev.target.checked }; }, `schwaerzung.${k}: ${ev.target.checked}`) }), t)),
    el("label", {}, "Eigene Muster (z. B. Familiennamen, Adresse)", muster),
    el("div", { className: "row" }, button("Muster speichern", async () => {
      const m = muster.value.split("\n").map((x) => x.trim()).filter(Boolean);
      for (const x of m) { try { new RegExp(x, "g"); } catch (e) { return meldung(`Ungültiges Muster «${x}»: ${e.message}`, "rot"); } }
      await aendere(app, (e) => { e.schwaerzung = { ...sw, ...(e.schwaerzung ?? {}), eigeneMuster: m }; }, `schwaerzung.eigeneMuster: ${m.length}`);
      meldung(`${m.length} eigene(s) Muster gespeichert.`, "ok");
    }, { sec: true })),
    el("label", {}, "Probe", probe), ergebnis,
  ];
}

function notfallFelder(app) {
  const akt = new Set(app.einstellungen?.notfallblattFelder ?? Object.keys(FELDER));
  return [
    el("h3", {}, "Felder auf dem Notfallblatt"),
    ...Object.entries(FELDER).map(([k, t]) => el("label", { className: "check" },
      el("input", { type: "checkbox", checked: akt.has(k), onchange: (ev) => aendere(app, (e) => {
        const s = new Set(e.notfallblattFelder ?? Object.keys(FELDER)); ev.target.checked ? s.add(k) : s.delete(k);
        e.notfallblattFelder = Object.keys(FELDER).filter((x) => s.has(x));
      }, `notfallblattFelder.${k}: ${ev.target.checked}`) }), t)),
  ];
}

function backupAbschnitt(app) {
  const status = el("p", { className: "muted" }, (app.einstellungen?.backup?.letztes ? `Letztes Backup: ${datum(app.einstellungen.backup.letztes)} (${app.einstellungen.backup.ziel ?? "–"}). ` : "Noch kein Backup erstellt. ") + "Kopiert den ganzen Datenordner in einen Unterordner mit Datum (z. B. auf eine externe Festplatte). Im Ziel wird nichts gelöscht.");
  return [
    el("h2", {}, "Backup"),
    status,
    el("div", { className: "row" }, button("Backup erstellen", async () => {
      let h = await gemerkterOrdner("backup");
      if (h && (await berechtigung(h, true)) !== "granted") h = null;
      if (!h) { try { h = await ordnerWaehlen("backup"); } catch (e) { if (e.name === "AbortError") return; throw e; } }
      if ((await berechtigung(h, true)) !== "granted") return meldung("Keine Freigabe für den Backup-Ordner.", "rot");
      const ziel = createFsaHost(h);
      const r = await backup(app.host, ziel, { name: app.host.name, fortschritt: (n) => { if (n % 10 === 0) status.textContent = `${n} Dateien kopiert …`; } });
      await log(app.host, "hand", "backup", `${h.name}/${r.ordner}`, `${r.dateien} Dateien, ${(r.bytes / 1048576).toFixed(1)} MB`);
      await aendere(app, (e) => { e.backup = { letztes: heuteIso(), ziel: `${h.name}/${r.ordner}` }; }, "backup.letztes");
      status.textContent = `Letztes Backup: ${h.name}/${r.ordner} – ${r.dateien} Dateien, ${(r.bytes / 1048576).toFixed(1)} MB, geprüft.`;
      meldung(`Backup erstellt: ${h.name}/${r.ordner} (${r.dateien} Dateien).`, "ok");
    }), button("anderen Backup-Ordner wählen", async () => { try { await ordnerWaehlen("backup"); meldung("Backup-Ordner gewählt.", "ok"); } catch (e) { if (e.name !== "AbortError") throw e; } }, { sec: true })),
  ];
}

const EXPORT_TEXT = { notfallblatt: "Notfallblatt.pdf", uebersicht: "Uebersicht.pdf", fristenIcs: "Fristen.ics", lesekopie: "Versicherungen.html (Lesekopie fürs Handy)", uebersichtMitBetraegen: "Beträge in Übersicht und Lesekopie", auto: "automatisch 10 s nach jeder Änderung" };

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
    ...notfallFelder(app),
    el("h2", {}, "Befunde"),
    el("label", {}, "Prämienerhöhung als Warnung ab (Prozent)", el("input", { type: "number", min: 0, step: "0.5", value: app.einstellungen?.befunde?.praemienSchwelleProzent ?? PRAEMIEN_SCHWELLE, onchange: async (ev) => {
      const n = Number(ev.target.value); if (ev.target.value === "" || !(n >= 0)) return meldung("Bitte eine Zahl ab 0 eingeben.", "rot");
      await aendere(app, (e) => { e.befunde = { ...(e.befunde ?? {}), praemienSchwelleProzent: n }; }, `praemienSchwelleProzent: ${n}`);
      await datenNeuLaden(); await route(); meldung(`Erhöhungen unter ${n} % erscheinen nur noch als Info.`, "ok");
    } })),
    ...schwaerzung(app),
    ...backupAbschnitt(app),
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
