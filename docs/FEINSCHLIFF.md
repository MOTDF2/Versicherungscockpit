# Feinschliff nach Etappe 6

## App 0.8.0 – 18.12.2026

- **Cockpit:** «Zu bestätigen» ist einklappbar (Standard eingeklappt, Zustand wird im Browser gemerkt).
- **Policen:** neuer Filter «Versicherte Person» (alle Namen aus `versichertePersonen`, plus «ohne Angabe» für Policen ohne erfasste Personen).
- **Deckungsmatrix:** nutzt die ganze Fensterbreite (ohne max. 1100 px) und die restliche Fensterhöhe (Tabelle scrollt intern, Kopfzeile und Risikospalte bleiben fix). Unter 760 px Breite wie bisher.
- **Fälle:** «Fall löschen» bzw. «Simulation löschen» unten im Detail. Nach Bestätigung wird `faelle/<id>/` samt Belegen nach `_papierkorb/<Datum>/faelle-<id>` verschoben (nie endgültig), Eintrag im Protokoll. Neu: `store.ordnerInPapierkorb`, `fall.fallInPapierkorb`.
- **Fristen:** kompakte Tabelle (kleinere Abstände, Spalte «Tage» rechtsbündig, Grundlage klein). Hinweise und «eintreffend bis … wirksam auf …» als Tooltip auf der Zeile.
- **Notfallblatt:** Notrufnummern als 6 Kacheln mit grosser Nummer. Je Versicherer ein Block: links Name, Sparten mit Policen-Nr. und versicherte Vornamen (Krankenkasse), rechts die Nummern. Gleiche Nummern werden zusammengefasst (z. B. «Hotline / Schaden»). Sofortmassnahmen unverändert. `notfallInhalt` liefert jetzt `versicherer` statt `eintraege`.
- Tests: 45.

## Vorschau-Artefakt – 18.12.2026

- Echte App mit synthetischen Beispieldaten als Claude-Artefakt «Versicherungs-Cockpit (Vorschau)», im Projekt sichtbar.
- Bau: `node scripts/artefakt.mjs` → `dist/vorschau/` (nicht im Git), danach alle Dateien als Artefakt neu veröffentlichen.
- Start über `scripts/vorschau/vorschau.js`: In-Memory-Ordner (`host/mock.js`), Daten aus `scripts/vorschau/daten.js`. In der App nur ein Haken in `main.js` (`globalThis.VC_VORSCHAU`), ohne Wirkung auf GitHub Pages.
- Im Artefakt: kein Ordnerzugriff, kein Speichern, kein Offline, keine Downloads. Neuladen setzt alles zurück.
- Nach jeder App-Änderung die Vorschau neu bauen und veröffentlichen.
