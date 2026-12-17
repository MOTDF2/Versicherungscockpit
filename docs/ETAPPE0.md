# Etappe 0 – Machbarkeit (Variante 1: Browser-App)

Stand: 17.12.2026

## Erledigt
- Repository `MOTDF2/Versicherungscockpit` befüllt; GitHub Actions: Datenprüfung + Tests, danach Veröffentlichung von `app/` auf GitHub Pages
- PWA-Gerüst: Manifest, Service Worker (offline), Icons, CSP `default-src 'self'`
- `host/fsa.js`: Ordnerfreigabe mit gemerktem Handle (IndexedDB), erneute Freigabe per Klick, atomares Schreiben, Verschieben, «Papierkorb» im Datenordner
- M1: Ordnerstruktur anlegen, Standardkatalog nach `_system/katalog/standard/` kopieren, eigene Sparten/Risiken/Regeln mergen (inkl. `deaktiviert`), Katalog-Prüfung
- M3/M4 Basis: Cockpit (Jahresprämie, Anteile je Sparte, Vorjahr, Fristen 90 Tage, offene Bestätigungen), Policenliste mit Filtern, Detail mit Deckungen und Fundstellen
- Ansicht «Einrichten» mit Machbarkeitstest und «Bericht kopieren»
- Tests: `node tests/app.test.mjs` (8 Tests, u. a. Abnahme M1 «reise.json» und M3 «Kennzahlen = police.json»); Browser-Rauchtest in Headless-Chrome ohne Fehler
- Datenschutz: `.gitignore`, `scripts/pruefe-daten.mjs`, Pre-Push-Hook, `.privat-muster`

## Offen (auf dem PC zu testen)
- Ordnerfreigabe in Edge/Chrome, Installation, «Bei jedem Besuch zulassen», Benachrichtigung, Exportordner in OneDrive
- Bericht aus «Einrichten → Bericht kopieren» zurückmelden

## Nicht mehr verwendet
- Claude-Artefakt mit `desktop`/`sample` (erste Fassung von Etappe 0) – ersetzt durch diese Variante

## Ergebnis Test am PC (17.12.2026, Chrome 159, installierte App)
- Alle 8 Punkte «geht»: Ordnerzugriff, Datenordner, Schreiben/Lesen/Log, Freigabe nach Neustart, Installation, offline, Exportordner, Benachrichtigung
- Einschränkung des Tests: «Freigabe bleibt» prüft nur, ob die Freigabe ohne Rückfrage vorhanden ist; im Alltag beobachten
- **Entscheid:** weiter mit Variante 1
