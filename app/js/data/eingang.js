// M2 Eingang: PDFs in _eingang prüfen (SHA-256, Duplikat, Text pro Seite, Scan) und Auftrag für den Claude-Chat.
import { readJson, writeJson, log } from "./store.js";
import { sha256 } from "../util/hash.js";
import { redact } from "../util/redact.js";
import { istBild, istHeic } from "../util/datei.js";
import { zeitstempel } from "../util/format.js";

export const INDEX = "_system/index.json";
export const TEXTE = "_system/eingang";        // geschwärzter Text je Eingangsdatei
const istPdf = (n) => /\.pdf$/i.test(n);

export async function ladeIndex(host) {
  return readJson(host, INDEX, { schemaVersion: 1, eingang: {} });
}

/** Alle bekannten Hashes aus Policen und Offerten: sha → "policen/<id>/<datei>". */
export function bekannteHashes(policen) {
  const m = new Map();
  for (const p of policen) for (const d of p.dokumente ?? []) if (d.sha256 && !/^0+$|^1+$/.test(d.sha256)) m.set(d.sha256, `${p._ordner ?? p.id}/dokumente/${d.datei}`);
  return m;
}

/**
 * Prüft jede PDF in _eingang. extrahiere(bytes) → {seiten, texte, scan} (pdf.js im Browser, Mock in Tests).
 * Schreibt geschwärzten Text mit Seitenmarken nach _system/eingang/<datei>.txt und Einträge in index.json.
 */
export async function pruefeEingang(host, { policen = [], extrahiere, mitSeitenmarken, schwaerzung } = {}) {
  const index = await ladeIndex(host);
  const bekannt = bekannteHashes(policen);
  const dateien = (await host.readdir("_eingang")).filter((e) => e.isFile && !e.name.startsWith("."));
  const aktuell = {}, hashes = new Map();
  for (const e of dateien) {
    const pfad = `_eingang/${e.name}`;
    const alt = index.eingang[e.name];
    try {
      const { size } = await host.stat(pfad);
      if (istHeic(e.name)) { aktuell[e.name] = { datei: e.name, status: "heic", groesse: size }; continue; }
      const foto = istBild(e.name);
      if (!foto && !istPdf(e.name)) { aktuell[e.name] = { datei: e.name, status: "kein-pdf", groesse: size }; continue; }
      if (alt && alt.groesse === size && (alt.status === "foto" ? !bekannt.has(alt.sha256) && !hashes.has(alt.sha256) : alt.status !== "fehler" && (await host.exists(alt.text ?? "-")))) { aktuell[e.name] = alt; hashes.set(alt.sha256, e.name); continue; }
      const bytes = await host.readBytes(pfad);
      const sha = await sha256(bytes);
      const eintrag = { datei: e.name, sha256: sha, groesse: size, geprueft: zeitstempel() };
      if (bekannt.has(sha)) Object.assign(eintrag, { status: "duplikat", duplikatVon: bekannt.get(sha) });
      else if (hashes.has(sha)) Object.assign(eintrag, { status: "duplikat", duplikatVon: `_eingang/${hashes.get(sha)}` });
      else if (foto) {
        // Fotos: kein Text, keine Schwärzung möglich. Claude liest das Bild im Chat direkt.
        Object.assign(eintrag, { status: "foto", seiten: 1 });
        await log(host, "app", "eingang.geprueft", pfad, "Foto");
      } else {
        const x = await extrahiere(bytes);
        const r = redact(mitSeitenmarken(x.texte), schwaerzung);
        const text = `${TEXTE}/${e.name}.txt`;
        await host.mkdirp(TEXTE);
        await host.writeText(text, r.text);
        Object.assign(eintrag, { status: x.scan ? "scan" : "neu", seiten: x.seiten, scan: x.scan, text, geschwaerzt: r.treffer });
        await log(host, "app", "eingang.geprueft", pfad, `${x.seiten} Seiten${x.scan ? ", Scan" : ""}`);
      }
      hashes.set(sha, e.name);
      aktuell[e.name] = eintrag;
    } catch (err) {
      aktuell[e.name] = { datei: e.name, status: "fehler", fehler: err.message };
    }
  }
  const neuIndex = { ...index, schemaVersion: 1, geaendert: zeitstempel(), eingang: aktuell };
  if (JSON.stringify(neuIndex.eingang) !== JSON.stringify(index.eingang)) await writeJson(host, INDEX, neuIndex, { aktion: "index.aktualisiert" });
  return Object.values(aktuell).sort((a, b) => a.datei.localeCompare(b.datei, "de"));
}

/** Auftrag für den Claude-Chat (Skill versicherungs-check, Ablauf A). Nur Dateinamen und Pfade, geschwärzt. */
export function auftragEinlesen(eintraege, { datenordner = "Versicherungen", schwaerzung } = {}) {
  const neu = eintraege.filter((e) => ["neu", "scan", "foto"].includes(e.status));
  if (!neu.length) return "";
  const zeilen = neu.map((e) => `- _eingang/${e.datei} (${e.status === "foto" ? "FOTO – Bild direkt lesen, Werte als unsicher markieren" : `${e.seiten} S.${e.scan ? ", SCAN – PDF direkt lesen, Werte als unsicher markieren" : `, Text: ${e.text}`}`}, sha256 ${e.sha256.slice(0, 12)}…)`);
  const t = `Skill versicherungs-check, Ablauf A «Neue Unterlagen einlesen», Datenordner «${datenordner}».

Dateien:
${zeilen.join("\n")}

Vorgaben:
- Für Text-PDFs nur die geschwärzten Texte unter _system/eingang/ verwenden (Seitenmarken «=== Seite N ===» für Fundstellen), PDFs nur bei Scans öffnen. Fotos (JPG/PNG) direkt ansehen; mehrere Fotos desselben Dokuments zusammen auswerten, Fundstelle = Dateiname, Seite 1.
- Je Datei: Typ, Versicherer, Policen-Nr., Sparte(n), gültig ab, Zuordnung (bestehende Police mit gleicher Policen-Nr. oder neu).
- Felder gemäss Sparten-Definition und Deckungen je Risiko, jede Deckung mit Fundstelle {dokument, seite, ziffer, zitat ≤ 15 Wörter}; ohne Fundstelle sicherheit "unsicher".
- Erst Vorschlag als Tabelle zeigen, nach meinem OK schreiben: policen/<id>/police.json mit bestaetigt:false, geaendertVon "skill", sha256 im Eintrag dokumente[]; Datei nach policen/<id>/dokumente/<typ>_<gueltigAb>_<name>.<Endung> verschieben (Endung beibehalten), Text nach policen/<id>/texte/; je Änderung eine Zeile in _system/log.jsonl (wer "skill").
- Fotos eines Schadens oder Kaufbelege gehören zu einem Fall: nach faelle/<id>/belege/ verschieben, wenn der Fall eindeutig ist, sonst nachfragen.
- Nicht zuordenbar → _nicht-zugeordnet/. Bestätigen mache ich danach in der App.`;
  return redact(t, schwaerzung).text;
}
