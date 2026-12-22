# CLAUDE.md – Versicherungs-Cockpit

## Projekt

Persönliches Werkzeug zur Verwaltung aller privaten Versicherungen (Schweiz, Windows-PC).

- **App:** Browser-App (PWA) für Edge/Chrome am PC, gehostet auf GitHub Pages, als App installierbar. Zugriff nur auf die im Ordner-Dialog freigegebenen Ordner (File System Access API) – **kein Vollzugriff**. Keine Claude-Aufrufe in der App.
- **Skill:** `versicherungs-check` im Claude-Chat (Ordnerfreigabe nur Datenordner) – alle Analysen mit Claude. Arbeitet auf demselben Datenordner.

Massgebende Dokumente:
- `docs/SPEC.md` – was gebaut wird, Etappen, Abnahme
- `docs/DATENMODELL.md` – Datenordner und Schemas
- `docs/PLATTFORM.md` – Ordnerzugriff, CSP, Hosting, Einschränkungen
- `app/katalog/` – Sparten, Risiken, Regeln

## Sprache und Format

- UI-Texte und Doku: Deutsch (Schweiz), immer «ss», nie «ß»
- Bezeichner: Fachbegriffe deutsch (`police`, `sparte`, `deckung`, `baustein`), Technik englisch (`loadJson`, `render`)
- Beträge `CHF 1'234.50`, Datum `31.12.2026`, metrische Einheiten
- Rückmeldungen an mich: kurz, Stichpunkte, keine Floskeln. Unsicherheiten offen benennen. Logikfehler oder Widersprüche zur Spec melden und Lösungswege zeigen, **bevor** du weiterarbeitest.

## Arbeitsweise

- Etappenweise nach `docs/SPEC.md`. Vor jeder Etappe: kurzer Plan. Nach jeder Etappe: was geändert, was ich testen soll, was als Nächstes.
- Keine neuen Abhängigkeiten ohne Rückfrage. Bibliotheken **lokal mitliefern** unter `app/lib/<name>-<version>/` (kein CDN, CSP erlaubt nur `'self'`), Versionen exakt, mindestens zwei Wochen alt, Lizenz mitliefern.
- Nach jeder Änderung unter `app/`: `node scripts/sw-dateien.mjs` (Dateiliste für offline; ein Test prüft, ob sie aktuell ist).
- Kein Build-Schritt: ES-Module, mehrere Dateien. Veröffentlichung über GitHub Actions (nur Ordner `app/`).
- Versionierung: GitHub-Repository `MOTDF2/Versicherungscockpit` (**öffentlich**). Nach jeder abgeschlossenen Etappe ein Commit (`Etappe N: …`). Push auf `main` veröffentlicht die App.
- **Nur Code ins Git.** Datenordner, echte PDFs, Exporte nie einchecken. Vor jedem Push `node scripts/pruefe-daten.mjs` (läuft auch als Pre-Push-Hook und in GitHub Actions). Hook einrichten: `git config core.hooksPath .githooks`.

## Harte Regeln

1. **Datenhoheit:** Schreiben nur im gewählten Datenordner und im Exportordner. Nichts endgültig löschen: nur nach `_papierkorb/` im Datenordner verschieben (`store.inPapierkorb`), und nur nach Bestätigung per Knopf in der App.
2. **Bestätigte Daten** (`bestaetigt: true`) nie ohne Rückfrage überschreiben. Jede Änderung in `_system/log.jsonl` protokollieren (wer: app/skill/hand).
3. **Atomar schreiben:** zuerst `datei.tmp`, dann `rename`. JSON vor dem Schreiben gegen das Schema prüfen.
4. **Keine Markup-Injektion:** Werte aus Dateien, PDFs und Claude-Antworten nur per `textContent` oder escaped einsetzen. Markdown nur über DOMPurify 3.5.0 (Vorgaben in `docs/PLATTFORM.md`).
5. **Fundstellenpflicht:** Aussagen zu Deckungen nur mit Fundstelle (Dokument, Seite, Ziffer, kurzes Zitat). Ohne Fundstelle → `sicherheit: "unsicher"`, im UI gelb.
6. **Datenschutz:** Texte, die die App für den Claude-Chat vorbereitet, vorher schwärzen (AHV-Nr., IBAN, Kartennummern; weitere gemäss Einstellungen). Keine Verbindungen nach aussen (CSP). Keine echten Daten ins Repository.
7. **Redlichkeit:** Keine Funktion, die Sachverhalte von Schadenfällen umformuliert, um Leistungen zu erlangen, die dem tatsächlichen Sachverhalt nicht entsprechen. Erlaubt: vollständig, präzise und korrekt darstellen, Fristen und Pflichten einhalten, Abrechnungen prüfen, Vertragsanpassungen für die Zukunft aufzeigen.
8. **Erweiterbarkeit:** Sparten, Risiken und Regeln sind Daten (`app/katalog/`, plus eigene Ergänzungen im Datenordner). Keine spartenspezifischen `if`-Ketten im Code. Neue Sparte = neue JSON-Datei, ohne Codeänderung.
9. **Rechtsregeln** in `regeln.json` haben Quelle und Stand. Nicht aus dem Gedächtnis ergänzen. Neue Regeln nur mit Quelle (fedlex, BAG, Versicherer, Konsumentenschutz).

## Zielstruktur

```
app/                       wird veröffentlicht (GitHub Pages)
  index.html               Einstieg, CSP, Layout
  manifest.webmanifest     PWA
  sw.js                    Service Worker (offline, nur App-Dateien)
  icons/                   App-Icons (Schild mit Häkchen)
  css/app.css
  js/
    main.js                Start, Zustand, Routing (#cockpit, #policen …)
    host/fsa.js            File System Access API (Ordnerfreigabe)
    host/mock.js           In-Memory (Tests)
    data/store.js          lesen/schreiben, Validierung, Log, Papierkorb
    data/ordner.js         Struktur anlegen, Policen/Eingang lesen
    data/katalog.js        Standard + eigene Ergänzungen mergen, Katalog-Prüfung
    data/kennzahlen.js     Cockpit-Zahlen (rein, testbar)
    data/regeln.js         JSON-Logic auswerten (Etappe 2)
    pdf/extract.js         pdf.js: Text pro Seite, Scan-Erkennung (lokal)
    util/                  dom.js, format.js, redact.js, idb.js, search.js
    views/                 cockpit, policen, einrichten, einstellungen, matrix, luecken, fragen, faelle, offerten, eingang, fristen
    export/                notfallblatt.js, uebersicht.js, ics.js
  lib/                     Bibliotheken (lokal)
  katalog/                 Standardkatalog
  beispiele/               synthetische Beispieldaten
scripts/pruefe-daten.mjs   Datenprüfung vor Push
.githooks/pre-push
.github/workflows/pages.yml
skill/versicherungs-check/ Skill
tests/                     Tests mit synthetischen Daten
docs/
```

## Testen

- `node tests/app.test.mjs` – Logik ohne Browser über `host/mock.js`
- `node scripts/pruefe-daten.mjs` – keine echten Daten im Repo
- Lokaler Server: `python -m http.server 8765 -d app` → Edge/Chrome `http://localhost:8765`
- Nur synthetische Testdaten (`app/beispiele/`), nie echte Policen in `tests/`
