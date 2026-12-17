# Etappe 1 – Fundament: Bericht

Stand: 17.12.2026 · App-Version 0.2.0

## Geändert
- **pdf.js 6.5.438** lokal unter `app/lib/` (Apache-2.0, Lizenz und Quelle mitgeliefert), ohne `eval`, ohne Fremdverbindung
- **M2 Eingang** (`data/eingang.js`, `views/eingang.js`): SHA-256, Duplikate (gegen Policen und innerhalb des Eingangs), Text pro Seite mit Seitenmarken, Scan-Erkennung, geschwärzter Text nach `_system/eingang/`, Cache in `_system/index.json`; Auftrag für den Claude-Chat zum Kopieren; Duplikate in den Papierkorb
- **M4** (`data/police.js`, `data/schema.js`): Deckung bestätigen/bearbeiten (bestätigte nur nach Rückfrage, `geaendertVon: "hand"`, Änderung im Log mit vorher → nachher), Police bearbeiten (Status, Hotlines, Kündigungstermine, Notizen), alle Deckungen mit Fundstelle bestätigen, archivieren (Ordner nach `archiv/`), Dokument in Papierkorb; Schema-Prüfung vor jedem Speichern und Hinweis bei abweichender Datei
- Eigener Dialog statt `confirm()`; Seitenleiste bleibt beim Scrollen stehen
- Skill Ablauf A auf das Zusammenspiel mit der App angepasst
- Tests: 12 automatische Tests; Browser-Test mit synthetischen PDFs (Text und Scan) in Headless-Chrome

## Testen (am PC)
1. App neu laden (Version 0.2.0 unten links)
2. Skill neu installieren (ZIP aus dem Projekt)
3. 1–3 echte Policen-PDFs in `_eingang` legen → «Eingang» → «Jetzt prüfen» → «Auftrag kopieren» → im Claude-Chat einfügen
4. Vorschlag im Chat prüfen und schreiben lassen → in der App «Policen» → Werte prüfen, bestätigen bzw. korrigieren

## Abnahme Etappe 1
- 3 echte Policen eingelesen und bestätigt (durch Gregi)

## Als Nächstes
- Etappe 2: Deckungsmatrix, Doppeldeckung, Prüfregeln (JSON-Logic, lokal), Profil-Assistent, Lücken
