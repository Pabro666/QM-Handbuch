"""Test 3.3: Gerät ↔ Temperaturplan, Trennung SOP/Arbeitshilfe, Reklamation beim Lieferanten, fertige Word-Vorlagen (nur Erfundenes)."""
import asyncio, os, io
from playwright.async_api import async_playwright
from test_qm import open_pc, sync, raw, check, CHROME, HERE
from test_stufe3 import btn, app_text, dlg_text, dlg_open, last_print, flash_txt, d

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch(); errs = []
        L = await open_pc(b, 'http://localhost:8765', 'Leitung', errs); T = await open_pc(b, 'http://127.0.0.1:8765', 'Mitarbeiter', errs)
        w = lambda pg, ms=350: pg.wait_for_timeout(ms)
        await L.evaluate("""mutate(x => { x.people.push({id:'pA', name:'Anna Muster', short:'AM', pos:'pta'}); x.settings.owner='Chef Beispiel';
          const pl = (id, t, th) => ({id, th, title:t, no:'', freq:'tag', days:[1,2,3,4,5,6], fields:[{id:'a', t:'num', label:'T', unit:'°C', min:2, max:8}], createdAt:Date.now()});
          x.formTpl.push(pl('t1', 'Kühlschrank Lager', 'temp'), pl('t2', 'Lagerraum', 'temp'), pl('h1', 'Putzen', 'hyg'));
          x.devices.push({id:'d1', no:'G 1', name:'Kühlschrank', checks:[], log:[], status:'ok'}, {id:'d2', name:'Waage', checks:[], log:[], status:'ok'});
          x.docs.push({id:'dK1', kind:'kap', parent:'', no:'A 1', title:'Hygiene', order:1, status:'aktiv', body:'<p>x</p>', v:1, readV:1, hist:[], files:[], relAt:Date.now(), relBy:'T'}); })"""); await w(L, 500)
        # 1 Gerät <-> Plan
        await L.evaluate("devOpen('d1')"); check(await L.locator("#app button:has-text('Messwerte')").count() == 0, "Ohne Verbindung kein Knopf")
        await L.evaluate("thOpen('t1')"); await L.click("#thDev button:has-text('verbinden')"); await btn(L, 'Verbinden'); check('wählen' in await flash_txt(L), "Gerät muss gewählt sein"); await L.select_option('#tvG', 'd1'); await btn(L, 'Verbinden'); await w(L)
        check((await raw(L))['devices'][0]['plan'] == 't1', "Verbindung gespeichert"); await L.screenshot(path=os.path.join(HERE, 'screenshot_s7_plan.png'))
        await L.click("#thDev button:has-text('Gerät: G 1')"); await w(L); check(await L.evaluate("view+eqCur") == 'devd1', "Vom Plan zum Gerät"); await L.click("#app button:has-text('Messwerte ansehen')"); await w(L); check(await L.evaluate("view+thCur") == 'tht1', "Vom Gerät zum Plan")
        await L.evaluate("devDlg('d1')"); check(await L.input_value('#dvP') == 't1' and 'Putzen' not in await L.inner_text('#dvP'), "Auswahl im Gerät: nur Temperaturpläne"); await L.select_option('#dvP', 't2'); await btn(L, 'Speichern'); await w(L); check((await raw(L))['devices'][0]['plan'] == 't2', "Verbindung im Gerät geändert")
        await L.evaluate("frmArchive('t2', true)"); await w(L); await L.evaluate("devDlg('d1')"); await btn(L, 'Speichern'); await w(L); check((await raw(L))['devices'][0]['plan'] == 't2', "Archivierter Plan: Verbindung geht beim Speichern nicht verloren"); await L.evaluate("frmArchive('t2', false)"); await w(L)
        await L.evaluate("devDlg('d1')"); await L.select_option('#dvP', ''); await btn(L, 'Speichern'); await w(L); check((await raw(L))['devices'][0]['plan'] == '', "Verbindung gelöst")
        await L.evaluate("mutate(x => { x.devices[0].plan = 'gibtsnicht'; })"); await w(L); await L.evaluate("devOpen('d1')"); await w(L); check('Verlauf' in await app_text(L) and await L.locator("#app button:has-text('Messwerte')").count() == 0, "Gelöschter Plan stört nicht")
        await L.evaluate("mutate(x => { x.devices[0].plan = 't1'; })"); await sync(L, T); await T.evaluate("thOpen('t1')"); await w(T); check(await T.locator("#thDev button").count() == 1, "Mitarbeiter: Knopf zum Gerät, kein Verbinden")
        await L.evaluate("modSet('dev', false)"); await w(L, 500); await L.evaluate("thOpen('t1')"); check(await L.locator('#thDev').count() == 0, "Geräte ausgeschaltet: kein Knopf"); await L.evaluate("modSet('dev', true)"); await w(L, 500)
        # 2 Arbeitshilfe / SOP
        await L.evaluate("setView('ah')"); check('nicht verbindlich' in await L.inner_text('#ahSop') and 'gilt die SOP' in await L.inner_text('#ahSop'), "Arbeitshilfen: Hinweis zur Trennung"); await L.evaluate("openDoc('dK1')"); await w(L); check('Verbindliche, freigegebene Regeln' in await L.inner_text('.sops'), "SOPs: als verbindlich gekennzeichnet")
        # 3 Reklamation
        await T.evaluate("setView('inc'); incDlg('')"); await T.fill('#iY', 'Karton <b>nass</b>'); await T.click('#iSup button'); await w(T); check('noch kein Lieferant' in await dlg_text(T) and await T.locator("#dlgF button:has-text('anlegen')").count() == 0, "Ohne Lieferant: Hinweis"); await btn(T, 'Schließen')
        await L.evaluate("mutate(x => { x.suppliers.push({id:'s1', name:'Großhandel Beispiel', cat:'Großhandel', evals:[], claims:[], status:''}); })"); await sync(L, T)
        await T.evaluate("setView('inc'); incDlg('')"); await T.fill('#iY', 'Karton <b>nass</b>'); await T.click('#iSup button'); await w(T); await btn(T, 'Weiter'); check('wählen' in await flash_txt(T), "Lieferant ist Pflicht"); await T.select_option('#spPick', 's1'); await btn(T, 'Weiter'); await w(T)
        check(await T.input_value('#scT') == 'Karton <b>nass</b>', "Schon geschriebener Text wird übernommen"); await T.fill('#scB', 'Anna Muster'); await btn(T, 'Eintragen'); await w(T, 500); r = await raw(T); check(len(r['suppliers'][0]['claims']) == 1 and len(r['incidents']) == 0, "Reklamation steht nur beim Lieferanten")
        await L.evaluate("mutate(x => { x.incidents.push({id:'i1', no:'V-1', kind:'fehler', date:'2026-01-01', desc:'x', status:'neu'}); })"); await w(L); await L.evaluate("incDlg('i1')"); check(await L.locator('#iSup').count() == 0, "Beim Bearbeiten kein Hinweis"); await btn(L, 'Abbrechen')
        await L.evaluate("modSet('sup', false)"); await w(L, 500); await L.evaluate("incDlg('')"); check(await L.locator('#iSup').count() == 0, "Lieferanten ausgeschaltet: kein Hinweis"); await btn(L, 'Abbrechen'); await L.evaluate("modSet('sup', true)"); await w(L, 500)
        # 4 Vorlagen
        await L.evaluate("setView('dfl')"); await w(L); await L.click("button:has-text('Fertige Vorlagen')"); await btn(L, 'Ablegen'); check('ankreuzen' in await flash_txt(L), "Auswahl nötig"); [await L.check(f'.dtV[value="{i}"]') for i in range(3)]; await btn(L, 'Ablegen'); await w(L, 900)
        fs = (await raw(L))['dfiles']; check([f['title'] for f in fs] == ['Wareneingangskontrolle', 'Einarbeitung neuer Mitarbeiter', 'Arzneimittel-Rückruf'] and all(f['ext'] == 'docx' and f['size'] > 1000 for f in fs) and 'Lieferschein' in fs[0]['text'], "Drei Word-Vorlagen abgelegt und durchsuchbar")
        import docx as pydocx
        by = await L.evaluate(f"(async () => Array.from(new Uint8Array(await dfRead(data.dfiles[1].path))))()"); doc = pydocx.Document(io.BytesIO(bytes(by))); tt = ' '.join(c.text for t in doc.tables for r in t.rows for c in r.cells); check('☐ erledigt' in tt and 'Eingewiesen in' in tt, "Word-Datei lesbar, mit Kästchen")
        open(os.path.join(HERE, 'out', 's7_vorlage.docx'), 'wb').write(bytes(by)); check(fs[0].get('tpl') == 1, "Vorlage gekennzeichnet (Druck in voller Breite)")
        await L.evaluate("dfPrint(data.dfiles[0].id)"); await w(L, 500)
        if await dlg_open(L): await L.click('#dlgF button.gold'); await w(L, 500)
        h = await last_print(L); check('Verpackung unbeschädigt' in h, "Vorlage lässt sich drucken"); q = await L.context.new_page(); await q.set_viewport_size({'width': 794, 'height': 900}); await q.set_content(h); await q.screenshot(path=os.path.join(HERE, 'screenshot_s7_druck.png')); await q.close()
        await L.evaluate("dfTplDlg()"); check(await L.locator('.dtV:disabled').count() == 3, "Schon vorhandene nicht doppelt"); await btn(L, 'Abbrechen'); await T.evaluate("setView('dfl')"); check(await T.locator("button:has-text('Fertige Vorlagen')").count() == 0, "Mitarbeiter: kein Ablegen")
        await L.evaluate("incDlg('')"); await w(L); await L.screenshot(path=os.path.join(HERE, 'screenshot_s7_melden.png'))
        check(not errs, f"Keine JavaScript-Fehler {errs}")
        await b.close()
    print('\nERGEBNIS: ' + ('FEHLER gefunden' if check.failed else 'alles OK'))

if __name__ == '__main__':
    asyncio.run(main())
