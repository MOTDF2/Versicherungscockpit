// Prüfung der gelesenen Dateien: Was nicht lesbar ist oder nicht mitzählt, wird im Cockpit gemeldet statt verschwiegen.
import { hinweisePolice, POLICE_STATUS as STATUS } from "./schema.js";
import { periode } from "../util/periode.js";

/** [{ datei, text }] – fehler: beim Laden aufgetretene Fehler je Datei. */
export function dateiHinweise({ policen = [], offerten = [], fehler = [] }) {
  const out = fehler.map((f) => ({ datei: f.datei, text: String(f.text).replace(`EINVAL: ${f.datei}: `, "") }));
  for (const p of policen) {
    const datei = `${p._ordner}/police.json`;
    if (!STATUS.includes(p.status)) out.push({ datei, text: `Status «${p.status ?? "fehlt"}» unbekannt, Police zählt nirgends mit – erlaubt: ${STATUS.join(", ")}` });
    for (const text of hinweisePolice(p)) out.push({ datei, text });
  }
  for (const o of offerten) if (!periode(o.praemie?.periode)) out.push({ datei: `${o._ordner}/offerte.json`, text: `praemie.periode «${o.praemie.periode}» unbekannt, kein Prämienvergleich` });
  return out;
}
