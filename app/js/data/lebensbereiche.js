// Deckungs-Ampel je Lebensbereich (rein, testbar). Bereiche aus katalog/lebensbereiche.json.
const RANG = ["rot", "orange", "gelb", "blau"];

/** Bereiche, zu denen eine Sparte gehört (Liste im Bereich oder Feld «lebensbereich» der Sparte). */
function bereicheDerSparte(katalog, sparteId) {
  const eigen = katalog.sparten.find((s) => s.id === sparteId)?.lebensbereich;
  return katalog.lebensbereiche.filter((b) => (b.sparten ?? []).includes(sparteId) || eigen === b.id).map((b) => b.id);
}

/** Bereiche eines Befunds: über die Police (deren Sparten) und über das Risiko (dessen Gruppe). */
export function bereicheDesBefunds(befund, katalog, policen) {
  const ids = new Set();
  const policeIds = [befund.bezug?.policeId, ...(befund.bezug?.policen ?? [])].filter(Boolean);
  for (const id of policeIds) for (const b of policen.find((p) => p.id === id)?.bausteine ?? []) bereicheDerSparte(katalog, b.sparte).forEach((x) => ids.add(x));
  const gruppe = befund.bezug?.risiko ? katalog.risiken.find((r) => r.id === befund.bezug.risiko)?.gruppe : null;
  if (gruppe) for (const b of katalog.lebensbereiche) if ((b.gruppen ?? []).includes(gruppe)) ids.add(b.id);
  return [...ids];
}

/**
 * Ampel je Bereich: schlimmste offene Befund-Stufe; ohne offene Befunde «gruen» (mit aktiver Police) bzw. «leer».
 * «gruen» heisst: keine offenen Befunde – nicht, dass alles gedeckt ist.
 */
export function bereichsAmpel(katalog, policen, befunde) {
  const aktiv = policen.filter((p) => p.status === "aktiv");
  const offen = befunde.filter((b) => !b.quittiert);
  return (katalog.lebensbereiche ?? []).map((bereich) => {
    const pol = aktiv.filter((p) => (p.bausteine ?? []).some((b) => bereicheDerSparte(katalog, b.sparte).includes(bereich.id)));
    const bf = offen.filter((b) => bereicheDesBefunds(b, katalog, policen).includes(bereich.id))
      .sort((a, b) => RANG.indexOf(a.stufe) - RANG.indexOf(b.stufe));
    const zaehl = Object.fromEntries(RANG.map((s) => [s, bf.filter((b) => b.stufe === s).length]));
    const stufe = bf.find((b) => b.stufe !== "blau")?.stufe ?? (pol.length ? "gruen" : "leer");
    return { id: bereich.id, name: bereich.name, stufe, policen: pol.length, befunde: bf, zaehl };
  });
}

/** Kurztext für die Kachel. */
export function ampelText(a) {
  if (a.stufe === "leer") return "keine Police erfasst";
  const teile = [];
  if (a.zaehl.rot) teile.push(`${a.zaehl.rot} ${a.zaehl.rot === 1 ? "Lücke" : "Lücken"}`);
  if (a.zaehl.orange) teile.push(`${a.zaehl.orange} doppelt/sparen`);
  if (a.zaehl.gelb) teile.push(`${a.zaehl.gelb} zu klären`);
  return teile.length ? teile.join(", ") : `${a.policen} ${a.policen === 1 ? "Police" : "Policen"}, keine offenen Befunde`;
}
