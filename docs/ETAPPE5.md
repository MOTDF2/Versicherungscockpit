# Etappe 5 – Handy

Stand 17.12.2026, App 0.6.0

## Geändert
- **Eigener PDF-Erzeuger** (`export/pdf.js`): PDF 1.4 mit den Standardschriften Helvetica/Helvetica-Bold (WinAnsi, Umlaute, «», –, €), Zeilenumbruch nach Glyphenbreiten, Tabellen, mehrere Seiten, Fusszeile. Keine neue Bibliothek (statt pdf-lib laut PLATTFORM.md).
- **Notfallblatt.pdf** (`export/notfallblatt.js`): 1 Seite A4, «Stand» gross, Notrufnummern 112/117/118/144/1414/145, je aktive Police Sparten, Versicherer, Policen-Nr., Hotline/Schaden/24h-Assistance (fett, ohne Zeilenumbruch in der Nummer), bei Krankenkasse Vornamen der versicherten Personen, je Sparte bis 3 Sofortmassnahmen. Beträge, AHV-Nr., IBAN, Kartennummern, Geburtsdaten werden aus allen Texten entfernt. Schrift wird verkleinert, bis alles auf eine Seite passt.
- **Uebersicht.pdf** (`export/uebersicht.js`): aktive Policen mit Prämie pro Jahr (monatlich × 12 usw.), Total, Kündigung eintreffend bis, Fristen der nächsten 90 Tage, offene Befunde. Beträge abschaltbar.
- **Automatischer Export** (`export/export.js`, `main.js`): 10 s nach jeder gespeicherten Änderung, nach dem Laden (z. B. Änderungen des Skills) und auf Knopfdruck. Nur die 3 Dateien, nur wenn sich der Inhalt geändert hat, atomar ersetzt; Eintrag im Protokoll.
- **Einstellungen → Export fürs Handy**: Dateien einzeln ein/aus, Beträge in der Übersicht, automatisch ein/aus, «Jetzt exportieren», letzter Export.
- Tests: 37 (neu: PDF-Struktur, Notfallblatt ohne CHF/Apostroph-Zahlen, 1 Seite bei 14 Policen, Übersicht mit/ohne Beträge, Export nur bei Änderung).

## Unsicher / offen
- Die App kann nur schreiben, solange sie offen ist. Die Übertragung aufs iPhone erfolgt über OneDrive (Ordner in der OneDrive-App «offline verfügbar» machen) oder von Hand.
- Das Notfallblatt zeigt nur, was in den Policen erfasst ist: fehlende Hotlines zuerst in der App ergänzen.

## Abnahme (SPEC 9)
Notfallblatt auf dem iPhone offline lesbar. Zusätzlich M12: geänderte Hotline erscheint innert 1 Minute im PDF im Exportordner (Browser-Test: nach 3 s).
