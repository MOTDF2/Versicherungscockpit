// Extrahierte Texte der Policen laden (policen/<id>/texte/*.txt) und durchsuchbar machen (M7).
import { seiten, baueIndex } from "../util/search.js";
import { kurzname } from "../util/versicherer.js";

/** Alle Seiten aller Texte der gegebenen Policen. */
export async function ladeSeiten(host, policen) {
  const out = [];
  for (const p of policen) {
    const ordner = `${p._ordner}/texte`;
    if (!(await host.exists(ordner))) continue;
    for (const e of await host.readdir(ordner)) {
      if (e.isDirectory || !e.name.endsWith(".txt")) continue;
      const text = await host.readText(`${ordner}/${e.name}`);
      const dokument = e.name.replace(/\.txt$/, "");
      for (const s of seiten(text)) out.push({ policeId: p.id, ordner: p._ordner, versicherer: kurzname(p.versicherer) ?? p.id, dokument, seite: s.seite, text: s.text, archiv: p._ordner.startsWith("archiv/") });
    }
  }
  return out;
}

export async function ladeIndex(host, policen) {
  const s = await ladeSeiten(host, policen);
  return { index: baueIndex(s), dokumente: new Set(s.map((x) => x.ordner + "/" + x.dokument)).size, seiten: s.length };
}
