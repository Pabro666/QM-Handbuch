# Baut index.html aus den Teilen in src/ (python3 src/build.py)
import base64, json, pathlib
q = pathlib.Path(__file__).resolve().parent
logo = base64.b64encode((q/'logo_420.jpg').read_bytes()).decode()
p2 = (q/'p2_core.js').read_text().strip()
assert p2.startswith('<script>') and p2.endswith('</script>'); p2 = p2[len('<script>'):-len('</script>')]
si = json.loads((q/'si_templates.json').read_text())
js = (p2 + "\nconst LOGO = 'data:image/jpeg;base64," + logo + "';\n" + (q/'p3_docx.js').read_text() + '\n' + (q/'p4_export.js').read_text() + '\n'
      + (q/'p5_views.js').read_text() + '\n' + (q/'p7_flow.js').read_text() + '\n'
      + 'const SI_TEMPLATE = ' + json.dumps(si, ensure_ascii=False).replace('</', '<\\/') + ';\n' + (q/'p8_si.js').read_text() + '\n' + (q/'p9_audit.js').read_text() + '\n'
      + (q/'p10_train.js').read_text() + '\n' + (q/'p11_incident.js').read_text() + '\n' + (q/'p12_forms.js').read_text() + '\n'
      + (q/'p13_deadlines.js').read_text() + '\n' + (q/'p14_mgmt.js').read_text() + '\n' + (q/'p15_mods.js').read_text() + '\n' + (q/'p16_docs.js').read_text() + '\n' + (q/'p17_equip.js').read_text() + '\n' + (q/'p18_th.js').read_text() + '\n')
p6 = (q/'p6_rest.js').read_text(); i = p6.index('</script>')
js += p6[:i]
html = (q/'p1_head.html').read_text() + '<script>' + js + p6[i:]
(q.parent/'index.html').write_text(html)
print('index.html', len(html), 'Zeichen')
