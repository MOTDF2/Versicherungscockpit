// Kurzform des Versicherers für die Anzeige (Gregi-Vorgabe 19.12.2026): «KPT», «Sanitas», «Mobiliar» statt Firmenname.
// Vorrang hat versicherer.kurz aus police.json (setzt der Skill oder «Police bearbeiten»); sonst werden Rechtsform und
// Gattungswörter entfernt. Der volle Name (versicherer.name) bleibt für Briefe und Detailansicht erhalten.
const GATTUNG = [
  "AG", "SA", "S\\.A\\.", "GmbH", "Genossenschaft", "Gen\\.", "Holding", "Services", "Ltd\\.?", "Die", "La", "Le", "Compagnie",
  "Schweizerische", "Schweizer", "\\(Schweiz\\)", "Schweiz", "Suisse", "\\(Suisse\\)", "Allgemeine", "Basis",
  "Versicherungs-?Gesellschaft", "Versicherungsgesellschaft", "Lebensversicherungs-?Gesellschaft", "Versicherungen", "Versicherung",
  "Kranken- und Unfallversicherungen", "Kranken- und Unfallversicherung", "Gesundheitsversicherungen", "Gesundheitsversicherung",
  "Unfallversicherungen", "Unfallversicherung", "Assistance", "GMA", "Kranken-?Versicherungen", "Kranken-?Versicherung", "Krankenkasse", "Grundversicherungen", "Grundversicherung",
  "Zusatzversicherungen", "Zusatzversicherung", "Rechtsschutz-?Versicherungs-?Gesellschaft", "Assurances?", "Assicurazioni",
];
const MUSTER = new RegExp(`(^|[\\s,-])(?:${GATTUNG.join("|")})(?=$|[\\s,])`, "gi");

/** Kurzname aus { name, kurz }; null, wenn nichts bekannt ist (damit «?? Ersatz» greift). */
export function kurzname(v) {
  if (!v) return null;
  const kurz = String(v.kurz ?? "").trim();
  if (kurz) return kurz;
  const name = String(v.name ?? "").trim();
  if (!name) return null;
  let t = name, alt;
  do { alt = t; t = t.replace(MUSTER, " ").replace(/\s{2,}/g, " ").trim(); } while (t !== alt);
  t = t.replace(/^[\s,.-]+|[\s,.-]+$/g, "");
  return t || name;
}
