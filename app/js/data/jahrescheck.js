// M13 Jahrescheck (empfohlen Oktober/November): Punkte aus vorhandenen Daten, Auftrag für den Chat (Skill, Ablauf H).
import { heuteIso, datum } from "../util/format.js";
import { kuendigung, plusJahre, tageBis } from "./fristen.js";
import { redact } from "../util/redact.js";
import { kurzname } from "../util/versicherer.js";

/** Punkte: { id, titel, status: "ok" | "todo" | "info", text, link } */
export function jahrescheck({ policen = [], profil = null, befunde = [], fristen = [], katalog, heute = heuteIso() }) {
  const aktiv = policen.filter((p) => p.status === "aktiv");
  const punkte = [];
  const kvg = aktiv.filter((p) => (p.bausteine ?? []).some((b) => b.sparte === "kk_grund"));
  for (const p of kvg) {
    const k = kuendigung(p, katalog, heute);
    punkte.push({ id: "kvg:" + p.id, titel: `Grundversicherung ${kurzname(p.versicherer) ?? p.id}`, status: k?.spaetestens && tageBis(k.spaetestens, heute) <= 60 ? "todo" : "info", link: "#fristen",
      text: k?.spaetestens ? `Neue Prämie, Modell und Franchise prüfen. Wechsel auf ${datum(k.termin)}: Kündigung eintreffend bis ${datum(k.spaetestens)}.` : "Kündigungstermin unbekannt." });
  }
  if (!kvg.length) punkte.push({ id: "kvg", titel: "Grundversicherung", status: "info", text: "Keine Grundversicherung erfasst – falls vorhanden, Police einlesen.", link: "#eingang" });

  const zwoelf = fristen.filter((f) => f.art === "kuendigung" && f.tage != null && f.tage >= 0 && f.tage <= 365);
  punkte.push({ id: "kuendigungen", titel: "Kündigungstermine der nächsten 12 Monate", status: zwoelf.length ? "info" : "ok", link: "#fristen",
    text: zwoelf.length ? zwoelf.map((f) => `${f.titel}: bis ${datum(f.datum)}`).join("; ") : "Keine." });

  const alt = aktiv.filter((p) => p.beginn && !(p.bausteine ?? []).some((b) => ["kk_grund", "leben", "saeule_3a", "arbeitgeber_kollektiv"].includes(b.sparte)) && plusJahre(p.beginn, 2) <= heute);
  punkte.push({ id: "vvg3", titel: "Policen ab dem 3. Vertragsjahr (VVG-Kündigungsrecht)", status: alt.length ? "todo" : "ok", link: "#policen",
    text: alt.length ? `${alt.map((p) => kurzname(p.versicherer) ?? p.id).join(", ")} – Marktvergleich sinnvoll? Offerten in den Eingang legen.` : "Keine." });

  const steig = aktiv.filter((p) => { const v = [...(p.praemienVerlauf ?? [])].sort((a, b) => a.jahr - b.jahr).slice(-2); return v.length === 2 && v[1].total > v[0].total; });
  punkte.push({ id: "praemien", titel: "Prämienvergleich", status: steig.length ? "todo" : "ok", link: "#praemien",
    text: steig.length ? `Prämie gestiegen: ${steig.map((p) => kurzname(p.versicherer) ?? p.id).join(", ")}.` : "Keine Erhöhung erfasst." });

  const profilAlt = !profil?.geaendert || plusJahre(profil.geaendert, 1) < heute;
  punkte.push({ id: "profil", titel: "Profil aktuell?", status: profilAlt ? "todo" : "ok", link: "#luecken",
    text: profilAlt ? `Zuletzt geändert: ${profil?.geaendert ? datum(profil.geaendert) : "nie"}. Umzug, Fahrzeuge, Arbeit, Kinder, Reisen prüfen.` : `Geändert am ${datum(profil.geaendert)}.` });

  const offen = befunde.filter((b) => !b.quittiert);
  punkte.push({ id: "befunde", titel: "Offene Befunde", status: offen.some((b) => b.stufe === "rot") ? "todo" : offen.length ? "info" : "ok", link: "#luecken",
    text: offen.length ? `${offen.length} offen, davon ${offen.filter((b) => b.stufe === "rot").length} rot.` : "Keine." });

  const unbest = aktiv.reduce((s, p) => s + (p.bausteine ?? []).reduce((t, b) => t + (b.deckungen ?? []).filter((d) => !d.bestaetigt).length, 0), 0);
  punkte.push({ id: "unbestaetigt", titel: "Unbestätigte Deckungen", status: unbest ? "todo" : "ok", link: "#policen", text: unbest ? `${unbest} Deckung(en) noch nicht bestätigt.` : "Alle bestätigt." });

  const alleRegeln = [...(katalog.regeln.kuendigung ?? []), ...(katalog.regeln.fristen ?? []), ...(katalog.regeln.pruefung ?? [])];
  const pruefen = alleRegeln.filter((r) => r.verifizieren || (r.stand && plusJahre(`${r.stand}-01`, 1) < heute));
  punkte.push({ id: "regeln", titel: "Rechtsregeln aktuell?", status: pruefen.length ? "todo" : "ok", link: "#einstellungen",
    text: pruefen.length ? `${pruefen.length} Regel(n) zu prüfen (verifizieren oder Stand älter als 12 Monate): ${pruefen.map((r) => r.id).join(", ")}. Im Chat mit Websuche prüfen lassen.` : "Alle Regeln mit aktuellem Stand." });
  return punkte;
}

export function auftragJahrescheck(punkte, { datenordner = "Versicherungen", schwaerzung, heute = heuteIso() } = {}) {
  const offen = punkte.filter((p) => p.status !== "ok");
  const t = `Skill versicherungs-check, Ablauf H «Jahrescheck ${heute.slice(0, 4)}», Datenordner «${datenordner}».

Stand aus der App (${datum(heute)}):
${offen.map((p) => `- ${p.titel}: ${p.text}`).join("\n") || "- keine offenen Punkte"}

Vorgaben:
- Punkte der Reihe nach durchgehen, Fragen an mich stellen, wo Angaben fehlen.
- Regeln mit verifizieren oder altem Stand per Websuche prüfen; neue Quelle und Stand erst nach meinem OK in regeln.json (eigene) eintragen.
- Ergebnis als kurze Liste: was tun, bis wann, Fundstelle/Quelle.`;
  return redact(t, schwaerzung).text;
}
