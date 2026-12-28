"""Test 3.4: Schulung nach Freigabe auf Wunsch, Änderungsliste mit Zeitraum, Audit/Selbstinspektion erklärt, Feiertage NRW (nur Erfundenes)."""
import asyncio, os
from playwright.async_api import async_playwright
from test_qm import open_pc, sync, raw, check, CHROME, HERE
from test_stufe3 import btn, app_text, dlg_text, dlg_open, last_print, flash_txt

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch(); errs = []
        L = await open_pc(b, 'http://localhost:8765', 'Leitung', errs); T = await open_pc(b, 'http://127.0.0.1:8765', 'Mitarbeiter', errs)
        w = lambda pg, ms=350: pg.wait_for_timeout(ms)
        await L.evaluate("""mutate(x => { x.people.push({id:'pA', name:'Anna Muster', short:'AM', pos:'pta'}); x.settings.owner='Chef Beispiel';
          const D = (id, no, t, o) => ({id, kind:'kap', parent:'', no, title:t, order:1, status:'aktiv', body:'<p>x</p>', v:1, readV:1, hist:[], files:[], relAt:new Date(2024, 4, 5, 12).getTime(), relBy:'Chef Beispiel', note:'Erstfreigabe', ...o});
          x.docs.push(D('dK1', 'A 1', 'Hygiene', {draft:{body:'<p>neu</p>', title:'Hygiene', no:'A 1'}}), D('dK2', 'A 2', 'Botendienst', {draft:{body:'<p>neu</p>', title:'Botendienst', no:'A 2'}}), D('dK3', 'A 3', 'Lager', {draft:{body:'<p>neu</p>', title:'Lager', no:'A 3'}}),
            D('dK4', 'A 4', 'Alt', {status:'archiv', archivedAt:new Date(2025, 5, 1, 12).getTime(), archivedBy:'Chef', archiveNote:'überholt'})); })"""); await w(L, 500)
        # 1 Schulung
        await L.evaluate("releaseDlg('dK1')"); check(not await L.is_checked('#rTr'), "Haken „Schulung dazu anlegen“ ist zuerst aus"); await L.fill('#rNote', 'Neues <b>Mittel</b>'); await L.check('#rTr'); await L.click("#dlgF >> text=✅ Jetzt freigeben"); await w(L, 700)
        check(await dlg_open(L) and 'A 1 Hygiene' in await L.input_value('#tT') and 'Neues <b>Mittel</b>' in await L.input_value('#tC') and await L.is_checked('.tDoc[value="dK1"]') and await L.input_value('#tU') != '', "Schulung ist vorausgefüllt"); check(len((await raw(L))['trainings']) == 0, "Noch nichts gespeichert")
        await btn(L, 'Speichern'); await w(L, 500); t = (await raw(L))['trainings']; check(len(t) == 1 and t[0]['docIds'] == ['dK1'] and t[0]['att'] == {}, "Schulung gespeichert und mit dem Kapitel verknüpft"); check((await raw(L))['docs'][0]['v'] == 2, "Kapitel ist freigegeben")
        await L.evaluate("bulkReleaseDlg()"); check(not await L.is_checked('#rTr'), "Sammel-Freigabe: Haken aus"); await L.check('#rTr'); await L.click("#dlgF >> text=Ausgewählte freigeben"); await w(L, 800); check('A 2 Botendienst' in await L.input_value('#tT') and await L.locator('.tDoc:checked').count() == 2, "Sammel-Freigabe: eine Schulung für alle"); await btn(L, 'Abbrechen'); check(len((await raw(L))['trainings']) == 1, "Abbrechen legt keine Schulung an")
        await L.evaluate("mutate(x => { x.docs[0].draft = {body:'<p>3</p>', title:'Hygiene', no:'A 1'}; })"); await w(L); await L.evaluate("releaseDlg('dK1')"); await L.fill('#rNote', 'Klein'); await L.click("#dlgF >> text=✅ Jetzt freigeben"); await w(L, 600); check(not await dlg_open(L), "Ohne Haken kein weiteres Fenster")
        await L.evaluate("modSet('train', false)"); await w(L, 500); await L.evaluate("mutate(x => { x.docs[0].draft = {body:'<p>4</p>', title:'Hygiene', no:'A 1'}; })"); await w(L); await L.evaluate("releaseDlg('dK1')"); check(await L.locator('#rTr').count() == 0, "Schulungen ausgeschaltet: kein Haken"); await btn(L, 'Abbrechen'); await L.evaluate("modSet('train', true)"); await w(L, 500)
        # 2 Änderungsliste
        n = lambda a, z: L.evaluate(f"changesSection('{a}','{z}').n"); check(await n('2024-01-01', '2024-12-31') == 4 and await n('2025-01-01', '2025-12-31') == 1 and await n('2020-01-01', '2020-12-31') == 0 and await n('2024-05-05', '2024-05-05') == 4, "Zeitraum grenzt richtig ab (auch der Randtag)")
        check(await L.evaluate("changesSection().n") == 9, "Ohne Zeitraum weiter alles (Paket)")
        await L.evaluate("setView('archiv')"); await w(L); await L.click("button:has-text('Änderungsliste für einen Zeitraum')"); check('4 Einträge' in await dlg_text(L), "Anzahl wird vorher angezeigt"); await L.screenshot(path=os.path.join(HERE, 'screenshot_s8_liste.png'))
        await L.fill('#chB', '2020-01-01'); await L.click('#dlgF button.gold'); check('vor „Von“' in await flash_txt(L), "Falscher Zeitraum abgelehnt"); await L.evaluate("chgSet('2024-01-01', today())"); await L.click('#dlgF button.gold'); await w(L)
        if await dlg_open(L): await L.click('#dlgF button.gold'); await w(L, 500)
        h = await last_print(L); check('Neues &lt;b&gt;Mittel' in h and 'Zeitraum' in h and 'überholt' in h and '01.01.2024' in h, "PDF mit Zeitraum, Gründen, Archiv; nichts als HTML"); q = await L.context.new_page(); await q.set_viewport_size({'width': 794, 'height': 800}); await q.set_content(h); await q.screenshot(path=os.path.join(HERE, 'screenshot_s8_pdf.png')); await q.close()
        await L.evaluate("downloadMenu()"); await L.click("#dlgB button:has-text('Nur die Änderungsliste')"); check(await L.locator('#chA').count() == 1, "Auch unter Herunterladen"); await btn(L, 'Abbrechen')
        # 3 Audit / Selbstinspektion
        await L.evaluate("setView('reads')"); await w(L); check('Selbstinspektion' in await L.inner_text('.prfinfo') and 'befragen' in await L.inner_text('.prfinfo'), "Unterschied bei den Audits erklärt"); await L.screenshot(path=os.path.join(HERE, 'screenshot_s8_audit.png')); await L.click('.prfinfo a'); await w(L); check(await L.evaluate('view') == 'si' and 'Checkliste' in await L.inner_text('.prfinfo'), "… und bei der Selbstinspektion")
        await T.evaluate("setView('reads')"); await w(T); check(await T.locator('.prfinfo a').count() == (1 if await T.evaluate("viewOk('si')") else 0), "Mitarbeiter: Link nur, wenn erlaubt")
        # 4 Feiertage
        hol = await L.evaluate("[2024, 2025, 2026, 2027, 2038].map(y => Object.keys(thHolOf(y)).sort())")
        check(hol[2] == ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-01', '2026-05-14', '2026-05-25', '2026-06-04', '2026-10-03', '2026-11-01', '2026-12-25', '2026-12-26'], "NRW-Feiertage 2026 stimmen")
        check('2024-04-01' in hol[0] and '2025-04-21' in hol[1] and '2027-03-29' in hol[3] and '2038-04-26' in hol[4], "Ostermontag in anderen Jahren stimmt")
        await L.evaluate("""mutate(x => { x.formTpl.push({id:'t1', th:'temp', title:'Kühlschrank', no:'T 1', freq:'tag', days:[0,1,2,3,4,5,6], thSince:'2026-05-01', fields:[{id:'a', t:'num', label:'T', unit:'°C', min:2, max:8}], createdAt:1}); x.settings.thClosed = {'2026-05-15':'Brückentag'}; })"""); await w(L, 500)
        st = lambda: L.evaluate("thCols(frmById('t1'), '2026-05-13', '2026-05-16').map(c => c.st)"); check(await st() == ['gap', 'closed', 'closed', 'gap'], "Feiertag und eigener freier Tag sind keine Lücke"); check('Christi Himmelfahrt' in await L.evaluate("thTip(frmById('t1'), thCols(frmById('t1'), '2026-05-14', '2026-05-14')[0])"), "Name des Feiertags beim Draufzeigen")
        await L.evaluate("mutate(x => { x.formRec.push({id:'r1', tpl:'t1', tplTitle:'K', fields:x.formTpl[0].fields, vals:{a:'5'}, date:'2026-05-14', by:'Anna Muster', createdAt:1}); })"); await w(L); check((await st())[1] == 'ok', "Eintrag am Feiertag (Notdienst) zählt")
        await L.evaluate("setSec='al'; setView('settings')"); await w(L); check(await L.is_checked('#thHol'), "Von Anfang an eingeschaltet"); await L.locator('#thSet').screenshot(path=os.path.join(HERE, 'screenshot_s8_feiertage.png')); await L.uncheck('#thHol'); await w(L, 500); check((await raw(L))['settings']['thHol'] == 0 and await L.evaluate("thShut('2026-05-14')") is False and await L.evaluate("thShut('2026-05-15')"), "Abschaltbar, eigene Tage bleiben")
        await sync(L, T); check(await T.evaluate("thHolOn()") is False, "Gilt für alle PCs"); await T.evaluate("thHolSet(true)"); await w(T); check((await raw(L))['settings']['thHol'] == 0, "Mitarbeiter können es nicht umstellen")
        check(not errs, f"Keine JavaScript-Fehler {errs}")
        await b.close()
    print('\nERGEBNIS: ' + ('FEHLER gefunden' if check.failed else 'alles OK'))

if __name__ == '__main__':
    asyncio.run(main())
