// M9 Offertvergleich: Synopse Offerte vs. bestehende Police, Bewertung je Zeile, Fazit mit Wechseltermin.
import { el, button } from "../util/dom.js";
import { chf, datum } from "../util/format.js";
import { spartenName, route } from "../main.js";
import { vergleichsPolice, vergleiche } from "../data/offerten.js";
import { zurPolice } from "./befund.js";
import { kopiereMitVorschau } from "../util/kopieren.js";
import { kurzname } from "../util/versicherer.js";

const BEW_TEXT = { besser: "besser", gleich: "gleich", schlechter: "schlechter", anders: "anders", unklar: "unklar" };
const fundstelle = (q) => (q ? [q.dokument, q.seite && "S. " + q.seite, q.ziffer && "Ziff. " + q.ziffer].filter(Boolean).join(", ") : "");
const zeige = (id) => { if (id) sessionStorage.setItem("vc-offerte", id); else sessionStorage.removeItem("vc-offerte"); route(); };

function auftrag(app, o, p) {
  return `Skill versicherungs-check, Ablauf D «Offertvergleich», Datenordner «${app.host.name}».

Offerte: ${o._ordner}/offerte.json${p ? `\nBestehende Police: ${p._ordner}/police.json` : ""}

Vorgaben:
- Klauseln vergleichen, die die App nicht aus den Deckungen sieht (Grobfahrlässigkeit, Neu-/Zeitwert, Diebstahl auswärts, Assistance, Ausschlüsse, Wartefristen), jede Zeile mit Fundstelle beider Seiten.
- Nach meinem OK in offerte.json schreiben: vergleich.zeilen[] {thema, bestehend, offerte, bewertung (besser|gleich|schlechter|anders|unklar), quelle}, vergleich.fazit, vergleich.erstellt; Zeile in _system/log.jsonl (wer "skill").`;
}

function detail(app, o) {
  const p = vergleichsPolice(o, app.policen);
  const v = vergleiche(o, p, app.katalog);
  return [
    el("p", {}, el("a", { href: "#offerten", onclick: (e) => { e.preventDefault(); zeige(null); } }, "← alle Offerten")),
    el("h1", {}, `Offerte ${kurzname(o.versicherer) ?? o.id}`),
    el("p", { className: "muted" }, `${(o.bausteine ?? []).map((b) => spartenName(b.sparte)).join(" + ")} · gültig bis ${datum(o.gueltigBis)} · `,
      p ? el("a", { href: "#policen", onclick: (e) => { e.preventDefault(); zurPolice(p.id); } }, `verglichen mit ${kurzname(p.versicherer) ?? p.id}`) : "keine bestehende Police derselben Sparte gefunden"),
    el("div", { className: "row" },
      ...["besser", "gleich", "schlechter", "anders", "unklar"].map((b) => el("span", { className: "pill bew-" + b }, `${v.zaehl[b]} ${BEW_TEXT[b]}`))),
    el("div", { className: "scroll" }, el("table", { className: "stack synopse" },
      el("thead", {}, el("tr", {}, ...["Thema", "Bestehend", "Offerte", "Bewertung", "Fundstelle"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...v.zeilen.map((z) => el("tr", { className: "bew-" + z.bewertung },
        el("td", {}, z.thema, z.herkunft === "skill" ? el("span", { className: "muted" }, " (Skill)") : null),
        el("td", {}, z.bestehend ?? "–"), el("td", {}, z.offerte ?? "–"),
        el("td", {}, el("strong", {}, BEW_TEXT[z.bewertung] ?? z.bewertung)),
        el("td", {}, [fundstelle(z.quelleAlt), fundstelle(z.quelle)].filter(Boolean).join(" | ") || "–")))))),
    el("h2", {}, "Fazit"),
    v.fazit ? el("p", {}, v.fazit) : null,
    el("ul", { className: "list" }, ...v.hinweise.map((h) => el("li", {}, h))),
    el("div", { className: "row" }, button("Auftrag für Claude kopieren (Klauseln, Fazit)", async (b) => { if (await kopiereMitVorschau(auftrag(app, o, p), { schwaerzung: app.einstellungen?.schwaerzung })) b.textContent = "Kopiert"; }, { sec: true })),
  ];
}

export async function render(app) {
  const id = sessionStorage.getItem("vc-offerte");
  const o = id && app.offerten.find((x) => x.id === id);
  if (o) return detail(app, o);
  return [
    el("h1", {}, "Offerten"),
    el("p", { className: "muted" }, "Offerten-PDF in den Eingang legen; der Skill legt sie unter offerten/<id>/ ab. Die App vergleicht die Deckungen mit der bestehenden Police."),
    app.offerten.length ? el("table", { className: "stack" },
      el("thead", {}, el("tr", {}, ...["Versicherer", "Sparten", "Prämie", "gültig bis", "Bilanz"].map((h) => el("th", {}, h)))),
      el("tbody", {}, ...app.offerten.map((x) => {
        const v = vergleiche(x, vergleichsPolice(x, app.policen), app.katalog);
        return el("tr", {},
          el("td", {}, el("a", { href: "#offerten", onclick: (e) => { e.preventDefault(); zeige(x.id); } }, kurzname(x.versicherer) ?? x.id)),
          el("td", {}, (x.bausteine ?? []).map((b) => spartenName(b.sparte)).join(", ")),
          el("td", {}, x.praemie?.total != null ? chf(x.praemie.total) : "–"),
          el("td", {}, datum(x.gueltigBis)),
          el("td", {}, `${v.zaehl.besser} besser · ${v.zaehl.schlechter} schlechter · ${v.zaehl.unklar} unklar`));
      })))
      : el("p", { className: "muted" }, "Keine Offerten vorhanden."),
  ];
}
