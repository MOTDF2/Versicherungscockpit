# Etappe 4 – Vergleiche und Fristen

Stand 17.12.2026, App 0.5.0

## Geändert
- **M11 Fristen** (`data/fristen.js`, `views/fristen.js`): Kündigungstermine aus Police + Kündigungsregel (VVG, KVG, vertraglich), Prämienfälligkeit, Offertgültigkeit, Fristen offener Schadenfälle, Widerruf neuer Policen. Erinnerungen 90/30/7 Tage als Browser-Benachrichtigung (je Frist und Stufe einmal, beim Start und stündlich, solange die App offen ist). Zähler «≤ 30 Tage» in der Seitenleiste. Export `Fristen.ics` in den Exportordner (ganztägig, Alarme 90/30/7 Tage).
- **M9 Offertvergleich** (`data/offerten.js`, `views/offerten.js`): Synopse Prämie und Deckungen je Risiko, Bewertung besser/gleich/schlechter/anders/unklar, schlechter rot. Fazit mit Kündigungstermin, Wechsel ab, Warnung bei ablaufender Offerte. Klauseln ergänzt der Skill (Ablauf D).
- **M10 Änderungs-Check** (`data/avb.js`): AVB alt/neu Ziffer für Ziffer, Wort-Diff, Limite gesenkt oder Selbstbehalt erhöht → roter Befund; Prämienerhöhung aus `praemienVerlauf` → oranger Befund mit Hinweis Kündigungsrecht. Anzeige im Policen-Detail.
- Policen-Detail: Kündigung jetzt berechnet (mit Grundlage, «unsicher» ohne vertragliche Frist).
- `befunde.erwartet.json`: zusätzlich `G-PRAEMIE-ERHOEHT` (Beispielpolice hat Prämie 2024 → 2025 erhöht).
- Tests: 32.

## Unsicher / Annahmen
- KVG «letzter Arbeitstag» ohne Feiertage gerechnet.
- Widerrufsfrist ohne `antragAm` ab Vertragsbeginn geschätzt (als unsicher markiert).
- AVB-Vergleich erkennt Ziffern am Zeilenanfang («B3», «Ziff. 4.2»). Andere Gliederungen → Vergleich je Seite; Bewertung dann im Chat (Ablauf F).
- Betragsvergleich nur, wenn eine Ziffer alt und neu gleich viele Beträge enthält.

## Abnahme (SPEC 9)
Offertvergleich und AVB-Diff mit Testdokumenten: Testofferte mit höherem Selbstbehalt → rote Zeile; AVB mit gesenkter Limite → roter Befund; Ablauf 31.12. mit 3 Monaten → «spätestens 30.09.».
