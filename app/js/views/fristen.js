// M11 Fristen: Liste, Erinnerungen, Export Fristen.ics in den Exportordner.
import { el, button, meldung } from "../util/dom.js";
import { chf, datum } from "../util/format.js";
import { ics } from "../data/fristen.js";
import { log } from "../data/store.js";
import { route, erinnern } from "../main.js";
import { zurPolice } from "./befund.js";

const ART = { kuendigung: "Kündigung", praemie: "Prämie", offerte: "Offerte", fall: "Schadenfall", widerruf: "Widerruf" };
const filter = { art: "" };

function klasse(t) { return t == null ? "gelb" : t < 0 ? "vorbei" : t <= 7 ? "rot" : t <= 30 ? "orange" : t <= 90 ? "gelb" : ""; }

export async function exportIcs(app) {
  if (!app.exportHost) throw new Error("Kein Exportordner freigegeben (Einrichten → Exportordner).");
  const text = ics(app.fristen, { vorlauf: app.einstellungen?.erinnerungen?.vorlaufTage ?? [90, 30, 7] });
  await app.exportHost.writeText("Fristen.ics", text);
  await log(app.host, "app", "export.ics", "Exportordner/Fristen.ics", `${app.fristen.filter((f) => f.datum).length} Termine`);
  return text;
}

export async function render(app) {
  const liste = app.fristen.filter((f) => !filter.art || f.art === filter.art);
  const perm = "Notification" in window ? Notification.permission : "nicht unterstützt";
  const vorlauf = (app.einstellungen?.erinnerungen?.vorlaufTage ?? [90, 30, 7]).join("/");
  return [
    el("h1", {}, "Fristen"),
    el("div", { className: "row" },
      button("Fristen.ics exportieren", async () => { await exportIcs(app); meldung("Fristen.ics im Exportordner gespeichert. Im Kalender (Outlook, iPhone) importieren. Wird künftig automatisch aktualisiert (Einstellungen → Export).", "ok"); }),
      perm === "default" ? button("Benachrichtigungen erlauben", async () => { await Notification.requestPermission(); erinnern(); route(); }, { sec: true }) : null,
      el("label", {}, "Art ", el("select", { onchange: (e) => { filter.art = e.target.value; route(); } },
        el("option", { value: "" }, "alle"), ...Object.entries(ART).map(([v, t]) => el("option", { value: v, selected: v === filter.art }, t))))),
    el("p", { className: "muted" }, `Erinnerung ${vorlauf} Tage vorher, solange die App offen ist (Benachrichtigungen: ${perm}). Zuverlässiger über Fristen.ics im Kalender.`),
    liste.length ? el("table", { className: "stack fristen" },
      el("thead", {}, el("tr", {}, ...["Datum", "Tage", "Art", "Was", "Grundlage"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...liste.map((f) => el("tr", { className: "frist-" + klasse(f.tage), title: [f.termin ? `Eintreffend beim Versicherer bis ${datum(f.datum)}, wirksam auf ${datum(f.termin)}` : null, ...(f.hinweise ?? [])].filter(Boolean).join("\n") },
        el("td", { className: "dat" }, f.datum ? datum(f.datum) : "–"),
        el("td", { className: "tage" }, f.tage == null ? "?" : f.tage < 0 ? "vorbei" : String(f.tage)),
        el("td", {}, ART[f.art] ?? f.art),
        el("td", {}, f.policeId ? el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); zurPolice(f.policeId); } }, f.titel) : f.titel,
          f.betrag ? el("span", { className: "klein" }, " · " + chf(f.betrag)) : null,
          f.termin && !String(f.titel).includes(datum(f.termin)) ? el("span", { className: "klein" }, ` · wirksam ${datum(f.termin)}`) : null),
        el("td", { className: "klein" }, f.grundlage ?? "", f.sicherheit === "unsicher" ? el("span", { className: "warn" }, " · unsicher") : null)))))
      : el("p", { className: "muted" }, "Keine Fristen."),
  ];
}
