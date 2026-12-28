"""Test 3.2: Temperatur- und Hygienepläne; Reiter „Anleitungen“ entfernt (nur erfundene Namen und Inhalte).
bash run_all.sh test_stufe6"""
import asyncio, os, json, io, datetime
from playwright.async_api import async_playwright
from test_qm import open_pc, sync, raw, check, CHROME, HERE
from test_stufe3 import btn, app_text, dlg_text, dlg_open, last_print, flash_txt, d

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch(); errs = []
        L = await open_pc(b, 'http://localhost:8765', 'Leitung', errs)
        T = await open_pc(b, 'http://127.0.0.1:8765', 'Mitarbeiter', errs)
        w = lambda pg, ms=300: pg.wait_for_timeout(ms)
        async def tpl(i=0): return (await raw(L))['formTpl'][i]
        async def pdf(js):
            await L.evaluate(js); await w(L)
            if await dlg_open(L): await L.click('#dlgF button.gold'); await w(L, 500)
            return await last_print(L)
        await L.evaluate("mutate(x => { x.people.push({id:'pA', name:'Anna Muster', short:'AM', pos:'pta'}); x.settings.owner='Chef Beispiel'; x.settings.thHol=0; })"); await w(L)
        await L.click('.tab.grp[data-grp=g_al]'); await L.click('.subrow.on .tab[data-view=th]'); await w(L)
        check('Noch keine Pläne' in await app_text(L) and 'Anleitungen' not in await L.inner_text('#tabs'), "Neuer Reiter, kein Reiter „Anleitungen“ mehr")
        # ---------- Plan anlegen
        await L.click("button:has-text('➕ Temperaturplan')"); await w(L); await btn(L, 'Plan anlegen'); check(await dlg_open(L) and 'Namen' in await flash_txt(L), "Name ist Pflicht")
        await L.click("#dlgB button:has-text('Arzneimittel-Kühlschrank')"); await L.fill('#tnT', 'Kühlschrank <b>A</b>'); await L.fill('#tnA', '9'); await btn(L, 'Plan anlegen'); check('größer' in await flash_txt(L), "Sollbereich geprüft")
        await L.fill('#tnA', '2'); await L.check('.thD[value="0"]'); await L.check('#tnH'); await L.check('#tnG'); await btn(L, 'Plan anlegen'); await w(L)
        t = await tpl(); P = t['id']; f = t['fields']; check(t['no'] == 'T 1' and t['th'] == 'temp' and len(f) == 4 and f[0]['min'] == 2 and f[0]['max'] == 8 and f[3]['unit'] == '%' and len(t['days']) == 7 and t['counter'], "Temperaturplan mit Min/Max und Luftfeuchte")
        check('Kühlschrank <b>A</b>' in await app_text(L) and 'heute noch nicht eingetragen' in await app_text(L), "Name nicht als HTML; heute fällig")
        await L.click("button:has-text('➕ Hygieneplan')"); await w(L); await L.click("#dlgB button:has-text('Rezeptur – wöchentlich')"); await btn(L, 'Plan anlegen'); await w(L)
        h = await tpl(1); H = h['id']; check(h['no'] == 'H 1' and h['freq'] == 'woche' and all(x['t'] == 'check' for x in h['fields']) and len(h['fields']) == 4, "Hygieneplan wöchentlich mit 4 Aufgaben")
        # ---------- Verlauf erzeugen: 40 Tage, eine Abweichung, zwei Lücken
        await L.evaluate("""([P, a]) => mutate(x => { const t = x.formTpl.find(z => z.id === P); t.thSince = a; for (let i = 0; i < 40; i++) { const dt = thD(a, i); if (i === 30 || i === 33) continue; const v = i === 35 ? '9.4' : String(4 + (i % 5) / 2);
          x.formRec.push({id:'r' + i, tpl:P, tplTitle:t.title, fields: JSON.parse(JSON.stringify(t.fields)), vals:{[t.fields[0].id]:v, [t.fields[1].id]:'3', [t.fields[2].id]:'7.5', [t.fields[3].id]:'45'}, date:dt, by:'Anna Muster', note: i === 35 ? 'Tür war offen' : '', counter:null, createdAt:Date.now()}); } })""", [P, d(-40)]); await w(L, 500)
        c = await L.evaluate(f"thCols(frmById('{P}'), '{d(-40)}', today()).map(c => c.st)")
        check(len(c) == 41 and c.count('ok') == 37 and c[35] == 'bad' and c[30] == 'gap' and c[33] == 'gap' and c[40] == 'due', "Stand je Tag: erledigt, Abweichung, Lücke, heute fällig")
        s = await L.evaluate(f"thStats(frmById('{P}'), thCols(frmById('{P}'), '{d(-40)}', today()))"); check(s['need'] == 40 and s['done'] == 38 and s['gaps'] == 2 and s['bad'] == 1 and s['min'] == 3 and s['max'] == 9.4, f"Zahlen stimmen; Luftfeuchte zählt nicht bei den Temperaturen {s}")
        check(await L.evaluate("thPct({need:200, done:199})") == '99 %', "Nie „100 %“, wenn etwas fehlt")
        it = await L.evaluate("dlItems('').filter(i => i.area==='th').map(i => [i.title, dlKind(i)])"); check(['2 Lücken klären: Kühlschrank <b>A</b>', 'open'] in it and ['T 1 Kühlschrank <b>A</b> eintragen', 'soon'] in it, f"Fristen: heute eintragen, Lücken klären {it}")
        # ---------- Mitarbeiter
        await sync(L, T); await T.evaluate("setView('th')"); await w(T)
        check(await T.locator("#app button:has-text('➕')").count() == 0 and await T.locator("#app button:has-text('Geschlossene')").count() == 0 and await T.locator("#app button:has-text('Eintragen')").count() == 2, "Mitarbeiter: eintragen ja, verwalten nein")
        await T.click(f"#th_{P} button:has-text('Eintragen')"); await T.select_option('#fvWho', 'Anna Muster'); await T.fill(f"#fv_{f[0]['id']}", '5,5'); await T.fill(f"#fv_{f[3]['id']}", '50'); await btn(T, 'Speichern'); await w(T, 500)
        check('✓ aktuell' in await T.inner_text(f'#th_{P}'), "Nach dem Eintragen aktuell")
        await T.click(f"#th_{P} .thstrip .thc.gap >> nth=0"); await w(T); check('Hier fehlt ein Eintrag' in await T.inner_text('#dlgH') and 'geschlossen?' not in await dlg_text(T), "Lücke anklicken (Mitarbeiter ohne „geschlossen“)")
        await btn(T, 'Grund speichern'); check('Grund' in await flash_txt(T), "Grund ist Pflicht"); await T.fill('#tgN', 'vergessen'); await btn(T, 'Grund speichern'); await w(T, 500)
        g = (await tpl())['gaps']; check(g[d(-10)]['note'] == 'vergessen' and g[d(-10)]['by'] == 'Anna Muster', "Grund mit Name gespeichert")
        await T.click(f"#th_{P} .thstrip .thc.gap"); await w(T); await btn(T, 'Abbrechen') if False else await T.click("#dlgB button:has-text('Nachtragen')"); await w(T); check(await T.input_value('#fvDate') == d(-7), "Nachtragen: Datum ist voreingestellt"); await btn(T, 'Abbrechen')
        # ---------- Hygiene: teilweise, zusammengefasst
        await T.click(f"#th_{H} button:has-text('Eintragen')"); await T.check(f"#fv_{h['fields'][0]['id']}"); await btn(T, 'Speichern'); await w(T, 500)
        check(await T.locator(f"#th_{H} .thc.part").count() == 1 and not await dlg_open(T), "Teilweise erledigt")
        await T.click(f"#th_{H} button:has-text('Eintragen')"); [await T.check(f"#fv_{x['id']}") for x in h['fields'][1:]]; await btn(T, 'Speichern'); await w(T, 500)
        check(await T.locator(f"#th_{H} .thc.ok").count() == 1, "Zwei Einträge ergänzen sich zu „erledigt“")
        await T.click(f"#th_{H} .thc.ok"); await w(T); check(await T.locator('#dlgB .dfrow').count() == 2, "Mehrere Einträge: Auswahl"); await btn(T, 'Schließen')
        # ---------- Geschlossene Tage
        await sync(T, L); await L.evaluate("setSec='al'; setView('settings')"); await w(L); await L.click("#thSet button:has-text('Tage eintragen')"); await L.fill('#tcA', d(-7)); await L.fill('#tcB', d(-8)); await btn(L, 'Eintragen'); check('vor' in await flash_txt(L), "Zeitraum geprüft")
        await L.fill('#tcB', d(-6)); await L.fill('#tcN', 'Betriebsferien'); await btn(L, 'Eintragen'); await w(L, 500)
        check(await L.evaluate(f"thCols(frmById('{P}'), '{d(-7)}', '{d(-7)}')[0].st") == 'closed' and await L.evaluate("thClosedList().length") == 1 and 'Betriebsferien' in await L.inner_text('#thSet'), "Geschlossener Tag ist keine Lücke, Zeitraum zusammengefasst")
        check(await L.evaluate("thGaps(data.formTpl[0]).length") == 0, "Keine ungeklärten Lücken mehr")
        # ---------- Übersicht, Kurve, Bericht
        await L.evaluate(f"thOpen('{P}')"); await w(L); await L.select_option('#thSpanS', '3'); await w(L)
        check(await L.locator('.thchart').count() == 2, "Kurven: Temperatur und Luftfeuchte getrennt")
        bx = await L.locator('.thchart svg[role=img]').first.bounding_box(); await L.mouse.move(bx['x'] + bx['width'] * .8, bx['y'] + 80); await w(L, 100); check('Aktuelle Temperatur' in await L.inner_text('#thc0_t'), "Kurve zeigt Werte beim Überfahren")
        await L.screenshot(path=os.path.join(HERE, 'screenshot_s6_plan.png'), full_page=True)
        m = await L.evaluate("thRef"); await L.click("button[aria-label='früherer Zeitraum']"); await w(L); check(await L.evaluate("thRef") < m, "Zurückblättern")
        await L.screenshot(path=os.path.join(HERE, 'screenshot_s6_plan_vormonat.png'), full_page=True)
        await L.evaluate("thOpen('')"); await w(L); await L.screenshot(path=os.path.join(HERE, 'screenshot_s6_liste.png'), full_page=True)
        hh = await pdf(f"thPdf(['{P}','{H}'], '{d(-5)}')"); check('Kühlschrank &lt;b&gt;A' in hh and 'Tür war offen' in hh and '9,4' in hh and '<svg' in hh and 'Rezeptur – wöchentlich' in hh and 'Unterschrift' in hh, "Monatsbericht mit Tabelle, Kurve, Abweichung")
        q = await L.context.new_page(); await q.set_viewport_size({'width': 1123, 'height': 794}); await q.set_content(hh); await q.screenshot(path=os.path.join(HERE, 'screenshot_s6_pdf.png'), full_page=True); await q.close()
        await L.click("#app button:has-text('Monatsbericht')"); await w(L); check(await L.locator('.trP').count() == 2, "Auswahl der Pläne"); await btn(L, 'Abbrechen')
        # ---------- Plan ändern
        await L.evaluate(f"thOpen('{P}'); frmTplDlg('{P}')"); await w(L); await L.uncheck('.thD[value="0"]'); await btn(L, 'Speichern'); await w(L); t = await tpl(); check(t['days'] == [1, 2, 3, 4, 5, 6] and t['th'] == 'temp' and t['gaps'], "Wochentage geändert, Plan und Gründe bleiben")
        # ---------- Rechnen: Kalenderwochen, Quartal
        check(await L.evaluate("[thKW('2026-12-28'), thKW('2027-01-01'), thKW('2027-01-04'), thKW('2024-12-30')]") == [53, 53, 1, 1], "Kalenderwochen über den Jahreswechsel")
        check(await L.evaluate("(() => { const a = thPer({freq:'woche'}, '2026-05-10'), b = thPer({freq:'monat'}, '2026-05-10'), c = thPer({freq:'tag'}, '2028-02-10'); return [a.a, a.b, b.b, c.b]; })()") == ['2026-04-01', '2026-06-30', '2026-12-31', '2028-02-29'], "Zeiträume: Quartal, Jahr, Schaltjahr")
        check(await L.evaluate("(() => { const t = {id:'zz', freq:'woche', th:'hyg', fields:[], thSince:'2020-01-01'}; return ['2026-01-01','2026-04-01','2026-07-01','2026-10-01'].reduce((n, a) => n + thCols(t, a, thPer(t, a).b).length, 0); })()") == 52, "Wochen eines Jahres: keine doppelt, keine fehlt")
        # ---------- Frühere Anleitungen
        await L.evaluate("mutate(x => { x.formTpl.push({id:'old', no:'F 1', title:'Alte Kontrolle', freq:'tag', fields:[{id:'a', t:'num', label:'T', unit:'°C', min:2, max:8}], createdAt:1}); x.formRec.push({id:'ro', tpl:'old', tplTitle:'Alte Kontrolle', fields:[{id:'a', t:'num', label:'T'}], vals:{a:'5'}, date:'2026-01-05', by:'Bert', createdAt:1}); })"); await w(L, 500)
        check(not await L.evaluate("dlItems('').some(i => i.title.includes('Alte'))"), "Frühere Anleitung erinnert nicht mehr"); await L.evaluate("thOpen('')"); await w(L); await L.click("button:has-text('Ansehen oder übernehmen')"); await w(L)
        check('Alte Kontrolle' in await L.inner_text('#thOld'), "Frühere Anleitungen in den Einstellungen erreichbar"); check('05.01.2026' in await pdf("frmTablePdf('old','')"), "Alte Einträge als PDF")
        await L.click("#thOld button:has-text('als Temperaturplan')"); await w(L, 500); x = await tpl(2); check(x['th'] == 'temp' and x['thSince'] == d(0) and await L.evaluate("thGaps(frmById('old')).length") == 0 and await L.evaluate("frmRecs('old').length") == 1 and await L.locator('#thOld').count() == 0, "Übernommen: Einträge bleiben, keine rückwirkenden Lücken")
        # ---------- Anbindung
        q = await L.evaluate("mgmtSnap()"); check(q['th']['tpl'] == 3 and q['th']['bad'] == 1 and q['fr']['n'] == 0, f"Managementbewertung {q['th']}")
        check(await L.evaluate("(() => { const s = mgmtSnap(); delete s.th; return mgmtSnapRows(s).length; })()") > 0, "Alte Managementbewertungen bleiben lesbar")
        bts = await L.evaluate("(async () => Array.from(new Uint8Array(await (await buildDocx([thSection()], {title:'x'})).arrayBuffer())))()")
        import docx as pydocx
        tt = ' '.join(c.text for tb in pydocx.Document(io.BytesIO(bytes(bts))).tables for r in tb.rows for c in r.cells); check('vergessen' in tt and '9,4 °C' in tt, "Word-Nachweis lesbar")
        nd = await L.evaluate("(() => { const x = normData({settings:{thClosed:{a:1,'2026-01-01':'NJ'}}, formTpl:[{id:'a', title:'A', th:'temp', days:['x',9], freq:'nie', gaps:[1], fields:[]}, {id:'b', title:'B', th:'quatsch', fields:[]}]}); return [x.formTpl[0].days.length, x.formTpl[0].freq, Object.keys(x.formTpl[0].gaps).length, x.formTpl[1].th || '', Object.keys(x.settings.thClosed).join()]; })()"); check(nd == [6, '', 0, '', '2026-01-01'], f"Beschädigte Daten bereinigt {nd}")
        await L.evaluate("modSet('th', false)"); await w(L, 500); check(await L.locator('.tab[data-view=th]').count() == 0 and not await L.evaluate("dlItems('').some(i => i.area==='th')") and len((await raw(L))['formRec']) > 40, "Ausgeschaltet: weg, Einträge bleiben"); await L.evaluate("modSet('th', true)"); await w(L, 500)
        for v in ('th', 'dl', 'settings', 'hilfe'):
            await L.evaluate(f"setView('{v}')"); await w(L, 150); a = await app_text(L); check('undefined' not in a and 'NaN' not in a, f"{v}: kein „undefined“/„NaN“")
        check(not errs, f"Keine JavaScript-Fehler {errs}")
        await b.close()
    print('\nERGEBNIS: ' + ('FEHLER gefunden' if check.failed else 'alles OK'))

if __name__ == '__main__':
    asyncio.run(main())
