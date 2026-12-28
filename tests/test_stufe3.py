"""Test Stufe 3 (Version 2.8): Fristen-Übersicht, Erinnerungen, Managementbewertung (nur erfundene Namen und Inhalte).
Ablauf: python3 tests/testserver.py &  (frisch starten) ; cd tests ; CHROME=/opt/pw-browsers/chromium python3 test_stufe3.py"""
import asyncio, os, json, io, zipfile, datetime
from playwright.async_api import async_playwright
from test_qm import open_pc, sync, raw, last_download, check_docx, check, CHROME, HERE

TODAY = datetime.date.today()
def d(n): return (TODAY + datetime.timedelta(days=n)).isoformat()

async def btn(pg, label, scope='#dlgF'):
    await pg.click(f"{scope} button:has-text('{label}')"); await pg.wait_for_timeout(350)
async def app_text(pg): return await pg.inner_text('#app')
async def dlg_text(pg): return (await pg.inner_text('#dlgH')) + ' ' + (await pg.inner_text('#dlgB'))
async def dlg_open(pg): return await pg.evaluate("document.getElementById('dlg').open")
async def last_print(pg): return await pg.evaluate("window.__lastPrint ? window.__lastPrint.html : ''")
async def flash_txt(pg): return await pg.evaluate("(document.getElementById('flash')||{}).textContent || ''")
async def items(pg, who=''): return await pg.evaluate(f"dlItems({json.dumps(who)}).map(i => [i.area, i.key, i.days, dlKind(i)])")

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch(); errs = []
        L = await open_pc(b, 'http://localhost:8765', 'Leitung', errs)
        T = await open_pc(b, 'http://127.0.0.1:8765', 'Mitarbeiter', errs)

        # ---------- Vorbereitung (alles erfunden)
        await L.evaluate(f"""mutate(d => {{
          d.people.push({{id:'pA', name:'Anna Muster', short:'AM', pos:'pta'}}, {{id:'pB', name:'Bert Beispiel', short:'BB', pos:'apo'}}, {{id:'pC', name:'Cleo Test', short:'CT', pos:'pka'}});
          d.settings.owner = 'Chef Beispiel'; d.settings.qmb = 'Anna Muster';
          d.docs.push({{id:'dK1', kind:'kap', parent:'', no:'A 1', title:'Hygiene', order:1, status:'aktiv', body:'<p>x</p>', v:1, readV:1, hist:[], files:[], relAt:Date.now(), relBy:'T', reviewDue:'{d(-1)}'}},
                      {{id:'dK2', kind:'kap', parent:'', no:'A 2', title:'Rezeptur', order:2, status:'aktiv', body:'<p>y</p>', v:1, readV:1, hist:[], files:[], relAt:Date.now(), relBy:'T', reviewDue:'{d(60)}'}});
          d.measures.push({{id:'m1', title:'Thermometer tauschen', src:'sonst', who:'Bert', due:'{d(1)}', status:'offen', created:Date.now()}},
                          {{id:'m2', title:'Regal anbringen', src:'sonst', who:'', due:'{d(-3)}', status:'offen', created:Date.now()}},
                          {{id:'m3', title:'Schild erneuern', src:'sonst', who:'', due:'{d(-30)}', status:'erledigt', effDue:'{d(5)}', created:Date.now()}});
          d.trainings.push({{id:'t1', title:'Brandschutz', kind:'unterweisung', due:'{d(3)}', pos:[], sel:[], docIds:[], att:{{}}, recur:0, quiz:null, createdAt:Date.now()}},
                           {{id:'t2', title:'Datenschutz', kind:'schulung', due:'{d(40)}', pos:[], sel:['pA'], docIds:[], att:{{}}, recur:0, quiz:null, createdAt:Date.now()}});
          d.settings.thHol=0; d.formTpl.push({{id:'f1', th:'temp', days:[0,1,2,3,4,5,6], no:'T 1', title:'Temperatur', freq:'tag', counter:false, fields:[{{id:'a', t:'num', label:'Temp', unit:'°C', min:2, max:8, req:true}}], createdAt:Date.now()}});
          d.incidents.push({{id:'i1', no:'V-{TODAY.year}-001', kind:'fehler', date:'{d(0)}', desc:'Test', status:'neu', createdAt:Date.now()}});
        }})""")
        await sync(L, T)
        check(await L.locator(".tab[data-view=dl]").count() == 1 and await T.locator(".tab[data-view=dl]").count() == 1, "Reiter Fristen für Leitung und Mitarbeiter")
        check(await L.locator(".tab[data-view=mgmt]").count() == 1 and await T.locator(".tab[data-view=mgmt]").count() == 0, "Managementbewertung nur für die Leitung")

        # ================= FRISTEN =================
        it = {x[1]: x for x in await items(L)}
        check(it['review:dK1'][3] == 'over' and it['review:dK2'][3] == 'ok' and it['review:dK2'][2] == 60, "Kapitel-Überprüfung: gestern überfällig, in 60 Tagen später")
        check(it['mass:m1'][3] == 'soon' and it['mass:m2'][3] == 'over' and it['mass:m3e'][3] == 'soon', "Maßnahmen: Frist morgen = bald, überschritten = überfällig; Wirksamkeitsprüfung in 5 Tagen")
        check(it['train:t1'][3] == 'soon' and it['train:t2'][3] == 'ok', "Schulungen: in 3 Tagen bald, in 40 Tagen später")
        check(it['si:never'][3] == 'over', "Selbstinspektion noch nie durchgeführt = überfällig (ohne Datum)")
        check('audit' in {x[0] for x in it.values()} and 'th' in {x[0] for x in it.values()} and 'inc' in {x[0] for x in it.values()} and 'reads' in {x[0] for x in it.values()}, "Audit, Formular, neue Meldung und Lesebestätigungen erscheinen")
        check(it['inc:i1'][2] == 7 and it['inc:i1'][3] == 'soon', "Neue Meldung: 7 Tage Zeit zur Bearbeitung")
        check(it['mgmt:next'][3] == 'over', "Managementbewertung noch nie durchgeführt = überfällig")
        # Grenzen
        for days, kind in [(0, 'soon'), (7, 'soon'), (8, 'ok'), (-1, 'over')]:
            check(await L.evaluate(f"dlKind({{late:false, days:{days}}})") == kind, f"dlKind({days}) = {kind}")
        # Anzeige
        await L.evaluate("setView('dl')"); await L.wait_for_timeout(250)
        tx = await app_text(L)
        check('Überfällig' in tx and 'In den nächsten 7 Tagen' in tx and 'Später' in tx and 'Offen (ohne Termin)' in tx, "Gruppen: überfällig, 7 Tage, später, ohne Termin")
        check('seit 3 Tagen überfällig' in tx and 'morgen' in tx and 'in 5 Tagen' in tx, "Relative Angaben („seit 3 Tagen überfällig“, „morgen“)")
        check(await L.locator('.tab[data-view=dl] .count.red').count() == 1, "Roter Zähler am Reiter Fristen")
        n_all = await L.locator('.dlrow').count()
        await L.click(".ftabs button:has-text('Maßnahmen')"); await L.wait_for_timeout(200)
        check(await L.locator('.dlrow').count() == 3 and 'Thermometer' in await app_text(L) and 'Brandschutz' not in await app_text(L), f"Filter Bereich Maßnahmen: 3 von {n_all}")
        await L.click(".dlrow:has-text('Thermometer tauschen') button"); await L.wait_for_timeout(300)
        check(await L.evaluate("view") == 'mass' and await L.locator('#ms_m1.flashy').count() == 1, "„Öffnen“ führt zur Maßnahme")
        await L.evaluate("dlArea=''; setView('dl')"); await L.wait_for_timeout(200)
        await L.click(".dlrow:has-text('Überprüfung') button"); await L.wait_for_timeout(300); check(await L.evaluate("view === 'hb' && cur") == 'dK1', "„Öffnen“ führt zum Kapitel")
        await L.evaluate("dlArea=''; setView('dl')"); await L.wait_for_timeout(200)
        await L.click(".dlrow:has-text('Temperatur eintragen') button"); await L.wait_for_timeout(350)
        check(await L.evaluate("view") == 'th' and 'Temperatur' in await dlg_text(L), "„Öffnen“ beim Formular öffnet gleich das Ausfüllen"); await btn(L, 'Abbrechen')
        # Person
        await L.evaluate("setView('dl')"); await L.select_option('#dlWho', 'pA'); await L.wait_for_timeout(250)
        a = await items(L, 'pA'); check(any(x[1] == 'train:t2' for x in a) and any(x[1] == 'train:t1' for x in a), "Für Anna: beide Schulungen")
        b_ = await items(L, 'pB'); check(not any(x[1] == 'train:t2' for x in b_) and any(x[1] == 'train:t1' for x in b_), "Für Bert: Datenschutz (nur für Anna) fehlt")
        check('für Anna Muster' in await app_text(L), "Lesebestätigung „für Anna Muster“")
        await L.evaluate("dlPerson=''")
        # Mitarbeiter-Sicht
        await T.evaluate("setView('dl')"); await T.wait_for_timeout(250)
        areas = await T.evaluate("dlAreas()"); check(sorted(areas) == ['reads', 'th', 'train'], f"Mitarbeiter: nur Schulungen, Temperatur & Hygiene, Lesebestätigungen {areas}")
        check('Thermometer' not in await app_text(T) and 'Brandschutz' in await app_text(T) and await T.locator("button:has-text('Als PDF')").count() == 0, "Mitarbeiter sehen keine Maßnahmen/Überprüfungen und kein PDF")
        # PDF
        await L.evaluate("setView('dl'); dlPdf()"); await L.wait_for_timeout(400); h = await last_print(L)
        check('Fristen-Übersicht' in h and 'Thermometer tauschen' in h and 'überfällig' in h and 'land' in h, "Fristen als PDF (quer)")
        # Kacheln
        await L.evaluate("cur=''; setView('hb')"); await L.wait_for_timeout(250); tx = await app_text(L)
        check('Fristen' in tx and 'Managementbewertung' in tx and await L.locator('.tiles .tile').count() == 11, "Startseite: Kacheln Fristen und Managementbewertung")

        # ================= ERINNERUNGEN =================
        check(await L.evaluate("rmGet().areas.length") == 11 and await T.evaluate("rmGet().areas.join()") == 'train,th,reads', "Standard: Leitung alle Bereiche, Mitarbeiter nur ihre drei")
        await L.evaluate("setSec='dl'; setView('settings')"); await L.wait_for_timeout(250)
        check(await L.locator('#remindCard').count() == 1 and await L.locator('.rmA').count() == 11, "Einstellungen: Erinnerungs-Karte mit 11 Bereichen (Leitung)")
        await T.evaluate("setView('settings')"); await T.wait_for_timeout(250); check(await T.locator('#remindCard').count() == 1 and await T.locator('.rmA').count() == 3, "Mitarbeiter-PC: Erinnerungs-Karte mit 3 Bereichen")
        # Banner
        await L.evaluate("lsSet('remind', JSON.stringify({on:1, lead:7}))"); await L.evaluate("rmCheck(true)"); await L.wait_for_timeout(300)
        check(await L.locator('#rmBanner').count() == 1 and 'Erinnerung' in await L.inner_text('#rmBanner') and 'überfällig' in await L.inner_text('#rmBanner'), "Hinweis oben im Programm mit überfälligen Punkten")
        check(await L.evaluate("(document.getElementById('rmBanner').compareDocumentPosition(document.getElementById('app')) & 4) > 0"), "Hinweis liegt über dem Inhalt (verdeckt nichts)")
        await L.click('#rmBanner button:has-text("✕")'); await L.wait_for_timeout(150); check(await L.locator('#rmBanner').count() == 0, "Hinweis lässt sich ausblenden")
        await L.evaluate("rmCheck(true)"); await L.wait_for_timeout(200); check(await L.locator('#rmBanner').count() == 0, "Am selben Tag mit demselben Stand keine zweite Erinnerung")
        await L.evaluate("mutate(d => { d.measures.push({id:'m9', title:'Neu fällig', src:'sonst', due:'%s', status:'offen', created:Date.now()}); })" % d(-1)); await L.wait_for_timeout(300)
        await L.evaluate("rmCheck(false)"); await L.wait_for_timeout(300); check(await L.locator('#rmBanner').count() == 1, "Neuer Stand (neue überfällige Maßnahme) → erneute Erinnerung")
        await L.evaluate("mutate(d => { d.measures = d.measures.filter(m => m.id !== 'm9'); })")
        # Vorlauf und Bereiche
        await L.evaluate("lsSet('remind', JSON.stringify({on:1, lead:3, v:3, areas:['train']}))")
        r = await L.evaluate("rmItems().map(i => i.key)"); check(r == ['train:t1'] or sorted(r) == ['train:t1'], f"Vorlauf 3 Tage + nur Schulungen: Brandschutz (in 3 Tagen), nicht Datenschutz {r}")
        await L.evaluate("lsSet('remind', JSON.stringify({on:1, lead:7, v:3, areas:['train'], person:'pB'}))")
        check(await L.evaluate("rmItems().map(i => i.key).join()") == 'train:t1', "Person Bert: nur seine Schulungen")
        await L.evaluate("lsSet('remind', JSON.stringify({on:1, lead:30, v:3, areas:['review']}))"); r = await L.evaluate("rmItems().map(i => i.key).join()"); check(r == 'review:dK1', f"Vorlauf 30 Tage, Bereich Überprüfung: nur das überfällige Kapitel {r}")
        await L.evaluate("lsSet('remind', JSON.stringify({on:1, lead:7, v:3, areas:[]}))"); check(await L.evaluate("rmItems().length") == 0, "Kein Bereich gewählt → keine Erinnerung")
        await L.evaluate("rmBanner(null); rmCheck(true)"); await L.wait_for_timeout(200); check(await L.locator('#rmBanner').count() == 0, "Ohne Punkte kein Hinweis")
        # Einstellungen per Oberfläche
        await L.evaluate("lsSet('remind', null); setSec='dl'; setView('settings')"); await L.wait_for_timeout(250)
        await L.select_option('#rmLead', '14'); await L.wait_for_timeout(250); await L.uncheck('.rmA[value=review]'); await L.wait_for_timeout(250)
        o = json.loads(await L.evaluate("lsGet('remind')")); check(o['lead'] == 14 and 'review' not in o['areas'] and len(o['areas']) == 10 and o['on'] == 1, f"Einstellungen werden je Arbeitsplatz gespeichert {o['lead']}")
        check('Gespeichert' in await flash_txt(L), "Rückmeldung „Gespeichert“")
        # Windows-Benachrichtigung (nachgebaut)
        await L.evaluate("window.__notes = []; window.Notification = class { static get permission(){ return 'granted'; } static requestPermission(){ return Promise.resolve('granted'); } constructor(t, o){ window.__notes.push([t, o]); } }; 0")
        await L.evaluate("lsSet('remind', JSON.stringify({on:0, sys:1, lead:7}))"); await L.evaluate("rmCheck(false)"); await L.wait_for_timeout(400)
        nt = await L.evaluate("window.__notes"); check(len(nt) == 1 and 'Erinnerung' in nt[0][0] and 'Maßnahmen' in nt[0][1]['body'] and await L.locator('#rmBanner').count() == 0, "Nur Windows-Benachrichtigung (ohne Hinweis im Programm)")
        await L.evaluate("rmCheck(false)"); await L.wait_for_timeout(300); check(len(await L.evaluate("window.__notes")) == 1, "Dieselbe Benachrichtigung wird am selben Tag nicht wiederholt")
        await L.evaluate("lsSet('remind', JSON.stringify({on:1, sys:1, lead:7}))"); await L.evaluate("setSec='dl'; setView('settings')"); await L.click('#rmTest'); await L.wait_for_timeout(500)
        check(len(await L.evaluate("window.__notes")) == 2 and await L.locator('#rmBanner').count() == 1, "Test-Erinnerung zeigt Hinweis und Benachrichtigung")
        await L.evaluate("window.Notification = class { static get permission(){ return 'denied'; } }; 0; lsSet('remind', JSON.stringify({on:1, sys:1}))"); await L.evaluate("setSec='dl'; setView('settings')"); await L.wait_for_timeout(250)
        check('blockiert' in await app_text(L), "Blockierte Benachrichtigung: verständlicher Hinweis")
        await L.evaluate("lsSet('remind', JSON.stringify({on:0}))"); await L.evaluate("rmBanner(null)")

        # ================= MANAGEMENTBEWERTUNG =================
        await L.evaluate("""mutate(d => { d.incidents.push({id:'i2', no:'V-9', kind:'beinahe', date:'%s', desc:'B', status:'zu', createdAt:Date.now() - 3*86400000, closedAt:Date.now()});
          d.formRec.push({id:'r1', tpl:'f1', tplTitle:'Temperatur', fields:d.formTpl[0].fields, vals:{a:'9'}, date:'%s', by:'Anna Muster', createdAt:Date.now()}); })""" % (d(-2), d(-2)))
        await L.evaluate("setView('mgmt')"); await L.wait_for_timeout(250)
        check('noch nie durchgeführt' in await app_text(L), "Stand: noch nie durchgeführt")
        await L.click('#mgNew'); await L.wait_for_timeout(500)
        m = (await raw(L))['mgmt']; s = m[0]['snap'] if m else {}
        check(len(m) == 1 and m[0]['status'] == 'entwurf' and m[0]['people'] == 'Chef Beispiel, Anna Muster', "Entwurf angelegt, Teilnehmer aus Einstellungen vorbelegt")
        check(s['people'] == 3 and s['hb']['kap'] == 2 and s['hb']['over'] == 1 and s['ms']['open'] == 2 and s['ms']['over'] == 1 and s['ms']['pending'] == 1, f"Zahlen: Mitarbeiter, Kapitel, Maßnahmen stimmen {s['ms']}")
        check(s['inc']['n'] == 2 and s['inc']['fehler'] == 1 and s['inc']['beinahe'] == 1 and s['inc']['open'] == 1 and s['inc']['avg'] == 3, f"Zahlen: Meldungen {s['inc']}")
        check(s['tr']['n'] == 2 and s['tr']['pct'] == 0 and s['th']['n'] == 1 and s['th']['bad'] == 1 and s['fr']['n'] == 0 and s['reads']['pairs'] == 6 and s['reads']['pct'] == 0, f"Zahlen: Schulungen, Formulare, Lesebestätigungen {s['tr']} {s['th']} {s['reads']}")
        check('Zahlen des Zeitraums' in await dlg_text(L) and 'Managementbewertung' in await L.inner_text('#dlgH'), "Bearbeiten-Fenster öffnet sich mit den Zahlen")
        await btn(L, 'Abbrechen'); check(await L.locator('#mgNew').count() == 0, "Nur ein Entwurf gleichzeitig (Neu-Knopf verschwindet)")
        MG1 = m[0]['id']
        await L.click(f"#mg_{MG1} button:has-text('Abschließen')"); await L.wait_for_timeout(250); check('Bewertung fehlt' in await dlg_text(L), "Ohne Bewertung kein Abschluss"); await btn(L, 'OK')
        await L.click(f"#mg_{MG1} button:has-text('Bearbeiten')"); await L.wait_for_timeout(300)
        await L.fill('#mgD', d(1)); await btn(L, 'Speichern'); check(await dlg_open(L) and 'Zukunft' in await flash_txt(L), "Datum in der Zukunft abgelehnt")
        await L.fill('#mgD', d(0)); await L.fill('#mgW', 'QM-System ist wirksam, Schulungen hinken hinterher.'); await L.fill('#mgA', 'Meldungen schneller bearbeiten.'); await L.fill('#mgE', 'Schulungsplan wird erstellt.'); await L.fill('#mgG', 'Alle Schulungen bis Juni erledigt\nKeine überfälligen Maßnahmen')
        await btn(L, 'Speichern'); await L.wait_for_timeout(400)
        m = (await raw(L))['mgmt'][0]; check(m['wirk'].startswith('QM-System') and m['goals'] == ['Alle Schulungen bis Juni erledigt', 'Keine überfälligen Maßnahmen'], "Bewertung und zwei Ziele gespeichert")
        # Zahlen aktualisieren
        await L.evaluate("mutate(d => { d.measures.push({id:'m8', title:'Zusatz', src:'sonst', due:'%s', status:'offen', created:Date.now()}); })" % d(20)); await L.wait_for_timeout(300)
        await L.click(f"#mg_{MG1} button:has-text('Bearbeiten')"); await L.wait_for_timeout(300); await L.click("button:has-text('Zahlen aktualisieren')"); await L.wait_for_timeout(700)
        m = (await raw(L))['mgmt'][0]; check(m['snap']['ms']['open'] == 3 and m['wirk'].startswith('QM-System') and await dlg_open(L), "Zahlen aktualisiert, Eingaben bleiben erhalten")
        await btn(L, 'Abbrechen')
        # Maßnahme aus der Bewertung
        await L.click(f"#mg_{MG1} button:has-text('Maßnahme')"); await L.wait_for_timeout(300)
        check(await L.input_value('#mS') == 'mgmt' and 'Managementbewertung' in await L.input_value('#mY'), "Maßnahme vorbelegt (Anlass Managementbewertung)")
        await L.fill('#mT', 'Schulungsplan erstellen'); await btn(L, 'Speichern'); await L.wait_for_timeout(400)
        ms = [x for x in (await raw(L))['measures'] if x.get('mgmt') == MG1]; check(len(ms) == 1 and ms[0]['src'] == 'mgmt', "Maßnahme mit Verknüpfung gespeichert")
        check('Schulungsplan erstellen' in await L.inner_text(f"#mg_{MG1}"), "Maßnahme erscheint in der Bewertung")
        await L.evaluate(f"mgmtPdf({json.dumps(MG1)})"); await L.wait_for_timeout(300); h = await last_print(L)
        check('Managementbewertung' in h and 'Eingangsgrößen' in h and 'Schulungsplan erstellen' in h and 'Keine überfälligen Maßnahmen' in h and 'Unterschrift' in h, "Bericht als PDF mit Zahlen, Bewertung, Zielen, Maßnahmen, Unterschriften")
        # Abschließen
        await L.click(f"#mg_{MG1} button:has-text('Abschließen')"); await L.wait_for_timeout(250); check(d(0)[:4] in await dlg_text(L) and 'nächste' in (await dlg_text(L)).lower(), "Abschluss nennt den nächsten Termin"); await btn(L, 'Abschließen'); await L.wait_for_timeout(400)
        m = (await raw(L))['mgmt'][0]; check(m['status'] == 'zu' and m['closedAt'], "Managementbewertung abgeschlossen")
        check(await L.locator(f"#mg_{MG1} button:has-text('Bearbeiten')").count() == 0 and await L.locator('#mgNew').count() == 1, "Abgeschlossen: nicht mehr bearbeitbar, neue möglich")
        nd = await L.evaluate("mgmtNextDue()"); check(nd == (TODAY.replace(year=TODAY.year + 1) if not (TODAY.month == 2 and TODAY.day == 29) else TODAY.replace(year=TODAY.year + 1, day=28)).isoformat(), f"Nächste Bewertung in 12 Monaten ({nd})")
        it = {x[1]: x for x in await items(L)}; check(it['mgmt:next'][3] == 'ok' and it['mgmt:next'][2] > 300, "Fristen: Managementbewertung nicht mehr überfällig")
        # fällig werden lassen, Zyklus ändern
        await L.evaluate("mutate(d => { d.mgmt[0].date = '%s'; })" % d(-400)); await L.wait_for_timeout(300)
        it = {x[1]: x for x in await items(L)}; check(it['mgmt:next'][3] == 'over', "Nach über einem Jahr wieder überfällig (Fristen)")
        await L.evaluate("setView('mgmt')"); await L.select_option('#mgFreq', '24'); await L.wait_for_timeout(300); check(await L.evaluate("mgmtMonths()") == 24 and (await items(L)) and {x[1]: x for x in await items(L)}['mgmt:next'][3] == 'ok', "Rhythmus alle 2 Jahre")
        await L.evaluate("mutate(d => { delete d.settings.mgmtMonths; })")
        # zweite Bewertung übernimmt Ziele
        await L.evaluate("setView('mgmt')"); await L.click('#mgNew'); await L.wait_for_timeout(500)
        m2 = (await raw(L))['mgmt'][1] if len((await raw(L))['mgmt']) > 1 else {}
        pg = m2.get('prevGoals', []); check(len(pg) == 2 and pg[0]['t'] == 'Alle Schulungen bis Juni erledigt' and pg[0]['res'] == '', "Neue Bewertung übernimmt die Ziele der letzten zur Bewertung")
        await L.select_option('#mgR_0', 'teil'); await L.fill('#mgN_0', 'Noch 2 offen'); await L.select_option('#mgR_1', 'ja'); await L.fill('#mgW', 'Besser.'); await btn(L, 'Speichern'); await L.wait_for_timeout(400)
        m2 = (await raw(L))['mgmt'][1]; check(m2['prevGoals'][0]['res'] == 'teil' and m2['prevGoals'][0]['note'] == 'Noch 2 offen' and m2['prevGoals'][1]['res'] == 'ja', "Zielerreichung gespeichert")
        await L.evaluate("setView('mgmt')"); await L.wait_for_timeout(200); check('teilweise erreicht' in await app_text(L), "Zielerreichung in der Karte sichtbar")
        # Rechte
        await L.evaluate(f"mgmtReopen({json.dumps(MG1)})"); await L.wait_for_timeout(300); check((await raw(L))['mgmt'][0]['status'] == 'zu', "Wieder öffnen nicht möglich, solange ein Entwurf offen ist")
        await L.evaluate(f"mgmtDel({json.dumps(m2['id'])})"); await L.wait_for_timeout(250); await btn(L, 'Löschen'); await L.wait_for_timeout(300); check(len((await raw(L))['mgmt']) == 1, "Entwurf gelöscht (Leitung)")
        await L.evaluate(f"mgmtReopen({json.dumps(MG1)})"); await L.wait_for_timeout(300); check((await raw(L))['mgmt'][0]['status'] == 'entwurf', "Abgeschlossene Bewertung wieder geöffnet (Leitung)")
        await L.evaluate(f"mgmtCloseDlg({json.dumps(MG1)})"); await L.wait_for_timeout(250); await btn(L, 'Abschließen'); await L.wait_for_timeout(300)
        await sync(L, T); await T.evaluate(f"mgmtNew(); mgmtDlg({json.dumps(MG1)}); mgmtReopen({json.dumps(MG1)}); mgmtDel({json.dumps(MG1)})"); await T.wait_for_timeout(300)
        check(len((await raw(T))['mgmt']) == 1 and not await dlg_open(T), "Mitarbeiter können nichts an der Managementbewertung ändern")

        # ================= DATEN & EXPORT =================
        await L.evaluate("exportPackage(false)"); await L.wait_for_timeout(2500)
        name, data = await last_download(L); z = zipfile.ZipFile(io.BytesIO(data)); names = z.namelist()
        check(any(n.endswith('Managementbewertung.docx') for n in names), "Amtsapotheker-Paket enthält die Managementbewertung")
        check_docx(z.read([n for n in names if n.endswith('Managementbewertung.docx')][0]), 'Managementbewertung-Nachweis', ['Managementbewertung', 'Keine überfälligen Maßnahmen'])
        r = await raw(L); old = dict(r); old.pop('mgmt')
        bad = dict(r); bad['mgmt'] = [None, 4, {'id': 'x'}, {'id': 'y', 'snap': {'hb': 5, 'aud': 'x'}, 'status': 'komisch', 'goals': 'x'}]
        res = await L.evaluate("(a => [normData(a[0]).mgmt.length, (n => [n.mgmt.length, n.mgmt[0].status, n.mgmt[0].goals, n.mgmt[0].snap.hb, n.mgmt[0].snap.aud])(normData(a[1]))])(%s)" % json.dumps([old, bad]))
        check(res == [0, [1, 'entwurf', [], {}, []]], f"Alte (ohne Feld) und beschädigte Daten werden sicher gelesen {res}")
        # Anzeige
        for pg, nm in ((L, 'Leitung'), (T, 'Mitarbeiter')):
            for v in ['dl', 'settings', 'hilfe'] + (['mgmt'] if pg is L else []):
                await pg.evaluate(f"dlArea=''; setView('{v}')"); await pg.wait_for_timeout(200)
                check('undefined' not in await pg.evaluate("document.getElementById('app').innerHTML") and 'NaN' not in await app_text(pg), f"{nm}: {v} ohne „undefined“/„NaN“")
        await L.evaluate("setView('hilfe')"); await L.wait_for_timeout(200); check(await L.locator('#hl_dl').count() == 1 and await L.locator('#hl_mgmt').count() == 1, "Anleitung: Themen Fristen und Managementbewertung")
        for pg, nm in ((L, 'l'), (T, 't')):
            await pg.evaluate("dlArea=''; setView('dl')"); await pg.wait_for_timeout(200); await pg.screenshot(path=os.path.join(HERE, f'screenshot_s3_{nm}_dl.png'), full_page=True)
        await L.evaluate("lsSet('remind', JSON.stringify({on:1})); rmBanner(null); setSec='dl'; setView('settings')"); await L.evaluate("rmTest()"); await L.wait_for_timeout(300); await L.screenshot(path=os.path.join(HERE, 'screenshot_s3_l_settings.png'), full_page=True)
        await L.evaluate("setView('mgmt')"); await L.wait_for_timeout(200); await L.screenshot(path=os.path.join(HERE, 'screenshot_s3_l_mgmt.png'), full_page=True)
        check(not errs, f"Keine JavaScript-Fehler {errs}")
        await b.close()
    print('\nERGEBNIS: ' + ('FEHLER gefunden' if check.failed else 'alles OK'))

if __name__ == '__main__':
    asyncio.run(main())
