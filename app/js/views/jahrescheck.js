// M13 Jahrescheck.
import { el, button, meldung } from "../util/dom.js";
import { jahrescheck, auftragJahrescheck } from "../data/jahrescheck.js";
import { kopiereMitVorschau } from "../util/kopieren.js";
import { log } from "../data/store.js";

const SYMBOL = { ok: "✓", todo: "!", info: "i" };

export async function render(app) {
  const punkte = jahrescheck({ policen: app.policen, profil: app.profil, befunde: app.befunde, fristen: app.fristen, katalog: app.katalog });
  const offen = punkte.filter((p) => p.status === "todo").length;
  return [
    el("h1", {}, "Jahrescheck"),
    el("p", { className: "muted" }, "Empfohlen im Oktober/November, vor der Kündigungsfrist der Grundversicherung (Eingang bis letzter Arbeitstag im November)."),
    el("p", {}, offen ? `${offen} Punkt(e) zu erledigen.` : "Alles erledigt."),
    el("ul", { className: "jahrescheck" }, ...punkte.map((p) => el("li", { className: "jc-" + p.status },
      el("span", { className: "jc-symbol", "aria-hidden": "true" }, SYMBOL[p.status]),
      el("div", {}, el("strong", {}, p.titel), el("p", {}, p.text), p.link ? el("a", { href: p.link }, "öffnen") : null)))),
    el("div", { className: "row" }, button("Jahrescheck mit Claude (Auftrag kopieren)", async () => {
      const ok = await kopiereMitVorschau(auftragJahrescheck(punkte, { datenordner: app.host.name, schwaerzung: app.einstellungen?.schwaerzung }), { schwaerzung: app.einstellungen?.schwaerzung });
      if (ok) { await log(app.host, "hand", "jahrescheck.auftrag", "Zwischenablage", `${offen} offene Punkte`); meldung("Kopiert. Im Claude-Chat mit Zugriff auf den Datenordner einfügen.", "ok"); }
    })),
  ];
}
