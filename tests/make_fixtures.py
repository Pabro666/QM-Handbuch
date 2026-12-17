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

def letters():
    d = Document(); d.add_paragraph('Qualitätsmanagement Handbuch')
    for t in ['Kapitel A\tEinführung', 'A 1 Vorwort', 'Kapitel B\tFührungsaspekte', 'B 1 Politik', 'Kapitel D\tUnterstützende Prozesse und', '\tRahmenbedingungen', 'D 1 Prüfungen']: d.add_paragraph(t)
    d.save(os.path.join(OUT, 'A_0_Inhaltsverzeichnis.docx'))
    d = Document(); d.add_paragraph('Inhalt:'); d.add_paragraph('A 1.1 Vorwort\t2'); d.add_paragraph('A 1.2 Leitsprüche\t3'); d.add_paragraph('')
    d.add_heading('A 1.1 Vorwort', 1); d.add_paragraph('Die Testapotheke ist ein Traditionsunternehmen.'); d.add_heading('A 1.2 Leitsprüche', 1); d.add_paragraph('Gemeinsam sind wir stark – Seite 2')
    d.save(os.path.join(OUT, 'A_1_Vorwort_und_Organigramm.docx'))
    d = Document(); d.add_heading('C10 Dienstleistungen', 1); d.add_paragraph('Pharmazeutische Dienstleistungen der Testapotheke.'); d.save(os.path.join(OUT, 'C10_Pharmazeutische_Dienstleistungen.docx'))
    impfung()

def numbered(d, numId, ilvl, text, bold=False):
    p = d.add_paragraph(); p.add_run(text).bold = bold
    pr = p._p.get_or_add_pPr(); n = OxmlElement('w:numPr')
    a = OxmlElement('w:ilvl'); a.set(qn('w:val'), str(ilvl)); b = OxmlElement('w:numId'); b.set(qn('w:val'), str(numId))
    n.append(a); n.append(b); pr.append(n)

def impfung():
    # Gliederungsnummern wie in echten QM-Handbüchern: 1. / 4.1. mit Text dazwischen, dazu eine einfache Liste mit Unterbrechung
    d = Document(); d.add_paragraph('Abläufe zur Impfung.')
    lv = lambda i, t: f'<w:lvl w:ilvl="{i}"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="{t}"/><w:lvlJc w:val="left"/></w:lvl>'
    W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
    from docx.oxml import parse_xml
    numb = d.part.numbering_part.element
    numb.insert(0, parse_xml(f'<w:abstractNum {W} w:abstractNumId="90">' + lv(0, '%1.') + lv(1, '%1.%2.') + '</w:abstractNum>'))
    numb.insert(1, parse_xml(f'<w:abstractNum {W} w:abstractNumId="91">' + lv(0, '%1)') + '</w:abstractNum>'))
    numb.append(parse_xml(f'<w:num {W} w:numId="90"><w:abstractNumId w:val="90"/></w:num>'))
    numb.append(parse_xml(f'<w:num {W} w:numId="91"><w:abstractNumId w:val="91"/></w:num>'))
    for t in ['Gegenstand', 'Geltungsbereich', 'Impfstoffe']:
        numbered(d, 90, 0, t, True); d.add_paragraph('Text zu ' + t + '.')
    numbered(d, 90, 1, 'Impfstoffklassen', True); d.add_paragraph('Text zu den Klassen.')
    numbered(d, 90, 1, 'Beschaffung', True); numbered(d, 90, 0, 'Material', True)
    numbered(d, 91, 0, 'Handschuhe'); numbered(d, 91, 0, 'Tupfer'); d.add_paragraph('Zusätzlich:'); numbered(d, 91, 0, 'Notfallplan')
    d.save(os.path.join(OUT, 'C_8_Impfung_Grippe.docx'))
    # Word-Inhaltsverzeichnis, Textfeld (neue + alte Form) und Wingdings-Zeichen
    from docx.enum.style import WD_STYLE_TYPE
    from docx.oxml import parse_xml
    d = Document(); d.add_paragraph('Inhalt').runs[0].bold = True
    st = d.styles.add_style('toc 1', WD_STYLE_TYPE.PARAGRAPH)
    for t in ['1. Ablauf\t2', '2. Abrechnung\t3']: d.add_paragraph(t, style=st)
    d.add_heading('1. Ablauf', 1)
    # Inhaltsverzeichnis als Word-Feld „TOC“ ohne Verzeichnis-Formatvorlage (so liefern es umgewandelte alte .doc-Dateien)
    d.add_paragraph('Inhaltsverzeichnis')
    def fc(p, t):
        r = OxmlElement('w:r'); e = OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'), t); r.append(e); p._p.append(r)
    p = d.add_paragraph(); fc(p, 'begin'); r = OxmlElement('w:r'); it = OxmlElement('w:instrText'); it.text = ' TOC \\o "1-3" \\h '; r.append(it); p._p.append(r); fc(p, 'separate'); p.add_run('Feldeintrag Gegenstand\t4')
    p = d.add_paragraph('Feldeintrag Geltungsbereich\t5'); fc(p, 'end')
    p = d.add_paragraph(); r = p.add_run('\uf0d8'); rf = OxmlElement('w:rFonts'); rf.set(qn('w:ascii'), 'Wingdings'); rf.set(qn('w:hAnsi'), 'Wingdings'); r._r.get_or_add_rPr().append(rf); p.add_run(' Gerät prüfen ')
    sym = OxmlElement('w:sym'); sym.set(qn('w:font'), 'Wingdings'); sym.set(qn('w:char'), 'F0FC'); r2 = OxmlElement('w:r'); r2.append(sym); p._p.append(r2)
    W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:v="urn:schemas-microsoft-com:vml"'
    box = '<w:txbxContent><w:p><w:r><w:t>Kasten Rezeptannahme</w:t></w:r></w:p></w:txbxContent>'
    p = d.add_paragraph('Vor dem Kasten.')
    p._p.append(parse_xml(f'<w:r {W}><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wps:wsp><wps:txbx>{box}</wps:txbx></wps:wsp></w:drawing></mc:Choice><mc:Fallback><w:pict><v:shape><v:textbox>{box}</v:textbox></v:shape></w:pict></mc:Fallback></mc:AlternateContent></w:r>'))
    d.add_paragraph('Nach dem Kasten.')
    d.save(os.path.join(OUT, 'C_11_Textfelder.docx'))

kap1(); kap2(); sop21(); letters()
open(os.path.join(OUT, 'Alt.doc'), 'wb').write(b'\xd0\xcf\x11\xe0 alt')
print('ok')
