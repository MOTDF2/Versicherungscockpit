// Start, Zustand, Routing (#cockpit, #policen …).
import { $, el } from "./util/dom.js";
import { fsaAvailable, gemerkterOrdner, berechtigung, createFsaHost } from "./host/fsa.js";
import { ladeStandard, kopiereStandard, ladeEigene, merge } from "./data/katalog.js";
import { istEingerichtet, ladePolicen, eingangDateien } from "./data/ordner.js";
import { readJson, writeJson, aufAenderung } from "./data/store.js";
import { dateiHinweise } from "./data/pruefung.js";
import { exportieren } from "./export/export.js";
import { kontext, auswerten, mitQuittierungen, befundeDatei, geaendert } from "./data/regeln.js";
import * as matrix from "./views/matrix.js";
import * as luecken from "./views/luecken.js";
import * as einrichten from "./views/einrichten.js";
import * as cockpit from "./views/cockpit.js";
import * as policen from "./views/policen.js";
import * as einstellungen from "./views/einstellungen.js";
import * as eingang from "./views/eingang.js";
import * as fragen from "./views/fragen.js";
import * as faelle from "./views/faelle.js";
import * as offerten from "./views/offerten.js";
import * as fristenView from "./views/fristen.js";
import * as praemien from "./views/praemien.js";
import * as jahrescheckView from "./views/jahrescheck.js";
import * as rechner from "./views/rechner.js";
import { avbChecks } from "./data/avb.js";
import { ladeOfferten } from "./data/offerten.js";
import { ladeFaelle, istOffen } from "./data/fall.js";
import { fristen, stufe } from "./data/fristen.js";

export const APP_VERSION = "0.11.0";

const VIEWS = [
  ["cockpit", "Cockpit", cockpit],
  ["policen", "Policen", policen],
  ["eingang", "Eingang", eingang],
  ["matrix", "Deckungsmatrix", matrix],
  ["luecken", "Lücken und Profil", luecken],
  ["fragen", "Fragen", fragen],
  ["faelle", "Fälle", faelle],
  ["offerten", "Offerten", offerten],
  ["fristen", "Fristen", fristenView],
  ["praemien", "Prämien", praemien],
  ["rechner", "Rechner", rechner],
  ["jahrescheck", "Jahrescheck", jahrescheckView],
  ["einstellungen", "Einstellungen", einstellungen],
  ["einrichten", "Einrichten", einrichten],
];

/** Gemeinsamer Zustand aller Ansichten. */
export const app = {
  host: null,           // freigegebener Datenordner
  exportHost: null,     // freigegebener Exportordner (optional)
  status: "start",      // start | kein-fsa | kein-ordner | freigabe-noetig | nicht-eingerichtet | bereit
  standard: null, katalog: null,
  policen: [], dateiHinweise: [], eingang: [], offerten: [], faelle: [], avb: [], fristen: [], profil: null, einstellungen: null, befunde: [], kontext: null,
  installPrompt: null,
};

const ladeJsonHttp = async (p) => { const r = await fetch(p, { cache: "no-cache" }); if (!r.ok) throw new Error(`Katalog ${p}: HTTP ${r.status}`); return r.json(); };

export function spartenName(id) { return app.katalog?.sparten.find((s) => s.id === id)?.name ?? id; }

/** Ordner-Freigabe prüfen und Daten laden. */
export async function laden() {
  // Vorschau-Artefakt (scripts/vorschau/): In-Memory-Ordner mit synthetischen Daten, nichts wird gespeichert.
  const v = globalThis.VC_VORSCHAU;
  if (v) { app.host = v.host; app.exportHost = v.exportHost; await datenNeuLaden(); app.status = "bereit"; return; }
  if (!fsaAvailable()) { app.status = "kein-fsa"; return; }
  const h = await gemerkterOrdner("daten");
  if (!h) { app.status = "kein-ordner"; return; }
  if ((await berechtigung(h)) !== "granted") { app.status = "freigabe-noetig"; app.pendingHandle = h; return; }
  app.host = createFsaHost(h);
  const eh = await gemerkterOrdner("export");
  app.exportHost = eh && (await berechtigung(eh)) === "granted" ? createFsaHost(eh) : null;
  app.exportPending = eh && !app.exportHost ? eh : null;
  if (!(await istEingerichtet(app.host))) { app.status = "nicht-eingerichtet"; return; }
  await datenNeuLaden();
  app.status = "bereit";
}

/** Alles neu lesen. Aufrufe laufen nacheinander (Fokus, Export und Speichern können zusammentreffen). */
let ladeKette = Promise.resolve();
export function datenNeuLaden(optionen) {
  const p = ladeKette.catch(() => {}).then(() => lesen(optionen));
  ladeKette = p;
  return p;
}

async function lesen({ ohneExport = false } = {}) {
  const h = app.host, fehler = [];
  const json = (pfad) => readJson(h, pfad, null).catch((e) => { fehler.push({ datei: pfad, text: e.message }); return null; });
  app.standard ??= await ladeStandard(ladeJsonHttp);
  await kopiereStandard(h, app.standard, APP_VERSION);
  app.katalog = merge(app.standard, await ladeEigene(h));
  const p = await ladePolicen(h);
  const a = await ladePolicen(h, "archiv");
  app.policen = [...p.policen, ...a.policen]; fehler.push(...p.fehler, ...a.fehler);
  app.eingang = await eingangDateien(h);
  app.profil = await json("_system/profil.json");
  app.einstellungen = await json("_system/einstellungen.json");
  const o = await ladeOfferten(h), fa = await ladeFaelle(h);
  app.offerten = o.offerten; app.faelle = fa.faelle; fehler.push(...o.fehler, ...fa.fehler);
  app.dateiHinweise = dateiHinweise({ policen: app.policen, offerten: app.offerten, fehler });
  app.avb = await avbChecks(h, app.policen).catch((e) => { console.warn("AVB-Check:", e); return []; });
  app.fristen = fristen({ policen: app.policen, offerten: app.offerten, faelle: app.faelle, katalog: app.katalog });
  await befundeAktualisieren();
  erinnern();
  if (!ohneExport) exportPlanen(2000); // Änderungen von aussen (Skill im Chat) beim nächsten Laden übernehmen
}

/** M12: automatischer Export 10 s nach einer Änderung (nur wenn Exportordner freigegeben und export.auto). */
let exportTimer = null;
export function exportPlanen(verzoegerung = 10000) {
  if (!app.exportHost || app.einstellungen?.export?.auto === false) return;
  clearTimeout(exportTimer);
  exportTimer = setTimeout(async () => {
    const vorher = app.exportFehler;
    try { await datenNeuLaden({ ohneExport: true }); const d = await exportieren(app); if (d.length) console.info("Export:", d.join(", ")); }
    catch (e) { console.warn("Export:", e); app.exportFehler = e.message; }
    if (vorher !== app.exportFehler && $("#view").dataset.view === "cockpit" && !gesperrt()) route();
  }, verzoegerung);
}
const OHNE_EXPORT = /^_system\/(befunde|index)\.json$|^_system\/katalog\//;
aufAenderung((pfad) => { if (!OHNE_EXPORT.test(pfad)) exportPlanen(); });

/** M11: Browser-Benachrichtigung je Frist und Stufe (90/30/7) einmal; nur solange die App offen ist. */
export function erinnern() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const vorlauf = app.einstellungen?.erinnerungen?.vorlaufTage ?? [90, 30, 7];
  const gesehen = JSON.parse(localStorage.getItem("vc-erinnert") ?? "{}");
  for (const f of app.fristen ?? []) {
    const s = stufe(f.tage, vorlauf);
    if (s == null || gesehen[f.id] === s) continue;
    gesehen[f.id] = s;
    new Notification(f.tage === 0 ? "Heute fällig" : `Noch ${f.tage} Tage`, { body: `${f.titel} – ${f.datum.split("-").reverse().join(".")}`, icon: "icons/icon-192.png", tag: f.id });
  }
  localStorage.setItem("vc-erinnert", JSON.stringify(gesehen));
}

/** Prüfregeln auswerten, Quittierungen übernehmen, befunde.json nur bei Änderung schreiben. */
export async function befundeAktualisieren() {
  const h = app.host;
  const alt = await readJson(h, "_system/befunde.json", null).catch(() => null);
  app.kontext = kontext({ policen: app.policen, profil: app.profil ?? {}, katalog: app.katalog });
  const neu = mitQuittierungen(auswerten(app.katalog, app.kontext, { avb: app.avb ?? [], policen: app.policen, praemienSchwelle: app.einstellungen?.befunde?.praemienSchwelleProzent ?? undefined }), alt);
  if (geaendert(alt, neu)) await writeJson(h, "_system/befunde.json", befundeDatei(neu), { aktion: "befunde.aktualisiert", details: `${neu.length} Befunde` });
  app.befunde = neu;
}

function renderNav(cur) {
  const offeneBef = (app.befunde ?? []).filter((b) => !b.quittiert);
  const zaehler = { luecken: offeneBef.filter((b) => b.stufe === "rot").length || "", policen: app.policen.filter((p) => p.status === "aktiv").length || "", eingang: app.eingang.length || "", faelle: app.faelle.filter(istOffen).length || "", fristen: (app.fristen ?? []).filter((f) => f.tage != null && f.tage >= 0 && f.tage <= 30).length || "", offerten: app.offerten.length || "" };
  $("#nav").replaceChildren(...VIEWS.map(([id, name, mod, etappe]) => {
    const a = el("a", { href: "#" + id, className: mod ? "" : "off", title: etappe ? `folgt in Etappe ${etappe}` : null }, el("span", {}, name), el("small", {}, String(zaehler[id] ?? (etappe ? "E" + etappe : ""))));
    if (id === cur) a.setAttribute("aria-current", "page");
    return el("li", {}, a);
  }));
}

/** Ungespeicherte Eingaben in der Ansicht oder ein offener Dialog: nicht neu zeichnen. */
let eingabeOffen = false;
const gesperrt = () => eingabeOffen || !!document.querySelector("dialog[open]");

/** Stand der Daten, um bei der Rückkehr ins Fenster nur bei Änderungen neu zu zeichnen. */
const stand = () => JSON.stringify([app.policen, app.offerten, app.faelle, app.profil, app.einstellungen, app.eingang, app.befunde, app.dateiHinweise]);

async function beiFokus() {
  if (app.status !== "bereit" || document.querySelector("dialog[open]")) return;
  const vorher = stand();
  eingang.zuruecksetzen();
  try { await datenNeuLaden(); } catch (e) { console.error(e); return; }
  const ansicht = $("#view").dataset.view;
  if (gesperrt()) { renderNav(ansicht); return; } // Eingaben bleiben stehen; Speichern mischt mit dem neuen Dateistand
  if (stand() !== vorher || ["eingang", "faelle"].includes(ansicht)) route();
}

/** Ctrl+K: Suche in den Unterlagen, Alt+N: neue Frage (SPEC 9). */
async function tastatur(e) {
  const k = e.key.toLowerCase();
  const sucheTaste = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && k === "k", neueFrage = e.altKey && !e.ctrlKey && !e.metaKey && k === "n";
  if (!(sucheTaste || neueFrage) || app.status !== "bereit" || document.querySelector("dialog[open]")) return;
  e.preventDefault();
  if (neueFrage) fragen.neueFrage();
  if (location.hash !== "#fragen") history.pushState(null, "", "#fragen");
  await route();
  const f = document.getElementById("frage"); f?.focus(); f?.select();
}

export async function route() {
  eingabeOffen = false;
  let id = location.hash.slice(1);
  if (app.status !== "bereit" && id !== "einrichten") id = "einrichten";
  if (!id) id = "cockpit";
  const v = VIEWS.find((x) => x[0] === id) ?? VIEWS[0];
  renderNav(v[0]);
  const main = $("#view");
  main.dataset.view = v[0];
  const kopf = el("div", { id: "meldung" });
  if (!v[2]) {
    main.replaceChildren(el("h1", {}, v[1]), el("p", { className: "lead muted" }, `Diese Ansicht folgt in Etappe ${v[3]}.`));
    return;
  }
  try { main.replaceChildren(kopf, ...(await v[2].render(app)).filter((x) => x != null && x !== false)); }
  catch (e) { console.error(e); main.replaceChildren(el("h1", {}, v[1]), el("div", { className: "box box-rot", role: "alert" }, "Fehler: " + e.message)); }
  main.focus({ preventScroll: true });
}

async function start() {
  $("#ver").textContent = "Version " + APP_VERSION;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); app.installPrompt = e; if (location.hash === "#einrichten") route(); });
  window.addEventListener("hashchange", route);
  if (!globalThis.VC_VORSCHAU && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch((e) => console.warn("Service Worker:", e));
  // Bei Rückkehr ins Fenster neu laden (Eingang prüfen, M2: Polling beim Fokus)
  window.addEventListener("focus", beiFokus);
  $("#view").addEventListener("input", () => { eingabeOffen = true; });
  window.addEventListener("keydown", tastatur);
  setInterval(() => { if (app.status === "bereit") erinnern(); }, 60 * 60 * 1000);
  try { await laden(); } catch (e) { console.error(e); app.status = app.host ? "fehler" : "kein-ordner"; app.startFehler = e.message; }
  route();
}
start();
