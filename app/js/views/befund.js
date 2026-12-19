// Befunde anzeigen, zur Quelle springen, quittieren (M3, M5, M6).
import { el, button, dialog, meldung } from "../util/dom.js";
import { readJson, writeJson } from "../data/store.js";
import { heuteIso, datum } from "../util/format.js";
import { app, route, befundeAktualisieren } from "../main.js";
import { kurzname } from "../util/versicherer.js";

export const STUFE_TEXT = { rot: "Lücke/Pflicht", orange: "Doppelt/Sparpotenzial", gelb: "Unsicher/prüfen", blau: "Info" };

export function zurPolice(id) { sessionStorage.setItem("vc-police", id); location.hash = "#policen"; window.dispatchEvent(new HashChangeEvent("hashchange")); }
export function zumRisiko(id) { sessionStorage.setItem("vc-risiko", id); location.hash = "#matrix"; window.dispatchEvent(new HashChangeEvent("hashchange")); }

const STANDARD_BEGRUENDUNG = "bewusst so";

/** Quittierung für einen oder mehrere Befunde setzen. Basis sind die aktuell berechneten Befunde, nicht ein evtl. veralteter Dateistand. */
async function setzeQuittierung(fps, wert) {
  fps = [].concat(fps);
  await befundeAktualisieren();
  const datei = await readJson(app.host, "_system/befunde.json", null) ?? { schemaVersion: 1, befunde: app.befunde };
  const treffer = datei.befunde.filter((x) => fps.includes(x.fingerabdruck));
  if (!treffer.length) throw new Error("Befund nicht mehr vorhanden – die Daten haben sich geändert. Seite neu laden.");
  for (const b of treffer) b.quittiert = wert;
  await writeJson(app.host, "_system/befunde.json", datei, { wer: "hand", aktion: wert ? "befund.quittiert" : "befund.geoeffnet", details: `${treffer.map((b) => b.regel).join(", ")}${wert ? ": " + wert.begruendung : ""}` });
  await befundeAktualisieren();
  await route();
  if (wert) meldung(`${treffer.length} Befund(e) quittiert.`, "ok");
}

async function frageBegruendung(titel, text) {
  const w = await dialog({ titel, text, ok: "Quittieren", felder: [{ key: "begruendung", label: `Begründung (leer = «${STANDARD_BEGRUENDUNG}»)`, typ: "textarea" }] });
  if (!w) return null;
  return { am: heuteIso(), begruendung: (w.begruendung ?? "").trim() || STANDARD_BEGRUENDUNG };
}

export function befundEintrag(b) {
  const risikoName = b.bezug?.risiko ? app.katalog.risiken.find((r) => r.id === b.bezug.risiko)?.name ?? b.bezug.risiko : null;
  const police = b.bezug?.policeId ? app.policen.find((p) => p.id === b.bezug.policeId) : null;
  const links = [];
  if (police) links.push(el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); zurPolice(police.id); } }, `Police ${kurzname(police.versicherer) ?? police.id}`));
  for (const id of b.bezug?.policen ?? []) { const p = app.policen.find((x) => x.id === id); if (p) links.push(el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); zurPolice(id); } }, kurzname(p.versicherer) ?? id)); }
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
          const wert = await frageBegruendung("Befund quittieren", b.titel);
          if (wert) await setzeQuittierung(b.fingerabdruck, wert);
        }, { sec: true, klein: true }))));
}

export function befundListe(befunde, { leer = "Keine Befunde." } = {}) {
  const offen = befunde.filter((b) => !b.quittiert), quittiert = befunde.filter((b) => b.quittiert);
  const alle = offen.length > 1 ? el("div", { className: "row" }, button(`Alle ${offen.length} offenen quittieren`, async () => {
    const wert = await frageBegruendung(`${offen.length} Befunde quittieren`, "Alle offenen Befunde werden als «bewusst so» markiert. Einzeln wieder öffnen ist jederzeit möglich.");
    if (wert) await setzeQuittierung(offen.map((b) => b.fingerabdruck), wert);
  }, { sec: true, klein: true })) : null;
  return el("div", {}, alle,
    offen.length ? el("ul", { className: "befunde" }, ...offen.map(befundEintrag)) : el("p", { className: "muted" }, leer),
    quittiert.length ? el("details", {}, el("summary", {}, `${quittiert.length} quittiert`), el("ul", { className: "befunde" }, ...quittiert.map(befundEintrag))) : null);
}

export function ampel(befunde) {
  const offen = befunde.filter((b) => !b.quittiert);
  return el("div", { className: "ampelzeile" }, ...["rot", "orange", "gelb", "blau"].map((s) =>
    el("a", { href: "#luecken", className: `ampelkachel stufe-${s}` }, el("strong", {}, String(offen.filter((b) => b.stufe === s).length)), el("span", {}, STUFE_TEXT[s]))));
}
