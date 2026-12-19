// M6 Lücken und Profil: Befunde, Profil-Assistent, Lebensereignis-Check.
import { el, button, meldung } from "../util/dom.js";
import { writeJson } from "../data/store.js";
import { heuteIso } from "../util/format.js";
import { PROFIL_STANDARD } from "../data/ordner.js";
import { datenNeuLaden, route, spartenName } from "../main.js";
import { befundListe, zurPolice } from "./befund.js";
import { kurzname } from "../util/versicherer.js";
import { bereicheDesBefunds } from "../data/lebensbereiche.js";

let ereignis = "";

const zahl = (id) => { const v = document.getElementById(id)?.value.trim(); return v === "" || v == null ? null : Number(v); };
const text = (id) => document.getElementById(id)?.value.trim() ?? "";
const janein = (id) => { const v = document.getElementById(id)?.value; return v === "ja" ? true : v === "nein" ? false : null; };
const liste = (id) => text(id).split(",").map((s) => s.trim()).filter(Boolean);

function feld(label, input) { return el("label", { className: "feld" }, label, input); }
function inputZahl(id, wert, min = 0) { return el("input", { type: "number", id, min, step: 1, value: wert ?? "" }); }
function inputText(id, wert, ph = "") { return el("input", { type: "text", id, value: wert ?? "", placeholder: ph }); }
function auswahl(id, wert, optionen) { return el("select", { id }, ...optionen.map(([v, t]) => el("option", { value: v, selected: String(v) === String(wert ?? "") }, t))); }
const JN = (w) => (w === true ? "ja" : w === false ? "nein" : "");
const JN_OPT = [["", "unbekannt"], ["ja", "ja"], ["nein", "nein"]];

function personenEditor(personen) {
  const tbody = el("tbody");
  const zeile = (p = {}) => {
    const tr = el("tr", { className: "person" },
      el("td", {}, el("input", { type: "text", className: "p-name", value: p.name ?? "", "aria-label": "Name oder Bezeichnung" })),
      el("td", {}, el("select", { className: "p-rolle", "aria-label": "Rolle" }, ...[["ich", "ich"], ["partner", "Partner/in"], ["kind", "Kind"]].map(([v, t]) => el("option", { value: v, selected: v === p.rolle }, t)))),
      el("td", {}, el("input", { type: "number", className: "p-jahr", min: 1900, max: 2100, value: p.geburtsjahr ?? "", "aria-label": "Geburtsjahr" })),
      el("td", {}, el("button", { type: "button", className: "sec klein", onclick: () => tr.remove() }, "entfernen")));
    tbody.append(tr);
  };
  (personen.length ? personen : [{ rolle: "ich" }]).forEach(zeile);
  return el("div", {},
    el("table", { className: "personen" }, el("thead", {}, el("tr", {}, ...["Name/Bezeichnung", "Rolle", "Geburtsjahr", ""].map((h) => el("th", {}, h)))), tbody),
    el("button", { type: "button", className: "sec klein", onclick: () => zeile({ rolle: "kind" }) }, "Person hinzufügen"));
}

function profilFormular(app) {
  const p = { ...PROFIL_STANDARD, ...(app.profil ?? {}) };
  const w = p.wohnen ?? {}, e = p.erwerb ?? {}, m = p.mobilitaet ?? {}, r = p.reisen ?? {}, b = p.besonderes ?? {};
  const form = el("form", { className: "profil", onsubmit: (ev) => ev.preventDefault() },
    el("fieldset", {}, el("legend", {}, "Haushalt"), personenEditor(p.haushalt?.personen ?? [])),
    el("fieldset", {}, el("legend", {}, "Wohnen"),
      feld("Wohnform", auswahl("w-art", w.art, [["", "–"], ["miete", "Miete"], ["eigentum", "Eigentum"]])),
      feld("Kanton", inputText("w-kanton", w.kanton, "z. B. ZH")),
      feld("Neuwert Hausrat geschätzt (CHF)", inputZahl("w-neuwert", w.hausratNeuwertChf)),
      el("p", { className: "muted" }, el("a", { href: "#rechner" }, "Neuwert mit dem Hausrat-Rechner schätzen"))),
    el("fieldset", {}, el("legend", {}, "Erwerb"),
      feld("Status", auswahl("e-status", e.status, [["", "–"], ["angestellt", "angestellt"], ["selbstaendig", "selbständig"], ["ohne", "ohne Erwerb"], ["pensioniert", "pensioniert"]])),
      feld("UVG-Nichtberufsunfall über Arbeitgeber (ab 8 Std./Woche)", auswahl("e-uvg", JN(e.uvgNichtberufsunfall), JN_OPT)),
      feld("Kollektives Krankentaggeld über Arbeitgeber", auswahl("e-ktg", JN(e.kollektivTaggeld), JN_OPT))),
    el("fieldset", {}, el("legend", {}, "Mobilität"),
      feld("Autos", inputZahl("m-autos", m.autos)), feld("Motorräder", inputZahl("m-motorraeder", m.motorraeder)),
      feld("Velos", inputZahl("m-velos", m.velos)), feld("E-Bikes", inputZahl("m-ebikes", m.eBikes)),
      feld("Fremde Fahrzeuge lenken (Mobility, Auto von Bekannten)", auswahl("m-fremd", JN(m.fremdeFahrzeugeLenken), JN_OPT))),
    el("fieldset", {}, el("legend", {}, "Reisen"),
      feld("Reisen pro Jahr", inputZahl("r-anzahl", r.proJahr)),
      feld("Auch ausserhalb Europas", auswahl("r-welt", JN(r.ausserhalbEuropa), JN_OPT))),
    el("fieldset", {}, el("legend", {}, "Besonderes"),
      feld("Haustiere (mit Komma trennen)", inputText("b-tiere", (b.haustiere ?? []).join(", "), "z. B. Hund")),
      feld("Wertsachen total (CHF)", inputZahl("b-wert", b.wertsachenChf)),
      feld("Hobbys (mit Komma trennen)", inputText("b-hobbys", (b.hobbys ?? []).join(", "))),
      feld("Online-Einkäufe", auswahl("b-online", b.onlineEinkaeufe, [["", "–"], ["selten", "selten"], ["gelegentlich", "gelegentlich"], ["haeufig", "häufig"]]))),
    el("div", { className: "row" }, button("Profil speichern", async () => {
      const personen = [...document.querySelectorAll("tr.person")].map((tr) => ({
        name: tr.querySelector(".p-name").value.trim(), rolle: tr.querySelector(".p-rolle").value,
        geburtsjahr: tr.querySelector(".p-jahr").value ? Number(tr.querySelector(".p-jahr").value) : null })).filter((x) => x.name || x.rolle);
      const neu = {
        ...p, schemaVersion: 1,
        haushalt: { personen },
        wohnen: { ...w, art: text("w-art") || null, kanton: text("w-kanton"), hausratNeuwertChf: zahl("w-neuwert") },
        erwerb: { ...e, status: text("e-status") || null, uvgNichtberufsunfall: janein("e-uvg"), kollektivTaggeld: janein("e-ktg") },
        mobilitaet: { autos: zahl("m-autos") ?? 0, motorraeder: zahl("m-motorraeder") ?? 0, velos: zahl("m-velos") ?? 0, eBikes: zahl("m-ebikes") ?? 0, fremdeFahrzeugeLenken: janein("m-fremd") ?? false },
        reisen: { proJahr: zahl("r-anzahl") ?? 0, ausserhalbEuropa: janein("r-welt") ?? false },
        besonderes: { ...b, haustiere: liste("b-tiere"), wertsachenChf: zahl("b-wert"), hobbys: liste("b-hobbys"), onlineEinkaeufe: text("b-online") || null },
        geaendert: heuteIso(),
      };
      await writeJson(app.host, "_system/profil.json", neu, { wer: "hand", aktion: "profil.geaendert" });
      await datenNeuLaden(); await route(); meldung("Profil gespeichert, Befunde neu berechnet.", "ok");
    })));
  return form;
}

function lebensereignisCheck(app) {
  const ereignisse = app.katalog.lebensereignisse ?? [];
  const sel = el("select", { id: "ereignis", onchange: (e) => { ereignis = e.target.value; window.dispatchEvent(new HashChangeEvent("hashchange")); } },
    el("option", { value: "" }, "Ereignis wählen …"), ...ereignisse.map((x) => el("option", { value: x.id, selected: x.id === ereignis }, x.name)));
  const out = [el("label", {}, "Was ändert sich?", sel)];
  const e = ereignisse.find((x) => x.id === ereignis);
  if (e) {
    const aktiv = app.policen.filter((p) => p.status === "aktiv");
    out.push(el("ul", { className: "checkliste" }, ...e.punkte.map((pt) => {
      const betroffen = aktiv.filter((p) => (p.bausteine ?? []).some((b) => (pt.sparten ?? []).includes(b.sparte)));
      const befund = pt.regel ? app.befunde.find((b) => b.regel === pt.regel && !b.quittiert) : null;
      return el("li", {}, pt.text,
        pt.sparten?.length ? el("div", { className: "muted" }, betroffen.length ? "Betrifft: " : `Keine aktive Police (${pt.sparten.map(spartenName).join(", ")}) erfasst.`,
          ...betroffen.flatMap((p, i) => [i ? ", " : "", el("a", { href: "#policen", onclick: (ev) => { ev.preventDefault(); zurPolice(p.id); } }, `${kurzname(p.versicherer) ?? p.id}`)])) : null,
        befund ? el("div", { className: `hinweis stufe-${befund.stufe}` }, `Aktueller Befund: ${befund.titel}`) : null);
    })));
  }
  return out;
}

export async function render(app) {
  const profilLeer = !app.profil?.haushalt?.personen?.length;
  // Filter aus der Deckungs-Ampel im Cockpit (nur für diesen Aufruf)
  const bereichId = sessionStorage.getItem("vc-bereich"); sessionStorage.removeItem("vc-bereich");
  const bereich = bereichId ? app.katalog.lebensbereiche?.find((b) => b.id === bereichId) : null;
  const befunde = bereich ? app.befunde.filter((b) => bereicheDesBefunds(b, app.katalog, app.policen).includes(bereich.id)) : app.befunde;
  return [
    el("h1", {}, `${app.befunde.filter((b) => !b.quittiert && b.stufe === "rot").length} Lücken, ${app.befunde.filter((b) => !b.quittiert).length} offene Befunde`),
    profilLeer ? el("div", { className: "box" }, "Das Profil ist noch leer – Lücken lassen sich erst nach dem Ausfüllen unten zuverlässig erkennen.") : null,
    el("h2", {}, bereich ? `Befunde: ${bereich.name}` : "Befunde"),
    bereich ? el("p", {}, el("a", { href: "#luecken", onclick: (e) => { e.preventDefault(); route(); } }, "alle Befunde zeigen")) : null,
    befundListe(befunde, { leer: bereich ? "Keine offenen Befunde in diesem Bereich." : "Keine offenen Befunde." }),
    el("h2", { id: "profil" }, "Profil"),
    el("p", { className: "muted" }, "Grundlage für die Lückenanalyse. Bleibt im Datenordner (_system/profil.json). Unbekanntes leer lassen."),
    profilFormular(app),
    el("h2", {}, "Lebensereignis-Check"),
    ...lebensereignisCheck(app),
  ];
}
