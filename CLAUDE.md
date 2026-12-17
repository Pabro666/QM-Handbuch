# QM-Handbuch der Luisen-Apotheke – Hinweise für Claude

## Der Nutzer
- Apotheker (Luisen-Apotheke Aachen, Vater und Sohn), **Computer-Laie**. Immer **Deutsch, Sie-Form, Schritt für Schritt**, genau sagen, wo man klickt.
- Schwesterprogramm: „Aufgaben & Kalender“ (Repo `Pabro666/Kalender`, Daten in `X:\Kalender Büro Wawi`). Der Kalender bekommt später einen Reiter „📘 QM-Handbuch“, der hierher verlinkt.

## Feste Regeln (nicht verhandelbar)
- **Nichts auf dem Server installieren**, keine eigenen Geräte ins Netz, keine Firewall-/Systemänderungen ohne schriftliches OK des IT-Dienstleisters der Apotheke.
- **Repository ist öffentlich** (GitHub Pages): keine Servernamen, Netzwerkdetails, Zugangsdaten, keine echten Mitarbeiternamen, **keine Inhalte des QM-Handbuchs**
  (die Word-Dateien des Nutzers kommen nur über das Programm in den Ordner auf X:). Tests nur mit erfundenen Namen (Anna, Bert, Cleo, Dora).
- Keine Patientendaten / Gesundheitsdaten.
- Logo nie verändern, nur proportional skalieren. Farben: Navy `#1f2a44`, Gold `#b8975a`.
- **Datenformat abwärtskompatibel**: Felder nur hinzufügen, nie umbenennen oder entfernen.
- Datendatei und Ordner `Sicherungen` auf X: nie von Hand anfassen.
- Commits als `git -c user.name="Luisen-Apotheke" -c user.email="kalender@users.noreply.github.com" commit …`, direkt auf `main`, keine Pull Requests.
- Bei jeder Änderung: `APP_VERSION` in index.html **und** `version.json` erhöhen (Updates kommen dann automatisch auf alle PCs), Tests laufen lassen.

## Technik
- Eine Datei `index.html` (HTML/CSS/JS, keine Bibliotheken). File System Access API (`showDirectoryPicker`), Ordner-Handle in IndexedDB `luisen-qm`.
- Ordner (z. B. `X:\QM-Handbuch`): `qm-handbuch-daten.json` (alles), `Sicherungen/` (täglich + manuell), `Originale/` (eingelesene Word-Dateien).
  Das Programm weigert sich, den Kalender-Ordner zu benutzen.
- `mutate(fn)`: frisch lesen → ändern → schreiben, in einer Warteschlange (mehrere PCs). `fn` gibt `false` zurück = nichts schreiben. Abgleich alle 10 s über `lastModified`.
- Rollen je PC (localStorage `qm_rolle`): `leitung` (bearbeiten, freigeben, Übersicht; optional PIN, SHA-256) und `team` (lesen, bestätigen).
- Word lesen: eigener ZIP-Leser (`DecompressionStream('deflate-raw')`) + OOXML → HTML (`docxToHtml`). Word schreiben: eigener ZIP-Schreiber + OOXML (`buildDocx`),
  Reihenfolge der XML-Elemente nach Schema beachten (rPr: rStyle, b, i, strike, highlight, u, vertAlign; pPr: pStyle, keepNext, pBdr, spacing, ind, jc).
- PDF: Druckfenster (verstecktes iframe, `@page` mit Seitenzahlen) → „Als PDF speichern“.
- Alles HTML aus Dateien/Zwischenablage/Daten läuft durch `sanitizeHtml` (Positivliste, nur http/https/mailto/file-Links, Bilder nur als data:image).

## Datenmodell (`qm-handbuch-daten.json`)
`{ format:1, app:'luisen-qm', settings:{apoName,hbTitle,owner,qmb,reviewMonths,pinHash,linksInit}, people:[{id,name,short,off}],
  docs:[…], reads:{docId:{personId:{v,at,pc}}}, links:[{id,title,url,group,note}], log:[{at,who,pc,what}], savedAt, savedBy }`

Dokument: `{ id, kind:'kap'|'sop', parent, no, title, order, status:'aktiv'|'archiv', archivedAt, archivedBy, archiveNote, archivedWith, restoredAt,
  body (gültige Fassung), v (0 = nie freigegeben), readV (ab dieser Version muss neu bestätigt werden), readReq, relAt, relBy, note, author,
  reviewDue (JJJJ-MM-TT), lastCheck:{at,by}, draft:{body,title,no,at,by}|null, hist:[{v,title,no,body,relAt,relBy,note,author}], files:[{name,path,at,size}], createdAt, updatedAt }`

Lesestatus: bestätigt, wenn `reads[doc][person].v >= readV`; älter = orange („neu lesen“).

## Tests
```
python3 tests/make_fixtures.py          # erzeugt Test-Word-Dateien in tests/out (nicht im Repo)
python3 tests/testserver.py &           # vor jedem Lauf frisch starten (Port 8765)
cd tests && CHROME=/opt/pw-browsers/chromium python3 test_qm.py   # muss „ERGEBNIS: alles OK“ melden
```
Geprüft u. a.: Word-Import (Überschriften, Listen, verbundene Zellen, Links, Bilder, Sonderzeichen), Entwurf/Freigabe/Versionen, Lesebestätigung,
SOP-Aufklappfelder, Archiv, Mustergliederung, Suche, Word-Export (mit python-docx geprüft, Rundreise), PDF-Druckansicht, Amtsapotheker-Paket, Links, PIN, zwei PCs.

## Ausbaustufen (geplant)
- Stufe 2: Schulungen (mit Lesebestätigung/Quiz), Selbstinspektion (Checklisten → Maßnahmen mit Frist und Wirksamkeitskontrolle), Fehler und Beschwerden.
- Stufe 3: Erinnerungen mit den vollständigen Benachrichtigungs-Einstellungen wie im Kalender (je Bereich/Arbeitsplatz), Fristen-Übersicht, Managementbewertung.
