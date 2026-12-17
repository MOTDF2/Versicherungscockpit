# Tests

- Nur synthetische Daten. Ausgangslage: `../app/beispiele/`
- Abnahmetest Regeln (Etappe 2): `police.beispiel.json` + `profil.beispiel.json` müssen genau die Befunde in `befunde.erwartet.json` ergeben
- Katalog-Test: alle Risiko-ids in Sparten existieren, alle Kündigungsregeln existieren, alle `var`-Pfade in Prüfregeln zeigen auf bekannte Sparten/Felder/Risiken
- Erweiterungstest (Etappe 1): `_vorlage.json` als `eigene/sparten/reise.json` speichern → Sparte erscheint ohne Codeänderung
- Test-PDFs (selbst erstellt, ohne echte Daten) in `tests/fixtures/`
- Dateizugriffe in Tests immer über `host/mock.js`; Ausführen: `node tests/app.test.mjs`
