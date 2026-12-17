// M14: Vorschau vor dem Kopieren in den Chat – Schwärzung anwenden, Treffer zeigen, erst dann in die Zwischenablage.
import { el } from "./dom.js";
import { redact } from "./redact.js";

const ART = { ahv: "AHV-Nr.", iban: "IBAN", karten: "Kartennummern", geburtsdaten: "Geburtsdaten", eigene: "eigene Muster" };

/** Zeigt den (geschwärzten) Text; true, wenn kopiert. */
export function kopiereMitVorschau(text, { titel = "Vorschau vor dem Kopieren", schwaerzung } = {}) {
  const { text: t, treffer } = redact(text, schwaerzung);
  const anz = Object.entries(treffer).map(([k, n]) => `${n} × ${ART[k] ?? k}`).join(", ");
  return new Promise((resolve) => {
    const ta = el("textarea", { rows: 14, readOnly: true, value: t, className: "vorschau" });
    const d = el("dialog", { className: "dlg breit" });
    const fertig = (w) => { d.close(); d.remove(); resolve(w); };
    d.append(el("h2", {}, titel),
      el("p", { className: "muted" }, anz ? `Geschwärzt: ${anz}. ` : "Keine zu schwärzenden Angaben gefunden. ", "So wird der Text in die Zwischenablage kopiert. Weitere Muster unter Einstellungen → Schwärzung."),
      ta,
      el("div", { className: "row" },
        el("button", { type: "button", onclick: async () => { await navigator.clipboard.writeText(t); fertig(true); } }, "Kopieren"),
        el("button", { type: "button", className: "sec", onclick: () => fertig(false) }, "Abbrechen")));
    d.addEventListener("cancel", (e) => { e.preventDefault(); fertig(false); });
    document.body.append(d); d.showModal();
  });
}

/** Datei herunterladen (Blob-Link), z. B. Jahresauszug oder Brief. */
export function herunterladen(inhalt, name, typ) {
  const url = URL.createObjectURL(new Blob([inhalt], { type: typ }));
  const a = el("a", { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
