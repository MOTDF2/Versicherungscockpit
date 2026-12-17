// Befunde anzeigen, zur Quelle springen, quittieren (M3, M5, M6).
import { el, button, dialog, meldung } from "../util/dom.js";
import { readJson, writeJson } from "../data/store.js";
import { heuteIso, datum } from "../util/format.js";
import { app, route, befundeAktualisieren } from "../main.js";

export const STUFE_TEXT = { rot: "Lücke/Pflicht", orange: "Doppelt/Sparpotenzial", gelb: "Unsicher/prüfen", blau: "Info" };

export function zurPolice(id) { sessionStorage.setItem("vc-police", id); location.hash = "#policen"; window.dispatchEvent(new HashChangeEvent("hashchange")); }
export function zumRisiko(id) { sessionStorage.setItem("vc-risiko", id); location.hash = "#matrix"; window.dispatchEvent(new HashChangeEvent("hashchange")); }

async function setzeQuittierung(fp, wert) {
  const datei = await readJson(app.host, "_system/befunde.json");
  const b = datei.befunde.find((x) => x.fingerabdruck === fp);
  if (!b) throw new Error("Befund nicht mehr vorhanden – Daten haben sich geändert.");
  b.quittiert = wert;
  await writeJson(app.host, "_system/befunde.json", datei, { wer: "hand", aktion: wert ? "befund.quittiert" : "befund.geoeffnet", details: `${b.regel}${wert ? ": " + wert.begruendung : ""}` });
  await befundeAktualisieren();
  await route();
}

export function befundEintrag(b) {
  const risikoName = b.bezug?.risiko ? app.katalog.risiken.find((r) => r.id === b.bezug.risiko)?.name ?? b.bezug.risiko : null;
  const police = b.bezug?.policeId ? app.policen.find((p) => p.id === b.bezug.policeId) : null;
  const links = [];
  if (police) links.push(el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); zurPolice(police.id); } }, `Police ${police.versicherer?.name ?? police.id}`));
  for (const id of b.bezug?.policen ?? []) { const p = app.policen.find((x) => x.id === id); if (p) links.push(el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); zurPolice(id); } }, p.versicherer?.name ?? id)); }
  if (risikoName) links.push(el("a", { href: "#matrix", onclick: (e) => { e.preventDefault(); zumRisiko(b.bezug.risiko); } }, `Matrix: ${risikoName}`));
  if (b.quelle?.url && /^https:\/\//.test(b.quelle.url)) links.push(el("a", { href: b.quelle.url, target: "_blank", rel: "noopener noreferrer" }, `Quelle: ${b.quelle.titel ?? "Link"}`));
  else if (b.quelle?.titel) links.push(el("span", { className: "muted" }, `Quelle: ${b.quelle.titel}`));
  else if (b.quelle?.dokument) links.push(el("span", { className: "muted" }, `Fundstelle: ${b.quelle.dokument}${b.quelle.seite ? ", S. " + b.quelle.seite : ""}`));

  return el("li", { className: `befund stufe-${b.stufe}${b.quittiert ? " quittiert" : ""}` },
    el("span", { className: "ampel", title: STUFE_TEXT[b.stufe] }),
    el("div", {},
      el("strong", {}, b.titel), b.verifizieren ? el("span", { className: "muted" }, " (Regel vor Nutzung prüfen)") : null,
      el("p", {}, b.text),
      links.length ? el("p", { className: "links" }, ...links.flatMap((l, i) => (i ? [" · ", l] : [l]))) : null,
      b.quittiert ? el("p", { className: "muted" }, `Quittiert am ${datum(b.quittiert.am)}: ${b.quittiert.begruendung}`) : null,
      el("div", { className: "row" }, b.quittiert
        ? button("wieder öffnen", () => setzeQuittierung(b.fingerabdruck, null), { sec: true, klein: true })
        : button("quittieren («bewusst so»)", async () => {
          const w = await dialog({ titel: "Befund quittieren", text: b.titel, ok: "Quittieren", felder: [{ key: "begruendung", label: "Begründung", typ: "textarea" }] });
          if (!w) return;
          if (!w.begruendung) return meldung("Bitte eine Begründung angeben.", "rot");
          await setzeQuittierung(b.fingerabdruck, { am: heuteIso(), begruendung: w.begruendung });
        }, { sec: true, klein: true }))));
}

export function befundListe(befunde, { leer = "Keine Befunde." } = {}) {
  const offen = befunde.filter((b) => !b.quittiert), quittiert = befunde.filter((b) => b.quittiert);
  return el("div", {},
    offen.length ? el("ul", { className: "befunde" }, ...offen.map(befundEintrag)) : el("p", { className: "muted" }, leer),
    quittiert.length ? el("details", {}, el("summary", {}, `${quittiert.length} quittiert`), el("ul", { className: "befunde" }, ...quittiert.map(befundEintrag))) : null);
}

export function ampel(befunde) {
  const offen = befunde.filter((b) => !b.quittiert);
  return el("div", { className: "ampelzeile" }, ...["rot", "orange", "gelb", "blau"].map((s) =>
    el("a", { href: "#luecken", className: `ampelkachel stufe-${s}` }, el("strong", {}, String(offen.filter((b) => b.stufe === s).length)), el("span", {}, STUFE_TEXT[s]))));
}
