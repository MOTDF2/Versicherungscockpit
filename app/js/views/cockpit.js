// M3 Cockpit (Basis): Kennzahlen, Anteile je Sparte, nächste Fristen, Eingang, offene Bestätigungen.
import { el, balken, button, meldung } from "../util/dom.js";
import { chf, datum, heuteIso } from "../util/format.js";
import { kennzahlen } from "../data/kennzahlen.js";
import { spartenName, laden, route, exportPlanen } from "../main.js";
import { berechtigung } from "../host/fsa.js";
import { istOffen, STATUS_TEXT } from "../data/fall.js";
import { backupHinweis } from "../data/backup.js";
import { ampel, befundEintrag } from "./befund.js";
import { kurzname } from "../util/versicherer.js";
import { bereichsAmpel, ampelText } from "../data/lebensbereiche.js";

/** Hinweis, wenn Notfallblatt und Co. nicht mehr nachgeführt werden (Freigabe abgelaufen, Schreibfehler). */
function exportHinweis(app) {
  const freigeben = (handle) => button("Exportordner wieder freigeben", async () => {
    if ((await berechtigung(handle, true)) !== "granted") return meldung("Freigabe nicht erteilt.", "rot");
    app.exportFehler = null; await laden(); exportPlanen(0); await route(); meldung("Exportordner freigegeben, Export läuft.", "ok");
  }, { klein: true });
  if (app.exportPending) return el("div", { className: "box box-rot" }, `Export pausiert: Die Freigabe für «${app.exportPending.name}» ist abgelaufen. Notfallblatt, Übersicht, Fristen und Lesekopie werden nicht mehr aktualisiert.`, el("div", { className: "row" }, freigeben(app.exportPending)));
  if (app.exportFehler) return el("div", { className: "box box-rot" }, `Export fehlgeschlagen: ${app.exportFehler}. Notfallblatt und Co. sind evtl. veraltet.`, el("div", { className: "row" },
    app.exportFehler.startsWith("EPERM") && app.exportHost?.root ? freigeben(app.exportHost.root) : button("Nochmals versuchen", async () => { exportPlanen(0); meldung("Export läuft …"); }, { klein: true })));
  return null;
}

export async function render(app) {
  const k = kennzahlen(app.policen, heuteIso(), { fristen: app.fristen, katalog: app.katalog });
  const backup = app.policen.length ? backupHinweis(app.einstellungen) : null;
  const link = (p) => el("a", { href: "#policen", onclick: () => sessionStorage.setItem("vc-police", p.id) }, `${kurzname(p.versicherer) ?? "?"} · ${p.policeNr ?? ""}`);
  const diff = k.vergleichbar ? k.diesesJahr - k.vorjahr : null;

  const out = [
    app.dateiHinweise.length ? el("div", { className: "box box-rot", role: "alert" }, el("strong", {}, `${app.dateiHinweise.length} Datei-Problem(e) – Angaben unten sind evtl. unvollständig:`),
      el("ul", { className: "list" }, ...app.dateiHinweise.map((f) => el("li", {}, `${f.datei}: ${f.text}`))), "Im Claude-Chat reparieren lassen oder aus einem Backup zurückholen. Die App überschreibt nicht lesbare Dateien nicht.") : null,
    exportHinweis(app),
    backup ? el("div", { className: "box" }, backup, " ", el("a", { href: "#einstellungen" }, "Backup erstellen"), ".") : null,
    [10, 11].includes(new Date().getMonth() + 1) ? el("div", { className: "box" }, "Oktober/November: Zeit für den ", el("a", { href: "#jahrescheck" }, "Jahrescheck"), " (Grundversicherung: Kündigung eintreffend bis letzter Arbeitstag im November).") : null,
    !app.profil?.haushalt?.personen?.length ? el("div", { className: "box" }, "Profil noch leer – für die Lückenanalyse ", el("a", { href: "#luecken" }, "Profil ausfüllen"), ".") : null,
    el("h1", {}, k.aktiv ? `${k.aktiv} aktive ${k.aktiv === 1 ? "Police" : "Policen"}, ${chf(k.total, { dezimal: false })} pro Jahr` : "Noch keine Policen erfasst"),
    el("div", { className: "kpis" },
      el("div", { className: "kpi" }, el("span", {}, "Jahresprämie total"), el("strong", {}, chf(k.total))),
      el("div", { className: "kpi" }, el("span", {}, "Veränderung zum Vorjahr"), el("strong", {}, diff == null ? "–" : (diff >= 0 ? "+" : "") + chf(diff)), diff != null && k.vergleichbar < k.aktiv ? el("small", { className: "muted" }, `${k.vergleichbar} von ${k.aktiv} Policen mit beiden Jahren`) : null),
      el("div", { className: "kpi" }, el("span", {}, "Fristen in 90 Tagen"), el("strong", {}, String(k.naechste.length))),
      el("div", { className: "kpi" }, el("span", {}, "Neu im Eingang"), el("strong", {}, String(app.eingang.length)))),
  ];
  const bereiche = bereichsAmpel(app.katalog, app.policen, app.befunde);
  if (bereiche.length) out.push(el("h2", {}, "Deckung je Lebensbereich"),
    el("div", { className: "ampelzeile bereiche" }, ...bereiche.map((a) => el("a", {
      href: "#luecken", className: `ampelkachel stufe-${a.stufe}`, title: a.stufe === "gruen" ? "Keine offenen Befunde – heisst nicht, dass alles gedeckt ist." : "Befunde dieses Bereichs zeigen",
      onclick: () => sessionStorage.setItem("vc-bereich", a.id) }, el("b", {}, a.name), el("span", {}, ampelText(a))))));

  out.push(el("h2", {}, "Prämie je Sparte"), k.jeSparte.length ? balken(k.jeSparte.map((x) => ({ label: spartenName(x.sparte), wert: x.wert })), (v) => chf(v, { dezimal: false })) : el("p", { className: "muted" }, "Keine Prämien erfasst."));

  out.push(el("h2", {}, "Nächste Fristen (90 Tage)"), k.naechste.length
    ? el("ul", { className: "list" }, ...k.naechste.map((f) => el("li", {}, el("strong", {}, datum(f.datum)), ` – ${f.tage === 0 ? "heute" : `in ${f.tage} ${f.tage === 1 ? "Tag" : "Tagen"}`} – ${f.titel}${f.sicherheit === "unsicher" ? " (unsicher)" : ""}`, app.policen.some((p) => p.id === f.policeId) ? [" – ", link(app.policen.find((p) => p.id === f.policeId))] : null)))
    : el("p", { className: "muted" }, "Keine Fristen in den nächsten 90 Tagen."));

  const faelle = app.faelle.filter(istOffen);
  if (faelle.length) out.push(el("h2", {}, `Offene Fälle (${faelle.length})`), el("ul", { className: "list" }, ...faelle.map((f) => {
    const n = (f.pflichten ?? []).filter((p) => !p.erledigt).length;
    return el("li", {}, el("a", { href: "#faelle", onclick: () => sessionStorage.setItem("vc-fall", f.id) }, f.titel), ` – ${datum(f.datum)}, ${STATUS_TEXT[f.status] ?? f.status}${n ? `, ${n} offene Pflicht(en)` : ""}`);
  })));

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
