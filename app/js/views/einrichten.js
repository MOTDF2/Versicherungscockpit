// Einrichten: Ordner freigeben, Struktur anlegen, App installieren, Machbarkeit prüfen.
import { el, button, meldung } from "../util/dom.js";
import { fsaAvailable, ordnerWaehlen, berechtigung, createFsaHost } from "../host/fsa.js";
import { einrichten as strukturAnlegen } from "../data/ordner.js";
import { writeJson, readJson } from "../data/store.js";
import { zeitstempel, heuteIso, datum } from "../util/format.js";
import { app, laden, route, datenNeuLaden, APP_VERSION } from "../main.js";

const ergebnisse = {};
const TESTS = [
  ["browser", "Browser mit Ordnerzugriff (Edge/Chrome)"],
  ["ordner", "Datenordner freigegeben"],
  ["schreiben", "Datei schreiben, lesen, protokollieren"],
  ["dauer", "Freigabe bleibt nach Neustart (App schliessen, wieder öffnen)"],
  ["installiert", "Als App installiert"],
  ["offline", "Offline verfügbar (Service Worker)"],
  ["export", "Exportordner freigegeben"],
  ["benachrichtigung", "Benachrichtigung"],
];

function setz(id, ok, text) { ergebnisse[id] = { ok, text }; }

function automatisch() {
  setz("browser", fsaAvailable(), fsaAvailable() ? navigator.userAgent.match(/(Edg|Chrome)\/[\d.]+/)?.[0] ?? "ja" : "nein – Edge oder Chrome am PC verwenden");
  const standalone = matchMedia("(display-mode: standalone)").matches;
  setz("installiert", standalone, standalone ? "läuft im eigenen Fenster" : app.installPrompt ? "noch nicht – Knopf «Als App installieren»" : "im Browser-Tab (installieren über das Menü ⋯ → Apps)");
  setz("offline", !!navigator.serviceWorker?.controller, navigator.serviceWorker?.controller ? "aktiv" : "nach dem ersten Neuladen aktiv");
  if (app.host) setz("ordner", true, `«${app.host.name}»`);
  if (app.exportHost) setz("export", true, `«${app.exportHost.name}»`);
  if ("Notification" in window && Notification.permission !== "default") setz("benachrichtigung", Notification.permission === "granted", Notification.permission === "granted" ? "erlaubt" : "blockiert (in den Website-Einstellungen änderbar)");
}

async function dauerTest() {
  // Wurde früher ein Test geschrieben und ist die Freigabe ohne Rückfrage da, bleibt sie dauerhaft.
  if (!app.host) return;
  const t = await readJson(app.host, "_system/machbarkeit.json", null).catch(() => null);
  if (t?.zeit) setz("dauer", true, `Freigabe ohne Rückfrage vorhanden; letzter Test ${t.zeit.replace("T", " ")}`);
}

function bericht() {
  const z = [`Versicherungs-Cockpit ${APP_VERSION} – Machbarkeit (${datum(heuteIso())})`];
  for (const [id, name] of TESTS) { const r = ergebnisse[id]; z.push(`- ${name}: ${r ? (r.ok ? "GEHT" : "GEHT NICHT") : "OFFEN"}${r?.text ? " – " + r.text : ""}`); }
  return z.join("\n");
}

export async function render() {
  automatisch();
  await dauerTest();
  const out = [el("h1", {}, "Einrichten")];

  if (app.status === "kein-fsa") {
    out.push(el("div", { className: "box box-rot" }, "Dieser Browser erlaubt keinen Ordnerzugriff. Bitte die App in Microsoft Edge oder Google Chrome am PC öffnen."));
    return out;
  }

  out.push(el("p", { className: "lead" }, "Die App arbeitet nur mit dem Ordner, den du hier freigibst. Daten verlassen den PC nicht; die App lädt nichts aus dem Internet nach."));

  if (app.startFehler) out.push(el("div", { className: "box box-rot", role: "alert" }, `Die Daten konnten nicht geladen werden: ${app.startFehler}`,
    el("div", { className: "row" }, button("Erneut laden", async () => { app.startFehler = null; try { await laden(); } catch (e) { app.status = "fehler"; app.startFehler = e.message; } await route(); }, { klein: true }))));

  // Schritt 1: Datenordner
  const s1 = el("section", { className: "step" }, el("h2", {}, "1. Datenordner"));
  if (app.status === "freigabe-noetig") {
    s1.append(el("p", {}, `Der Ordner «${app.pendingHandle.name}» ist gemerkt, braucht aber eine neue Freigabe.`),
      button("Ordner wieder freigeben", async () => { if ((await berechtigung(app.pendingHandle, true)) === "granted") { await laden(); route(); } else meldung("Freigabe nicht erteilt.", "rot"); }));
  } else {
    if (app.host) s1.append(el("p", {}, "Freigegeben: ", el("strong", {}, app.host.name)));
    else s1.append(el("p", {}, "Lege zuerst im Explorer einen leeren Ordner an, z. B. ", el("code", {}, "Dokumente\\Versicherungen"), ", und wähle ihn dann hier aus."));
    s1.append(button(app.host ? "Anderen Ordner wählen" : "Ordner wählen", async () => {
      try { await ordnerWaehlen("daten"); } catch (e) { if (e.name === "AbortError") return; throw e; }
      await laden(); route();
    }, { sec: !!app.host }));
  }
  out.push(s1);

  // Schritt 2: Struktur
  if (app.host) {
    const s2 = el("section", { className: "step" }, el("h2", {}, "2. Ordnerstruktur"));
    if (app.status === "nicht-eingerichtet") {
      s2.append(el("p", {}, "Der Ordner ist noch leer bzw. nicht eingerichtet. Die App legt die Unterordner (_eingang, _system, policen …) an. Bestehende Dateien bleiben unverändert."),
        button("Struktur anlegen", async () => { const neu = await strukturAnlegen(app.host); await laden(); history.replaceState(null, "", "#einrichten"); await route(); meldung(`Angelegt: ${neu.length} Einträge. Weiter mit Schritt 3.`, "ok"); }));
    } else s2.append(el("p", {}, "Eingerichtet. Neue PDFs in ", el("code", {}, "_eingang"), " ablegen."));
    out.push(s2);
  }

  // Schritt 3: Installieren
  const s3 = el("section", { className: "step" }, el("h2", {}, "3. Als App installieren"));
  if (matchMedia("(display-mode: standalone)").matches) s3.append(el("p", {}, "Läuft als installierte App."));
  else {
    s3.append(el("p", {}, "Als App installiert erscheint das Cockpit im Startmenü, läuft offline und Edge/Chrome bieten an, die Ordnerfreigabe dauerhaft zu erlauben («Bei jedem Besuch zulassen»)."));
    if (app.installPrompt) s3.append(button("Als App installieren", async () => { await app.installPrompt.prompt(); app.installPrompt = null; route(); }));
    else s3.append(el("p", { className: "muted" }, "Im Browser-Menü ⋯ → Apps → «Diese Website als App installieren»."));
  }
  out.push(s3);

  // Schritt 4: Exportordner
  const s4 = el("section", { className: "step" }, el("h2", {}, "4. Exportordner fürs Handy (optional)"),
    el("p", {}, "Hier legt die App Notfallblatt.pdf, Uebersicht.pdf, Fristen.ics und Versicherungen.html ab – sonst nichts. Zum Beispiel ", el("code", {}, "OneDrive\\Versicherungen-Handy"), "."));
  if (app.exportPending) s4.append(button("Exportordner wieder freigeben", async () => { if ((await berechtigung(app.exportPending, true)) === "granted") { await laden(); route(); } }));
  else if (app.exportHost) s4.append(el("p", {}, "Freigegeben: ", el("strong", {}, app.exportHost.name)));
  s4.append(button(app.exportHost ? "Anderen Exportordner wählen" : "Exportordner wählen", async () => {
    try { await ordnerWaehlen("export"); } catch (e) { if (e.name === "AbortError") return; throw e; }
    await laden(); route();
  }, { sec: true }));
  out.push(s4);

  // Machbarkeit
  const tabelle = () => el("table", {},
    el("thead", {}, el("tr", {}, el("th", {}, "Ergebnis"), el("th", {}, "Test"), el("th", {}, "Details"))),
    el("tbody", {}, ...TESTS.map(([id, name]) => {
      const r = ergebnisse[id];
      return el("tr", {}, el("td", { className: "st " + (r ? (r.ok ? "st-ok" : "st-fehler") : "st-offen") }, r ? (r.ok ? "geht" : "geht nicht") : "offen"), el("td", {}, name), el("td", { className: "muted" }, r?.text ?? ""));
    })));
  const pre = el("pre", {}, bericht());
  const tab = el("div", {}, tabelle());
  const neu = () => { tab.replaceChildren(tabelle()); pre.textContent = bericht(); };

  const s5 = el("section", { className: "step" }, el("h2", {}, "Machbarkeitstest"),
    el("div", { className: "row" },
      button("Datei testen", async () => {
        if (!app.host) throw new Error("Zuerst den Datenordner freigeben.");
        await app.host.mkdirp("_system");
        const d = { schemaVersion: 1, test: "etappe-0", zeit: zeitstempel(), zufall: Math.random().toString(36).slice(2) };
        await writeJson(app.host, "_system/machbarkeit.json", d, { aktion: "machbarkeit.test" });
        const back = await readJson(app.host, "_system/machbarkeit.json");
        setz("schreiben", back.zufall === d.zufall, back.zufall === d.zufall ? "geschrieben, gelesen, log.jsonl ergänzt" : "Inhalt weicht ab");
        neu();
      }),
      button("Benachrichtigung testen", async () => {
        if (!("Notification" in window)) { setz("benachrichtigung", false, "nicht unterstützt"); return neu(); }
        const p = await Notification.requestPermission();
        if (p === "granted") new Notification("Versicherungs-Cockpit", { body: "Testbenachrichtigung (Etappe 0).", icon: "icons/icon-192.png" });
        setz("benachrichtigung", p === "granted", p === "granted" ? "gesendet – erschienen?" : "nicht erlaubt");
        neu();
      }, { sec: true }),
      button("Bericht kopieren", async (b) => { await navigator.clipboard.writeText(pre.textContent); b.textContent = "Kopiert"; }, { sec: true })),
    tab, pre);
  out.push(s5);

  if (app.status === "bereit") {
    out.push(el("section", { className: "step" }, el("h2", {}, "Beispieldaten (optional)"),
      el("p", {}, "Legt eine erfundene Police «Musterversicherung» an, um Cockpit und Policen anzusehen. Später in den Papierkorb verschiebbar."),
      button("Beispielpolice anlegen", async () => {
        const p = await (await fetch("beispiele/police.beispiel.json")).json();
        const ziel = `policen/${p.id}/police.json`;
        if (await app.host.exists(ziel)) return meldung("Beispielpolice ist schon vorhanden.");
        await writeJson(app.host, ziel, p, { aktion: "police.erstellt", details: "Beispieldaten" });
        await datenNeuLaden(); meldung("Beispielpolice angelegt.", "ok"); location.hash = "#cockpit";
      }, { sec: true })));
  }
  return out;
}
