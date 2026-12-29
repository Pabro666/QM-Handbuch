/* ============================================================
   HERUNTERLADEN: Word, PDF, ganzes Handbuch, Paket für den Amtsapotheker
   ============================================================ */
function docMeta(x, ver){
  const v = ver || x;
  const m = [[x.kind === 'sop' ? 'SOP' : 'Kapitel', docLabel(v)]];
  if (x.kind === 'sop' && byId(x.parent)) m.push(['Gehört zu Kapitel', docLabel(byId(x.parent))]);
  m.push(['Version', v.v ? String(v.v) : 'Entwurf (noch nicht freigegeben)']);
  if (v.relAt) m.push(['Freigegeben', fmtTs(v.relAt) + (v.relBy ? ' von ' + v.relBy : '')]);
  if (v.author) m.push(['Erstellt / geprüft', v.author]);
  if (x.ref) m.push(['Rechtsgrundlage', x.ref]);
  if (x.reviewDue && !ver) m.push(['Nächste Überprüfung', fmtDate(x.reviewDue)]);
  if (v.note) m.push(['Letzte Änderung', v.note]);
  return m;
}
function docSection(x, opt){
  opt = opt || {};
  const useDraft = opt.draft && x.draft;
  const src = opt.ver || (useDraft ? { ...x, title: x.draft.title || x.title, no: x.draft.no ?? x.no, body: x.draft.body, v: 0, relAt: 0 } : x);
  let html = src.body || '';
  if (x.kind === 'kap' && typeof bakDocHtml === 'function') html += bakDocHtml(x, data.docs.filter(y => y.kind === 'sop' && y.parent === x.id && y.status === 'aktiv' && (y.v || useDraft)).sort(sortNo));
  return { title: src.title, no: src.no, kind: x.kind, meta: docMeta(x, opt.ver || (useDraft ? src : null)), html, sub: opt.sub };
}
async function exportWord(id, opt){
  const x = byId(id); if (!x) return;
  opt = opt || {};
  const s = docSection(x, opt);
  const blob = await buildDocx([s], { title: docLabel(x), footer: apoName() + ' · ' + hbTitle() + ' · ' + docName(x) + (opt.ver ? ' · Version ' + opt.ver.v : x.v ? ' · Version ' + x.v : ' · Entwurf') });
  saveBlob(blob, fileSafe((x.kind === 'sop' ? 'SOP ' : '') + docLabel(x) + (opt.ver ? ' (Version ' + opt.ver.v + ')' : opt.draft ? ' (Entwurf)' : '')) + '.docx');
  flash('✓ Word-Datei wird heruntergeladen – sie liegt danach im Ordner „Downloads“.');
}
/* PDF: über das Druckfenster von Edge („Als PDF speichern“). Kopf, Fußzeile mit Seitenzahl, Logo. */
function printCss(){
  return `@page{size:A4;margin:20mm 17mm 22mm 20mm;@bottom-left{content:"${esc(apoName())} · ${esc(hbTitle())}";font:9pt "Segoe UI",Arial,sans-serif;color:#6b7280}@bottom-right{content:"Seite " counter(page) " von " counter(pages);font:9pt "Segoe UI",Arial,sans-serif;color:#6b7280}}
    body{font-family:"Segoe UI",Arial,sans-serif;color:#1d2433;font-size:11pt;line-height:1.45;margin:0}
    h1.dt{font-size:20pt;color:#1f4d3a;border-bottom:3px solid #b8975a;padding-bottom:6px;margin:0 0 10px}
    h1.dt .no{color:#b8975a;margin-right:8px}
    table.meta{border-collapse:collapse;width:100%;font-size:9.5pt;margin:0 0 14px}
    table.meta td{border:1px solid #c9d4cc;padding:4px 8px;vertical-align:top} table.meta td:first-child{background:#e9f1eb;font-weight:600;width:32%}
    .body h2{font-size:14pt;color:#1f4d3a;margin:16px 0 6px;border-bottom:1px solid #d5e3d9;padding-bottom:2px;break-after:avoid}
    .body h3{font-size:12pt;color:#1f4d3a;margin:12px 0 4px;break-after:avoid} .body h4{font-size:11pt;color:#2b634b;margin:10px 0 4px;break-after:avoid}
    .body p{margin:0 0 7px} .body ul,.body ol{margin:0 0 8px;padding-left:24px}
    .body table{border-collapse:collapse;margin:6px 0 10px;max-width:100%;font-size:10pt} .body td,.body th{border:1px solid #b9c6bd;padding:4px 7px;vertical-align:top;text-align:left} .body th{background:#e9f1eb}
    .body tr{break-inside:avoid} .body img{max-width:100%;height:auto} .body a{color:#1d4ed8} .body blockquote{margin:8px 0;padding:4px 12px;border-left:4px solid #b8975a;background:#f4f8f3}
    .body .ph{background:#fff3c4}
    .doc{break-before:page} .doc.first{break-before:auto}
    .sopdoc h1.dt{font-size:16pt}
    .cover{text-align:center;padding-top:30mm;break-after:page} .cover img{width:62mm;height:auto} .cover h1{font-size:26pt;color:#1f4d3a;margin:18mm 0 4mm} .cover .s{font-size:13pt;color:#6b7280}
    .cover table{margin:22mm auto 0;border-collapse:collapse;font-size:10.5pt;text-align:left} .cover td{border:1px solid #c9d4cc;padding:6px 12px} .cover td:first-child{background:#e9f1eb;font-weight:600}
    .toc h2{font-size:16pt;color:#1f4d3a;border-bottom:3px solid #b8975a;padding-bottom:4px} .toc ul{list-style:none;padding:0;margin:0} .toc li{padding:4px 0;border-bottom:1px dotted #c9d4cc;display:flex;gap:10px} .toc li .v{margin-left:auto;color:#6b7280;font-size:9.5pt;white-space:nowrap}
    .toc li.s{padding-left:28px;font-size:10pt} .toc{break-after:page}
    .draftmark{color:#a15c07;font-weight:700}
    .grph{font-size:11pt;color:#b8975a;font-weight:700;text-transform:uppercase;letter-spacing:.05em;margin:0 0 4px}
    .toc li.g{font-weight:700;color:#1f4d3a;border-bottom:2px solid #d5e3d9;padding-top:10px}
    ${typeof FLOW_CSS === 'string' ? FLOW_CSS : ''}`;
}
function printDocHtml(x, opt, first){
  const s = docSection(x, opt);
  return `<section class="doc ${first ? 'first' : ''} ${x.kind === 'sop' ? 'sopdoc' : ''}">${opt && opt.grp ? `<div class="grph">${esc(opt.grp)}</div>` : ''}<h1 class="dt">${s.no ? `<span class="no">${esc(s.no)}</span>` : ''}${x.kind === 'sop' ? 'SOP: ' : ''}${esc(s.title)}</h1>
    <table class="meta">${s.meta.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
    <div class="body">${(() => { let h = sanitizeHtml(s.html); if (typeof staffStatic === 'function') h = staffStatic(h); return typeof flowsStatic === 'function' ? flowsStatic(h) : h; })() || '<p><i>(kein Inhalt)</i></p>'}</div></section>`;
}
function printHtml(title, inner){
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${printCss()}</style></head><body>${inner}</body></html>`;
}
function doPrint(title, inner){
  const html = printHtml(title, inner);
  window.__lastPrint = { title, html };
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
  document.body.appendChild(f);
  const d = f.contentDocument; d.open(); d.write(html); d.close();
  const go = () => {
    const t0 = document.title; document.title = title;   // Edge schlägt den Titel als Dateinamen vor
    try { f.contentWindow.focus(); f.contentWindow.print(); } catch(e){ console.error(e); }
    setTimeout(() => { document.title = t0; f.remove(); }, 1500);
  };
  const imgs = [...d.images]; let left = imgs.length;
  if (!left) setTimeout(go, 200); else imgs.forEach(im => { if (im.complete) { if (--left === 0) setTimeout(go, 200); } else im.onload = im.onerror = () => { if (--left === 0) setTimeout(go, 200); }; });
}
function pdfHint(then){
  if (lsGet('pdfHint')) return then();
  dialog('So speichern Sie als PDF', `<ol class="steps"><li>Gleich öffnet sich das <b>Druckfenster</b> von Edge.</li>
    <li>Wählen Sie oben bei <b>„Drucker“</b> den Eintrag <b>„Als PDF speichern“</b> (bzw. „Microsoft Print to PDF“).</li>
    <li>Klicken Sie auf <b>„Speichern“</b> und wählen Sie den Ort, z. B. den Desktop.</li></ol>
    <p class="small muted">Sie können natürlich auch direkt auf Papier drucken.</p>`,
    [['Nicht mehr anzeigen', 'ghost', () => { lsSet('pdfHint', '1'); closeDlg(); then(); }], ['Weiter', 'gold', () => { closeDlg(); then(); }]]);
}
function exportPdf(id, opt){
  const x = byId(id); if (!x) return;
  pdfHint(() => doPrint(fileSafe((x.kind === 'sop' ? 'SOP ' : '') + docLabel(x)), printDocHtml(x, opt || {}, true)));
}
/* Ganzes Handbuch (alle freigegebenen Kapitel mit ihren SOPs) */
function hbDocs(){ return orderedDocs(x => x.status === 'aktiv' && x.v > 0); }
function coverHtml(){
  const docs = hbDocs(), last = Math.max(0, ...docs.map(x => x.relAt || 0)), gs = groupStarts(docs);
  return `<section class="cover"><img src="${LOGO}" alt=""><h1>${esc(hbTitle())}</h1><div class="s">${esc(apoName())}</div>
    <table><tr><td>Stand</td><td>${last ? fmtTs(last) : '–'}</td></tr><tr><td>Kapitel / SOPs</td><td>${docs.filter(x => x.kind === 'kap').length} / ${docs.filter(x => x.kind === 'sop').length}</td></tr>
    ${S().owner ? `<tr><td>Apothekenleitung</td><td>${esc(S().owner)}</td></tr>` : ''}${S().qmb ? `<tr><td>QM-Beauftragte/r</td><td>${esc(S().qmb)}</td></tr>` : ''}
    <tr><td>Ausgedruckt am</td><td>${fmtTsT(Date.now())}</td></tr></table></section>
    <section class="toc"><h2>Inhaltsverzeichnis</h2><ul>${docs.map(x => `${gs.has(x.id) ? `<li class="g">${esc(gs.get(x.id))}</li>` : ''}<li class="${x.kind === 'sop' ? 's' : ''}"><span>${x.kind === 'sop' ? 'SOP: ' : ''}${esc(docLabel(x))}</span><span class="v">Version ${x.v} · ${fmtTs(x.relAt)}</span></li>`).join('')}</ul></section>`;
}
function exportAllPdf(){
  const docs = hbDocs(); if (!docs.length) return alertBox('Noch nichts freigegeben', 'Im Handbuch ist noch kein Kapitel freigegeben. Entwürfe werden nicht ausgedruckt.');
  pdfHint(() => doPrint(fileSafe(hbTitle() + ' ' + apoName() + ' ' + today()), coverHtml() + (gs => docs.map((x, i) => printDocHtml(x, { grp: gs.get(x.id) }, i === 0)).join(''))(groupStarts(docs))));
}
function hbSections(docs){ const gs = groupStarts(docs); return docs.flatMap(x => [...(gs.has(x.id) ? [{ title: gs.get(x.id), meta: [], html: '' }] : []), docSection(x)]); }
function wordCover(){
  const docs = hbDocs(), last = Math.max(0, ...docs.map(x => x.relAt || 0));
  return { title: hbTitle(), meta: [['Apotheke', apoName()], ['Stand', last ? fmtTs(last) : '–'], ...(S().owner ? [['Apothekenleitung', S().owner]] : []), ...(S().qmb ? [['QM-Beauftragte/r', S().qmb]] : []), ['Erstellt am', fmtTsT(Date.now())]],
    html: '<h2>Inhaltsverzeichnis</h2>' + htmlTable(['Nr.', 'Titel', 'Art', 'Version', 'Freigegeben'], (gs => docs.flatMap(x => [...(gs.has(x.id) ? [['', gs.get(x.id), '', '', '']] : []), [x.no || '', x.title, KIND[x.kind], String(x.v), fmtTs(x.relAt) + (x.relBy ? ' (' + x.relBy + ')' : '')]]))(groupStarts(docs))) };
}
async function exportAllWord(){
  const docs = hbDocs(); if (!docs.length) return alertBox('Noch nichts freigegeben', 'Im Handbuch ist noch kein Kapitel freigegeben.');
  flash('Word-Datei wird erstellt …');
  const blob = await buildDocx([wordCover(), ...hbSections(docs)], { title: hbTitle() });
  saveBlob(blob, fileSafe(hbTitle() + ' – ' + apoName() + ' – ' + today()) + '.docx');
  flash('✓ Das ganze Handbuch wird als eine Word-Datei heruntergeladen.');
}
async function chaptersZipEntries(prefix){
  const out = [];
  for (const x of hbDocs()) {
    const b = await buildDocx([docSection(x)], { title: docLabel(x), footer: apoName() + ' · ' + hbTitle() + ' · ' + docName(x) + ' · Version ' + x.v });
    const par = x.kind === 'sop' ? byId(x.parent) : null;
    out.push({ name: prefix + fileSafe((par ? (par.no || '') + ' SOP ' : '') + docLabel(x)) + '.docx', data: new Uint8Array(await b.arrayBuffer()) });
  }
  return out;
}
async function exportAllZip(){
  if (!hbDocs().length) return alertBox('Noch nichts freigegeben', 'Im Handbuch ist noch kein Kapitel freigegeben.');
  flash('ZIP-Datei wird erstellt …');
  saveBlob(makeZip(await chaptersZipEntries('')), fileSafe(hbTitle() + ' – einzelne Kapitel – ' + today()) + '.zip');
  flash('✓ Alle Kapitel und SOPs einzeln als Word-Dateien (ZIP) werden heruntergeladen.');
}
/* Nachweise */
function readsSection(){
  const ppl = data.people.filter(p => !p.off || Object.values(data.reads).some(r => r[p.id]));
  const docs = hbDocs().filter(needsRead);
  const rows = [];
  for (const x of docs) for (const p of ppl) { const r = readOf(x.id, p.id); const st = readState(x, p.id); rows.push([docLabel(x), x.kind === 'sop' ? 'SOP' : 'Kapitel', 'V' + x.v, p.name + (p.off ? ' (ausgeschieden)' : ''), st === 'y' ? 'gelesen' : st === 'o' ? 'ältere Version (V' + r.v + ')' : 'offen', r ? fmtTsT(r.at) : '']); }
  const sum = ppl.filter(p => !p.off).map(p => { const open = openReadsOf(p.id).length; return [p.name, p.short || '', String(docs.length - open) + ' von ' + docs.length, open ? String(open) + ' offen' : 'vollständig']; });
  return { title: 'Nachweis Lesebestätigungen', meta: [['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())]],
    html: '<h2>Übersicht je Mitarbeiter</h2>' + htmlTable(['Name', 'Kürzel', 'Gelesen', 'Stand'], sum) + '<h2>Einzelnachweis</h2>' + htmlTable(['Kapitel / SOP', 'Art', 'Version', 'Mitarbeiter', 'Status', 'Bestätigt am'], rows) };
}
/* ohne a/b: alles (Amtsapotheker-Paket); mit a/b: nur Änderungen in diesem Zeitraum (seit 3.4) */
function changesSection(a, b){
  const rows = [], inP = ts => !a || (ts && isoDate(new Date(ts)) >= a && isoDate(new Date(ts)) <= b);
  for (const x of data.docs) {
    for (const h of x.hist) rows.push([h.relAt || 0, docLabel(x), KIND[x.kind], 'V' + h.v, fmtTs(h.relAt), h.relBy || '', h.note || '']);
    if (x.v > 0) rows.push([x.relAt || 0, docLabel(x), KIND[x.kind], 'V' + x.v, fmtTs(x.relAt), x.relBy || '', x.note || '']);
  }
  for (let i = rows.length - 1; i >= 0; i--) if (!inP(rows[i][0])) rows.splice(i, 1);
  rows.sort((p, q) => q[0] - p[0]);
  const arch = data.docs.filter(x => x.status === 'archiv' && inP(x.archivedAt)).map(x => [docLabel(x), KIND[x.kind], fmtTs(x.archivedAt), x.archivedBy || '', x.archiveNote || '']);
  return { title: 'Änderungsübersicht (Dokumentenlenkung)', meta: [['Apotheke', apoName()], ...(a ? [['Zeitraum', fmtDate(a) + ' bis ' + fmtDate(b)]] : []), ['Stand', fmtTsT(Date.now())]], n: rows.length + arch.length,
    html: '<h2>Freigaben und Änderungen</h2>' + (a && !rows.length ? '<p>Keine.</p>' : htmlTable(['Kapitel / SOP', 'Art', 'Version', 'Freigegeben am', 'von', 'Änderung / Grund'], rows.map(r => r.slice(1)))) +
      '<h2>Archivierte Kapitel und SOPs</h2>' + (arch.length ? htmlTable(['Titel', 'Art', 'Archiviert am', 'von', 'Grund'], arch) : '<p>Keine.</p>') };
}
function chgDlg(){
  const y = +today().slice(0, 4);
  dialog('📋 Änderungsliste', `<p style="margin-top:0">Welches Kapitel wurde wann, von wem und warum geändert oder archiviert? Wählen Sie den Zeitraum.</p>
    <div class="row" style="margin-bottom:10px">${[[y, 'Dieses Jahr'], [y - 1, 'Letztes Jahr']].map(([j, t]) => `<button class="btn ghost small" onclick="chgSet('${j}-01-01','${j === y ? today() : j + '-12-31'}')">${t} (${j})</button>`).join('')}<button class="btn ghost small" onclick="chgSet('${addMonths(today(), -12)}','${today()}')">Letzte 12 Monate</button></div>
    <div class="grid g2"><div><label>Von *</label><input type="date" id="chA" value="${y}-01-01" onchange="chgN()"></div><div><label>Bis *</label><input type="date" id="chB" value="${today()}" onchange="chgN()"></div></div><p class="small muted" id="chN" style="margin-bottom:0"></p>`,
    [['Abbrechen', 'ghost', closeDlg], ['📄 Als PDF / Drucken', 'gold', () => {
      const a = document.getElementById('chA').value, b = document.getElementById('chB').value; if (!a || !b) return flash('Bitte beide Daten wählen'); if (b < a) return flash('„Bis“ liegt vor „Von“');
      closeDlg(); const s = changesSection(a, b);
      pdfHint(() => doPrint(fileSafe('Änderungsliste ' + a + ' bis ' + b), `${S2_PCSS}<section class="doc first"><h1 class="dt">${esc(s.title)}</h1>${metaTable(s.meta)}<div class="body">${s.html}</div></section>`)); }]]);
  chgN();
}
function chgSet(a, b){ document.getElementById('chA').value = a; document.getElementById('chB').value = b; chgN(); }
function chgN(){ const a = document.getElementById('chA').value, b = document.getElementById('chB').value, el = document.getElementById('chN'); if (!el) return; const n = a && b && a <= b ? changesSection(a, b).n : -1; el.textContent = n < 0 ? '' : n ? n + (n === 1 ? ' Eintrag' : ' Einträge') + ' in diesem Zeitraum.' : 'In diesem Zeitraum gibt es keine Änderungen.'; }
async function exportPackage(withOld){
  if (!hbDocs().length) return alertBox('Noch nichts freigegeben', 'Im Handbuch ist noch kein Kapitel freigegeben.');
  flash('Paket wird erstellt …');
  const all = await buildDocx([wordCover(), ...hbSections(hbDocs())], { title: hbTitle() });
  const reads = await buildDocx([readsSection()], { title: 'Lesebestätigungen' });
  const ch = await buildDocx([changesSection()], { title: 'Änderungsübersicht' });
  const au = data.audits.length && typeof auditsSection === 'function' ? await buildDocx([auditsSection()], { title: 'Interne Audits' }) : null;
  const tr = data.trainings.length && typeof trainSection === 'function' ? await buildDocx([trainSection()], { title: 'Schulungen und Unterweisungen' }) : null;
  const inc = data.incidents.length && typeof incSection === 'function' ? await buildDocx([incSection()], { title: 'Fehler, Beinahe-Fehler und Beschwerden' }) : null;
  const ahS = typeof helpsSection === 'function' ? await helpsSection() : null, ah = ahS ? await buildDocx([ahS], { title: 'Arbeitshilfen' }) : null;
  const thS = thSection(), th = thS ? await buildDocx([thS], { title: 'Temperatur- und Hygienepläne' }) : null;
  const eqS = eqSections(), eq = eqS.length ? await buildDocx(eqS, { title: 'Geräte und Lieferanten' }) : null;
  const mg = data.mgmt.some(m => m.status === 'zu') && typeof mgmtSection === 'function' ? await buildDocx([mgmtSection()], { title: 'Managementbewertung' }) : null;
  const ent = [
    { name: '1 ' + fileSafe(hbTitle()) + ' komplett.docx', data: new Uint8Array(await all.arrayBuffer()) },
    ...(await chaptersZipEntries('2 Kapitel einzeln/')),
    { name: '3 Nachweise/Lesebestätigungen.docx', data: new Uint8Array(await reads.arrayBuffer()) },
    { name: '3 Nachweise/Änderungsübersicht.docx', data: new Uint8Array(await ch.arrayBuffer()) },
    ...(au ? [{ name: '3 Nachweise/Interne Audits.docx', data: new Uint8Array(await au.arrayBuffer()) }] : []),
    ...(tr ? [{ name: '3 Nachweise/Schulungen und Unterweisungen.docx', data: new Uint8Array(await tr.arrayBuffer()) }] : []),
    ...(ah ? [{ name: '3 Nachweise/Arbeitshilfen.docx', data: new Uint8Array(await ah.arrayBuffer()) }] : []),
    ...(th ? [{ name: '3 Nachweise/Temperatur und Hygiene.docx', data: new Uint8Array(await th.arrayBuffer()) }] : []),
    ...(eq ? [{ name: '3 Nachweise/Geräte und Lieferanten.docx', data: new Uint8Array(await eq.arrayBuffer()) }] : []),
    ...(mg ? [{ name: '3 Nachweise/Managementbewertung.docx', data: new Uint8Array(await mg.arrayBuffer()) }] : []),
    ...(inc ? [{ name: '3 Nachweise/Fehler und Beschwerden.docx', data: new Uint8Array(await inc.arrayBuffer()) }] : []),
    { name: 'Hinweis.txt', data: 'QM-Handbuch der ' + apoName() + '\r\nErstellt am ' + fmtTsT(Date.now()) + '\r\n\r\n1  Das ganze Handbuch in einer Word-Datei (mit Deckblatt und Inhaltsverzeichnis)\r\n2  Jedes Kapitel und jede SOP einzeln\r\n3  Nachweise: Lesebestätigungen der Mitarbeiter und Änderungsübersicht (Versionen, Freigaben, Archiv), ggf. interne Audits, Schulungen sowie Fehler und Beschwerden (ohne Namen der Meldenden)\r\n' + (withOld ? '4  Frühere, abgelöste Versionen (Kopien aus dem Archivordner)\r\n' : '') }
  ];
  if (withOld && !demo) {
    let dir = null; try { dir = await dirHandle.getDirectoryHandle(ARCH_DIR); } catch(e){}
    if (dir) for (const e of data.varch) { try { const f = await (await dir.getFileHandle(e.file)).getFile(); ent.push({ name: '4 Alte Versionen/' + e.file, data: new Uint8Array(await f.arrayBuffer()) }); } catch(err){ console.warn(err); } }
  }
  saveBlob(makeZip(ent), fileSafe('QM-Paket für den Amtsapotheker – ' + apoName() + ' – ' + today()) + '.zip');
  flash('✓ Das Paket für den Amtsapotheker wird heruntergeladen (ZIP).');
}
async function exportReadsWord(){ saveBlob(await buildDocx([readsSection()], { title: 'Lesebestätigungen' }), fileSafe('Lesebestätigungen – ' + today()) + '.docx'); flash('✓ Nachweis wird heruntergeladen.'); }
function exportReadsPdf(){ const s = readsSection(); pdfHint(() => doPrint(fileSafe('Lesebestätigungen ' + today()), `<section class="doc first"><h1 class="dt">${esc(s.title)}</h1><table class="meta">${s.meta.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table><div class="body">${s.html}</div></section>`)); }
function downloadMenu(){
  const x = view === 'hb' && cur ? byId(cur) : null;
  dialog('⬇️ Herunterladen', `${x ? `<h3 style="margin-top:0">Dieses ${x.kind === 'sop' ? 'SOP' : 'Kapitel'}: ${esc(docLabel(x))}</h3>
      <div class="row"><button class="btn" onclick="closeDlg();exportWord(${jsq(x.id)}${!x.v ? ',{draft:true}' : ''})">📄 Als Word</button><button class="btn" onclick="closeDlg();exportPdf(${jsq(x.id)}${!x.v ? ',{draft:true}' : ''})">🖨️ Als PDF / Drucken</button></div>` : ''}
    <h3 ${x ? '' : 'style="margin-top:0"'}>Ganzes Handbuch <span class="small muted">(alle freigegebenen Kapitel und SOPs)</span></h3>
    <div class="row"><button class="btn" onclick="closeDlg();exportAllWord()">📄 Als eine Word-Datei</button><button class="btn" onclick="closeDlg();exportAllPdf()">🖨️ Als PDF / Drucken</button><button class="btn ghost" onclick="closeDlg();exportAllZip()">🗂️ Alle Kapitel einzeln (ZIP)</button></div>
    ${canEdit() ? `<h3>Zur Überarbeitung <span class="small muted">(QM-Paket – auch Entwürfe, Ablaufdiagramme bleiben bearbeitbar)</span></h3>
    <p class="small muted" style="margin-top:0">Einzelne Kapitel oder das ganze Handbuch als <b>QM-Paket</b> herunterladen, überarbeiten lassen und danach mit „📥 Einlesen“ wieder hochladen. Geänderte Kapitel kommen als Entwurf zurück.</p>
    <div class="row"><button class="btn" onclick="closeDlg();pakExportDlg(${x ? '[' + jsq(x.id) + ']' : ''})">📦 Kapitel als QM-Paket …</button><button class="btn ghost" onclick="closeDlg();importDlg()">📥 QM-Paket wieder hochladen</button></div>` : ''}
    <h3>Für den Amtsapotheker</h3>
    <p class="small muted" style="margin-top:0">Ein ZIP-Paket mit dem ganzen Handbuch, jedem Kapitel einzeln, dem Nachweis der Lesebestätigungen und der Änderungsübersicht (Versionen, Freigaben, Archiv).</p>
    ${data.varch.length ? `<label class="chk" style="margin-bottom:10px"><input type="checkbox" id="pkOld"> Frühere Versionen aus dem Archivordner mitliefern (${data.varch.length} ${data.varch.length === 1 ? 'Datei' : 'Dateien'})</label>` : ''}
    <button class="btn gold" onclick="const o=!!(document.getElementById('pkOld')||{}).checked;closeDlg();exportPackage(o)">📦 Paket für den Amtsapotheker</button><button class="btn ghost" style="margin-left:8px" onclick="chgDlg()">📋 Nur die Änderungsliste (PDF)</button>`,
    [['Schließen', 'ghost', closeDlg]]);
}

/* ============================================================
   WORD-DATEIEN EINLESEN
   ============================================================ */
let impList = [];
function importDlg(parentId){
  if (!canEdit()) return;
  impList = [];
  dialog('📥 Word-Dateien oder QM-Paket einlesen', `<p style="margin-top:0">Wählen Sie eine oder mehrere <b>Word-Dateien (.docx)</b> – z. B. alle Kapitel Ihres bisherigen QM-Handbuchs auf einmal (im Auswahlfenster mit <b>Strg + A</b> alle markieren) – <b>oder</b> ein <b>QM-Paket (.json)</b> mit einem fertig überarbeiteten Handbuch. ${helpBtn('import')}</p>
    <p><input type="file" id="impFiles" accept=".docx,.doc,.json,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple onchange="impRead(this.files, ${jsq(parentId || '')})"></p>
    <div id="impOut"></div>`, [['Abbrechen', 'ghost', closeDlg]], true);
}
async function impRead(files, parentId){
  const out = document.getElementById('impOut'); out.innerHTML = '<p>Dateien werden gelesen …</p>';
  const js = [...files].filter(f => /\.json$/i.test(f.name));
  if (js.length) { if (js.length > 1 || files.length > 1) { out.innerHTML = '<div class="warn">Bitte ein QM-Paket (.json) <b>allein</b> wählen – nicht zusammen mit Word-Dateien.</div>'; return; } return pakRead(js[0]); }
  impList = [];
  for (const f of [...files]) {
    const it = { file: f.name, size: f.size, ok: false, warn: [], err: '', ...parseName(f.name) };
    if (parentId) it.kind = 'sop';
    if (/\.doc$/i.test(f.name)) it.err = 'Das ist eine alte Word-Datei (.doc), die das Programm nicht lesen kann. So geht es: Datei in Word öffnen → <b>Datei → Speichern unter</b> → bei „Dateityp“ <b>„Word-Dokument (*.docx)“</b> wählen → <b>Speichern</b>. Danach die neue .docx-Datei einlesen.';
    else if (f.size > 40 * 1024 * 1024) it.err = 'Die Datei ist sehr groß (über 40 MB).';
    else {
      try { const buf = await f.arrayBuffer(); const r = await docxToHtml(buf); it.html = stripMiniToc(r.html); it.warn = r.warnings; it.bytes = new Uint8Array(buf); it.ok = true;
        if (/^(inhalt|inhaltsverzeichnis)$/i.test(it.title.trim()) || /inhaltsverzeichnis/i.test(it.title)) { const gs = parseTocGroups(it.html); if (gs.length) { it.kind = 'toc'; it.groups = gs; } }
        if (!htmlText(it.html).trim() && !/<img/.test(it.html)) it.warn.push('Die Datei scheint leer zu sein.');
        // Erste Überschrift = Titel? Dann nicht doppelt anzeigen
        const d = document.createElement('div'); d.innerHTML = it.html; const fh = d.firstElementChild;
        if (fh && /^H[234]$/.test(fh.tagName)) { const t = fh.textContent.trim(); const norm = s => s.toLowerCase().replace(/[^a-zäöüß0-9]+/g, ''); if (t && (norm(t).includes(norm(it.title)) || norm(it.title).includes(norm(t)))) { if (!it.no) { const m = t.match(/^(\d+(?:\.\d+)*)\.?\s+(.*)$/); if (m) { it.no = m[1]; } } fh.remove(); it.html = d.innerHTML; } }
      } catch(e){ it.err = esc(e.message || String(e)); }
    }
    it.no = normNo(it.no); it.parent = parentId || '';
    impList.push(it);
  }
  impList.sort((a, b) => String(a.no).localeCompare(String(b.no), 'de', { numeric: true }) || a.file.localeCompare(b.file, 'de'));
  // Schon vorhanden (gleiche Nummer, ohne Nummer: gleicher Titel)? Dann nicht doppelt anlegen
  const key = s => String(s || '').toLowerCase().replace(/\s+/g, '');
  impList.forEach(it => {
    if (!it.ok || it.kind === 'toc') return;
    const ex = data.docs.find(x => x.status === 'aktiv' && (it.no ? key(x.no) === key(it.no) : !x.no && key(x.title) === key(it.title)));
    // gleicher Titel = dieselbe Datei noch einmal → standardmäßig überspringen; nur gleiche Nummer → standardmäßig neu anlegen
    if (ex) { it.dup = ex.id; it.act = key(ex.title) === key(it.title) ? 'skip' : 'new'; }
  });
  // SOPs ohne Kapitel: anhand der Nummer zuordnen (z. B. „SOP 4.1“ → Kapitel 4)
  impList.forEach(it => {
    if (!it.ok || it.kind !== 'sop' || it.parent || !it.no) return;
    const top = String(it.no).split('.')[0];
    const ni = impList.findIndex(y => y.ok && y.kind === 'kap' && String(y.no) === top);
    if (ni >= 0) { it.parentImp = ni; return; }
    const c = chapters().find(y => String(y.no) === top); if (c) it.parent = c.id;
  });
  impRender();
}
const impAct = it => it.dup && byId(it.dup) ? it.act : 'new';
const key0 = s => String(s || '').toLowerCase().replace(/\s+/g, '');
function impRender(){
  const caps = chapters();
  const ok = impList.filter(x => x.ok && impAct(x) !== 'skip').length;
  document.getElementById('impOut').innerHTML = `<table class="lst"><thead><tr><th>Datei</th><th style="width:80px">Nr.</th><th>Titel</th><th style="width:190px">Art</th></tr></thead><tbody>
    ${impList.map((it, i) => `<tr class="imp-row"><td class="small">${esc(it.file)}${it.err ? `<div class="warn small">${it.err}</div>` : ''}${it.warn.map(w => `<div class="hint small" style="margin:4px 0">${esc(w)}</div>`).join('')}${it.ok && it.dup && byId(it.dup) ? `<div class="small" style="margin:6px 0 0"><b>${key0(byId(it.dup).title) === key0(it.title) ? 'Schon vorhanden' : 'Nummer schon vergeben an'}:</b> ${esc(docLabel(byId(it.dup)))}<br><select onchange="impList[${i}].act=this.value;impRender()" style="margin-top:4px">
          <option value="skip" ${it.act === 'skip' ? 'selected' : ''}>Nicht noch einmal einlesen</option>
          <option value="draft" ${it.act === 'draft' ? 'selected' : ''}>Als neuen Entwurf für das vorhandene ${byId(it.dup).kind === 'sop' ? 'SOP' : 'Kapitel'}${byId(it.dup).draft ? ' (ersetzt den bisherigen Entwurf)' : ''}</option>
          <option value="new" ${it.act === 'new' ? 'selected' : ''}>Trotzdem zusätzlich neu anlegen</option></select></div>` : ''}</td>
      ${it.ok && it.kind === 'toc' ? `<td colspan="2" class="small"><b>Inhaltsverzeichnis</b> – wird nicht als Kapitel übernommen. Die Namen der Hauptkapitel werden übernommen:<br>${it.groups.map(g => esc(g.key + ' ' + g.title)).join(' · ')}</td><td><select onchange="impKind(${i}, this.value)"><option value="toc" selected>Nur Hauptkapitel-Namen</option><option value="kap">Doch als Kapitel einlesen</option></select></td>` : it.ok ? `<td><input value="${esc(it.no)}" maxlength="12" onchange="impList[${i}].no=normNo(this.value)"></td><td><input value="${esc(it.title)}" maxlength="150" onchange="impList[${i}].title=this.value.trim()||impList[${i}].title"></td>
      <td><select onchange="impKind(${i}, this.value)"><option value="kap" ${it.kind === 'kap' ? 'selected' : ''}>Kapitel</option>${caps.map(c => `<option value="sop:${esc(c.id)}" ${it.kind === 'sop' && it.parent === c.id ? 'selected' : ''}>SOP zu ${esc(docLabel(c)).slice(0, 40)}</option>`).join('')}${impList.filter(y => y.ok && y.kind === 'kap' && y !== it).map(y => `<option value="sopi:${impList.indexOf(y)}" ${it.kind === 'sop' && it.parentImp === impList.indexOf(y) ? 'selected' : ''}>SOP zu ${esc((y.no ? y.no + ' ' : '') + y.title).slice(0, 40)} (neu)</option>`).join('')}</select>
        ${it.kind === 'sop' && !it.parent && it.parentImp == null ? '<div class="small" style="color:var(--red)">Bitte Kapitel wählen</div>' : ''}</td>` : '<td colspan="3"></td>'}</tr>`).join('')}</tbody></table>
    ${ok ? `<div class="card" style="margin:14px 0 0;background:#f6f9f6">
      <label class="chk" ${canRelease() ? '' : 'style="display:none"'}><input type="checkbox" id="impRel" ${canRelease() ? 'checked' : ''}> <span><b>Als gültige Version übernehmen</b> (freigegeben, Version 1) – das bisherige Handbuch gilt ja bereits.<br><span class="small muted">Ohne Haken werden die Kapitel als <b>Entwurf</b> angelegt; Mitarbeiter sehen sie erst nach Ihrer Freigabe.</span></span></label>
      <div class="grid g2" style="margin-top:10px"><div><label>Freigegeben von</label><input id="impBy" value="${esc(relByDefault())}" placeholder="z. B. Name der Apothekenleitung"></div>
      <div><label>Nächste Überprüfung</label><input id="impDue" type="date" value="${addMonths(today(), reviewMonths())}"></div></div>
      <p class="small muted" style="margin-bottom:0">Die Original-Word-Dateien werden zusätzlich im Ordner „Originale“ gespeichert. Es geht nichts verloren.</p></div>` : ''}`;
  document.getElementById('dlgF').innerHTML = `<button class="btn ghost" onclick="closeDlg()">Abbrechen</button>${ok ? `<button class="btn gold" id="impGo" onclick="impDo()">${ok} ${ok === 1 ? 'Datei' : 'Dateien'} einlesen</button>` : ''}`;
}
function impKind(i, v){ const it = impList[i]; delete it.parentImp; if (v === 'toc') { it.kind = 'toc'; it.parent = ''; } else if (v === 'kap') { it.kind = 'kap'; it.parent = ''; } else if (v.startsWith('sopi:')) { it.kind = 'sop'; it.parent = ''; it.parentImp = +v.slice(5); } else { it.kind = 'sop'; it.parent = v.slice(4); } impRender(); }
async function impDo(){
  const toc = impList.filter(x => x.ok && x.kind === 'toc'), all = impList.filter(x => x.ok && x.kind !== 'toc' && impAct(x) !== 'skip');
  const upd = all.filter(x => impAct(x) === 'draft'), items = all.filter(x => impAct(x) === 'new');
  const impParent = y => impAct(y) === 'new' ? y.id : y.dup;   // übersprungenes Kapitel → das vorhandene
  if (items.some(it => it.kind === 'sop' && !it.parent && (it.parentImp == null || !impList[it.parentImp] || impList[it.parentImp].kind !== 'kap'))) return alertBox('Kapitel fehlt', 'Bitte wählen Sie bei jeder SOP aus, zu welchem Kapitel sie gehört.');
  const rel = canRelease() && document.getElementById('impRel').checked, by = document.getElementById('impBy').value.trim(), due = document.getElementById('impDue').value;
  if (by) lsSet('lastBy', by);
  if (rel && !by) return alertBox('Wer gibt frei?', 'Bitte tragen Sie bei „Freigegeben von“ einen Namen ein (z. B. die Apothekenleitung).');
  document.getElementById('impGo').disabled = true; document.getElementById('impGo').textContent = 'Wird eingelesen …';
  const now = Date.now();
  items.forEach(it => it.id = uid(it.kind === 'sop' ? 's' : 'k'));
  for (const it of all) { try { it.orig = await saveOriginal(it.file, it.bytes); } catch(e){ it.orig = ''; console.warn(e); } }
  let firstId = '';
  await mutate(d => {
    let ord = Math.max(0, ...d.docs.map(x => x.order || 0));
    for (const it of items) {
      const parent = it.kind === 'sop' ? (it.parent || impParent(impList[it.parentImp])) : '';
      const x = { id: it.id, kind: it.kind, parent, no: it.no, title: it.title, order: ++ord, status: 'aktiv', body: '', v: 0, readV: 0, readReq: true, hist: [], files: it.orig ? [{ name: it.file, path: it.orig, at: now, size: it.size }] : [], createdAt: now, updatedAt: now, reviewDue: due || '' };
      if (rel) Object.assign(x, { body: it.html, v: 1, readV: 1, relAt: now, relBy: by, note: 'Übernommen aus Word-Datei „' + it.file + '“' });
      else x.draft = { body: it.html, title: it.title, no: it.no, at: now, by: whoAmI() };
      d.docs.push(x); firstId ||= x.id;
    }
    if (items.length) logAdd(d, items.length + ' Word-Datei(en) eingelesen' + (rel ? ' und freigegeben' : ' (als Entwurf)'));
    for (const it of upd) {
      const x = d.docs.find(y => y.id === it.dup); if (!x) continue;
      x.draft = { body: it.html, title: x.title, no: x.no, at: now, by: whoAmI() };
      if (it.orig) x.files.push({ name: it.file, path: it.orig, at: now, size: it.size });
      x.updatedAt = now; firstId ||= x.id;
      logAdd(d, 'Neuer Entwurf aus Word-Datei „' + it.file + '“ für ' + docLabel(x));
    }
    if (toc.length) { const gl = d.settings.groups; toc.forEach(t => t.groups.forEach(g => { const e = gl.find(x => x.key === g.key); if (e) e.title = g.title; else gl.push({ key: g.key, title: g.title }); })); gl.sort((a, b) => a.key.localeCompare(b.key)); logAdd(d, 'Hauptkapitel aus dem Inhaltsverzeichnis übernommen'); }
  });
  if (!lastSaveOk) return;
  closeDlg(); cur = firstId; view = 'hb'; render();
  flash('✓ ' + all.length + (all.length === 1 ? ' Datei' : ' Dateien') + ' eingelesen' + (upd.length ? ' (davon ' + upd.length + ' als neuer Entwurf – bitte prüfen und freigeben)' : '') + (toc.length ? ' – Hauptkapitel aus dem Inhaltsverzeichnis übernommen' : ''));
}
/* Inhalt eines bestehenden Kapitels aus einer Word-Datei übernehmen (im Editor) */
async function edFromWord(input){
  const f = input.files[0]; if (!f) return;
  if (/\.doc$/i.test(f.name)) return alertBox('Alte Word-Datei', 'Bitte die Datei in Word als „Word-Dokument (*.docx)“ speichern und dann einlesen.');
  try {
    const buf = await f.arrayBuffer(); const r = await docxToHtml(buf);
    document.getElementById('edBody').innerHTML = sanitizeHtml(stripMiniToc(r.html)); edDirty = true;
    editing.newFile = { name: f.name, bytes: new Uint8Array(buf), size: f.size };
    flash('✓ Inhalt aus „' + f.name + '“ übernommen – bitte prüfen und speichern');
    if (r.warnings.length) alertBox('Bitte prüfen', r.warnings.map(esc).join('<br>'));
  } catch(e){ alertBox('Datei konnte nicht gelesen werden', esc(e.message || e)); }
  input.value = '';
}
async function openOriginal(id, i){
  const x = byId(id), f = x && x.files[i]; if (!f) return;
  try { const b = await readOriginal(f.path); saveBlob(new Blob([b], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), f.name); }
  catch(e){ alertBox('Original nicht gefunden', 'Die Datei „' + esc(f.name) + '“ wurde im Ordner „Originale“ nicht gefunden.'); }
}

/* Kleines „Inhalt:“-Verzeichnis mit Seitenzahlen am Anfang einer Word-Datei entfernen (Seitenzahlen gibt es im Programm nicht) */
function stripMiniToc(html){
  const d = document.createElement('div'); d.innerHTML = html;
  let el = d.firstElementChild;
  while (el && !el.textContent.trim() && !el.querySelector('img,table')) el = el.nextElementSibling;
  if (!el || !/^inhalt(sverzeichnis)?\s*:?$/i.test(el.textContent.trim())) return html;
  const rm = [el]; let n = el.nextElementSibling, entries = 0;
  while (n && n.tagName === 'P' && !n.querySelector('img,table')) {
    const t = n.textContent.replace(/\s+$/, '');
    if (!t.trim()) { rm.push(n); n = n.nextElementSibling; continue; }
    if (!/\S[\u00a0\t]+\d{1,3}$/.test(t) || t.length > 160) break;   // Eintrag = Text, Tabulator, Seitenzahl
    rm.push(n); entries++; n = n.nextElementSibling;
  }
  if (!entries) return html;
  rm.forEach(x => x.remove());
  return d.innerHTML;
}
/* Namen der Hauptkapitel aus einem Inhaltsverzeichnis lesen: „Kapitel A   Einführung“ */
function parseTocGroups(html){
  const d = document.createElement('div'); d.innerHTML = html;
  const out = []; let cur = null;
  for (const el of d.querySelectorAll('p,h2,h3,h4,li,td')) {
    if (el.querySelector('p,li')) continue;
    const raw = el.textContent.replace(/\u00a0/g, ' '), t = raw.trim(); if (!t) continue;
    const m = t.match(/^(?:Kapitel|Teil|Abschnitt)\s+([A-Za-z])(?=[\s:.\-–]|$)[\s:.\-–]*(.*)$/i);
    if (m) { cur = { key: m[1].toUpperCase(), title: m[2].trim().slice(0, 80) }; if (!out.some(g => g.key === cur.key)) out.push(cur); continue; }
    if (cur && /^\s/.test(raw) && !/^[A-Za-z]\s?\d/.test(t)) { cur.title = (cur.title + ' ' + t).trim().slice(0, 80); continue; }
    cur = null;
  }
  return out.filter(g => g.title);
}
/* ============================================================
   ARCHIVORDNER „Archiv alte Versionen“: Word-Kopie jeder abgelösten Version
   ============================================================ */
function varchOn(){ return S().varchOff !== 1; }
function varchYears(){ const n = parseInt(S().varchYears, 10); return Number.isFinite(n) && n >= 0 ? n : 5; }
async function uniqueName(dir, base, ext){
  for (let i = 1; i < 100; i++) { const n = base + (i > 1 ? ' (' + i + ')' : '') + ext; try { await dir.getFileHandle(n); } catch(e){ if (e.name === 'NotFoundError' || e.name === 'TypeError') return n; throw e; } }
  return base + ' ' + Date.now() + ext;
}
async function writeVersionFile(x, reason){
  const now = Date.now(), s = docSection(x);
  s.meta.push(['Gültig bis', fmtTsT(now)], ['Archiviert', reason + ' – ' + whoAmI()]);
  const blob = await buildDocx([s], { title: docLabel(x), footer: apoName() + ' · ' + hbTitle() + ' · ' + docName(x) + ' · Version ' + x.v + ' (nicht mehr gültig)' });
  const dir = await dirHandle.getDirectoryHandle(ARCH_DIR, { create: true });
  const file = await uniqueName(dir, fileSafe(today() + ' ' + (x.kind === 'sop' ? 'SOP ' : 'Kapitel ') + docLabel(x) + ' - Version ' + x.v), '.docx');
  await writeFile(dir, file, blob);
  return { id: uid('a'), docId: x.id, kind: x.kind, no: x.no || '', title: x.title, v: x.v, relAt: x.relAt || 0, relBy: x.relBy || '', at: now, by: whoAmI(), reason, file, size: blob.size };
}
/* Vor jeder Ablösung aufrufen. Ergebnis: Liste der Einträge, [] wenn nichts zu tun, false = Fehler (dann NICHT weitermachen) */
async function archiveOld(ids, reason){
  if (!varchOn() || demo) return [];
  const out = [];
  try { for (const id of ids) { const x = byId(id); if (x && x.v > 0) out.push(await writeVersionFile(x, reason)); } return out; }
  catch(e){
    console.error(e);
    alertBox('Archivkopie nicht möglich', 'Die bisherige Version konnte nicht im Ordner „' + esc(ARCH_DIR) + '“ gesichert werden. Deshalb wurde <b>nichts geändert</b>. Ist das Laufwerk X: erreichbar?<br><br><small>' + esc(e.message || e) + '</small>');
    return false;
  }
}
async function deleteVarch(ids, why){
  if (demo) return;
  let dir = null; try { dir = await dirHandle.getDirectoryHandle(ARCH_DIR); } catch(e){}
  const gone = [];
  for (const e of data.varch.filter(v => ids.includes(v.id))) {
    try { if (dir) await dir.removeEntry(e.file); gone.push(e.id); }
    catch(err){ if (err.name === 'NotFoundError') gone.push(e.id); else console.warn(err); }
  }
  if (gone.length) await mutate(d => { const n0 = d.varch.length; d.varch = d.varch.filter(v => !gone.includes(v.id)); if (d.varch.length === n0) return false; logAdd(d, gone.length + ' frühere Version(en) aus dem Archivordner gelöscht (' + why + ')'); });
  return gone.length;
}
async function varchCleanup(){
  if (!lead() || demo || !connected) return;
  const yrs = varchYears(); if (!yrs) return;
  const lim = new Date(); lim.setFullYear(lim.getFullYear() - yrs);
  const old = data.varch.filter(e => e.at < lim.getTime()).map(e => e.id);
  if (old.length) await deleteVarch(old, 'automatisch nach ' + yrs + ' Jahren Aufbewahrung');
}
async function openVarch(id){
  const e = data.varch.find(v => v.id === id); if (!e) return;
  try { const dir = await dirHandle.getDirectoryHandle(ARCH_DIR); const f = await (await dir.getFileHandle(e.file)).getFile(); saveBlob(new Blob([await f.arrayBuffer()], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), e.file); }
  catch(err){ alertBox('Datei nicht gefunden', 'Die Datei „' + esc(e.file) + '“ wurde im Ordner „' + esc(ARCH_DIR) + '“ nicht gefunden.'); }
}
