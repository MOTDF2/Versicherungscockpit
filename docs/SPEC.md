# Pflichtenheft: Versicherungs-Cockpit

Stand: 17.12.2026 · Version 1.1 (Variante 1: Browser-App/PWA, Claude über den Chat)

## 1. Ziel

Ein persönliches Werkzeug, das alle privaten Versicherungen an einem Ort führt, Policen und Bedingungen versteht und aktiv auf Doppeldeckungen, Lücken, Fristen und Änderungen hinweist. Claude beantwortet Fragen immer mit Fundstelle.

Nutzen:
- Überblick: was ist versichert, was kostet es, wann kann gekündigt werden
- Sparen: Doppeldeckungen erkennen (z. B. Unfalldeckung in der Krankenkasse trotz UVG über den Arbeitgeber)
- Sicherheit: Lücken erkennen, bevor ein Schaden passiert
- Im Schadenfall: wissen, wer zahlt, was zu tun ist und bis wann
- Bei Offerten und neuen Bedingungen: Verbesserungen und Verschlechterungen auf einen Blick

## 2. Rahmenbedingungen

| Punkt | Festlegung |
|---|---|
| Plattform | Windows-PC, Microsoft Edge oder Google Chrome; Claude-Desktop-App für Analysen |
| Bauform | Browser-App (PWA) auf GitHub Pages, als App installierbar, offline nutzbar; **kein Vollzugriff** auf den PC |
| Daten | Dateien in lokalem Datenordner; die App sieht nur die freigegebenen Ordner (Daten, Export) |
| Claude | im Claude-Chat mit dem Skill `versicherungs-check` und Ordnerfreigabe nur für den Datenordner (Claude-Abo, kein API-Schlüssel); keine Claude-Knöpfe in der App |
| Handy | Export (PDF, ICS) in einen frei gewählten Exportordner (z. B. OneDrive); Übertragung aufs iPhone von Hand oder über OneDrive |
| Notfallblatt | Policen-Nummern und Hotlines, **keine Beträge** |
| Versionierung | Git mit GitHub-Repository `MOTDF2/Versicherungscockpit` (öffentlich, **nur Code**); Datenprüfung vor jedem Push und in GitHub Actions |
| Sparten Start | Krankenkasse Grund (KVG), Krankenkasse Zusatz (VVG), Hausrat, Privathaftpflicht, Motorfahrzeug, Rechtsschutz, Säule 3a, Leben, Cyber |
| Versteckte Deckungen | Arbeitgeber (UVG, KTG, BVG), Kreditkarten, Mitgliedschaften |
| Erweiterung | neue Sparten als JSON-Datei, ohne Codeänderung |
| Sprache | Deutsch (Schweiz), CHF, TT.MM.JJJJ |

## 3. Architektur

```
┌──────────────── Browser-App (PWA, Edge/Chrome, GitHub Pages) ─────────────────┐
│  Views: Cockpit · Policen · Deckungsmatrix · Lücken · Fragen · Fälle ·        │
│         Offerten · Eingang · Fristen · Einstellungen · Einrichten             │
│  ──────────────────────────────────────────────────────────────────────────── │
│  Kern:  store (lesen/schreiben/log) · katalog (merge) · regeln (JSON-Logic) · │
│         pdf (pdf.js, lokal) · suche (BM25) · redact · export (PDF/ICS)        │
│  ──────────────────────────────────────────────────────────────────────────── │
│  Adapter: host/fsa.js (File System Access API)   host/mock.js (Tests)         │
└──────────────┬───────────────────────────────────────────────┬────────────────┘
               │ nur freigegebene Ordner                       │ nur Exportdateien
               ▼                                               ▼
   Datenordner «Versicherungen»                     Exportordner (z. B. OneDrive)
   (policen, offerten, faelle, _system)             Notfallblatt.pdf, Uebersicht.pdf, Fristen.ics
               ▲
               │ gleiche Dateien (Ordnerfreigabe im Chat)
   Claude-Chat + Skill «versicherungs-check» (Websuche möglich)
```

**Rollen:**
- **App** = Ordner, Übersicht, Prüfregeln, Fristen, Exporte, Anzeige der Ergebnisse; bereitet Aufträge an Claude als Text zum Kopieren vor
- **Skill im Chat** = alles mit Claude: Dokumente erkennen und extrahieren, Fragen, Fallbeurteilung, Offert- und AVB-Vergleich, Entwürfe, Pflege von Katalog und Regeln, aktuelle Rechtslage per Websuche

## 4. Module

Jedes Modul: Zweck · Funktionen · Claude · Abnahme.

### M1 Datenordner und Katalog
- Erster Start: Ordner im Ordner-Dialog freigeben (Vorschlag `Dokumente\\Versicherungen`), Struktur anlegen gemäss `DATENMODELL.md`; Freigabe in IndexedDB merken, bei Bedarf per Klick erneuern
- Standardkatalog aus `app/katalog/` nach `_system/katalog/standard/` kopieren (bei jeder neuen App-Version aktualisieren); `eigene/` nie anfassen
- Katalog laden: Standard + eigene, Merge per `id`
- **Abnahme:** Neue Datei `eigene/sparten/reise.json` erscheint nach «Katalog neu laden» bzw. Neustart als Sparte in Auswahl, Matrix und Notfallblatt – ohne Codeänderung

### M2 Eingang und Dokumentenerkennung
- App: `_eingang/` beim Start und bei Fensterfokus lesen; Knopf «Jetzt prüfen»
- App (lokal): pro PDF SHA-256 → Duplikat? → Text pro Seite (pdf.js) nach `texte/` → Scan? (kaum Text) markieren
- App: Auftrag «Eingang einlesen» als Text zum Kopieren in den Claude-Chat
- Skill im Chat (Ablauf A): Dokumenttyp, Versicherer, Policen-Nr., Sparte(n), Zuordnung; Extraktion der Felder + Deckungen pro Risiko mit Fundstelle; schreibt Vorschlag mit `bestaetigt: false`
- **Bestätigung in der App:** alle Werte editierbar, unsichere gelb; erst nach «Übernehmen» `bestaetigt: true`, Datei nach `policen/<id>/dokumente/` verschieben (umbenannt)
- Unbekannte Sparte → Claude schlägt eine Sparten-Definition vor → Nutzer bestätigt → `eigene/sparten/<id>.json`
- Nicht zuordenbar → `_nicht-zugeordnet/`
- **Abnahme:** Police + AVB einer Hausrat-/Haftpflicht-Kombipolice ergeben eine Police mit zwei Bausteinen, alle Deckungen mit Seitenangabe

### M3 Cockpit
- Kennzahlen: Jahresprämie total (auf ein Jahr umgerechnet), Anteil je Sparte (Balken), Veränderung zum Vorjahr
- Nächste Fristen (90 Tage), offene Fälle, neue Dokumente im Eingang
- Befunde-Ampel: rot (Lücke/Pflicht), orange (Doppeldeckung/Sparpotenzial), gelb (unsicher/zu prüfen), blau (Info)
- Unbestätigte Daten als Aufgabenliste
- **Abnahme:** alle Zahlen stimmen mit den `police.json` überein; Klick auf Befund führt zur Quelle

### M4 Policen
- Liste (filtern nach Sparte, Status, Versicherer), Detail mit Bausteinen, Deckungen, Dokumenten, Prämienverlauf (Grafik), Kündigungstermin, Notizen
- PDF öffnen (als blob: im PDF-Viewer des Browsers)
- Manuell bearbeiten; Status ändern; kündigen → Kündigungsbrief-Entwurf über den Skill (Auftrag kopieren) mit Termin; archivieren (Ordner verschieben)
- **Abnahme:** Änderung an einer Deckung wird mit `geaendertVon: "hand"` protokolliert

### M5 Deckungsmatrix und Doppeldeckung
- Matrix: Zeilen = Risiken (gruppiert), Spalten = aktive Bausteine (inkl. versteckte Deckungen)
- Zelle: gedeckt / teilweise / bedingt / nicht / unklar, Summe, Selbstbehalt; Hover/Klick → Fundstelle
- Doppeldeckung:
  - `art: schaden` und ≥ 2 Deckungen → **orange** «doppelt – Leistung nur einmal, Prämie evtl. sparen»
  - `art: summe` → **blau** «kumulierbar – bewusst so gewollt?»
  - Bedingte Deckung (z. B. Kreditkarte nur bei Zahlung mit Karte) → gestrichelt
- Prüfregeln aus `regeln.json` auswerten → `befunde.json`
- Befunde quittieren («bewusst so») mit Begründung
- **Abnahme:** Testdaten mit KVG-Unfalldeckung + UVG-NBU im Profil ergeben Befund `R-UVG-KVG-SISTIERUNG`

### M6 Lückenanalyse und Profil
- Profil-Assistent (Wohnen, Erwerb, Fahrzeuge, Velos/E-Bikes, Reisen, Haustiere, Wertsachen, Online-Einkäufe)
- Soll-Risiken aus Profil (Regeln) vs. Ist-Deckungen → rote Lücken mit Begründung
- Unterversicherung Hausrat: Neuwert laut Profil vs. Versicherungssumme
- **Lebensereignis-Check:** Umzug, neues Fahrzeug, Stellenwechsel/Pensum < 8 h, Pensionierung, Kind in Lehre, grosse Reise → Liste, was anzupassen ist
- **Abnahme:** Profil «E-Bike: 1», weder Velodiebstahl noch Diebstahl auswärts gedeckt → roter Befund `R-VELO-OHNE-DECKUNG`

### M7 Fragen an Claude
- Fragen stellt man im Claude-Chat; der Skill liest Policen, Profil und `texte/` direkt im Datenordner
- App-Ansicht «Fragen»: lokale Volltextsuche (BM25) über `texte/` mit Treffern Dokument/Seite; Knopf «Frage für Claude kopieren» (Frage + passende Fundstellen-Hinweise, geschwärzt)
- Antworten können als Fall gespeichert werden (Skill schreibt `faelle/<id>/fall.json`)
- Jede Antwort: Kurzantwort · wer zahlt · Selbstbehalt/Limit · Pflichten/Fristen · Fundstellen · Unsicherheiten
- Fundstellen in der App als Links → öffnet PDF (Seite im Text angezeigt)
- **Abnahme:** Frage «Kind beschädigt Handy eines Kollegen – wer zahlt?» nennt Privathaftpflicht mit Ziffer und Seite oder sagt klar «unklar»

### M8 Fall-Simulator und Schadenfall-Assistent
- Beurteilung, Rückfragen und Entwürfe macht der Skill im Chat (Ablauf E); die App zeigt Fall, Checkliste, Fristen und Status und rechnet Abrechnungen nach
- **Simulation:** Szenario eingeben → Beurteilung über alle Policen, ohne Speicherung als echter Fall
- **Schadenfall:**
  1. Sachverhalt im eigenen Wortlaut erfassen (wird nie umgeschrieben)
  2. Beurteilung: welche Police(n), Reihenfolge bei mehreren (z. B. UVG vor Krankenkasse), Selbstbehalte
  3. Checkliste Sofortmassnahmen und Pflichten aus Sparten-Definition + AVB (Meldefrist, Polizeirapport, Fotos, Belege, Schadenminderung)
  4. Rückfragen von Claude: fehlende Angaben, die für die Beurteilung relevant sind (z. B. «War das Velo abgeschlossen?»)
  5. Entwurf Schadenmeldung (vollständig, präzise, sachlich)
  6. Status bis Abschluss, Abrechnung erfassen und nachrechnen (Selbstbehalt, Zeit-/Neuwert, Limiten)
- Hinweisbox bei hohen Beträgen oder Ablehnung: Fachperson / Ombudsman der Privatversicherung
- **Redlichkeit:** siehe CLAUDE.md Regel 7. Hinweis im UI: «Angaben müssen der Wahrheit entsprechen; falsche Angaben gefährden die ganze Leistung.»
- **Abnahme:** Fall «Velo auswärts gestohlen» erzeugt Checkliste mit Polizeirapport und Meldefrist laut AVB

### M9 Offertvergleich
- Offerte in den Eingang → als Offerte erkannt → Vergleich mit bestehender Police derselben Sparte(n)
- Synopse: Prämie, Summen, Selbstbehalte, Klauseln (Grobfahrlässigkeit, Neuwert/Zeitwert, Diebstahl auswärts, Assistance …), Ausschlüsse
- Bewertung je Zeile: besser / gleich / schlechter / anders / unklar; schlechter = rot
- Fazit inkl. frühester Wechseltermin und Lücke beim Wechsel (keine Deckungsunterbrüche)
- **Abnahme:** Vergleich zeigt mindestens 1 Verschlechterung, wenn eine Testofferte einen höheren Selbstbehalt hat

### M10 Änderungs-Check neue Unterlagen
- Neue AVB-Version oder Prämienanpassung für bestehende Police erkannt → Vergleich alt/neu
- Ergebnis: Liste Verbesserungen/Verschlechterungen mit Fundstellen beider Versionen
- Prämienerhöhung → Hinweis «Kündigungsrecht laut AVB prüfen» mit Frist
- **Abnahme:** Testpaar AVB alt/neu mit gesenkter Limite ergibt roten Befund

### M11 Fristen und Benachrichtigungen
- Kündigungstermine berechnet aus Police + Kündigungsregel (`regeln.json`); vertragliche Regel aus Police hat Vorrang, wenn sie günstiger ist
- Weitere Fristen: Prämienfälligkeit, Offertgültigkeit, Schadenmeldefristen offener Fälle, Widerrufsfrist neuer Policen
- Erinnerungen 90/30/7 Tage: Browser-Benachrichtigung beim Start und solange die App offen ist; Zähler in der Seitenleiste; zuverlässig über `Fristen.ics` im Kalender
- **Abnahme:** Police mit Ablauf 31.12. und 3 Monaten Frist zeigt «spätestens 30.09.» und meldet sich ab 90 Tagen vorher

### M12 Handy-Export (automatisch, OneDrive)
- Exportordner: frei gewählter Ordner (eigene Ordnerfreigabe), z. B. `OneDrive\\Versicherungen-Handy`; Übertragung aufs Handy von Hand oder über OneDrive
- Bei jeder gespeicherten Änderung (verzögert 10 s) und auf Knopfdruck:
  - `Notfallblatt.pdf`: 1 Seite A4, gut lesbar auf dem Handy
    - oben gross: «Stand: TT.MM.JJJJ»
    - pro aktiver Police/Baustein: Sparte, Versicherer, **Policen-Nr.**, **Hotline, Schaden-Hotline, 24h-Assistance**, bei Krankenkasse zusätzlich die versicherte Person (Vorname), damit die Nummern zuordenbar sind
    - pro Sparte 2–3 Sofortmassnahmen aus dem Katalog
    - allgemeine Notrufnummern 112, 117, 118, 144, 1414 (Rega), 145 (Tox Info Suisse)
    - **keine Beträge** (keine Prämien, Summen, Selbstbehalte), keine AHV-Nr., keine Adressen, keine Geburtsdaten
  - `Uebersicht.pdf`: Policen, Prämien, Kündigungstermine, offene Befunde (ohne Dokumenttexte); Beträge abschaltbar (`einstellungen.export.uebersichtMitBetraegen`)
  - `Versicherungen.html` (ab 0.10.0): Lesekopie fürs Handy, statisch ohne Skripte; Notfall, Policen mit Deckungen und Fundstellen, Fristen, Befunde; abschaltbar (`einstellungen.export.lesekopie`), Beträge wie Übersicht
  - `Fristen.ics`: alle Fristen als Kalendereinträge
- Schreiben atomar (`createWritable` ersetzt erst bei `close()`), damit OneDrive nie eine halbe Datei synchronisiert
- Keine anderen Dateien in den Exportordner schreiben
- **Abnahme:** Änderung einer Hotline erscheint innert 1 Minute im PDF im Exportordner (App offen); das Notfallblatt enthält keinen einzigen CHF-Betrag (automatischer Test: kein «CHF» und keine Zahl mit Apostroph-Tausendertrennung im extrahierten Text)

### M13 Extras
- Prämienentwicklung über die Jahre (Grafik je Sparte)
- Jahresauszug Prämien für die Steuererklärung (PDF/CSV), getrennt nach Kategorien
- **Jahrescheck** (Knopf, im November empfohlen): Fristen Grundversicherung, Prämienvergleich, Profil aktuell?, offene Befunde, Policen älter als 3 Jahre (VVG-Kündigungsrecht)
- Kündigungsbrief-Vorlagen (Claude-Entwurf, Termin, Einschreiben-Hinweis)

### M14 Einstellungen und Datenschutz
- Datenordner, Exportordner, Export an/aus je Datei, Notfallblatt-Felder
- Schwärzung: AHV-Nr. (`756.xxxx.xxxx.xx`), IBAN, Kartennummern, optional Geburtsdaten, eigene Muster
- Schwärzung gilt für alle Texte, die die App zum Kopieren in den Chat vorbereitet; Vorschau vor dem Kopieren
- Ordnerfreigaben: Status anzeigen, Knopf «Ordner wieder freigeben»
- Backup: Kopie des Datenordners in einen weiteren freigegebenen Ordner (z. B. externe Festplatte), mit Datum im Ordnernamen; Code liegt auf GitHub

## 5. Claude-Integration (über den Chat)

### 5.1 Grundsätze (Skill `versicherungs-check`)
- Rolle: sachlicher Versicherungsanalyst für Schweizer Privatversicherungen, Deutsch (CH)
- Nur aus den Unterlagen im Datenordner ableiten; nichts aus dem Gedächtnis ergänzen, was Vertragsinhalt betrifft
- Jede Aussage zu Deckung/Leistung/Frist mit Fundstelle `{dokument, seite, ziffer, zitat ≤ 15 Wörter}`
- Wenn die Unterlagen etwas nicht klar regeln: ausdrücklich «unklar» und welche Info fehlt
- Schaden- vs. Summenversicherung unterscheiden
- Keine Formulierungen vorschlagen, die vom Sachverhalt abweichen
- Schreibt JSON gemäss `DATENMODELL.md`, neue Werte mit `bestaetigt: false`, protokolliert in `_system/log.jsonl` mit `wer: "skill"`

### 5.2 Zusammenspiel App ↔ Chat
- Im Claude-Chat (Desktop-App) nur den Datenordner freigeben, Skill installiert
- App bereitet Aufträge vor («Eingang einlesen», «Frage», «Fall beurteilen», «Offerte vergleichen», «AVB alt/neu», «Kündigung entwerfen») – Text mit Pfaden und Kontext, geschwärzt, Knopf «Kopieren»
- Skill schreibt Ergebnisse in den Datenordner; App zeigt sie beim nächsten Fokus an und lässt sie bestätigen
- Grosse AVB: App legt extrahierten Text mit Seitenmarken in `texte/` ab; der Skill sucht darin

## 6. Erweiterbarkeit

Neue Sparte (z. B. Reise, Gebäude, Tier):
1. `app/katalog/sparten/_vorlage.json` kopieren nach `Datenordner/_system/katalog/eigene/sparten/<id>.json`
2. Felder, Risiken, Kündigungsregel, Notfall-Infos ergänzen; neue Risiken in `eigene/risiken.json`
3. App neu laden → Sparte ist in Eingang, Matrix, Lücken, Notfallblatt verfügbar

Oder automatisch: unbekanntes Dokument → Claude erstellt Vorschlag → Bestätigung → gespeichert.

Neue Prüfregel: Eintrag in `eigene/regeln.json` mit JSON-Logic-Bedingung, Quelle und Stand.

## 7. Gestaltung

- Layout: Seitenleiste links (Ansichten mit Zählern), Inhalt rechts, min. 1000 px breit nutzbar, aber bis 720 px brauchbar
- Ruhige, sachliche Gestaltung (Typ «Zentralbank-Bulletin» aus dem Artefakt-Leitfaden: weiss, Tinte, ein tiefes Petrol als Akzent); Ampelfarben nur für Befunde
- Hell und dunkel
- App-Icon: Schild mit Häkchen, per Canvas gezeichnet
- Tastatur: `Ctrl+K` Suche, `Alt+N` neue Frage (`Ctrl+N` öffnet im Browser ein neues Fenster)

## 8. Sicherheit und Datenschutz

- App ohne Vollzugriff: sieht nur freigegebene Ordner; Claude im Chat nur mit Freigabe des Datenordners
- Der Exportordner enthält nur die drei Exportdateien, keine Dokumente; das Notfallblatt ohne Beträge
- Code auf GitHub (öffentlich), **nie Daten**: `.gitignore`, `scripts/pruefe-daten.mjs` (Pre-Push-Hook und GitHub Actions) prüft auf Datendateien, AHV-Nr., IBAN, Karten, Telefonnummern, CHF-Beträge und eigene Muster aus `.privat-muster`
- Keine Telemetrie, keine fremden Hosts: CSP `default-src 'self'`, Bibliotheken lokal mitgeliefert
- Löschen nur nach Bestätigung in `_papierkorb/` des Datenordners
- GitHub-Konto mit Zwei-Faktor-Anmeldung
- Alle Schreibvorgänge protokolliert

## 9. Etappen

| Etappe | Inhalt | Abnahme |
|---|---|---|
| **0 Machbarkeit** | Repo, GitHub Pages, Datenprüfung; PWA-Gerüst mit `host/fsa.js`; Test: Ordner freigeben, schreiben/lesen, Freigabe nach Neustart, Installation, offline, Benachrichtigung | Bericht aus «Einrichten → Bericht kopieren» |
| **1 Fundament** | M1, M2 (ohne Offerten), M3 (Basis), M4; Skill im Claude-Chat installieren | 3 echte Policen eingelesen (Skill) und in der App bestätigt |
| **2 Analyse** | M5, M6, Profil, Regeln | Beispieldaten ergeben genau `beispiele/befunde.erwartet.json`; Matrix vollständig |
| **3 Claude** | M7, M8 (über Skill im Chat) | 5 Testfragen aus Abschnitt 11 korrekt mit Fundstellen |
| **4 Vergleiche und Fristen** | M9, M10, M11 | Offertvergleich und AVB-Diff mit Testdokumenten |
| **5 Handy** | M12 | Notfallblatt auf dem iPhone offline lesbar |
| **6 Extras** | M13, Feinschliff | nach Bedarf |

Der Skill ist ab Etappe 1 nutzbar und kann den Datenordner schon füllen, bevor die App fertig ist.

## 10. Risiken und offene Punkte

| Risiko | Massnahme |
|---|---|
| Ordnerfreigabe muss erneuert werden (ohne «Bei jedem Besuch zulassen») | App installieren; Knopf «Ordner wieder freigeben» |
| Echte Daten im öffentlichen Repo | `.gitignore`, Datenprüfung lokal und in GitHub Actions, `.privat-muster` |
| Analysen nur mit Umweg über den Chat | Aufträge als Text zum Kopieren; später evtl. Variante 2 (lokaler Helfer) |
| Benachrichtigungen nur bei offener App | `Fristen.ics` im Kalender; Jahrescheck |
| Offline-Kopie in der OneDrive-App veraltet | Stand-Datum gross auf dem Notfallblatt; Hinweis in START.md |
| Gescannte PDFs (Bilder) | Seitenbilder an Claude, max. Seiten konfigurierbar; Hinweis «Scan – Werte prüfen» |
| Claude liest AVB falsch | Fundstellenpflicht, Bestätigungsdialog, `unsicher`-Markierung |
| Abo-Limits bei grossen Analysen | Textauswahl, Cache der Extraktionen, grosse Analysen über den Skill |
| Rechtsregeln veralten | `stand`-Feld; Jahrescheck verweist auf Skill mit Websuche |

## 11. Testfälle (Abnahme Etappe 3)

1. Velo am Bahnhof gestohlen (abgeschlossen) → Hausrat, Diebstahl auswärts, Selbstbehalt, Polizeirapport
2. Kind beschädigt Handy eines Kollegen → Privathaftpflicht, Urteilsfähigkeit, Selbstbehalt
3. Spitalaufenthalt auf Auslandreise → Grundversicherung (begrenzt), Zusatzversicherung Ausland, Kreditkarte, Reihenfolge
4. Freizeitunfall beim Wandern → UVG (Arbeitgeber) vor Krankenkasse; Hinweis Sistierung, falls Unfalldeckung eingeschlossen
5. Online gekauft, Ware nie geliefert → Cyber/Online-Einkauf, Rechtsschutz; Fristen
6. Marderschaden am Auto → Teilkasko, Selbstbehalt
7. Streit mit Vermieter um Kaution → Rechtsschutz (Mietrecht gedeckt?), Wartefrist
