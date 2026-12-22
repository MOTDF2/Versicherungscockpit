# Feinschliff nach Etappe 6

## App 0.8.0 – 18.12.2026

- **Cockpit:** «Zu bestätigen» ist einklappbar (Standard eingeklappt, Zustand wird im Browser gemerkt).
- **Policen:** neuer Filter «Versicherte Person» (alle Namen aus `versichertePersonen`, plus «ohne Angabe» für Policen ohne erfasste Personen).
- **Deckungsmatrix:** nutzt die ganze Fensterbreite (ohne max. 1100 px) und die restliche Fensterhöhe (Tabelle scrollt intern, Kopfzeile und Risikospalte bleiben fix). Unter 760 px Breite wie bisher.
- **Fälle:** «Fall löschen» bzw. «Simulation löschen» unten im Detail. Nach Bestätigung wird `faelle/<id>/` samt Belegen nach `_papierkorb/<Datum>/faelle-<id>` verschoben (nie endgültig), Eintrag im Protokoll. Neu: `store.ordnerInPapierkorb`, `fall.fallInPapierkorb`.
- **Fristen:** kompakte Tabelle (kleinere Abstände, Spalte «Tage» rechtsbündig, Grundlage klein). Hinweise und «eintreffend bis … wirksam auf …» als Tooltip auf der Zeile.
- **Notfallblatt:** Notrufnummern als 6 Kacheln mit grosser Nummer. Je Versicherer ein Block: links Name, Sparten mit Policen-Nr. und versicherte Vornamen (Krankenkasse), rechts die Nummern. Gleiche Nummern werden zusammengefasst (z. B. «Hotline / Schaden»). Sofortmassnahmen unverändert. `notfallInhalt` liefert jetzt `versicherer` statt `eintraege`.
- Tests: 45.

## App 0.9.0 – 18.12.2026

- **Doppeldeckung je Person:** `risiko.X.anzahl` zählt jetzt, wie oft *dieselbe* Person gedeckt ist (`regeln.anzahlJePerson`). Policen ohne `versichertePersonen` gelten für den ganzen Haushalt. Mehrere Grundversicherungen für verschiedene Personen sind damit keine Doppeldeckung mehr. Neu `anzahlBausteine` = alle deckenden Bausteine. Die Prüfregeln nutzen nur `anzahl == 0`, bleiben also gleich.
- **Deckungsmatrix:** Standard eine Spalte je Sparte; mehrere Policen derselben Sparte werden zusammengefasst (Kopf: Versicherer · Personen, Zelle: Status, «3 Policen» bzw. «versch.» bei unterschiedlichem Status, Details je Police im Dialog). Schalter «je Police eine Spalte» für die alte Ansicht. Filter «Versicherte Person» (zeigt deren Policen plus Haushaltspolicen).
- **Prämien:** Zusatzspalte «Veränderung zum Vorjahr» je Jahr (z. B. +2.0 %, bei Lücken «seit JJJJ»); Titel mit versicherten Personen.
- Vorschau: Grundversicherung je Person (zwei Kassen), Zusatz für Kinder, Prämienverlauf 2024–2026.
- Tests: 47.

## Vorschau-Artefakt – 18.12.2026

- Echte App mit synthetischen Beispieldaten als Claude-Artefakt «Versicherungs-Cockpit (Vorschau)», im Projekt sichtbar.
- Bau: `node scripts/artefakt.mjs` → `dist/vorschau/` (nicht im Git), danach alle Dateien als Artefakt neu veröffentlichen.
- Start über `scripts/vorschau/vorschau.js`: In-Memory-Ordner (`host/mock.js`), Daten aus `scripts/vorschau/daten.js`. In der App nur ein Haken in `main.js` (`globalThis.VC_VORSCHAU`), ohne Wirkung auf GitHub Pages.
- Im Artefakt: kein Ordnerzugriff, kein Speichern, kein Offline, keine Downloads. Neuladen setzt alles zurück.
- Nach jeder App-Änderung die Vorschau neu bauen und veröffentlichen.

## App 0.10.0 – 19.12.2026 (aus dem Marktvergleich, Punkte 2, 3, 7, 8)

- **Rechner** (neue Ansicht `#rechner`, `views/rechner.js`):
  - **Franchise Grundversicherung** (`data/franchise.js`): Monatsprämie je Franchise eintragen (priminfo.admin.ch, Offerte), erwartete Gesundheitskosten → Prämie + Kostenbeteiligung je Franchise, günstigste Franchise und Kostenbereiche, in denen jede Franchise am günstigsten ist. Knopf «Prämien schätzen» aus der aktuellen Grundversicherung unter Annahme des höchsten zulässigen Rabatts (70 % des zusätzlichen Risikos). Werte aus `regeln.json → kostenbeteiligung` (BAG, ch.ch). Eingaben werden nicht gespeichert. Spitalbeitrag nicht berücksichtigt.
  - **Hausrat** (`data/hausrat.js`): Richtwert nach Zimmern und Personen (Kinder unter 14 = ½), Einrichtungsstandard (× 0.7 / 1 / 1.3), Zusatzposten, Reserve 10 % → geschätzter Neuwert, Vergleich mit der Versicherungssumme, Beispiel Unterversicherung. «Als Neuwert ins Profil übernehmen» schreibt `profil.wohnen.hausratNeuwertChf` und `hausratRechner`; die Regel R-HAUSRAT-UNTERVERSICHERUNG greift dann. Richtwerte in `katalog/richtwerte.json` (Baloise-Formular 140.1173d 3.23, **verifizieren: true** – aus PDF-Text gelesen, Spaltenzuordnung wahrscheinlich, nicht sicher).
- **Deckungs-Ampel je Lebensbereich** im Cockpit (`data/lebensbereiche.js`, `katalog/lebensbereiche.json`): Gesundheit, Wohnen und Haftpflicht, Mobilität, Recht und Online, Reisen, Einkommen und Vorsorge. Farbe = schlimmste offene Befund-Stufe (Info zählt nicht), grün = keine offenen Befunde (nicht: alles gedeckt), grau = keine Police. Zuordnung über Risikogruppe und Sparten; eigene Sparte mit `"lebensbereich": "<id>"`. Klick → Lücken, gefiltert auf den Bereich.
- **Lesekopie `Versicherungen.html`** im Exportordner (`export/lesekopie.js`): statisch, ohne Skripte (CSP `default-src 'none'`), alle Werte escaped. Notrufe und Nummern (antippbar), Policen aufklappbar mit Details, Deckungen und Fundstellen (unsichere gelb), Fristen 120 Tage, offene Befunde. Notfallblatt-Felder und «Beträge» gelten auch hier. In den Einstellungen abschaltbar.
- Katalog: `katalog.json` verweist neu auf `lebensbereiche.json` und `richtwerte.json`; beide werden nach `_system/katalog/standard/` kopiert. Eigene Lebensbereiche: `_system/katalog/eigene/lebensbereiche.json`.
- Tests: 52.

## App 0.11.0 – 22.12.2026 (Prüfung der ganzen App, Pakete 1–3, Fotos, Schadenmeldung)

**Fehler behoben**
- Fensterwechsel verwirft keine ungespeicherten Eingaben mehr; neu gezeichnet wird nur bei geänderten Daten.
- Speichern mischt mit Änderungen des Skills (`store.mische`), Konflikte werden gemeldet statt überschrieben. Protokollzeilen laufen nacheinander.
- Unfalldeckung wird je Grundversicherung und Person geprüft, Lücken (Heilungskosten Ausland, Annullierung, Privathaftpflicht) je Person. Neu im Profil: «Unfall über Arbeitgeber» je Person. Neue Befunde `R-KVG-UNFALL-UNBEKANNT`, `G-PERSON` (Namen nicht zugeordnet).
- AVB-Vergleich paart mehrfach vorkommende Ziffern (Teil A/B) nach Ähnlichkeit.
- Cockpit und Policenliste nutzen die Fristen der Ansicht «Fristen».
- Eine Umrechnung der Prämienperiode (`util/periode.js`); Offerten werden pro Jahr verglichen; Vorjahr nur über Policen mit beiden Jahren.
- Kündigungsfristen in Tagen, Wochen, Jahren und Worten; Unlesbares ist «unsicher».
- Nicht lesbare Dateien, unbekannter Status oder Periode stehen im Cockpit und werden nie überschrieben.

**Weniger Fehlalarme**
- Klauseln und Grund- mit Zusatzversicherung gelten nicht als doppelt. Prämienerhöhungen unter 5 % nur als Info (Schwelle in den Einstellungen).
- «Zu bestätigen» zählt nur Unbestätigtes; Fundstelle beim Bearbeiten einer Deckung nachtragbar.

**Betrieb und Datenschutz**
- Cockpit: Warnung bei abgelaufener Exportfreigabe oder Exportfehler, Backup-Hinweis nach 30 Tagen, offene Fälle. `Ctrl+K` Suche, `Alt+N` neue Frage.
- Schwärzung: 20-stellige Nummern der Krankenkassenkarte, AHV-Nr. ohne Abstand davor.
- Offline ab dem ersten Start: `scripts/sw-dateien.mjs` erzeugt die Dateiliste `app/sw-dateien.js`.
- Franchise-Rechner: Hinweise auf 40 % Selbstbehalt bei gewissen Medikamenten und die geplante Mindestfranchise.

**Neu**
- Fotos (JPG, PNG, WebP) im Eingang, ungeschwärzt für den Chat; HEIC mit Hinweis. «zu Fall legen» verschiebt PDFs und Fotos zu den Belegen eines Falls.
- Belege im Fall hinzufügen, beschreiben, entfernen. «Schadenmeldung als PDF»: Sachverhalt im Wortlaut, Belegliste, eingefügte Fotos ohne Metadaten; PDFs separat beilegen (`export/schadenmeldung.js`).
- Tests: 73.
