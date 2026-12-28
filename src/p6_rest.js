/* ============================================================
   STANDARD-LINKS (werden beim ersten Start einmal angelegt, danach frei änderbar)
   ============================================================ */
const DEFAULT_LINKS = [
  { group: 'Gesetze und Verordnungen', title: 'Apothekenbetriebsordnung (ApBetrO)', url: 'https://www.gesetze-im-internet.de/apobetro_1987/' },
  { group: 'Gesetze und Verordnungen', title: 'Apothekengesetz (ApoG)', url: 'https://www.gesetze-im-internet.de/apog/' },
  { group: 'Gesetze und Verordnungen', title: 'Arzneimittelgesetz (AMG)', url: 'https://www.gesetze-im-internet.de/amg_1976/' },
  { group: 'Gesetze und Verordnungen', title: 'Arzneimittelverschreibungsverordnung (AMVV)', url: 'https://www.gesetze-im-internet.de/amvv/' },
  { group: 'Gesetze und Verordnungen', title: 'Betäubungsmittelgesetz (BtMG)', url: 'https://www.gesetze-im-internet.de/btmg_1981/' },
  { group: 'Gesetze und Verordnungen', title: 'Betäubungsmittel-Verschreibungsverordnung (BtMVV)', url: 'https://www.gesetze-im-internet.de/btmvv_1998/' },
  { group: 'Behörden und Institute', title: 'BfArM – Bundesinstitut für Arzneimittel und Medizinprodukte', url: 'https://www.bfarm.de/', note: 'Rückrufe, Lieferengpässe, Bundesopiumstelle (BtM)' },
  { group: 'Behörden und Institute', title: 'Paul-Ehrlich-Institut (Impfstoffe, Blutprodukte)', url: 'https://www.pei.de/' },
  { group: 'Behörden und Institute', title: 'Robert Koch-Institut (Hygiene, STIKO-Empfehlungen)', url: 'https://www.rki.de/' },
  { group: 'Behörden und Institute', title: 'StädteRegion Aachen (Amtsapotheker / Gesundheitsamt)', url: 'https://www.staedteregion-aachen.de/' },
  { group: 'Berufsorganisationen', title: 'ABDA – Bundesvereinigung Deutscher Apothekerverbände', url: 'https://www.abda.de/', note: 'u. a. Arzneimittelkommission (AMK), Leitlinien zur Qualitätssicherung' },
  { group: 'Berufsorganisationen', title: 'Apothekerkammer Nordrhein', url: 'https://www.aknr.de/' },
  { group: 'Berufsorganisationen', title: 'Apothekerverband Nordrhein', url: 'https://www.av-nr.de/' },
  { group: 'Fachinformation', title: 'Pharmazeutische Zeitung', url: 'https://www.pharmazeutische-zeitung.de/' },
  { group: 'Fachinformation', title: 'Deutsche Apotheker Zeitung', url: 'https://www.deutsche-apotheker-zeitung.de/' },
  { group: 'Fachinformation', title: 'DAC/NRF (Rezepturhinweise)', url: 'https://www.dac-nrf.de/' },
  { group: 'Fachinformation', title: 'securPharm (Fälschungsschutz)', url: 'https://www.securpharm.de/' },
];

/* ============================================================
   MUSTERGLIEDERUNG – wird nur auf Wunsch geladen, immer als ENTWURF.
   Kurz-Schreibweise: "## " Überschrift, "### " Unterüberschrift, "- " Aufzählung, "1. " nummeriert,
   "> " Hinweis-Kasten, [[…]] = gelb markierter Platzhalter zum Ausfüllen, **fett**.
   ============================================================ */
function md(src){
  const inl = s => esc(s).replace(/\[\[(.+?)\]\]/g, '<span class="ph">[$1]</span>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  let out = '', list = '';
  const close = () => { if (list) { out += '</' + list + '>'; list = ''; } };
  for (const raw of src.trim().split('\n')) {
    const l = raw.trim();
    if (!l) { close(); continue; }
    let m;
    if ((m = l.match(/^(#{2,3}) (.*)$/))) { close(); out += `<h${m[1].length}>${inl(m[2])}</h${m[1].length}>`; }
    else if ((m = l.match(/^- (.*)$/))) { if (list !== 'ul') { close(); out += '<ul>'; list = 'ul'; } out += '<li>' + inl(m[1]) + '</li>'; }
    else if ((m = l.match(/^\d+\. (.*)$/))) { if (list !== 'ol') { close(); out += '<ol>'; list = 'ol'; } out += '<li>' + inl(m[1]) + '</li>'; }
    else if ((m = l.match(/^> (.*)$/))) { close(); out += '<blockquote><p>' + inl(m[1]) + '</p></blockquote>'; }
    else if (l.startsWith('|')) { close(); const cells = l.replace(/^\||\|$/g, '').split('|').map(c => c.trim()); out += '<table><tbody><tr>' + cells.map(c => '<th>' + inl(c) + '</th>').join('') + '</tr><tr>' + cells.map(() => '<td><br></td>').join('') + '</tr><tr>' + cells.map(() => '<td><br></td>').join('') + '</tr></tbody></table>'; }
    else { close(); out += '<p>' + inl(l) + '</p>'; }
  }
  close(); return out;
}
const SOP_TPL = md(`
## 1. Zweck
[[Wozu dient diese Arbeitsanweisung?]]
## 2. Geltungsbereich
[[Für welche Tätigkeiten und welche Mitarbeiter gilt sie?]]
## 3. Zuständigkeit
- Durchführung: [[z. B. PTA, PKA, Apotheker/in]]
- Kontrolle / Freigabe: [[z. B. Apothekenleitung]]
## 4. Ablauf
1. [[Erster Schritt]]
2. [[Zweiter Schritt]]
3. [[Dritter Schritt]]
## 5. Dokumentation
[[Was wird wo dokumentiert und wie lange aufbewahrt?]]
## 6. Mitgeltende Unterlagen
[[Anleitungen, Checklisten, andere SOPs]]
`);
function sop(zweck, geltung, zust, ablauf, doku, mit){
  return md(`## 1. Zweck\n${zweck}\n## 2. Geltungsbereich\n${geltung}\n## 3. Zuständigkeit\n${zust}\n## 4. Ablauf\n${ablauf}\n## 5. Dokumentation\n${doku}\n## 6. Mitgeltende Unterlagen\n${mit || '[[Formulare, Checklisten, andere SOPs]]'}`);
}
const MUSTER = [
  { title: 'Einleitung und Lenkung des QM-Handbuchs', body: `
## Zweck des Handbuchs
Dieses Handbuch beschreibt das Qualitätsmanagementsystem der [[Name der Apotheke]] nach § 2a Apothekenbetriebsordnung (ApBetrO). Es legt fest, wie die betrieblichen Abläufe geregelt, überprüft und verbessert werden.
## Geltungsbereich
Das Handbuch gilt für alle Mitarbeiterinnen und Mitarbeiter der Apotheke [[ggf. Filialen nennen]].
## Aufbau
- **Kapitel** beschreiben die Grundsätze und Zuständigkeiten eines Bereichs.
- **SOPs** (Standardarbeitsanweisungen) beschreiben konkrete Arbeitsabläufe Schritt für Schritt. Sie sind dem jeweiligen Kapitel zugeordnet.
## Lenkung der Dokumente
- Das Handbuch wird elektronisch im Programm „QM-Handbuch“ geführt. Gültig ist immer die dort **freigegebene** Version.
- Änderungen werden als Entwurf erstellt und erst durch die Apothekenleitung freigegeben. Jede Freigabe erhält eine neue Versionsnummer mit Datum, Namen und Änderungsgrund. Frühere Versionen bleiben erhalten.
- Ausgedruckte Exemplare sind nur am Druckdatum gültig.
- Jedes Kapitel wird mindestens alle [[12]] Monate überprüft.
- Nicht mehr benötigte Kapitel werden archiviert, nicht gelöscht.
## Kenntnisnahme
Alle Mitarbeiter bestätigen im Programm, dass sie neue und geänderte Kapitel gelesen und verstanden haben.
## Aufbewahrung von Aufzeichnungen
Aufzeichnungen werden nach den gesetzlichen Fristen aufbewahrt (u. a. § 22 ApBetrO). [[Übersicht der Fristen ergänzen]]` },
  { title: 'Apothekenleitung, Qualitätspolitik und Qualitätsziele', body: `
## Qualitätspolitik
Unser Ziel ist die ordnungsgemäße, sichere und freundliche Versorgung unserer Kundinnen und Kunden mit Arzneimitteln, Medizinprodukten und pharmazeutischer Beratung.
- [[Leitsatz 1, z. B. Jede Abgabe wird fachlich geprüft.]]
- [[Leitsatz 2, z. B. Wir nehmen uns Zeit für Beratung.]]
- [[Leitsatz 3, z. B. Fehler werden offen angesprochen und dienen der Verbesserung.]]
## Verantwortung der Leitung
Die Apothekenleitung [[Name]] trägt die Gesamtverantwortung für das Qualitätsmanagementsystem, stellt die nötigen Mittel bereit und gibt die Dokumente frei.
## Qualitätsziele für [[Jahr]]
|Ziel|Maßnahme|Verantwortlich|Termin|Erreicht?|
## Managementbewertung
Einmal jährlich bewertet die Leitung das QM-System: Ergebnisse der Selbstinspektion, Fehler und Beschwerden, Schulungen, Zielerreichung, Änderungen von Vorschriften. Ergebnis und neue Ziele werden schriftlich festgehalten.` },
  { title: 'Organisation und Verantwortlichkeiten', body: `
## Organigramm
[[Organigramm einfügen: Leitung, Apotheker/innen, PTA, PKA, Boten, Auszubildende]]
## Zuständigkeiten
|Aufgabe|Zuständig|Vertretung|
## QM-Beauftragte/r
[[Name]] koordiniert das QM-System, organisiert Selbstinspektionen und Schulungen und berichtet der Leitung.
## Vertretung der Apothekenleitung
Bei Abwesenheit wird die Apothekenleitung nach § 2 Abs. 5 ApBetrO durch [[Name, Apotheker/in]] vertreten.
## Beauftragungen
- Herstellung und Prüfung: [[Name]]
- Betäubungsmittel: [[Name]]
- Hygiene: [[Name]]
- Datenschutz: [[Name]]
- Arbeitssicherheit / Brandschutz: [[Name]]` },
  { title: 'Personal, Einarbeitung und Fortbildung', body: `
## Personal
Pharmazeutische Tätigkeiten werden nur von pharmazeutischem Personal ausgeführt (§ 3 ApBetrO). Nicht pharmazeutisches Personal wird nur in seinem Aufgabengebiet eingesetzt.
## Einarbeitung neuer Mitarbeiter
Neue Mitarbeiter werden nach einem Einarbeitungsplan eingearbeitet (siehe SOP). Dazu gehören das Lesen der relevanten Kapitel dieses Handbuchs und die Bestätigung im Programm.
## Fortbildung und Schulung
- Jährlicher Schulungsplan: [[Themen, z. B. Hygiene, BtM, Rezeptur, Notfall, Datenschutz]]
- Pflichtunterweisungen: Arbeitsschutz, Brandschutz, Hygiene, Datenschutz.
- Teilnahme wird dokumentiert.` , sops: [
    { title: 'Einarbeitung neuer Mitarbeiter', body: sop('Neue Mitarbeiter werden strukturiert und vollständig eingearbeitet.', 'Alle neuen Mitarbeiter, Auszubildende und Praktikanten.', '- Einarbeitung: [[Pate/Patin]]\n- Abschluss: Apothekenleitung', '1. Begrüßung, Vorstellung im Team, Rundgang durch die Apotheke.\n2. Zugangsdaten, Schlüssel und Arbeitskleidung ausgeben; Schweigepflicht und Datenschutz unterschreiben lassen.\n3. Unterweisung Arbeitsschutz, Brandschutz, Notfall und Hygiene.\n4. Relevante Kapitel und SOPs im QM-Handbuch lesen und bestätigen.\n5. Begleitete Einarbeitung am Arbeitsplatz nach Plan.\n6. Abschlussgespräch nach [[4]] Wochen.', 'Einarbeitungsplan mit Unterschriften in der Personalakte; Lesebestätigungen im Programm.', 'Einarbeitungsplan / Checkliste [[ergänzen]]') }] },
  { title: 'Räume, Einrichtung und Hygiene', body: `
## Räume
Die Betriebsräume entsprechen § 4 ApBetrO. [[Raumplan / Besonderheiten]]
## Hygiene
Für die Hygiene gilt der Hygieneplan nach § 4a ApBetrO. Er regelt Reinigung, Desinfektion, Personalhygiene und Schädlingskontrolle.
|Bereich|Was|Womit|Wie oft|Wer|
## Schädlingsmonitoring
[[Verfahren / Dienstleister]]`, sops: [
    { title: 'Reinigung und Desinfektion', body: sop('Saubere Räume und Geräte nach Hygieneplan.', 'Offizin, Labor, Rezeptur, Lager, Sozialräume.', '- Durchführung: [[Mitarbeiter / Reinigungsdienst]]\n- Kontrolle: [[Hygienebeauftragte/r]]', '1. Reinigung nach Hygieneplan (Bereich, Mittel, Häufigkeit).\n2. Rezepturarbeitsplatz vor und nach jeder Herstellung reinigen und desinfizieren.\n3. Händedesinfektion vor Rezepturherstellung und nach Kundenkontakt mit Gesundheitsrisiko.\n4. Durchführung im Reinigungsplan abzeichnen.', 'Reinigungsplan, monatlich abgelegt, Aufbewahrung [[1 Jahr]].') }] },
  { title: 'Geräte, Prüfmittel und Temperaturüberwachung', body: `
## Geräte und Prüfmittel
Alle qualitätsrelevanten Geräte sind in einer Geräteliste erfasst.
|Gerät|Standort|Prüfung / Eichung|Nächster Termin|Zuständig|
## Waagen
Waagen werden nach den Vorgaben des Mess- und Eichrechts geeicht [[Eichfristen eintragen]] und vor Gebrauch geprüft (Nivellierung, ggf. Prüfgewicht).
## Kühlschränke
Die Temperatur der Arzneimittelkühlschränke (2–8 °C) wird [[täglich / kontinuierlich mit Datenlogger]] überwacht und dokumentiert.`, sops: [
    { title: 'Temperaturkontrolle Kühlschrank', body: sop('Sicherstellen, dass kühlpflichtige Arzneimittel bei 2–8 °C gelagert werden.', 'Alle Arzneimittelkühlschränke.', '- Kontrolle: [[Name / Arbeitsplatz]]\n- Bei Abweichung: Apotheker/in', '1. Temperatur [[täglich zu Arbeitsbeginn]] ablesen (aktuell, Minimum, Maximum) und eintragen.\n2. Min-/Max-Speicher zurücksetzen.\n3. Bei Werten außerhalb von 2–8 °C: sofort Apotheker/in informieren, Ware sperren, Dauer und Höhe der Abweichung ermitteln.\n4. Mit Hersteller / Fachinformation klären, ob die Ware weiter verwendet werden darf; Entscheidung dokumentieren.\n5. Ursache beheben (z. B. Tür, Gerät defekt), ggf. Ware umlagern.', 'Temperaturprotokoll bzw. Datenlogger-Auswertung, Abweichungen mit Entscheidung.') }] },
  { title: 'Beschaffung, Wareneingang und Lagerung', body: `
## Lieferanten
Arzneimittel werden nur von zugelassenen Großhändlern und Herstellern bezogen. [[Liste der Hauptlieferanten]]
## Wareneingang
Jede Lieferung wird auf Richtigkeit, Unversehrtheit, Verfalldatum und Kühlkette geprüft; Fertigarzneimittel stichprobenweise nach § 12 ApBetrO.
## Lagerung
Arzneimittel werden nach § 16 ApBetrO getrennt von anderen Waren, übersichtlich und unter den vorgeschriebenen Bedingungen gelagert. Kühlware 2–8 °C, Betäubungsmittel gesichert.
## Verfallkontrolle
Verfalldaten werden [[monatlich]] kontrolliert. Verfallene oder beanstandete Ware wird gesperrt und getrennt gelagert.`, sops: [
    { title: 'Wareneingang', body: sop('Nur einwandfreie Ware gelangt ins Lager.', 'Alle Lieferungen von Großhandel, Hersteller und Rückläufer.', '- Durchführung: PKA / PTA\n- Prüfung Fertigarzneimittel: pharmazeutisches Personal', '1. Kühlware zuerst: sofort auspacken und in den Kühlschrank.\n2. Lieferung mit Lieferschein bzw. Bestellung abgleichen (Artikel, Menge).\n3. Packungen auf Beschädigung, Verfalldatum und Fälschungsmerkmale prüfen; securPharm-Scan durchführen.\n4. Stichprobenprüfung von Fertigarzneimitteln nach § 12 ApBetrO dokumentieren.\n5. Abweichungen und Mängel reklamieren und notieren.\n6. Ware einlagern.', 'Prüfprotokolle Fertigarzneimittel; Reklamationen in der Warenwirtschaft.') },
    { title: 'Verfalldatenkontrolle', body: sop('Keine verfallene Ware wird abgegeben.', 'Gesamter Warenbestand inkl. Freiwahl und Kühlschrank.', '- Durchführung: [[PKA]]', '1. Monatlich die Liste der bald verfallenden Artikel aus der Warenwirtschaft ziehen.\n2. Artikel heraussuchen, zurückgeben oder als Retoure / Vernichtung kennzeichnen.\n3. Verfallene Ware getrennt und gekennzeichnet lagern.', 'Erledigte Liste mit Datum und Kürzel.') }] },
  { title: 'Arzneimittelabgabe und Beratung', body: `
## Abgabe verschreibungspflichtiger Arzneimittel
Verordnungen werden vor der Abgabe auf formale und inhaltliche Richtigkeit geprüft (AMVV, Rahmenvertrag, Rabattverträge). Bei Unklarheiten wird Rücksprache mit dem Arzt gehalten und dokumentiert.
## Selbstmedikation
Bei der Abgabe in der Selbstmedikation wird geprüft, ob die Selbstbehandlung angemessen ist; bei Bedarf wird an einen Arzt verwiesen.
## Information und Beratung
Die Beratung erfolgt nach § 20 ApBetrO durch pharmazeutisches Personal; die Vertraulichkeit ist gewährleistet. [[Beratungsplatz / Diskretionszone]]
## Botendienst
[[Regelung zum Botendienst nach § 17 Abs. 2 ApBetrO]]`, sops: [
    { title: 'Belieferung von Rezepten', body: sop('Fehlerfreie Belieferung ärztlicher Verordnungen.', 'Alle Rezepte (E-Rezept und Papier).', '- Pharmazeutisches Personal', '1. Rezept auf Gültigkeit und Vollständigkeit prüfen.\n2. Medikationscheck: Dosierung, Wechselwirkungen, Kontraindikationen, Doppelverordnungen.\n3. Rabattvertrag bzw. Austausch prüfen, Kunden informieren.\n4. Bei Unklarheiten Rücksprache mit dem Arzt; Änderung auf dem Rezept bzw. im E-Rezept dokumentieren.\n5. Ware scannen, abgleichen und mit Beratung abgeben.', 'Rezept- bzw. Abgabedaten in der Warenwirtschaft.') }] },
  { title: 'Betäubungsmittel und T-Rezepte', body: `
## Grundsätze
Betäubungsmittel werden nach BtMG und BtMVV erworben, gelagert, abgegeben und dokumentiert. Sie sind gegen unbefugte Entnahme gesichert.
## Dokumentation
Zu- und Abgänge werden lückenlos dokumentiert und monatlich von der Apothekenleitung geprüft (§ 13 BtMVV). [[Karteikarten oder elektronisch]]
## Aufbewahrung
Unterlagen werden nach den Vorgaben der BtMVV aufbewahrt [[Frist eintragen, derzeit 3 Jahre]].
## T-Rezepte
[[Regelung für Arzneimittel mit Lenalidomid, Pomalidomid, Thalidomid]]`, sops: [
    { title: 'Abgabe von Betäubungsmitteln', body: sop('Rechtssichere Abgabe und Dokumentation von Betäubungsmitteln.', 'Alle BtM-Verordnungen.', '- Pharmazeutisches Personal; Prüfung der Dokumentation: Apothekenleitung', '1. BtM-Rezept auf vollständige Angaben nach BtMVV prüfen (u. a. Höchstmenge, Gültigkeit, Kennzeichen).\n2. Bei Fehlern: Rücksprache mit dem Arzt, Änderung nach BtMVV vermerken.\n3. Abgabe und Teil III des Rezepts bzw. Abgabenachweis dokumentieren.\n4. Bestand fortschreiben.', 'BtM-Dokumentation, monatliche Prüfung mit Unterschrift.') }] },
  { title: 'Herstellung: Rezeptur und Defektur', body: `
## Grundsätze
Rezepturarzneimittel werden nach § 7, Defekturarzneimittel nach § 8 ApBetrO hergestellt. Vor der Herstellung wird die Plausibilität der Verordnung geprüft und dokumentiert.
## Ausgangsstoffe
Ausgangsstoffe werden nach § 11 ApBetrO geprüft (Identität, Prüfzertifikat).
## Herstellungs- und Prüfprotokolle
Jede Herstellung wird protokolliert und von einem Apotheker freigegeben. [[Vorlagen]]`, sops: [
    { title: 'Plausibilitätsprüfung und Rezepturherstellung', body: sop('Qualitativ einwandfreie und plausible Rezepturen.', 'Alle Rezepturen.', '- Plausibilitätsprüfung und Freigabe: Apotheker/in\n- Herstellung: PTA / Apotheker/in', '1. Plausibilität prüfen (Dosierung, Applikation, Kompatibilität, Stabilität, Haltbarkeit) und dokumentieren.\n2. Herstellungsanweisung festlegen.\n3. Arbeitsplatz reinigen; Hygiene beachten.\n4. Herstellung mit Einwaage-Dokumentation.\n5. Inprozess- und Endkontrolle, Kennzeichnung nach § 14 ApBetrO.\n6. Freigabe durch Apotheker/in.', 'Plausibilitätsprüfung, Herstellungsprotokoll, Freigabe.') },
    { title: 'Prüfung von Ausgangsstoffen', body: sop('Nur geprüfte Ausgangsstoffe werden verwendet.', 'Alle Ausgangsstoffe für Rezeptur und Defektur.', '- Pharmazeutisches Personal', '1. Prüfzertifikat auf Vollständigkeit prüfen.\n2. Identitätsprüfung durchführen.\n3. Prüfprotokoll erstellen und freigeben.\n4. Gefäß kennzeichnen (Prüfnummer, Datum, Verwendbarkeit).', 'Prüfprotokolle.') }] },
  { title: 'Arzneimittelrisiken, Rückrufe und Fälschungsverdacht', body: `
## Meldungen
Arzneimittelrisiken werden nach § 21 ApBetrO an die Arzneimittelkommission der Deutschen Apotheker (AMK) gemeldet.
## Rückrufe
Rückrufe und Chargenrückrufe werden unverzüglich bearbeitet (siehe SOP).
## Fälschungsverdacht
Bei einem Alarm im securPharm-System oder Verdacht auf Fälschung wird die Packung gesperrt und das Verfahren nach SOP eingehalten.`, sops: [
    { title: 'Bearbeitung von Rückrufen', body: sop('Betroffene Ware wird schnell erkannt und gesperrt.', 'Alle Rückrufe und Chargenrückrufe.', '- Durchführung: [[PKA / PTA]]\n- Verantwortung: Apotheker/in', '1. Rückruf-Informationen täglich sichten (z. B. AMK, Großhandel, Fachpresse).\n2. Bestand der betroffenen Artikel und Chargen prüfen (Lager, Freiwahl, Kühlschrank, Botendienst).\n3. Betroffene Ware sperren, kennzeichnen und nach Vorgabe zurückschicken.\n4. Falls nötig, Kunden informieren.\n5. Ergebnis dokumentieren (auch „nicht vorrätig“).', 'Rückrufliste mit Datum, Ergebnis und Kürzel.') }] },
  { title: 'Pharmazeutische Dienstleistungen und Impfungen', body: `
## Angebotene Dienstleistungen
[[z. B. Medikationsanalyse, Blutdruckmessung, Inhalationsschulung, Grippe- und COVID-19-Schutzimpfung]]
## Voraussetzungen
Durchführung nur durch geschultes Personal mit Nachweis. [[Schulungsnachweise]]
## Dokumentation
[[Dokumentation und Abrechnung je Dienstleistung]]` },
  { title: 'Datenschutz und IT', body: `
## Datenschutz
Personenbezogene Daten werden nach DSGVO und BDSG verarbeitet. Alle Mitarbeiter sind auf Vertraulichkeit verpflichtet. Datenschutzbeauftragte/r: [[Name / extern]]
## IT
- Passwörter werden nicht weitergegeben.
- Bildschirme werden beim Verlassen gesperrt.
- Datensicherung: [[Regelung, Dienstleister]]
## Datenpannen
Verdacht auf Datenpanne sofort an [[Name]] melden.` },
  { title: 'Arbeitsschutz, Notfall und Brandschutz', body: `
## Arbeitsschutz
Gefährdungsbeurteilungen liegen vor [[Ort]]. Unterweisungen erfolgen jährlich.
## Gefahrstoffe
Gefahrstoffverzeichnis und Betriebsanweisungen: [[Ort]]
## Notfälle
- Notruf: **112**
- Giftnotruf: [[Nummer des zuständigen Giftinformationszentrums]]
- Erste-Hilfe-Material und Ersthelfer: [[Ort / Namen]]
## Brandschutz
Feuerlöscher, Fluchtwege und Sammelplatz: [[Angaben]]`, sops: [
    { title: 'Notfall in der Offizin', body: sop('Schnelle und richtige Hilfe bei einem medizinischen Notfall.', 'Alle Mitarbeiter.', '- Alle; Koordination: anwesende/r Apotheker/in', '1. Situation erkennen, Ruhe bewahren, Hilfe rufen.\n2. Notruf 112 wählen: Wo? Was? Wie viele? Welche Verletzungen? Warten auf Rückfragen.\n3. Erste Hilfe leisten; Erste-Hilfe-Material holen.\n4. Andere Kunden betreuen, Zugang für den Rettungsdienst freihalten.\n5. Ereignis anschließend dokumentieren.', 'Notfallprotokoll.') }] },
  { title: 'Fehler, Beschwerden und Verbesserungen', body: `
## Fehlerkultur
Fehler und Beinahe-Fehler werden offen gemeldet, ohne Schuldzuweisung. Ziel ist, die Ursache zu finden und Wiederholungen zu vermeiden.
## Beschwerden
Kundenbeschwerden werden freundlich angenommen, dokumentiert und bearbeitet. Die Kundin bzw. der Kunde erhält eine Rückmeldung.
## Korrektur- und Vorbeugemaßnahmen
Für jede Abweichung wird festgelegt: Maßnahme, Verantwortlich, Termin, Wirksamkeitskontrolle.
|Datum|Fehler / Beschwerde|Ursache|Maßnahme|Verantwortlich|Erledigt am|` },
  { title: 'Selbstinspektion und Managementbewertung', body: `
## Selbstinspektion
Mindestens einmal jährlich wird das QM-System durch eine Selbstinspektion überprüft (§ 2a ApBetrO), z. B. anhand der Checklisten der Bundesapothekerkammer.
- Planung: [[Bereiche und Termine]]
- Durchführung: [[QM-Beauftragte/r]]
- Ergebnisse und Maßnahmen werden dokumentiert und verfolgt.
## Managementbewertung
Die Ergebnisse fließen in die jährliche Managementbewertung ein (siehe Kapitel „Apothekenleitung, Qualitätspolitik und Qualitätsziele“).
|Bereich|Datum|Ergebnis|Maßnahmen|Erledigt|` },
];
function musterDlg(){
  if (!lead()) return;
  const have = new Set(data.docs.filter(x => x.status === 'aktiv').map(x => x.title.toLowerCase()));
  dialog('📋 Mustergliederung laden', `<p style="margin-top:0">Die Mustergliederung enthält <b>${MUSTER.length} Kapitel</b> und <b>${MUSTER.reduce((n, k) => n + (k.sops || []).length, 0)} SOP-Vorlagen</b> mit Mustertexten nach der Apothekenbetriebsordnung. Gelb markierte Stellen <span class="doc-body"><span class="ph">[so]</span></span> füllen Sie mit Ihren Angaben aus.</p>
    <div class="hint">Alles wird als <b>Entwurf</b> angelegt. Mitarbeiter sehen erst etwas, wenn Sie ein Kapitel geprüft und freigegeben haben. Bitte die Mustertexte immer an Ihre Apotheke anpassen.</div>
    <p class="small muted">Bitte anhaken, was übernommen werden soll:</p>
    ${MUSTER.map((k, i) => `<label class="chk"><input type="checkbox" class="muK" data-i="${i}" ${have.has(k.title.toLowerCase()) ? '' : 'checked'}> <span><b>${esc(k.title)}</b>${have.has(k.title.toLowerCase()) ? ' <span class="badge grey">schon vorhanden</span>' : ''}${(k.sops || []).length ? '<br><span class="small muted">SOPs: ' + k.sops.map(s => esc(s.title)).join(', ') + '</span>' : ''}</span></label>`).join('')}`,
    [['Abbrechen', 'ghost', closeDlg], ['Übernehmen', 'gold', () => {
      const sel = [...document.querySelectorAll('.muK')].filter(c => c.checked).map(c => MUSTER[+c.dataset.i]);
      closeDlg(); if (!sel.length) return;
      let first = '';
      mutate(d => {
        const now = Date.now(); let ord = Math.max(0, ...d.docs.map(x => x.order || 0));
        let no = Math.max(0, ...d.docs.filter(x => x.kind === 'kap' && x.status === 'aktiv').map(x => parseInt(x.no, 10) || 0));
        const mk = (kind, parent, n, title, body) => { const id = uid(kind === 'sop' ? 's' : 'k'); d.docs.push({ id, kind, parent, no: n, title, order: ++ord, status: 'aktiv', body: '', v: 0, readV: 0, readReq: true, hist: [], files: [], createdAt: now, updatedAt: now, reviewDue: '', draft: { body, title, no: n, at: now, by: whoAmI() } }); return id; };
        for (const k of sel) {
          const n = String(++no), kid = mk('kap', '', n, k.title, md(k.body)); first ||= kid;
          (k.sops || []).forEach((s, j) => mk('sop', kid, n + '.' + (j + 1), s.title, s.body));
        }
        logAdd(d, 'Mustergliederung geladen (' + sel.length + ' Kapitel, als Entwurf)');
      }).then(() => { if (lastSaveOk) { cur = first; view = 'hb'; render(); flash('✓ Mustergliederung als Entwurf angelegt'); } });
    }]], true);
}

/* ============================================================
   DIALOGE UND HINWEISE
   ============================================================ */
let dlgFns = [];
function dialog(title, html, buttons, wide){
  const d = document.getElementById('dlg');
  document.getElementById('dlgH').textContent = title;
  document.getElementById('dlgB').innerHTML = html;
  if (typeof renderFlows === 'function') renderFlows(document.getElementById('dlgB'));
  dlgFns = (buttons || []).map(b => b[2]);
  document.getElementById('dlgF').innerHTML = (buttons || []).map((b, i) => `<button class="btn ${b[1] || ''}" onclick="dlgFns[${i}] && dlgFns[${i}]()">${esc(b[0])}</button>`).join('');
  d.classList.toggle('wide', !!wide);
  if (!d.open) { try { d.showModal(); } catch(e){ d.setAttribute('open', ''); } }
  document.getElementById('dlgB').scrollTop = 0;
}
function closeDlg(){ const d = document.getElementById('dlg'); if (d.open) d.close(); dlgFns = []; }
function alertBox(title, html){ dialog(title, '<p style="margin-top:0">' + html + '</p>', [['OK', 'gold', closeDlg]]); }
let flashT = null;
function flash(msg){
  let el = document.getElementById('flash');
  if (!el) { el = document.createElement('div'); el.id = 'flash'; el.className = 'flash'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.style.display = '';
  clearTimeout(flashT); flashT = setTimeout(() => { el.style.display = 'none'; }, 3500);
}

/* ============================================================
   UPDATES (neue Programmversion von GitHub) – kommen automatisch
   ============================================================ */
let updTimer = null;
async function checkUpdate(manual){
  if (location.protocol === 'file:') { if (manual) alertBox('Notfall-Kopie', 'Diese Datei ist eine Notfall-Kopie. Updates gibt es nur über den normalen Link bzw. die installierte App.'); return; }
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
    const v = String((await r.json()).version || '');
    if (v && v !== APP_VERSION) {
      const bar = document.getElementById('updBar');
      bar.style.display = 'block';
      bar.innerHTML = `Neue Version ${esc(v)} ist da. <button class="btn small" onclick="doUpdate()">Jetzt aktualisieren</button>`;
      if (!updTimer) updTimer = setInterval(() => { if (!editing && !edDirty && !document.getElementById('dlg').open) doUpdate(); }, 30000);
    } else if (manual) alertBox('Alles aktuell', 'Sie haben die neueste Version (' + esc(APP_VERSION) + ').');
  } catch(e){ if (manual) alertBox('Keine Verbindung', 'Die Prüfung auf Updates hat nicht geklappt. Bitte später noch einmal versuchen.'); }
}
async function doUpdate(){
  if (editing && !confirmLeave()) return;
  edDirty = false;
  try { if (navigator.serviceWorker) { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update(); } if (window.caches) await caches.delete('luisen-qm'); /* nur den eigenen Speicher – der Kalender liegt auf derselben Adresse */ } catch(e){}
  location.reload();
}

/* ============================================================
   START
   ============================================================ */
setInterval(() => reload(false), POLL_MS);
setInterval(() => checkUpdate(false), 15 * 60 * 1000);
setTimeout(() => checkUpdate(false), 5000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) reload(false); });
window.addEventListener('beforeunload', e => { if (editing && edDirty) { e.preventDefault(); e.returnValue = ''; } });
document.getElementById('dlg').addEventListener('cancel', () => { dlgFns = []; });
/* Höhe der Kopfleiste (ein- oder zweizeilig) für Inhaltsverzeichnis und Editor-Leiste */
{ const h = document.getElementById('hdr'), setH = () => document.documentElement.style.setProperty('--hh', (h.offsetHeight || 66) + 'px'); if (window.ResizeObserver) new ResizeObserver(setH).observe(h); window.addEventListener('resize', setH); }
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
/* ---------- Als App installieren (Edge) ---------- */
let installEvt = window.__instEvt || null;
let installedElsewhere = false;   // App ist an diesem PC schon installiert, läuft hier aber im normalen Edge-Fenster
function isInstalled(){ return !!(window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || matchMedia('(display-mode: minimal-ui)').matches)); }
(async () => { try { if (navigator.getInstalledRelatedApps) { const l = await navigator.getInstalledRelatedApps(); installedElsewhere = l.length > 0; if (installedElsewhere && view === 'settings' && !editing) render(); } } catch(e){} })();
function updateInstBtn(){ const b = document.getElementById('instBtn'); if (b) b.style.display = installEvt && !isInstalled() ? '' : 'none'; }
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; updateInstBtn(); if (view === 'settings' && !editing) render(); });
window.addEventListener('appinstalled', () => { installEvt = null; updateInstBtn(); flash('✓ Installiert! Das QM-Handbuch hat jetzt ein eigenes Symbol auf dem Desktop und im Startmenü.'); if (view === 'settings' && !editing) render(); });
async function installApp(fromCard){
  installEvt = installEvt || window.__instEvt || null;
  if (installEvt) {
    const ev = installEvt; installEvt = null; window.__instEvt = null;
    try { ev.prompt(); const r = await ev.userChoice; if (r && r.outcome === 'dismissed') flash('Installation abgebrochen – Sie können es jederzeit wieder versuchen.'); } catch(e){ console.warn(e); }
    updateInstBtn(); if (view === 'settings' && !editing) render(); return;
  }
  if (!fromCard) { if (editing && !confirmLeave()) return; editing = null; edDirty = false; view = 'settings'; render(); setTimeout(() => document.getElementById('installCard')?.scrollIntoView({ behavior: 'smooth' }), 100); return; }
  // Edge bietet die Installation gerade nicht an → Grund und Weg von Hand erklären
  const file = location.protocol === 'file:';
  dialog('📲 Als App installieren', file
    ? `<p style="margin-top:0">Sie benutzen gerade die <b>Notfall-Kopie</b> von Laufwerk X:. Die kann Edge nicht installieren.</p><p>Öffnen Sie bitte in Edge den normalen Link <b>pabro666.github.io/QM-Handbuch</b> und klicken Sie dort unter ⚙️ Einstellungen auf diesen Knopf.</p>`
    : `<p style="margin-top:0">Edge bietet die Installation in diesem Moment nicht an. Meist hat das einen dieser Gründe:</p>
      <ol class="steps"><li><b>Das QM-Handbuch ist an diesem PC schon installiert.</b> Dann gibt es ein Symbol „QM-Handbuch“ auf dem Desktop bzw. im Startmenü (Windows-Taste drücken, „QM“ tippen). Oben rechts in der Adresszeile von Edge erscheint dann ein Knopf <b>„In App öffnen“</b>.</li>
      <li><b>Die Seite ist gerade erst geöffnet.</b> Warten Sie ein paar Sekunden, laden Sie die Seite neu (Taste <b>F5</b>) und klicken Sie erneut auf den Knopf.</li></ol>
      <p><b>So geht es von Hand (immer möglich):</b></p>
      <ol class="steps"><li>Rechts in der <b>Adresszeile</b> von Edge auf das kleine Symbol <b>„App verfügbar“</b> (Quadrat mit Pluszeichen ⊞) klicken → <b>„Installieren“</b>.</li>
      <li>Wenn das Symbol fehlt: oben rechts auf die <b>drei Punkte „…“</b> → <b>„Weitere Tools“</b> bzw. <b>„Apps“</b> → <b>„Diese Website als App installieren“</b> → Name „QM-Handbuch“ lassen → <b>„Installieren“</b>.</li>
      <li>Edge fragt danach, ob die App an die <b>Taskleiste</b> angeheftet und eine <b>Desktop-Verknüpfung</b> erstellt werden soll → beides anhaken → <b>„Zulassen“</b>.</li></ol>
      <p class="small muted">Installierte Apps sehen Sie jederzeit, wenn Sie in die Adresszeile von Edge <b>edge://apps</b> eintippen und Enter drücken. Dort kann man sie auch wieder entfernen.</p>`,
    [['Seite neu laden', 'ghost', () => location.reload()], ['OK', 'gold', closeDlg]], true);
}
/* ---------- Abmelden nach 30 Minuten ohne Benutzung ---------- */
['pointerdown', 'keydown', 'wheel'].forEach(t => document.addEventListener(t, () => { lastAct = Date.now(); }, { passive: true, capture: true }));
function idleCheck(){ if (me() && !editing && Date.now() - lastAct > 30 * 60 * 1000) logout(true); }
setInterval(idleCheck, 30000);
/* Alte Versionen nach Ablauf der Aufbewahrung löschen (nur am Leitungs-PC, einmal am Tag reicht) */
setInterval(() => varchCleanup(), 6 * 60 * 60 * 1000);
start();
</script>
</body>
</html>
