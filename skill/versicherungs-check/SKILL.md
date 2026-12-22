---
name: versicherungs-check
description: Prüft und pflegt meine Versicherungen im Datenordner «Versicherungscockpit» (Policen, AVB, Offerten, Schadenfälle, Fristen, Schweiz). Verwenden bei Fragen zu eigenen Policen, Deckung, Selbstbehalt, Doppeldeckung, Lücken, Kündigung, Offertvergleich, neuen Versicherungsunterlagen, Aufträgen aus der App Versicherungs-Cockpit oder einem Schadenfall – auch wenn der Ordner nicht erwähnt wird.
---

# Versicherungs-Check

Arbeitet auf demselben Datenordner wie die Browser-App «Versicherungs-Cockpit». Die App ruft Claude nicht selbst auf: alle Analysen laufen hier im Chat. Geschriebene Dateien mit `geaendertVon: "skill"` und einer Zeile in `_system/log.jsonl` (`wer: "skill"`). Struktur und Schemas: siehe Abschnitt «Datenordner» unten; massgebend ist `docs/DATENMODELL.md` des Projekts, falls vorhanden.

## 1. Start

1. Datenordner finden: der im Chat freigegebene Ordner «Versicherungscockpit» (erkennbar an `_system/`, `policen/`, `_eingang/`); der Name steht auch in jedem Auftrag aus der App («Datenordner «…»»). Wenn nicht gefunden: nachfragen, nicht raten.
2. Lesen:
   - `_system/katalog/standard/` und `_system/katalog/eigene/` (Sparten, `risiken.json`, `regeln.json`; eigene überschreiben Standard per `id`)
   - `_system/profil.json`
   - `policen/*/police.json` (nur Status `aktiv`, ausser die Frage betrifft alte Verträge)
   - Bei Bedarf `policen/<id>/texte/*.txt` (Seitenmarken `=== Seite N ===`)
3. Wenn `texte/` fehlt, aber PDFs vorhanden sind: PDF direkt lesen.

## 2. Abläufe

### A Neue Unterlagen einlesen
Meist kommt ein Auftrag aus der App (Ansicht «Eingang» → «Auftrag kopieren») mit Dateiliste und Pfaden.
1. Dateien in `_eingang/` lesen. **Text-PDFs:** den von der App geschwärzten Text unter `_system/eingang/<datei>.txt` verwenden (Seitenmarken `=== Seite N ===`); das PDF nur öffnen, wenn der Text fehlt. **Scans:** PDF direkt lesen, alle Werte `sicherheit: "unsicher"`. **Fotos (JPG/PNG, `status: "foto"`):** Bild direkt ansehen, alle Werte `sicherheit: "unsicher"`; mehrere Fotos desselben Dokuments zusammen auswerten, Fundstelle = Dateiname, Seite 1. Fotos eines Schadens oder Kaufbelege nach `faelle/<id>/belege/` verschieben, wenn der Fall eindeutig ist, sonst nachfragen. Duplikate laut `_system/index.json` (`status: "duplikat"`) überspringen.
2. Je Datei: Typ (police, avb, nachtrag, praemienrechnung, praemienanpassung, offerte, schadenabrechnung, korrespondenz, sonstiges), Versicherer, Policen-Nr., Sparte(n), gültig ab
3. Zuordnung: bestehende Police (gleiche Policen-Nr.) oder neu; Offerten nach `offerten/`
4. Felder gemäss Sparten-Definition und Deckungen pro Risiko extrahieren – jede Deckung mit `quelle {dokument, seite, ziffer, zitat ≤ 15 Wörter}`; ohne Fundstelle `sicherheit: "unsicher"`
5. Vorschlag als Tabelle zeigen; **erst nach meiner Bestätigung** schreiben:
   - `policen/<id>/police.json` gemäss Schema, `schemaVersion: 1`, Deckungen `bestaetigt: false`, `geaendertVon: "skill"`, in `dokumente[]` den `sha256` aus `_system/index.json`
   - `praemie.periode` nur `jaehrlich`, `halbjaehrlich`, `vierteljaehrlich`, `zweimonatlich` oder `monatlich`; `praemie.total` = Betrag pro Periode, `bausteine[].praemie` immer pro Jahr. `kuendigung.vertraglicheFrist` als «3 Monate» oder «30 Tage»
   - `versichertePersonen` gleich schreiben wie im Profil (`haushalt.personen[].name`)
   - Bestehende Deckungen mit `bestaetigt: true` **nie überschreiben** – Abweichungen nur melden
   - Datei nach `policen/<id>/dokumente/<typ>_<gueltigAb>_<name>.<Endung>` verschieben (Endung beibehalten), Text von `_system/eingang/<datei>.txt` nach `policen/<id>/texte/<neuer name>.txt`
   - je Änderung eine Zeile in `_system/log.jsonl`: `{"zeit","wer":"skill","aktion","ziel","details"}`
6. Bestätigen macht Gregi in der App (Ansicht «Policen»)
7. Bei neuer AVB-Version oder Prämienanpassung zusätzlich Ablauf F

### B Frage beantworten («Wer zahlt, wenn …?»)
Meist kommt die Frage aus der App (Ansicht «Fragen» → «Frage für Claude kopieren») mit Fundstellen-Hinweisen aus der lokalen Suche (`policen/<id>/texte/<dokument>.txt`, Seite). Die Hinweise zuerst im Text prüfen, dann alle aktiven Policen und `_system/profil.json` berücksichtigen – auch Treffer, die die Suche nicht gefunden hat. Nur auf Unterlagen im Datenordner stützen; ohne Fundstelle klar «unklar» sagen.
Auf Wunsch als Simulation speichern: `faelle/<id>/fall.json` mit `art: "simulation"` (Schema wie E).
Antwortformat:
- **Kurzantwort** (1–2 Sätze)
- **Wer zahlt:** Police, Baustein, Reihenfolge bei mehreren (z. B. UVG vor Krankenkasse)
- **Limiten/Selbstbehalt**
- **Pflichten und Fristen** (Meldung, Polizeirapport, Kostengutsprache …)
- **Fundstellen:** `[Versicherer Sparte, Dokument, S. 12, Ziff. B3.2]`
- **Unklar:** was die Unterlagen nicht regeln und welche Info fehlt

### C Doppeldeckung und Lücken (Bericht)
1. Matrix Risiko × aktive Bausteine (inkl. versteckte: Arbeitgeber, Kreditkarten, Mitgliedschaften)
2. Doppeldeckung je nach `art` des Risikos:
   - `schaden`: Leistung insgesamt höchstens der Schaden → orange «Prämie evtl. sparen», mit Angabe der günstigeren/umfassenderen Deckung
   - `summe`: kumulierbar → blau «bewusst so?»
   - `gemischt`: in AVB prüfen → gelb
3. Prüfregeln aus `regeln.json` auswerten (Kontext gemäss Datenmodell Abschnitt 8)
4. Lücken aus Profil ableiten; fehlende Profilangaben erfragen statt annehmen
5. Ergebnis nach Ampel sortiert, je Punkt: Befund · Begründung · Fundstelle · Vorschlag · Sparpotenzial (falls bezifferbar)
6. Auf Wunsch `_system/befunde.json` aktualisieren

### D Offertvergleich
Die App vergleicht Prämie und Deckungen je Risiko selbst (Ansicht «Offerten»). Der Skill ergänzt, was die App nicht sieht (Klauseln, Ausschlüsse, Wartefristen), und schreibt nach meinem OK `vergleich.zeilen[]`, `vergleich.fazit`, `vergleich.erstellt` in `offerten/<id>/offerte.json`.
1. Offerte wie in A extrahieren, nach `offerten/<id>/` (offerte.json wie police.json plus `vergleichMit`, `gueltigBis`)
2. Synopse mit bestehender Police: Prämie, Summen, Selbstbehalte, Klauseln (Grobfahrlässigkeit, Neuwert/Zeitwert, Diebstahl auswärts, Assistance, Wartefristen), Ausschlüsse
3. Je Zeile: besser / gleich / schlechter / anders / unklar – Verschlechterungen zuerst
4. Fazit: lohnt sich der Wechsel? Frühester Kündigungstermin der bestehenden Police, Deckungsunterbruch vermeiden; bei Krankenzusatz: **erst kündigen, wenn die neue Versicherung schriftlich bestätigt ist**

### E Schadenfall und Simulation
Meist ist der Fall schon in der App erfasst (Ansicht «Fälle» → «Auftrag für Claude kopieren»); dann `faelle/<id>/fall.json` lesen und ergänzen, nicht neu anlegen.
1. Sachverhalt in meinen Worten übernehmen – **nie umformulieren, nichts weglassen, nichts hinzufügen**. `sachverhalt` und `ergaenzungen[]` in fall.json nie ändern.
2. Fehlende Angaben gezielt erfragen, die für die Deckung relevant sind (z. B. abgeschlossen? Ort? Datum? Wert?)
3. Beurteilung wie B
4. Checkliste Sofortmassnahmen und Unterlagen (aus Sparten-Definition und AVB)
5. Entwurf der Schadenmeldung: vollständig, sachlich, chronologisch; Belege aus `faelle/<id>/belege/` auflisten (Beschreibungen in `belege[]`). Das PDF mit Belegliste und Fotos erstellt die App («Schadenmeldung als PDF»)
6. Nach meiner Bestätigung in `faelle/<id>/fall.json` schreiben (atomar, Schema DATENMODELL 5):
   - `beurteilung[]`: `{policeId, baustein, risiko, status, summe, selbstbehalt, quelle {dokument, seite, ziffer, zitat}, sicherheit}` in der Reihenfolge der Leistungspflicht
   - `pflichten[]`: `{text, frist, erledigt: false, quelle}` – bestehende Punkte (auch erledigte) behalten, nur ergänzen
   - `rueckfragen[]`: `{frage, antwort: null}`; beantwortete Rückfragen beim nächsten Durchgang berücksichtigen
   - `meldung.entwurf` (nur Schadenfall, nicht Simulation), `verlauf[]` ergänzen, `geaendertVon: "skill"`, Zeile in `_system/log.jsonl`
7. Später: Abrechnung prüfen (Selbstbehalt, Limiten, Zeit-/Neuwert, Rechenfehler); die App rechnet aus `abrechnung` und `beurteilung` vor

**Redlichkeit:** Ich helfe, den Fall korrekt, vollständig und fristgerecht darzustellen und zeige, welche Vertragsanpassung solche Fälle künftig decken würde. Ich schlage keine Darstellung vor, die vom tatsächlichen Sachverhalt abweicht – das wäre Versicherungsbetrug und gefährdet die ganze Leistung. Bei hohen Beträgen oder Ablehnung: Fachperson oder Ombudsman der Privatversicherung erwähnen.

### F AVB alt/neu (Änderungs-Check)
Die App vergleicht automatisch, sobald eine Police zwei AVB-Fassungen (`dokumente[]` mit `typ: "avb"`, verschiedenem `gueltigAb`) und beide Texte unter `texte/` hat; gesenkte Limiten und erhöhte Selbstbehalte werden rot. Neue AVB deshalb als **zusätzliches** Dokument eintragen, die alte Fassung nicht ersetzen. Prämien je Jahr in `praemienVerlauf[]` nachführen.
1. Abschnitte nach Ziffern paaren
2. Liste Änderungen: Verbesserung / Verschlechterung / neutral, je mit Fundstelle alt und neu
3. Bei Verschlechterung oder Prämienerhöhung: Kündigungsrecht laut AVB und gesetzlich (regeln.json) mit Termin nennen

### G Neue Sparte anlegen
1. `_vorlage.json` aus dem Katalog als Basis
2. Felder, Risiken (bestehende ids verwenden, neue in `eigene/risiken.json`), Kündigungsregel, Notfall-Infos
3. Als `_system/katalog/eigene/sparten/<id>.json` speichern (nach Bestätigung)

### H Jahrescheck (empfohlen im Oktober/November)
Meist kommt der Auftrag aus der App (Ansicht «Jahrescheck» → «Auftrag kopieren») mit den offenen Punkten; diese zuerst abarbeiten.
- Grundversicherung: neue Prämie, Modell, Franchise, Kündigungsfrist (Eingang bis letzter Arbeitstag im November)
- Alle Kündigungstermine der nächsten 12 Monate
- Policen ab Vertragsjahr 3: Kündigungsrecht nach VVG nutzbar → Marktvergleich sinnvoll?
- Profil aktuell (Umzug, Fahrzeuge, Arbeit, Kinder, Reisen)?
- Offene Befunde und unbestätigte Daten
- Regeln mit `verifizieren: true` oder `stand` älter als 12 Monate per Websuche prüfen und Quelle nachführen

## 3. Fachregeln

- **Schaden- vs. Summenversicherung:** Schadenversicherungen (Hausrat, Haftpflicht, Heilungskosten, Rechtsschutz) zahlen höchstens den Schaden – Doppeldeckung bringt keine Mehrleistung. Summenversicherungen (Todesfallkapital, Invaliditätskapital, vereinbarte Taggelder) sind kumulierbar.
- **UVG und Krankenkasse:** Ab 8 Std./Woche beim selben Arbeitgeber besteht UVG-Deckung auch für Nichtberufsunfälle; dann kann die Unfalldeckung der Grundversicherung sistiert werden. Fällt die UVG-Deckung weg, muss sie wieder eingeschlossen werden.
- **Kündigung:** Regeln in `regeln.json` (KVG, VVG, Leben) – vertragliche Regel gilt, wenn günstiger. Immer Eingangsdatum beim Versicherer massgebend, eingeschrieben senden.
- **Aktualität:** Gesetzliche Werte (Fristen, 3a-Maximalbetrag, Franchisen) nicht aus dem Gedächtnis nennen. Aus `regeln.json` mit Stand, sonst per Websuche bei offizieller Quelle (fedlex, BAG, ESTV, ch.ch) prüfen und Quelle angeben.
- Ich bin kein Rechtsanwalt und kein Versicherungsbroker; bei Rechtsfragen mit grosser Tragweite eine Fachperson empfehlen.

## 4. Schreiben in den Datenordner

- Nur nach Bestätigung; vorher Änderungen als Liste zeigen
- JSON gemäss Schema, `schemaVersion` beibehalten, gültiges JSON prüfen
- Zuerst `datei.tmp` schreiben, dann umbenennen
- `geaendert` setzen, `geaendertVon: "skill"`, Zeile in `_system/log.jsonl` anhängen
- `bestaetigt: true`-Werte nie ohne ausdrückliche Rückfrage überschreiben
- Nie löschen. Alte Policen nach `archiv/` verschieben (nach Bestätigung)
- Nichts ausserhalb des Datenordners schreiben

## 5. Datenordner (Kurzfassung)

```
Versicherungen/
├─ _eingang/                neue PDFs
├─ _system/                 einstellungen.json, profil.json, katalog/{standard,eigene}/, befunde.json, log.jsonl
├─ policen/<id>/            police.json, dokumente/, texte/
├─ offerten/<id>/           offerte.json, dokumente/, texte/
├─ faelle/<id>/             fall.json, belege/
├─ archiv/
└─ _nicht-zugeordnet/
```

`police.json`: Kopfdaten (versicherer mit `name` = voller Firmenname und `kurz` = Kurzform wie «KPT», «Sanitas», «Mobiliar» – bei bestehenden Policen ohne `kurz` ergänzen, policeNr, beginn, ablauf, kuendigung, praemie) + `bausteine[]` (je `sparte`, `details`, `deckungen[]` mit `risiko`, `status`, `summe`, `selbstbehalt`, `quelle`, `sicherheit`, `bestaetigt`).

## 6. Stil

- Deutsch (Schweiz), «ss» statt «ß», CHF 1'234.50, Datum TT.MM.JJJJ
- Stichpunkte, klare Zwischentitel, keine Floskeln
- Versicherer immer in der Kurzform nennen (KPT, Sanitas, Mobiliar …), auch in Tabellen und Fundstellen; den vollen Firmennamen nur in Briefen und Kündigungen
- Unsicherheiten ausdrücklich nennen; nie raten
- Widersprüche zwischen Unterlagen melden und Lösungswege zeigen, bevor weitergearbeitet wird
