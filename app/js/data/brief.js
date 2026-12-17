// M13 Kündigungsbrief-Vorlage. Platzhalter in [eckigen Klammern] für Absender und Adresse (keine Personendaten in der App erzeugt).
import { datum, heuteIso } from "../util/format.js";

export const ANLASS = { ordentlich: "ordentlich", praemie: "wegen Prämienerhöhung", schaden: "nach Schadenfall" };

export function kuendigungsbrief({ police, termin, anlass = "ordentlich", spartenNamen = [], heute = heuteIso() }) {
  const v = police.versicherer ?? {};
  const grund = {
    ordentlich: `Hiermit kündige ich den obengenannten Versicherungsvertrag fristgerecht auf den ${termin ? datum(termin) : "[Termin]"}.`,
    praemie: `Aufgrund der mitgeteilten Prämienerhöhung kündige ich den obengenannten Versicherungsvertrag auf den ${termin ? datum(termin) : "[Termin, an dem die neue Prämie gelten würde]"}.`,
    schaden: `Gestützt auf das Kündigungsrecht im Schadenfall kündige ich den obengenannten Versicherungsvertrag auf den ${termin ? datum(termin) : "[Termin laut AVB]"}.`,
  }[anlass];
  const brief = `[Vorname Name]
[Strasse Nr.]
[PLZ Ort]

Einschreiben
${v.name ?? "[Versicherer]"}
[Adresse des Versicherers laut Police]

[Ort], ${datum(heute)}

Kündigung Police Nr. ${police.policeNr ?? "[Policen-Nr.]"}${spartenNamen.length ? ` (${spartenNamen.join(", ")})` : ""}

Sehr geehrte Damen und Herren

${grund} Bitte bestätigen Sie mir die Kündigung und das Vertragsende schriftlich.

Freundliche Grüsse

[Unterschrift]
[Vorname Name]`;
  return brief;
}

export function briefHinweise({ police, k, anlass, istKrankenkasse }) {
  const h = [];
  if (k?.spaetestens && anlass === "ordentlich") h.push(`Muss spätestens am ${datum(k.spaetestens)} beim Versicherer eintreffen – eingeschrieben einige Tage früher senden.`);
  if (anlass !== "ordentlich") h.push("Frist für die ausserordentliche Kündigung steht in den AVB bzw. in der Mitteilung des Versicherers – vor dem Senden prüfen.");
  if (istKrankenkasse) h.push("Krankenkasse: erst kündigen, wenn die neue Versicherung die Aufnahme schriftlich bestätigt hat.");
  h.push("Kopie des Briefs und Einschreibe-Beleg aufbewahren; Dauerauftrag/LSV nach Vertragsende stoppen.");
  if (k?.sicherheit === "unsicher") h.push("Termin ist unsicher (keine vertragliche Frist erfasst) – in Police/AVB prüfen.");
  return h;
}
