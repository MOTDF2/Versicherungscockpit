# Etappe 6 – Extras und Datenschutz

Stand 17.12.2026, App 0.7.0

## Geändert
- **Prämien** (`views/praemien.js`, `data/praemien.js`): Entwicklung je Police als Balken (Prämienverlauf + aktuelle Jahresprämie), Veränderung in %. Jahresauszug je Jahr nach `steuerKategorie` der Sparte (neu im Katalog), Policen mit Bausteinen verschiedener Kategorien nach Baustein-Prämien aufgeteilt. Download als CSV (Excel, Semikolon, UTF-8) oder PDF.
- **Jahrescheck** (`views/jahrescheck.js`, `data/jahrescheck.js`): Grundversicherung (Frist), Kündigungstermine 12 Monate, Policen ab 3. Vertragsjahr, Prämienerhöhungen, Profil älter als 12 Monate, offene Befunde, unbestätigte Deckungen, Regeln mit `verifizieren` oder altem Stand. Auftrag für Claude (Ablauf H). Hinweis im Cockpit im Oktober/November.
- **Kündigungsbrief** im Policen-Detail: Vorlage (ordentlich, Prämienerhöhung, Schadenfall) mit berechnetem Termin, Platzhaltern für Absender/Adresse, Hinweisen (eintreffend bis, Einschreiben, Krankenkasse erst nach Aufnahmebestätigung). Kopieren oder als PDF herunterladen.
- **Schwärzung** (Einstellungen): AHV, IBAN, Karten, Geburtsdaten ein/aus, eigene Muster (regulärer Ausdruck, geprüft), Probefeld. **Vorschau vor jedem Kopieren** in den Chat (Eingang, Fragen, Fälle, Offerten, Jahrescheck) mit Anzahl geschwärzter Stellen.
- **Notfallblatt-Felder** einzeln abwählbar.
- **Backup**: ganzer Datenordner in einen weiteren freigegebenen Ordner, Unterordner `<Datenordner>-Backup-JJJJ-MM-TT`, Kontrolle der Dateianzahl, Protokoll. Im Ziel wird nichts gelöscht.
- Tests: 43.

## Entscheide / Annahmen
- Jahresauszug und Kündigungsbrief werden **heruntergeladen**, nicht in den Exportordner gelegt (SPEC M12: dort nur die drei Handy-Dateien).
- Die App sagt nichts zur steuerlichen Abzugsfähigkeit (keine Rechtsregel mit Quelle); die Einteilung ist nur eine Gruppierung.
- Kündigungsbrief ohne Personendaten: Absender und Adressen als Platzhalter.

## Abnahme
Nach Bedarf (SPEC 9).
