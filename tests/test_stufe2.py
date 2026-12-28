"""Test Stufe 2 (Version 2.7): Schulungen, Fehler & Beschwerden, Formulare (nur erfundene Namen und Inhalte).
Ablauf: python3 tests/testserver.py &  (frisch starten) ; cd tests ; CHROME=/opt/pw-browsers/chromium python3 test_stufe2.py"""
import asyncio, os, json, io, zipfile, datetime
from playwright.async_api import async_playwright
from test_qm import open_pc, sync, raw, last_download, check_docx, check, CHROME, HERE

TODAY = datetime.date.today()
def iso(d): return d.isoformat()
YEAR = str(TODAY.year)

async def btn(pg, label, scope='#dlgF'):
    await pg.click(f"{scope} button:has-text('{label}')"); await pg.wait_for_timeout(350)

async def app_text(pg): return await pg.inner_text('#app')
async def dlg_text(pg): return (await pg.inner_text('#dlgH')) + ' ' + (await pg.inner_text('#dlgB'))
async def dlg_open(pg): return await pg.evaluate("document.getElementById('dlg').open")
async def last_print(pg): return await pg.evaluate("window.__lastPrint ? window.__lastPrint.html : ''")
async def flash_txt(pg): return await pg.evaluate("(document.getElementById('flash')||{}).textContent || ''")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch(); errs = []
        L = await open_pc(b, 'http://localhost:8765', 'Leitung', errs)
        T = await open_pc(b, 'http://127.0.0.1:8765', 'Mitarbeiter', errs)

        # ---------- Vorbereitung: Mitarbeiter und ein Kapitel (alles erfunden)
        await L.evaluate("""mutate(d => {
          d.people.push({id:'pA', name:'Anna Muster', short:'AM', pos:'pta'}, {id:'pB', name:'Bert Beispiel', short:'BB', pos:'apo'}, {id:'pC', name:'Cleo Test', short:'CT', pos:'pka'}, {id:'pD', name:'Dora Probe', short:'DP'});
          d.docs.push({id:'dK1', kind:'kap', parent:'', no:'A 1', title:'Hygiene', order:1, status:'aktiv', body:'<p>Hände waschen.</p>', v:1, readV:1, hist:[], files:[], relAt:Date.now(), relBy:'Test'});
        })""")
        await sync(L, T)
        check(await L.locator(".tab[data-view=train]").count() == 1 and await T.locator(".tab[data-view=train]").count() == 1, "Reiter Schulungen für Leitung und Mitarbeiter")
        check(await T.locator(".tab[data-view=inc]").count() == 1 and await T.locator(".tab[data-view=forms]").count() == 1, "Reiter Fehler & Beschwerden und Formulare auch für Mitarbeiter")
        check('Fehler & Beschwerden' in await T.text_content('#tabs'), "Reiterbeschriftung lesbar")

        # ================= SCHULUNGEN =================
        await L.evaluate("setView('train')"); await L.wait_for_timeout(200)
        await L.click('#trNew'); await L.fill('#tT', 'Hygieneschulung'); await L.fill('#tR', 'Fa. Beispiel')
        await L.fill('#tU', iso(TODAY + datetime.timedelta(days=30))); await L.select_option('#tRec', '12')
        await L.check('.tDoc[value=dK1]'); await L.fill('#tC', 'Händehygiene und Flächen.')
        await L.select_option('#tWho', 'pos'); await L.wait_for_timeout(100)
        await btn(L, 'Speichern')
        check(await dlg_open(L), "Ohne gewählte Position bleibt das Fenster offen")
        check('Position' in await flash_txt(L), "Hinweis: mindestens eine Position wählen")
        await L.select_option('#tWho', 'all'); await btn(L, 'Speichern')
        r = await raw(L); t1 = r['trainings'][0] if r['trainings'] else {}
        check(len(r['trainings']) == 1 and t1['title'] == 'Hygieneschulung' and t1['recur'] == 12 and t1['docIds'] == ['dK1'] and t1['pos'] == [] and t1['sel'] == [], "Schulung angelegt (Wiederholung, Kapitel verknüpft, alle Mitarbeiter)")
        T1 = t1['id']
        check('Hygieneschulung' in await app_text(L) and '0 von 4' in await app_text(L), "Leitung sieht Schulung mit 0 von 4")

        # Mitarbeiter bestätigt am PC
        await sync(L, T); await T.evaluate("setView('train')"); await T.wait_for_timeout(200)
        check(await T.locator("text=✏️ Ändern").count() == 0 and await T.locator('#trNew').count() == 0, "Mitarbeiter sehen keine Bearbeiten-Knöpfe")
        await T.click(f"#tr_{T1} .chip:has-text('Anna Muster')"); await T.wait_for_timeout(300)
        check('Teilnahme bestätigen' in await T.inner_text('#dlgH') and 'Händehygiene' in await dlg_text(T) and 'Kapitel A 1 Hygiene' in await dlg_text(T), "Bestätigungsfenster mit Verknüpfung zum Kapitel")
        await btn(T, 'Bestätigen'); check(await dlg_open(T) and len((await raw(T))['trainings'][0]['att']) == 0, "Ohne Haken wird nichts gespeichert")
        await T.check('#tjOk'); await btn(T, 'Bestätigen'); await T.wait_for_timeout(400)
        a = (await raw(T))['trainings'][0]['att'].get('pA')
        check(a and a['passed'] and a['mode'] == 'klick' and a['by'] == 'Anna Muster' and a['date'] == iso(TODAY), f"Teilnahme gespeichert mit Name, Datum, Art {a and a['mode']}")
        check('1 von 4' in await app_text(T), "Fortschritt 1 von 4")
        await T.click(f"#tr_{T1} .chip:has-text('Anna Muster')"); await T.wait_for_timeout(250)
        check('Teilnahme' in await T.inner_text('#dlgH') and 'am PC bestätigt' in await dlg_text(T) and await T.locator("#dlgF button:has-text('zurücknehmen')").count() == 0, "Bereits erledigt: Info ohne Rücknahme für Mitarbeiter")
        await btn(T, 'Schließen')
        # Mein Nachweis
        await T.click(".chips >> text=Bert Beispiel"); await T.wait_for_timeout(250)
        check('Teilnahme bestätigen' in await app_text(T), "Meine offenen Schulungen: Bert sieht Knopf")
        await T.click("text=📄 Meinen Schulungsnachweis als PDF"); await T.wait_for_timeout(500)
        h = await last_print(T); check('Schulungsnachweis' in h and 'Bert Beispiel' in h and 'Hygieneschulung' in h and 'Anna' not in h, "Einzelnachweis-PDF nur mit eigenem Namen")

        # Quiz anlegen (Leitung)
        await sync(L, T); await L.click(f"#tr_{T1} button:has-text('Quiz')"); await L.wait_for_timeout(300)
        await btn(L, 'Quiz speichern'); check(await dlg_open(L) and 'vollständige Frage' in await flash_txt(L), "Leere Frage: Quiz wird nicht gespeichert")
        await L.fill('#tq_0', 'Wie lange Hände waschen?'); await L.fill('#to_0_0', '30 Sekunden'); await L.fill('#to_0_1', '3 Sekunden'); await L.fill('#to_0_2', '1 Sekunde')
        await L.click("text=➕ Frage hinzufügen"); await L.wait_for_timeout(150)
        await L.fill('#tq_1', 'Was gehört zur Händehygiene?'); await L.fill('#to_1_0', 'Desinfektion'); await L.fill('#to_1_1', 'Seife'); await L.fill('#to_1_2', 'Ringe tragen')
        await L.check('#tk_1_1'); await L.fill('#te_1', 'Ringe sammeln Keime.')
        await L.fill('#tqPass', '60')
        await L.click("#tqBody >> text=➕ Antwort >> nth=0"); await L.wait_for_timeout(100)
        check(await L.locator('#to_0_3').count() == 1 and await L.input_value('#tq_1') == 'Was gehört zur Händehygiene?', "Antwort hinzufügen behält die Eingaben")
        await btn(L, 'Quiz speichern'); await L.wait_for_timeout(300)
        qz = (await raw(L))['trainings'][0]['quiz']
        check(qz and len(qz['qs']) == 2 and qz['pass'] == 60 and len(qz['qs'][0]['opts']) == 3 and sum(o['ok'] for o in qz['qs'][1]['opts']) == 2, f"Quiz gespeichert: 2 Fragen, Grenze 60 %, Mehrfachauswahl ({qz and qz['pass']})")
        # Mitarbeiter macht das Quiz: erst falsch, dann richtig
        await sync(L, T); await T.click(f"#tr_{T1} .chip:has-text('Bert Beispiel')"); await T.wait_for_timeout(300)
        check('Quiz' in await T.inner_text('#dlgH') or '🧠' in await T.inner_text('#dlgH'), "Quiz öffnet sich statt einfacher Bestätigung")
        check('30 Sekunden' in await dlg_text(T) and 'checked' not in await T.inner_html('#dlgB'), "Quizfragen sichtbar, keine Vorauswahl")
        await btn(T, 'Auswerten'); check(await dlg_open(T) and 'beantworten' in await flash_txt(T), "Unbeantwortete Fragen werden verlangt")
        await T.click('[name="ta_0"][value="1"]'); await T.click('[name="ta_1"][value="2"]'); await btn(T, 'Auswerten')
        check('Noch nicht bestanden' in await T.inner_text('#dlgH') and '0 von 2' in await dlg_text(T) and 'Ringe sammeln Keime' in await dlg_text(T), "Falsche Antworten: Ergebnis, richtige Antwort und Erklärung")
        a = (await raw(T))['trainings'][0]['att'].get('pB'); check(a and a['passed'] is False and a['tries'] == 1, "Nicht bestanden wird als Versuch gespeichert")
        await btn(T, 'Nochmal versuchen'); await T.click('[name="ta_0"][value="0"]'); await T.click('[name="ta_1"][value="0"]'); await T.click('[name="ta_1"][value="1"]'); await btn(T, 'Auswerten')
        check('Bestanden' in await T.inner_text('#dlgH') and '100 %' in await dlg_text(T), "Zweiter Versuch bestanden (100 %)")
        a = (await raw(T))['trainings'][0]['att'].get('pB'); check(a and a['passed'] and a['mode'] == 'quiz' and a['tries'] == 2 and a['pct'] == 100, f"Quiz-Ergebnis gespeichert ({a and a['tries']} Versuche)")
        await btn(T, 'Schließen')

        # Präsenz erfassen, zurücknehmen
        await sync(L, T); await L.click(f"#tr_{T1} button:has-text('Teilnahme erfassen')"); await L.wait_for_timeout(250)
        check(await L.locator('.tpP').count() == 2, "Präsenz: nur noch Offene zur Auswahl")
        await L.check(f".tpP[value=pC]"); await L.fill('#tpN', 'Vor-Ort-Termin'); await btn(L, 'Speichern'); await L.wait_for_timeout(300)
        a = (await raw(L))['trainings'][0]['att'].get('pC'); check(a and a['mode'] == 'praesenz' and a['passed'] and a['note'] == 'Vor-Ort-Termin', "Teilnahme durch Leitung erfasst")
        await L.click(f"#tr_{T1} .chip:has-text('Cleo Test')"); await L.wait_for_timeout(250); await btn(L, 'zurücknehmen'); await btn(L, 'Zurücknehmen'); await L.wait_for_timeout(300)
        check('pC' not in (await raw(L))['trainings'][0]['att'], "Teilnahme zurückgenommen")
        # Abschließen, gesperrt, wieder öffnen
        await L.click(f"#tr_{T1} button:has-text('Abschließen')"); await L.wait_for_timeout(250)
        check('Cleo Test' in await dlg_text(L) and 'Dora Probe' in await dlg_text(L), "Abschließen zeigt, wer noch fehlt"); await btn(L, 'Abschließen'); await L.wait_for_timeout(300)
        check((await raw(L))['trainings'][0].get('closedAt'), "Schulung abgeschlossen")
        await sync(L, T); await T.click('.ftabs >> text=Abgeschlossen'); await T.wait_for_timeout(200); await T.click(f"#tr_{T1} .chip:has-text('Dora Probe')"); await T.wait_for_timeout(250)
        check('abgeschlossen' in await dlg_text(T), "Abgeschlossene Schulung nimmt keine Bestätigung mehr an"); await btn(T, 'OK')
        await L.click(f".ftabs >> text=Abgeschlossen"); await L.wait_for_timeout(200); await L.click(f"#tr_{T1} button:has-text('Wieder öffnen')"); await L.wait_for_timeout(300)
        check(not (await raw(L))['trainings'][0].get('closedAt'), "Wieder geöffnet")
        # Teilnehmerliste, Übersicht
        await L.click(".ftabs >> text=Offen"); await L.wait_for_timeout(200)
        await L.click(f"#tr_{T1} button:has-text('Teilnehmerliste')"); await L.wait_for_timeout(500)
        h = await last_print(L); check('Teilnehmerliste' in h and 'Anna Muster' in h and 'Unterschrift' in h and 'Fa. Beispiel' in h and '30 Sekunden' not in h and 'bestanden ab 60' in h, "Teilnehmerliste: Namen, Unterschriftenfeld, Referent, Quiz-Grenze – keine Quizlösung")
        await L.evaluate("trListPdf()"); await L.wait_for_timeout(300); h = await last_print(L); check('Schulungsübersicht' in h and 'Hygieneschulung' in h, "Schulungsübersicht als PDF")

        # Frist überschritten, Wiederholung, Rolle Teilnehmerkreis
        await L.evaluate(f"mutate(d => {{ const t = d.trainings[0]; t.due = '{iso(TODAY - datetime.timedelta(days=2))}'; }})"); await L.wait_for_timeout(200)
        check('Frist überschritten' in await app_text(L) and await L.locator('.tab[data-view=train] .count.red').count() == 1, "Überschrittene Frist: Kennzeichnung und roter Zähler")
        await L.evaluate(f"mutate(d => {{ const t = d.trainings[0]; t.date = '{iso(TODAY - datetime.timedelta(days=400))}'; t.closedAt = Date.now(); t.closedBy = 'Test'; }})"); await L.wait_for_timeout(300)
        check('Wiederholung fällig' in await app_text(L), "Wiederholung nach 12 Monaten fällig")
        await L.click("text=Wiederholung anlegen"); await L.wait_for_timeout(250); await btn(L, 'Anlegen'); await L.wait_for_timeout(400)
        r = await raw(L); t2 = [t for t in r['trainings'] if t.get('prev')]
        check(len(r['trainings']) == 2 and len(t2) == 1 and t2[0]['att'] == {} and t2[0]['quiz'] and not t2[0].get('closedAt') and t2[0]['title'] == 'Hygieneschulung', "Wiederholung angelegt (ohne Teilnahmen, mit Quiz)")
        check('Wiederholung fällig' not in await app_text(L), "Danach keine Wiederholungs-Erinnerung mehr")
        # Teilnehmerkreis nach Position / ausgewählt
        await L.evaluate("mutate(d => { d.trainings.push({id:'tPos', title:'Nur PTA', kind:'schulung', pos:['pta'], sel:[], docIds:[], att:{}, recur:0, quiz:null, createdAt:Date.now()}, {id:'tSel', title:'Nur Dora', kind:'unterweisung', pos:[], sel:['pD'], docIds:[], att:{}, recur:0, quiz:null, createdAt:Date.now()}); })"); await L.wait_for_timeout(300)
        tg = await L.evaluate("[trTargets(trById('tPos')).map(p=>p.name), trTargets(trById('tSel')).map(p=>p.name), trTargets(trById(%s)).length]" % json.dumps(t2[0]['id']))
        check(tg[0] == ['Anna Muster'] and tg[1] == ['Dora Probe'] and tg[2] == 4, f"Teilnehmerkreis: Position, Auswahl, alle {tg}")
        await L.evaluate("mutate(d => { d.people.push({id:'pE', name:'Emil Neu', short:'EN', pos:'pta'}); })"); await L.wait_for_timeout(300)
        check(await L.evaluate("trTargets(trById('tPos')).length") == 2 and await L.evaluate("trTargets(trById('tSel')).length") == 1, "Neuer Mitarbeiter erscheint automatisch (Position), Auswahl bleibt")
        await L.evaluate("mutate(d => { d.people = d.people.filter(p => p.id !== 'pE'); })")

        # ================= FEHLER & BESCHWERDEN =================
        await sync(L, T); await T.evaluate("setView('inc')"); await T.wait_for_timeout(200)
        await T.click('#incNew'); await T.wait_for_timeout(250)
        check(await T.locator('#iC').count() == 0 and await T.locator('#iR').count() == 0, "Mitarbeiter sehen im Meldefenster keine Leitungs-Felder")
        await btn(T, 'Speichern'); check(await dlg_open(T) and 'beschreiben' in await flash_txt(T), "Ohne Beschreibung keine Meldung")
        await T.select_option('#iK', 'besch'); await T.select_option('#iA', 'Botendienst'); await T.fill('#iY', 'Kunde beschwert sich über späte Lieferung.'); await T.fill('#iI', 'Entschuldigt.')
        await T.fill('#iD', iso(TODAY + datetime.timedelta(days=3))); await btn(T, 'Speichern'); check(await dlg_open(T) and 'Zukunft' in await flash_txt(T), "Datum in der Zukunft wird abgelehnt")
        await T.fill('#iD', iso(TODAY)); await btn(T, 'Speichern'); await T.wait_for_timeout(400)
        r = await raw(T); v1 = r['incidents'][0] if r['incidents'] else {}
        check(len(r['incidents']) == 1 and v1['no'] == f'V-{YEAR}-001' and v1['kind'] == 'besch' and v1['by'] == '' and v1['status'] == 'neu' and v1['area'] == 'Botendienst', f"Anonyme Meldung gespeichert: {v1.get('no')}")
        check(f'V-{YEAR}-001' in await app_text(T) and 'gemeldet von' not in await app_text(T), "Mitarbeiter sehen die Meldung, aber nicht, wer gemeldet hat")
        V1 = v1['id']
        await T.evaluate("setView('inc')"); await T.click('#incNew'); await T.wait_for_timeout(200)
        await T.select_option('#iK', 'beinahe'); await T.fill('#iY', 'Falsche Stärke fast abgegeben.'); await T.select_option('#iW', 'Anna Muster'); await btn(T, 'Speichern'); await T.wait_for_timeout(400)
        v2 = (await raw(T))['incidents'][1]; check(v2['no'] == f'V-{YEAR}-002' and v2['by'] == 'Anna Muster', "Zweite Meldung bekommt Nummer 002 und den Namen")
        check(await T.evaluate("lsGet('incBy')") == 'Anna Muster', "Name wird für die nächste Meldung vorgeschlagen")
        await T.evaluate("setView('inc')"); await T.click('#incNew'); await T.wait_for_timeout(200); await T.select_option('#iK', 'fehler'); await T.fill('#iD', f'{int(YEAR) - 1}-03-04'); await T.fill('#iY', 'Alter Fall'); await btn(T, 'Speichern'); await T.wait_for_timeout(400)
        v3 = (await raw(T))['incidents'][2]; check(v3['no'] == f'V-{int(YEAR) - 1}-001', f"Nummer zählt je Jahr ({v3['no']})")
        # Leitung bearbeitet
        await sync(L, T); await L.evaluate("setView('inc')"); await L.wait_for_timeout(200)
        check('anonym' in await app_text(L), "Leitung sieht, dass eine Meldung anonym ist")
        check('Anna Muster' in await app_text(L), "Leitung sieht den Namen des Melders")
        await L.click(f"#inc_{V1} button:has-text('Bearbeiten')"); await L.wait_for_timeout(250)
        await L.fill('#iC', 'Tour war überlastet.'); await L.fill('#iR', 'Bert Beispiel (BB)'); await L.select_option('#iDoc', 'dK1'); await L.fill('#iRe', 'Kunde angerufen.'); await btn(L, 'Speichern'); await L.wait_for_timeout(400)
        v = [x for x in (await raw(L))['incidents'] if x['id'] == V1][0]; check(v['status'] == 'bearb' and v['cause'] == 'Tour war überlastet.' and v['docId'] == 'dK1', "Ursache/Verantwortlicher: Status wechselt auf „in Bearbeitung“")
        check('Hygiene' in await L.inner_text(f"#inc_{V1}"), "Betroffenes Kapitel wird angezeigt")
        # Maßnahme direkt aus der Meldung
        await L.click(f"#inc_{V1} button:has-text('Maßnahme')"); await L.wait_for_timeout(300)
        check(await L.input_value('#mS') == 'besch' and V1 and f'V-{YEAR}-001' in await L.input_value('#mY') and await L.input_value('#mW') == 'Bert Beispiel (BB)', "Maßnahme vorbelegt (Anlass, Text, Verantwortlicher)")
        await L.fill('#mT', 'Zweite Tour einplanen'); await btn(L, 'Speichern'); await L.wait_for_timeout(400)
        r = await raw(L); m = [x for x in r['measures'] if x.get('inc') == V1]
        check(len(m) == 1 and m[0]['title'] == 'Zweite Tour einplanen', "Maßnahme mit Verknüpfung zur Meldung gespeichert")
        check('Zweite Tour einplanen' in await L.inner_text(f"#inc_{V1}"), "Maßnahme erscheint in der Meldung")
        await L.evaluate("setView('mass')"); await L.wait_for_timeout(200); check(f'V-{YEAR}-001' in await app_text(L), "In 🛠️ Maßnahmen steht der Bezug zur Meldung")
        await L.evaluate("setView('inc')")
        # Abschließen: AMK-Sperre
        await L.click(f"#inc_{V1} button:has-text('Bearbeiten')"); await L.wait_for_timeout(250); await L.select_option('#iAmk', 'noetig'); await btn(L, 'Speichern'); await L.wait_for_timeout(350)
        check('AMK-Meldung offen' in await app_text(L), "Kennzeichnung „AMK-Meldung offen“")
        await L.click(f"#inc_{V1} button:has-text('Abschließen')"); await L.wait_for_timeout(250); check('AMK' in await dlg_text(L), "Abschluss gesperrt, solange AMK-Meldung offen"); await btn(L, 'OK')
        await L.click(f"#inc_{V1} button:has-text('Bearbeiten')"); await L.wait_for_timeout(250); await L.select_option('#iAmk', 'erfolgt'); await L.fill('#iAn', 'Nr. 12345'); await btn(L, 'Speichern'); await L.wait_for_timeout(350)
        await L.click(f"#inc_{V1} button:has-text('Abschließen')"); await L.wait_for_timeout(250)
        check('offene Maßnahme' in await dlg_text(L), "Abschluss warnt vor offener Maßnahme"); await btn(L, 'Abschließen'); check(await dlg_open(L), "Ohne Ergebnistext kein Abschluss")
        await L.fill('#icN', 'Zweite Tour eingeplant.'); await btn(L, 'Abschließen'); await L.wait_for_timeout(400)
        v = [x for x in (await raw(L))['incidents'] if x['id'] == V1][0]; check(v['status'] == 'zu' and v['closeNote'] == 'Zweite Tour eingeplant.' and v['closedAt'], "Meldung abgeschlossen")
        check(await L.locator(f"#inc_{V1}").count() == 0, "Abgeschlossene Meldung verschwindet aus „Offen“")
        # Rechte: Mitarbeiter dürfen nicht abschließen/löschen
        await sync(L, T); await T.evaluate("setView('inc')"); await T.wait_for_timeout(200)
        check(await T.locator("button:has-text('Abschließen')").count() == 0 and await T.locator("button:has-text('Bearbeiten')").count() == 0 and await T.locator("button[title='Meldung löschen']").count() == 0, "Mitarbeiter: keine Bearbeiten-/Abschließen-/Lösch-Knöpfe")
        # Auswertung, PDF
        await L.evaluate("setView('inc')"); await L.wait_for_timeout(200)
        st = await L.evaluate(f"(s => [s.l.length, s.n('besch'), s.n('beinahe'), s.open, s.nCl])(incStats('{YEAR}'))"); check(st == [2, 1, 1, 1, 1], f"Auswertung {YEAR}: 2 Meldungen, 1 offen, 1 abgeschlossen {st}")
        await L.evaluate(f"incPdf({json.dumps(V1)})"); await L.wait_for_timeout(300); h = await last_print(L); check(f'V-{YEAR}-001' in h and 'Tour war überlastet' in h and 'Zweite Tour einplanen' in h and 'Unterschrift' in h, "Meldungsprotokoll als PDF")
        await L.evaluate(f"incYearPdf('{YEAR}')"); await L.wait_for_timeout(300); h = await last_print(L); check('Auswertung' in h and f'V-{YEAR}-002' in h and 'Botendienst' in h, "Jahresauswertung als PDF")
        # Löschen nur Leitung
        await L.click(f"button:has-text('Alle')"); await L.wait_for_timeout(150)
        await L.evaluate(f"incDel({json.dumps(v3['id'])})"); await L.wait_for_timeout(250); await btn(L, 'Löschen'); await L.wait_for_timeout(300)
        check(len((await raw(L))['incidents']) == 2, "Meldung gelöscht (nur Leitung)")
        await L.evaluate("incFilter='offen'")
        await T.evaluate(f"incDel({json.dumps(V1)})"); await T.wait_for_timeout(200); check(len((await raw(T))['incidents']) == 2 and not await dlg_open(T), "Mitarbeiter können nicht löschen")

        # ================= FORMULARE =================
        await L.evaluate("setView('forms')"); await L.wait_for_timeout(250)
        await L.click('#frmMuster'); await L.wait_for_timeout(250); check(await L.locator("#dlgB .btn:has-text('Übernehmen')").count() == 6, "6 Mustervorlagen angeboten")
        await L.click("#dlgB .btn:has-text('Übernehmen') >> nth=0"); await L.wait_for_timeout(300)
        check('Kühlschrank' in await L.input_value('#ftT') and await L.input_value('#ftN') == 'F 1' and await L.input_value('#ftF') == 'tag', "Mustervorlage Kühlschrank geöffnet (Nummer F 1, täglich)")
        await L.select_option('#ftD', 'dK1'); await btn(L, 'Speichern'); await L.wait_for_timeout(400)
        r = await raw(L); f1 = r['formTpl'][0]; F1 = f1['id']; fld = f1['fields']
        check(len(r['formTpl']) == 1 and len(fld) == 5 and fld[0]['t'] == 'num' and fld[0]['min'] == 2 and fld[0]['max'] == 8 and fld[0]['req'] and f1['counter'] and f1['docId'] == 'dK1', "Vorlage gespeichert: 5 Felder, Sollbereich 2–8, Pflicht, Gegenzeichnung")
        n_ok = await L.evaluate("FRM_MUSTER.every(m => frmCleanFields(m.fields.map(f => ({...f, opts: f.opts}))).length === m.fields.length)"); check(n_ok, "Alle Mustervorlagen sind in sich gültig")
        # Mitarbeiter füllt aus
        await sync(L, T); await T.evaluate("setView('forms')"); await T.wait_for_timeout(250)
        sunday = await T.evaluate("new Date().getDay() === 0")
        check(sunday or 'heute noch nicht ausgefüllt' in await app_text(T), "Täglich-Formular: Hinweis „heute noch nicht ausgefüllt“")
        check(sunday or await T.locator('.tab[data-view=forms] .count.red').count() == 1, "Roter Zähler am Reiter Formulare")
        check(await T.locator('#frmNew').count() == 0 and await T.locator("button:has-text('Vorlage')").count() == 0, "Mitarbeiter sehen keine Vorlagen-Knöpfe")
        await T.click(f"#frm_{F1} button:has-text('Ausfüllen')"); await T.wait_for_timeout(300)
        await btn(T, 'Speichern'); check(await dlg_open(T) and 'Namen' in await flash_txt(T), "Ohne Namen kein Eintrag")
        await T.select_option('#fvWho', 'Anna Muster'); await btn(T, 'Speichern'); check(await dlg_open(T) and 'ausfüllen' in (await flash_txt(T)).lower(), "Pflichtfeld Temperatur muss gefüllt sein")
        fid = fld[0]['id']; yid = fld[3]['id']
        await T.fill(f'#fv_{fid}', 'abc'); await btn(T, 'Speichern'); check(await dlg_open(T) and 'Zahl' in await flash_txt(T), "Text statt Zahl wird abgelehnt")
        await T.fill(f'#fv_{fid}', '4,5'); await T.click(f'[name="fv_{yid}"][value="ja"]'); await btn(T, 'Speichern'); await T.wait_for_timeout(400)
        r = await raw(T); rec = r['formRec'][0] if r['formRec'] else {}
        check(len(r['formRec']) == 1 and rec['vals'][fid] == '4.5' and rec['by'] == 'Anna Muster' and rec['date'] == iso(TODAY) and rec['tplTitle'].startswith('Kühlschrank') and not await dlg_open(T), "Eintrag gespeichert (4,5 → 4.5), kein Abweichungs-Fenster")
        check(sunday or 'noch nicht ausgefüllt' not in await app_text(T), "Danach „aktuell“")
        # Abweichung
        await T.click(f"#frm_{F1} button:has-text('Ausfüllen')"); await T.wait_for_timeout(250); await T.select_option('#fvWho', 'Bert Beispiel')
        await T.fill(f'#fv_{fid}', '9,5'); check('außerhalb' in await T.inner_text(f'#fv_{fid}_w') or 'über' in await T.inner_text(f'#fv_{fid}_w'), "Live-Warnung bei 9,5 °C"); await T.click(f'[name="fv_{yid}"][value="nein"]')
        await btn(T, 'Speichern'); await T.wait_for_timeout(400)
        check('Abweichung festgestellt' in await T.inner_text('#dlgH') and 'über 8' in await dlg_text(T) and 'Nein' in await dlg_text(T), "Abweichung: Fenster nennt Temperatur und Nein-Antwort")
        rec2 = (await raw(T))['formRec'][1]; check(rec2['vals'][fid] == '9.5', "Abweichender Eintrag trotzdem gespeichert")
        await btn(T, 'Jetzt melden'); await T.wait_for_timeout(300)
        check(await T.input_value('#iK') == 'sonst' and 'Kühlschrank' in await T.input_value('#iY') and 'über 8' in await T.input_value('#iY'), "Meldung vorausgefüllt aus dem Formular")
        await btn(T, 'Speichern'); await T.wait_for_timeout(400); inc = (await raw(T))['incidents']
        check(len(inc) == 3 and inc[2].get('form') == rec2['id'] and inc[2]['docId'] == 'dK1', "Meldung verknüpft mit Formular-Eintrag und Kapitel")
        # Tabelle, Gegenzeichnen, Korrektur
        await T.evaluate("setView('forms')"); await T.click(f"#frm_{F1} button:has-text('Einträge')"); await T.wait_for_timeout(300)
        check(await T.locator('tr.frmbad').count() == 1 and await T.locator('td.frmx').count() >= 1, "Tabelle: Abweichung rot markiert")
        check(await T.locator("button:has-text('gegenzeichnen')").count() == 0, "Mitarbeiter können nicht gegenzeichnen")
        await T.evaluate(f"frmFill({json.dumps(F1)}, {json.dumps(rec['id'])})"); await T.wait_for_timeout(200); check(not await dlg_open(T), "Mitarbeiter können keine Einträge korrigieren")
        await sync(L, T); await L.evaluate("setView('forms')"); await L.click(f"#frm_{F1} button:has-text('Einträge')"); await L.wait_for_timeout(300)
        await L.click("button:has-text('gegenzeichnen')"); await L.wait_for_timeout(250); check('Abweichung' in await dlg_text(L), "Gegenzeichnen warnt vor Abweichungen"); await btn(L, 'Gegenzeichnen'); await L.wait_for_timeout(400)
        r = await raw(L); check(all(x.get('counter') and x['counter']['at'] for x in r['formRec']), "Alle Einträge gegengezeichnet (Zeitpunkt + Name)")
        await L.click('tr.frmbad'); await L.wait_for_timeout(250); check('Gegengezeichnet' in await dlg_text(L) and '9,5 °C' in await dlg_text(L), "Einzelansicht zeigt Wert und Gegenzeichnung"); await btn(L, 'Korrigieren'); await L.wait_for_timeout(300)
        await L.fill(f'#fv_{fid}', '7,5'); await L.click(f'[name="fv_{yid}"][value="ja"]'); await btn(L, 'Speichern'); await L.wait_for_timeout(400)
        r = await raw(L); x = [y for y in r['formRec'] if y['id'] == rec2['id']][0]
        check(x['vals'][fid] == '7.5' and len(x['edits']) == 1 and x['counter'] is None, "Korrektur: Wert geändert, protokolliert, Gegenzeichnung zurückgesetzt")
        check(await L.locator('tr.frmbad').count() == 0, "Nach Korrektur keine Abweichung mehr")
        # PDFs
        await L.evaluate(f"frmTablePdf({json.dumps(F1)}, '')"); await L.wait_for_timeout(300); h = await last_print(L); check('Kühlschrank' in h and '4,5' in h and '7,5' in h and 'Anna Muster' in h and 'land' in h, "Tabelle als PDF (quer) mit Werten")
        await L.evaluate(f"frmRecPdf({json.dumps(rec['id'])})"); await L.wait_for_timeout(300); h = await last_print(L); check('Gegengezeichnet' in h and '4,5 °C' in h and 'Soll:' in h, "Einzel-PDF mit Gegenzeichnung und Sollbereich")
        await L.evaluate(f"frmBlankPdf({json.dumps(F1)})"); await L.wait_for_timeout(300); h = await last_print(L); check('s2cb' in h and 'Ausgefüllt von' in h and '4,5' not in h, "Leeres Formular zum Ausdrucken")
        await L.evaluate(f"frmBlankPdf({json.dumps(F1)}, true)"); await L.wait_for_timeout(300); h = await last_print(L); check(h.count('height:8mm') >= 20, "Leeres Tabellenblatt mit Zeilen")
        # Vorlage ändern: Altdaten bleiben, Validierung
        await L.click("button:has-text('Vorlage bearbeiten')"); await L.wait_for_timeout(300)
        await L.click("text=➕ Feld hinzufügen"); await L.wait_for_timeout(150); n = await L.locator('[id^=ff_][id$=_t]').count()
        await L.select_option(f'#ff_{n-1}_t', 'sel'); await L.wait_for_timeout(150); await L.fill(f'#ff_{n-1}_l', 'Standort'); await L.fill(f'#ff_{n-1}_o', 'Nur eins'); await btn(L, 'Speichern')
        check(await dlg_open(L) and '2 Auswahl' in await flash_txt(L), "Auswahlfeld braucht mindestens 2 Möglichkeiten"); await L.fill(f'#ff_{n-1}_o', 'Offizin; Rezeptur'); await btn(L, 'Speichern'); await L.wait_for_timeout(400)
        r = await raw(L); check(len(r['formTpl'][0]['fields']) == 6 and len(r['formRec'][0]['fields']) == 5, "Neues Feld in der Vorlage, alte Einträge behalten ihre 5 Felder")
        # Archivieren
        await L.evaluate(f"frmArchive({json.dumps(F1)}, true)"); await L.wait_for_timeout(300); check((await raw(L))['formTpl'][0]['off'] is True, "Vorlage archiviert (Einträge bleiben)")
        await sync(L, T); await T.evaluate("setView('forms')"); await T.wait_for_timeout(250); check('Kühlschrank' not in await app_text(T), "Archivierte Vorlage ist für Mitarbeiter ausgeblendet")
        await L.evaluate(f"frmArchive({json.dumps(F1)}, false)"); await L.wait_for_timeout(300)
        # Zweite Vorlage von Hand mit allen Feldtypen
        await L.evaluate("frmSel=''; setView('forms')"); await L.click('#frmNew'); await L.wait_for_timeout(300)
        await L.fill('#ftT', 'Alle Typen'); await L.select_option('#ff_0_t', 'text'); await L.fill('#ff_0_l', 'Kurztext')
        for typ in ['area', 'num', 'date', 'yn', 'check', 'sel', 'head']:
            await L.click("text=➕ Feld hinzufügen"); await L.wait_for_timeout(100); n = await L.locator('[id^=ff_][id$=_t]').count(); await L.select_option(f'#ff_{n-1}_t', typ); await L.wait_for_timeout(100); await L.fill(f'#ff_{n-1}_l', 'F-' + typ)
            if typ == 'sel': await L.fill(f'#ff_{n-1}_o', 'eins; zwei; drei')
            if typ == 'num': await L.fill(f'#ff_{n-1}_u', 'mg'); await L.fill(f'#ff_{n-1}_a', '1,5'); await L.fill(f'#ff_{n-1}_b', '0,5')
        await btn(L, 'Speichern'); check(await dlg_open(L) and 'größer' in await flash_txt(L), "Sollbereich „von > bis“ wird abgelehnt")
        n = await L.locator('[id^=ff_][id$=_t]').count(); idx = [i for i in range(n) if await L.input_value(f'#ff_{i}_l') == 'F-num'][0]; await L.fill(f'#ff_{idx}_b', '3'); await btn(L, 'Speichern'); await L.wait_for_timeout(400)
        r = await raw(L); f2 = r['formTpl'][1]; check(len(r['formTpl']) == 2 and f2['no'] == 'F 2' and [f['t'] for f in f2['fields']] == ['text', 'area', 'num', 'date', 'yn', 'check', 'sel', 'head'] and f2['fields'][2]['min'] == 1.5 and f2['fields'][2]['max'] == 3, "Eigene Vorlage mit allen 8 Feldtypen, Nummer F 2")
        await L.click(f"#frm_{f2['id']} button:has-text('Ausfüllen')"); await L.wait_for_timeout(300); await L.select_option('#fvWho', 'Dora Probe'); await L.fill(f"#fv_{f2['fields'][0]['id']}", 'Hallo'); await L.fill(f"#fv_{f2['fields'][2]['id']}", '2')
        await L.fill(f"#fv_{f2['fields'][3]['id']}", iso(TODAY)); await L.check(f"#fv_{f2['fields'][5]['id']}"); await L.select_option(f"#fv_{f2['fields'][6]['id']}", 'zwei'); await btn(L, 'Speichern'); await L.wait_for_timeout(400)
        rr = [y for y in (await raw(L))['formRec'] if y['tpl'] == f2['id']]; check(len(rr) == 1 and rr[0]['vals'][f2['fields'][5]['id']] is True and rr[0]['vals'][f2['fields'][6]['id']] == 'zwei' and rr[0]['vals'][f2['fields'][4]['id']] == '', "Eintrag mit allen Feldtypen gespeichert")
        await L.evaluate(f"frmRecPdf({json.dumps(rr[0]['id'])})"); await L.wait_for_timeout(250); check('Hallo' in await last_print(L), "Einzel-PDF mit Text")
        # Leere Vorlage löschen: nur Leitung und nur ohne Einträge
        await L.evaluate("mutate(d => { d.formTpl.push({id:'ftX', no:'F 9', title:'Leer', fields:[{id:'a', t:'text', label:'x'}], createdAt:Date.now()}); })"); await L.wait_for_timeout(300)
        await L.evaluate("frmTplDel('ftX')"); await L.wait_for_timeout(250); await btn(L, 'Löschen'); await L.wait_for_timeout(300); check(not any(t['id'] == 'ftX' for t in (await raw(L))['formTpl']), "Leere Vorlage gelöscht")
        await L.evaluate(f"frmTplDel({json.dumps(F1)})"); await L.wait_for_timeout(200); check(not await dlg_open(L), "Vorlage mit Einträgen lässt sich nicht löschen")
        # Verknüpfung im Kapitel
        await L.evaluate("frmSel=''; openDoc('dK1')"); await L.wait_for_timeout(300)
        check(await L.locator('#doclinks').count() == 1 and 'Kühlschrank' in await L.inner_text('#doclinks') and 'Hygieneschulung' in await L.inner_text('#doclinks'), "Kapitel zeigt zugehörige Formulare und offene Schulungen")

        # ================= DATEN & EXPORT =================
        await sync(L, T)
        r = await raw(L); check(all(k in r for k in ['trainings', 'incidents', 'formTpl', 'formRec']) and r['app'] == 'luisen-qm' and r['format'] == 1, "Datendatei: neue Felder nur hinzugefügt (Format unverändert)")
        # alte Datei ohne die neuen Felder + beschädigte Einträge → wird sauber gelesen
        old = dict(r); [old.pop(k) for k in ['trainings', 'incidents', 'formTpl', 'formRec']]
        n1 = await L.evaluate("normData(" + json.dumps(old) + ").trainings.length")
        bad = dict(r); bad['trainings'] = [None, 5, {'id': 'x'}, {'id': 'ok', 'title': 'Heil', 'att': 'kaputt', 'quiz': {'qs': 'x'}, 'pos': 'x'}]; bad['incidents'] = [None, {'id': 'i'}, {'id': 'j', 'desc': 'Text'}]
        bad['formTpl'] = [{'id': 'f', 'title': 'T', 'fields': [None, {'t': 'bogus', 'label': 'x'}, {'t': 'num', 'label': 'N', 'min': 'x'}]}]; bad['formRec'] = [{'id': 'r', 'tpl': 'f', 'vals': 5, 'fields': 'x'}, {'id': 's'}]
        res = await L.evaluate("(d => { const n = normData(d); return [n.trainings.length, n.trainings[0].att, n.trainings[0].quiz, n.incidents.length, n.incidents[0].status, n.formTpl[0].fields.length, n.formRec.length, n.formRec[0].fields.length]; })(" + json.dumps(bad) + ")")
        check(n1 == 0 and res == [1, {}, None, 1, 'neu', 1, 1, 0], f"Alte/beschädigte Daten werden sicher eingelesen {res}")
        # Amtsapotheker-Paket
        await L.evaluate("exportPackage(false)"); await L.wait_for_timeout(2500)
        name, data = await last_download(L); z = zipfile.ZipFile(io.BytesIO(data)); names = z.namelist()
        check(any(n.endswith('Schulungen und Unterweisungen.docx') for n in names) and any(n.endswith('Fehler und Beschwerden.docx') for n in names), "Amtsapotheker-Paket enthält Schulungen und Fehler/Beschwerden")
        w = z.read([n for n in names if n.endswith('Schulungen und Unterweisungen.docx')][0]); check_docx(w, 'Schulungsnachweis', ['Hygieneschulung', 'Anna Muster'])
        w = z.read([n for n in names if n.endswith('Fehler und Beschwerden.docx')][0]); check_docx(w, 'Fehler/Beschwerden-Nachweis', ['Zweite Tour einplanen', 'Botendienst'])
        from docx import Document
        txt = '\n'.join(c.text for t in Document(io.BytesIO(w)).tables for rw in t.rows for c in rw.cells)
        check('Anna Muster' not in txt, "Paket: Namen der Meldenden stehen nicht im Nachweis")
        # Sicherung enthält alles
        await L.evaluate("exportJson()"); await L.wait_for_timeout(400); name, data = await last_download(L); j = json.loads(data)
        check(len(j['trainings']) == 4 and len(j['incidents']) == 3 and len(j['formTpl']) == 2 and len(j['formRec']) == 3, "Sicherungsdatei enthält Schulungen, Meldungen, Formulare")
        # Anzeige ohne „undefined“, Kacheln, Hilfe
        await L.evaluate("cur=''; setView('hb')"); await L.wait_for_timeout(250)
        await L.screenshot(path=os.path.join(HERE, 'screenshot_s2_l_start.png'), full_page=True)
        tx = await app_text(L); check(all(x in tx for x in ['Schulungen', 'Fehler & Beschwerden', 'Anleitungen']), "Startseite: Kacheln für die drei neuen Bereiche")
        for pg, nm in ((L, 'Leitung'), (T, 'Mitarbeiter')):
            for v in ['train', 'inc', 'forms', 'hilfe']:
                await pg.evaluate(f"frmSel=''; setView('{v}')"); await pg.wait_for_timeout(150)
                check('undefined' not in await pg.evaluate("document.getElementById('app').innerHTML") and 'NaN' not in await app_text(pg), f"{nm}: {v} ohne „undefined“/„NaN“")
        await L.evaluate("setView('hilfe')"); await L.wait_for_timeout(200); check(await L.locator('#hl_train').count() == 1 and await L.locator('#hl_inc').count() == 1 and await L.locator('#hl_forms').count() == 1, "Anleitung: drei neue Themen")
        await L.evaluate("showHelp('forms')"); await L.wait_for_timeout(200); check('Sollbereich' in await dlg_text(L), "?-Hilfe Formulare"); await btn(L, 'Schließen') if await L.locator("#dlgF button:has-text('Schließen')").count() else None
        await L.evaluate("closeDlg()")
        # Bilder zur Sichtkontrolle
        for pg, nm in ((L, 'l'), (T, 't')):
            for v in ['train', 'inc', 'forms']:
                await pg.evaluate(f"frmSel=''; setView('{v}')"); await pg.wait_for_timeout(200); await pg.screenshot(path=os.path.join(HERE, f'screenshot_s2_{nm}_{v}.png'), full_page=True)
        await L.evaluate(f"frmSel={json.dumps(F1)}; setView('forms')"); await L.wait_for_timeout(200); await L.screenshot(path=os.path.join(HERE, 'screenshot_s2_l_forms_tab.png'), full_page=True)
        check(not errs, f"Keine JavaScript-Fehler {errs}")
        await b.close()
    print('\nERGEBNIS: ' + ('FEHLER gefunden' if check.failed else 'alles OK'))

if __name__ == '__main__':
    asyncio.run(main())
