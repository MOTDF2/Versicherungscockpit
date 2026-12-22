// M4 Policen (Basis): Liste mit Filtern, Detail mit Bausteinen, Deckungen, Fundstellen, Dokumenten.
import { el, button, balken, meldung, dialog } from "../util/dom.js";
import { chf, datum } from "../util/format.js";
import { spartenName, datenNeuLaden, route } from "../main.js";
import { speicherePolice, bestaetigeDeckung, aendereDeckung, aenderePolice, archiviere } from "../data/police.js";
import { pruefePolice, hinweisePolice, DECKUNG_STATUS } from "../data/schema.js";
import { inPapierkorb } from "../data/store.js";
import { kuendigung } from "../data/fristen.js";
import { kuendigungsbrief, briefHinweise, ANLASS } from "../data/brief.js";
import { herunterladen } from "../util/kopieren.js";
import { PdfDokument } from "../export/pdf.js";
import { log } from "../data/store.js";
import { kurzname } from "../util/versicherer.js";
import { periode, PERIODE_TEXT } from "../util/periode.js";
import { mimeTyp } from "../util/datei.js";

const praemieText = (p) => (p.praemie ? `${chf(p.praemie.total)} ${PERIODE_TEXT[periode(p.praemie.periode)] ?? p.praemie.periode}` : "–");

async function briefErstellen(app, p) {
  const k = kuendigung(p, app.katalog);
  const w = await dialog({ titel: "Kündigungsbrief", text: "Vorlage mit Platzhaltern für Absender und Adresse. Termin bei ausserordentlicher Kündigung laut AVB eintragen.", ok: "Erstellen", felder: [
    { key: "anlass", label: "Anlass", typ: "auswahl", wert: "ordentlich", optionen: Object.entries(ANLASS) },
    { key: "termin", label: "Kündigen auf", typ: "datum", wert: k?.termin ?? null }] });
  if (!w) return;
  const text = kuendigungsbrief({ police: p, termin: w.termin, anlass: w.anlass, spartenNamen: (p.bausteine ?? []).map((b) => spartenName(b.sparte)) });
  const hinweise = briefHinweise({ police: p, k, anlass: w.anlass, istKrankenkasse: (p.bausteine ?? []).some((b) => /^kk_/.test(b.sparte)) });
  const ta = el("textarea", { rows: 18, value: text, className: "vorschau" });
  const d = el("dialog", { className: "dlg breit" });
  const zu = () => { d.close(); d.remove(); };
  d.append(el("h2", {}, "Kündigungsbrief (Vorlage)"), el("ul", { className: "list" }, ...hinweise.map((h) => el("li", {}, h))), ta,
    el("p", { className: "muted" }, "Platzhalter in [eckigen Klammern] ersetzen. Der Text kann hier angepasst werden. Für einen individuellen Entwurf: im Claude-Chat «Kündigungsbrief für Police …» verlangen."),
    el("div", { className: "row" },
      el("button", { type: "button", onclick: async () => { await navigator.clipboard.writeText(ta.value); zu(); meldung("Brief kopiert.", "ok"); } }, "Kopieren"),
      el("button", { type: "button", className: "sec", onclick: async () => {
        const pdf = new PdfDokument({ rand: 70, titel: "Kündigung" }); pdf.abstand(40);
        for (const z of ta.value.split("\n")) z.trim() ? pdf.absatz(z, { groesse: 11, abstand: 0 }) : pdf.abstand(13.75);
        herunterladen(pdf.bytes(), `Kuendigung-${p.id}.pdf`, "application/pdf"); zu();
      } }, "Als PDF herunterladen"),
      el("button", { type: "button", className: "sec", onclick: zu }, "Schliessen")));
  document.body.append(d); d.showModal();
  await log(app.host, "hand", "kuendigungsbrief", p._ordner, `${w.anlass}${w.termin ? " auf " + w.termin : ""}`);
}

/** alt = Police, wie sie angezeigt wurde. Hat der Skill denselben Abschnitt geändert, wird nichts überschrieben und neu geladen. */
async function sichern(app, alt, ergebnis, aktion, danach) {
  try { await speicherePolice(app.host, ergebnis.police, { wer: "hand", aktion, details: ergebnis.details, alt }); }
  catch (e) { if (!e.message.startsWith("KONFLIKT")) throw e; await datenNeuLaden(); await route(); meldung(e.message + " Der neue Stand ist jetzt geladen.", "rot"); return; }
  await danach?.();
  await datenNeuLaden(); await route(); meldung("Gespeichert: " + (ergebnis.details || "keine Änderung"), "ok");
}

async function deckungBearbeiten(app, p, bi, di) {
  const d = p.bausteine[bi].deckungen[di];
  if (d.bestaetigt && !(await dialog({ titel: "Bestätigte Deckung ändern?", text: "Diese Werte sind bereits bestätigt. Die Änderung wird mit «hand» protokolliert.", ok: "Ja, ändern" }))) return;
  const q = d.quelle ?? {}, dokumente = [...new Set([...(p.dokumente ?? []).map((x) => x.datei), q.dokument].filter(Boolean))];
  const w = await dialog({ titel: "Deckung bearbeiten", text: app.katalog?.risiken.find((r) => r.id === d.risiko)?.name ?? d.risiko, ok: "Speichern", felder: [
    { key: "status", label: "Status", typ: "auswahl", wert: d.status, optionen: DECKUNG_STATUS.map((x) => [x, STATUS_TEXT[x]]) },
    { key: "summe", label: "Summe (CHF)", typ: "zahl", wert: d.summe },
    { key: "selbstbehalt", label: "Selbstbehalt (CHF)", typ: "zahl", wert: d.selbstbehalt },
    { key: "bedingungen", label: "Bedingungen", typ: "text", wert: d.bedingungen },
    { key: "ausschluesse", label: "Ausschlüsse", typ: "text", wert: d.ausschluesse },
    { key: "qDokument", label: "Fundstelle: Dokument", typ: "auswahl", wert: q.dokument ?? "", optionen: [["", "– keine Fundstelle –"], ...dokumente.map((x) => [x, x])] },
    { key: "qSeite", label: "Fundstelle: Seite", typ: "zahl", wert: q.seite },
    { key: "qZiffer", label: "Fundstelle: Ziffer (z. B. B3.2)", typ: "text", wert: q.ziffer },
    { key: "qZitat", label: "Fundstelle: Zitat (höchstens 15 Wörter)", typ: "text", wert: q.zitat } ] });
  if (!w) return;
  const { qDokument, qSeite, qZiffer, qZitat, ...werte } = w;
  if (qDokument !== (q.dokument ?? "") || qSeite !== (q.seite ?? null) || qZiffer !== (q.ziffer ?? "") || qZitat !== (q.zitat ?? "")) {
    if (qDokument && !(Number.isInteger(qSeite) && qSeite > 0)) return meldung("Fundstelle: Bitte die Seite angeben. Nichts gespeichert.", "rot");
    if (qZitat.split(/\s+/).length > 15) return meldung("Fundstelle: Zitat höchstens 15 Wörter. Nichts gespeichert.", "rot");
    werte.quelle = qDokument ? { ...q, dokument: qDokument, seite: qSeite, ziffer: qZiffer, zitat: qZitat } : null;
  }
  await sichern(app, p, aendereDeckung(p, bi, di, werte, { bestaetigteUeberschreiben: true }), "deckung.geaendert");
}

async function policeBearbeiten(app, p) {
  const felder = [
    ["status", "Status", "auswahl", [["aktiv", "aktiv"], ["sistiert", "sistiert"], ["gekuendigt", "gekündigt"], ["abgelaufen", "abgelaufen"]]],
    ["versicherer.kurz", "Versicherer Kurzname (z. B. KPT, Mobiliar)", "text"], ["policeNr", "Policen-Nr.", "text"], ["versicherer.hotline", "Hotline", "text"], ["versicherer.schadenHotline", "Schaden-Hotline", "text"],
    ["versicherer.assistance24h", "24h-Assistance", "text"], ["kuendigung.naechsterTermin", "Nächster Kündigungstermin", "datum"],
    ["kuendigung.spaetestensEingang", "Kündigung eintreffend bis", "datum"], ["notizen", "Notizen", "textarea"],
  ].map(([key, label, typ, optionen]) => ({ key, label, typ, optionen, wert: key.split(".").reduce((o, k) => o?.[k], p) }));
  const w = await dialog({ titel: "Police bearbeiten", ok: "Speichern", felder });
  if (w) await sichern(app, p, aenderePolice(p, w), "police.geaendert");
}

const filter = { sparte: "", status: "aktiv", versicherer: "", person: "" };
const OHNE_PERSON = "__ohne__";
const STATUS_TEXT = { gedeckt: "gedeckt", teilweise: "teilweise", bedingt: "bedingt", nicht_gedeckt: "nicht gedeckt", unklar: "unklar" };
const betrag = (n) => (n == null ? "–" : chf(n, { dezimal: false }));
const fundstelle = (q) => (q ? [q.dokument, q.seite && "S. " + q.seite, q.ziffer && "Ziff. " + q.ziffer].filter(Boolean).join(", ") + (q.zitat ? ` – «${q.zitat}»` : "") : "keine Fundstelle");

function select(id, label, werte, wert, onchange) {
  const s = el("select", { id, onchange: (e) => onchange(e.target.value) }, el("option", { value: "" }, "alle"), ...werte.map(([v, t]) => el("option", { value: v, selected: v === wert }, t)));
  return el("label", {}, label, s);
}

function detail(app, p) {
  const schemaFehler = pruefePolice((({ _ordner, ...x }) => x)(p));
  const offen = [];
  (p.bausteine ?? []).forEach((b, bi) => (b.deckungen ?? []).forEach((d, di) => { if (!d.bestaetigt && d.quelle && d.sicherheit === "sicher") offen.push([bi, di]); }));
  const archiviert = p._ordner.startsWith("archiv/");
  const out = [
    el("p", {}, el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); sessionStorage.removeItem("vc-police"); route(); } }, "← alle Policen")),
    el("h1", {}, `${kurzname(p.versicherer) ?? "?"} · ${(p.bausteine ?? []).map((b) => spartenName(b.sparte)).join(" + ")}`),
    schemaFehler.length ? el("div", { className: "box box-rot" }, "police.json weicht vom Schema ab: " + schemaFehler.join("; ")) : null,
    ...hinweisePolice(p).map((h) => el("div", { className: "box box-gelb" }, h)),
    archiviert ? el("div", { className: "box" }, "Archiviert – nur Ansicht.") : el("div", { className: "row" },
      button("Police bearbeiten", () => policeBearbeiten(app, p)),
      button("Kündigungsbrief", () => briefErstellen(app, p), { sec: true }),
      offen.length ? button(`${offen.length} Deckung(en) mit Fundstelle bestätigen`, async () => {
        if (!(await dialog({ titel: "Deckungen bestätigen?", text: `${offen.length} Deckung(en) mit Fundstelle werden als bestätigt markiert. Vorher die Werte unten prüfen.`, ok: "Bestätigen" }))) return;
        let r = { police: p, details: "" };
        for (const [bi, di] of offen) r = { police: bestaetigeDeckung(r.police, bi, di).police, details: `${offen.length} Deckungen bestätigt` };
        await sichern(app, p, r, "deckung.bestaetigt");
      }, { sec: true }) : null,
      button("Archivieren", async () => {
        const w = await dialog({ titel: "Police archivieren?", text: `Der Ordner wird nach archiv/ verschoben. Nichts wird gelöscht.`, ok: "Archivieren", felder: [{ key: "status", label: "Neuer Status", typ: "auswahl", wert: "gekuendigt", optionen: [["gekuendigt", "gekündigt"], ["abgelaufen", "abgelaufen"]] }] });
        if (!w) return;
        const ziel = await archiviere(app.host, p, w.status);
        sessionStorage.removeItem("vc-police"); await datenNeuLaden(); await route(); meldung("Archiviert nach " + ziel, "ok");
      }, { sec: true })),
    el("dl", { className: "facts" },
      ...[["Versicherer", p.versicherer?.name && p.versicherer.name !== kurzname(p.versicherer) ? `${kurzname(p.versicherer)} (${p.versicherer.name})` : p.versicherer?.name], ["Policen-Nr.", p.policeNr], ["Status", p.status], ["Laufzeit", `${datum(p.beginn)} – ${datum(p.ablauf)}`], ["Verlängerung", p.verlaengerung],
        ["Prämie", p.praemie ? `${praemieText(p)}, fällig ${p.praemie.faellig ?? "–"}` : "–"],
        ["Kündigung", (() => { const k = !archiviert && kuendigung(p, app.katalog); return k?.spaetestens ? `spätestens ${datum(k.spaetestens)} eintreffend, auf ${datum(k.termin)} (${k.grundlage}${k.sicherheit === "unsicher" ? ", unsicher" : ""})` : k ? "Termin fehlt – aus Police/AVB ergänzen" : "–"; })()],
        ["Hotline", p.versicherer?.hotline], ["Schaden-Hotline", p.versicherer?.schadenHotline], ["24h-Assistance", p.versicherer?.assistance24h],
        ["Versicherte Personen", (p.versichertePersonen ?? []).join(", ")]]
        .flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v || "–")])),
  ];
  for (const [bi, b] of (p.bausteine ?? []).entries()) {
    out.push(el("h2", {}, `${spartenName(b.sparte)} · ${betrag(b.praemie)} Prämie`));
    const felder = app.katalog?.sparten.find((s) => s.id === b.sparte)?.felder ?? [];
    const det = Object.entries(b.details ?? {}).map(([k, v]) => {
      const f = felder.find((x) => x.key === k);
      const wert = typeof v === "boolean" ? (v ? "ja" : "nein") : Array.isArray(v) ? v.join(", ") : f?.typ === "chf" || /summe|selbstbehalt/i.test(k) ? betrag(v) : v;
      return el("li", {}, `${f?.label ?? k}: ${wert ?? "–"}`);
    });
    if (det.length) out.push(el("ul", { className: "list" }, ...det));
    const risikoName = (id) => app.katalog?.risiken.find((r) => r.id === id)?.name ?? id;
    out.push(el("div", { className: "scroll" }, el("table", { className: "stack" },
      el("thead", {}, el("tr", {}, ...["Risiko", "Status", "Summe", "Selbstbehalt", "Fundstelle", "Bestätigt"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...(b.deckungen ?? []).map((d, di) => el("tr", { className: d.sicherheit === "unsicher" ? "gelb" : "" },
        el("td", {}, risikoName(d.risiko), d.bedingungen ? el("div", { className: "muted" }, d.bedingungen) : null, d.ausschluesse ? el("div", { className: "muted" }, "Ausschluss: " + d.ausschluesse) : null),
        el("td", { className: "dk dk-" + d.status }, STATUS_TEXT[d.status] ?? d.status),
        el("td", {}, betrag(d.summe)), el("td", {}, betrag(d.selbstbehalt)),
        el("td", {}, fundstelle(d.quelle)),
        el("td", {}, d.bestaetigt ? (d.geaendertVon === "hand" ? "ja (Hand)" : "ja") : "nein",
          archiviert ? null : el("div", { className: "row" },
            d.bestaetigt ? null : button("bestätigen", () => sichern(app, p, bestaetigeDeckung(p, bi, di), "deckung.bestaetigt"), { klein: true }),
            button("bearbeiten", () => deckungBearbeiten(app, p, bi, di), { sec: true, klein: true })))))))));
  }
  const avb = (app.avb ?? []).find((c) => c.policeId === p.id);
  if (avb) {
    out.push(el("h2", {}, `Änderungs-Check AVB ${datum(avb.alt.gueltigAb)} → ${datum(avb.neu.gueltigAb)}`));
    out.push(avb.aenderungen.length ? el("ul", { className: "befunde avb" }, ...avb.aenderungen.map((a) => el("li", { className: `befund stufe-${a.stufe}` },
      el("span", { className: "ampel" }),
      el("div", {}, el("strong", {}, a.titel),
        a.diff ? el("p", { className: "diff" }, ...a.diff.map((d) => (d.typ === "gleich" ? d.text + " " : el(d.typ === "neu" ? "ins" : "del", {}, d.text + " "))))
          : el("p", {}, (a.neu ?? a.alt).text),
        el("p", { className: "muted" }, [a.alt && `alt: ${a.alt.dokument}, S. ${a.alt.seite}`, a.neu && `neu: ${a.neu.dokument}, S. ${a.neu.seite}`].filter(Boolean).join(" · "))))))
      : el("p", { className: "muted" }, "Keine Unterschiede im Text gefunden."));
    out.push(el("p", { className: "muted" }, "Automatischer Textvergleich (Beträge bei Limite/Selbstbehalt). Bewertung der übrigen Änderungen im Chat: Skill, Ablauf F."));
  }
  if (p.praemienVerlauf?.length) out.push(el("h2", {}, "Prämienverlauf"), balken(p.praemienVerlauf.map((v) => ({ label: String(v.jahr), wert: v.total })), (v) => chf(v)));
  out.push(el("h2", {}, "Dokumente"));
  out.push(p.dokumente?.length ? el("ul", { className: "list" }, ...p.dokumente.map((d) => el("li", {}, `${d.typ} ab ${datum(d.gueltigAb)}, ${d.seiten ?? "?"} S.${d.scan ? ", Scan" : ""} – `,
    button("öffnen", async () => {
      const pfad = `${p._ordner}/dokumente/${d.datei}`;
      if (!(await app.host.exists(pfad))) return meldung(`Datei fehlt: ${pfad}`, "rot");
      window.open(await app.host.blobUrl(pfad, mimeTyp(d.datei)), "_blank", "noopener");
    }, { sec: true, klein: true }), " ",
    archiviert ? null : button("in Papierkorb", async () => {
      const pfad = `${p._ordner}/dokumente/${d.datei}`;
      if (!(await dialog({ titel: "Dokument entfernen?", text: `«${d.datei}» wird nach _papierkorb/ im Datenordner verschoben und aus der Police ausgetragen. Nichts wird endgültig gelöscht.`, ok: "Verschieben", gefahr: true }))) return;
      const neu = JSON.parse(JSON.stringify(p)); neu.dokumente = neu.dokumente.filter((x) => x.datei !== d.datei);
      await sichern(app, p, { police: neu, details: `Dokument ${d.datei} in Papierkorb` }, "dokument.entfernt",
        async () => { if (await app.host.exists(pfad)) await inPapierkorb(app.host, pfad, "hand"); });
    }, { sec: true, klein: true })))) : el("p", { className: "muted" }, "Keine Dokumente."));
  if (p.notizen) out.push(el("h2", {}, "Notizen"), el("p", {}, p.notizen));
  if (p.offenePunkte?.length) out.push(el("h2", {}, "Offene Punkte"), el("ul", { className: "list" }, ...p.offenePunkte.map((x) => el("li", {}, x))));
  out.push(el("p", { className: "muted" }, `Ordner: ${p._ordner} · geändert ${p.geaendert?.replace("T", " ") ?? "–"} von ${p.geaendertVon ?? "–"}`));
  return out;
}

/** Gleiche Berechnung wie Ansicht «Fristen» und Cockpit. */
function kuendigungBis(app, p) {
  const k = kuendigung(p, app.katalog);
  return k?.spaetestens ? `${datum(k.spaetestens)}${k.sicherheit === "unsicher" ? " (unsicher)" : ""}` : k ? "unbekannt" : "–";
}

export async function render(app) {
  const gewaehlt = sessionStorage.getItem("vc-police");
  const p = gewaehlt && app.policen.find((x) => x.id === gewaehlt);
  if (p) return detail(app, p);

  const neu = () => { location.hash = "#policen"; window.dispatchEvent(new HashChangeEvent("hashchange")); };
  const sparten = [...new Set(app.policen.flatMap((x) => (x.bausteine ?? []).map((b) => b.sparte)))];
  const versicherer = [...new Set(app.policen.map((x) => kurzname(x.versicherer)).filter(Boolean))].sort();
  const personen = [...new Set(app.policen.flatMap((x) => (x.versichertePersonen ?? []).map((n) => String(n).trim())).filter(Boolean))].sort((a, b) => a.localeCompare(b, "de"));
  const hatPerson = (x) => filter.person === OHNE_PERSON ? !(x.versichertePersonen ?? []).length : (x.versichertePersonen ?? []).some((n) => String(n).trim() === filter.person);
  const liste = app.policen.filter((x) =>
    (!filter.person || hatPerson(x)) &&
    (!filter.status || x.status === filter.status) &&
    (!filter.versicherer || kurzname(x.versicherer) === filter.versicherer) &&
    (!filter.sparte || (x.bausteine ?? []).some((b) => b.sparte === filter.sparte)));

  return [
    el("h1", {}, "Policen"),
    el("div", { className: "row filters" },
      select("f-sparte", "Sparte", sparten.map((s) => [s, spartenName(s)]), filter.sparte, (v) => { filter.sparte = v; neu(); }),
      select("f-status", "Status", ["aktiv", "gekuendigt", "abgelaufen", "sistiert"].map((s) => [s, s]), filter.status, (v) => { filter.status = v; neu(); }),
      select("f-vers", "Versicherer", versicherer.map((v) => [v, v]), filter.versicherer, (v) => { filter.versicherer = v; neu(); }),
      select("f-person", "Versicherte Person", [...personen.map((n) => [n, n]), [OHNE_PERSON, "ohne Angabe"]], filter.person, (v) => { filter.person = v; neu(); })),
    liste.length ? el("div", { className: "scroll" }, el("table", { className: "stack" },
      el("thead", {}, el("tr", {}, ...["Versicherer", "Sparten", "Versicherte Personen", "Policen-Nr.", "Prämie", "Kündigung bis"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...liste.map((x) => el("tr", {},
        el("td", {}, el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); sessionStorage.setItem("vc-police", x.id); neu(); } }, kurzname(x.versicherer) ?? x.id)),
        el("td", {}, (x.bausteine ?? []).map((b) => spartenName(b.sparte)).join(", ")),
        el("td", {}, (x.versichertePersonen ?? []).join(", ") || "–"),
        el("td", {}, x.policeNr ?? "–"),
        el("td", {}, praemieText(x)),
        el("td", {}, x.status === "aktiv" ? kuendigungBis(app, x) : "–")))))
      ) : el("p", { className: "muted" }, "Keine Policen für diesen Filter. Policen werden im Claude-Chat mit dem Skill eingelesen oder als police.json im Ordner policen/ abgelegt."),
  ];
}
