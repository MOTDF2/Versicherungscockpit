// M2 Eingang: PDFs und Fotos prüfen, Text lokal auslesen, Auftrag für den Claude-Chat kopieren.
import { el, button, meldung, dialog } from "../util/dom.js";
import { pruefeEingang, auftragEinlesen } from "../data/eingang.js";
import { inPapierkorb } from "../data/store.js";
import { extrahiere, mitSeitenmarken } from "../pdf/extract.js";
import { datenNeuLaden, route } from "../main.js";
import { kopiereMitVorschau } from "../util/kopieren.js";
import { belegAusEingang } from "../data/belege.js";
import { istOffen } from "../data/fall.js";
import { mimeTyp } from "../util/datei.js";

const STATUS = { neu: "neu", scan: "Scan", duplikat: "Duplikat", foto: "Foto", heic: "Foto (HEIC)", "kein-pdf": "nicht lesbar", fehler: "Fehler" };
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
    el("p", { className: "lead" }, "Neue PDFs oder Fotos (JPG, PNG) im Explorer in den Ordner ", el("code", {}, "_eingang"), " legen. Bei PDFs liest die App den Text lokal aus und schwärzt AHV-Nr., IBAN und Kartennummern. Erkennen und Zuordnen macht Claude im Chat mit dem Skill."),
    el("div", { className: "row" }, button("Jetzt prüfen", async () => { letzte = null; await datenNeuLaden(); await pruefen(app); route(); })),
  ];
  if (eintraege.length) {
    out.push(el("div", { className: "scroll" }, el("table", { className: "stack" },
      el("thead", {}, el("tr", {}, ...["Datei", "Status", "Seiten", "Details", ""].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...eintraege.map((e) => el("tr", {},
        el("td", {}, e.datei),
        el("td", { className: "st st-" + e.status }, STATUS[e.status] ?? e.status),
        el("td", {}, e.seiten ? String(e.seiten) : "–"),
        el("td", { className: "muted" },
          e.status === "duplikat" ? `gleich wie ${e.duplikatVon}` :
          e.status === "scan" ? "kaum Text – Claude liest das PDF direkt, Werte besonders prüfen" :
          e.status === "foto" ? "Claude liest das Bild direkt, ungeschwärzt; Werte besonders prüfen" :
          e.status === "heic" ? "HEIC wird nicht unterstützt – als JPG speichern (iPhone: Einstellungen → Kamera → Formate → Maximale Kompatibilität)" :
          e.status === "fehler" ? e.fehler :
          e.status === "kein-pdf" ? "wird ignoriert" :
          Object.keys(e.geschwaerzt ?? {}).length ? "geschwärzt: " + Object.entries(e.geschwaerzt).map(([k, v]) => `${k} ${v}×`).join(", ") : "Text ausgelesen"),
        el("td", {}, ["neu", "scan", "foto"].includes(e.status) ? el("div", { className: "row" },
          button("ansehen", async () => window.open(await app.host.blobUrl(`_eingang/${e.datei}`, mimeTyp(e.datei)), "_blank", "noopener"), { sec: true, klein: true }),
          button("zu Fall legen", () => zuFall(app, e), { sec: true, klein: true })) : e.status === "duplikat" ? button("in Papierkorb", async () => {
          const ok = await dialog({ titel: "Duplikat entfernen?", text: `«${e.datei}» wird nach _papierkorb/ im Datenordner verschoben (nicht endgültig gelöscht).`, ok: "Verschieben" });
          if (!ok) return;
          await inPapierkorb(app.host, `_eingang/${e.datei}`, "hand");
          letzte = null; await datenNeuLaden(); route();
        }, { sec: true, klein: true }) : null)))))));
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

async function zuFall(app, e) {
  const offene = app.faelle.filter(istOffen);
  if (!offene.length) return meldung("Kein offener Schadenfall. Zuerst unter «Fälle» erfassen.", "rot");
  const w = await dialog({ titel: "Als Beleg zu einem Fall legen", text: `«${e.datei}» wird nach faelle/<Fall>/belege/ verschoben.`, ok: "Verschieben", felder: [
    { key: "id", label: "Fall", typ: "auswahl", wert: offene[0].id, optionen: offene.map((f) => [f.id, f.titel]) },
    { key: "beschreibung", label: "Beschreibung (z. B. Schaden am Rahmen, Kaufquittung)", typ: "text" }] });
  if (!w) return;
  const fall = offene.find((f) => f.id === w.id);
  await belegAusEingang(app.host, fall, e.datei, w.beschreibung);
  letzte = null; await datenNeuLaden(); await route(); meldung(`Beleg zum Fall «${fall.titel}» gelegt.`, "ok");
}

/** Nach einem Fokuswechsel neu prüfen. */
export function zuruecksetzen() { letzte = null; }
