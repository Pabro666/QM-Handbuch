# QM-Handbuch der Luisen-Apotheke – Hinweise für Claude

## Der Nutzer
- Apotheker (Luisen-Apotheke Aachen, Vater und Sohn), **Computer-Laie**. Immer **Deutsch, Sie-Form, Schritt für Schritt**, genau sagen, wo man klickt.
- **Ausdrücklicher Wunsch (28.12.2026): Zu allem, was neu erstellt oder geändert wird, relevante Fragen zu dieser Verbesserung stellen** – vor allem
  aktiv auf Überschneidungen mit Vorhandenem hinweisen („gibt es schon etwas Ähnliches? brauchen wir beides?“), möglichst **bevor** gebaut wird, sonst spätestens
  am Ende. **Fragen immer zum Anklicken stellen** (Werkzeug `AskUserQuestion`, Empfehlung zuerst), nicht als Textliste.
- Schwesterprogramm: „Aufgaben & Kalender“ (Repo `Pabro666/Kalender`, Daten in `X:\Kalender Büro Wawi`). Der Kalender bekommt später einen Reiter „📘 QM-Handbuch“, der hierher verlinkt.

## Feste Regeln (nicht verhandelbar)
- **Nichts auf dem Server installieren**, keine eigenen Geräte ins Netz, keine Firewall-/Systemänderungen ohne schriftliches OK des IT-Dienstleisters der Apotheke.
- **Repository ist öffentlich** (GitHub Pages): keine Servernamen, Netzwerkdetails, Zugangsdaten, keine echten Mitarbeiternamen, **keine Inhalte des QM-Handbuchs**
  (die Word-Dateien des Nutzers kommen nur über das Programm in den Ordner auf X:). Tests nur mit erfundenen Namen (Anna, Bert, Cleo, Dora).
- Keine Patientendaten / Gesundheitsdaten.
- Logo nie verändern, nur proportional skalieren.
- **Farben (seit 2.0, Wunsch des Nutzers): sanftes Dunkelgrün** `#1f4d3a` / `#2b634b`, helle Grüntöne als Flächen, Gold `#b8975a` als Akzent
  (CSS-Variablen heißen aus Kompatibilitätsgründen weiter `--navy`, `--navy2`; `--main`/`--acc` sind Aliase für die Diagramme).
  **Designregel für alle Programme des Nutzers:** ähnlicher Aufbau und Stil, aber jedes Programm mit leicht anderer Farbe –
  das QM-Handbuch darf nicht genauso aussehen wie der Kalender (Kalender: Navy).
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
- Zusätzliche Rechte je Mitarbeiter (`people[].perm`: `''` lesen, `edit` Entwürfe, `release` bearbeiten + freigeben) mit persönlicher PIN
  (`people[].pinHash` = SHA-256 von `person:<id>:<pin>`). Anmeldung auf Team-PCs über den Namensknopf oben (sessionStorage `qm_user`),
  automatische Abmeldung nach 30 Minuten ohne Benutzung. Prüfen immer mit `canEdit()` / `canRelease()`; Übersicht und Einstellungen bleiben `lead()`.
- Hauptkapitel A, B, C … (`settings.groups:[{key,title}]`), Nummern wie „A 1“, „C 10“ (`normNo`, natürliche Sortierung). Eine Word-Datei
  „Inhaltsverzeichnis“ liefert beim Import nur die Hauptkapitel-Namen (kein Kapitel).
- Alte Versionen: bei Freigabe/Archivierung wird die bisherige Fassung als Word-Datei in `Archiv alte Versionen/` abgelegt (`varch[]`),
  Aufbewahrung `settings.varchYears` (Standard 5, 0 = unbegrenzt), automatische Löschung nur auf dem Leitungs-PC, manuell löschbar,
  abschaltbar (`settings.varchOff = 1`, Einführungsphase). Klappt die Kopie nicht, wird **nichts** freigegeben.
- Installierbar als App (manifest.json, sw.js, Cache `luisen-qm`). Das Edge-Ereignis `beforeinstallprompt` wird schon im `<head>` abgefangen
  (`window.__instEvt`). Unter ⚙️ Einstellungen gibt es immer den großen Knopf „📲 QM-Handbuch jetzt als App installieren“ (`#instGo`);
  ohne Edge-Angebot erklärt ein Fenster die Gründe (schon installiert / F5) und den Weg von Hand.
  **App-ID `"id": "/QM-Handbuch/"` nie ändern:** `id` wird gegen den Ursprung aufgelöst – `"./"` hieße `https://pabro666.github.io/`, das ist die
  ID des Kalenders (gleicher Ursprung). Mit gleicher ID hält Edge beide für dieselbe App und will den Kalender „aktualisieren“ (2.1 behoben).
- Word-Nummerierung wird wie in Word gezählt: Gliederungslisten („1.“, „4.1.“) als Text-Nummer, einfache Listen als `<ol start>`.
- Word-Import (1.2): Inhaltsverzeichnisse (Formatvorlage „TOC n“/„Verzeichnis n“ oder Feld `TOC`) werden weggelassen (nicht bei offenem Feld);
  Textfelder (`txbxContent`, bei `mc:AlternateContent` nur eine Form) werden als umrandeter Kasten (1-Zellen-Tabelle) übernommen;
  Wingdings/Symbol-Zeichen werden in Unicode umgesetzt (`symChar`). Linien/Pfeile aus Zeichnungen werden nicht übernommen (Hinweis).
- Import (1.3): schon vorhandenes Dokument (gleiche Nummer bzw. ohne Nummer gleicher Titel) wird erkannt: gleicher Titel → standardmäßig
  überspringen, sonst neu anlegen; wahlweise „als neuer Entwurf für das vorhandene“ (gültige Version bleibt bis zur Freigabe).
- Word lesen: eigener ZIP-Leser (`DecompressionStream('deflate-raw')`) + OOXML → HTML (`docxToHtml`). Word schreiben: eigener ZIP-Schreiber + OOXML (`buildDocx`),
  Reihenfolge der XML-Elemente nach Schema beachten (rPr: rStyle, b, i, strike, highlight, u, vertAlign; pPr: pStyle, keepNext, pBdr, spacing, ind, jc).
- PDF: Druckfenster (verstecktes iframe, `@page` mit Seitenzahlen) → „Als PDF speichern“.
- Alles HTML aus Dateien/Zwischenablage/Daten läuft durch `sanitizeHtml` (Positivliste, nur http/https/mailto/file-Links, Bilder nur als data:image).

## Seit 2.0
- **Ablaufdiagramme** (`p7_flow`): im Text als `<div class="qm-flow" data-flow="JSON"></div>` gespeichert (nur Daten, keine Zeichnung).
  JSON `{title, steps:[{id, type:start|step|decision|doc|sub|end, text, who, note, next | yes|no, yesLabel, noLabel}]}`; `flowParse` prüft alles
  (max. 60 Schritte, Sprungziele müssen existieren). `sanitizeHtml` behält nur `div.qm-flow` mit geprüftem `data-flow`. Anzeige: `renderFlows(root)`
  (Tabelle Nr. | Ablauf als SVG je Zeile | Verantwortlich | Hinweise); Editor: Knopf „🔀 Ablaufdiagramm“, `renderFlows(ed,{edit:true})`, Bearbeiten
  im Fenster `flowEditDlg` mit Live-Vorschau; Druck: `flowsStatic`; Word: `flowsForWord` (PNG je Zeile, in `buildDocx` automatisch); Suche: `flowsText`.
- **Selbstinspektion** (§ 2a ApBetrO, `p8`): Fragenkatalog `SI_TEMPLATE` (24 Bereiche, allgemein formuliert, aus öffentlichen Quellen – kein Inhalt
  des Nutzers) + eigene Fragen `settings.siCustom {areas, items, off}`; Abstand `settings.siMonths` (Standard 12). Durchgänge `siRuns[]` mit Kopie
  der Fragen, Antworten ja/teil/nein/na + Bemerkung, Abschluss, Protokoll als PDF.
- **Maßnahmen** (`measures[]`): Anlass, Verantwortlich, Frist, Status offen → erledigt → wirksam (Wirksamkeitsprüfung), Verknüpfung mit SI-Frage.
- **QM-Paket** (.json, `app:'luisen-qm-paket'`): im Einlese-Fenster wählbar; Dokumente gleicher Nummer bekommen einen neuen Entwurf, neue werden als
  Entwurf angelegt (SOP über `parentKey`). Danach Startseite → „Mehrere Entwürfe auf einmal freigeben“ (`bulkReleaseDlg`). Das Paket mit den
  Inhalten des Nutzers entsteht nur im privaten Arbeitsordner und wird ihm direkt geschickt – **nie ins Repository**.
- Rechtsgrundlage je Dokument `docs[].ref` (Editor-Feld, Kopf in Word/PDF), Inhaltsverzeichnis-Filter (`qm_tocFilter`), Übersicht-Kacheln auf der
  Startseite, Reiter „❓ Anleitung“ (`HELP`) und runde ?-Knöpfe (`helpBtn(key)`).
- Quelltext liegt in Teilen unter `src/` (p1 Kopf/CSS, p2 Kern, p3 Word, p4 Export/Import, p5 Ansichten, p7 Diagramme, p8 SI/Maßnahmen/Hilfe,
  p9 Audits/Mitarbeiterliste, p6 Rest, `si_templates.json`, Logo). **Nur dort ändern**, dann `python3 src/build.py` → schreibt `index.html` (beides committen).

## Seit 2.2
- **Positionen** `people[].pos` = `apo` | `pta` | `pka` | `sonst` (leer = keine Angabe → bekommt im Audit alle Kapitel). Auswahl im Mitarbeiter-Fenster.
- **Automatische Mitarbeiterliste** im Text: `<div class="qm-staff"></div>` (nur Platzhalter, `sanitizeHtml` leert ihn). Anzeige `renderStaff(root)`,
  Druck/Word `staffStatic(html)` (in `printDocHtml` und `buildDocx`), Editor-Knopf „👥 Mitarbeiterliste“ (`edStaff`). Inhalt: AL (`settings.owner`),
  QMB (`settings.qmb`), dann aktive Mitarbeiter nach Position. Es stehen nie Namen im gespeicherten Text.
- **Interne Audits** (`p9_audit.js`): Reiter-Schlüssel bleibt `reads`, heißt aber „📋 Interne Audits“ – oben Audits (`audHtml`), darunter Lesebestätigungen
  (`readsHtml`). Regelaudit je Zeitraum (`settings.auditPerYear` 1|2 → Jahr bzw. Halbjahr, `audCovers`), außerplanmäßig/Nachaudit (`extra`/`nach`,
  Anlass Pflicht, gewählte Kapitel), Audit für neue Mitarbeiter (`neu`, Kapitel vom letzten Regelaudit). Mitarbeiter haken je Kapitel ab (Auditor/in
  Pflicht, nicht man selbst; Ergebnis ok/abw, bei Abweichung Bemerkung Pflicht), mehrere auf einmal möglich. Leitung (`canRelease`): Übersicht-Matrix,
  Maßnahme aus Abweichung (`measures[].audit/ap/ad`, Anlass `audit`), Abschluss mit Bestätigung; wieder öffnen/löschen nur `lead()`.
  Drucke: Unterschriftenliste und Auditbericht (A4 quer, `@page land`), Einzelnachweis je Person, Fragen-Checkliste. Nachweis auch im Amtsapotheker-Paket.
- **Auditfragen** `auditQ[]` liegen nur in der Datendatei; Datei `.json` mit `app:'luisen-qm-auditfragen'` (hochladen im Reiter oder über „📥 Einlesen“,
  Ergänzen ohne Doppelte oder Ersetzen; Sichern als Datei). Zuordnung zum Kapitel über die Nummer (`nk`, auch Unternummern wie „C 1.7“).
  Die Fragen zum QM des Nutzers sind dessen Inhalt → **nie ins Repository**.

## Seit 2.3
- **QM-Paket herunterladen** (`pakExportDlg(preIds)` / `pakExport(ids, useDraft)`): Kapitel/SOPs ankreuzen (Kapitel-Haken nimmt seine SOPs mit),
  standardmäßig mit Entwurf. Datei wie beim Import (`app:'luisen-qm-paket'`, `docs[].key/kind/no/title/ref/readReq/body/parentKey/parentNo/version/fromDraft`).
  Knöpfe: Startseite (`#dashExp`, `#dashImp`), im Kapitel „📦 Zur Überarbeitung herunterladen“, links unten, Herunterladen-Menü.
- **Einlesen erkennt Unverändertes**: gleicher Text/Titel/Nummer wie der aktuelle Stand (Entwurf, falls vorhanden) → Vorauswahl „unverändert – nicht
  übernehmen“; Warnung, wenn ein vorhandener Entwurf ersetzt wird; neue SOP findet ihr Kapitel auch über `parentNo`; Hinweis auf Kapitel, die im Paket fehlen.
  Rundreise (alles exportieren → unverändert einlesen) ergibt 0 Änderungen.

## Seit 2.4
- Knopf **„💾 Speichern“** oben rechts (`#saveBtn`, nur `canEdit()`): `saveAll()` speichert ein offenes Kapitel als Entwurf, legt
  `Sicherungen/sicherung-JJJJ-MM-TT-HHMM-gespeichert.json` an (`backupNow`), Logeintrag, und bietet Kopie herunterladen (`exportJson`) bzw.
  ganzes Handbuch als QM-Paket an. (Jede Änderung wird ohnehin sofort gespeichert – der Knopf ist zusätzliche Sicherheit.)

## Seit 2.5
- **Auditfragen archivieren**: `auditQ[].off = true` (+ `offAt`, `offBy`). `audQOf(no)` liefert nur aktive Fragen (Audit-Liste, Checkliste, Druck);
  `audQOf(no, true)` alle (nur Fragen-Ansicht). In der Fragen-Ansicht grau mit „🗄️ archiviert“, Filter `audQState` (alle/aktiv/archiv),
  „↩️ Wiederherstellen“; Bearbeiten lässt `off` unverändert; Datei sichern/hochladen behält `off` (Ergänzen überspringt gleiche Fragen, auch archivierte).

## Seit 2.6
- **BAK-Leitlinien unter jedem Kapitel** (`p8_si.js`, Abschnitt BAK): `docs[].bak = [{t, u}]` (nur `https://`, max. 15, `bakClean`); leer = Gesamtübersicht
  `BAK_URL`. Anzeige `bakBoxHtml` zwischen Kapiteltext und „📑 SOPs“; Word/PDF über `docSection` (`bakDocHtml`, mit Liste der SOPs).
  Editor-Feld `#edBak` (nur Kapitel, „Titel | https://…“, gilt sofort, kein Entwurf). Datei `app:'luisen-qm-bak'` `{items:[{no, links:[{t,u}]}]}`
  über „📥 Einlesen“ (`bakImportDlg`) setzt nur Links. QM-Paket trägt `bak` mit; nur Links geändert → Aktion `meta`.
  Die Zuordnung der Kapitel des Nutzers zu BAK-Links ist dessen Inhalt → **nie ins Repository** (nur im privaten Arbeitsordner).

## Seit 2.7 (Stufe 2)
Neue Quelltext-Teile `src/p10_train.js`, `p11_incident.js`, `p12_forms.js` (in `build.py` nach p9). Drei neue Reiter für **alle** Rollen (`train`, `inc`, `forms`);
Schreibrechte im Kleinen wie bei den Lesebestätigungen: Mitarbeiter handeln per Namensklick ohne PIN, Verwalten nur mit `canEdit()` / `canRelease()` / `lead()`.
- **🎓 Schulungen** (`trainings[]`): Art, Termin, Frist, Referent, Inhalt, verknüpfte Kapitel `docIds`, Teilnehmerkreis (`pos[]` | `sel[]` | alle; Mitarbeiter ohne Position zählen zu „sonst“),
  Wiederholung `recur` (Monate; `trRepeatDue`, `trRepeatDlg` legt Kopie mit `prev` an), optional Quiz `quiz:{pass,qs:[{q,opts:[{t,ok}],expl}]}` (Einfach-/Mehrfachwahl, `trCleanQuiz`, Auswertung `trTakeGo`,
  beliebig wiederholbar, nicht bestanden = `att.passed:false` + `tries`). Teilnahme `att[personId]` (Art `klick`|`quiz`|`praesenz`). Abschluss `closedAt`. PDFs: Teilnehmerliste (mit Unterschriftsfeldern, **ohne** Quizlösungen),
  Einzelnachweis je Person, Übersicht; `trainSection()` für das Amtsapotheker-Paket. Neue Mitarbeiter erscheinen automatisch bei offenen Schulungen.
- **📝 Fehler & Beschwerden** (`incidents[]`, Nummer `V-JJJJ-NNN` je Jahr): Art (Fehler, Beinahe-Fehler, Beschwerde, AMK/Qualitätsmangel, Sonstiges), Schweregrad, Bereich, Sofortmaßnahme; Meldung durch jeden (auch anonym, `by:''`);
  Ursache/Verantwortlich/AMK/Kapitel nur `canEdit()`; Abschluss/Wiederöffnen `canRelease()` (bei `amk:'noetig'` gesperrt), Löschen `lead()`. Mitarbeiter sehen den Melder nicht. Verknüpfung zu Maßnahmen über `measures[].inc`
  (`incMeasure` → `msDlg('', {inc,…})`, `incRefHtml`). Auswertung je Jahr (`incStats`), PDF (`incPdf`, `incYearPdf`), `incSection()` für das Paket (ohne Namen der Meldenden).
- **📄 Formulare**: Vorlagen `formTpl[]` (Feldtypen text, area, num mit Sollbereich `min`/`max`/`unit`, date, yn, check, sel, head; Häufigkeit `freq` ''|tag|woche|monat → Hinweis „noch nicht ausgefüllt“ und roter Zähler; `counter` = Gegenzeichnung;
  `docId` verknüpft ein Kapitel → Box `docLinksHtml` im Kapitel) und Einträge `formRec[]` mit **Kopie der Felder** (alte Einträge behalten ihr Aussehen). Ja/Nein: „Nein“ = Abweichung. Abweichung → Dialog → Meldung (`incDlg('', {form})`).
  Ausfüllen: alle; korrigieren/gegenzeichnen `canEdit()` (Korrektur wird protokolliert, setzt Gegenzeichnung zurück); Vorlagen `canRelease()`; Vorlage löschen nur `lead()` und nur ohne Einträge. Sechs allgemeine Mustervorlagen `FRM_MUSTER`
  (erfunden/allgemein, kein Inhalt des Nutzers). PDF: Eintrag, Tabelle (quer), leeres Formular, leeres Tabellenblatt.
- Startseite: drei neue Kacheln (`s2Tiles`), Reiter-Zähler (`s2Badge`), Hilfe-Themen `train`, `inc`, `forms`. Das Amtsapotheker-Paket enthält `3 Nachweise/Schulungen und Unterweisungen.docx` und `…/Fehler und Beschwerden.docx`.

## Seit 2.8 (Stufe 3)
Neue Teile `src/p13_deadlines.js`, `p14_mgmt.js` (in `build.py` nach p12). Neue Reiter `dl` (⏰ Fristen, alle Rollen) und `mgmt` (🧭 Managementbewertung, nur `canRelease()`); jetzt 13 Reiter, 11 Startseiten-Kacheln.
- **Fristen-Übersicht** (`dlItems(person)`, `renderDl`): sammelt Überprüfungen, Maßnahmen, SI, Audits, Meldungen, Schulungen, Formulare, Lesebestätigungen, Managementbewertung; Gruppen überfällig / 7 Tage / 30 Tage / später / offen; Filter je Bereich, Ansicht je Person, PDF (`dlPdf`), „Öffnen“ springt zur Aufgabe.
- **Erinnerungen** je Arbeitsplatz (localStorage `qm_remind` `{on,sys,lead,person,areas,last,sig}`): Hinweisleiste oben (`rmBanner`, nicht blockierend), optional Systembenachrichtigung (`rmNotify`, SW `notificationclick`), einmal pro Tag und Inhalt (`rmCheck`), Vorlauf `lead` Tage, Bereiche wählbar, Leitung/Team mit eigenen Standardwerten. Einstellungskarte `remindCardHtml` unter ⚙️ Einstellungen.
- **Managementbewertung** (`mgmt[]`): Zahlen-Schnappschuss `mgmtSnap()`, Vorjahresziele mit Ergebnis, Bewertung, neue Ziele, Entscheidungen, Maßnahmen (`measures[].mgmt`), Abschluss/Wiederöffnen, Rhythmus `settings.mgmtMonths` (6/12/24), PDF-Bericht, `mgmtSection()` → `3 Nachweise/Managementbewertung.docx` im Amtsapotheker-Paket.
- Tests: `tests/test_stufe3.py` (muss „alles OK“ melden; Testserver vorher neu starten). `open_pc` in test_qm schaltet Erinnerungen ab.

## Seit 2.9 (Stufe 4, Teil 1)
Neues Teil `src/p15_mods.js` (in `build.py` nach p14). **Reiter in 5 Gruppen** (`TAB_GROUPS`, `tabsHtml`, `viewOk`): 📘 Handbuch (hb, ah, links, archiv) · ⏰ Fristen (dl) · ✅ Qualität (reads, si, mass, inc, mgmt) · 🏪 Alltag (train, forms) · ⚙️ Hilfe & Einstellungen. Obere Zeile = Gruppen (`.tab.grp`, roter „!“ wenn ein Unterreiter rot zählt), darunter Unterzeile (`.subrow.on`, nur bei >1 Reiter); alle Unterreiter bleiben im DOM (`.tab.sub[data-view]`), nur die aktive Unterzeile ist sichtbar. Neue Reiter immer in `TAB_GROUPS` eintragen.
- **Bereiche ein-/ausschalten** (`MODS`, `modOn(k)`, `modSet`, Karte `modsCardHtml` in ⚙️ Einstellungen, nur `lead()`): `settings.mods = {schluessel: 0}` (fehlt = an), gilt für alle PCs. Ausgeschaltet = kein Reiter, keine Kachel, nicht in Fristen/Erinnerungen (`MOD_AREA`, `MOD_VIEW`); Daten bleiben. Aktuell schaltbar: ah, train, inc, forms, mgmt. **Neue Bereiche (Geräte, Lieferanten, Temperatur/Hygiene …) müssen hier eingetragen werden.**
- **🧰 Arbeitshilfen** (`helps[]`): `{id,title,cat,goal,who,steps[],notes,docId,off,createdAt,createdBy,updatedAt,updatedBy,hist[≤10]}`. Jeder (auch Team ohne Anmeldung) darf anlegen/ändern; frühere Fassungen im Verlauf (`ahHist`, wiederherstellbar); archivieren `canEdit()`, löschen `lead()`; Suche, Rubriken, PDF, Paket-Abschnitt `helpsSection()` → `3 Nachweise/Arbeitshilfen.docx`. Alles Text (wird immer escaped).
- Tests: `tests/test_stufe4.py`; Tab-Zahl in test_qm: 14 Unterreiter (`#tabs .tab.sub`).
- Noch offen aus Stufe 4: Sicherungs- und Mehrplatz-Hinweise (Dokumentenlenkung: erledigt in 3.4).

## Seit 3.0 (Stufe 4, Teil 2)
Neues Teil `src/p16_docs.js` (in `build.py` nach p15). **Umbenennung:** die ausfüllbaren Protokolle (Reiter-Schlüssel `forms`, Daten `formTpl/formRec`) heißen jetzt **„Anleitungen“**; der Reiter „❓ Anleitung“ heißt **„❓ Hilfe“**. Der Name **„Formulare“** gehört jetzt dem neuen Reiter `dfl`.
- **📑 Formulare** (`dfl`, Gruppe Alltag, schaltbar): Dateiablage. Dateien (beliebige Typen außer Programmdateien, `DF_BLOCK`; max. 30 MB) liegen im QM-Ordner im Unterordner `Formulare/` (`dfSaveFile`, wie `Originale/`), in den Daten `dfiles:[{id,title,fname,path,size,ext,cat,note,text,at,by,updatedAt,updatedBy}]` (`text` = Suchtext, nur .docx/.txt/.csv). Kategorien `dfCats:[{id,name,parent}]` beliebig verschachtelt bis Tiefe 4 (`DF_DEPTH`), Ansicht wie ein Explorer mit Pfad. Hochladen/Ändern/Löschen/Kategorien `canEdit()`; Ansehen/Drucken/Öffnen alle. Drucken: .docx → `docxToHtml` → `doPrint` (kann vom Original abweichen; „Öffnen“ lädt das Original), PDF → neuer Tab, Bilder/.txt → Druckfenster, sonst Download. Im Probemodus kein Hochladen. Löschen/Ersetzen entfernt auch die Datei im Ordner (`dfRemove`).
- **Gemeinsame Suche** `smBar(key,…)`/`smMatch(key,q,name,content)` mit Auswahl „Name und Inhalt / nur Name / nur Inhalt“ (`SM`, `SQ`): Formulare (Inhalt = Suchtext + Beschreibung), Anleitungen (Inhalt = Beschreibung, Feldnamen, Eintragswerte), Arbeitshilfen.
- **⚙️ Einstellungen nach Reitern geordnet** (`renderSettings` in p15; Karten als `setCard*()` in p5): Abschnitte `setSec` = hb (Apotheke, Hauptkapitel, alte Versionen, Bereich Arbeitshilfen) · dl (Erinnerungen dieses PCs) · q (Rhythmen: Audits/Selbstinspektion/Managementbewertung, Bereiche Fehler & Beschwerden, Managementbewertung) · al (Bereiche Formulare, Anleitungen, Schulungen) · allg (Mitarbeiter, PIN, Sicherung, dieser PC, App). Mitarbeiter-PCs sehen nur dl und allg. **Neue Einstellungen immer dem passenden Abschnitt zuordnen.** Tests öffnen einen Abschnitt mit `setSec='…'; setView('settings')`.
- Tests: `tests/test_stufe4.py` deckt auch 3.0 ab (Formulare, Suche, Einstellungen). 15 Unterreiter.

## Seit 3.1 (Stufe 4, Teil 3)
Neues Teil `src/p17_equip.js` (in `build.py` nach p16), zwei schaltbare Reiter in der Gruppe Alltag, für alle Rollen; jetzt 17 Unterreiter, 11 Fristen-Bereiche (Leitung).
- **🔧 Geräte & Prüfmittel** (`dev`, `devices[]`): je Gerät mehrere Prüfungen `checks[]` (was, Abstand in Monaten, nächster Termin `due`), Verlauf `log[]`. Prüfung eintragen (alle; nächsten Termin nur `canEdit()` änderbar) setzt `due` weiter; „nicht bestanden“ lässt den Termin stehen und setzt `status:'defekt'`; ältere nachgetragene Prüfungen verschieben den Termin nicht. Defekt melden: alle (optional → `incDlg`), wieder freigeben/ausmustern `canEdit()`, löschen `lead()`. Zertifikate im Unterordner `Nachweise Geräte/` (`eqSaveFile`; werden beim Löschen eines Eintrags nicht mitgelöscht). `EQ_MUSTER` = allgemeine Vorschläge ohne Gewähr.
- **🚚 Lieferanten** (`sup`, `suppliers[]`): Bewertung in Schulnoten (`SUP_CRIT`, 0 = nicht beurteilbar; Schnitt ≤ 2,5 geeignet, ≤ 3,9 bedingt, sonst nicht; änderbar), nächste Bewertung `supNext` (je Lieferant `months`, sonst `settings.supMonths`), Erlaubnis mit Ablaufdatum, Reklamationen (eintragen alle, erledigen `canEdit()`; Frist 14 Tage).
- Anbindung: `eqDlItems` (Fristen), `s4Badge`, `s4Tiles` (Kacheln nur, wenn es Einträge gibt), `eqSnap`/`eqSnapRows` (Managementbewertung, `snap.eq`, fehlt bei alten Bewertungen), `eqSections` → `3 Nachweise/Geräte und Lieferanten.docx`. `qm_remind.v = 2`: ältere Erinnerungs-Einstellungen bekommen `dev`/`sup` automatisch dazu.
- **Behobener Fehler (2.7–3.0):** „Sicherung wiederherstellen“ übernahm nur die Bereiche bis 2.6. Jetzt alle Schlüssel aus `emptyData()` – **neue Datenbereiche deshalb immer in `emptyData()` eintragen.** (Die Sicherungsdateien selbst waren immer vollständig. Abgelegte Dateien in `Formulare/`, `Originale/`, `Nachweise Geräte/` stehen nicht in der Sicherungsdatei.)
- Tests: `tests/test_stufe5.py`; **alle auf einmal: `bash tests/run_all.sh`** (gleichzeitig, eigener Port je Datei über `QMPORT`, ca. 2 Minuten).

## Seit 3.2 (Stufe 4, Teil 4)
**Reiter „Anleitungen“ entfernt** (Wunsch des Nutzers: Dopplung mit 🧰 Arbeitshilfen; Arbeitshilfen bleiben). Weg sind `renderForms`, Mustervorlagen, Schalter und Fristen-Bereich `forms`; **`p12_forms.js` ist nur noch der Kern** (Felder, Eintragen, Korrigieren, Gegenzeichnen, Drucken) für die Pläne. Alte `formTpl` ohne `th` und ihre Einträge bleiben in den Daten (Nachweise!) und stehen unter ⚙️ Einstellungen → Alltag → „Frühere Anleitungen“ (`thOldCard`: PDF, als Plan übernehmen). Nicht wieder einführen.
- **🌡️ Temperatur & Hygiene** (`src/p18_th.js`, Reiter/Schalter/Fristen-Bereich `th`, Gruppe Alltag, alle Rollen): Plan = Vorlage in `formTpl` mit `th:'temp'|'hyg'`, dazu `days[]` (Wochentage, 0 = So), `thSince` (ab hier zählen Lücken), `gaps{iso:{note,by,at}}` (Grund; Schlüssel = erster Tag des Zeitraums). `settings.thClosed{iso:Grund}` = geschlossene Tage für alle Pläne.
- `thCols(t,a,b)` liefert Tage/Wochen/Monate mit Stand `ok|part|bad|gap|why|due|closed|pre|future`; `thPer` = Zeitraum der Ansicht (Monat/Quartal/Jahr); `thStats`, `thGrid`, `thChart` (SVG, je Einheit + Sollbereich ein Bild, max. 3 Linien, Farben `TH_COL` geprüft; Lücken unterbrechen die Linie), `thPdf` (Monatsbericht), `thSection` → `3 Nachweise/Temperatur und Hygiene.docx`, `thSnap` (Managementbewertung `snap.th`).
- **Lücken werden nie automatisch gefüllt**: nachtragen (Zeitstempel bleibt sichtbar), geschlossen (`canEdit()`) oder Grund notieren (alle, bleibt als Lücke sichtbar). Pläne anlegen/ändern/archivieren `canRelease()`. `qm_remind.v = 3`.
- Tests: `tests/test_stufe6.py`. Weiterhin 17 Unterreiter, 11 Fristen-Bereiche (Leitung), 10 Kacheln.

## Seit 3.3 (Überschneidungen bereinigt, vom Nutzer so entschieden)
- **Gerät ↔ Temperaturplan**: `devices[].plan` = Plan-ID; Knöpfe „🌡️ Messwerte ansehen“ (Gerät) und „🔧 Gerät: …“ / „🔗 verbinden“ (`thDevHtml`). Wartung bleibt bei Geräten, Messwerte beim Plan.
- **Arbeitshilfen und SOPs bleiben getrennt**: SOP = verbindliche, freigegebene Regel im Handbuch; Arbeitshilfe = praktischer Tipp vom Team. Steht so in beiden Bereichen, im PDF und in der Hilfe; nur ein optionaler Verweis (`helps[].docId`). Nicht vermischen.
- **Probleme mit Lieferanten nur beim Lieferanten**: Hinweis und Knopf im Melde-Fenster (`supClaimPick`, nimmt den Text mit). Qualitätsmangel eines Arzneimittels weiter unter Fehler & Beschwerden (AMK).
- **📚 Fertige Vorlagen** unter Formulare (`DF_TPL`, `dfTplDlg`): Wareneingang, Einarbeitung, Rückruf als Word-Datei, nur auf Klick abgelegt (`dfiles[].tpl = 1`: Druck mit Tabelle in voller Breite).
- Tests: `tests/test_stufe7.py`.

## Seit 3.4 (Dokumentenlenkung, Feiertage)
- **Schulung nach Freigabe nur auf Wunsch**: Haken `#rTr` (`trRelChk`, zuerst aus) in `releaseDlg` und `bulkReleaseDlg` → `trFromDocs(ids, note)` öffnet `trDlg('', pre)` vorausgefüllt; gespeichert wird erst dort.
- **📋 Änderungsliste** (`chgDlg`): Zeitraum → PDF über `changesSection(a, b)`; ohne a/b = alles (Amtsapotheker-Paket). Knöpfe unter ⬇️ Herunterladen und 🗄️ Archiv.
- **Interne Audits und Selbstinspektion bleiben beide**, der Unterschied steht in beiden Bereichen (`prfInfo`) und in der Hilfe: Audit = Mitarbeiter/Kapitel, Selbstinspektion = Betrieb/Checkliste (§ 2a ApBetrO).
- **Feiertage NRW** (`thHolOf`, berechnet) gelten bei Temperatur & Hygiene als geschlossen; `settings.thHol = 0` schaltet ab (fehlt = an). Immer `thShut(iso)` fragen, nicht `thClosed()` allein.
- Tests: `tests/test_stufe8.py`. Tests mit Tagesplänen setzen `thHol = 0`, damit sie an jedem Kalendertag laufen.

## Seit 3.5 (Word-Dokumente bei den Arbeitshilfen)
- `helps[].file {fname,path,size,at,by}` + `helps[].text` (Suchtext); Original im QM-Ordner unter `Arbeitshilfen/` (`AH_DIR`), Anzeige wird beim Öffnen mit `docxToHtml` erzeugt (`ahDocHtml`, Zwischenspeicher `AH_DOC`), nie in den Daten gespeichert. Nur .docx.
- Hochladen (`ahUpDlg`, mehrere auf einmal) und neue Fassung (`ahDlg` → `#ahF`) dürfen **alle**; frühere Fassungen samt Datei in `hist[].file`. Dateien werden nur beim Löschen (`lead()`) entfernt. `helpsSection()` ist jetzt async.
- Vom Nutzer entschieden: getrennt von 📑 Formulare (Vordrucke zum Ausdrucken/Ausfüllen), Hinweis steht in beiden Bereichen.
- Tests: `tests/test_stufe9.py`.

## Datenmodell (`qm-handbuch-daten.json`)
`{ format:1, app:'luisen-qm', settings:{apoName,hbTitle,owner,qmb,reviewMonths,pinHash,linksInit}, people:[{id,name,short,off}],
  docs:[…], reads:{docId:{personId:{v,at,pc}}}, links:[{id,title,url,group,note}], log:[{at,who,pc,what}], savedAt, savedBy }`

Dokument: `{ id, kind:'kap'|'sop', parent, no, title, order, status:'aktiv'|'archiv', archivedAt, archivedBy, archiveNote, archivedWith, restoredAt,
  body (gültige Fassung), v (0 = nie freigegeben), readV (ab dieser Version muss neu bestätigt werden), readReq, relAt, relBy, note, author,
  reviewDue (JJJJ-MM-TT), lastCheck:{at,by}, draft:{body,title,no,at,by}|null, hist:[{v,title,no,body,relAt,relBy,note,author}], files:[{name,path,at,size}], createdAt, updatedAt }`

Seit 1.1 zusätzlich: `people[].perm`, `people[].pinHash`, `settings.groups`, `settings.varchOff`, `settings.varchYears`,
`varch:[{id,docId,kind,no,title,v,relAt,relBy,at,by,reason,file,size}]`.
Seit 2.0 zusätzlich: `docs[].ref`, `settings.siMonths`, `settings.siCustom`,
`siRuns:[{id,start,by,areas:[{id,title,items:[{id,q,ref,hint,own}]}],ans:{itemId:{a,note,at,by}},createdAt,closedAt,closedBy,nextDue,team,summary,dropped}]`,
`measures:[{id,title,src,why,who,due,status,created,createdBy,run,item,siQ,doneAt,doneBy,doneNote,effDue,effAt,effBy,effNote,updatedAt}]`.
Seit 2.2 zusätzlich: `people[].pos`, `settings.auditPerYear`, `settings.auditRoles {KAPITELNR_ohne_Leerzeichen: [Positionen] | [] = nicht auditieren}`,
`measures[].audit/ap/ad`, `auditQ:[{id,no,q,hint,off,offAt,offBy}]` (off seit 2.5), `docs[].bak:[{t,u}]` (seit 2.6),
`audits:[{id,kind:'plan'|'extra'|'nach'|'neu',year,half,start,due,reason,chapters:[{id,no,title,roles:[]}],people:[{id,added,late}],
ticks:{personId:{docId:{at,date,by,res:'ok'|'abw',note,pc}}},createdAt,createdBy,closedAt,closedBy,summary,complete}]`.
Seit 2.7 zusätzlich (alle optional, alte Dateien bleiben lesbar – `normData` ergänzt/bereinigt):
`trainings:[{id,title,kind:'schulung'|'unterweisung'|'einarbeitung'|'sonst',date,due,trainer,descr,docIds[],pos[],sel[],recur,quiz|null,att:{pid:{at,date,by,mode,passed,score,total,pct,tries,note,pc}},closedAt,closedBy,prev,createdAt,createdBy}]`,
`incidents:[{id,no,kind,date,area,desc,immediate,sev,by,cause,resp,reply,amk,amkNote,docId,form,status:'neu'|'bearb'|'zu',closedAt,closedBy,closeNote,createdAt,createdBy,pc}]`, `measures[].inc`,
`formTpl:[{id,no,title,descr,docId,freq,counter,fields:[{id,t,label,req,unit,min,max,opts}],off,createdAt,createdBy}]`, `formRec:[{id,tpl,tplNo,tplTitle,fields,vals,date,by,note,counter:{at,by}|null,edits[],createdAt,pc}]`.
Seit 2.8: `mgmt:[{id,date,people,status:'entwurf'|'zu',snap,prevGoals[],goals[],wirk,aend,res,entsch,closedAt,closedBy,…}]`, `settings.mgmtMonths`, `measures[].mgmt`.
Seit 2.9: `helps:[{id,title,cat,goal,who,steps[],notes,docId,off,createdAt,createdBy,updatedAt,updatedBy,hist[]}]`, `settings.mods {key:0}`.
Seit 3.0: `dfCats:[{id,name,parent}]`, `dfiles:[{id,title,fname,path,size,ext,cat,note,text,at,by,updatedAt,updatedBy}]` (Dateien in `Formulare/`).
Seit 3.1: `devices:[{id,no,name,maker,serial,loc,resp,firm,note,checks:[{id,what,months,due}],status:'ok'|'defekt',off,log:[{id,date,kind:'pruef'|'defekt'|'ok'|'info',check,what,res:'ok'|'maengel'|'nein'|'',by,note,file,at,pc}],createdAt,createdBy}]`,
`suppliers:[{id,no,name,cat,contact,phone,mail,note,months,permit,permitUntil,status:''|'ja'|'bedingt'|'nein',off,evals:[{id,date,by,sc,avg,res,note,at}],claims:[{id,date,desc,by,done,doneNote,at}],createdAt,createdBy}]`, `settings.supMonths`.
Seit 3.5: `helps[].file/text`, `helps[].hist[].file/text`.
Seit 3.4: `settings.thHol` (0 = Feiertage aus).
Seit 3.3: `devices[].plan`.
Seit 3.2: `formTpl[].th/days/thSince/gaps`, `settings.thClosed`.
Umwandlungen der echten Word-Dateien des Nutzers (.doc → .docx) bleiben ausschließlich im privaten Arbeitsordner, nie im Repository.

Lesestatus: bestätigt, wenn `reads[doc][person].v >= readV`; älter = orange („neu lesen“).

## Tests
```
python3 tests/make_fixtures.py          # erzeugt Test-Word-Dateien in tests/out (nicht im Repo)
python3 tests/testserver.py &           # vor jedem Lauf frisch starten (Port 8765)
cd tests && CHROME=/opt/pw-browsers/chromium python3 test_qm.py   # muss „ERGEBNIS: alles OK“ melden
# Testserver zwischen den Läufen neu starten, dann:  CHROME=/opt/pw-browsers/chromium python3 test_stufe2.py   # ebenfalls „alles OK"
# (einmalig: pip install playwright python-docx – Chromium liegt schon unter /opt/pw-browsers)
```
Geprüft u. a.: Word-Import (Überschriften, Listen, verbundene Zellen, Links, Bilder, Sonderzeichen), Entwurf/Freigabe/Versionen, Lesebestätigung,
SOP-Aufklappfelder, Archiv, Rechte/Anmeldung, Hauptkapitel, Archiv alter Versionen (5 Jahre, löschen, ausschalten), Nummerierung, App-Installation, Mustergliederung, Suche, Word-Export (mit python-docx geprüft, Rundreise), PDF-Druckansicht, Amtsapotheker-Paket, Links, PIN, zwei PCs;
seit 2.6: BAK-Leitlinien (Anzeige, Editor, nur https, Word/PDF, Datei, Paket); seit 2.5: Auditfragen archivieren/wiederherstellen (nicht im Audit, Druck, Filter, Datei); seit 2.4: Speichern-Knopf; seit 2.3: Paket-Rundreise (herunterladen, unverändert/geändert/neu, SOP über Kapitelnummer);
seit 2.2: Positionen, Mitarbeiterliste (Editor, Druck, Word, Sicherheit), Auditfragen (hochladen, ändern, löschen, sichern), Audits (starten, abhaken, Abweichung → Maßnahme, neue Mitarbeiter, Drucke, Abschluss, 2× jährlich, außerplanmäßig);
seit 2.7: eigene Datei `tests/test_stufe2.py` (Schulungen mit Quiz/Präsenz/Wiederholung, Fehler & Beschwerden mit Maßnahme/AMK/Abschluss, Formulare mit Sollbereich/Gegenzeichnung/Korrektur/PDF, alte und beschädigte Daten, Amtsapotheker-Paket, Sicherung);
seit 2.0: Ablaufdiagramme (anlegen, bearbeiten, speichern, Suche, Word/PDF, Sicherheit), Selbstinspektion, Maßnahmen, QM-Paket, Sammel-Freigabe, Anleitung/?-Hilfe.
Der Testserver hält die Dateien nur im Speicher: vor jedem Lauf neu starten.

## Ausbaustufen (geplant)
- Stufe 2: **erledigt in 2.7** (Schulungen mit Quiz, Fehler-/Beschwerdeprotokoll, ausfüllbare Formulare). Denkbar als Feinschliff: Formular-Bilder/Unterschrift, Schulungen aus Kapitel-Änderungen automatisch vorschlagen.
- Stufe 3: **erledigt in 2.8** (Erinnerungen je Bereich/Arbeitsplatz, Fristen-Übersicht, Managementbewertung).
- Stufe 4: **Teil 1 in 2.9** (Reiter-Gruppen, Bereiche ausschaltbar, Arbeitshilfen); Teil 2 in 3.0 (Formulare-Ablage, Anleitungen, Einstellungen nach Reitern); Teil 3 in 3.1 (Geräte, Lieferanten); Teil 4 in 3.2 (Temperatur & Hygiene); Rest siehe „Seit 2.9“.
