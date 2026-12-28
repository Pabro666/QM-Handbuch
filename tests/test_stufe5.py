"""Test 3.1: Geräte & Prüfmittel, Lieferanten, vollständiges Wiederherstellen (nur erfundene Namen und Inhalte).
python3 testserver.py (frisch) ; CHROME=/opt/pw-browsers/chromium python3 test_stufe5.py"""
import asyncio, os, json, io, zipfile, datetime
from playwright.async_api import async_playwright
from test_qm import open_pc, sync, raw, check, CHROME, HERE
from test_stufe3 import btn, app_text, dlg_text, dlg_open, last_print, flash_txt, d

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch(); errs = []
        L = await open_pc(b, 'http://localhost:8765', 'Leitung', errs)
        T = await open_pc(b, 'http://127.0.0.1:8765', 'Mitarbeiter', errs)
        w = lambda pg, ms=350: pg.wait_for_timeout(ms)
        async def dv(i=0): return (await raw(L))['devices'][i]
        async def sp(i=0): return (await raw(L))['suppliers'][i]
        async def am(iso, m): return await L.evaluate(f"addMonths('{iso}', {m})")
        await L.evaluate("mutate(x => { x.people.push({id:'pA', name:'Anna Muster', short:'AM', pos:'pta'}); x.settings.owner='Chef Beispiel'; })"); await w(L)
        check(await L.locator('.tile').count() == 0 or 'Geräte' not in await L.inner_text('.tiles'), "Ohne Geräte keine Kachel")

        # ---------- Geräte
        await L.click('.tab.grp[data-grp=g_al]'); await L.click('.subrow.on .tab[data-view=dev]'); await w(L)
        check('Noch keine Geräte' in await app_text(L), "Leere Geräteliste")
        await L.click("button:has-text('Häufige Geräte')"); await w(L)
        await btn(L, 'Übernehmen'); check('mindestens ein' in await flash_txt(L), "Ohne Auswahl: Hinweis")
        await L.check('.dvMu[value="3"]'); await btn(L, 'Übernehmen')
        x = await dv(); check(x['name'] == 'Rezepturwaage' and x['checks'][0]['months'] == 24 and x['checks'][0]['due'] == '' and 'Termin fehlt' in await app_text(L), "Vorschlag übernommen, Termin fehlt")
        await L.click("button:has-text('Neues Gerät')"); await w(L); await btn(L, 'Speichern'); check('Bezeichnung' in await flash_txt(L) and await dlg_open(L), "Bezeichnung ist Pflicht")
        await L.fill('#dvN', 'Kühlschrank <b>1</b>'); await L.fill('#dvNo', 'G 1'); await L.fill('#dvL', 'Lager'); await L.fill('#dvS', 'SN-77'); await L.fill('#dvF', 'Kältefirma Beispiel')
        await L.fill('.dvck >> nth=0 >> .ckW', 'Kalibrierung'); await L.fill('.dvck >> nth=0 >> .ckD', d(-5))
        await L.click("text=➕ Weitere Prüfung"); await L.fill('.dvck >> nth=1 >> .ckW', 'Reinigung'); await L.select_option('.dvck >> nth=1 >> .ckM', '3'); await L.fill('.dvck >> nth=1 >> .ckD', d(20))
        await L.click("text=➕ Weitere Prüfung"); await btn(L, 'Speichern')
        x = await dv(1); G = x['id']; c1, c2 = x['checks'][0]['id'], x['checks'][1]['id']
        check(len(x['checks']) == 2 and x['checks'][1]['months'] == 3, "Gerät mit zwei Prüfungen, leere Zeile ignoriert")
        check('Kühlschrank <b>1</b>' in await app_text(L) and 'überfällig' in await app_text(L), "Name wird nicht als HTML ausgeführt; überfällig angezeigt")
        it = await L.evaluate("dlItems('').filter(i => i.area === 'dev').map(i => [i.title, dlKind(i)])")
        check(['Kalibrierung: G 1 Kühlschrank <b>1</b>', 'over'] in it and any(t.startswith('Reinigung') and k == 'ok' for t, k in it) and any('Rezepturwaage' in t and k == 'open' for t, k in it), f"Fristen: überfällig, später, ohne Termin {it}")
        check(await L.locator('.tab[data-view=dev] .count.red').count() == 1, "Roter Zähler am Reiter")
        # Bearbeiten behält Prüfungs-IDs
        await L.evaluate(f"devDlg('{G}')"); await L.fill('#dvR', 'Anna'); await btn(L, 'Speichern'); x = await dv(1)
        check([c['id'] for c in x['checks']] == [c1, c2] and x['resp'] == 'Anna', "Bearbeiten: Prüfungen behalten ihre Zuordnung")
        # Prüfung eintragen
        await L.evaluate(f"devLogDlg('{G}')"); await w(L)
        check(await L.input_value('#dlK') == c1 and await L.input_value('#dlN') == await am(d(0), 12), "Früheste Prüfung vorgewählt, nächster Termin berechnet")
        await L.fill('#dlB', 'Kältefirma Beispiel'); await L.select_option('#dlE', 'maengel'); await btn(L, 'Eintragen'); check(await dlg_open(L) and 'Mängel' in await flash_txt(L), "Mängel müssen beschrieben werden")
        await L.select_option('#dlE', 'ok'); await L.set_input_files('#dlF', files=[{'name': 'Zertifikat.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4 x'}]); await btn(L, 'Eintragen'); await w(L, 500)
        x = await dv(1); l = x['log'][0]
        check(x['checks'][0]['due'] == await am(d(0), 12) and l['res'] == 'ok' and l['what'] == 'Kalibrierung' and l['file']['name'] == 'Zertifikat.pdf', "Prüfung mit Zertifikat gespeichert, Termin weitergesetzt")
        await L.evaluate("window.__dl = []; window.saveBlob = (bl, n) => { window.__dl.push([n, bl.size]); }; 0"); await L.evaluate(f"eqFile('{G}','{l['id']}')"); await w(L)
        check(await L.evaluate("window.__dl[0]") == ['Zertifikat.pdf', 10], "Zertifikat lässt sich öffnen")
        await L.evaluate(f"devLogDlg('{G}')"); await L.select_option('#dlK', c1); await L.fill('#dlD', d(-100)); await L.fill('#dlB', 'Anna'); await btn(L, 'Eintragen')
        check((await dv(1))['checks'][0]['due'] == await am(d(0), 12) and len((await dv(1))['log']) == 2, "Ältere Prüfung nachgetragen: späterer Termin bleibt")
        await L.evaluate(f"devLogDlg('{G}')"); await L.set_input_files('#dlF', files=[{'name': 'x.exe', 'mimeType': 'x/x', 'buffer': b'MZ'}]); await L.fill('#dlB', 'Anna'); await btn(L, 'Eintragen')
        check('nicht erlaubt' in await flash_txt(L) and len((await dv(1))['log']) == 2, "Programmdatei als Anhang abgelehnt, nichts gespeichert"); await btn(L, 'Abbrechen')
        # Mitarbeiter
        await sync(T); await T.evaluate(f"devOpen('{G}')"); await w(T)
        check(await T.locator("#app button:has-text('Bearbeiten')").count() == 0 and await T.locator("#app button:has-text('Löschen')").count() == 0 and await T.locator("#app button:has-text('Prüfung eintragen')").count() == 1, "Mitarbeiter: eintragen ja, verwalten nein")
        await T.click("#app button:has-text('Prüfung eintragen')"); await w(T)
        check(await T.locator('#dlN').is_disabled(), "Mitarbeiter können den nächsten Termin nicht verstellen")
        await btn(T, 'Eintragen'); check(await dlg_open(T) and 'wer es gemacht' in await flash_txt(T), "Name ist Pflicht")
        await T.fill('#dlB', 'Anna Muster (AM)'); await T.select_option('#dlE', 'nein'); await T.fill('#dlT', 'Fühler kaputt'); due0 = (await dv(1))['checks'][1]['due']; await btn(T, 'Eintragen'); await w(T, 500)
        x = await dv(1); check(x['status'] == 'defekt' and x['checks'][1]['due'] == due0 and x['log'][-1]['by'] == 'Anna Muster (AM)', "Nicht bestanden: Gerät defekt, Termin bleibt stehen")
        check('Meldung' in await dlg_text(T), "Frage: auch als Meldung?"); await btn(T, 'Ja, melden'); await w(T)
        check('Geräteausfall' in await T.input_value('#iY') and 'Fühler kaputt' in await T.input_value('#iY') and await T.input_value('#iA') == 'Technik / EDV', "Meldung vorausgefüllt"); await btn(T, 'Abbrechen')
        await sync(L); check(any('Defekt' in i[0] and i[1] == 'over' for i in await L.evaluate("dlItems('').filter(i => i.area==='dev').map(i => [i.title, dlKind(i)])")), "Defekt steht als dringend in den Fristen")
        await L.evaluate(f"devOpen('{G}')"); await L.click("text=👍 Wieder einsatzbereit"); await L.fill('#ddT', 'Fühler getauscht'); await btn(L, 'Freigeben'); await w(L)
        check((await dv(1))['status'] == 'ok', "Wieder einsatzbereit")
        await L.click("#app button:has-text('Defekt melden')"); await L.fill('#ddT', 'brummt'); await btn(L, 'Melden'); await w(L); check((await dv(1))['status'] == 'defekt', "Defekt melden"); await btn(L, 'Nein, reicht so')
        await L.evaluate(f"devPdf('{G}')"); await w(L)
        if await dlg_open(L): await L.click('#dlgF button.gold'); await w(L, 500)
        h = await last_print(L); check('Gerätenachweis' in h and 'Zertifikat.pdf' in h and 'Fühler getauscht' in h and '<b>1</b>' not in h, "Gerätenachweis als PDF")
        await L.evaluate("devListPdf()"); await w(L)
        if await dlg_open(L): await L.click('#dlgF button.gold'); await w(L, 500)
        check('Rezepturwaage' in await last_print(L), "Geräteliste als PDF")
        await L.evaluate("devOpen('')"); await L.fill('#sq_dev', 'fühler'); await w(L); check(await L.locator('.dfrow').count() == 1, "Suche im Verlauf")
        await L.select_option('#sm_dev', 'name'); await w(L); check(await L.locator('.dfrow').count() == 0, "Nur im Namen: kein Treffer"); await L.evaluate("SQ.dev='';SM.dev='both';render()")
        await L.evaluate(f"devArch('{G}')"); await w(L); check(await L.evaluate("dlItems('').filter(i => i.title.includes('G 1')).length") == 0 and await L.locator('.dfrow').count() == 1, "Ausgemustert: nicht in Fristen und Liste"); await L.evaluate(f"devArch('{G}')"); await w(L)

        # ---------- Lieferanten
        await L.evaluate("setView('sup')"); await w(L); await L.click("button:has-text('Neuer Lieferant')"); await L.fill('#spN', 'Großhandel Beispiel'); await L.fill('#spU', d(-1)); await L.fill('#spP', 'Großhandelserlaubnis'); await btn(L, 'Speichern'); await w(L)
        x = await sp(); P = x['id']; check(x['cat'] == 'Großhandel' and 'Erlaubnis abgelaufen' in await app_text(L) and 'noch nicht bewertet' in await app_text(L), "Lieferant angelegt, abgelaufene Erlaubnis erkannt")
        it = await L.evaluate("dlItems('').filter(i => i.area==='sup').map(i => [i.title, dlKind(i)])"); check(['Lieferant bewerten: Großhandel Beispiel', 'open'] in it and ['Erlaubnis läuft ab: Großhandel Beispiel', 'over'] in it, f"Fristen: Bewertung offen, Erlaubnis überfällig {it}")
        await sync(T); await T.evaluate("setView('sup')"); await w(T)
        check(await T.locator("#app button:has-text('Bewerten')").count() == 0 and await T.locator("#app button:has-text('Neuer Lieferant')").count() == 0, "Mitarbeiter: kein Bewerten/Anlegen")
        await T.click("#app button:has-text('Reklamation')"); await T.fill('#scT', 'Zu warm geliefert'); await btn(T, 'Eintragen'); await w(T, 500)
        x = await sp(); check(len(x['claims']) == 1 and x['claims'][0]['by'] == 'Anna Muster (AM)', "Mitarbeiter trägt Reklamation ein (Name gemerkt)")
        await sync(L); await L.evaluate(f"supOpen('{P}')"); await L.click("#app button:has-text('Bewerten')"); await w(L)
        check('1 Reklamation' in await dlg_text(L), "Bewertung zeigt Reklamationen")
        await btn(L, 'Bewertung speichern'); check('alle Noten' in await flash_txt(L), "Alle Noten Pflicht")
        for k, v in [('lief', '3'), ('qual', '4'), ('rekl', '3'), ('serv', '0')]: await L.select_option(f'.svS[data-k={k}]', v)
        check(await L.input_value('#svR') == 'bedingt', "Vorschlag: bedingt geeignet (Schnitt 3,3; nicht beurteilbar zählt nicht)")
        await btn(L, 'Bewertung speichern'); check('begründen' in await flash_txt(L), "Begründung Pflicht"); await L.fill('#svB', 'Kühlkette besprechen'); await btn(L, 'Bewertung speichern'); await w(L)
        x = await sp(); check(x['status'] == 'bedingt' and x['evals'][0]['avg'] == 3.3 and await L.evaluate(f"supNext(supById('{P}'))") == await am(d(0), 12), "Bewertung gespeichert, nächste in 12 Monaten")
        for a, r in [(2.5, 'ja'), (2.6, 'bedingt'), (3.9, 'bedingt'), (4, 'nein')]: check(await L.evaluate(f"supRes({a})") == r, f"Grenze {a} → {r}")
        await L.click("#app button:has-text('Erledigt')"); await L.fill('#scN', 'Gutschrift'); await btn(L, 'Speichern'); await w(L); check((await sp())['claims'][0]['done'] == d(0), "Reklamation erledigt")
        await L.evaluate("setSec='al'; setView('settings')"); await w(L); await L.select_option('#stSup', '24'); await w(L); check(await L.evaluate(f"supNext(supById('{P}'))") == await am(d(0), 24), "Rhythmus in den Einstellungen änderbar")
        for f in (f"supPdf('{P}')", "supListPdf()"):
            await L.evaluate(f); await w(L)
            if await dlg_open(L): await L.click('#dlgF button.gold'); await w(L, 500)
            check('Großhandel Beispiel' in await last_print(L) and '3,3' in await last_print(L), f"PDF {f[:9]}")
        # ---------- Startseite, Managementbewertung, Paket, Ausschalten
        q = await L.evaluate("mgmtSnap().eq"); check(q['dev'] == 2 and q['checks'] == 3 and q['bad'] == 1 and q['sup'] == 1 and q['crit'] == 1 and q['claims'] == 1, f"Zahlen für die Managementbewertung {q}")
        check(await L.evaluate("(() => { const s = mgmtSnap(); const n = mgmtSnapRows(s).length; delete s.eq; return n - mgmtSnapRows(s).length; })()") == 2, "Alte Bewertungen ohne diese Zahlen bleiben lesbar")
        await L.evaluate("mutate(x => { x.docs.push({id:'dK1', kind:'kap', parent:'', no:'A 1', title:'Hygiene', order:1, status:'aktiv', body:'<p>x</p>', v:1, readV:1, hist:[], files:[], relAt:Date.now(), relBy:'T'}); })"); await w(L); await L.evaluate("cur=''; setView('hb')"); await w(L)
        tl = await L.inner_text('.tiles'); check('Geräte' in tl and 'Lieferanten' in tl, "Startseite: Kacheln Geräte und Lieferanten")
        sec = await L.evaluate("eqSections()"); check(len(sec) == 2, "Paket: zwei Abschnitte")
        bts = await L.evaluate("(async () => Array.from(new Uint8Array(await (await buildDocx(eqSections(), {title:'Geräte und Lieferanten'})).arrayBuffer())))()")
        import docx as pydocx
        doc = pydocx.Document(io.BytesIO(bytes(bts))); tt = ' '.join(c.text for t in doc.tables for r in t.rows for c in r.cells); check('Rezepturwaage' in tt and 'Kühlkette besprechen' in tt, "Word-Nachweis lesbar")
        await L.evaluate("modSet('dev', false)"); await w(L, 500); check(await L.locator('.tab[data-view=dev]').count() == 0 and await L.evaluate("dlItems('').filter(i => i.area==='dev').length") == 0 and 'Geräte' not in await L.inner_text('.tiles') and len((await raw(L))['devices']) == 2, "Geräte ausgeschaltet, Daten bleiben"); await L.evaluate("modSet('dev', true)"); await w(L, 500)
        r = await L.evaluate("(() => { lsSet('remind', JSON.stringify({areas:['mass']})); const a = rmGet().areas; lsSet('remind', JSON.stringify({areas:['mass'], v:3})); const c = rmGet().areas; lsSet('remind', JSON.stringify({on:0})); return [a, c]; })()"); check(r == [['mass', 'dev', 'sup', 'th'], ['mass']], "Erinnerungen: ältere Einstellungen bekommen die neuen Bereiche")
        nd = await L.evaluate("(() => { const x = normData({devices:[{id:'a',name:'A',checks:[{id:'c',months:-3,due:'kaputt'}],log:[null,{id:'l',kind:'zzz'}],status:7},{id:'b'},null], suppliers:[{id:'s',name:'S',evals:[{id:'e',date:'x'}],claims:'x',status:'?'}]}); return [x.devices.length, x.devices[0].checks[0].months, x.devices[0].checks[0].due, x.devices[0].log[0].kind, x.suppliers[0].evals.length, x.suppliers[0].claims.length, x.suppliers[0].status]; })()")
        check(nd == [1, 12, '', 'info', 0, 0, ''], f"Beschädigte Daten werden bereinigt {nd}")
        # ---------- Sicherung wiederherstellen: alle Bereiche
        await L.evaluate("mutate(x => { x.trainings.push({id:'t1', title:'Brandschutz', kind:'schulung', att:{}, docIds:[], pos:[], sel:[]}); x.helps.push({id:'h1', title:'Hilfe', steps:['a']}); x.dfCats.push({id:'k1', name:'Druck', parent:''}); x.formTpl.push({id:'f1', th:'temp', no:'F 1', title:'Temp', fields:[{id:'a', t:'num', label:'T'}]}); x.incidents.push({id:'i1', no:'V-2026-001', kind:'fehler', date:'2026-01-01', desc:'x', status:'neu'}); })"); await w(L, 500)
        sich = json.dumps(await raw(L)).encode(); keys = ['devices', 'suppliers', 'trainings', 'helps', 'dfCats', 'formTpl', 'incidents']; r = await raw(L); n0 = [len(r[k]) for k in keys]
        await L.evaluate("mutate(x => { for (const k of ['devices','suppliers','trainings','helps','dfCats','formTpl','incidents']) x[k] = []; })"); await w(L, 500); r = await raw(L); check(sum(len(r[k]) for k in keys) == 0, "(alles geleert)")
        await L.evaluate("restoreDlg()"); await L.set_input_files('#rsF', files=[{'name': 's.json', 'mimeType': 'application/json', 'buffer': sich}]); await btn(L, 'Wiederherstellen'); await w(L, 900)
        r = await raw(L); check([len(r[k]) for k in keys] == n0 and min(n0) >= 1, f"Wiederherstellen holt alle Bereiche zurück {[len(r[k]) for k in keys]}")
        # ---------- Löschen, Hilfe, Bilder
        await L.evaluate(f"devOpen('{G}')"); await w(L); await L.screenshot(path=os.path.join(HERE, 'screenshot_s5_dev1.png'), full_page=True)
        await L.evaluate("devOpen('')"); await w(L); await L.screenshot(path=os.path.join(HERE, 'screenshot_s5_dev.png'), full_page=True)
        await L.evaluate(f"supOpen('{P}')"); await w(L); await L.screenshot(path=os.path.join(HERE, 'screenshot_s5_sup1.png'), full_page=True)
        await L.evaluate(f"devDlg('{G}')"); await w(L); await L.screenshot(path=os.path.join(HERE, 'screenshot_s5_dlg.png')); await btn(L, 'Abbrechen')
        for v in ('dev', 'sup', 'dl', 'settings', 'mgmt'):
            await L.evaluate(f"setView('{v}')"); await w(L, 200); check('undefined' not in await app_text(L) and 'NaN' not in await app_text(L), f"{v}: kein „undefined“/„NaN“")
        await L.evaluate("setView('hilfe')"); await w(L); check(await L.locator('#hl_dev').count() == 1 and await L.locator('#hl_sup').count() == 1, "Hilfe-Themen vorhanden")
        await L.evaluate(f"devDel('{G}')"); await btn(L, 'Löschen'); await L.evaluate(f"supDel('{P}')"); await btn(L, 'Löschen'); await w(L); r = await raw(L); check(len(r['devices']) == 1 and len(r['suppliers']) == 0, "Löschen (nur Leitung)")
        check(not errs, f"Keine JavaScript-Fehler {errs}")
        await b.close()
    print('\nERGEBNIS: ' + ('FEHLER gefunden' if check.failed else 'alles OK'))

if __name__ == '__main__':
    asyncio.run(main())
