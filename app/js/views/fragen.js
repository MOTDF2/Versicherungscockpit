// M7 Fragen: lokale Volltextsuche (BM25) über policen/*/texte/, Frage für den Claude-Chat kopieren.
import { el, button, meldung } from "../util/dom.js";
import { suche, markiere } from "../util/search.js";
import { ladeIndex } from "../data/texte.js";
import { auftragFrage } from "../data/fall.js";
import { route } from "../main.js";
import { kopiereMitVorschau } from "../util/kopieren.js";

const zustand = { frage: "", entwurf: null, treffer: [], gewaehlt: new Set(), cache: null, schluessel: "" };

/** Alt+N: Suche leeren für eine neue Frage. */
export function neueFrage() { Object.assign(zustand, { frage: "", entwurf: null, treffer: [], gewaehlt: new Set() }); }

async function index(app, neu = false) {
  const schluessel = app.policen.map((p) => `${p.id}:${p.geaendert ?? ""}`).join("|");
  if (neu || !zustand.cache || zustand.schluessel !== schluessel) {
    zustand.cache = await ladeIndex(app.host, app.policen);
    zustand.schluessel = schluessel;
  }
  return zustand.cache;
}

/** PDF zum Text finden (gleicher Dateiname ohne Endung) und mit Seitenangabe öffnen. */
async function oeffnePdf(app, t) {
  const p = app.policen.find((x) => x.id === t.policeId);
  const dok = (p?.dokumente ?? []).find((d) => d.datei.replace(/\.pdf$/i, "") === t.dokument);
  const pfad = `${t.ordner}/dokumente/${dok?.datei ?? t.dokument + ".pdf"}`;
  if (!(await app.host.exists(pfad))) return meldung(`PDF nicht gefunden: ${pfad}`, "rot");
  window.open(`${await app.host.blobUrl(pfad)}#page=${t.seite}`, "_blank", "noopener");
}

function trefferEintrag(app, t, i) {
  const cb = el("input", { type: "checkbox", checked: zustand.gewaehlt.has(i), onchange: (e) => (e.target.checked ? zustand.gewaehlt.add(i) : zustand.gewaehlt.delete(i)) });
  const text = el("p", { className: "auszug" }, ...markiere(t.auszug, zustand.frage).map((x) => (x.treffer ? el("mark", {}, x.text) : x.text)));
  return el("li", { className: "treffer" },
    el("label", { className: "mitsenden", title: "Als Fundstellen-Hinweis mitsenden" }, cb),
    el("div", {},
      el("strong", {}, `${t.versicherer} · ${t.dokument} · S. ${t.seite}`), t.archiv ? el("span", { className: "muted" }, " (archiviert)") : null,
      text,
      el("div", { className: "row" }, button("PDF öffnen", () => oeffnePdf(app, t), { sec: true, klein: true }))));
}

export async function render(app) {
  const idx = await index(app);
  const eingabe = el("input", { type: "search", id: "frage", placeholder: "z. B. Kind beschädigt Handy eines Kollegen – wer zahlt?", value: zustand.entwurf ?? zustand.frage, oninput: (e) => { zustand.entwurf = e.target.value; } });
  const suchen = () => {
    zustand.frage = eingabe.value.trim(); zustand.entwurf = null;
    zustand.treffer = suche(idx.index, zustand.frage, { max: 15 });
    zustand.gewaehlt = new Set(zustand.treffer.slice(0, 5).map((_, i) => i));
    route();
  };
  eingabe.addEventListener("keydown", (e) => { if (e.key === "Enter") suchen(); });

  const kopieren = button("Frage für Claude kopieren", async (b) => {
    const f = eingabe.value.trim();
    if (!f) return meldung("Bitte zuerst eine Frage eingeben.", "rot");
    const gew = zustand.frage === f ? zustand.treffer.filter((_, i) => zustand.gewaehlt.has(i)) : [];
    const text = auftragFrage(f, gew, { datenordner: app.host?.name ?? "Versicherungen", schwaerzung: app.einstellungen?.schwaerzung });
    if (!(await kopiereMitVorschau(text, { schwaerzung: app.einstellungen?.schwaerzung }))) return;
    b.textContent = "Kopiert";
    meldung(`Frage mit ${gew.length} Fundstellen-Hinweis(en) kopiert. Im Claude-Chat mit Zugriff auf den Datenordner einfügen.`, "ok");
  });

  return [
    el("h1", {}, "Fragen"),
    el("p", { className: "muted" }, "Die Suche läuft lokal über die extrahierten Texte. Beantwortet wird die Frage im Claude-Chat (Skill versicherungs-check); die Treffer gehen als Fundstellen-Hinweise mit, geschwärzt. Tasten: Ctrl+K Suche, Alt+N neue Frage."),
    el("div", { className: "row suche" }, eingabe, button("Suchen", suchen), kopieren),
    el("p", { className: "muted" }, `${idx.dokumente} Dokument(e), ${idx.seiten} Seite(n) durchsuchbar. `,
      button("Index neu aufbauen", async () => { await index(app, true); route(); }, { sec: true, klein: true })),
    idx.seiten ? null : el("div", { className: "box" }, "Noch keine Texte vorhanden. Texte entstehen beim Einlesen im Eingang (Skill legt sie unter policen/<id>/texte/ ab)."),
    zustand.frage
      ? (zustand.treffer.length
        ? el("ul", { className: "treffer-liste" }, ...zustand.treffer.map((t, i) => trefferEintrag(app, t, i)))
        : el("p", { className: "muted" }, "Keine Treffer. Die Frage kann trotzdem kopiert werden; Claude sucht dann selbst in allen Unterlagen."))
      : null,
  ];
}
