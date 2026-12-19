// Rechner: Franchise-Rechner Grundversicherung und Hausrat-Rechner (Versicherungssumme). Werte nur im Browser, ausser «ins Profil übernehmen».
import { el, button, meldung } from "../util/dom.js";
import { chf, heuteIso } from "../util/format.js";
import { writeJson } from "../data/store.js";
import { PROFIL_STANDARD } from "../data/ordner.js";
import { datenNeuLaden, route } from "../main.js";
import { kurzname } from "../util/versicherer.js";
import { kvgRegel, franchisen, vergleich, guenstigsteBereiche, schaetzePraemien, gruppeFuer, grundversicherungen } from "../data/franchise.js";
import { personenZahl, schaetzung, versicherungssumme, unterversicherung } from "../data/hausrat.js";

// Zustand bleibt bis zum Neuladen der Seite (nichts wird gespeichert).
const fz = { gruppe: null, praemien: {}, kosten: 1500, gv: null };
const hz = { geladen: false, zimmer: 3.5, personen: null, standard: "mittel", zusatz: {}, reserveProzent: null };

const zahlOderNull = (v) => (v === "" || v == null || !Number.isFinite(+v) ? null : +v);
const kostenText = (b) => b.bis == null ? `ab ${chf(b.von, { dezimal: false })}` : b.von === 0 ? `bis ${chf(b.bis, { dezimal: false })}` : `${chf(b.von, { dezimal: false })} bis ${chf(b.bis, { dezimal: false })}`;

function quellenListe(quellen = []) {
  return el("p", { className: "muted" }, "Quelle: ", ...quellen.flatMap((q, i) => [i ? " · " : "", /^https:\/\//.test(q.url ?? "") ? el("a", { href: q.url, target: "_blank", rel: "noopener noreferrer" }, q.titel) : q.titel]));
}

// ---------- Franchise ----------
function franchiseRechner(app) {
  const regel = kvgRegel(app.katalog);
  if (!regel) return [el("p", { className: "muted" }, "Keine Kostenbeteiligungs-Regel im Katalog (regeln.json → kostenbeteiligung).")];
  const jahr = Number(heuteIso().slice(0, 4));
  const gvs = grundversicherungen(app.policen);
  if (fz.gruppe == null) {
    // Standard: Grundversicherung der Person «ich» (sonst die erste)
    const ich = (app.profil?.haushalt?.personen ?? []).find((p) => p.rolle === "ich");
    const g = gvs.find((x) => ich && x.personen.includes(ich.name)) ?? gvs[0];
    const person = g ? (app.profil?.haushalt?.personen ?? []).find((p) => g.personen.includes(p.name)) : null;
    fz.gruppe = g?.franchise != null && g.franchise < regel.erwachsene.ordentlicheFranchise ? "kinder" : gruppeFuer(person, regel, jahr);
    fz.gv = g?.policeId ?? null;
  }
  const liste = franchisen(regel, fz.gruppe);
  const ergebnis = el("div", { "aria-live": "polite" });
  const optionen = () => liste.map((f) => ({ franchise: f, praemieMonat: zahlOderNull(fz.praemien[`${fz.gruppe}-${f}`]) }));

  const rechnen = () => {
    const opt = optionen();
    const z = vergleich(opt, fz.kosten, regel, fz.gruppe);
    if (!z.length) { ergebnis.replaceChildren(el("p", { className: "muted" }, "Monatsprämien eintragen (mindestens eine), dann erscheint der Vergleich.")); return; }
    const bereiche = guenstigsteBereiche(opt, regel, fz.gruppe);
    ergebnis.replaceChildren(
      el("table", { className: "stack" },
        el("thead", {}, el("tr", {}, ...["Franchise", "Prämie pro Jahr", "Kostenbeteiligung", "Total", "Mehrkosten"].map((h) => el("th", {}, h)))),
        el("tbody", {}, ...z.map((r) => el("tr", { className: r.guenstigste ? "bestwert" : "" },
          el("td", {}, chf(r.franchise, { dezimal: false }) + (r.guenstigste ? " – am günstigsten" : "")),
          el("td", { className: "zahl" }, chf(r.praemieJahr)), el("td", { className: "zahl" }, chf(r.kostenbeteiligung)),
          el("td", { className: "zahl" }, el("strong", {}, chf(r.total))), el("td", { className: "zahl" }, r.mehr ? "+" + chf(r.mehr) : "–"))))),
      el("h3", {}, "Am günstigsten bei Gesundheitskosten pro Jahr"),
      el("ul", { className: "list" }, ...bereiche.map((b) => el("li", {}, el("strong", {}, chf(b.franchise, { dezimal: false })), ": " + kostenText(b)))),
      el("p", { className: "muted" }, "Gesundheitskosten = alle Rechnungen, welche die Grundversicherung übernimmt (Arzt, Medikamente, Spital, Therapie), vor Abzug von Franchise und Selbstbehalt. Die Krankenkasse weist sie in der Leistungsabrechnung bzw. der Steuerbescheinigung aus."));
  };

  const prInput = (f) => el("input", { type: "number", min: 0, step: "0.05", value: fz.praemien[`${fz.gruppe}-${f}`] ?? "", "aria-label": `Monatsprämie bei Franchise ${f}`,
    oninput: (e) => { fz.praemien[`${fz.gruppe}-${f}`] = e.target.value; rechnen(); } });
  const gv = gvs.find((g) => g.policeId === fz.gv);
  const kopf = [
    el("p", {}, "Monatsprämie je Franchise eintragen (Prämienrechner ", el("a", { href: "https://www.priminfo.admin.ch", target: "_blank", rel: "noopener noreferrer" }, "priminfo.admin.ch"), " oder Offerte), dazu die erwarteten Gesundheitskosten."),
    el("div", { className: "row filters" },
      el("label", { className: "feld" }, "Gruppe", el("select", { onchange: (e) => { fz.gruppe = e.target.value; route(); } },
        ...[["erwachsene", "Erwachsene (ab 19)"], ["kinder", "Kinder (bis 18)"]].map(([v, t]) => el("option", { value: v, selected: v === fz.gruppe }, t)))),
      el("label", { className: "feld" }, "Erwartete Gesundheitskosten pro Jahr (CHF)", el("input", { type: "number", min: 0, step: 100, value: fz.kosten, oninput: (e) => { fz.kosten = +e.target.value || 0; rechnen(); } }))),
    gvs.length ? el("div", { className: "row" },
      el("label", { className: "feld" }, "Aktuelle Grundversicherung", el("select", { onchange: (e) => { fz.gv = e.target.value; route(); } },
        ...gvs.map((g) => el("option", { value: g.policeId, selected: g.policeId === fz.gv }, `${kurzname(g.versicherer) ?? g.policeId}${g.personen.length ? " · " + g.personen.join(", ") : ""}${g.franchise != null ? " · Franchise " + g.franchise : ""}`)))),
      gv?.franchise != null && gv.praemieMonat != null && liste.includes(+gv.franchise)
        ? button("Prämien schätzen (höchster zulässiger Rabatt)", () => {
          for (const s of schaetzePraemien(regel, fz.gruppe, +gv.franchise, gv.praemieMonat)) fz.praemien[`${fz.gruppe}-${s.franchise}`] = String(s.praemieMonat);
          route(); meldung("Prämien geschätzt – echte Werte von priminfo.admin.ch sind oft etwas höher. Bitte überschreiben.", "info");
        }, { sec: true })
        : el("span", { className: "muted" }, "Für die Schätzung braucht die Police Franchise und Prämie der passenden Gruppe.")) : null,
    el("table", { className: "stack eingabe" },
      el("thead", {}, el("tr", {}, el("th", {}, "Franchise"), el("th", {}, "Monatsprämie (CHF)"))),
      el("tbody", {}, ...liste.map((f) => el("tr", {}, el("td", {}, chf(f, { dezimal: false }) + (f === regel[fz.gruppe].ordentlicheFranchise ? " (ordentlich)" : "") + (gv && +gv.franchise === f ? " – aktuell" : "")), el("td", {}, prInput(f)))))),
  ];
  rechnen();
  return [...kopf, ergebnis,
    el("details", {}, el("summary", {}, "Grundlagen"),
      el("ul", { className: "list" },
        el("li", {}, `Selbstbehalt ${regel[fz.gruppe].selbstbehaltProzent} % der Kosten über der Franchise, höchstens ${chf(regel[fz.gruppe].selbstbehaltMax, { dezimal: false })} pro Jahr.`),
        ...(regel.hinweise ?? []).map((h) => el("li", {}, h))),
      quellenListe(regel.quellen), el("p", { className: "muted" }, `Stand ${regel.stand}`))];
}

// ---------- Hausrat ----------
function hausratRechner(app) {
  const t = app.katalog.richtwerte?.hausrat;
  if (!t) return [el("p", { className: "muted" }, "Keine Richtwerte im Katalog (richtwerte.json).")];
  const jahr = Number(heuteIso().slice(0, 4));
  const pz = personenZahl(app.profil, t, jahr);
  if (!hz.geladen) {
    const gesp = app.profil?.wohnen?.hausratRechner;
    if (gesp) Object.assign(hz, { zimmer: gesp.zimmer ?? hz.zimmer, personen: gesp.personen ?? null, standard: gesp.standard ?? hz.standard, zusatz: { ...(gesp.zusatz ?? {}) }, reserveProzent: gesp.reserveProzent ?? null });
    hz.geladen = true;
  }
  const summe = versicherungssumme(app.policen);
  const ergebnis = el("div", { "aria-live": "polite" });
  const eingabe = () => ({ zimmer: hz.zimmer, personen: hz.personen ?? pz.personen, standard: hz.standard, zusatz: hz.zusatz, reserveProzent: hz.reserveProzent ?? t.reserveProzent });

  const rechnen = () => {
    const s = schaetzung(t, eingabe());
    const u = unterversicherung(s.total, summe);
    ergebnis.replaceChildren(...[
      el("table", { className: "stack" }, el("tbody", {},
        el("tr", {}, el("td", {}, `Richtwert ${s.richtwert.zimmer} Zimmer, ${s.richtwert.personen} Personen`), el("td", { className: "zahl" }, chf(s.richtwert.wert, { dezimal: false }))),
        el("tr", {}, el("td", {}, `Einrichtungsstandard (× ${s.faktor})`), el("td", { className: "zahl" }, chf(s.basis, { dezimal: false }))),
        el("tr", {}, el("td", {}, "Zusatzposten"), el("td", { className: "zahl" }, chf(s.zusatz, { dezimal: false }))),
        el("tr", {}, el("td", {}, `Reserve ${s.reserveProzent} %`), el("td", { className: "zahl" }, chf(s.reserve, { dezimal: false }))),
        el("tr", { className: "summe" }, el("td", {}, el("strong", {}, "Geschätzter Neuwert (gerundet)")), el("td", { className: "zahl" }, el("strong", {}, chf(s.total, { dezimal: false })))),
        el("tr", {}, el("td", {}, "Versicherungssumme laut Policen"), el("td", { className: "zahl" }, summe == null ? "nicht erfasst" : chf(summe, { dezimal: false }))))),
      s.richtwert.gekappt ? el("p", { className: "muted" }, "Mehr Personen als die Tabelle für diese Zimmerzahl vorsieht – höchster Wert der Zeile verwendet.") : null,
      u ? el("div", { className: `box ${u.quote < 0.9 ? "box-rot" : u.quote < 1 ? "box-gelb" : "box-ok"}` },
        u.quote >= 1 ? "Die Versicherungssumme deckt den geschätzten Neuwert."
          : `Möglicherweise unterversichert: Versicherungssumme ${u.prozent} % des geschätzten Werts (${chf(u.fehlbetrag, { dezimal: false })} zu wenig). Bei einem Schaden von ${chf(u.schaden, { dezimal: false })} würden ohne Verzicht auf Unterversicherung nur ${chf(u.entschaedigung, { dezimal: false })} bezahlt.`)
        : null,
      el("div", { className: "row" }, button("Als Neuwert ins Profil übernehmen", async () => {
        const p = { ...PROFIL_STANDARD, ...(app.profil ?? {}) };
        const neu = { ...p, schemaVersion: 1, wohnen: { ...(p.wohnen ?? {}), hausratNeuwertChf: s.total, hausratRechner: { ...eingabe(), personen: hz.personen, am: heuteIso() } }, geaendert: heuteIso() };
        await writeJson(app.host, "_system/profil.json", neu, { wer: "hand", aktion: "profil.hausratRechner", details: chf(s.total, { dezimal: false }) });
        await datenNeuLaden(); await route(); meldung(`Neuwert ${chf(s.total, { dezimal: false })} im Profil gespeichert, Befunde neu berechnet.`, "ok");
      })),
      app.profil?.wohnen?.hausratNeuwertChf ? el("p", { className: "muted" }, `Im Profil gespeichert: ${chf(app.profil.wohnen.hausratNeuwertChf, { dezimal: false })}.`) : null].filter(Boolean));
  };

  const zimmerOpt = t.zeilen.map((z) => [z.zimmer, z.label ?? `${String(z.zimmer).replace(".", ",")} Zimmer`]);
  const zusatzInput = (z) => el("label", { className: "feld" }, z.name, el("input", { type: "number", min: 0, step: 500, value: hz.zusatz[z.id] ?? "", oninput: (e) => { hz.zusatz[z.id] = zahlOderNull(e.target.value) ?? 0; rechnen(); } }));
  rechnen();
  return [
    el("p", {}, "Schätzt den Neuwert des Hausrats nach Richtwerten. Die bestehende Prüfregel «Unterversicherung» vergleicht den Wert im Profil mit der Versicherungssumme."),
    t.verifizieren ? el("div", { className: "box box-gelb" }, "Richtwerte zu verifizieren: aus dem PDF-Text eines Versicherer-Formulars übernommen. Vor einem Entscheid mit der Quelle abgleichen.") : null,
    el("div", { className: "row filters" },
      el("label", { className: "feld" }, "Zimmer", el("select", { onchange: (e) => { hz.zimmer = +e.target.value; rechnen(); } }, ...zimmerOpt.map(([v, txt]) => el("option", { value: v, selected: v === hz.zimmer }, txt)))),
      el("label", { className: "feld" }, `Personen (Profil: ${String(pz.personen).replace(".", ",")})`, el("select", { onchange: (e) => { hz.personen = e.target.value === "" ? null : +e.target.value; rechnen(); } },
        el("option", { value: "", selected: hz.personen == null }, "wie Profil"), ...t.personenSpalten.map((v) => el("option", { value: v, selected: v === hz.personen }, String(v).replace(".", ","))))),
      el("label", { className: "feld" }, "Einrichtungsstandard", el("select", { onchange: (e) => { hz.standard = e.target.value; rechnen(); } }, ...t.standard.map((s) => el("option", { value: s.id, selected: s.id === hz.standard }, `${s.name} (× ${s.faktor})`)))),
      el("label", { className: "feld" }, "Reserve (%)", el("input", { type: "number", min: 0, max: 50, step: 1, value: hz.reserveProzent ?? t.reserveProzent, oninput: (e) => { hz.reserveProzent = zahlOderNull(e.target.value); rechnen(); } }))),
    pz.unsicher ? el("p", { className: "muted" }, `${pz.unsicher} Kind(er) ohne Geburtsjahr als ½ Person gezählt (unter 14 Jahren).`) : null,
    el("h3", {}, "Zusatzposten (Neuwert in CHF)"),
    el("div", { className: "row filters" }, ...t.zusatzposten.map(zusatzInput)),
    ergebnis,
    el("details", {}, el("summary", {}, "Grundlagen"), el("p", {}, t.titel), el("ul", { className: "list" }, ...(t.hinweise ?? []).map((h) => el("li", {}, h))),
      quellenListe([t.quelle]), el("p", { className: "muted" }, `Stand ${t.stand}`)),
  ];
}

export async function render(app) {
  return [
    el("h1", {}, "Rechner"),
    el("h2", { id: "franchise" }, "Franchise Grundversicherung"),
    ...franchiseRechner(app),
    el("h2", { id: "hausrat" }, "Hausrat: Versicherungssumme"),
    ...hausratRechner(app),
  ];
}
