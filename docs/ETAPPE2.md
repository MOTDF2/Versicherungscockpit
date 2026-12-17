# Etappe 2 – Analyse: Bericht

Stand: 17.12.2026 · App-Version 0.3.0

## Geändert
- **JSON-Logic** (`data/jsonlogic.js`): eigene Auswertung ohne Bibliothek, Verhalten wie json-logic-js (inkl. `null`-Falle bei Vergleichen); unbekannte Operatoren werden beim Laden gemeldet
- **Kontext und Prüfregeln** (`data/regeln.js`): Kontext gemäss DATENMODELL 8; Prüfregeln aus `regeln.json`; generische Befunde: Doppeldeckung je Risiko nach Art (Schaden orange, Summe blau, gemischt gelb), bedingte Deckungen, unbestätigte/unsichere Werte je Police
- **befunde.json**: wird nur bei Änderung geschrieben; Quittierung mit Begründung bleibt, solange Regel, Bezug und zugrunde liegende Werte gleich sind (Fingerabdruck)
- **M5 Deckungsmatrix** (`views/matrix.js`): Risiken gruppiert × aktive Bausteine (versteckte Deckungen grau hinterlegt), Status, Summe, Selbstbehalt, «?» = für die Sparte typisch aber nicht erfasst, bedingt gestrichelt, Doppeldeckung als Zeilenrand, Zelle → Fundstelle und Sprung zur Police; Umschalter «alle Risiken»
- **M6 Lücken und Profil** (`views/luecken.js`): Befundliste mit Quittieren/Wiederöffnen, Profil-Assistent (Haushalt, Wohnen, Erwerb, Mobilität, Reisen, Besonderes), Lebensereignis-Check aus `katalog/lebensereignisse.json` (Umzug, Fahrzeug, Stellenwechsel/Pensum, Pensionierung, Kind in Lehre, grosse Reise) mit betroffenen Policen und aktuellen Befunden
- **Cockpit**: Ampel (rot/orange/gelb/blau) und die wichtigsten offenen Befunde; Klick führt zur Police, zur Matrix-Zeile oder zur Quelle (nur https-Links)

## Abnahme (automatisch geprüft)
- Beispieldaten ergeben genau `befunde.erwartet.json` (auch im Browser-Test mit ausgefülltem Profil)
- KVG-Unfalldeckung eingeschlossen + UVG-NBU → `R-UVG-KVG-SISTIERUNG`
- E-Bike ohne Velo-/Diebstahl-auswärts-Deckung → `R-VELO-OHNE-DECKUNG` (rot)
- Matrix zeigt mit «alle Risiken» alle 69 Risiken des Katalogs
- 18 automatische Tests grün

## Testen (am PC)
1. App neu laden (Version 0.3.0)
2. «Lücken und Profil» → Profil ausfüllen → speichern
3. Befunde prüfen; wo bewusst so: quittieren mit Begründung
4. «Deckungsmatrix» durchsehen: fehlende «?» im Chat nachfassen lassen (Skill, Ablauf C)

## Hinweise
- Regeln mit `verifizieren: true` (z. B. Heilungskosten Ausland, MFZ-Haftpflicht) zeigen «Regel vor Nutzung prüfen» – über den Skill mit Websuche bestätigen
- Lebensereignis-Texte sind Checklisten; rechtliche Aussagen verweisen auf Regeln mit Quelle in `regeln.json`

## Als Nächstes
- Etappe 3: M7 Fragen (lokale Suche in `texte/`, Frage für den Chat vorbereiten), M8 Fall-Simulator und Schadenfall-Assistent (Anzeige, Checkliste, Status, Abrechnung nachrechnen)
