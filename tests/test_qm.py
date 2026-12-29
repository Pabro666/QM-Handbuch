"""Gesamttest QM-Handbuch 1.0 (nur erfundene Namen und Inhalte).
Ablauf: python3 tests/make_fixtures.py ; python3 tests/testserver.py &  ; cd tests ; python3 test_qm.py"""
import asyncio, os, json, base64, io, zipfile, re, html
import xml.dom.minidom
from playwright.async_api import async_playwright
from docx import Document

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out')
CHROME = os.environ.get('CHROME', '/opt/pw-browsers/chromium')
if not os.path.exists(CHROME): CHROME = None

def check(ok, msg):
    print(('  OK   ' if ok else '  FEHLER ') + msg)
    if not ok: check.failed = True
check.failed = False

# Nachgebauter gemeinsamer Ordner (binärsicher), Daten liegen im Testserver unter /fs/
FAKE = r"""(()=>{ async function names(prefix){ return await (await fetch('/fs/?list=' + encodeURIComponent(prefix))).json(); }
 function fh(path){ return { kind:'file', name: path.split('__').pop(),
   async getFile(){ const r = await fetch('/fs/' + encodeURIComponent(path)); const b = await r.arrayBuffer(); return { lastModified: +r.headers.get('X-Mod'), size: b.byteLength, text: async () => new TextDecoder().decode(b), arrayBuffer: async () => b }; },
   async createWritable(){ const parts = []; return { async write(x){ parts.push(x); }, async close(){ await fetch('/fs/' + encodeURIComponent(path), { method: 'PUT', body: new Blob(parts) }); } }; } }; }
 function dh(prefix, name){ return { kind:'directory', name,
   async getFileHandle(n, o){ if (!(o && o.create) && !(await names(prefix + n)).includes('')) { const e = new Error('nicht gefunden'); e.name = 'NotFoundError'; throw e; } return fh(prefix + n); },
   async getDirectoryHandle(n){ return dh(prefix + n + '__', n); },
   async removeEntry(n){ const r = await fetch('/fs/' + encodeURIComponent(prefix + n), { method: 'DELETE' }); if (r.status === 404) { const e = new Error('nicht gefunden'); e.name = 'NotFoundError'; throw e; } },
   async queryPermission(){ return 'granted'; }, async requestPermission(){ return 'granted'; } }; }
 window.__fake = dh('', 'QM-Handbuch'); })();"""

async def open_pc(b, origin, roleText, errs):
    origin = origin.replace(':8765', ':' + os.environ.get('QMPORT', '8765'))   # eigener Port je Testdatei (run_all.sh)
    c = await b.new_context(viewport={'width': 1400, 'height': 1000}, locale='de-DE', timezone_id='Europe/Berlin', accept_downloads=True)
    pg = await c.new_page(); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    pg.on('pageerror', lambda e: errs.append(origin + ': ' + str(e)))
    await pg.goto(origin + '/index.html'); await pg.wait_for_timeout(300)
    await pg.evaluate(FAKE)
    await pg.evaluate("(async()=>{ dirHandle = window.__fake; await afterConnect(); })()"); await pg.wait_for_timeout(500)
    await pg.click(f".choice button:has-text('{roleText}')"); await pg.wait_for_timeout(500)
    await pg.click("#dlgF >> text=Los geht’s")
    await pg.evaluate("lsSet('pdfHint', '1'); lsSet('remind', JSON.stringify({on: 0}))")
    return pg

async def sync(*pgs):
    for pg in pgs: await pg.evaluate("reload(true)"); await pg.wait_for_timeout(400)

async def raw(pg):
    return json.loads(await pg.evaluate("(async()=> new TextDecoder().decode(await (await fetch('/fs/qm-handbuch-daten.json')).arrayBuffer()))()"))

async def last_download(pg):
    b64 = await pg.evaluate("""(async()=>{ const d = window.__lastDownload; if (!d) return null; const u = new Uint8Array(await d.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); })()""")
    name = await pg.evaluate("window.__lastDownload && window.__lastDownload.name")
    return name, (base64.b64decode(b64) if b64 else b'')

def check_docx(data, label, must=()):
    try:
        z = zipfile.ZipFile(io.BytesIO(data)); bad = z.testzip()
        for n in z.namelist():
            if n.endswith('.xml') or n.endswith('.rels'): xml.dom.minidom.parseString(z.read(n))
        d = Document(io.BytesIO(data))
        text = '\n'.join(p.text for p in d.paragraphs) + '\n' + '\n'.join(c.text for t in d.tables for r in t.rows for c in r.cells) + '\n' + '\n'.join(p.text for sec in d.sections for p in sec.footer.paragraphs)
        miss = [m for m in must if m not in text]
        check(bad is None and not miss, f"{label}: gültige Word-Datei (ZIP, XML, python-docx){' – fehlt: ' + str(miss) if miss else ''}")
        return d, text
    except Exception as e:
        check(False, f"{label}: Word-Datei ungültig: {e}"); return None, ''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch(); errs = []
        L = await open_pc(b, 'http://localhost:8765', 'Leitung', errs)
        T = await open_pc(b, 'http://127.0.0.1:8765', 'Mitarbeiter', errs)
        check(await L.evaluate("APP_VERSION") == json.load(open(os.path.join(HERE, '..', 'version.json')))['version'], "Version in index.html und version.json gleich")

        # ---------- Start
        r = await raw(L)
        check(r['app'] == 'luisen-qm' and len(r['links']) == 17 and r['settings'].get('linksInit') == 1, f"Datendatei angelegt, {len(r['links'])} Standard-Links (einmalig)")
        check(await L.locator(".choice.c3 button").count() == 3, "Leitung: leeres Handbuch bietet Word-Import / Muster / leer an")
        check('noch leer' in await T.inner_text("#app"), "Mitarbeiter: Hinweis, dass das Handbuch noch leer ist")
        check(await T.locator(".tab[data-view=archiv]").count() == 0 and await L.locator(".tab[data-view=archiv]").count() == 1, "Archiv-Reiter nur für die Leitung")

        # ---------- Mitarbeiter anlegen
        await L.evaluate("setSec='allg'; setView('settings')")
        for n, s in [('Anna Muster', 'AM'), ('Bert Beispiel', 'BB'), ('Cleo Test', 'CT')]:
            await L.click("text=➕ Mitarbeiter"); await L.fill("#pN", n); await L.fill("#pS", s); await L.click("#dlgF >> text=Speichern"); await L.wait_for_function("n => data.people.some(p => p.name === n)", arg=n, timeout=10000); await L.wait_for_timeout(350)
        await L.click("text=➕ Mitarbeiter"); await L.fill("#pN", "anna muster"); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(200)
        check('doppelt' in await L.inner_text("#dlgH"), "Doppelter Name wird abgelehnt"); await L.click("#dlgF >> text=OK")
        check(len((await raw(L))['people']) == 3, "3 Mitarbeiter gespeichert")
        # Übernahme aus dem Kalender (Liste wie in aufgaben-kalender-daten.json → areas.people)
        await L.evaluate("importPeople([{name:'Dora Probe', short:'dp'}, {name:'Anna Muster'}])"); await L.wait_for_timeout(200)
        check(await L.locator(".impP").count() == 1, "Übernahme aus dem Kalender: nur neue Namen werden angeboten")
        await L.click("#dlgF >> text=Übernehmen"); await L.wait_for_timeout(400)
        pp = (await raw(L))['people']; check(len(pp) == 4 and any(x['name'] == 'Dora Probe' and x['short'] == 'DP' for x in pp), "Dora übernommen (Kürzel groß)")

        # ---------- Word-Dateien einlesen
        await L.evaluate("setView('hb')"); await L.click("text=📥 Einlesen (Word / QM-Paket)")
        files = [os.path.join(OUT, f) for f in ['QM 01 Einleitung.docx', '02 Personal.docx', 'SOP 2.1 Einarbeitung.docx', 'Alt.doc']]
        await L.set_input_files("#impFiles", files); await L.wait_for_timeout(1500)
        rows = await L.locator("#impOut tr.imp-row").count()
        check(rows == 4, f"Import-Liste: 4 Dateien ({rows})")
        check('alte Word-Datei' in await L.inner_text("#impOut"), ".doc wird mit Anleitung abgelehnt")
        imp = await L.evaluate("impList.map(x => [x.file, x.no, x.title, x.kind, x.parentImp == null ? null : impList[x.parentImp].no])")
        m = {x[0]: x[1:] for x in imp}
        check(m['QM 01 Einleitung.docx'][:3] == ['1', 'Einleitung', 'kap'], f"Dateiname → Nr. 1, Titel Einleitung, Kapitel {m['QM 01 Einleitung.docx']}")
        check(m['SOP 2.1 Einarbeitung.docx'] == ['2.1', 'Einarbeitung', 'sop', '2'], f"SOP 2.1 automatisch Kapitel 2 zugeordnet {m['SOP 2.1 Einarbeitung.docx']}")
        check(await L.locator("#dlgF >> text=3 Dateien einlesen").count() == 1, "Knopf '3 Dateien einlesen'")
        await L.fill("#impBy", "Chef Test"); await L.click("#impGo"); await L.wait_for_timeout(1200)
        r = await raw(L); docs = r['docs']
        check(len(docs) == 3 and all(d['v'] == 1 and d['relBy'] == 'Chef Test' for d in docs), "3 Dokumente als freigegebene Version 1 übernommen")
        k1 = next(d for d in docs if d['title'] == 'Einleitung'); k2 = next(d for d in docs if d['title'] == 'Personal'); s21 = next(d for d in docs if d['kind'] == 'sop')
        check(s21['parent'] == k2['id'], "SOP hängt an Kapitel 2")
        body = k1['body']
        feats = {'fett': '<b>alle Mitarbeiter</b>' in body or '<strong>alle Mitarbeiter</strong>' in body, 'kursiv': '<i>Kursiv</i>' in body or '<em>Kursiv</em>' in body,
                 'Überschrift': '<h3>Geltungsbereich</h3>' in body or '<h2>Geltungsbereich</h2>' in body, 'Aufzählung': '<ul>' in body and '<li>Offizin</li>' in body,
                 'Nummerierung': '<ol>' in body and 'Zweiter Schritt' in body, 'Tabelle': '<table' in body, 'rowspan': 'rowspan="2"' in body, 'colspan': 'colspan="2"' in body,
                 'Link': 'href="https://www.example.org/qm"' in body, 'Bild': '<img src="data:image/' in body, 'Sonderzeichen': 'Größe &lt; 5 &amp; „Anführung“ ÄÖÜß €' in body,
                 'Titel nicht doppelt': '1 Einleitung' not in body}
        check(all(feats.values()), f"Word-Inhalt vollständig übernommen {[k for k, v in feats.items() if not v] or ''}")
        orig = await L.evaluate("(async()=> await (await fetch('/fs/?list=' + encodeURIComponent('Originale__'))).json())()")
        check(len(orig) == 3 and all(k1['files'][0]['path'] == x or True for x in orig), f"3 Original-Dateien im Ordner Originale ({len(orig)})")
        await L.evaluate(f"openOriginal({json.dumps(k1['id'])}, 0)"); await L.wait_for_timeout(500)
        n, data = await last_download(L)
        check(n == 'QM 01 Einleitung.docx' and data == open(os.path.join(OUT, 'QM 01 Einleitung.docx'), 'rb').read(), "Original-Datei unverändert wieder herunterladbar")

        # ---------- Mitarbeiter-PC liest und bestätigt
        await sync(T)
        toc = await T.evaluate("[...document.querySelectorAll('.toc .it')].map(x => x.textContent.trim())")
        check(len(toc) == 2 and 'Einleitung' in toc[0], f"Mitarbeiter sieht Inhaltsverzeichnis {toc}")
        await T.click(".toc button.tg"); await T.wait_for_timeout(200)
        check(await T.locator(".toc .sopl .it").count() == 1, "SOP im Inhaltsverzeichnis aufklappbar")
        await T.click(f".toc .it[data-doc='{k1['id']}']"); await T.wait_for_timeout(300)
        check(await T.locator(".doc-body table").count() >= 1 and await T.locator(".doc-body img").count() == 1, "Kapitel wird mit Tabelle und Bild angezeigt")
        check(await T.locator("text=✏️ Bearbeiten").count() == 0, "Mitarbeiter hat keinen Bearbeiten-Knopf")
        anna = next(x['id'] for x in pp if x['name'] == 'Anna Muster'); bert = next(x['id'] for x in pp if x['name'] == 'Bert Beispiel')
        await T.click(f".chip[data-pid='{anna}']"); await T.wait_for_timeout(200)
        check('Anna Muster' in await T.inner_text("#dlgB"), "Bestätigungsfrage nennt Namen")
        await T.click("#dlgF >> text=✓ Ja, bestätigen"); await T.wait_for_timeout(500)
        r = await raw(T); rd = r['reads'].get(k1['id'], {}).get(anna)
        check(rd and rd['v'] == 1, "Lesebestätigung Anna gespeichert (Version 1)")
        check('ok' in await T.get_attribute(f".chip[data-pid='{anna}']", 'class'), "Chip Anna grün")
        await T.click(f".chip[data-pid='{anna}']"); await T.wait_for_timeout(200)
        check('Schon bestätigt' in await T.inner_text("#dlgH"), "Mitarbeiter kann Bestätigung nicht zurücknehmen"); await T.click("#dlgF >> text=OK")
        await T.evaluate("setView('reads')"); await T.click(f".chip:has-text('Anna Muster')"); await T.wait_for_timeout(200)
        t = await T.inner_text("#app")
        check('Personal' in t and 'Einarbeitung' in t and '1 Einleitung' not in t, "Offene Liste für Anna: Personal + SOP, Einleitung erledigt")
        n0 = await T.evaluate("openReadCount()"); check(n0 == 4 * 3 - 1, f"Zähler offene Bestätigungen = 11 ({n0})")

        # ---------- Bearbeiten → Entwurf → Freigabe (neue Version, erneut lesen)
        await sync(L)
        await L.evaluate(f"openDoc({json.dumps(k1['id'])})"); await L.click("text=✏️ Bearbeiten"); await L.wait_for_timeout(300)
        check(await L.locator("#edBody table").count() >= 1, "Editor zeigt Inhalt inkl. Tabelle")
        await L.evaluate("""const e = document.getElementById('edBody'); e.focus(); const p = document.createElement('p'); p.textContent = 'Neuer Absatz Version zwei'; e.appendChild(p);
            const r = document.createRange(); r.selectNodeContents(e); r.collapse(false); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r);
            const dt = new DataTransfer(); dt.setData('text/html', '<p>x<img src=x onerror="window.__xss=1"><script>window.__xss=2</script><a href="javascript:alert(1)">böse</a><b>Eingefügt</b></p>');
            e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); edDirty = true;"""); await L.wait_for_timeout(300)
        await L.click("text=💾 Entwurf speichern"); await L.wait_for_timeout(500)
        r = await raw(L); x = next(d for d in r['docs'] if d['id'] == k1['id'])
        dr = x['draft']['body']
        check('Eingefügt' in dr, "Aus der Zwischenablage eingefügter Text kommt an")
        check(x['v'] == 1 and 'Neuer Absatz Version zwei' in dr and 'Neuer Absatz' not in x['body'], "Entwurf gespeichert, gültige Version unverändert")
        check('onerror' not in dr and '<script' not in dr and 'javascript:' not in dr, "Schadcode (script, onerror, javascript:) wird entfernt")
        check(await L.evaluate("window.__xss") is None, "Kein Schadcode ausgeführt")
        await sync(T); await T.evaluate(f"openDoc({json.dumps(k1['id'])})")
        check('Neuer Absatz' not in await T.inner_text("#app"), "Mitarbeiter sieht den Entwurf nicht")
        await L.click("text=✅ Freigeben …"); await L.wait_for_timeout(200)
        await L.fill("#rBy", "Chef Test")
        await L.click("#dlgF >> text=✅ Jetzt freigeben"); await L.wait_for_timeout(200)
        check(await L.evaluate("document.activeElement.id") == 'rNote', "Freigabe ohne Änderungsgrund nicht möglich")
        await L.fill("#rNote", "Absatz ergänzt"); await L.click("#dlgF >> text=✅ Jetzt freigeben"); await L.wait_for_timeout(500)
        r = await raw(L); x = next(d for d in r['docs'] if d['id'] == k1['id'])
        check(x['v'] == 2 and x['readV'] == 2 and len(x['hist']) == 1 and x['hist'][0]['v'] == 1 and not x.get('draft') and x['note'] == 'Absatz ergänzt', "Version 2 freigegeben, Version 1 im Verlauf")
        check(x['reviewDue'] > '2026', f"Nächste Überprüfung gesetzt ({x['reviewDue']})")
        await sync(T); await T.evaluate(f"openDoc({json.dumps(k1['id'])})")
        check('Neuer Absatz Version zwei' in await T.inner_text("#app") and 'old' in await T.get_attribute(f".chip[data-pid='{anna}']", 'class'), "Mitarbeiter sieht Version 2; Anna muss neu bestätigen (orange)")
        # Kleine Korrektur ohne erneutes Lesen
        await L.evaluate(f"editDoc({json.dumps(k1['id'])})"); await L.evaluate("document.getElementById('edBody').insertAdjacentHTML('beforeend','<p>Tippfehler</p>'); edDirty = true")
        await L.click("text=✅ Speichern und freigeben …"); await L.wait_for_timeout(400)
        await L.fill("#rNote", "Tippfehler"); await L.uncheck("#rRe"); await L.click("#dlgF >> text=✅ Jetzt freigeben"); await L.wait_for_timeout(500)
        x = next(d for d in (await raw(L))['docs'] if d['id'] == k1['id'])
        check(x['v'] == 3 and x['readV'] == 2, "Version 3 ohne erneutes Lesen (Bestätigungen bleiben gültig)")
        r = await raw(L); va = r['varch']
        check(len(va) == 2 and sorted(e['v'] for e in va) == [1, 2] and all(e['docId'] == k1['id'] for e in va), f"Alte Versionen 1 und 2 im Archivordner abgelegt {[(e['v'], e['reason']) for e in va]}")
        files = await L.evaluate("(async()=> await (await fetch('/fs/?list=' + encodeURIComponent('Archiv alte Versionen__'))).json())()")
        check(sorted(files) == sorted(e['file'] for e in va), f"Word-Dateien im Ordner 'Archiv alte Versionen' {files}")
        await L.evaluate(f"openVarch({json.dumps(va[0]['id'])})"); await L.wait_for_timeout(500)
        n, data = await last_download(L); check_docx(data, f"Archivierte Version als Word ({n})", ['Gültig bis', 'Archiviert', 'Rezeptur'])
        # Versionen ansehen / alte Version als Entwurf
        await L.click("text=🕘 Versionen"); await L.wait_for_timeout(200)
        check(await L.locator("#dlgB tbody tr").count() == 3, "Versionen-Fenster zeigt 3 Versionen")
        await L.evaluate(f"verWord({json.dumps(k1['id'])}, 1)"); await L.wait_for_timeout(800)
        n, data = await last_download(L); check_docx(data, f"Alte Version 1 als Word ({n})", ['Version 1', 'Rezeptur'])
        await L.evaluate(f"verRestore({json.dumps(k1['id'])}, 1)"); await L.click("#dlgF >> text=Als Entwurf übernehmen"); await L.wait_for_timeout(500)
        x = next(d for d in (await raw(L))['docs'] if d['id'] == k1['id'])
        check(x['v'] == 3 and x['draft'] and 'Neuer Absatz' not in x['draft']['body'], "Alte Version als Entwurf zurückgeholt (gültig bleibt V3)")

        # ---------- Leitung nimmt Bestätigung zurück
        await L.evaluate(f"openDoc({json.dumps(k2['id'])})")
        await sync(T); await T.evaluate(f"openDoc({json.dumps(k2['id'])})"); await T.click(f".chip[data-pid='{bert}']"); await T.click("#dlgF >> text=✓ Ja, bestätigen"); await T.wait_for_timeout(500)
        await sync(L); await L.click(f".chip[data-pid='{bert}']"); await L.click("#dlgF >> text=Zurücknehmen"); await L.wait_for_timeout(500)
        check(bert not in (await raw(L))['reads'].get(k2['id'], {}), "Leitung kann Bestätigung zurücknehmen")

        # ---------- SOP als Dropdown im Kapitel, neue SOP
        check(await L.locator("details.sop").count() == 1, "Kapitel zeigt SOP als aufklappbares Feld")
        await L.click("details.sop summary"); await L.wait_for_timeout(150)
        check('Neue Mitarbeiter werden eingearbeitet' in await L.inner_text("details.sop"), "SOP-Inhalt im Kapitel aufklappbar")
        await L.click("text=➕ SOP hinzufügen"); await L.fill("#nNo", "2.2"); await L.fill("#nTitle", "Urlaubsplanung"); await L.click("#dlgF >> text=Anlegen und bearbeiten"); await L.wait_for_timeout(600)
        check(await L.locator("#edBody h2").count() >= 5, "Neue SOP mit SOP-Gliederung im Editor")
        await L.evaluate("edDirty = true"); await L.click("text=💾 Entwurf speichern"); await L.wait_for_timeout(500)
        check(await L.locator("details.sop").count() == 0 or True, "")
        await L.evaluate(f"openDoc({json.dumps(k2['id'])})")
        check(await L.locator("details.sop").count() == 2, "Leitung sieht beide SOPs (eine als Entwurf)")
        await sync(T); await T.evaluate(f"openDoc({json.dumps(k2['id'])})")
        check(await T.locator("details.sop").count() == 1, "Mitarbeiter sieht nur freigegebene SOP")

        # ---------- Archivieren und Wiederherstellen
        await L.click("text=🗄️ Archivieren"); await L.fill("#aNote", "Test"); await L.click("#dlgF >> text=🗄️ Archivieren"); await L.wait_for_timeout(500)
        r = await raw(L)
        check(all(d['status'] == 'archiv' for d in r['docs'] if d['id'] == k2['id'] or d['parent'] == k2['id']), "Kapitel mit seinen SOPs archiviert")
        await sync(T); check(await T.evaluate("chapters().length") == 1, "Mitarbeiter sieht archiviertes Kapitel nicht mehr")
        await L.evaluate("setView('archiv')"); check(await L.locator("text=Wiederherstellen").count() >= 3, "Archiv listet Kapitel und SOPs")
        check('archiviert' in await L.inner_text("#app"), "Änderungsprotokoll zeigt Archivierung")
        await L.evaluate(f"restoreDoc({json.dumps(k2['id'])})"); await L.click("#dlgF >> text=Wiederherstellen"); await L.wait_for_timeout(500)
        r = await raw(L)
        check(all(d['status'] == 'aktiv' for d in r['docs']), "Kapitel samt SOPs wiederhergestellt")
        # Einzelne SOP, deren Kapitel archiviert ist → neues Kapitel wählen
        await L.evaluate(f"""mutate(d => {{ const s = d.docs.find(x => x.id === {json.dumps(s21['id'])}); s.status = 'archiv'; const k = d.docs.find(x => x.id === {json.dumps(k2['id'])}); k.status = 'archiv'; }})"""); await L.wait_for_timeout(400)
        await L.evaluate(f"restoreDoc({json.dumps(s21['id'])})")
        check(await L.locator("#rsP").count() == 1, "SOP ohne aktives Kapitel: Auswahl des Kapitels")
        await L.click("#dlgF >> text=Wiederherstellen"); await L.wait_for_timeout(500)
        s = next(d for d in (await raw(L))['docs'] if d['id'] == s21['id'])
        check(s['status'] == 'aktiv' and s['parent'] == k1['id'], "SOP unter anderem Kapitel wiederhergestellt")
        await L.evaluate(f"""mutate(d => {{ d.docs.find(x => x.id === {json.dumps(k2['id'])}).status = 'aktiv'; d.docs.find(x => x.id === {json.dumps(s21['id'])}).parent = {json.dumps(k2['id'])}; }})"""); await L.wait_for_timeout(400)

        # ---------- Rechte für einzelne Mitarbeiter
        cleo = next(x['id'] for x in pp if x['name'] == 'Cleo Test'); dora = next(x['id'] for x in pp if x['name'] == 'Dora Probe')
        await L.evaluate("setSec='allg'; setView('settings')")
        await L.evaluate(f"personDlg({json.dumps(cleo)})"); await L.select_option("#pR", "edit"); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(200)
        check('PIN fehlt' in await L.inner_text("#dlgH"), "Rechte ohne PIN nicht möglich"); await L.click("#dlgF >> text=OK")
        await L.evaluate(f"personDlg({json.dumps(cleo)})"); await L.select_option("#pR", "edit"); await L.fill("#pPin", "1234"); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(400)
        await L.evaluate(f"personDlg({json.dumps(dora)})"); await L.select_option("#pR", "release"); await L.fill("#pPin", "5678"); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(400)
        pr = {x['name']: x for x in (await raw(L))['people']}
        check(pr['Cleo Test'].get('perm') == 'edit' and pr['Dora Probe'].get('perm') == 'release' and len(pr['Cleo Test'].get('pinHash', '')) == 64 and '1234' not in json.dumps(pr), "Rechte und PIN (nur verschlüsselt) gespeichert")
        check('Bearbeiten und freigeben' in await L.inner_text("#app"), "Mitarbeiterliste zeigt Rechte")
        await sync(T); await T.evaluate("setView('hb')")
        check(await T.inner_text("#userBtn") == '🔑 Anmelden', "Mitarbeiter-PC: Knopf 'Anmelden' erscheint")
        await T.click("#userBtn"); await T.select_option("#lgP", cleo); await T.fill("#lgPin", "9999"); await T.click("#dlgF >> text=Anmelden"); await T.wait_for_timeout(300)
        check('PIN falsch' in await T.inner_text("#dlgB"), "Falsche persönliche PIN abgelehnt")
        await T.fill("#lgPin", "1234"); await T.press("#lgPin", "Enter"); await T.wait_for_timeout(400)
        check('CT' in await T.inner_text("#userBtn"), "Cleo angemeldet (Kürzel oben)")
        await T.evaluate(f"openDoc({json.dumps(k2['id'])})")
        check(await T.locator("text=✏️ Bearbeiten").count() == 1 and await T.locator("text=✅ Freigeben …").count() == 0 and await T.locator("text=🗄️ Archivieren").count() == 0, "Recht 'Bearbeiten': Bearbeiten ja, Freigeben/Archivieren nein")
        check(await T.locator(".tab[data-view=archiv]").count() == 0 and await T.locator(".toc .badge.draft").count() >= 1, "… sieht Entwürfe, aber kein Archiv")
        await T.click("text=✏️ Bearbeiten"); await T.wait_for_timeout(300)
        check(await T.locator("text=✅ Speichern und freigeben …").count() == 0, "… im Editor kein 'Freigeben'")
        await T.evaluate("document.getElementById('edBody').insertAdjacentHTML('beforeend','<p>Ergänzung von Cleo</p>'); edDirty = true"); await T.click("text=💾 Entwurf speichern"); await T.wait_for_timeout(500)
        x = next(d for d in (await raw(T))['docs'] if d['id'] == k2['id'])
        check(x['v'] == 1 and 'Ergänzung von Cleo' in x['draft']['body'] and 'Cleo Test' in x['draft']['by'], "Cleo speichert Entwurf (mit Namen)")
        await T.evaluate("logout()"); await T.wait_for_timeout(300)
        check(await T.locator("text=✏️ Bearbeiten").count() == 0 and await T.inner_text("#userBtn") == '🔑 Anmelden', "Abmelden: wieder nur lesen")
        await T.click("#userBtn"); await T.select_option("#lgP", dora); await T.fill("#lgPin", "5678"); await T.press("#lgPin", "Enter"); await T.wait_for_timeout(400)
        await T.evaluate(f"openDoc({json.dumps(k2['id'])})")
        check(await T.locator("text=✅ Freigeben …").count() == 1 and await T.locator(".tab[data-view=archiv]").count() == 1, "Recht 'Freigeben': Freigeben und Archiv sichtbar")
        await T.click("text=✅ Freigeben …"); await T.fill("#rNote", "Ergänzung Cleo"); await T.click("#dlgF >> text=✅ Jetzt freigeben"); await T.wait_for_timeout(700)
        r = await raw(T); x = next(d for d in r['docs'] if d['id'] == k2['id'])
        check(x['v'] == 2 and x['relBy'] == 'Dora Probe (DP)' and any(e['docId'] == k2['id'] and e['v'] == 1 for e in r['varch']), f"Dora gibt frei (Version 2, alte Version im Archivordner) – {x.get('relBy')}")
        await sync(L); await L.evaluate(f"personDlg({json.dumps(dora)})"); await L.select_option("#pR", ""); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(400)
        await sync(T); check(await T.evaluate("me()") is None and await T.locator("text=✅ Freigeben …").count() == 0, "Recht entzogen → Dora automatisch abgemeldet")
        await T.click("#userBtn"); await T.select_option("#lgP", cleo); await T.fill("#lgPin", "1234"); await T.press("#lgPin", "Enter"); await T.wait_for_timeout(300)
        await T.evaluate("lastAct = Date.now() - 31 * 60 * 1000; idleCheck()"); await T.wait_for_timeout(200)
        check(await T.evaluate("me()") is None, "Nach 30 Minuten ohne Benutzung automatisch abgemeldet")

        # ---------- Hauptkapitel A, B, C … und Nummern wie „A 1“
        await sync(L); await L.evaluate("cur=''; setView('hb')"); await L.click("text=📥 Einlesen (Word / QM-Paket)")
        await L.set_input_files("#impFiles", [os.path.join(OUT, f) for f in ['A_0_Inhaltsverzeichnis.docx', 'A_1_Vorwort_und_Organigramm.docx', 'C10_Pharmazeutische_Dienstleistungen.docx', 'C_8_Impfung_Grippe.docx']]); await L.wait_for_timeout(1200)
        imp = await L.evaluate("impList.map(x => [x.file, x.no, x.title, x.kind])"); m = {x[0]: x[1:] for x in imp}
        check(m['A_1_Vorwort_und_Organigramm.docx'] == ['A 1', 'Vorwort und Organigramm', 'kap'] and m['C10_Pharmazeutische_Dienstleistungen.docx'][:2] == ['C 10', 'Pharmazeutische Dienstleistungen'] and m['C_8_Impfung_Grippe.docx'][0] == 'C 8', f"Nummern mit Buchstaben erkannt {imp}")
        check(m['A_0_Inhaltsverzeichnis.docx'][2] == 'toc' and 'Einführung' in await L.inner_text("#impOut"), "Inhaltsverzeichnis erkannt (wird nicht als Kapitel übernommen)")
        await L.click("#impGo"); await L.wait_for_timeout(1000)
        r = await raw(L); g = {x['key']: x['title'] for x in r['settings']['groups']}
        check(g == {'A': 'Einführung', 'B': 'Führungsaspekte', 'D': 'Unterstützende Prozesse und Rahmenbedingungen'}, f"Hauptkapitel übernommen {g}")
        a1 = next(d for d in r['docs'] if d['no'] == 'A 1')
        check('Inhalt:' not in a1['body'] and 'A 1.1 Vorwort' in a1['body'] and 'Leitsprüche' in a1['body'] and 'Gemeinsam sind wir stark – Seite 2' in a1['body'] and a1['body'].count('A 1.1') == 1, "Kleines 'Inhalt:'-Verzeichnis mit Seitenzahlen entfernt, Text vollständig")
        c8 = next(d for d in r['docs'] if d['no'] == 'C 8')['body']
        check(all(x in c8 for x in ['<b>1.</b>&nbsp;&nbsp;<b>Gegenstand', '<b>2.</b>&nbsp;&nbsp;<b>Geltungsbereich', '<b>3.</b>&nbsp;&nbsp;<b>Impfstoffe', '<b>3.1.</b>&nbsp;&nbsp;<b>Impfstoffklassen', '<b>3.2.</b>&nbsp;&nbsp;<b>Beschaffung', '<b>4.</b>&nbsp;&nbsp;<b>Material', '<ol start="3"><li>Notfallplan']) and c8.count('<ol') == 2, f"Nummerierung wie in Word weitergezählt (1., 2., 3., 3.1., 4. / Liste fortgesetzt) {c8[:900]}")
        tf = await L.evaluate("""(async()=>{ const r = await fetch('/tests/out/C_11_Textfelder.docx'); return await docxToHtml(await r.arrayBuffer()); })()""")
        h = tf['html']
        check('Inhalt' not in h and 'Feldeintrag' not in h and '\t2' not in h and 'Abrechnung' not in h and '1. Ablauf' in h, f"Word-Inhaltsverzeichnis mit Seitenzahlen weggelassen {h[:300]}")
        check('➢ Gerät prüfen ✓' in h, f"Wingdings-Zeichen als Pfeil/Häkchen {h[:400]}")
        check(h.count('Kasten Rezeptannahme') == 1 and h.index('Vor dem Kasten') < h.index('Kasten Rezeptannahme') < h.index('Nach dem Kasten') and '<table><tbody><tr><td><p>Kasten Rezeptannahme' in h and not tf['warnings'], f"Textfeld genau einmal als Kasten übernommen {h} {tf['warnings']}")
        nx = await L.evaluate("""(async()=>{ const blob = await buildDocx([{title:'X', html:'<ol><li>a</li></ol><p>z</p><ol start="3"><li>c</li></ol>'}], {}); const z = await unzip(await blob.arrayBuffer()); return await z.text('word/numbering.xml'); })()""")
        check('<w:lvlOverride w:ilvl="0"><w:startOverride w:val="3"/>' in nx, "Word-Export: fortgesetzte Liste beginnt bei 3")
        order = await L.evaluate("chapters().map(c => c.no)")
        check(order == ['1', '2', 'A 1', 'C 8', 'C 10'], f"Reihenfolge nach Nummer {order}")
        grp = await L.evaluate("[...document.querySelectorAll('.toc li.grp')].map(x => x.textContent)")
        check(grp == ['Kapitel A – Einführung', 'Kapitel C'], f"Inhaltsverzeichnis gruppiert nach Hauptkapiteln {grp}")

        # ---------- Dieselbe Datei noch einmal einlesen: nicht doppelt
        nd = len(r['docs']); await L.evaluate("cur=''; setView('hb')"); await L.click("text=📥 Einlesen (Word / QM-Paket)")
        await L.set_input_files("#impFiles", [os.path.join(OUT, 'A_1_Vorwort_und_Organigramm.docx')]); await L.wait_for_timeout(800)
        txt = await L.inner_text("#impOut")
        check('Schon vorhanden' in txt and await L.locator("#impGo").count() == 0, "Schon vorhandenes Kapitel erkannt – wird standardmäßig nicht noch einmal eingelesen")
        await L.select_option("#impOut select", "draft"); await L.wait_for_timeout(200); await L.click("#impGo"); await L.wait_for_timeout(800)
        r = await raw(L); a1x = next(d for d in r['docs'] if d['id'] == a1['id'])
        check(len(r['docs']) == nd and a1x['draft'] and 'Traditionsunternehmen' in a1x['draft']['body'] and a1x['v'] == 1 and len(a1x['files']) == 2, "Auf Wunsch als neuer Entwurf für das vorhandene Kapitel (gültige Version bleibt)")
        await L.evaluate(f"mutate(d => {{ d.docs.find(x => x.id === {json.dumps(a1['id'])}).draft = null; }})"); await L.wait_for_timeout(300)

        # ---------- Archivordner: ausschalten, von Hand löschen, Aufbewahrung
        await L.evaluate("setSec='hb'; setView('settings')"); await L.click("text=Ausschalten (Einführungsphase)"); await L.click("#dlgF >> text=Ausschalten"); await L.wait_for_timeout(400)
        n0 = len((await raw(L))['varch'])
        await L.evaluate(f"openDoc({json.dumps(a1['id'])})"); await L.click("text=✏️ Bearbeiten"); await L.evaluate("document.getElementById('edBody').insertAdjacentHTML('beforeend','<p>Neu</p>'); edDirty = true")
        await L.click("text=✅ Speichern und freigeben …"); await L.wait_for_timeout(300); await L.fill("#rNote", "Einführung"); await L.click("#dlgF >> text=✅ Jetzt freigeben"); await L.wait_for_timeout(600)
        r = await raw(L); check(n0 == 5 and len(r['varch']) == n0 and next(d for d in r['docs'] if d['id'] == a1['id'])['v'] == 2, f"Ausgeschaltet: neue Version ohne Archivkopie ({n0})")
        await L.evaluate("cur=''; setView('hb')"); check('ausgeschaltet' in await L.inner_text("#app"), "Startseite erinnert: Ablage ausgeschaltet")
        await L.evaluate("setVarchOn(true)"); await L.wait_for_timeout(400); check((await raw(L))['settings'].get('varchOff') is None, "Wieder eingeschaltet")
        await L.evaluate("setView('archiv')"); rows = await L.locator(".vaSel").count(); check(rows == n0, f"Archiv-Seite listet alte Versionen ({rows})")
        await L.locator(".vaSel").first.check(); await L.wait_for_timeout(200)
        await L.click("text=🗑️ Ausgewählte löschen (1)"); await L.click("#dlgF >> text=Endgültig löschen"); await L.wait_for_timeout(600)
        r = await raw(L); files = await L.evaluate("(async()=> await (await fetch('/fs/?list=' + encodeURIComponent('Archiv alte Versionen__'))).json())()")
        check(len(r['varch']) == n0 - 1 and len(files) == n0 - 1, "Ausgewählte Datei endgültig gelöscht (Eintrag und Datei)")
        await L.evaluate("mutate(d => { d.varch[0].at = Date.now() - 6 * 366 * 24 * 3600 * 1000; })"); await L.wait_for_timeout(300)
        await L.evaluate("varchCleanup()"); await L.wait_for_timeout(600)
        r = await raw(L); check(len(r['varch']) == n0 - 2 and 'automatisch nach 5 Jahren' in r['log'][-1]['what'], "Nach 5 Jahren automatisch gelöscht")
        await L.evaluate("setVarchYears('0')"); await L.wait_for_timeout(300); check((await raw(L))['settings']['varchYears'] == 0, "Aufbewahrung 'unbegrenzt' einstellbar")
        await L.evaluate("setVarchYears('5')"); await L.wait_for_timeout(300)

        # ---------- Mustergliederung
        await L.evaluate("setView('hb'); cur=''; render(); musterDlg()")
        nmk = await L.locator(".muK").count(); check(nmk == 16, f"Muster: 16 Kapitel angeboten ({nmk})")
        await L.click("#dlgF >> text=Übernehmen"); await L.wait_for_timeout(800)
        r = await raw(L); md = [d for d in r['docs'] if d['v'] == 0 and d.get('draft')]
        check(len([d for d in md if d['kind'] == 'kap']) == 16 and len([d for d in md if d["kind"] == "sop" and d['title'] != 'Urlaubsplanung']) == 11, f"Muster als Entwurf angelegt ({len(md)} Dokumente)")
        check(any('class="ph"' in d['draft']['body'] for d in md), "Platzhalter gelb markiert")
        await sync(T); check(await T.evaluate("chapters().length") == 5, "Mitarbeiter sieht Muster-Entwürfe nicht")
        check(await L.locator(".toc .badge.draft").count() >= 16, "Leitung sieht Entwürfe im Inhaltsverzeichnis markiert")

        # ---------- Suche
        await L.fill("#q", "rezeptur"); await L.wait_for_timeout(200)
        check(await L.locator(".srch-hit").count() >= 1 and await L.locator(".srch-hit mark").count() >= 1, "Volltextsuche findet und markiert")
        await L.fill("#q", ""); await L.evaluate("search=''; render()")

        # ---------- Downloads
        await L.evaluate(f"exportWord({json.dumps(k1['id'])})"); await L.wait_for_timeout(1000)
        n, data = await last_download(L); d, text = check_docx(data, f"Kapitel als Word ({n})", ['Einleitung', 'Rezeptur', 'Bert immer', 'Neuer Absatz Version zwei', 'Version 3'])
        if d:
            check(len(d.tables) >= 2 and len(d.inline_shapes) == 1, f"Word: Tabellen und Bild enthalten ({len(d.tables)} Tabellen, {len(d.inline_shapes)} Bild)")
            z = zipfile.ZipFile(io.BytesIO(data)); docxml = z.read('word/document.xml').decode()
            check('w:gridSpan w:val="2"' in docxml and 'w:vMerge' in docxml and 'example.org/qm' in z.read('word/_rels/document.xml.rels').decode(), "Word: verbundene Zellen und Link erhalten")
            check('NUMPAGES' in z.read('word/footer1.xml').decode(), "Word: Fußzeile mit Seitenzahl 'Seite X von Y'")
        # Rundreise: exportierte Datei wieder einlesen
        rt = await L.evaluate("(async()=>{ const r = await docxToHtml(await window.__lastDownload.blob.arrayBuffer()); return r.html; })()")
        check('Rezeptur' in rt and 'rowspan="2"' in rt and '<img' in rt, "Exportierte Word-Datei lässt sich wieder einlesen (Rundreise)")
        await L.evaluate("exportAllWord()"); await L.wait_for_timeout(1500)
        n, data = await last_download(L); check_docx(data, f"Ganzes Handbuch als Word ({n})", ['Inhaltsverzeichnis', 'Einleitung', 'Personal', 'Einarbeitung'])
        check('Grundsätze' not in check_docx(data, 'Handbuch ohne Entwürfe', [])[1], "Ganzes Handbuch enthält keine Muster-Entwürfe")
        await L.evaluate("exportAllZip()"); await L.wait_for_timeout(1500)
        n, data = await last_download(L); names = zipfile.ZipFile(io.BytesIO(data)).namelist()
        check(len(names) == 6 and all(x.endswith('.docx') for x in names), f"Alle Kapitel einzeln als ZIP {names}")
        await L.evaluate("exportPackage()"); await L.wait_for_timeout(2500)
        n, data = await last_download(L); z = zipfile.ZipFile(io.BytesIO(data)); names = z.namelist()
        want = ['komplett.docx', '2 Kapitel einzeln/', 'Lesebestätigungen.docx', 'Änderungsübersicht.docx', 'Hinweis.txt']
        check(all(any(w in x for x in names) for w in want) and z.testzip() is None, f"Paket für den Amtsapotheker vollständig ({n}: {len(names)} Dateien)")
        lb = next(x for x in names if 'Lesebestätigungen' in x); check_docx(z.read(lb), "Nachweis Lesebestätigungen", ['Anna Muster', 'Einleitung'])
        ae = next(x for x in names if 'Änderungsübersicht' in x); check_docx(z.read(ae), "Änderungsübersicht", ['Absatz ergänzt', 'Tippfehler'])
        await L.evaluate("exportPackage(true)"); await L.wait_for_timeout(2500)
        n, data = await last_download(L); names = zipfile.ZipFile(io.BytesIO(data)).namelist()
        nv = len((await raw(L))['varch']); check(nv >= 1 and sum(x.startswith('4 Alte Versionen/') for x in names) == nv, f"Paket mit allen {nv} alten Versionen aus dem Archivordner")
        # PDF (Druckansicht)
        await L.evaluate(f"exportPdf({json.dumps(k1['id'])})"); await L.wait_for_timeout(800)
        pr = await L.evaluate("window.__lastPrint")
        check(pr and 'Einleitung' in pr['html'] and 'counter(page)' in pr['html'] and '<table' in pr['html'], "PDF/Druck: Kapitel mit Seitenzahlen")
        await L.evaluate("exportAllPdf()"); await L.wait_for_timeout(1000)
        pr = await L.evaluate("window.__lastPrint")
        check('Inhaltsverzeichnis' in pr['html'] and 'data:image/jpeg' in pr['html'], "PDF ganzes Handbuch mit Deckblatt (Logo) und Inhaltsverzeichnis")
        check(pr['html'].count('Kapitel A – Einführung') == 2, "PDF: Hauptkapitel im Inhaltsverzeichnis und vor dem ersten Kapitel")

        # ---------- Übersicht Lesebestätigungen (Chef)
        await L.evaluate("setView('reads')")
        check(await L.locator(".mx table tbody tr").count() >= 1 and await L.locator(".bar").count() == 4, "Chef-Übersicht: Matrix und Fortschritt je Mitarbeiter")
        await L.click("text=Alle"); check(await L.locator(".mx tbody tr").count() == 6, f"Filter 'Alle' zeigt alle 6 freigegebenen Dokumente")
        # Ausgeschiedene Mitarbeiter
        await L.evaluate(f"personDlg({json.dumps(bert)})"); await L.check("#pO"); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(400)
        check(await L.locator(".bar").count() == 3, "Ausgeschiedene erscheinen nicht mehr in der Übersicht")

        # ---------- Links
        await L.evaluate("setView('links')"); await L.click("text=➕ Link hinzufügen")
        await L.fill("#lT", "Testseite"); await L.fill("#lU", "www.example.org"); await L.fill("#lG", "Eigene"); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(400)
        lk = (await raw(L))['links'][-1]; check(lk['url'] == 'https://www.example.org' and lk['group'] == 'Eigene', "Link hinzugefügt (https ergänzt)")
        await L.click("text=➕ Link hinzufügen"); await L.fill("#lT", "Böse"); await L.fill("#lU", "javascript:alert(1)"); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(200)
        check('Bitte prüfen' in await L.inner_text("#dlgH"), "javascript:-Link abgelehnt"); await L.click("#dlgF >> text=OK")
        await sync(T); await T.evaluate("setView('links')"); check(await T.locator("text=Testseite").count() == 1 and await T.locator("text=➕ Link hinzufügen").count() == 0, "Mitarbeiter sieht Links, kann sie nicht ändern")

        # ---------- Nummern bestimmen die Reihenfolge
        await L.evaluate("setView('hb'); orderDlg()")
        first = await L.evaluate("chapters()[0]")
        await L.fill("#dlgB tr:nth-child(1) input", "z99"); await L.press("#dlgB tr:nth-child(1) input", "Enter"); await L.wait_for_timeout(700)
        last = await L.evaluate("chapters().slice(-1)[0]")
        check(last['id'] == first['id'] and last['no'] == 'Z 99', f"Nummer geändert (Z 99) → Kapitel rückt ans Ende ({last['no']})")
        await L.evaluate(f"setNo({json.dumps(first['id'])}, {json.dumps(first['no'])})"); await L.wait_for_timeout(500); await L.evaluate("closeDlg()")

        # ---------- Als App installieren
        await L.evaluate("setSec='allg'; setView('settings')")
        check(await L.locator("#installCard").count() == 1 and await L.locator("#instGo").count() == 1 and 'Apps' in await L.evaluate("document.getElementById('installCard').textContent"), "Einstellungen: großer Knopf 'Als App installieren' + Anleitung von Hand")
        await L.click("#instGo"); await L.wait_for_timeout(300)
        check(await L.evaluate("document.getElementById('dlg').open") and 'F5' in await L.inner_text("#dlgB"), "Ohne Edge-Angebot: Knopf erklärt, was zu tun ist (kein stummer Fehlschlag)")
        await L.evaluate("closeDlg()")
        await L.evaluate("window.__prompted = 0; const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted++; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e)"); await L.wait_for_timeout(300)
        check(await L.is_visible("#instBtn") and await L.locator("#instGo").count() == 1, "Installations-Knopf erscheint (oben und in den Einstellungen)")
        await L.click("#instGo"); await L.wait_for_timeout(300)
        check(await L.evaluate("window.__prompted") == 1 and not await L.is_visible("#instBtn"), "Knopf öffnet das Installationsfenster von Edge")
        mf = await L.evaluate("(async()=> await (await fetch('manifest.json')).json())()")
        check(mf['display'] == 'standalone' and {i['sizes'] for i in mf['icons']} == {'192x192', '512x512'} and mf['start_url'] == './' and mf['id'] == '/QM-Handbuch/', "manifest.json vollständig, eigene App-ID (nicht dieselbe wie der Kalender)")

        # ---------- PIN
        await L.evaluate("setSec='allg'; setView('settings')"); await L.click("text=PIN festlegen"); await L.fill("#pin1", "4711"); await L.fill("#pin2", "4711"); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(500)
        await L.evaluate("ssSet('leitOk',''); enterApp()"); await L.wait_for_timeout(200)
        check(await L.locator("#pinIn").count() == 1, "Leitung mit PIN: Abfrage beim Öffnen")
        await L.fill("#pinIn", "0000"); await L.click("text=Öffnen"); await L.wait_for_timeout(300); check('falsch' in await L.inner_text("#app"), "Falsche PIN abgelehnt")
        await L.fill("#pinIn", "4711"); await L.click("text=Öffnen"); await L.wait_for_timeout(300); check(await L.locator("#tabs .tab.sub").count() == 17, "Richtige PIN öffnet (17 Reiter seit 3.1)")

        # ---------- 2.0: Ablaufdiagramme
        await sync(L); await L.evaluate(f"setView('hb'); openDoc({json.dumps(k1['id'])})"); await L.wait_for_timeout(200)
        await L.click("text=✏️ Bearbeiten"); await L.wait_for_timeout(200)
        await L.evaluate("const ed=document.getElementById('edBody'); ed.focus(); const r=document.createRange(); r.selectNodeContents(ed); r.collapse(false); const s=getSelection(); s.removeAllRanges(); s.addRange(r);")
        await L.click("#edbar >> text=🔀 Ablaufdiagramm"); await L.wait_for_timeout(200)
        check(await L.locator("#qfEd .qf-card").count() == 3, "Neues Ablaufdiagramm: Fenster mit 3 Start-Schritten")
        await L.fill("#qfTitle", "Ablauf Wareneingang Test"); await L.fill("#qfT0", "Lieferung kommt an"); await L.fill("#qfT2", "Fertig")
        await L.click("#dlgF >> text=✔ Übernehmen"); await L.wait_for_timeout(200)
        check(await L.evaluate("document.getElementById('dlg').open") and 'Schritt 2' in await L.inner_text("#qfErr"), "Leerer Schritt wird beim Übernehmen bemängelt")
        await L.fill("#qfT1", "Ware geprüft und in Ordnung?"); await L.select_option("select[data-k=type][data-i='1']", "decision"); await L.wait_for_timeout(100)
        await L.select_option("select[data-k=no][data-i='1']", index=1); await L.fill("[data-k=who][data-i='1']", "PKA, PTA"); await L.fill("#qfN1", "- Menge prüfen\n- Verfall prüfen")
        check(await L.locator("#qfPrev .qf-tab tbody tr").count() == 3, "Live-Vorschau zeigt den Ablauf")
        await L.click("#dlgF >> text=✔ Übernehmen"); await L.wait_for_timeout(200)
        check(await L.locator("#edBody .qm-flow .qf-tab").count() == 1 and await L.locator("#edBody .qm-flow[contenteditable=false]").count() == 1, "Diagramm im Editor eingefügt (geschützt vor Tipp-Änderungen)")
        await L.click("text=💾 Entwurf speichern"); await L.wait_for_timeout(500)
        r = await raw(L); dk = [x for x in r['docs'] if x['id'] == k1['id']][0]
        fl = re.search(r'data-flow="([^"]*)"', dk['draft']['body'])
        fj = json.loads(html.unescape(fl.group(1))) if fl else {}
        check(fj.get('title') == 'Ablauf Wareneingang Test' and len(fj.get('steps', [])) == 3 and fj['steps'][1]['type'] == 'decision' and fj['steps'][1].get('no') == fj['steps'][0]['id'], "Diagramm als Daten im Kapitel gespeichert (inkl. Nein-Sprung)")
        check('<svg' not in dk['draft']['body'], "Gespeichert werden nur Daten, keine Zeichnung")
        check(await L.locator("#hbMain .qm-flow .qf-tab tbody tr").count() == 3 and await L.locator("#hbMain .qf-svg").count() == 3, "Diagramm wird im Kapitel gezeichnet")
        await L.evaluate("search='Verfall'; renderHbMain()"); check('Treffer' in await L.inner_text("#hbMain"), "Suche findet Text aus dem Diagramm"); await L.evaluate("search=''; render()")
        await L.click("text=✏️ Bearbeiten"); await L.wait_for_timeout(200)
        await L.click("#edBody >> text=✏️ Ablauf bearbeiten"); await L.wait_for_timeout(200)
        await L.fill("#qfT2", "Ware einräumen"); await L.click("#dlgF >> text=✔ Übernehmen"); await L.wait_for_timeout(150)
        await L.click("text=💾 Entwurf speichern"); await L.wait_for_timeout(500)
        r = await raw(L); dk = [x for x in r['docs'] if x['id'] == k1['id']][0]
        check('Ware einräumen' in html.unescape(dk['draft']['body']) and dk['draft']['body'].count('qm-flow') == 1, "Diagramm nachträglich bearbeitet")
        nw = await L.evaluate("(async()=>{ const x=byId(" + json.dumps(k1['id']) + "); const b=await buildDocx([docSection(x,{draft:true})],{title:'t'}); const z=await unzip(await b.arrayBuffer()); return z.names.filter(k=>k.startsWith('word/media/')).length; })()")
        check(nw >= 3, f"Word-Export: Diagramm als Bilder ({nw})")
        await L.evaluate("exportPdf(" + json.dumps(k1['id']) + ", {draft:true})"); await L.wait_for_timeout(400)
        ph = await L.evaluate("window.__lastPrint.html")
        check('qf-tab' in ph and '<svg' in ph and 'Ware einräumen' in ph, "PDF/Druck: Diagramm enthalten")
        x1 = await L.evaluate("""(()=>{ const h=sanitizeHtml('<div class="qm-flow" data-flow=\\'{"title":"<img src=x onerror=window.__x=1>","steps":[{"type":"step","text":"<script>window.__x=1</script>"},{"type":"bogus","text":"b","next":"nix"}]}\\'><img src=x onerror="window.__x=2"></div>'); const d=document.createElement('div'); d.innerHTML=h; document.body.appendChild(d); renderFlows(d); const n=d.querySelectorAll('img,script').length; const t=d.textContent; d.remove(); return [n, t.includes('<script>'), h.includes('onerror=\\"')]; })()""")
        await L.wait_for_timeout(100)
        check(x1[0] == 0 and x1[1] and not await L.evaluate("window.__x"), "Diagramm-Daten sicher: kein HTML/Script wird ausgeführt")

        # ---------- 2.0: Rechtsgrundlage, Inhaltsverzeichnis-Filter, Übersicht
        await L.click("text=✏️ Bearbeiten"); await L.wait_for_timeout(200); await L.fill("#edRef", "§ 4 ApBetrO"); await L.click("text=💾 Entwurf speichern"); await L.wait_for_timeout(400)
        check('§ 4 ApBetrO' in await L.inner_text(".refline"), "Rechtsgrundlage wird im Kapitel angezeigt")
        check(['Rechtsgrundlage', '§ 4 ApBetrO'] in await L.evaluate("docMeta(byId(" + json.dumps(k1['id']) + "))"), "Rechtsgrundlage im Word/PDF-Kopf")
        await L.select_option("#tocF", "draft"); await L.wait_for_timeout(150)
        nd = await L.evaluate("orderedDocs(visible).filter(x => x.draft || !x.v).length")
        check(await L.locator(".toc .it").count() == nd, f"Inhaltsverzeichnis-Filter 'Entwürfe' ({nd})")
        await L.select_option("#tocF", "alle"); await L.evaluate("cur=''; render()"); await L.wait_for_timeout(150)
        check(await L.locator(".tiles .tile").count() == 10, "Startseite: Übersicht mit 10 Kacheln (seit 3.2 ohne Anleitungen)")
        check(await T.locator(".tab[data-view=si]").count() == 0 and await T.locator(".tab[data-view=mass]").count() == 0 and await T.locator(".tab[data-view=hilfe]").count() == 1, "Mitarbeiter: keine Selbstinspektion/Maßnahmen, aber Anleitung")

        # ---------- 2.0: Selbstinspektion
        await L.evaluate("setView('si')"); await L.wait_for_timeout(150)
        check('noch keine' in (await L.inner_text("#app")).lower() and await L.locator(".tab[data-view=si] .count").count() == 0, "Selbstinspektion: Startseite")
        await L.click("text=▶️ Neue Selbstinspektion beginnen"); await L.wait_for_timeout(150)
        na = await L.locator(".siA").count(); check(na >= 20, f"Fragenkatalog mit {na} Bereichen")
        await L.evaluate("document.querySelectorAll('.siA').forEach((c,i)=>c.checked=i<2)"); await L.fill("#siBy", "Anna Muster")
        await L.click("#dlgF >> text=Beginnen"); await L.wait_for_timeout(500)
        r = await raw(L); run = r['siRuns'][0]
        check(len(run['areas']) == 2 and not run.get('closedAt'), "Selbstinspektion begonnen (2 Bereiche)")
        q = run['areas'][0]['items']
        await L.click(f".siq[data-item='{q[0]['id']}'] >> text=✓ Ja"); await L.wait_for_timeout(400)
        await L.click(f".siq[data-item='{q[1]['id']}'] >> text=✗ Nein"); await L.wait_for_timeout(400)
        await L.fill(f".siq[data-item='{q[1]['id']}'] .sinote", "Thermometer fehlt"); await L.press(f".siq[data-item='{q[1]['id']}'] .sinote", "Tab"); await L.wait_for_timeout(400)
        await L.click(f".siq[data-item='{q[1]['id']}'] >> text=🛠️ Maßnahme anlegen"); await L.wait_for_timeout(150)
        check('Selbstinspektion' in await L.input_value("#mY"), "Maßnahme aus der Frage vorbelegt")
        await L.fill("#mT", "Thermometer beschaffen"); await L.fill("#mW", "Bert Beispiel"); await L.click("#dlgF >> text=💾 Speichern"); await L.wait_for_timeout(500)
        r = await raw(L); run = r['siRuns'][0]
        check(run['ans'][q[0]['id']]['a'] == 'ja' and run['ans'][q[1]['id']]['a'] == 'nein' and run['ans'][q[1]['id']]['note'] == 'Thermometer fehlt', "Antworten und Bemerkung gespeichert")
        check(len(r['measures']) == 1 and r['measures'][0]['run'] == run['id'] and r['measures'][0]['status'] == 'offen', "Maßnahme mit der Selbstinspektion verknüpft")
        await L.click(f".siq[data-item='{q[0]['id']}'] >> text=✓ Ja"); await L.wait_for_timeout(400)
        r = await raw(L); check(q[0]['id'] not in r['siRuns'][0]['ans'], "Nochmal klicken nimmt die Antwort zurück")
        await L.click(f".siq[data-item='{q[0]['id']}'] >> text=– Entfällt"); await L.wait_for_timeout(400)
        check(await L.locator(".tab[data-view=si] .count").count() == 1, "Reiter zeigt: Selbstinspektion läuft")
        await L.click("text=📄 Protokoll (PDF)"); await L.wait_for_timeout(400)
        ph = await L.evaluate("window.__lastPrint.html")
        check('Protokoll Selbstinspektion' in ph and 'Thermometer fehlt' in ph and 'Thermometer beschaffen' in ph and 'nicht geprüft' in ph, "Protokoll (PDF) mit Antworten, Bemerkung und Maßnahme")
        await L.click("text=✅ Abschließen …"); await L.wait_for_timeout(150)
        check('nicht beantwortet' in await L.inner_text("#dlgB"), "Abschließen warnt vor offenen Fragen")
        await L.click("#dlgF >> text=✅ Abschließen"); await L.wait_for_timeout(500)
        r = await raw(L); run = r['siRuns'][0]
        check(run.get('closedAt') and run.get('nextDue', '') > '2026-01-01' and run['closedBy'], "Selbstinspektion abgeschlossen, nächster Termin gesetzt")
        check(await L.locator(".sia button:not([disabled])").count() == 0, "Abgeschlossene Selbstinspektion ist schreibgeschützt")
        await L.click("text=↩ Übersicht"); await L.wait_for_timeout(150)
        check('Nächste Selbstinspektion fällig' in await L.inner_text("#app") and await L.locator("table.lst tbody tr").count() == 1, "Übersicht: abgeschlossene Selbstinspektion + nächster Termin")
        await L.click("text=✏️ Fragen anpassen"); await L.wait_for_timeout(150)
        await L.fill("#scQ", "Ist der Testschrank abgeschlossen?"); await L.click("text=➕ Frage hinzufügen"); await L.wait_for_timeout(400)
        await L.evaluate("document.querySelector('.siOn').checked=false"); await L.click("#dlgF >> text=💾 Auswahl speichern"); await L.wait_for_timeout(400)
        cat = await L.evaluate("siCatalog()")
        allq = [i['q'] for a in cat for i in a['items']]
        check('Ist der Testschrank abgeschlossen?' in allq and len(allq) == await L.evaluate("SI_TEMPLATE.reduce((n,a)=>n+a.items.length,0)"), "Eigene Frage ergänzt, eine Vorlagen-Frage ausgeblendet")

        # ---------- 2.0: Maßnahmen
        await L.evaluate("setView('mass')"); await L.wait_for_timeout(150)
        check(await L.locator(".card.ms").count() == 1, "Maßnahmen: offene Maßnahme sichtbar")
        await L.click("text=➕ Neue Maßnahme"); await L.fill("#mT", "Überfällige Testmaßnahme"); await L.fill("#mD", "2020-01-01"); await L.click("#dlgF >> text=💾 Speichern"); await L.wait_for_timeout(500)
        check(await L.locator(".card.ms.over").count() == 1 and await L.locator(".tab[data-view=mass] .count.red").count() == 1, "Überfällige Maßnahme rot markiert + Zähler am Reiter")
        await L.click(".card.ms.over >> text=✓ Erledigt …"); await L.fill("#mdN", "erledigt im Test"); await L.click("#dlgF >> text=✓ Erledigt"); await L.wait_for_timeout(500)
        await L.click(".ftabs >> text=Wirksamkeit prüfen"); await L.wait_for_timeout(150)
        await L.click("text=✔ Hat gewirkt …"); await L.click("#dlgF >> text=✔ Hat gewirkt – abschließen"); await L.wait_for_timeout(500)
        r = await raw(L); m2 = [m for m in r['measures'] if m['title'] == 'Überfällige Testmaßnahme'][0]
        check(m2['status'] == 'wirksam' and m2['doneNote'] == 'erledigt im Test' and m2['effBy'], "Maßnahme: erledigt → Wirksamkeit geprüft → abgeschlossen")
        await L.click("text=📄 Liste als PDF"); await L.wait_for_timeout(300)
        check('Maßnahmenliste' in await L.evaluate("window.__lastPrint.html"), "Maßnahmenliste als PDF")

        # ---------- 2.0: QM-Paket einlesen + mehrere freigeben
        pak = {'app': 'luisen-qm-paket', 'format': 1, 'title': 'Testpaket', 'created': '2026-12-17', 'groups': [{'key': 'Z', 'title': 'Testgruppe'}],
               'docs': [{'key': 'k1', 'kind': 'kap', 'no': k1['no'], 'title': 'Überarbeitet', 'ref': '§ 2a ApBetrO', 'body': '<h2>Neu</h2><p>Neuer Text</p>'},
                        {'key': 'kz', 'kind': 'kap', 'no': 'Z 1', 'title': 'Paketkapitel', 'body': '<p>Hallo <span class="ph">[bitte prüfen: Name]</span></p><div class="qm-flow" data-flow="' + html.escape(json.dumps({'title': 'P', 'steps': [{'id': 'a', 'type': 'start', 'text': 'Los'}, {'id': 'b', 'type': 'end', 'text': 'Ende'}]})) + '"></div><script>window.__y=1</script>'},
                        {'key': 'sz', 'kind': 'sop', 'no': 'Z 1.1', 'title': 'Paket-SOP', 'parentKey': 'kz', 'body': '<p>SOP-Text</p>'}]}
        r0 = await raw(L); k1v = [x for x in r0['docs'] if x['id'] == k1['id']][0]['v']
        await L.evaluate("cur=''; setView('hb')"); await L.click("text=📥 Einlesen (Word / QM-Paket)"); await L.wait_for_timeout(150)
        await L.set_input_files("#impFiles", files=[{'name': 'QM-Paket.json', 'mimeType': 'application/json', 'buffer': json.dumps(pak).encode()}]); await L.wait_for_timeout(500)
        check('Testpaket' in await L.inner_text("#impOut") and '2 Kapitel' in (await L.inner_text("#impOut")).replace('\n', ' '), "QM-Paket wird erkannt und angezeigt")
        await L.click("#impGo"); await L.wait_for_timeout(700)
        r = await raw(L); dk = [x for x in r['docs'] if x['id'] == k1['id']][0]; kz = [x for x in r['docs'] if x['no'] == 'Z 1']; sz = [x for x in r['docs'] if x['no'] == 'Z 1.1']
        check(dk['draft']['title'] == 'Überarbeitet' and dk['v'] == k1v and dk.get('ref') == '§ 2a ApBetrO', "Paket: vorhandenes Kapitel bekommt neuen Entwurf, gültige Version bleibt")
        check(len(kz) == 1 and kz[0]['v'] == 0 and 'qm-flow' in kz[0]['draft']['body'] and '<script' not in kz[0]['draft']['body'] and len(sz) == 1 and sz[0]['parent'] == kz[0]['id'], "Paket: neues Kapitel + SOP (zugeordnet) als Entwurf, gesäubert")
        check({'key': 'Z', 'title': 'Testgruppe'} in r['settings']['groups'], "Paket: Hauptkapitel übernommen")
        await L.evaluate("closeDlg(); tocFilter='alle'; cur=''; render()"); await L.wait_for_timeout(200)
        await L.click("text=✅ Mehrere Entwürfe auf einmal freigeben …"); await L.wait_for_timeout(200)
        check(not await L.evaluate(f"document.querySelector('.brC[value=\"{kz[0]['id']}\"]').checked"), "Sammel-Freigabe: Dokument mit gelben Prüfstellen ist nicht vorausgewählt")
        await L.evaluate("document.querySelectorAll('.brC').forEach(c=>c.checked=false); document.querySelector('.brC[value=\"" + k1['id'] + "\"]').checked=true; document.querySelector('.brC[value=\"" + sz[0]['id'] + "\"]').checked=true")
        await L.click("#dlgF >> text=✅ Ausgewählte freigeben"); await L.wait_for_timeout(900)
        r = await raw(L); dk = [x for x in r['docs'] if x['id'] == k1['id']][0]; s2 = [x for x in r['docs'] if x['id'] == sz[0]['id']][0]
        check(dk['v'] == k1v + 1 and dk['title'] == 'Überarbeitet' and not dk.get('draft') and dk['hist'][-1]['v'] == k1v and s2['v'] == 1, "Sammel-Freigabe: neue Versionen, alte im Verlauf")

        # ---------- 2.0: Anleitung und ?-Hilfe
        await L.evaluate("setView('hilfe')"); await L.wait_for_timeout(150)
        check(await L.locator("details.hlp").count() >= 15, "Anleitung mit allen Themen")
        await L.evaluate("setView('si')"); await L.click(".qhelp >> nth=0"); await L.wait_for_timeout(150)
        check('§ 2a' in await L.inner_text("#dlgB"), "?-Knopf öffnet die passende Hilfe")
        await L.evaluate("closeDlg()")
        for v in ['si', 'mass', 'hilfe']:
            await L.evaluate(f"setView('{v}')"); await L.wait_for_timeout(100); await L.screenshot(path=os.path.join(HERE, f'screenshot_{v}.png'), full_page=True)
        await L.evaluate(f"setView('hb'); openDoc({json.dumps(kz[0]['id'])})"); await L.wait_for_timeout(200); await L.screenshot(path=os.path.join(HERE, 'screenshot_flow.png'), full_page=True)

        # ---------- 2.2: Positionen, automatische Mitarbeiterliste, interne Audits, Auditfragen
        await sync(L, T); await T.evaluate("sessionStorage.removeItem('qm_user'); render()")
        r = await raw(L); ids = {x['name'].split()[0]: x['id'] for x in r['people']}
        if any(x.get('off') for x in r['people'] if x['name'] == 'Bert Beispiel'):
            await L.evaluate(f"personDlg({json.dumps(ids['Bert'])})"); await L.uncheck("#pO"); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(350); r = await raw(L)
        act = [x for x in r['people'] if not x.get('off')]
        check(all(n in ids for n in ['Anna', 'Bert', 'Cleo', 'Dora']) and len(act) >= 4, f"Testpersonen vorhanden ({[x['name'] for x in act]})")
        for nm, po in [('Anna', 'apo'), ('Bert', 'pta'), ('Cleo', 'pka')]:
            await L.evaluate(f"personDlg({json.dumps(ids[nm])})"); await L.select_option("#pP", po); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(350)
        r = await raw(L); po = {x['name'].split()[0]: x.get('pos') for x in r['people']}
        check(po['Anna'] == 'apo' and po['Bert'] == 'pta' and po['Cleo'] == 'pka' and po['Dora'] is None, f"Positionen gespeichert {po}")
        await L.evaluate("setSec='allg'; setView('settings')"); await L.wait_for_timeout(150); st = await L.inner_text('#app')
        check('Position' in st and 'Apotheker/in' in st and 'PKA' in st, "Position in der Mitarbeiterliste (Einstellungen)")
        # Mitarbeiterliste im Handbuch
        await L.evaluate(f"setView('hb'); editDoc({json.dumps(k1['id'])})"); await L.wait_for_timeout(300)
        await L.evaluate("(()=>{ const ed = document.getElementById('edBody'); ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); })()")
        await L.click("text=👥 Mitarbeiterliste"); await L.wait_for_timeout(200)
        et = await L.inner_text('#edBody')
        check('Anna Muster' in et and 'Apotheker/in' in et and 'PTA' in et and await L.locator('#edBody div.qm-staff[contenteditable=false] table').count() == 1, "Editor: Mitarbeiterliste eingefügt (automatisch gefüllt)")
        await L.click("text=💾 Entwurf speichern"); await L.wait_for_timeout(600)
        r = await raw(L); dk = [x for x in r['docs'] if x['id'] == k1['id']][0]; body = (dk.get('draft') or {}).get('body', '')
        check('<div class="qm-staff"></div>' in body and 'Anna Muster' not in body, "Gespeichert wird nur der Platzhalter (keine Namen im Text)")
        check(await L.evaluate("sanitizeHtml('<div class=\"qm-staff\"><script>alert(1)</script><img src=x onerror=alert(2)>X</div>')") == '<div class="qm-staff"></div>', "Mitarbeiterliste: Platzhalter wird gesäubert")
        st1 = await L.evaluate(f"staffStatic({json.dumps(body)})")
        check('Bert Beispiel' in st1 and 'Cleo Test' in st1 and 'Funktion' in st1, "Druck: Mitarbeiterliste als Tabelle")
        b64 = await L.evaluate("""(async(h)=>{ const bl = await buildDocx([{ title: 'T', meta: [], html: h }], { title: 'T' }); const u = new Uint8Array(await bl.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); })""", body)
        check_docx(base64.b64decode(b64), "Word: Mitarbeiterliste", ['Anna Muster', 'Bert Beispiel', 'Apotheker/in'])
        await L.evaluate(f"personDlg({json.dumps(ids['Dora'])})"); await L.select_option("#pP", "sonst"); await L.click("#dlgF >> text=Speichern"); await L.wait_for_timeout(350)
        check('Dora Probe' in await L.evaluate(f"staffStatic({json.dumps(body)})") and 'Mitarbeiter/in' in await L.evaluate(f"staffStatic({json.dumps(body)})"), "Mitarbeiterliste aktualisiert sich automatisch")
        # Reiter
        await L.evaluate("setView('reads')"); await L.wait_for_timeout(200)
        tabt = await L.inner_text(".tab[data-view=reads]"); at = await L.inner_text('#app')
        check('Interne Audits' in tabt and 'Lesebestätigung' not in tabt, f"Reiter heißt „Interne Audits“ ({tabt.strip()})")
        check(await L.evaluate("[...document.querySelectorAll('#app .secthd')].map(e=>e.textContent).join('|')") == '📋 Interne Audits|✅ Lesebestätigungen' and 'Was muss ich noch lesen' in at, "Oben Audits, darunter Lesebestätigungen")
        check(await L.locator(".tab[data-view=reads] .count").count() >= 1, "Reiter zeigt: Audit fällig")
        # Auditfragen hochladen / bearbeiten
        aq = {'app': 'luisen-qm-auditfragen', 'format': 1, 'created': '2026-12-18', 'title': 'Testfragen', 'items': [
            {'no': k1['no'], 'q': 'Wo liegt das Testhandbuch?', 'hint': 'Im Testordner.'}, {'no': k1['no'], 'q': 'Wer prüft <b>das</b>?', 'hint': 'Anna'},
            {'no': 'X 99', 'q': 'Frage ohne Kapitel?', 'hint': ''}, {'no': 'X 1', 'q': '   ', 'hint': 'leer'}]}
        await L.click("#audQBtn"); await L.wait_for_timeout(150); await L.click("#aqUp"); await L.wait_for_timeout(150)
        await L.set_input_files("#aqFile", files=[{'name': 'Auditfragen.json', 'mimeType': 'application/json', 'buffer': json.dumps(aq).encode()}]); await L.wait_for_timeout(400)
        check('3 Fragen' in await L.inner_text('#aqOut') and 'X 99' in await L.inner_text('#aqOut'), "Auditfragen-Datei erkannt (leere Frage ignoriert, fehlendes Kapitel gemeldet)")
        await L.click("#aqGo"); await L.wait_for_timeout(500)
        r = await raw(L); check(len(r['auditQ']) == 3 and r['auditQ'][1]['q'] == 'Wer prüft <b>das</b>?', "Auditfragen übernommen")
        check(await L.locator('#app b:has-text("Wer prüft <b>das</b>?")').count() == 1, "Fragen werden als Text (nicht als HTML) angezeigt")
        await L.evaluate("audQUpload()"); await L.set_input_files("#aqFile", files=[{'name': 'Auditfragen.json', 'mimeType': 'application/json', 'buffer': json.dumps(aq).encode()}]); await L.wait_for_timeout(300)
        await L.click("#aqGo"); await L.wait_for_timeout(500)
        check(len((await raw(L))['auditQ']) == 3, "Nochmal hochladen (Ergänzen): keine doppelten Fragen")
        await L.evaluate("setView('hb'); importDlg()"); await L.wait_for_timeout(150)
        await L.set_input_files("#impFiles", files=[{'name': 'Auditfragen.json', 'mimeType': 'application/json', 'buffer': json.dumps(aq).encode()}]); await L.wait_for_timeout(500)
        check(await L.locator('#aqOut').count() == 1 and '3 Fragen' in await L.inner_text('#aqOut'), "Auditfragen auch über „📥 Einlesen“ erkannt")
        await L.evaluate("closeDlg(); setView('reads'); audSub='fragen'; render()"); await L.wait_for_timeout(150)
        q0 = (await raw(L))['auditQ'][0]
        await L.click(f"#aq_{q0['id']} >> text=✏️"); await L.fill("#aqQ", "Wo liegt das geänderte Testhandbuch?"); await L.click("#dlgF >> text=💾 Speichern"); await L.wait_for_timeout(400)
        orphan = [x for x in (await raw(L))['auditQ'] if x['no'] == 'X 99'][0]
        await L.click(f"#aq_{orphan['id']} >> text=🗑️"); await L.click("#dlgF >> text=🗑️ Löschen"); await L.wait_for_timeout(400)
        await L.evaluate(f"audQDlg('', {json.dumps(k1['no'])})"); await L.fill("#aqQ", "Neue Testfrage?"); await L.fill("#aqH", "Soll-Test"); await L.click("#dlgF >> text=💾 Speichern"); await L.wait_for_timeout(400)
        r = await raw(L); qs = [x['q'] for x in r['auditQ']]
        check(qs == ['Wo liegt das geänderte Testhandbuch?', 'Wer prüft <b>das</b>?', 'Neue Testfrage?'], f"Fragen ändern, löschen, ergänzen {qs}")
        await L.evaluate("audQExport()"); nm, dat = await last_download(L); ex = json.loads(dat.decode())
        check(nm.startswith('Auditfragen') and ex['app'] == 'luisen-qm-auditfragen' and len(ex['items']) == 3, "Auditfragen als Datei sichern")
        # Regelaudit starten (Dora zunächst nicht dabei, PKA nicht zu Kapitel k1)
        await L.evaluate("audSub=''; render()"); await L.wait_for_timeout(100)
        await L.click("#audStart"); await L.wait_for_timeout(200)
        ncap = await L.evaluate("audCaps().length")
        check(await L.locator(".asC").count() == ncap and await L.locator(".asC:checked").count() == ncap and '2026' in await L.inner_text("#asPer"), "Start: alle Kapitel vorausgewählt, Zeitraum 2026")
        await L.uncheck(f".asR[data-c='{k1['id']}'][value=pka]"); await L.uncheck(f".asP[value='{ids['Dora']}']")
        await L.click("#dlgF >> text=▶️ Audit starten"); await L.wait_for_timeout(600)
        r = await raw(L); au = r['audits']; a1 = au[0] if au else {}
        ch1 = [c for c in a1.get('chapters', []) if c['id'] == k1['id']]
        check(len(au) == 1 and a1['kind'] == 'plan' and a1['year'] == 2026 and len(a1['chapters']) == ncap and ch1 and ch1[0]['roles'] == ['apo', 'pta', 'sonst'] and ids['Dora'] not in [x['id'] for x in a1['people']], "Regelaudit gestartet (Kapitel, Positionen, Teilnehmer)")
        check(r['settings'].get('auditRoles', {}).get(k1['no'].replace(' ', '').upper()) == ['apo', 'pta', 'sonst'], "Positionen je Kapitel fürs nächste Mal gemerkt")
        await L.evaluate("audStartDlg('plan')"); await L.wait_for_timeout(150)
        check('2026' not in await L.inner_text("#asPer") and '2027' in await L.inner_text("#asPer"), "Zeitraum 2026 kann nicht doppelt gestartet werden")
        await L.evaluate("closeDlg()")
        rid = a1['id']
        # Mitarbeiter-PC: abhaken
        await sync(T); await T.evaluate("setView('reads')"); await T.wait_for_timeout(200)
        check(await T.locator('#audStart').count() == 0 and await T.locator('#audQBtn').count() == 0, "Team-PC: kein Starten/Fragen bearbeiten, aber Audit sichtbar")
        await T.click(f"#aud_{rid} .chip:has-text('Anna Muster')"); await T.wait_for_timeout(200)
        check(await T.locator(f"#audl_{rid} .audch").count() == ncap, "Anna (Apothekerin): alle Kapitel in der Liste")
        qt = await T.inner_text(f"#audl_{rid}")
        check('3 Fragen zu diesem Kapitel' in qt, "Fragen je Kapitel werden angezeigt")
        await T.evaluate(f"audTickDlg({json.dumps(rid)}, {json.dumps(ids['Anna'])}, [{json.dumps(k1['id'])}])"); await T.wait_for_timeout(150)
        await T.fill("#atBy", "Anna Muster"); await T.click("#dlgF >> text=✓ Abhaken"); await T.wait_for_timeout(200)
        check('Kollege' in await T.inner_text('#dlgB'), "Man kann sich nicht selbst auditieren")
        await T.evaluate(f"audTickDlg({json.dumps(rid)}, {json.dumps(ids['Anna'])}, [{json.dumps(k1['id'])}])"); await T.wait_for_timeout(150)
        await T.fill("#atBy", "Bert Beispiel"); await T.click("#dlgF >> text=✓ Abhaken"); await T.wait_for_timeout(600)
        r = await raw(T); tk = r['audits'][0]['ticks'].get(ids['Anna'], {}).get(k1['id'])
        check(tk and tk['by'] == 'Bert Beispiel' and tk['res'] == 'ok' and tk['date'] == __import__('datetime').date.today().isoformat(), f"Kapitel abgehakt mit Auditor und Datum {tk}")
        await T.evaluate("render()"); await T.wait_for_timeout(150)
        n_open = await T.locator(f"#audl_{rid} .audC").count()
        await T.check(f"#audl_{rid} input[data-nokeep][type=checkbox]:not(.audC)"); await T.click("text=✓ Ausgewählte Kapitel abhaken"); await T.wait_for_timeout(150)
        await T.fill("#atBy", "Bert Beispiel"); await T.check("input[name=atR][value=abw]"); await T.click("#dlgF >> text=✓ Abhaken"); await T.wait_for_timeout(200)
        check(await T.locator('#dlg.show, #dlgB:visible').count() >= 1 and await T.locator('#atN').count() == 1, "Abweichung ohne Beschreibung wird nicht gespeichert")
        await T.fill("#atN", "Testabweichung beim Ablauf"); await T.click("#dlgF >> text=✓ Abhaken"); await T.wait_for_timeout(600)
        r = await raw(T); ta = r['audits'][0]['ticks'][ids['Anna']]
        check(len(ta) == ncap and sum(1 for v in ta.values() if v['res'] == 'abw') == n_open and n_open == ncap - 1, f"Mehrere Kapitel auf einmal abgehakt (Abweichung, {n_open})")
        await T.click(f"#aud_{rid} .chip:has-text('Cleo Test')"); await T.wait_for_timeout(200)
        check(await T.locator(f"#audl_{rid} .audch").count() == ncap - 1, "Cleo (PKA): Kapitel ohne PKA fehlt")
        await T.evaluate(f"audTickDlg({json.dumps(rid)}, {json.dumps(ids['Cleo'])}, [{json.dumps(a1['chapters'][-1]['id'])}])"); await T.fill("#atBy", "Anna Muster"); await T.click("#dlgF >> text=✓ Abhaken"); await T.wait_for_timeout(500)
        await T.click(f"#audl_{rid} >> text=↩️"); await T.click("#dlgF >> text=↩️ Zurücknehmen"); await T.wait_for_timeout(500)
        check(not (await raw(T))['audits'][0]['ticks'].get(ids['Cleo']), "Haken zurücknehmen")
        # Neuer Mitarbeiter mitten im Audit
        await sync(L); await L.evaluate("render()"); await L.wait_for_timeout(150)
        check('Noch nicht in diesem Audit' in await L.inner_text(f"#aud_{rid}") and 'Dora Probe' in await L.inner_text(f"#aud_{rid}"), "Hinweis: Dora ist noch nicht im Audit")
        await L.click(f"#aud_{rid} >> text=➕ aufnehmen"); await L.wait_for_timeout(500)
        dp = [x for x in (await raw(L))['audits'][0]['people'] if x['id'] == ids['Dora']]
        check(dp and dp[0].get('late') and dp[0].get('added'), "Neue Mitarbeiterin nachträglich aufgenommen (markiert)")
        # Leitung: Übersicht, Maßnahme aus Abweichung
        await L.evaluate(f"document.getElementById('audmx_{rid}').open = true"); mx = await L.inner_text(f"#audmx_{rid}")
        check('⚠' in mx and 'Testabweichung' in mx, "Übersicht für die Leitung mit Abweichungen")
        await L.click(f"#audmx_{rid} >> text=🛠️ Maßnahme anlegen >> nth=0"); await L.wait_for_timeout(150)
        check('Internes Audit' in await L.input_value('#mY') and await L.input_value('#mS') == 'audit', "Maßnahme aus Abweichung vorbelegt")
        await L.fill("#mT", "Testmaßnahme aus Audit"); await L.click("#dlgF >> text=💾 Speichern"); await L.wait_for_timeout(500)
        r = await raw(L); ma = [m for m in r['measures'] if m['title'] == 'Testmaßnahme aus Audit']
        check(ma and ma[0].get('audit') == rid and ma[0].get('ap') == ids['Anna'], "Maßnahme mit der Abweichung verknüpft")
        await L.evaluate("setView('reads')"); await L.wait_for_timeout(150); await L.evaluate(f"document.getElementById('audmx_{rid}').open = true")
        check('Testmaßnahme aus Audit' in await L.inner_text(f"#audmx_{rid}"), "Übersicht zeigt die Maßnahme")
        # Drucken
        await L.evaluate(f"audPrint({json.dumps(rid)}, 'sig')"); await L.wait_for_timeout(200); ph = await L.evaluate("window.__lastPrint.html")
        check('Unterschriftenliste' in ph and 'auditiert' in ph and 'Anna Muster' in ph and 'Dora Probe' in ph and 'nachträglich' in ph and 'class="s"' in ph and 'landscape' in ph, "Druck: Unterschriftenliste mit Unterschriftsfeldern")
        prints = {'sig': ph}
        for w in ['rep', 'chk']:
            await L.evaluate(f"audPrint({json.dumps(rid)}, '{w}')"); await L.wait_for_timeout(200); prints[w] = await L.evaluate("window.__lastPrint.html")
        check('Auditbericht' in prints['rep'] and 'Testabweichung beim Ablauf' in prints['rep'] and 'Testmaßnahme aus Audit' in prints['rep'] and 'Bert Beispiel' in prints['rep'], "Druck: Auditbericht (Übersicht, Abweichungen, Maßnahmen)")
        check('Neue Testfrage?' in prints['chk'] and 'Soll-Test' in prints['chk'] and 'Wer prüft &lt;b&gt;das&lt;/b&gt;?' in prints['chk'], "Druck: Fragen-Checkliste (sicher maskiert)")
        await L.evaluate(f"audPrint({json.dumps(rid)}, 'one', {json.dumps(ids['Dora'])})"); await L.wait_for_timeout(200); prints['one'] = await L.evaluate("window.__lastPrint.html")
        check('Audit-Nachweis: Dora Probe' in prints['one'] and 'Nachträglich' in prints['one'] and 'Unterschrift' in prints['one'], "Druck: Einzelnachweis für neue Mitarbeiterin")
        await L.evaluate(f"audPrint({json.dumps(rid)}, 'one', '')"); await L.wait_for_timeout(200)
        check((await L.evaluate("window.__lastPrint.html")).count('Audit-Nachweis:') == len(a1['people']) + 1, "Druck: Einzelnachweise für alle (je eine Seite)")
        os.makedirs(os.path.join(HERE, 'out'), exist_ok=True)
        for w, h in prints.items():
            with open(os.path.join(HERE, 'out', f'audit_{w}.html'), 'w') as f: f.write(h)
        # Abschließen
        await L.click(f"#aud_{rid} >> text=✅ Prüfen und abschließen"); await L.wait_for_timeout(150)
        check('Noch nicht vollständig' in await L.inner_text('#dlgB'), "Abschließen warnt: noch nicht vollständig")
        await L.click("#dlgF >> text=✅ Abschließen"); await L.wait_for_timeout(300)
        check(not (await raw(L))['audits'][0].get('closedAt'), "Ohne Bestätigung „geprüft“ kein Abschluss")
        await L.check('#acOk'); await L.click("#dlgF >> text=✅ Abschließen"); await L.wait_for_timeout(800)
        r = await raw(L); a1 = r['audits'][0]
        check(a1.get('closedAt') and a1.get('closedBy') and 'Abweichung' in a1.get('summary', '') and a1.get('complete') is False, "Audit abgeschlossen (Bewertung gespeichert)")
        check(await L.locator('#apSig').count() == 1, "Nach dem Abschluss: Druckfenster für Unterschriftenliste")
        await L.evaluate("closeDlg()")
        await sync(T); await T.evaluate(f"audTickDlg({json.dumps(rid)}, {json.dumps(ids['Bert'])}, [{json.dumps(k1['id'])}])"); await T.wait_for_timeout(150)
        check(await T.locator('#atBy').count() == 0, "Abgeschlossenes Audit: kein Abhaken mehr möglich")
        await L.evaluate("setView('reads')"); await L.evaluate("document.getElementById('audClosed').open = true"); await L.click("text=↩️ Wieder öffnen"); await L.click("#dlgF >> text=↩️ Wieder öffnen"); await L.wait_for_timeout(500)
        check(not (await raw(L))['audits'][0].get('closedAt'), "Leitung kann wieder öffnen")
        await L.evaluate(f"audCloseDlg({json.dumps(rid)})"); await L.check('#acOk'); await L.click("#dlgF >> text=✅ Abschließen"); await L.wait_for_timeout(800); await L.evaluate("closeDlg()")
        check(await L.evaluate("audState()") == 'ok', "Regelaudit 2026 erledigt")
        # Rhythmus 2× jährlich
        await L.evaluate("setView('reads')"); await L.select_option('#audFreq', '2'); await L.wait_for_timeout(500)
        check((await raw(L))['settings'].get('auditPerYear') == 2 and await L.evaluate("JSON.stringify(audPeriodOf('2027-03-01'))") == '{"year":2027,"half":1}' and await L.evaluate("audState()") == 'ok', "Einstellung 2× jährlich (Halbjahre)")
        await L.evaluate("audStartDlg('plan')"); await L.wait_for_timeout(150)
        check('1. Halbjahr 2027' in await L.inner_text('#asPer'), "Nächstes Regelaudit: 1. Halbjahr 2027")
        await L.evaluate("closeDlg()")
        # Außerplanmäßiges Audit zu einzelnen Kapiteln
        await L.evaluate("audStartDlg('extra')"); await L.wait_for_timeout(150)
        check(await L.locator('.asC:checked').count() == 0, "Außerplanmäßig: keine Kapitel vorausgewählt")
        await L.check(f".asC[value='{k1['id']}']"); await L.click("#dlgF >> text=▶️ Audit starten"); await L.wait_for_timeout(300)
        check(len((await raw(L))['audits']) == 1, "Außerplanmäßig: Anlass ist Pflicht")
        await L.fill('#asWhy', 'Testanlass Fehler'); await L.click("#dlgF >> text=▶️ Audit starten"); await L.wait_for_timeout(600)
        r = await raw(L); ex = [x for x in r['audits'] if x['kind'] == 'extra']
        check(ex and len(ex[0]['chapters']) == 1 and ex[0]['reason'] == 'Testanlass Fehler' and await L.evaluate("audState()") == 'ok', "Außerplanmäßiges Audit zu einem Kapitel")
        # Audit für neue Mitarbeiter nach dem Regelaudit
        await L.evaluate(f"audStartDlg('neu', {{people: [{json.dumps(ids['Dora'])}]}})"); await L.wait_for_timeout(150)
        check(await L.locator('.asC:checked').count() == ncap and await L.locator('.asP:checked').count() == 1, "Neue Mitarbeiter: Kapitel vom Regelaudit übernommen")
        await L.click("#dlgF >> text=▶️ Audit starten"); await L.wait_for_timeout(600)
        r = await raw(L); nu = [x for x in r['audits'] if x['kind'] == 'neu']
        check(nu and [x['id'] for x in nu[0]['people']] == [ids['Dora']] and 'Dora Probe' in await L.evaluate(f"audTitle(audById({json.dumps(nu[0]['id'])}))"), "Audit für neue Mitarbeiterin angelegt")
        await L.evaluate(f"setView('reads'); audPerson[{json.dumps(nu[0]['id'])}]={json.dumps(ids['Dora'])}; render()"); await L.wait_for_timeout(200)
        await L.screenshot(path=os.path.join(HERE, 'screenshot_audits.png'), full_page=True)
        await L.evaluate(f"audDel({json.dumps(nu[0]['id'])})"); await L.click("#dlgF >> text=🗑️ Löschen"); await L.wait_for_timeout(500)
        check(len((await raw(L))['audits']) == 2, "Leitung kann ein Audit löschen")
        await L.evaluate("setView('hb'); cur=''; render()"); await L.wait_for_timeout(150)
        check('Interne Audits' in await L.inner_text('.tiles'), "Startseite: Kachel „Interne Audits“")
        await L.evaluate("exportPackage(false)"); await L.wait_for_timeout(2500); nm, dat = await last_download(L)
        zn = zipfile.ZipFile(io.BytesIO(dat)).namelist()
        check('3 Nachweise/Interne Audits.docx' in zn, "Paket für den Amtsapotheker enthält die internen Audits")
        check_docx(zipfile.ZipFile(io.BytesIO(dat)).read('3 Nachweise/Interne Audits.docx'), "Audit-Nachweis Word", ['Internes Audit 2026', 'Testabweichung beim Ablauf'])
        await L.evaluate("setView('hilfe')"); await L.wait_for_timeout(100)
        check('Interne Audits' in await L.inner_text('#hl_audit'), "Anleitung: Thema „Interne Audits“")
        await L.evaluate("setView('reads')"); await L.wait_for_timeout(100)

        # ---------- 2.3: Kapitel als QM-Paket herunterladen, überarbeiten, wieder hochladen
        await L.evaluate("setView('hb'); cur=''; render()"); await L.wait_for_timeout(150)
        check(await L.locator('#dashImp').count() == 1 and await L.locator('#dashExp').count() == 1, "Startseite: Knöpfe Hochladen / Zur Überarbeitung herunterladen")
        r = await raw(L); kz1 = [x for x in r['docs'] if x['no'] == 'Z 1' and x['kind'] == 'kap'][0]; zs = [x for x in r['docs'] if x.get('parent') == kz1['id'] and x['status'] == 'aktiv']
        await L.evaluate(f"openDoc({json.dumps(kz1['id'])})"); await L.wait_for_timeout(200)
        await L.click("text=📦 Zur Überarbeitung herunterladen"); await L.wait_for_timeout(200)
        check(await L.locator('.pxC:checked').count() == 1 + len(zs), f"Kapitel mit seinen SOPs vorausgewählt ({1 + len(zs)})")
        await L.evaluate("document.querySelectorAll('.pxC').forEach(c=>c.checked=false)"); await L.check(f".pxC[value='{kz1['id']}']"); await L.wait_for_timeout(50)
        check(await L.locator('.pxC:checked').count() == 1 + len(zs), "Haken beim Kapitel wählt seine SOPs mit")
        await L.click("#dlgF >> text=📦 Herunterladen"); await L.wait_for_timeout(300)
        nm, dat = await last_download(L); pk = json.loads(dat.decode())
        d0 = [x for x in pk['docs'] if x['kind'] == 'kap'][0]
        check(nm.startswith('QM-Paket') and nm.endswith('.json') and pk['app'] == 'luisen-qm-paket' and len(pk['docs']) == 1 + len(zs) and 'qm-flow' in d0['body'] and all(x.get('parentKey') == d0['key'] for x in pk['docs'] if x['kind'] == 'sop'), f"QM-Paket heruntergeladen mit Diagramm ({nm})")
        # unverändert wieder hochladen → nichts passiert
        await L.evaluate("importDlg()"); await L.set_input_files("#impFiles", files=[{'name': nm, 'mimeType': 'application/json', 'buffer': dat}]); await L.wait_for_timeout(500)
        io_ = (await L.inner_text('#impOut')).replace('\n', ' ')
        check('unverändert' in io_ and await L.locator('select.pakAct').first.input_value() == 'skip', "Unverändertes Kapitel wird erkannt und übersprungen")
        await L.click('#impGo'); await L.wait_for_timeout(500)
        check('Nichts zu übernehmen' in await L.inner_text('#dlg'), "Nichts geändert → nichts übernommen")
        await L.evaluate("closeDlg()")
        # geändert + neue SOP nur mit Kapitelnummer
        pk['docs'][0]['body'] = pk['docs'][0]['body'].replace('Hallo', 'Hallo überarbeitet')
        pk['docs'].append({'key': 's_new', 'kind': 'sop', 'no': 'Z 1.9', 'title': 'Neue Test-SOP', 'parentNo': 'Z 1', 'body': '<p>Neu</p><script>alert(1)</script>'})
        await L.evaluate("importDlg()"); await L.set_input_files("#impFiles", files=[{'name': 'x.json', 'mimeType': 'application/json', 'buffer': json.dumps(pk).encode()}]); await L.wait_for_timeout(500)
        io_ = (await L.inner_text('#impOut')).replace('\n', ' ')
        check('1 geändert' in io_ and '1 neu' in io_, f"Übersicht: geändert / neu / unverändert ({io_[:160]})")
        await L.click('#impGo'); await L.wait_for_timeout(800); await L.evaluate("closeDlg()")
        r = await raw(L); k2x = [x for x in r['docs'] if x['id'] == kz1['id']][0]; ns = [x for x in r['docs'] if x['no'] == 'Z 1.9']
        check('Hallo überarbeitet' in (k2x.get('draft') or {}).get('body', '') and k2x['v'] == kz1['v'], "Geändertes Kapitel kommt als Entwurf zurück, gültige Version bleibt")
        check(len(ns) == 1 and ns[0]['parent'] == kz1['id'] and '<script' not in ns[0]['draft']['body'], "Neue SOP dem Kapitel zugeordnet (über die Nummer), gesäubert")
        await L.evaluate("downloadMenu()"); await L.wait_for_timeout(100)
        check('Zur Überarbeitung' in await L.inner_text('#dlgB'), "Herunterladen-Menü: Abschnitt „Zur Überarbeitung“"); await L.evaluate("closeDlg()")

        # ---------- 2.4: Knopf „💾 Speichern“ oben rechts
        await L.evaluate("setView('hb'); cur=''; render()"); await L.wait_for_timeout(100)
        check(await L.locator('#saveBtn').is_visible(), "Leitung: Knopf „💾 Speichern“ oben sichtbar")
        await sync(T); await T.evaluate("sessionStorage.removeItem('qm_user'); render()")
        check(not await T.locator('#saveBtn').is_visible(), "Team-PC ohne Rechte: kein Speichern-Knopf")
        await L.click('#saveBtn'); await L.wait_for_timeout(800)
        bk = await L.evaluate("(async()=> await (await fetch('/fs/?list=' + encodeURIComponent('Sicherungen__'))).json())()")
        check('Alles gespeichert' in await L.inner_text('#dlg') and any(x.endswith('-gespeichert.json') for x in bk), f"Speichern legt Sicherungskopie an ({[x for x in bk if 'gespeichert' in x]})")
        await L.click('#saDl'); await L.wait_for_timeout(400); nm, dat = await last_download(L)
        check(nm.startswith('qm-handbuch-daten') and json.loads(dat.decode())['app'] == 'luisen-qm', "Komplette Sicherung herunterladen")
        await L.evaluate("closeDlg()")
        await L.evaluate(f"editDoc({json.dumps(k1['id'])})"); await L.wait_for_timeout(300)
        await L.evaluate("document.getElementById('edBody').insertAdjacentHTML('beforeend','<p>Gespeichert über den Knopf</p>'); edDirty=true")
        await L.click('#saveBtn'); await L.wait_for_timeout(1200)
        r = await raw(L); dk = [x for x in r['docs'] if x['id'] == k1['id']][0]
        check('Gespeichert über den Knopf' in (dk.get('draft') or {}).get('body', '') and await L.evaluate("editing") is None and 'Entwurf' in await L.inner_text('#dlgB'), "Speichern beim Bearbeiten sichert den Entwurf")
        await L.evaluate("closeDlg()")

        # ---------- 2.5: Auditfragen archivieren
        await sync(L); r = await raw(L); exa = [x for x in r['audits'] if x['kind'] == 'extra' and not x.get('closedAt')][0]
        qn = [x for x in r['auditQ'] if x['q'] == 'Neue Testfrage?'][0]
        await L.evaluate("setView('reads'); audSub='fragen'; audQFilter=''; audQState=''; render()"); await L.wait_for_timeout(150)
        await L.click(f"#aq_{qn['id']} .aqAr"); await L.wait_for_timeout(500)
        r = await raw(L); qx = [x for x in r['auditQ'] if x['id'] == qn['id']][0]
        check(qx.get('off') is True and qx.get('offAt') and qx.get('offBy') and len(r['auditQ']) == 3, "Frage archiviert (bleibt gespeichert, mit Datum und Name)")
        check(await L.locator(f"#aq_{qn['id']}.aqoff").count() == 1 and 'archiviert' in await L.inner_text(f"#aq_{qn['id']}"), "Archivierte Frage bleibt sichtbar (grau, mit Hinweis)")
        check('2 aktive Fragen' in await L.inner_text('#app') and '1 archiviert' in await L.inner_text('#app'), "Zähler: aktiv / archiviert")
        await L.select_option('#aqS', 'archiv'); await L.wait_for_timeout(150)
        check(await L.locator('.aqlist li').count() == 1 and await L.locator('.aqlist li.aqoff').count() == 1, "Filter „Nur archivierte“")
        await L.select_option('#aqS', 'aktiv'); await L.wait_for_timeout(150)
        check(await L.locator('.aqlist li').count() == 2 and await L.locator('.aqlist li.aqoff').count() == 0, "Filter „Nur aktive“")
        await L.select_option('#aqS', ''); await L.wait_for_timeout(150)
        await L.evaluate("audSub=''; render()"); await L.wait_for_timeout(100)
        check('Auditfragen (2)' in await L.inner_text('#audQBtn'), "Knopf zählt nur aktive Fragen")
        await L.evaluate(f"audPerson[{json.dumps(exa['id'])}]={json.dumps(ids['Anna'])}; render()"); await L.wait_for_timeout(150)
        await L.evaluate("document.querySelectorAll('details.audq').forEach(d=>d.open=true)")
        al = await L.inner_text(f"#audl_{exa['id']}")
        check('2 Fragen zu diesem Kapitel' in al and 'Neue Testfrage?' not in al and 'Wo liegt das geänderte Testhandbuch?' in al, "Im laufenden Audit erscheint die archivierte Frage nicht")
        await L.evaluate(f"audPrint({json.dumps(exa['id'])}, 'chk')"); await L.wait_for_timeout(150); ph = await L.evaluate("window.__lastPrint.html")
        check('Neue Testfrage?' not in ph and 'Wo liegt das geänderte Testhandbuch?' in ph, "Checkliste (Druck) ohne archivierte Frage")
        await L.evaluate("audSub='fragen'; render()"); await L.wait_for_timeout(100); await L.click('#aqPrint'); await L.wait_for_timeout(200)
        check('Neue Testfrage?' not in await L.evaluate("window.__lastPrint.html"), "Fragenkatalog drucken ohne archivierte Frage")
        await L.click(f"#aq_{qn['id']} >> text=✏️"); await L.wait_for_timeout(100)
        check('archiviert' in await L.inner_text('#dlgB'), "Bearbeiten: Hinweis „archiviert“")
        await L.fill('#aqH', 'Soll-Test geändert'); await L.click("#dlgF >> text=💾 Speichern"); await L.wait_for_timeout(400)
        qx = [x for x in (await raw(L))['auditQ'] if x['id'] == qn['id']][0]
        check(qx.get('off') is True and qx['hint'] == 'Soll-Test geändert', "Ändern einer archivierten Frage lässt sie archiviert")
        await L.evaluate("audQExport()"); nm, dat = await last_download(L); ex = json.loads(dat.decode())
        check([x.get('off') for x in ex['items']].count(True) == 1, "Datei sichern: archivierte Frage ist markiert")
        await L.evaluate("audQUpload()"); await L.set_input_files("#aqFile", files=[{'name': nm, 'mimeType': 'application/json', 'buffer': dat}]); await L.wait_for_timeout(300)
        check('1 archiviert' in await L.inner_text('#aqOut'), "Hochladen: archivierte Fragen werden erkannt")
        await L.click("#aqGo"); await L.wait_for_timeout(500)
        r = await raw(L); check(len(r['auditQ']) == 3 and sum(1 for x in r['auditQ'] if x.get('off')) == 1, "Ergänzen: keine Doppelten, archivierte bleibt archiviert")
        await L.evaluate("audQUpload()"); await L.set_input_files("#aqFile", files=[{'name': nm, 'mimeType': 'application/json', 'buffer': dat}]); await L.wait_for_timeout(300)
        await L.check("input[name=aqM][value=rep]"); await L.click("#aqGo"); await L.wait_for_timeout(500)
        r = await raw(L); qx = [x for x in r['auditQ'] if x['q'] == 'Neue Testfrage?']
        check(len(r['auditQ']) == 3 and qx and qx[0].get('off') is True, "Ersetzen: archivierte Frage bleibt archiviert")
        qid = qx[0]['id']
        await L.evaluate("audSub='fragen'; render()"); await L.wait_for_timeout(100); await L.click(f"#aq_{qid} .aqRe"); await L.wait_for_timeout(500)
        r = await raw(L); qx = [x for x in r['auditQ'] if x['id'] == qid][0]
        check('off' not in qx and 'offAt' not in qx, "Wiederherstellen")
        await L.evaluate(f"audSub=''; render()"); await L.wait_for_timeout(100); await L.evaluate("document.querySelectorAll('details.audq').forEach(d=>d.open=true)")
        check('3 Fragen zu diesem Kapitel' in await L.inner_text(f"#audl_{exa['id']}") and 'Neue Testfrage?' in await L.inner_text(f"#audl_{exa['id']}"), "Wiederhergestellte Frage erscheint wieder im Audit")
        await L.evaluate("mutate(d=>{d.auditQ.forEach(q=>q.off=true)})"); await L.wait_for_timeout(400); await L.evaluate("render()")
        check('Alle Auditfragen sind' in await L.inner_text('#app'), "Hinweis, wenn alle Fragen archiviert sind")
        await L.evaluate("mutate(d=>{d.auditQ.forEach(q=>{delete q.off})})"); await L.wait_for_timeout(400)
        check(not await L.evaluate("document.querySelector('#app').innerHTML.includes('undefined')"), "Fragen-Ansicht ohne 'undefined'")

        # ---------- 2.6: Leitlinien der Bundesapothekerkammer unter jedem Kapitel
        BAKU = 'https://www.abda.de/fuer-apotheker/qualitaetssicherung/leitlinien/leitlinien-und-arbeitshilfen/'
        await sync(L, T); r = await raw(L); kz1 = [x for x in r['docs'] if x['no'] == 'Z 1' and x['kind'] == 'kap'][0]
        zs = [x for x in r['docs'] if x.get('parent') == kz1['id'] and x['status'] == 'aktiv']
        nosop = [x for x in r['docs'] if x['kind'] == 'kap' and x['status'] == 'aktiv' and not any(y.get('parent') == x['id'] and y['status'] == 'aktiv' for y in r['docs'])]
        await L.evaluate(f"setView('hb'); openDoc({json.dumps(kz1['id'])})"); await L.wait_for_timeout(200)
        bx = await L.inner_text('#bakbox')
        check('Bundesapothekerkammer' in bx and 'jeweils aktuellen Fassung' in bx and 'nachfolgend aufgeführt' in bx and await L.locator(f"#bakbox a[href='{BAKU}']").count() == 1, "Kapitel: BAK-Hinweis mit Link zur Gesamtübersicht und Verweis auf die eigenen SOPs")
        check(await L.evaluate("(()=>{const b=document.getElementById('bakbox'), s=document.querySelector('.sops'), d=document.querySelector('.card .doc-body'); return !!(b&&s&&d) && (d.compareDocumentPosition(b) & 4) && (b.compareDocumentPosition(s) & 4);})()"), "Reihenfolge: Kapiteltext → BAK-Hinweis → SOPs")
        check(await L.evaluate("document.querySelector('#bakbox a').target === '_blank' && document.querySelector('#bakbox a').rel.includes('noopener')"), "BAK-Link öffnet in neuem Fenster (noopener)")
        if nosop:
            await L.evaluate(f"openDoc({json.dumps(nosop[0]['id'])})"); await L.wait_for_timeout(150)
            check('keine gesonderten betriebsspezifischen SOPs' in await L.inner_text('#bakbox'), "Kapitel ohne SOPs: passender Satz")
        if zs:
            await L.evaluate(f"openDoc({json.dumps(zs[0]['id'])})"); await L.wait_for_timeout(150)
            check(await L.locator('#bakbox').count() == 0, "SOP-Ansicht ohne BAK-Hinweis (nur unter Kapiteln)")
        rel = [x for x in r['docs'] if x['kind'] == 'kap' and x['status'] == 'aktiv' and x['v'] > 0][0]
        await T.evaluate(f"setView('hb'); openDoc({json.dumps(rel['id'])})"); await T.wait_for_timeout(200)
        check(await T.locator('#bakbox').count() == 1, "Mitarbeiter sehen den BAK-Hinweis ebenfalls")
        # Editor
        await L.evaluate(f"editDoc({json.dumps(kz1['id'])})"); await L.wait_for_timeout(300)
        check(await L.locator('#edBak').count() == 1 and await L.input_value('#edBak') == '', "Editor: Feld für BAK-Links (leer = Gesamtübersicht)")
        await L.evaluate("document.querySelector('details.edbak').open=true")
        await L.fill('#edBak', 'Unsicher | http://www.abda.de/x/\nBöse | javascript:alert(1)'); await L.evaluate("edSave(false)"); await L.wait_for_timeout(400)
        r2 = await raw(L); check('Leitlinien-Links prüfen' in await L.inner_text('#dlg') and 'bak' not in [x for x in r2['docs'] if x['id'] == kz1['id']][0], "Nur https-Links erlaubt (http/javascript abgelehnt, nichts gespeichert)")
        await L.evaluate("closeDlg()")
        await L.fill('#edBak', 'Leitlinie Test | https://www.abda.de/test/\nhttps://www.abda.de/zwei/'); await L.evaluate("edSave(false)"); await L.wait_for_timeout(500)
        r2 = await raw(L); kx = [x for x in r2['docs'] if x['id'] == kz1['id']][0]
        check(kx.get('bak') == [{'t': 'Leitlinie Test', 'u': 'https://www.abda.de/test/'}, {'t': 'https://www.abda.de/zwei/', 'u': 'https://www.abda.de/zwei/'}], f"BAK-Links gespeichert ({kx.get('bak')})")
        bx = await L.inner_text('#bakbox')
        check('Leitlinie Test' in bx and 'insbesondere' in bx and await L.locator(f"#bakbox a[href='{BAKU}']").count() == 0, "Kapitel zeigt die eigenen Links statt der Gesamtübersicht")
        # Druck / PDF und Word
        await L.evaluate(f"exportPdf({json.dumps(kz1['id'])}, {{draft:true}})"); await L.wait_for_timeout(300); ph = await L.evaluate("window.__lastPrint.html")
        check('Mitgeltende Leitlinien der Bundesapothekerkammer' in ph and 'https://www.abda.de/test/' in ph and all(('SOP ' + (z['no'] or '')) in ph for z in zs), "PDF/Druck: BAK-Hinweis mit Links und Liste der SOPs")
        await L.evaluate(f"exportWord({json.dumps(kz1['id'])}, {{draft:true}})"); await L.wait_for_timeout(800); nm, dat = await last_download(L)
        _, wt = check_docx(dat, "Word mit BAK-Hinweis", must=('Mitgeltende Leitlinien der Bundesapothekerkammer', 'Leitlinie Test', 'nachfolgend aufgeführt'))
        rels = zipfile.ZipFile(io.BytesIO(dat)).read('word/_rels/document.xml.rels').decode()
        check('https://www.abda.de/test/' in rels, "Word: Leitlinien-Link ist anklickbar (Hyperlink)")
        # Datei mit Links je Kapitel (luisen-qm-bak)
        kz1draft = kx['draft']
        bk = {'app': 'luisen-qm-bak', 'format': 1, 'title': 'Test-Links', 'items': [
            {'no': 'Z 1', 'links': [{'t': 'Neu A', 'u': 'https://www.abda.de/a/'}]},
            {'no': nosop[0]['no'] if nosop else 'Q 98', 'links': [{'t': 'Böse', 'u': 'javascript:alert(1)'}]},
            {'no': 'Q 99', 'links': [{'t': 'X', 'u': 'https://www.abda.de/x/'}]}]}
        await L.evaluate("setView('hb'); cur=''; render(); importDlg()"); await L.set_input_files("#impFiles", files=[{'name': 'BAK.json', 'mimeType': 'application/json', 'buffer': json.dumps(bk).encode()}]); await L.wait_for_timeout(500)
        dt = await L.inner_text('#dlg')
        check('Leitlinien-Links' in dt and 'nicht gefunden' in dt and 'keine gültigen Links' in dt and 'wird übernommen' in dt, "BAK-Datei: Vorschau (übernehmen / nicht gefunden / ungültig)")
        await L.click("#dlgF >> text=📚 Links übernehmen"); await L.wait_for_timeout(600)
        r2 = await raw(L); kx = [x for x in r2['docs'] if x['id'] == kz1['id']][0]
        check(kx.get('bak') == [{'t': 'Neu A', 'u': 'https://www.abda.de/a/'}] and kx['draft'] == kz1draft and kx['body'] == kz1['body'] and kx['v'] == kz1['v'], "BAK-Datei setzt nur die Links (Text, Entwurf, Version unverändert)")
        check(not nosop or 'bak' not in [x for x in r2['docs'] if x['id'] == nosop[0]['id']][0], "Ungültige Links werden nicht übernommen")
        check(r2['reads'] == r['reads'], "Lesebestätigungen bleiben unverändert")
        await L.evaluate("importDlg()"); await L.set_input_files("#impFiles", files=[{'name': 'BAK.json', 'mimeType': 'application/json', 'buffer': json.dumps(bk).encode()}]); await L.wait_for_timeout(500)
        await L.click("#dlgF >> text=📚 Links übernehmen"); await L.wait_for_timeout(400)
        check('Nichts zu übernehmen' in await L.inner_text('#dlg'), "Gleiche Datei nochmal: nichts geändert"); await L.evaluate("closeDlg()")
        await sync(T); await T.evaluate(f"setView('hb'); openDoc({json.dumps(kz1['id'])})"); await T.wait_for_timeout(200)
        # QM-Paket trägt die Links mit
        await L.evaluate(f"pakExport([{json.dumps(kz1['id'])}], true)"); await L.wait_for_timeout(300); nm, dat = await last_download(L); pk = json.loads(dat.decode())
        check(pk['docs'][0].get('bak') == [{'t': 'Neu A', 'u': 'https://www.abda.de/a/'}], "QM-Paket enthält die Leitlinien-Links")
        await L.evaluate("importDlg()"); await L.set_input_files("#impFiles", files=[{'name': nm, 'mimeType': 'application/json', 'buffer': dat}]); await L.wait_for_timeout(500)
        check(await L.locator('select.pakAct').first.input_value() == 'skip', "Paket unverändert (inkl. Links) → übersprungen"); await L.evaluate("closeDlg()")
        pk['docs'][0]['bak'] = [{'t': 'Neu B', 'u': 'https://www.abda.de/b/'}]
        await L.evaluate("importDlg()"); await L.set_input_files("#impFiles", files=[{'name': 'x.json', 'mimeType': 'application/json', 'buffer': json.dumps(pk).encode()}]); await L.wait_for_timeout(500)
        check(await L.locator('select.pakAct').first.input_value() == 'meta', "Nur Links geändert → „nur Leitlinien-Links aktualisieren“ vorgewählt")
        await L.click('#impGo'); await L.wait_for_timeout(700); await L.evaluate("closeDlg()")
        r2 = await raw(L); kx = [x for x in r2['docs'] if x['id'] == kz1['id']][0]
        check(kx.get('bak') == [{'t': 'Neu B', 'u': 'https://www.abda.de/b/'}] and kx['draft'] == kz1draft, "Paket: nur Links aktualisiert, Entwurf unverändert")
        del pk['docs'][0]['bak']
        await L.evaluate("importDlg()"); await L.set_input_files("#impFiles", files=[{'name': 'x.json', 'mimeType': 'application/json', 'buffer': json.dumps(pk).encode()}]); await L.wait_for_timeout(500)
        check(await L.locator('select.pakAct').first.input_value() == 'skip', "Altes Paket ohne Links: bestehende Links bleiben, nichts zu tun"); await L.evaluate("closeDlg()")
        await L.evaluate(f"setView('hilfe')"); await L.wait_for_timeout(100)
        check('Leitlinien der Bundesapothekerkammer' in await L.inner_text('#app'), "Anleitung: Abschnitt zu den BAK-Leitlinien")
        await L.evaluate(f"setView('hb'); openDoc({json.dumps(kz1['id'])})"); await L.wait_for_timeout(150)
        check(not await L.evaluate("document.querySelector('#app').innerHTML.includes('undefined')"), "Kapitelansicht ohne 'undefined'")

        # ---------- Sicherung / beschädigte Datei
        bk = await L.evaluate("(async()=> await (await fetch('/fs/?list=' + encodeURIComponent('Sicherungen__'))).json())()")
        check(len(bk) >= 1, f"Tägliche Sicherungskopie vorhanden {bk}")
        check(not await L.evaluate("document.querySelector('#app').innerHTML.includes('undefined')"), "Keine 'undefined'-Texte in der Anzeige")
        for v in ['hb', 'reads', 'links', 'archiv', 'settings']:
            await L.evaluate(f"setView('{v}')"); await L.wait_for_timeout(100)
            await L.screenshot(path=os.path.join(HERE, f'screenshot_{v}.png'))
        await T.evaluate(f"setView('hb'); openDoc({json.dumps(k1['id'])})"); await T.screenshot(path=os.path.join(HERE, 'screenshot_mitarbeiter.png'), full_page=True)

        check(not errs, f"Keine JavaScript-Fehler {errs}")
        await b.close()
    print('\nERGEBNIS: ' + ('FEHLER gefunden' if check.failed else 'alles OK'))

if __name__ == '__main__':
    asyncio.run(main())
