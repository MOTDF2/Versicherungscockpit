// Eigener, minimaler PDF-Erzeuger (PDF 1.4): Text in Helvetica/Helvetica-Bold (Standardschriften, WinAnsi), Linien, Flächen,
// Zeilenumbruch nach Glyphenbreiten, mehrere A4-Seiten. Keine Bibliothek, keine Einbettung von Schriften.
// Glyphenbreiten: Adobe Font Metrics der Standardschriften (1/1000 em), Zeichen 32–255 in Windows-1252.

const BREITEN = {
  normal: [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761, 556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500],
  fett: [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761, 556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0, 0, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556],
};

// Unicode → Windows-1252 für 0x80–0x9F
const CP1252 = { "€": 0x80, "‚": 0x82, "ƒ": 0x83, "„": 0x84, "…": 0x85, "†": 0x86, "‡": 0x87, "ˆ": 0x88, "‰": 0x89, "Š": 0x8a, "‹": 0x8b, "Œ": 0x8c, "Ž": 0x8e,
  "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "˜": 0x98, "™": 0x99, "š": 0x9a, "›": 0x9b, "œ": 0x9c, "ž": 0x9e, "Ÿ": 0x9f };

/** Text → Bytes in Windows-1252; nicht darstellbare Zeichen werden «?». */
export function kodiere(text) {
  const out = [];
  for (const ch of String(text ?? "").normalize("NFC")) {
    const c = ch.codePointAt(0);
    if (c === 0x2009 || c === 0x202f || c === 0xa0) out.push(0x20);
    else if (c >= 32 && c <= 126) out.push(c);
    else if (c >= 0xa0 && c <= 0xff) out.push(c);
    else if (CP1252[ch]) out.push(CP1252[ch]);
    else if (c === 0x2212) out.push(0x2d);
    else if (c !== 10 && c !== 13) out.push(0x3f);
  }
  return out;
}

/** Zeichen, die kodiere() durch «?» ersetzen müsste (ohne Doppelte). */
export const nichtDarstellbar = (text) => [...new Set([...String(text ?? "").normalize("NFC")].filter((c) => !/[?\r\n\t]/.test(c) && kodiere(c)[0] === 0x3f))];

export function breite(text, groesse, fett = false) {
  const t = BREITEN[fett ? "fett" : "normal"];
  return kodiere(text).reduce((s, b) => s + (t[b - 32] ?? 556), 0) * groesse / 1000;
}

/** Text in Zeilen mit maximaler Breite umbrechen (Wörter; überlange Wörter hart trennen). */
export function umbrechen(text, max, groesse, fett = false) {
  const zeilen = [];
  for (const absatz of String(text ?? "").split(/\r?\n/)) {
    let akt = "";
    for (const wort of absatz.split(/ +/)) {
      const versuch = akt ? akt + " " + wort : wort;
      if (breite(versuch, groesse, fett) <= max) { akt = versuch; continue; }
      if (akt) zeilen.push(akt);
      let w = wort;
      while (breite(w, groesse, fett) > max) {
        let i = w.length; while (i > 1 && breite(w.slice(0, i), groesse, fett) > max) i--;
        zeilen.push(w.slice(0, i)); w = w.slice(i);
      }
      akt = w;
    }
    zeilen.push(akt);
  }
  return zeilen;
}

const hex = (text) => "<" + kodiere(text).map((b) => b.toString(16).padStart(2, "0")).join("") + ">";
const zahl = (n) => (Math.round(n * 100) / 100).toString();
const farbe = (f) => (f ?? [0, 0, 0]).map((x) => zahl(x)).join(" ");

export const A4 = { breite: 595.28, hoehe: 841.89 };

/** Dokument mit Fluss-Layout: Cursor von oben nach unten, neue Seite bei Überlauf. */
export class PdfDokument {
  constructor({ rand = 42, titel = "" } = {}) {
    this.rand = rand; this.titel = titel; this.seiten = []; this.bilder = []; this.neueSeite();
  }
  get nutzbreite() { return A4.breite - 2 * this.rand; }
  neueSeite() { this.ops = []; this.seiten.push(this.ops); this.y = A4.hoehe - this.rand; }
  platz(h) { if (this.y - h < this.rand) { this.neueSeite(); return true; } return false; }
  text(x, y, t, { groesse = 10, fett = false, farbe: f } = {}) {
    this.ops.push(`BT /${fett ? "F2" : "F1"} ${zahl(groesse)} Tf ${farbe(f)} rg ${zahl(x)} ${zahl(y)} Td ${hex(t)} Tj ET`);
  }
  rechteck(x, y, b, h, f) { this.ops.push(`${farbe(f)} rg ${zahl(x)} ${zahl(y)} ${zahl(b)} ${zahl(h)} re f`); }
  linie(x1, y1, x2, y2, { dicke = 0.5, farbe: f = [0.7, 0.7, 0.7] } = {}) { this.ops.push(`${farbe(f)} RG ${zahl(dicke)} w ${zahl(x1)} ${zahl(y1)} m ${zahl(x2)} ${zahl(y2)} l S`); }
  /** Absatz im Fluss; gibt die Anzahl Zeilen zurück. */
  absatz(t, { groesse = 10, fett = false, farbe: f, einzug = 0, abstand = 2, breite: b, x } = {}) {
    const max = (b ?? this.nutzbreite) - einzug, lh = groesse * 1.25;
    const zeilen = umbrechen(t, max, groesse, fett);
    for (const z of zeilen) { this.platz(lh); this.y -= lh; this.text((x ?? this.rand) + einzug, this.y + groesse * 0.22, z, { groesse, fett, farbe: f }); }
    this.y -= abstand;
    return zeilen.length;
  }
  /** JPEG (RGB) im Fluss einfügen: pxB × pxH Pixel, gezeichnet in b × h Punkten. */
  bild(jpeg, pxB, pxH, b, h) {
    this.platz(h); this.y -= h;
    this.bilder.push({ jpeg, pxB, pxH });
    this.ops.push(`q ${zahl(b)} 0 0 ${zahl(h)} ${zahl(this.rand)} ${zahl(this.y)} cm /B${this.bilder.length} Do Q`);
  }
  abstand(h) { this.y -= h; }
  trennlinie() { this.platz(6); this.y -= 3; this.linie(this.rand, this.y, A4.breite - this.rand, this.y); this.y -= 3; }

  /** Tabelle: spalten [{titel, breite (Anteil), rechts}], zeilen [[...]] */
  tabelle(spalten, zeilen, { groesse = 9, kopfFarbe = [0.93, 0.95, 0.96] } = {}) {
    const gesamt = spalten.reduce((s, c) => s + c.breite, 0);
    const bx = spalten.map((c) => (c.breite / gesamt) * this.nutzbreite);
    const lh = groesse * 1.25, pad = 3;
    const zeile = (werte, fett, hinter) => {
      const umb = werte.map((v, i) => umbrechen(String(v ?? ""), bx[i] - 2 * pad, groesse, fett));
      const h = Math.max(...umb.map((u) => u.length)) * lh + 2 * pad;
      if (this.platz(h) && !fett) kopf();
      if (hinter) this.rechteck(this.rand, this.y - h, this.nutzbreite, h, hinter);
      let x = this.rand;
      umb.forEach((u, i) => {
        u.forEach((z, j) => {
          const w = spalten[i].rechts ? breite(z, groesse, fett) : 0;
          this.text(spalten[i].rechts ? x + bx[i] - pad - w : x + pad, this.y - pad - (j + 1) * lh + groesse * 0.22, z, { groesse, fett });
        });
        x += bx[i];
      });
      this.y -= h;
      this.linie(this.rand, this.y, A4.breite - this.rand, this.y, { dicke: 0.3 });
    };
    const kopf = () => zeile(spalten.map((c) => c.titel), true, kopfFarbe);
    kopf();
    for (const z of zeilen) zeile(z, false, null);
    this.y -= 6;
  }

  /** Fusszeile auf allen Seiten (z. B. «Seite 1/2»). */
  fusszeile(fn) {
    this.seiten.forEach((ops, i) => {
      const t = fn(i + 1, this.seiten.length);
      ops.push(`BT /F1 8 Tf 0.45 0.45 0.45 rg ${zahl(this.rand)} ${zahl(this.rand / 2)} Td ${hex(t)} Tj ET`);
    });
  }

  /** PDF als Uint8Array. */
  bytes() {
    const obj = [];
    const add = (s) => { obj.push(s); return obj.length; };
    const katalog = add(null), seitenBaum = add(null);
    const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const bilder = this.bilder.map(({ jpeg, pxB, pxH }, i) => {
      let s = ""; for (let k = 0; k < jpeg.length; k += 8192) s += String.fromCharCode(...jpeg.subarray(k, k + 8192));
      return `/B${i + 1} ${add(`<< /Type /XObject /Subtype /Image /Width ${pxB} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n${s}\nendstream`)} 0 R`;
    });
    const xobj = bilder.length ? ` /XObject << ${bilder.join(" ")} >>` : "";
    const kids = [];
    for (const ops of this.seiten) {
      const inhalt = ops.join("\n");
      const c = add(`<< /Length ${inhalt.length} >>\nstream\n${inhalt}\nendstream`);
      kids.push(add(`<< /Type /Page /Parent ${seitenBaum} 0 R /MediaBox [0 0 ${A4.breite} ${A4.hoehe}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${xobj} >> /Contents ${c} 0 R >>`));
    }
    obj[katalog - 1] = `<< /Type /Catalog /Pages ${seitenBaum} 0 R >>`;
    obj[seitenBaum - 1] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
    const info = add(`<< /Title ${hex(this.titel)} /Producer (Versicherungs-Cockpit) >>`);
    let s = "%PDF-1.4\n";
    const off = [];
    obj.forEach((o, i) => { off.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = s.length;
    s += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + off.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
    s += `trailer\n<< /Size ${obj.length + 1} /Root ${katalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
}
