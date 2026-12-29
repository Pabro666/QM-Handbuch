"""Test 3.5: Word-Dokumente bei den Arbeitshilfen (nur Erfundenes)."""
import asyncio, os, io
import docx as pydocx
from PIL import Image
from playwright.async_api import async_playwright
from test_qm import open_pc, sync, raw, check, CHROME, HERE
from test_stufe3 import btn, app_text, dlg_text, dlg_open, last_print, flash_txt

def mk(txt, pic=False):
    d = pydocx.Document(); d.add_heading('Ablauf', 1); d.add_paragraph(txt)
    for t in ['Kasse öffnen', 'Beleg drucken']: d.add_paragraph(t, style='List Number')
    t = d.add_table(rows=2, cols=2); t.style = 'Table Grid'; t.cell(0, 0).text = 'Wer'; t.cell(0, 1).text = 'Wann'; t.cell(1, 0).text = 'PKA'; t.cell(1, 1).text = 'morgens'
    if pic: b = io.BytesIO(); Image.new('RGB', (200, 80), (31, 77, 58)).save(b, 'PNG'); b.seek(0); d.add_picture(b)
    o = io.BytesIO(); d.save(o); return o.getvalue()
F = lambda n, b: {'name': n, 'mimeType': 'application/octet-stream', 'buffer': b}

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME) if CHROME else await p.chromium.launch(); errs = []
        L = await open_pc(b, 'http://localhost:8765', 'Leitung', errs); T = await open_pc(b, 'http://127.0.0.1:8765', 'Mitarbeiter', errs)
        w = lambda pg, ms=400: pg.wait_for_timeout(ms)
        helps = lambda: L.evaluate("data.helps")
        has = lambda pg, path: pg.evaluate(f"dfRead({path!r}, AH_DIR).then(b => b.byteLength, () => 0)")
        # Hochladen durch Mitarbeiter
        await T.evaluate("setView('ah')"); check('Formulare' in await app_text(T) and 'Ausfüllen' in await app_text(T), "Hinweis auf Formulare"); await T.click("button:has-text('Word-Dokument hochladen')"); await btn(T, 'Hochladen'); check('auswählen' in await flash_txt(T), "Datei ist Pflicht")
        await T.set_input_files('#auF', files=[F('Kassensturz <b>neu</b>.docx', mk('Zählen <script>window.X=1</script> Sonnenblume', True))]); await T.fill('#auC', 'Kasse'); await btn(T, 'Hochladen'); await w(T, 1200)
        h = (await raw(T))['helps']; check(len(h) == 1 and h[0]['title'] == 'Kassensturz <b>neu</b>' and h[0]['cat'] == 'Kasse' and 'Sonnenblume' in h[0]['text'] and 'html' not in h[0] and h[0]['text'].startswith('Ablauf Zählen') and 'Wer Wann PKA' in h[0]['text'], "Mitarbeiter lädt hoch; nur Suchtext in den Daten")
        tx = await T.inner_text('#ahDoc'); check('Sonnenblume' in tx and await T.locator('#ahDoc table').count() == 1 and await T.locator('#ahDoc img').count() == 1 and await T.locator('#ahDoc ol li').count() == 2 and await T.evaluate('window.X') is None, "Inhalt direkt lesbar: Liste, Tabelle, Bild, nichts wird ausgeführt"); await T.screenshot(path=os.path.join(HERE, 'screenshot_s9_doc.png'))
        check(await has(T, h[0]['file']['path']) > 1000, "Original liegt im Ordner")
        await T.click("button:has-text('Word-Datei öffnen')"); await w(T); check(await T.evaluate("window.__lastDownload.size") == h[0]['file']['size'], "Original lässt sich herunterladen")
        # Fehlerfälle, mehrere auf einmal
        await T.evaluate("ahOpen(''); ahUpDlg()"); await T.set_input_files('#auF', files=[F('Alt.doc', b'x'), F('Kaputt.docx', b'kein zip'), F('x.exe', b'MZ'), F('leer.docx', b''), F('Kassensturz <b>neu</b>.docx', mk('a')), F('Lager.docx', mk('Regal Tulpe')), F('Labor.docx', mk('Waage'))]); await btn(T, 'Hochladen'); await w(T, 1500)
        m = await dlg_text(T); check(all(k in m for k in ['Alt.doc', 'Speichern unter', 'Kaputt.docx', 'x.exe', 'leer', 'gibt es schon']) and len((await raw(T))['helps']) == 3, "Zwei gute angelegt, fünf mit Begründung abgelehnt"); await T.evaluate("closeDlg()")
        # Liste, Suche
        await T.evaluate("ahQ='tulpe'; SM.ah='both'; ahList()"); check(await T.locator('.ahrow').count() == 1 and await T.locator('.dfsnip mark').count() == 1, "Suche im Dokument-Inhalt mit Fundstelle"); await T.evaluate("SM.ah='name'; ahList()"); check(await T.locator('.ahrow').count() == 0, "Nur im Namen: kein Treffer"); await T.evaluate("SM.ah='both'; ahQ=''; render()"); await T.screenshot(path=os.path.join(HERE, 'screenshot_s9_liste.png'))
        # anderer PC, neue Fassung
        await sync(L, T); await sync(T, L); ID = h[0]['id']; await L.evaluate(f"view='ah'; ahOpen('{ID}')"); await w(L, 700); check('Sonnenblume' in await L.inner_text('#ahDoc'), "Am anderen PC lesbar")
        await T.evaluate(f"view='ah'; ahOpen('{ID}'); ahDlg('{ID}')"); check(await T.locator('#ahS').count() == 0, "Keine Schritte bei Word-Dokumenten"); await T.fill('#ahT', 'Kassensturz'); await T.set_input_files('#ahF', files=[F('v2.docx', mk('Zweite Fassung Rose'))]); await btn(T, 'Speichern'); await w(T, 1000)
        x = (await raw(T))['helps'][0]; check(x['title'] == 'Kassensturz' and x['file']['fname'] == 'v2.docx' and len(x['hist']) == 1 and x['hist'][0]['file']['path'] == h[0]['file']['path'] and 'Rose' in await T.inner_text('#ahDoc'), "Neue Fassung, alte im Verlauf"); check(await has(T, h[0]['file']['path']) > 0, "Alte Datei bleibt")
        await T.evaluate(f"ahDlg('{ID}')"); await T.fill('#ahN', 'Tipp: ruhig zählen'); await btn(T, 'Speichern'); await w(T, 600); x = (await raw(T))['helps'][0]; check(x['notes'].startswith('Tipp') and x['file']['fname'] == 'v2.docx' and 'Tipp: ruhig' in await app_text(T), "Nur Angaben geändert: Datei bleibt")
        await T.evaluate(f"ahDlg('{ID}')"); await T.set_input_files('#ahF', files=[F('k.docx', b'kaputt')]); await btn(T, 'Speichern'); await w(T, 500); check('nicht lesen' in await dlg_text(T) and (await raw(T))['helps'][0]['file']['fname'] == 'v2.docx', "Beschädigte neue Fassung ändert nichts"); await T.evaluate("closeDlg()")
        await sync(L, T); await sync(T, L); await L.evaluate("render()"); await w(L, 700); check('Rose' in await L.inner_text('#ahDoc'), "Anderer PC zeigt die neue Fassung")
        await L.evaluate(f"ahHist('{ID}')"); await L.locator('#dlgB details').last.evaluate("e => e.open = true"); await L.locator('#dlgB details').last.locator("button:has-text('Öffnen')").click(); await w(L); check(await L.evaluate("window.__lastDownload.size") == h[0]['file']['size'], "Frühere Fassung lässt sich öffnen"); await L.locator('#dlgB details').last.locator("button:has-text('wiederherstellen')").click(); await w(L, 900)
        x = (await raw(L))['helps'][0]; check(x['file']['path'] == h[0]['file']['path'] and 'Sonnenblume' in x['text'] and len(x['hist']) == 3 and 'Sonnenblume' in await L.inner_text('#ahDoc'), "Frühere Fassung wiederhergestellt")
        # Drucken, Paket
        await L.evaluate(f"ahPdf('{ID}')"); await w(L, 600)
        if await dlg_open(L): await L.click('#dlgF button.gold'); await w(L, 500)
        pr = await last_print(L); check('Sonnenblume' in pr and 'Tipps und Hinweise' not in pr and 'nicht verbindlich' in pr and '<script>window' not in pr, "Druck mit Inhalt und Hinweis")
        s = await L.evaluate("helpsSection()"); check('Sonnenblume' in s['html'] and 'Tulpe' in s['html'], "Im Amtsapotheker-Paket enthalten"); by = await L.evaluate("(async () => Array.from(new Uint8Array(await (await buildDocx([await helpsSection()], {title:'x'})).arrayBuffer())))()"); dd = pydocx.Document(io.BytesIO(bytes(by))); check(any('Sonnenblume' in q.text for q in dd.paragraphs) and len(dd.inline_shapes) == 1, "Word-Nachweis lesbar, mit Bild")
        # geschriebene Arbeitshilfe unverändert, Rechte, fehlende Datei, Löschen
        await T.evaluate("ahOpen(''); ahDlg()"); await T.fill('#ahT', 'Normal'); await T.fill('#ahS', 'eins\nzwei'); check(await T.locator('#ahF').count() == 0, "Selbst geschriebene: kein Dateifeld"); await btn(T, 'Speichern'); await w(T, 600); check(await T.locator('.ahsteps li').count() == 2, "Selbst geschriebene Arbeitshilfe wie bisher")
        await T.evaluate(f"ahDel('{ID}')"); check(not await dlg_open(T), "Mitarbeiter können nicht löschen")
        x = (await raw(L))['helps']; await L.evaluate(f"dfRemove({x[1]['file']['path']!r}, AH_DIR)"); await w(L); await L.evaluate(f"AH_DOC.clear(); ahOpen('{x[1]['id']}')"); await w(L, 600); check('nicht gefunden' in await L.inner_text('#ahDoc'), "Fehlende Datei: klare Meldung"); s = await L.evaluate("helpsSection()"); check('Tulpe' in s['html'], "Paket enthält dann wenigstens den Text")
        ps = list({q['file']['path'] for q in [x[0], *x[0]['hist']]}); await L.evaluate(f"ahDel('{ID}')"); check('früheren Fassungen' in await dlg_text(L), "Warnung vor dem Löschen"); await btn(L, 'Löschen'); await w(L, 900); check(len(ps) == 2 and len((await raw(L))['helps']) == 3 and [await has(L, q) for q in ps] == [0, 0], "Löschen entfernt auch die Dateien")
        n = await L.evaluate("normData({helps:[{id:'a', title:'A', file:{path:'../x'}}, {id:'b', title:'B', file:'q', hist:[{file:{path:5}}]}, {id:'c', title:'C', file:{path:'ok.docx'}}]}).helps.map(h => [!!h.file, h.text])"); check(n == [[False, None], [False, None], [True, '']], f"Beschädigte Daten werden bereinigt {n}")
        await L.evaluate("setView('dfl')"); await w(L); check('Arbeitshilfen' in await app_text(L), "Hinweis auch bei den Formularen")
        check(not errs, f"Keine JavaScript-Fehler {errs}")
        await b.close()
    print('\nERGEBNIS: ' + ('FEHLER gefunden' if check.failed else 'alles OK'))

if __name__ == '__main__':
    asyncio.run(main())
