# Versicherungs-Cockpit – Start

Stand: 17.12.2026 · Variante 1: Browser-App (PWA) ohne Vollzugriff, Claude über den Chat

## Entscheide

- **App:** Browser-App in Edge oder Chrome, als App installierbar. Sieht nur die Ordner, die du freigibst.
- **Claude:** im Claude-Chat mit dem Skill `versicherungs-check`, Ordnerfreigabe nur für den Datenordner.
- **Code:** GitHub `MOTDF2/Versicherungscockpit` (öffentlich, nur Code). Daten nie im Repository.
- **Handy:** Export (Notfallblatt.pdf, Uebersicht.pdf, Fristen.ics) in einen gewählten Ordner, Übertragung von Hand oder über OneDrive.
- **Notfallblatt:** Policen-Nummern und Hotlines, keine Beträge.

## Einrichten (einmalig)

1. Im Explorer einen leeren Ordner anlegen, z. B. `Dokumente\Versicherungen`.
2. In Edge oder Chrome die App öffnen: https://motdf2.github.io/Versicherungscockpit/
3. Ansicht «Einrichten»:
   1. «Ordner wählen» → `Versicherungen` → Bearbeiten erlauben
   2. «Struktur anlegen»
   3. «Als App installieren» (oder Browser-Menü ⋯ → Apps → «Diese Website als App installieren»)
   4. Beim nächsten Öffnen der App «Bei jedem Besuch zulassen» wählen, damit die Freigabe bleibt
   5. Optional Exportordner wählen (z. B. `OneDrive\Versicherungen-Handy`)
4. Skill im Claude-Chat: Ordner `skill/versicherungs-check` zippen und in Claude unter Einstellungen → Skills hinzufügen. Im Chat nur den Datenordner freigeben.

## Arbeiten

- Neue PDFs in `Versicherungen\_eingang\` ablegen.
- Im Claude-Chat: «Lies den Eingang ein» → Skill schlägt Werte vor, schreibt nach Bestätigung `police.json`.
- In der App: Übersicht, Policen, Fristen; unsichere Werte prüfen und bestätigen.

## Sicherheit

- GitHub-Konto mit Zwei-Faktor-Anmeldung schützen.
- Eigene Policen-Nummern oder Namen zeilenweise in `.privat-muster` im Projektordner eintragen (bleibt lokal). Die Datenprüfung vor jedem Push sucht danach.
- Bei lokaler Arbeit am Code einmalig: `git config core.hooksPath .githooks`.
