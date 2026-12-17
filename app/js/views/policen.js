// M4 Policen (Basis): Liste mit Filtern, Detail mit Bausteinen, Deckungen, Fundstellen, Dokumenten.
import { el, button, balken, meldung } from "../util/dom.js";
import { chf, datum } from "../util/format.js";
import { spartenName } from "../main.js";

const filter = { sparte: "", status: "aktiv", versicherer: "" };
const STATUS_TEXT = { gedeckt: "gedeckt", teilweise: "teilweise", bedingt: "bedingt", nicht_gedeckt: "nicht gedeckt", unklar: "unklar" };
const betrag = (n) => (n == null ? "–" : chf(n, { dezimal: false }));
const fundstelle = (q) => (q ? [q.dokument, q.seite && "S. " + q.seite, q.ziffer && "Ziff. " + q.ziffer].filter(Boolean).join(", ") + (q.zitat ? ` – «${q.zitat}»` : "") : "keine Fundstelle");

function select(id, label, werte, wert, onchange) {
  const s = el("select", { id, onchange: (e) => onchange(e.target.value) }, el("option", { value: "" }, "alle"), ...werte.map(([v, t]) => el("option", { value: v, selected: v === wert }, t)));
  return el("label", {}, label, s);
}

function detail(app, p) {
  const out = [
    el("p", {}, el("a", { href: "#policen", onclick: () => sessionStorage.removeItem("vc-police") }, "← alle Policen")),
    el("h1", {}, `${p.versicherer?.name ?? "?"} · ${(p.bausteine ?? []).map((b) => spartenName(b.sparte)).join(" + ")}`),
    el("dl", { className: "facts" },
      ...[["Policen-Nr.", p.policeNr], ["Status", p.status], ["Laufzeit", `${datum(p.beginn)} – ${datum(p.ablauf)}`], ["Verlängerung", p.verlaengerung],
        ["Prämie", p.praemie ? `${chf(p.praemie.total)} ${p.praemie.periode === "jaehrlich" ? "jährlich" : p.praemie.periode ?? ""}, fällig ${p.praemie.faellig ?? "–"}` : "–"],
        ["Kündigung", p.kuendigung?.spaetestensEingang ? `spätestens ${datum(p.kuendigung.spaetestensEingang)} eintreffend, auf ${datum(p.kuendigung.naechsterTermin)}` : "–"],
        ["Hotline", p.versicherer?.hotline], ["Schaden-Hotline", p.versicherer?.schadenHotline], ["24h-Assistance", p.versicherer?.assistance24h],
        ["Versicherte Personen", (p.versichertePersonen ?? []).join(", ")]]
        .flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v || "–")])),
  ];
  for (const b of p.bausteine ?? []) {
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
      el("tbody", {}, ...(b.deckungen ?? []).map((d) => el("tr", { className: d.sicherheit === "unsicher" ? "gelb" : "" },
        el("td", {}, risikoName(d.risiko), d.bedingungen ? el("div", { className: "muted" }, d.bedingungen) : null, d.ausschluesse ? el("div", { className: "muted" }, "Ausschluss: " + d.ausschluesse) : null),
        el("td", { className: "dk dk-" + d.status }, STATUS_TEXT[d.status] ?? d.status),
        el("td", {}, betrag(d.summe)), el("td", {}, betrag(d.selbstbehalt)),
        el("td", {}, fundstelle(d.quelle)), el("td", {}, d.bestaetigt ? "ja" : "nein")))))));
  }
  if (p.praemienVerlauf?.length) out.push(el("h2", {}, "Prämienverlauf"), balken(p.praemienVerlauf.map((v) => ({ label: String(v.jahr), wert: v.total })), (v) => chf(v)));
  out.push(el("h2", {}, "Dokumente"));
  out.push(p.dokumente?.length ? el("ul", { className: "list" }, ...p.dokumente.map((d) => el("li", {}, `${d.typ} ab ${datum(d.gueltigAb)}, ${d.seiten ?? "?"} S.${d.scan ? ", Scan" : ""} – `,
    button("öffnen", async () => {
      const pfad = `${p._ordner}/dokumente/${d.datei}`;
      if (!(await app.host.exists(pfad))) return meldung(`Datei fehlt: ${pfad}`, "rot");
      window.open(await app.host.blobUrl(pfad), "_blank", "noopener");
    }, { sec: true })))) : el("p", { className: "muted" }, "Keine Dokumente."));
  if (p.notizen) out.push(el("h2", {}, "Notizen"), el("p", {}, p.notizen));
  if (p.offenePunkte?.length) out.push(el("h2", {}, "Offene Punkte"), el("ul", { className: "list" }, ...p.offenePunkte.map((x) => el("li", {}, x))));
  out.push(el("p", { className: "muted" }, `Ordner: ${p._ordner} · geändert ${p.geaendert?.replace("T", " ") ?? "–"} von ${p.geaendertVon ?? "–"}`));
  return out;
}

export async function render(app) {
  const gewaehlt = sessionStorage.getItem("vc-police");
  const p = gewaehlt && app.policen.find((x) => x.id === gewaehlt);
  if (p) return detail(app, p);

  const neu = () => { location.hash = "#policen"; window.dispatchEvent(new HashChangeEvent("hashchange")); };
  const sparten = [...new Set(app.policen.flatMap((x) => (x.bausteine ?? []).map((b) => b.sparte)))];
  const versicherer = [...new Set(app.policen.map((x) => x.versicherer?.name).filter(Boolean))].sort();
  const liste = app.policen.filter((x) =>
    (!filter.status || x.status === filter.status) &&
    (!filter.versicherer || x.versicherer?.name === filter.versicherer) &&
    (!filter.sparte || (x.bausteine ?? []).some((b) => b.sparte === filter.sparte)));

  return [
    el("h1", {}, "Policen"),
    el("div", { className: "row filters" },
      select("f-sparte", "Sparte", sparten.map((s) => [s, spartenName(s)]), filter.sparte, (v) => { filter.sparte = v; neu(); }),
      select("f-status", "Status", ["aktiv", "gekuendigt", "abgelaufen", "sistiert"].map((s) => [s, s]), filter.status, (v) => { filter.status = v; neu(); }),
      select("f-vers", "Versicherer", versicherer.map((v) => [v, v]), filter.versicherer, (v) => { filter.versicherer = v; neu(); })),
    liste.length ? el("table", { className: "stack" },
      el("thead", {}, el("tr", {}, ...["Versicherer", "Sparten", "Policen-Nr.", "Prämie", "Kündigung bis"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...liste.map((x) => el("tr", {},
        el("td", {}, el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); sessionStorage.setItem("vc-police", x.id); neu(); } }, x.versicherer?.name ?? x.id)),
        el("td", {}, (x.bausteine ?? []).map((b) => spartenName(b.sparte)).join(", ")),
        el("td", {}, x.policeNr ?? "–"),
        el("td", {}, x.praemie ? `${chf(x.praemie.total)} ${x.praemie.periode ?? ""}` : "–"),
        el("td", {}, datum(x.kuendigung?.spaetestensEingang))))))
      : el("p", { className: "muted" }, "Keine Policen für diesen Filter. Policen werden im Claude-Chat mit dem Skill eingelesen oder als police.json im Ordner policen/ abgelegt."),
  ];
}
