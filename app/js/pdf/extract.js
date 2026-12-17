// pdf.js lokal: Text pro Seite, Scan-Erkennung. Keine Verbindung nach aussen (Bibliothek liegt in app/lib).
const LIB = new URL("../../lib/pdfjs-6.5.438/", import.meta.url);
let pdfjs = null;

async function lade() {
  if (!pdfjs) {
    pdfjs = await import(new URL("pdf.min.mjs", LIB).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", LIB).href;
  }
  return pdfjs;
}

/** Weniger als so viele Zeichen pro Seite im Schnitt → vermutlich Scan (Bild ohne Text). */
export const SCAN_SCHWELLE = 40;

/** bytes: Uint8Array. Gibt { seiten, texte[], scan } zurück. */
export async function extrahiere(bytes) {
  const lib = await lade();
  const task = lib.getDocument({ data: bytes.slice(), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const texte = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      let zeile = "", out = [];
      for (const it of tc.items) {
        zeile += it.str;
        if (it.hasEOL) { out.push(zeile); zeile = ""; } else if (it.str && !/\s$/.test(it.str)) zeile += " ";
      }
      if (zeile.trim()) out.push(zeile);
      texte.push(out.map((z) => z.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim());
      page.cleanup();
    }
  } finally { await task.destroy(); }
  const zeichen = texte.reduce((s, t) => s + t.replace(/\s/g, "").length, 0);
  return { seiten: texte.length, texte, scan: texte.length > 0 && zeichen / texte.length < SCAN_SCHWELLE };
}

/** Text mit Seitenmarken gemäss DATENMODELL («=== Seite N ===»). */
export function mitSeitenmarken(texte) {
  return texte.map((t, i) => `=== Seite ${i + 1} ===\n${t}`).join("\n\n") + "\n";
}
