# Datenmodell

Alle Daten liegen als Dateien im Datenordner. App und Skill lesen und schreiben dieselben Dateien. Jede JSON-Datei hat `schemaVersion`.

## 1. Datenordner

```
Versicherungen/                         frei wählbar, Standard ~/Documents/Versicherungen
├─ _eingang/                            neue PDFs hier ablegen (Explorer, E-Mail-Anhang speichern …)
├─ _system/
│  ├─ einstellungen.json
│  ├─ profil.json                       Lebenssituation für Lückenanalyse
│  ├─ katalog/
│  │  ├─ standard/                      Kopie des App-Katalogs (wird bei jedem Start aktualisiert)
│  │  └─ eigene/                        eigene Sparten, Risiken, Regeln – überschreiben Standard per id
│  ├─ index.json                        Cache: Dokument-Hashes, Suchindex (jederzeit neu erzeugbar)
│  ├─ befunde.json                      letzte Prüfergebnisse (Doppel, Lücken, Hinweise), mit Quittierungen
│  └─ log.jsonl                         Änderungsprotokoll, eine Zeile pro Änderung
├─ policen/
│  └─ <police-id>/
│     ├─ police.json
│     ├─ dokumente/                     Originale, umbenannt: <typ>_<gueltigAb>_<name>.pdf
│     └─ texte/                         extrahierter Text pro Dokument (<dokument>.txt, mit Seitenmarken)
├─ offerten/
│  └─ <offerte-id>/ offerte.json, dokumente/, texte/
├─ faelle/
│  └─ <fall-id>/ fall.json, belege/
├─ archiv/                              gekündigte/abgelaufene Policen (Ordner wird verschoben, nicht gelöscht)
└─ _nicht-zugeordnet/                   Dokumente, die keiner Police zugeordnet werden konnten
```

**Versicherer-Kurzname:** Angezeigt wird überall nur die Kurzform (z. B. «KPT», «Sanitas», «Mobiliar»): `versicherer.kurz`, sonst automatisch aus `name` ohne Rechtsform und Gattungswörter (`util/versicherer.js`). Der volle `name` bleibt für Briefe und die Detailansicht.

**IDs:** `<jahr>-<sparte>-<versicherer-slug>-<letzte 4 Stellen Policen-Nr.>`, nur `a-z 0-9 -`. Beispiel: `2024-hausrat-mobiliar-5678`.

**Seitenmarken in Texten:** `=== Seite 12 ===` vor jeder Seite. Daraus entstehen Fundstellen.

## 2. `police.json`

Eine Police kann mehrere **Bausteine** haben (z. B. Hausrat + Privathaftpflicht in einer Police; Auto mit Haftpflicht, Teilkasko, Insassen).

```json
{
  "schemaVersion": 1,
  "id": "2024-hausrat-mobiliar-5678",
  "status": "aktiv",
  "versicherer": {
    "name": "Beispiel Versicherung AG",
    "kurz": "Beispiel",
    "hotline": "+41 00 000 00 00",
    "schadenHotline": "+41 00 000 00 01",
    "assistance24h": "+41 00 000 00 02",
    "email": "schaden@beispiel.ch",
    "web": "https://www.beispiel.ch",
    "agent": { "name": "", "telefon": "", "email": "" }
  },
  "policeNr": "12.345.678",
  "versicherungsnehmer": "Name",
  "versichertePersonen": ["Name", "Partner/in", "Kind 1"],
  "beginn": "2024-01-01",
  "ablauf": "2026-12-31",
  "verlaengerung": "stillschweigend jährlich",
  "kuendigung": {
    "regel": "vvg_standard",
    "vertraglicheFrist": "3 Monate",
    "naechsterTermin": "2027-12-31",
    "spaetestensEingang": "2027-09-30",
    "quelle": { "dokument": "police_2024-01-01_police.pdf", "seite": 1, "ziffer": "", "zitat": "" }
  },
  "praemie": { "total": 612.40, "periode": "jaehrlich", "faellig": "01.01.", "zahlungsart": "Rechnung" },
  "praemienVerlauf": [ { "jahr": 2024, "total": 598.10 }, { "jahr": 2025, "total": 612.40 } ],
  "bausteine": [
    {
      "sparte": "hausrat",
      "praemie": 410.20,
      "details": { "versicherungssumme": 80000, "wert": "neuwert", "grobfahrlaessigkeitsverzicht": true },
      "deckungen": [
        {
          "risiko": "diebstahl_einfach_auswaerts",
          "status": "gedeckt",
          "summe": 2000,
          "selbstbehalt": 200,
          "bedingungen": "nur mit Zusatz «Diebstahl auswärts»",
          "ausschluesse": "",
          "quelle": { "dokument": "avb_2024-01-01_avb-hausrat.pdf", "seite": 12, "ziffer": "B3.2", "zitat": "max. 15 Wörter" },
          "sicherheit": "sicher",
          "bestaetigt": true
        }
      ]
    }
  ],
  "dokumente": [
    { "datei": "police_2024-01-01_police.pdf", "typ": "police", "gueltigAb": "2024-01-01", "sha256": "…", "seiten": 3, "scan": false, "eingelesen": "2026-12-20T10:15:00" }
  ],
  "notizen": "",
  "offenePunkte": ["AVB 2026 noch nicht eingelesen"],
  "erstellt": "2026-12-20T10:15:00",
  "geaendert": "2026-12-20T10:15:00",
  "geaendertVon": "app"
}
```

| Feld | Werte |
|---|---|
| `status` | `aktiv`, `gekuendigt`, `abgelaufen`, `sistiert` |
| `praemie.periode` | `jaehrlich` (Standard), `halbjaehrlich`, `vierteljaehrlich`, `zweimonatlich`, `monatlich`; `total` = Betrag pro Periode. Unbekannte Werte meldet das Cockpit, die Prämie zählt dann nicht mit |
| `bausteine[].praemie` | Prämie pro Jahr |
| `deckungen[].status` | `gedeckt`, `teilweise`, `nicht_gedeckt`, `bedingt`, `unklar` |
| `deckungen[].sicherheit` | `sicher` (mit Fundstelle), `unsicher` |
| `dokumente[].typ` | `police`, `avb`, `zusatzbedingungen`, `nachtrag`, `praemienrechnung`, `praemienanpassung`, `offerte`, `schadenabrechnung`, `korrespondenz`, `produktinfo`, `sonstiges` |
| `details` | Felder gemäss Sparten-Definition (`felder[]`) |

## 3. Katalog

### 3.1 Sparte (`katalog/sparten/<id>.json`)

```json
{
  "schemaVersion": 1,
  "id": "hausrat",
  "name": "Hausratversicherung",
  "gruppe": "Sachen",
  "gesetz": "VVG",
  "art": "schaden",
  "versteckt": false,
  "erkennung": { "stichworte": ["Hausrat", "Mobiliar", "Inventar"] },
  "felder": [
    { "key": "versicherungssumme", "label": "Versicherungssumme", "typ": "chf", "pflicht": true }
  ],
  "risiken": ["feuer", "elementar", "wasser"],
  "kuendigungsregel": "vvg_standard",
  "pruefhinweise": ["Versicherungssumme deckt Neuwert des Hausrats?"],
  "notfall": { "anzeigen": true, "sofortmassnahmen": ["…"] },
  "schadenCheckliste": ["…"]
}
```

- `art`: `schaden` (Bereicherungsverbot, Leistung höchstens der Schaden), `summe` (vereinbarte Summe, kumulierbar), `gemischt`
- `ergaenztDurch` (optional): Sparten, die diese nur ergänzen (z. B. `kk_grund` durch `kk_zusatz`); zusammen gelten sie nicht als Doppeldeckung
- `versteckt: true`: Deckungen, die nicht aus einer eigenen Police stammen (Arbeitgeber, Kreditkarten, Mitgliedschaften)
- `felder[].typ`: `text`, `zahl`, `chf`, `datum`, `bool`, `auswahl` (mit `optionen`), `liste`
- `kuendigungsregel`: id aus `regeln.json` oder Liste `[{ "wenn": <JSON-Logic über den Baustein>, "regel": "<id>" }]`, erster Treffer gilt, `wenn: null` = Standard (Beispiel: `saeule_3a.json`)
- Standard-Sparten sind in `app/katalog/katalog.json` aufgelistet (die App kann ihre eigenen Dateien nicht auflisten). Eigene Sparten im Datenordner findet die App per `fs.readdir`.

**`steuerKategorie`** (Sparte): `krankenversicherung` | `lebensversicherung` | `saeule_3a` | `ueber_lohn` | `uebrige` – nur Gruppierung im Jahresauszug (M13), keine Aussage zur Abzugsfähigkeit.

### 3.2 Risiko (`katalog/risiken.json`)

```json
{ "id": "diebstahl_einfach_auswaerts", "name": "Einfacher Diebstahl auswärts", "gruppe": "Sachen", "art": "schaden", "beschreibung": "…", "suchbegriffe": ["Diebstahl auswärts", "einfacher Diebstahl", "ausserhalb der Wohnung"] }
```

`keineDoppeldeckung: true`: Klausel statt Risiko (z. B. Verzicht auf Kürzung bei Grobfahrlässigkeit), mehrfach vorhanden ist kein Befund.

`suchbegriffe` dienen der Textauswahl (BM25) bei der Extraktion und bei Fragen.

### 3.3 Regel (`katalog/regeln.json`)

Zwei Sorten:
- **Kündigungsregeln** (`kuendigung[]`): wie der nächste Termin berechnet wird
- **Prüfregeln** (`pruefung[]`): Bedingung in JSON-Logic über den Kontext (siehe 6), Ergebnis = Befund

```json
{
  "id": "R-UVG-KVG-SISTIERUNG",
  "titel": "Unfalldeckung in der Grundversicherung prüfen",
  "stufe": "orange",
  "wenn": { "and": [ { "==": [ { "var": "profil.erwerb.uvgNichtberufsunfall" }, true ] },
                     { "==": [ { "var": "sparte.kk_grund.details.unfalldeckung" }, "eingeschlossen" ] } ] },
  "text": "…",
  "quelle": { "titel": "BAG", "url": "https://…" },
  "stand": "2026-12",
  "verifizieren": false
}
```

Optional je Regel:
- `"je": "person"`: trifft die Regel nicht für den ganzen Haushalt zu, wird sie je Person aus dem Profil geprüft (nur deren Policen und Haushaltspolicen). `stufeTeil`: andere Stufe, wenn nur einzelne Personen betroffen sind.
- `"je": "baustein", "jeSparte": "<id>"`: je aktivem Baustein dieser Sparte und versicherter Person. `sparte.<id>` ist dann dieser Baustein, `person` = `{ name, rolle, uvgNichtberufsunfall }`.

Achtung JSON-Logic in JavaScript: Ein fehlender Wert ergibt `null`, und `95000 > null` ist `true`. Regeln mit Vergleichen prüfen deshalb zuerst mit `!!`, ob beide Werte vorhanden sind (Beispiel: `R-HAUSRAT-UNTERVERSICHERUNG`). Die App soll Regeln ohne diese Absicherung beim Laden als Warnung melden.

Merge-Regel: `eigene/` überschreibt `standard/` bei gleicher `id`. Eine eigene Datei mit `"deaktiviert": true` blendet einen Standard-Eintrag aus.

## 4. `offerte.json`

Wie `police.json`, zusätzlich:

```json
{
  "vergleichMit": "2024-hausrat-mobiliar-5678",
  "gueltigBis": "2027-01-31",
  "vergleich": {
    "erstellt": "2026-12-20T11:00:00",
    "zeilen": [ { "thema": "Diebstahl auswärts", "bestehend": "CHF 2'000, SB 200", "offerte": "CHF 5'000, SB 200", "bewertung": "besser", "quelle": { } } ],
    "fazit": "…",
    "wechselMoeglichAb": "2027-12-31"
  }
}
```

`bewertung`: `besser`, `gleich`, `schlechter`, `anders`, `unklar`

Die App rechnet Prämie und Deckungen je Risiko selbst; `vergleich.zeilen` des Skills ergänzen Themen, die die App nicht kennt (Klauseln). `wechselMoeglichAb` berechnet die App aus der Kündigung der bestehenden Police.

**Kündigung (`police.kuendigung`):** `regel` (id aus regeln.json, sonst Regel der Sparte), `vertraglicheFrist` («3 Monate», «30 Tage», «6 Wochen», «1 Jahr»; nicht lesbar → gesetzliche Frist, als unsicher markiert), optional `naechsterTermin` und `spaetestensEingang` laut Police. Die App rechnet: Ende Versicherungsjahr (Beginn + n Jahre − 1 Tag); VVG ab 3. Vertragsjahr, ab vertraglichem `ablauf` jährlich; eintreffend bis (Termin + 1 Tag) − Frist − 1 Tag (31.12. mit 3 Monaten → 30.09.). KVG: 31.12. bzw. 30.06., eintreffend bis letzter Arbeitstag November bzw. März (ohne Feiertage). Optional `antragAm` für die Widerrufsfrist (14 Tage).

## 5. `fall.json`

```json
{
  "schemaVersion": 1,
  "id": "2026-12-velo-diebstahl",
  "art": "schadenfall",
  "titel": "Velo am Bahnhof gestohlen",
  "datum": "2026-12-14",
  "ort": "Bahnhof",
  "sachverhalt": "Wortlaut des Nutzers, unverändert",
  "ergaenzungen": [ { "datum": "2026-12-15", "text": "datierte Ergänzung, Original bleibt" } ],
  "betroffenePersonen": ["Name"],
  "schaetzungChf": 1200,
  "risiko": "diebstahl_einfach_auswaerts",
  "beurteilung": [
    { "policeId": "…", "baustein": "hausrat", "risiko": "diebstahl_einfach_auswaerts", "status": "gedeckt", "selbstbehalt": 200, "quelle": { }, "sicherheit": "sicher" }
  ],
  "pflichten": [ { "text": "Polizeirapport", "frist": "sofort", "erledigt": false, "quelle": "Sparte Hausratversicherung | {dokument, seite, ziffer, zitat}" } ],
  "rueckfragen": [ { "frage": "War das Velo abgeschlossen?", "antwort": null } ],
  "belege": [ { "datei": "foto.jpg", "beschreibung": "Schaden am Rahmen", "am": "2026-12-15" } ],
  "meldung": { "an": "…", "gemeldetAm": null, "schadenNr": null, "entwurf": "…" },
  "status": "offen",
  "abrechnung": { "betrag": null, "schadenChf": null, "geprueft": false, "bemerkung": "" },
  "verlauf": [ { "datum": "2026-12-14", "text": "Fall erfasst" } ]
}
```

- `art`: `schadenfall` (echt) oder `simulation` (Fall-Simulator, «was wäre wenn»)
- `status`: `offen`, `gemeldet`, `in_bearbeitung`, `abgerechnet`, `abgelehnt`, `abgeschlossen`
- `sachverhalt` wird nie umgeschrieben (App verweigert das Speichern); Korrekturen nur als datierte `ergaenzungen`
- `risiko` (optional): Hauptrisiko aus dem Katalog; daraus schlägt die App die Checkliste vor, solange keine `beurteilung` vorliegt
- `belege[]`: nur Beschreibungen; massgebend sind die Dateien im Ordner `belege/`
- `abrechnung.schadenChf`: anerkannter Schaden laut Abrechnung; `betrag`: ausbezahlt. Die App rechnet: min(Schaden, Summe) − Selbstbehalt

## 6. `profil.json` (Lückenanalyse)

```json
{
  "schemaVersion": 1,
  "haushalt": { "personen": [ { "name": "…", "rolle": "ich|partner|kind", "geburtsjahr": null, "uvgNichtberufsunfall": null } ] },
  "wohnen": { "art": "miete|eigentum", "kanton": "", "hausratNeuwertChf": null,
              "hausratRechner": { "zimmer": 3.5, "personen": null, "standard": "mittel", "zusatz": { "elektronik": 5000 }, "reserveProzent": 10, "am": "2026-12-19" } },
  "erwerb": { "status": "angestellt|selbstaendig|ohne|pensioniert", "uvgNichtberufsunfall": true, "kollektivTaggeld": null },
  "mobilitaet": { "autos": 1, "motorraeder": 0, "velos": 2, "eBikes": 0, "fremdeFahrzeugeLenken": false },
  "reisen": { "proJahr": 2, "ausserhalbEuropa": true },
  "besonderes": { "haustiere": [], "wertsachenChf": null, "hobbys": [], "onlineEinkaeufe": "haeufig" },
  "geaendert": "2026-12-20"
}
```

`uvgNichtberufsunfall` je Person: Unfall über den Arbeitgeber versichert (`true`/`false`/`null` = unbekannt). `erwerb.uvgNichtberufsunfall` gilt nur noch für die Person «ich», wenn dort nichts steht. Namen gleich schreiben wie in `versichertePersonen`; ein Vorname allein genügt.

## 7. `einstellungen.json`

```json
{
  "schemaVersion": 1,
  "datenordner": "~/Documents/Versicherungen",
  "exportordner": "~/OneDrive/Versicherungen-Handy",
  "export": { "notfallblatt": true, "uebersicht": true, "fristenIcs": true, "auto": true, "uebersichtMitBetraegen": true },
  "notfallblattFelder": ["sparte", "versicherer", "policeNr", "versichertePersonKk", "hotline", "schadenHotline", "assistance24h", "sofortmassnahmen"],
  "projektordnerSichern": "",
  "erinnerungen": { "vorlaufTage": [90, 30, 7] },
  "schwaerzung": { "ahv": true, "iban": true, "karten": true, "geburtsdaten": false, "eigeneMuster": [] },
  "claude": { "modelTierAnalyse": "complex", "modelTierEinfach": "quick", "maxScanSeiten": 10 },
  "befunde": { "praemienSchwelleProzent": 5 },
  "backup": { "letztes": "2026-12-20", "ziel": "Backup/Versicherungen-Backup-2026-12-20" },
  "eingangPollingMinuten": 5
}
```

## 8. Kontext für Prüfregeln

Die App baut vor jeder Prüfung ein Objekt, gegen das JSON-Logic ausgewertet wird:

```js
{
  profil: { … },                        // profil.json
  sparte: { hausrat: { details, deckungen, policeId }, … },   // erster aktiver Baustein je Sparte
  person: { … },                        // nur in Regeln mit "je": "baustein"
  sparten: { hausrat: [ … ], … },       // alle aktiven Bausteine je Sparte
  risiko: {                             // für JEDES Risiko aus dem Katalog vorhanden, auch mit 0
    diebstahl_einfach_auswaerts: {
      anzahl: 2,                        // gedeckt + teilweise + bedingt
      gedeckt: 1, teilweise: 0, bedingt: 1, unklar: 0,
      policen: [ … ], art: "schaden"
    }, …
  },
  abgeleitet: {                         // aus profil.json berechnet
    anzahlKinder: 2,
    anzahlMotorfahrzeuge: 1,            // autos + motorraeder
    anzahlVelos: 2,                     // velos + eBikes
    anzahlHaustiere: 0
  },
  heute: "2026-12-20"
}
```

Gezählt werden Deckungen aktiver Policen (`status: aktiv`) mit Status `gedeckt`, `teilweise` oder `bedingt` – bestätigt oder nicht (unbestätigte erzeugen zusätzlich den Befund `G-UNSICHER` bzw. eine gelbe Markierung). `nicht_gedeckt` und `unklar` zählen nicht für `anzahl`.

Testdaten mit erwarteten Befunden: `app/beispiele/police.beispiel.json`, `app/beispiele/profil.beispiel.json`, `app/beispiele/befunde.erwartet.json`.

## 9. `befunde.json`

```json
{
  "schemaVersion": 1,
  "erstellt": "2026-12-20T10:20:00",
  "befunde": [
    { "regel": "R-HAUSRAT-UNTERVERSICHERUNG", "stufe": "rot", "titel": "…", "text": "…", "bezug": { "policeId": "…", "risiko": "…" }, "quelle": { }, "quittiert": null }
  ]
}
```

`quittiert`: `null` oder `{ "am": "2026-12-21", "begruendung": "bewusst doppelt, weil …" }`. Quittierte Befunde bleiben quittiert, solange Regel und Bezug gleich sind; bei geänderten Daten erscheinen sie erneut.

## 10. `log.jsonl`

```json
{"zeit":"2026-12-20T10:15:00","wer":"app","aktion":"police.erstellt","ziel":"2024-hausrat-mobiliar-5678","details":"aus _eingang/Police.pdf"}
```

## 11. Gleichzeitige Änderungen

Die App mischt beim Speichern von Police, Profil und Fall ihre Änderung mit dem aktuellen Dateistand (je Abschnitt der obersten Ebene; `verlauf` und `ergaenzungen` werden angehängt). Hat der Skill denselben Abschnitt geändert, speichert sie nichts und meldet den Konflikt.

## 12. Versionierung

- `schemaVersion` erhöhen bei inkompatibler Änderung, Migration in `data/schema.js`
- Alte Dateien bleiben lesbar; die App migriert beim Laden und speichert erst nach Bestätigung
