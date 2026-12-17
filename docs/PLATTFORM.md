# Plattform: Browser-App (PWA) mit Ordnerfreigabe, Claude über den Chat

Stand: 17.12.2026 · Entscheid: Variante 1 (kein Vollzugriff auf den PC)

## 1. Grundprinzip

- Die App ist eine **Progressive Web App**: HTML/CSS/JS ohne Build-Schritt, ES-Module, gehostet auf **GitHub Pages** (nur Code, keine Daten).
- Läuft in **Microsoft Edge oder Google Chrome am PC** (Windows). Firefox und Safari bieten keinen Ordnerzugriff.
- Als App installierbar (eigenes Fenster, Startmenü, offline über Service Worker).
- **Daten** liegen nur im lokalen Datenordner. Die App sieht ausschliesslich die Ordner, die du im Ordner-Dialog freigibst (Datenordner, optional Exportordner).
- **Claude** ist nicht in die App eingebaut. Analysen laufen im **Claude-Chat** (Desktop-App) mit dem Skill `versicherungs-check` und Ordnerfreigabe nur für den Datenordner. App und Skill arbeiten auf denselben Dateien.

## 2. Ordnerzugriff (File System Access API)

```js
const handle = await window.showDirectoryPicker({ id: "vc-daten", mode: "readwrite", startIn: "documents" }); // nur aus Klick
await idbSet("ordner:daten", handle);                 // Handle in IndexedDB merken
await handle.queryPermission({ mode: "readwrite" });  // "granted" | "prompt" | "denied"
await handle.requestPermission({ mode: "readwrite" });// nur aus Klick
```

- Umgesetzt in `app/js/host/fsa.js` (einheitliche Host-Schnittstelle, Pfade relativ zum freigegebenen Ordner). Tests über `host/mock.js`.
- **Dauerhafte Freigabe:** Bei installierter App bieten Edge/Chrome «Bei jedem Besuch zulassen» an. Ohne das fragt der Browser nach jedem Neustart einmal nach (Knopf «Ordner wieder freigeben»).
- **Atomar schreiben:** `createWritable()` schreibt in eine Hilfsdatei und ersetzt die Zieldatei erst bei `close()`.
- **Kein Papierkorb:** Die API kennt nur endgültiges Löschen (`removeEntry`). Deshalb verschiebt die App «Gelöschtes» nach `_papierkorb/<datum>/` im Datenordner. Endgültig löschen nur von Hand im Explorer.
- **Verschieben:** `FileSystemFileHandle.move()` (Chrome/Edge ab 110), sonst kopieren + entfernen.
- **PDF öffnen:** als `blob:`-URL in neuem Tab (Edge/Chrome-PDF-Viewer). «Im Explorer zeigen» gibt es nicht.
- Systemordner (Laufwerk C:\, Windows, Benutzerordner selbst) lässt der Browser nicht freigeben → Unterordner wie `Dokumente\Versicherungen` wählen.
- Kein Datei-Watcher → Eingang beim Start und bei Fensterfokus neu lesen (M2).

## 3. Sicherheit der Seite

- **Content Security Policy** (Meta-Tag in `index.html`): `default-src 'self'`, `connect-src 'self'`, keine Inline-Skripte, keine fremden Hosts. Die App kann technisch keine Daten ins Internet senden.
- **Bibliotheken lokal mitliefern** (z. B. `app/lib/pdfjs-<version>/`), nicht vom CDN. Versionen exakt, mindestens zwei Wochen alt, Lizenzdatei mitliefern.
- Werte aus Dateien nur per `textContent` einsetzen (`util/dom.js` → `el()`), nie `innerHTML` mit Daten.
- Service Worker cacht nur Dateien der App (gleicher Ursprung), nie Daten aus dem Ordner.

## 4. Was die Plattform kann und nicht kann

| Funktion | Umsetzung |
|---|---|
| Benachrichtigungen | `Notification`-API, nur solange die App offen ist. Zuverlässig: `Fristen.ics` im Kalender |
| Tray-Symbol | gibt es nicht; Zähler in der Seitenleiste |
| PDF/ICS erzeugen | lokal mit eigenem Code (`export/pdf.js`: Text-PDF mit Standardschrift Helvetica, WinAnsi; `data/fristen.js`: ICS) – keine Bibliothek |
| Export aufs Handy | Exportordner frei wählbar (z. B. OneDrive-Ordner); Übertragung aufs Handy von Hand oder über OneDrive |
| Claude | nur im Chat mit Skill; App bereitet Aufgaben vor und zeigt Ergebnisse |
| Websuche | im Chat (Skill), z. B. aktuelle Rechtslage |

## 5. Hosting und Versionierung

- Repository `MOTDF2/Versicherungscockpit` (**öffentlich**) – enthält nur Code, Katalog, synthetische Beispiele, Doku.
- GitHub Actions (`.github/workflows/pages.yml`): zuerst Datenprüfung (`scripts/pruefe-daten.mjs`) und Tests, dann wird nur `app/` auf GitHub Pages veröffentlicht.
- Lokal zusätzlich: Pre-Push-Hook (`git config core.hooksPath .githooks`).
- Eigene Suchmuster (echte Policen-Nummern, Namen) in `.privat-muster` – bleibt lokal (in `.gitignore`).
- GitHub-Konto: Zwei-Faktor-Anmeldung einschalten.

## 6. Lokal entwickeln

```
python -m http.server 8765 -d app      → http://localhost:8765
node tests/app.test.mjs                → Tests ohne Browser
node scripts/pruefe-daten.mjs          → Datenprüfung
```

## 7. Möglicher Ausbau (nur nach Rückfrage)

- Variante 2: lokaler Helfer mit `claude -p` (Claude Code CLI), damit die App Analysen selbst anstossen kann.
