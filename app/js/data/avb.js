// M10 Änderungs-Check: zwei Fassungen (AVB alt/neu) Ziffer für Ziffer vergleichen. Eigene Diff-Logik, ohne Bibliothek.
import { seiten } from "../util/search.js";

const ZIFFER = /^\s*(?:Ziff(?:er)?\.?\s*)?([A-Z]?\d+(?:\.\d+)*)\s+(?=\S)/;

/** Text in Abschnitte nach Ziffern zerlegen: [{ ziffer, seite, text }]. Ohne erkennbare Ziffern: je Seite ein Abschnitt. */
export function abschnitte(text) {
  const out = [];
  let akt = null;
  for (const s of seiten(text)) for (const zeile of s.text.split(/\r?\n/)) {
    const m = zeile.match(ZIFFER);
    if (m) { akt = { ziffer: m[1], seite: s.seite, text: zeile.trim() }; out.push(akt); }
    else if (akt && zeile.trim()) akt.text += " " + zeile.trim();
  }
  if (out.length) return out;
  return seiten(text).map((s) => ({ ziffer: `S${s.seite}`, seite: s.seite, text: s.text.replace(/\s+/g, " ").trim() }));
}

/** Wort-Diff (LCS). Ergebnis: [{ typ: "gleich"|"neu"|"weg", text }]. */
export function wortDiff(a, b) {
  const x = a.split(/\s+/).filter(Boolean), y = b.split(/\s+/).filter(Boolean);
  if (x.length * y.length > 4e6) return [{ typ: "weg", text: a }, { typ: "neu", text: b }];
  const L = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  const push = (typ, w) => { const l = out[out.length - 1]; if (l?.typ === typ) l.text += " " + w; else out.push({ typ, text: w }); };
  let i = 0, j = 0;
  while (i < x.length && j < y.length) {
    if (x[i] === y[j]) { push("gleich", x[i]); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) push("weg", x[i++]);
    else push("neu", y[j++]);
  }
  while (i < x.length) push("weg", x[i++]);
  while (j < y.length) push("neu", y[j++]);
  return out;
}

/** CHF-Beträge in Reihenfolge: «CHF 5'000», «Fr. 200.–», «5 000 Franken». */
export function betraege(text) {
  const out = [];
  const re = /(?:CHF|Fr\.)\s*(\d{1,3}(?:['’ ]\d{3})*(?:\.\d{2})?|\d+)|(\d{1,3}(?:['’ ]\d{3})*|\d+)(?:\.[-–]|\.\d{2})?\s*(?:CHF|Franken)/g;
  let m;
  while ((m = re.exec(text))) out.push(Number((m[1] ?? m[2]).replace(/['’ ]/g, "")));
  return out;
}

const LIMITE = /limit|summe|höchst|maximal|bis zu|entschädigung/i;
const SB = /selbstbehalt|franchise|kostenbeteiligung/i;

/** Vergleich alt/neu. Ergebnis: { aenderungen: [{ ziffer, art, stufe, titel, alt, neu, diff }] } */
export function vergleicheFassungen(altText, neuText, { altName = "alt", neuName = "neu" } = {}) {
  const A = abschnitte(altText), N = abschnitte(neuText);
  const mapA = new Map(A.map((x) => [x.ziffer, x])), mapN = new Map(N.map((x) => [x.ziffer, x]));
  const reihenfolge = [...new Set([...N.map((x) => x.ziffer), ...A.map((x) => x.ziffer)])];
  const aenderungen = [];
  for (const z of reihenfolge) {
    const a = mapA.get(z), n = mapN.get(z);
    if (a && n && norm(a.text) === norm(n.text)) continue;
    const e = { ziffer: z, alt: a ? { dokument: altName, seite: a.seite, text: a.text } : null, neu: n ? { dokument: neuName, seite: n.seite, text: n.text } : null };
    if (!a) Object.assign(e, { art: "neu", stufe: "gelb", titel: `Ziff. ${z} neu` });
    else if (!n) Object.assign(e, { art: "entfallen", stufe: "orange", titel: `Ziff. ${z} entfallen` });
    else {
      e.diff = wortDiff(a.text, n.text);
      const ba = betraege(a.text), bn = betraege(n.text);
      Object.assign(e, { art: "geaendert", stufe: "gelb", titel: `Ziff. ${z} geändert` });
      if (ba.length && ba.length === bn.length) {
        const runter = ba.some((v, i) => bn[i] < v), rauf = ba.some((v, i) => bn[i] > v);
        if (SB.test(n.text) && rauf && !runter) Object.assign(e, { stufe: "rot", titel: `Ziff. ${z}: Selbstbehalt erhöht (${ba.join("/")} → ${bn.join("/")})` });
        else if (LIMITE.test(n.text) && runter && !rauf) Object.assign(e, { stufe: "rot", titel: `Ziff. ${z}: Limite gesenkt (${ba.join("/")} → ${bn.join("/")})` });
        else if (LIMITE.test(n.text) && rauf && !runter && !SB.test(n.text)) Object.assign(e, { stufe: "blau", titel: `Ziff. ${z}: Limite erhöht (${ba.join("/")} → ${bn.join("/")})` });
      }
    }
    aenderungen.push(e);
  }
  const rang = { rot: 0, orange: 1, gelb: 2, blau: 3 };
  aenderungen.sort((x, y) => rang[x.stufe] - rang[y.stufe]);
  return { aenderungen };
}
const norm = (s) => s.replace(/\s+/g, " ").trim();

/** Zwei jüngste AVB-Fassungen einer Police mit vorhandenem Text. */
export function avbPaar(police) {
  const avb = (police.dokumente ?? []).filter((d) => ["avb", "zusatzbedingungen"].includes(d.typ) && d.gueltigAb).sort((a, b) => a.gueltigAb.localeCompare(b.gueltigAb));
  const gleicheArt = avb.filter((d) => d.typ === "avb");
  const liste = gleicheArt.length >= 2 ? gleicheArt : avb;
  return liste.length >= 2 ? [liste[liste.length - 2], liste[liste.length - 1]] : null;
}

/** Für alle Policen mit zwei AVB-Fassungen den Vergleich rechnen (Texte aus texte/<datei ohne .pdf>.txt). */
export async function avbChecks(host, policen) {
  const out = [];
  for (const p of policen.filter((x) => x.status === "aktiv")) {
    const paar = avbPaar(p);
    if (!paar) continue;
    const pfad = (d) => `${p._ordner}/texte/${d.datei.replace(/\.pdf$/i, "")}.txt`;
    if (!(await host.exists(pfad(paar[0]))) || !(await host.exists(pfad(paar[1])))) continue;
    const r = vergleicheFassungen(await host.readText(pfad(paar[0])), await host.readText(pfad(paar[1])), { altName: paar[0].datei, neuName: paar[1].datei });
    out.push({ policeId: p.id, alt: paar[0], neu: paar[1], ...r });
  }
  return out;
}

/** Prämienerhöhung aus praemienVerlauf (letztes Jahr vs. Vorjahr). */
export function praemienErhoehung(police) {
  const v = [...(police.praemienVerlauf ?? [])].sort((a, b) => a.jahr - b.jahr);
  if (v.length < 2) return null;
  const [a, b] = v.slice(-2);
  return b.total > a.total ? { von: a.total, auf: b.total, jahr: b.jahr, prozent: Math.round(((b.total - a.total) / a.total) * 1000) / 10 } : null;
}
