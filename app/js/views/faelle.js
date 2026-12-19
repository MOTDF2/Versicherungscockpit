// M8 Fälle: Schadenfall und Simulation erfassen, Checkliste, Rückfragen, Meldung, Status, Abrechnung nachrechnen.
import { el, button, dialog, meldung } from "../util/dom.js";
import { chf, datum, heuteIso } from "../util/format.js";
import { spartenName, route, datenNeuLaden } from "../main.js";
import { ladeFaelle, fallInPapierkorb, neuerFall, speichereFall, mitVerlauf, checklisteVorschlaege, nachrechnen, brauchtFachperson, auftragFall,
  FALL_STATUS, STATUS_TEXT, REDLICHKEIT, FACHPERSON_AB_CHF } from "../data/fall.js";
import { zurPolice } from "./befund.js";
import { kopiereMitVorschau } from "../util/kopieren.js";
import { kurzname } from "../util/versicherer.js";

const filter = { art: "" };
const betrag = (n) => (n == null ? "–" : chf(n));
const fundstelle = (q) => (q ? [q.dokument, q.seite && "S. " + q.seite, q.ziffer && "Ziff. " + q.ziffer].filter(Boolean).join(", ") + (q.zitat ? ` – «${q.zitat}»` : "") : "keine Fundstelle");
const zeige = (id) => { if (id) sessionStorage.setItem("vc-fall", id); else sessionStorage.removeItem("vc-fall"); route(); };

async function sichern(app, alt, neu, aktion, details) {
  await speichereFall(app.host, neu, { wer: "hand", aktion, details, alt });
  await route();
  meldung("Gespeichert" + (details ? ": " + details : ""), "ok");
}

async function erfassen(app, art, faelle) {
  const sim = art === "simulation";
  const risiken = [["", "– offen lassen –"], ...app.katalog.risiken.map((r) => [r.id, r.name])];
  const w = await dialog({
    titel: sim ? "Neue Simulation («was wäre wenn»)" : "Neuer Schadenfall",
    text: sim ? "Szenario beschreiben. Es wird nicht als echter Fall gemeldet." : `Sachverhalt in eigenen Worten. Er wird später nie umgeschrieben, nur ergänzt. ${REDLICHKEIT}`,
    ok: "Erfassen",
    felder: [
      { key: "titel", label: "Titel", typ: "text" },
      { key: "datum", label: "Datum des Ereignisses", typ: "datum", wert: heuteIso() },
      { key: "ort", label: "Ort", typ: "text" },
      { key: "sachverhalt", label: sim ? "Szenario" : "Sachverhalt (eigener Wortlaut)", typ: "textarea" },
      { key: "personen", label: "Betroffene Personen (mit Komma getrennt)", typ: "text" },
      { key: "schaetzungChf", label: "Geschätzter Schaden (CHF)", typ: "zahl" },
      { key: "risiko", label: "Hauptrisiko (für die Checkliste, optional)", typ: "auswahl", optionen: risiken },
    ],
  });
  if (!w) return;
  if (!w.titel || !w.sachverhalt) return meldung("Titel und Sachverhalt sind nötig.", "rot");
  const fall = neuerFall({ art, titel: w.titel, datum: w.datum, ort: w.ort, sachverhalt: w.sachverhalt,
    betroffenePersonen: w.personen ? w.personen.split(",").map((s) => s.trim()).filter(Boolean) : [], schaetzungChf: w.schaetzungChf, risiko: w.risiko || null },
  faelle.map((f) => f.id));
  await speichereFall(app.host, fall, { wer: "hand", aktion: "fall.erfasst", details: fall.titel });
  zeige(fall.id);
}

async function loeschen(app, f) {
  const ok = await dialog({ titel: `${f.art === "simulation" ? "Simulation" : "Fall"} löschen?`, gefahr: true, ok: "In den Papierkorb",
    text: `«${f.titel}» wird samt Belegen nach _papierkorb/ im Datenordner verschoben. Nichts wird endgültig gelöscht; zurückholen durch Zurückverschieben des Ordners nach faelle/.` });
  if (!ok) return;
  const ziel = await fallInPapierkorb(app.host, f, "hand");
  sessionStorage.removeItem("vc-fall");
  await datenNeuLaden(); await route();
  meldung("In den Papierkorb verschoben: " + ziel, "ok");
}

function kopierKnopf(text, label = "Kopieren") {
  return button(label, async (b) => { await navigator.clipboard.writeText(text); b.textContent = "Kopiert"; }, { sec: true, klein: true });
}

function detail(app, f) {
  const sim = f.art === "simulation";
  const out = [
    el("p", {}, el("a", { href: "#faelle", onclick: (e) => { e.preventDefault(); zeige(null); } }, "← alle Fälle")),
    el("h1", {}, `${sim ? "Simulation" : "Schadenfall"}: ${f.titel}`),
    sim ? el("div", { className: "box" }, "Simulation – wird nicht gemeldet.") : el("div", { className: "box box-gelb" }, REDLICHKEIT),
    brauchtFachperson(f) ? el("div", { className: "box box-rot" }, f.status === "abgelehnt"
      ? "Leistung abgelehnt: Begründung schriftlich verlangen. Bei Uneinigkeit Fachperson (z. B. Rechtsschutz) oder den Ombudsman der Privatversicherung und der Suva beiziehen; Verjährungsfristen beachten."
      : `Schaden ab ${chf(FACHPERSON_AB_CHF, { dezimal: false })}: bei Unklarheiten Fachperson oder Ombudsman der Privatversicherung und der Suva beiziehen.`) : null,
    el("dl", { className: "facts" }, ...[
      ["Datum", datum(f.datum)], ["Ort", f.ort], ["Betroffene Personen", (f.betroffenePersonen ?? []).join(", ")],
      ["Geschätzter Schaden", betrag(f.schaetzungChf)], ["Hauptrisiko", app.katalog.risiken.find((r) => r.id === f.risiko)?.name ?? f.risiko],
      ["Status", STATUS_TEXT[f.status] ?? f.status],
    ].flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v || "–")])),
    el("div", { className: "row" },
      button("Auftrag für Claude kopieren", async (b) => {
        if (!(await kopiereMitVorschau(auftragFall(f, { datenordner: app.host.name, schwaerzung: app.einstellungen?.schwaerzung }), { schwaerzung: app.einstellungen?.schwaerzung }))) return;
        b.textContent = "Kopiert"; meldung("Auftrag kopiert. Im Claude-Chat mit Zugriff auf den Datenordner einfügen; danach hier «neu laden».", "ok");
      }),
      button("neu laden", () => route(), { sec: true }),
      sim ? null : el("label", {}, "Status ", el("select", { onchange: async (e) => {
        const neu = mitVerlauf(f, `Status: ${STATUS_TEXT[e.target.value]}`); neu.status = e.target.value;
        await sichern(app, f, neu, "fall.status", STATUS_TEXT[e.target.value]);
      } }, ...FALL_STATUS.map((s) => el("option", { value: s, selected: s === f.status }, STATUS_TEXT[s]))))),

    el("h2", {}, sim ? "Szenario" : "Sachverhalt (eigener Wortlaut)"),
    el("p", { className: "sachverhalt" }, f.sachverhalt),
    ...(f.ergaenzungen ?? []).map((x) => el("p", { className: "sachverhalt" }, el("strong", {}, `Ergänzung ${datum(x.datum)}: `), x.text)),
    el("div", { className: "row" }, button("Ergänzung hinzufügen", async () => {
      const w = await dialog({ titel: "Ergänzung zum Sachverhalt", text: "Der ursprüngliche Text bleibt unverändert; die Ergänzung wird datiert angehängt.", ok: "Hinzufügen", felder: [{ key: "text", label: "Ergänzung", typ: "textarea" }] });
      if (!w?.text) return;
      const neu = mitVerlauf(f, "Sachverhalt ergänzt"); neu.ergaenzungen = [...(neu.ergaenzungen ?? []), { datum: heuteIso(), text: w.text }];
      await sichern(app, f, neu, "fall.ergaenzt", "Ergänzung");
    }, { sec: true, klein: true })),
  ];

  // Beurteilung (vom Skill)
  out.push(el("h2", {}, "Beurteilung"));
  out.push(f.beurteilung?.length ? el("div", { className: "scroll" }, el("table", { className: "stack" },
    el("thead", {}, el("tr", {}, ...["#", "Police", "Sparte", "Risiko", "Status", "Summe", "Selbstbehalt", "Fundstelle"].map((h) => el("th", {}, h)))),
    el("tbody", {}, ...f.beurteilung.map((b, i) => {
      const p = app.policen.find((x) => x.id === b.policeId);
      return el("tr", { className: b.sicherheit === "unsicher" || !b.quelle ? "gelb" : "" },
        el("td", {}, String(i + 1)),
        el("td", {}, p ? el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); zurPolice(p.id); } }, kurzname(p.versicherer) ?? p.id) : b.policeId ?? "–"),
        el("td", {}, b.baustein ? spartenName(b.baustein) : "–"),
        el("td", {}, app.katalog.risiken.find((r) => r.id === b.risiko)?.name ?? b.risiko ?? "–"),
        el("td", { className: "dk dk-" + b.status }, b.status ?? "–"),
        el("td", {}, betrag(b.summe ?? b.limit)), el("td", {}, betrag(b.selbstbehalt)),
        el("td", {}, fundstelle(b.quelle)));
    }))))
    : el("p", { className: "muted" }, "Noch keine Beurteilung. «Auftrag für Claude kopieren» und im Chat ausführen lassen."));
  if (f.beurteilung?.length > 1) out.push(el("p", { className: "muted" }, "Reihenfolge = Reihenfolge der Leistungspflicht laut Beurteilung."));

  // Rückfragen
  if (f.rueckfragen?.length) {
    out.push(el("h2", {}, "Rückfragen"));
    out.push(el("ul", { className: "list" }, ...f.rueckfragen.map((r, i) => el("li", {}, el("strong", {}, r.frage), " ",
      r.antwort ? el("span", {}, "→ " + r.antwort) : el("span", { className: "muted" }, "offen"), " ",
      button(r.antwort ? "ändern" : "beantworten", async () => {
        const w = await dialog({ titel: "Rückfrage beantworten", text: r.frage, ok: "Speichern", felder: [{ key: "antwort", label: "Antwort (wahrheitsgemäss; «weiss nicht» ist eine gültige Antwort)", typ: "textarea", wert: r.antwort ?? "" }] });
        if (!w) return;
        const neu = mitVerlauf(f, `Rückfrage beantwortet: ${r.frage}`); neu.rueckfragen[i].antwort = w.antwort || null;
        await sichern(app, f, neu, "fall.rueckfrage", r.frage);
      }, { sec: true, klein: true })))));
  }

  // Checkliste
  const vorschlaege = checklisteVorschlaege(f, app.policen, app.katalog);
  out.push(el("h2", {}, "Checkliste: Sofortmassnahmen und Pflichten"));
  out.push(f.pflichten?.length ? el("ul", { className: "checkliste" }, ...f.pflichten.map((p, i) => el("li", { className: p.erledigt ? "erledigt" : "" },
    el("label", {}, el("input", { type: "checkbox", checked: !!p.erledigt, onchange: async (e) => {
      const neu = mitVerlauf(f, `${e.target.checked ? "Erledigt" : "Wieder offen"}: ${p.text}`); neu.pflichten[i].erledigt = e.target.checked;
      await sichern(app, f, neu, "fall.pflicht", p.text);
    } }), " ", p.text),
    p.frist ? el("span", { className: "frist" }, ` Frist: ${/^\d{4}-\d{2}-\d{2}$/.test(p.frist) ? datum(p.frist) : p.frist}`) : null,
    p.quelle ? el("span", { className: "muted" }, ` · ${typeof p.quelle === "string" ? p.quelle : fundstelle(p.quelle)}`) : null)))
    : el("p", { className: "muted" }, "Noch keine Pflichten erfasst."));
  if (vorschlaege.length) out.push(el("div", { className: "box" },
    el("p", {}, `${vorschlaege.length} Vorschläge aus den Sparten-Definitionen (Fristen laut AVB ergänzt der Skill):`),
    el("ul", { className: "list" }, ...vorschlaege.map((v) => el("li", {}, v.text))),
    button("Vorschläge übernehmen", async () => {
      const neu = mitVerlauf(f, `${vorschlaege.length} Checklisten-Punkte übernommen`); neu.pflichten = [...(neu.pflichten ?? []), ...vorschlaege];
      await sichern(app, f, neu, "fall.checkliste", `${vorschlaege.length} Punkte`);
    }, { klein: true })));
  else if (!f.risiko && !f.beurteilung?.length) out.push(el("p", { className: "muted" }, "Für Vorschläge ein Hauptrisiko wählen oder die Beurteilung im Chat machen lassen."));

  if (!sim) {
    // Meldung
    out.push(el("h2", {}, "Schadenmeldung"));
    out.push(el("dl", { className: "facts" }, ...[["An", f.meldung?.an], ["Gemeldet am", datum(f.meldung?.gemeldetAm)], ["Schaden-Nr.", f.meldung?.schadenNr]]
      .flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v || "–")])));
    if (f.meldung?.entwurf) out.push(el("p", { className: "muted" }, "Entwurf (vom Skill, vor dem Senden selbst prüfen):"), el("pre", { className: "entwurf" }, f.meldung.entwurf), el("div", { className: "row" }, kopierKnopf(f.meldung.entwurf, "Entwurf kopieren")));
    out.push(el("div", { className: "row" }, button("Meldung erfassen", async () => {
      const w = await dialog({ titel: "Meldung erfassen", ok: "Speichern", felder: [
        { key: "an", label: "Gemeldet an", typ: "text", wert: f.meldung?.an }, { key: "gemeldetAm", label: "Gemeldet am", typ: "datum", wert: f.meldung?.gemeldetAm },
        { key: "schadenNr", label: "Schaden-Nr.", typ: "text", wert: f.meldung?.schadenNr }] });
      if (!w) return;
      const neu = mitVerlauf(f, `Meldung erfasst${w.gemeldetAm ? " (" + datum(w.gemeldetAm) + ")" : ""}`);
      neu.meldung = { ...neu.meldung, an: w.an, gemeldetAm: w.gemeldetAm, schadenNr: w.schadenNr || null };
      if (w.gemeldetAm && neu.status === "offen") neu.status = "gemeldet";
      await sichern(app, f, neu, "fall.meldung", w.an);
    }, { sec: true, klein: true })));

    // Abrechnung
    const r = nachrechnen(f, app.policen);
    out.push(el("h2", {}, "Abrechnung nachrechnen"));
    out.push(r.ok ? el("dl", { className: "facts" }, ...[
      ["Schaden", betrag(r.schaden)], ["Summe/Limite", betrag(r.limit)], ["Selbstbehalt", betrag(r.selbstbehalt)],
      ["Erwartet", betrag(r.erwartet)], ["Erhalten", betrag(r.erhalten)],
      ["Differenz", r.differenz == null ? "–" : (r.differenz >= 0 ? "+" : "") + chf(r.differenz)],
    ].flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)])) : null);
    if (r.hinweise.length) out.push(el("ul", { className: "list" }, ...r.hinweise.map((h) => el("li", {}, h))));
    if (f.abrechnung?.bemerkung) out.push(el("p", {}, "Bemerkung: ", f.abrechnung.bemerkung));
    out.push(el("div", { className: "row" }, button("Abrechnung erfassen", async () => {
      const w = await dialog({ titel: "Abrechnung erfassen", ok: "Speichern", felder: [
        { key: "schadenChf", label: "Anerkannter Schaden laut Abrechnung (CHF)", typ: "zahl", wert: f.abrechnung?.schadenChf },
        { key: "betrag", label: "Ausbezahlt (CHF)", typ: "zahl", wert: f.abrechnung?.betrag },
        { key: "bemerkung", label: "Bemerkung", typ: "textarea", wert: f.abrechnung?.bemerkung }] });
      if (!w) return;
      const neu = mitVerlauf(f, `Abrechnung erfasst: ${betrag(w.betrag)}`);
      neu.abrechnung = { ...neu.abrechnung, ...w, geprueft: true };
      if (w.betrag != null && ["offen", "gemeldet", "in_bearbeitung"].includes(neu.status)) neu.status = "abgerechnet";
      await sichern(app, f, neu, "fall.abrechnung", betrag(w.betrag));
    }, { sec: true, klein: true })));
  }

  out.push(el("h2", {}, "Verlauf"));
  out.push(el("ul", { className: "list" }, ...(f.verlauf ?? []).map((v) => el("li", {}, `${datum(v.datum)}: ${v.text}`))));
  out.push(el("p", { className: "muted" }, `Ordner: faelle/${f.id} · Belege nach faelle/${f.id}/belege/ legen.`));
  out.push(el("div", { className: "row ende" }, button(sim ? "Simulation löschen" : "Fall löschen", () => loeschen(app, f), { sec: true, klein: true })));
  return out;
}

export async function render(app) {
  const { faelle, fehler } = await ladeFaelle(app.host);
  const gewaehlt = sessionStorage.getItem("vc-fall");
  const f = gewaehlt && faelle.find((x) => x.id === gewaehlt);
  if (f) return detail(app, f);

  const liste = faelle.filter((x) => !filter.art || x.art === filter.art);
  return [
    el("h1", {}, "Fälle"),
    el("div", { className: "row" },
      button("Neuer Schadenfall", () => erfassen(app, "schadenfall", faelle)),
      button("Neue Simulation", () => erfassen(app, "simulation", faelle), { sec: true }),
      el("label", {}, "Art ", el("select", { onchange: (e) => { filter.art = e.target.value; route(); } },
        ...[["", "alle"], ["schadenfall", "Schadenfälle"], ["simulation", "Simulationen"]].map(([v, t]) => el("option", { value: v, selected: v === filter.art }, t))))),
    ...fehler.map((x) => el("div", { className: "box box-rot" }, `${x.datei}: ${x.text}`)),
    liste.length ? el("table", { className: "stack" },
      el("thead", {}, el("tr", {}, ...["Datum", "Titel", "Art", "Status", "Schaden", "Offene Pflichten"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...liste.map((x) => el("tr", {},
        el("td", {}, datum(x.datum)),
        el("td", {}, el("a", { href: "#faelle", onclick: (e) => { e.preventDefault(); zeige(x.id); } }, x.titel)),
        el("td", {}, x.art === "simulation" ? "Simulation" : "Schadenfall"),
        el("td", {}, STATUS_TEXT[x.status] ?? x.status),
        el("td", {}, betrag(x.abrechnung?.schadenChf ?? x.schaetzungChf)),
        el("td", {}, String((x.pflichten ?? []).filter((p) => !p.erledigt).length))))))
      : el("p", { className: "muted" }, "Noch keine Fälle. Schadenfall erfassen oder eine Simulation durchspielen; die Beurteilung macht der Skill im Claude-Chat."),
  ];
}
