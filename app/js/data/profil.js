// Profil speichern, ohne Änderungen anderer (Skill im Chat) zu überschreiben.
import { readJson, writeJson, mische } from "./store.js";

export const PROFIL = "_system/profil.json";

/** alt = Profil, wie es beim Anzeigen geladen war (oder null). Ist die Datei nicht lesbar, wird nichts geschrieben. */
export async function speichereProfil(host, alt, neu, { wer = "hand", aktion = "profil.geaendert", details = "" } = {}) {
  const aktuell = await readJson(host, PROFIL, null);
  const p = aktuell ? mische(alt ?? {}, neu, aktuell, PROFIL) : neu;
  await writeJson(host, PROFIL, p, { wer, aktion, details });
  return p;
}
