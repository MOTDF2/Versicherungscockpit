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
