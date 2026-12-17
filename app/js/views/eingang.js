// M2 Eingang: PDFs prüfen, Text lokal auslesen, Auftrag für den Claude-Chat kopieren.
import { el, button, meldung, dialog } from "../util/dom.js";
import { pruefeEingang, auftragEinlesen } from "../data/eingang.js";
import { inPapierkorb } from "../data/store.js";
import { extrahiere, mitSeitenmarken } from "../pdf/extract.js";
import { datenNeuLaden, route } from "../main.js";
import { kopiereMitVorschau } from "../util/kopieren.js";

const STATUS = { neu: "neu", scan: "Scan", duplikat: "Duplikat", "kein-pdf": "kein PDF", fehler: "Fehler" };
let letzte = null;

export async function pruefen(app) {
  letzte = await pruefeEingang(app.host, { policen: app.policen, extrahiere, mitSeitenmarken, schwaerzung: app.einstellungen?.schwaerzung });
  return letzte;
}

export async function render(app) {
  if (!letzte) {
    try { await pruefen(app); } catch (e) { meldung("Prüfen fehlgeschlagen: " + e.message, "rot"); letzte = []; }
  }
  const eintraege = letzte;
  const auftrag = auftragEinlesen(eintraege, { datenordner: app.host.name, schwaerzung: app.einstellungen?.schwaerzung });
  const out = [
    el("h1", {}, eintraege.length ? `${eintraege.length} Datei(en) im Eingang` : "Eingang ist leer"),
    el("p", { className: "lead" }, "Neue PDFs im Explorer in den Ordner ", el("code", {}, "_eingang"), " legen. Die App liest den Text lokal aus und schwärzt AHV-Nr., IBAN und Kartennummern. Erkennen und Zuordnen macht Claude im Chat mit dem Skill."),
    el("div", { className: "row" }, button("Jetzt prüfen", async () => { letzte = null; await datenNeuLaden(); await pruefen(app); route(); })),
  ];
  if (eintraege.length) {
    out.push(el("table", { className: "stack" },
      el("thead", {}, el("tr", {}, ...["Datei", "Status", "Seiten", "Details", ""].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...eintraege.map((e) => el("tr", {},
        el("td", {}, e.datei),
        el("td", { className: "st st-" + e.status }, STATUS[e.status] ?? e.status),
        el("td", {}, e.seiten ? String(e.seiten) : "–"),
        el("td", { className: "muted" },
          e.status === "duplikat" ? `gleich wie ${e.duplikatVon}` :
          e.status === "scan" ? "kaum Text – Claude liest das PDF direkt, Werte besonders prüfen" :
          e.status === "fehler" ? e.fehler :
          e.status === "kein-pdf" ? "wird ignoriert" :
          Object.keys(e.geschwaerzt ?? {}).length ? "geschwärzt: " + Object.entries(e.geschwaerzt).map(([k, v]) => `${k} ${v}×`).join(", ") : "Text ausgelesen"),
        el("td", {}, e.status === "duplikat" ? button("in Papierkorb", async () => {
          const ok = await dialog({ titel: "Duplikat entfernen?", text: `«${e.datei}» wird nach _papierkorb/ im Datenordner verschoben (nicht endgültig gelöscht).`, ok: "Verschieben" });
          if (!ok) return;
          await inPapierkorb(app.host, `_eingang/${e.datei}`, "hand");
          letzte = null; await datenNeuLaden(); route();
        }, { sec: true, klein: true }) : null))))));
  }
  if (auftrag) {
    const pre = el("pre", {}, auftrag);
    out.push(el("h2", {}, "Auftrag für den Claude-Chat"),
      el("p", {}, "Kopieren und im Claude-Chat (Ordnerfreigabe nur Datenordner, Skill «versicherungs-check») einfügen. Danach die Vorschläge hier unter «Policen» bestätigen."),
      el("div", { className: "row" }, button("Auftrag kopieren", async (b) => { if (await kopiereMitVorschau(auftrag, { schwaerzung: app.einstellungen?.schwaerzung })) b.textContent = "Kopiert"; })),
      el("details", {}, el("summary", {}, "Das wird kopiert"), pre));
  }
  return out;
}

/** Nach einem Fokuswechsel neu prüfen. */
export function zuruecksetzen() { letzte = null; }
