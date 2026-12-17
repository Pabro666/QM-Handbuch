"""Erzeugt Test-Word-Dateien (nur erfundene Inhalte) in tests/out/."""
import os, io
from docx import Document
from docx.shared import Pt, Cm
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)

def link(par, url, text):
    rid = par.part.relate_to(url, 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink', is_external=True)
    h = OxmlElement('w:hyperlink'); h.set(qn('r:id'), rid)
    r = OxmlElement('w:r'); t = OxmlElement('w:t'); t.text = text; r.append(t); h.append(r); par._p.append(h)

def kap1():
    d = Document()
    d.add_heading('1 Einleitung', 1)
    p = d.add_paragraph('Dieses Handbuch gilt für ')
    p.add_run('alle Mitarbeiter').bold = True
    p.add_run(' der Testapotheke. ')
    p.add_run('Kursiv').italic = True
    d.add_heading('Geltungsbereich', 2)
    for t in ['Offizin', 'Labor', 'Lager']: d.add_paragraph(t, style='List Bullet')
    for t in ['Erster Schritt', 'Zweiter Schritt']: d.add_paragraph(t, style='List Number')
    d.add_heading('Tabelle', 2)
    tb = d.add_table(rows=3, cols=3); tb.style = 'Table Grid'
    tb.cell(0, 0).text = 'Bereich'; tb.cell(0, 1).text = 'Wer'; tb.cell(0, 2).text = 'Wann'
    a = tb.cell(1, 0).merge(tb.cell(2, 0)); a.text = 'Rezeptur'
    tb.cell(1, 1).text = 'Anna'; tb.cell(1, 2).text = 'täglich'
    b = tb.cell(2, 1).merge(tb.cell(2, 2)); b.text = 'Bert immer'
    p = d.add_paragraph('Mehr unter '); link(p, 'https://www.example.org/qm', 'Beispielseite'); p.add_run('.')
    img = Image.new('RGB', (300, 120), (31, 42, 68)); bio = io.BytesIO(); img.save(bio, 'PNG'); bio.seek(0)
    d.add_picture(bio, width=Cm(5))
    d.add_paragraph('Sonderzeichen: Größe < 5 & „Anführung“ ÄÖÜß €')
    d.save(os.path.join(OUT, 'QM 01 Einleitung.docx'))

def kap2():
    d = Document(); d.add_heading('2 Personal', 1); d.add_paragraph('Regeln für das Personal.'); d.save(os.path.join(OUT, '02 Personal.docx'))

def sop21():
    d = Document(); d.add_heading('Einarbeitung', 1); d.add_paragraph('Neue Mitarbeiter werden eingearbeitet.'); d.save(os.path.join(OUT, 'SOP 2.1 Einarbeitung.docx'))

kap1(); kap2(); sop21()
open(os.path.join(OUT, 'Alt.doc'), 'wb').write(b'\xd0\xcf\x11\xe0 alt')
print('ok')
