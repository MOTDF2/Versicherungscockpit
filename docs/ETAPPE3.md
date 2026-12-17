# Etappe 3 – Claude (Fragen und Fälle)

Stand 17.12.2026, App 0.4.0

## Geändert
- **M7 Fragen** (`views/fragen.js`, `util/search.js`, `data/texte.js`): lokale BM25-Suche über `policen/*/texte/*.txt` (auch Archiv), Treffer mit Versicherer, Dokument, Seite und hervorgehobenem Auszug; «PDF öffnen» springt auf die Seite. «Frage für Claude kopieren» erzeugt den Auftrag für Ablauf B mit den angehakten Treffern als Fundstellen-Hinweise, geschwärzt.
- **M8 Fälle** (`views/faelle.js`, `data/fall.js`): Schadenfall und Simulation erfassen. Sachverhalt bleibt unverändert (App verweigert Umschreiben), Korrekturen nur als datierte Ergänzung. Checkliste aus den Sparten-Definitionen (über Hauptrisiko oder Beurteilung), Rückfragen beantworten, Meldung erfassen, Status, Abrechnung nachrechnen (min(Schaden, Summe) − Selbstbehalt, vorläufig aus der Police, solange keine Beurteilung vorliegt). Hinweis auf Fachperson/Ombudsman ab CHF 5'000 oder bei Ablehnung. Redlichkeitshinweis im Fall.
- «Auftrag für Claude kopieren» je Fall (Ablauf E); der Sachverhalt geht nicht über die Zwischenablage, Claude liest ihn aus `fall.json`.
- Skill: Abläufe B und E auf das Zusammenspiel mit der App angepasst. DATENMODELL 5 ergänzt (`ergaenzungen`, `risiko`, `rueckfragen`, `abrechnung.schadenChf`).
- Policen: Link «← alle Policen» repariert, Spalte «Versicherte Personen».
- Tests: 27 (neu: Suche, Schwärzung der Frage, Checkliste Velo-Diebstahl, Sachverhalt-Schutz, Nachrechnen, Auftrag).

## Unsicher / offen
- Die Suche findet nur Dokumente, deren Text unter `policen/<id>/texte/` liegt. Bei Policen, die vor Etappe 1 ohne Texte eingelesen wurden, ist die Suche leer → im Chat Texte nachziehen lassen.
- «PDF öffnen» mit `#page=N` funktioniert im eingebauten PDF-Viewer von Chrome/Edge; bei anderem Standard-Viewer öffnet die erste Seite.
- Schwelle CHF 5'000 für den Fachperson-Hinweis ist eine Annahme (Konstante in `data/fall.js`), keine Rechtsregel.

## Abnahme (SPEC 9)
5 der Testfragen aus SPEC 11 im Claude-Chat stellen (über «Fragen» → «Frage für Claude kopieren»), Antworten mit Fundstellen oder klarem «unklar».
