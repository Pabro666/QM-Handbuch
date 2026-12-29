/* ============================================================
   📑 FORMULARE (seit 3.0) – Dateien (z. B. Word-Vorlagen) dauerhaft ablegen, in Kategorien ordnen, suchen und ausdrucken
   Dateien liegen im Unterordner „Formulare“ des QM-Ordners (wie „Originale“), in den Daten nur Verzeichnis + Suchtext.
   dfCats:[{id,name,parent}]  (Unterordner beliebig verschachtelt, bis Tiefe 4)
   dfiles:[{id,title,fname,path,size,ext,cat,note,text,at,by,updatedAt,updatedBy}]   text = Suchtext (nur .docx/.txt/.csv)
   Gemeinsame Suche (Name / Inhalt / beides) auch für Arbeitshilfen: SM, smBar, smMatch
   ============================================================ */
const DF_DIR = 'Formulare', DF_MAX = 30 * 1024 * 1024, DF_DEPTH = 4;
const DF_BLOCK = ['exe', 'bat', 'cmd', 'com', 'msi', 'ps1', 'vbs', 'js', 'jar', 'scr', 'lnk', 'html', 'htm', 'hta', 'dll'];
let dfCur = '', dfBusy = false;
const SM = { dfl: 'both', ah: 'both' }, SQ = { dfl: '' };

/* ---------- gemeinsame Suche ---------- */
function smBar(key, ph, onInput, onChange, val){
  return `<div class="row smbar"><input id="sq_${key}" data-nokeep="1" style="flex:1;min-width:220px" placeholder="${esc(ph)}" value="${esc(val != null ? val : SQ[key] || '')}" oninput="${onInput || `SQ.${key}=this.value;render()`}" autocomplete="off">
    <select id="sm_${key}" data-nokeep="1" style="width:auto" title="Wo soll gesucht werden?" onchange="SM.${key}=this.value;${onChange || 'render()'}">${[['both', 'in Name und Inhalt'], ['name', 'nur im Namen'], ['content', 'nur im Inhalt']].map(([v, t]) => `<option value="${v}" ${SM[key] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
}
function smMatch(key, q, name, content){
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean); if (!words.length) return true;
  const m = SM[key], hay = (m === 'name' ? name : m === 'content' ? content : name + ' ' + content).toLowerCase();
  return words.every(w => hay.includes(w));
}

/* ---------- Kategorien ---------- */
function dfCatById(id){ return data.dfCats.find(c => c.id === id); }
function dfKids(id){ return data.dfCats.filter(c => c.parent === (id || '')).sort((a, b) => a.name.localeCompare(b.name, 'de')); }
function dfPath(id){ const out = []; let c = dfCatById(id), n = 0; while (c && n++ < 10) { out.unshift(c); c = dfCatById(c.parent); } return out; }
function dfDepth(id){ return dfPath(id).length; }
function dfDesc(id){ const out = [id]; dfKids(id).forEach(k => out.push(...dfDesc(k.id))); return out; }
function dfCount(id){ const ids = new Set(dfDesc(id)); return data.dfiles.filter(f => ids.has(f.cat)).length; }
function dfPathTxt(id){ return dfPath(id).map(c => c.name).join(' › '); }
function dfCatOptions(sel){
  const rec = (p, pre) => dfKids(p).map(c => `<option value="${esc(c.id)}" ${sel === c.id ? 'selected' : ''}>${pre}${esc(c.name)}</option>${rec(c.id, pre + '\u00a0\u00a0\u00a0')}`).join('');
  return `<option value="">– ohne Kategorie (oberste Ebene) –</option>` + rec('', '');
}
function dfCatDlg(id, parent){
  if (!canEdit()) return;
  const c = id ? dfCatById(id) : null; if (id && !c) return;
  const par = c ? c.parent : (parent || '');
  if (!c && par && dfDepth(par) >= DF_DEPTH) return alertBox('Tiefer geht es nicht', 'Es sind höchstens ' + DF_DEPTH + ' Ebenen möglich.');
  dialog(c ? '✏️ Kategorie umbenennen' : (par ? '📁 Neuer Unterordner in „' + esc(dfCatById(par).name) + '“' : '📁 Neue Kategorie'), `<label>Name *</label><input id="dcN" maxlength="40" value="${esc(c ? c.name : '')}" placeholder="z. B. Druckvorlagen" onkeydown="if(event.key==='Enter')dfCatSave(${jsq(id || '')},${jsq(par)})">`,
    [['Abbrechen', 'ghost', closeDlg], ['Speichern', 'gold', () => dfCatSave(id || '', par)]]);
  setTimeout(() => { const e = document.getElementById('dcN'); if (e) e.focus(); }, 60);
}
function dfCatSave(id, par){
  const name = (document.getElementById('dcN').value || '').trim().slice(0, 40);
  if (!name) return flash('Bitte einen Namen eingeben');
  if (data.dfCats.some(c => c.parent === par && c.id !== id && c.name.toLowerCase() === name.toLowerCase())) return flash('Diese Kategorie gibt es hier schon');
  closeDlg(); const nid = id || uid('dc');
  mutate(d => { if (id) { const c = d.dfCats.find(x => x.id === id); if (!c) return false; c.name = name; } else d.dfCats.push({ id: nid, name, parent: par }); logAdd(d, 'Formulare: Kategorie ' + (id ? 'umbenannt' : 'angelegt') + ': ' + name); })
    .then(() => { if (lastSaveOk) { if (!id) dfCur = nid; render(); flash('✓ Gespeichert'); } });
}
function dfCatDel(id){
  const c = dfCatById(id); if (!c || !canEdit()) return;
  if (dfKids(id).length || data.dfiles.some(f => f.cat === id)) return alertBox('Kategorie nicht leer', 'In „' + esc(c.name) + '“ liegen noch Dateien oder Unterordner. Bitte erst verschieben oder löschen.');
  dialog('🗑️ Kategorie löschen?', `<p style="margin-top:0">Die leere Kategorie „${esc(c.name)}“ wird gelöscht.</p>`, [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { const i = d.dfCats.findIndex(x => x.id === id); if (i < 0) return false; d.dfCats.splice(i, 1); logAdd(d, 'Formulare: Kategorie gelöscht: ' + c.name); }).then(() => { if (dfCur === id) dfCur = c.parent; render(); flash('✓ Gelöscht'); }); }]]);
}

/* ---------- Dateien ---------- */
function dfById(id){ return data.dfiles.find(f => f.id === id); }
function dfExt(n){ const m = /\.([A-Za-z0-9]{1,6})$/.exec(String(n || '')); return m ? m[1].toLowerCase() : ''; }
function dfIcon(e){ return ['docx', 'doc', 'odt', 'rtf'].includes(e) ? '📝' : ['xlsx', 'xls', 'csv', 'ods'].includes(e) ? '📊' : e === 'pdf' ? '📕' : ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(e) ? '🖼️' : ['txt'].includes(e) ? '📃' : '📎'; }
function dfSize(n){ return n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
async function dfSaveFile(name, bytes, sub){
  if (demo || !dirHandle) throw new Error('Im Probemodus können keine Dateien abgelegt werden.');
  const dir = await dirHandle.getDirectoryHandle(sub || DF_DIR, { create: true });
  const fname = new Date().toISOString().slice(0, 10) + ' ' + Math.random().toString(36).slice(2, 6) + ' ' + name.replace(/[\\/:*?"<>|]+/g, '_').slice(-120);
  await writeFile(dir, fname, new Blob([bytes])); return fname;
}
async function dfRead(path, sub){ const dir = await dirHandle.getDirectoryHandle(sub || DF_DIR); return await (await (await dir.getFileHandle(path)).getFile()).arrayBuffer(); }
async function dfRemove(path, sub){ try { const dir = await dirHandle.getDirectoryHandle(sub || DF_DIR); await dir.removeEntry(path); } catch(e){} }
async function dfText(ext, buf){
  try {
    if (ext === 'docx') { const r = await docxToHtml(buf), t = document.createElement('div'); t.innerHTML = sanitizeHtml(r.html).replace(/<\/(p|li|td|th|h[1-6]|div)>|<br\s*\/?>/gi, ' $&'); return (t.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40000); }
    if (['txt', 'csv'].includes(ext)) return new TextDecoder('utf-8').decode(buf).replace(/\s+/g, ' ').trim().slice(0, 40000);
  } catch(e){}
  return '';
}
function dfUploadDlg(){
  if (!canEdit()) return;
  if (demo) return alertBox('Nicht im Probemodus', 'Zum Ablegen von Dateien muss das QM-Handbuch mit dem Ordner verbunden sein.');
  dialog('⬆️ Formulare hochladen', `<p style="margin-top:0" class="small muted">Wählen Sie eine oder mehrere Dateien (z. B. Word, Excel, PDF). Sie werden <b>dauerhaft im QM-Ordner</b> (Unterordner „Formulare“) abgelegt – das Original auf Ihrem PC bleibt unverändert.</p>
    <label>Dateien *</label><input type="file" id="dfF" multiple>
    <div style="margin-top:10px"><label>Kategorie</label><select id="dfC">${dfCatOptions(dfCur)}</select></div>
    <div style="margin-top:10px"><label>Beschreibung (optional, wird auch durchsucht)</label><input id="dfN" maxlength="300" placeholder="z. B. Bestellformular Betäubungsmittel"></div>
    <p class="small muted" style="margin-bottom:0">Der Inhalt von <b>Word-Dateien (.docx)</b> und Textdateien ist später durchsuchbar; bei PDF und anderen Dateien nur Name und Beschreibung. Höchstgröße je Datei: 30 MB.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Hochladen', 'gold', dfUpload]]);
}
async function dfUpload(){
  const files = [...document.getElementById('dfF').files]; if (!files.length) return flash('Bitte Dateien auswählen');
  const cat = document.getElementById('dfC').value, note = document.getElementById('dfN').value.trim().slice(0, 300), by = whoAmI(), add = [], bad = [];
  if (dfBusy) return; dfBusy = true; flash('Wird abgelegt …');
  try {
    for (const f of files) {
      const ext = dfExt(f.name);
      if (DF_BLOCK.includes(ext)) { bad.push(f.name + ' (Dateityp nicht erlaubt)'); continue; }
      if (f.size > DF_MAX) { bad.push(f.name + ' (größer als 30 MB)'); continue; }
      if (!f.size) { bad.push(f.name + ' (leer)'); continue; }
      const buf = await f.arrayBuffer(), path = await dfSaveFile(f.name, new Uint8Array(buf));
      add.push({ id: uid('df'), title: f.name.replace(/\.[^.]+$/, '').slice(0, 100), fname: f.name.slice(0, 150), path, size: f.size, ext, cat, note, text: await dfText(ext, buf), at: Date.now(), by });
    }
  } catch(e){ dfBusy = false; return alertBox('Datei konnte nicht abgelegt werden', esc(e.message || e)); }
  dfBusy = false;
  if (!add.length) return alertBox('Nichts hochgeladen', bad.map(esc).join('<br>'));
  closeDlg();
  mutate(d => { add.forEach(a => d.dfiles.push(a)); logAdd(d, 'Formulare hochgeladen: ' + add.map(a => a.fname).join(', ')); })
    .then(() => { if (lastSaveOk) { render(); flash('✓ ' + add.length + (add.length === 1 ? ' Datei abgelegt' : ' Dateien abgelegt')); if (bad.length) alertBox('Nicht alle Dateien wurden abgelegt', bad.map(esc).join('<br>')); } });
}
/* Allgemeine Word-Vorlagen zum Ausdrucken (seit 3.3; ersetzen die früheren „Anleitungen“). Zeile: Text = Schreibfeld, ['x', Text] = Kästchen, ['yn', Text] = Ja/Nein, ['h', Text] = Überschrift, ['o', Text, [Auswahl]] */
const DF_TPL = [
  ['Wareneingangskontrolle', 'Stichprobe oder Besonderheiten beim Wareneingang festhalten.', ['Datum', 'Lieferant', 'Lieferschein-Nr.', ['yn', 'Verpackung unbeschädigt'], ['yn', 'Kühlware richtig temperiert angeliefert'], ['yn', 'Menge und Artikel stimmen mit dem Lieferschein überein'], ['yn', 'Verfalldaten in Ordnung'], 'Auffälligkeiten / Maßnahmen']],
  ['Einarbeitung neuer Mitarbeiter', 'Pro neuer Mitarbeiterin bzw. neuem Mitarbeiter einmal ausfüllen.', ['Name', 'Eintrittsdatum', 'Zuständig für die Einarbeitung', ['h', 'Eingewiesen in'], ['x', 'Rundgang durch die Apotheke'], ['x', 'QM-Handbuch (Zugang, Aufbau, Lesebestätigung)'], ['x', 'Hygiene'], ['x', 'Datenschutz und Schweigepflicht'], ['x', 'Brandschutz und Fluchtwege'], ['x', 'Kasse und Warenwirtschaft'], ['x', 'Rezeptur'], ['x', 'Verhalten bei Notfällen / wichtige Telefonnummern'], 'Bemerkung']],
  ['Arzneimittel-Rückruf', 'Jeden Rückruf bzw. jede Chargenüberprüfung dokumentieren.', ['Datum', 'Arzneimittel / Charge', ['o', 'Quelle der Meldung', ['AMK', 'Hersteller', 'Behörde', 'Großhandel', 'Sonstige']], ['yn', 'Bestand geprüft'], ['yn', 'Betroffene Ware ausgesondert / gesperrt'], ['yn', 'Kunden informiert (falls erforderlich)'], ['x', 'Rückgabe bzw. Vernichtung dokumentiert'], 'Bemerkung']]
];
function dfTplHtml(t){
  const box = s => '☐ ' + esc(s);
  return `<p>${esc(t[1])}</p><table><tbody>${t[2].map(r => typeof r === 'string' ? `<tr><td>${esc(r)}</td><td>${/Bemerkung|Auffällig/.test(r) ? '<br><br><br>' : '<br>'}</td></tr>` : r[0] === 'h' ? `<tr><td colspan="2"><b>${esc(r[1])}</b></td></tr>` : `<tr><td>${esc(r[1])}</td><td>${r[0] === 'yn' ? ['Ja', 'Nein', 'Entfällt'].map(box).join('&nbsp;&nbsp;&nbsp;') : r[0] === 'o' ? r[2].map(box).join('&nbsp;&nbsp; ') : box('erledigt')}</td></tr>`).join('')}</tbody></table><p><br></p><p>Datum, Unterschrift: ______________________________</p>`;
}
function dfTplDlg(){
  if (!canEdit()) return;
  if (demo) return alertBox('Nicht im Probemodus', 'Zum Ablegen von Dateien muss das QM-Handbuch mit dem Ordner verbunden sein.');
  const have = new Set(data.dfiles.map(f => f.title.toLowerCase()));
  dialog('📚 Fertige Vorlagen', `<p style="margin-top:0">Kreuzen Sie an, was Sie brauchen. Das Programm legt daraus <b>Word-Dateien</b> ab. Sie können sie ausdrucken oder mit „⬇️ Öffnen“ in Word anpassen.</p>${DF_TPL.map((t, i) => `<label class="chk"><input type="checkbox" class="dtV" value="${i}" ${have.has(t[0].toLowerCase()) ? 'disabled' : ''}> <span><b>${esc(t[0])}</b> <span class="small muted">– ${have.has(t[0].toLowerCase()) ? 'schon vorhanden' : esc(t[1])}</span></span></label>`).join('')}
    <div style="margin-top:10px"><label>Kategorie</label><select id="dtC">${dfCatOptions(dfCur)}</select></div><p class="small muted" style="margin-bottom:0">Allgemeine Beispiele. Bitte prüfen, ob sie zu Ihrer Apotheke passen. Angepasste Dateien laden Sie über „✏️ Ändern“ als neue Fassung hoch.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Ablegen', 'gold', dfTplSave]], true);
}
async function dfTplSave(){
  const sel = [...document.querySelectorAll('.dtV:checked')].map(c => DF_TPL[+c.value]), cat = document.getElementById('dtC').value, by = whoAmI(), add = []; if (!sel.length) return flash('Bitte mindestens eine Vorlage ankreuzen');
  if (dfBusy) return; dfBusy = true; flash('Wird abgelegt …');
  try { for (const t of sel) { const buf = await (await buildDocx([{ title: t[0], meta: [['Apotheke', apoName()]], html: dfTplHtml(t) }], { title: t[0] })).arrayBuffer(), fname = t[0] + '.docx'; add.push({ id: uid('df'), tpl: 1, title: t[0], fname, path: await dfSaveFile(fname, new Uint8Array(buf)), size: buf.byteLength, ext: 'docx', cat, note: t[1], text: await dfText('docx', buf), at: Date.now(), by }); } }
  catch(e){ dfBusy = false; return alertBox('Datei konnte nicht abgelegt werden', esc(e.message || e)); }
  dfBusy = false; closeDlg();
  mutate(d => { add.forEach(a => d.dfiles.push(a)); logAdd(d, 'Formulare: Vorlagen abgelegt: ' + add.map(a => a.title).join(', ')); }).then(() => { if (lastSaveOk) { render(); flash('✓ ' + add.length + (add.length === 1 ? ' Vorlage abgelegt' : ' Vorlagen abgelegt')); } });
}
function dfEditDlg(id){
  const f = dfById(id); if (!f || !canEdit()) return;
  dialog('✏️ Datei ändern', `<div><label>Titel *</label><input id="dfT" maxlength="100" value="${esc(f.title)}"></div>
    <div style="margin-top:10px"><label>Kategorie</label><select id="dfC">${dfCatOptions(f.cat)}</select></div>
    <div style="margin-top:10px"><label>Beschreibung</label><input id="dfN" maxlength="300" value="${esc(f.note || '')}"></div>
    <div style="margin-top:10px"><label>Neue Fassung der Datei hochladen (ersetzt die alte, optional)</label><input type="file" id="dfF"></div>
    <p class="small muted" style="margin-bottom:0">Datei: ${esc(f.fname)} · ${dfSize(f.size)}</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Speichern', 'gold', () => dfEditSave(id)]]);
}
async function dfEditSave(id){
  const f = dfById(id); if (!f) return;
  const title = document.getElementById('dfT').value.trim().slice(0, 100), cat = document.getElementById('dfC').value, note = document.getElementById('dfN').value.trim().slice(0, 300), nf = document.getElementById('dfF').files[0];
  if (!title) return flash('Bitte einen Titel eingeben');
  let rep = null;
  if (nf) {
    const ext = dfExt(nf.name);
    if (DF_BLOCK.includes(ext) || nf.size > DF_MAX || !nf.size) return alertBox('Datei nicht möglich', 'Dieser Dateityp ist nicht erlaubt, die Datei ist leer oder größer als 30 MB.');
    try { const buf = await nf.arrayBuffer(); rep = { fname: nf.name.slice(0, 150), path: await dfSaveFile(nf.name, new Uint8Array(buf)), size: nf.size, ext, text: await dfText(ext, buf) }; }
    catch(e){ return alertBox('Datei konnte nicht abgelegt werden', esc(e.message || e)); }
  }
  const by = whoAmI(), oldPath = f.path; closeDlg();
  mutate(d => { const x = d.dfiles.find(z => z.id === id); if (!x) return false; Object.assign(x, { title, cat, note, updatedAt: Date.now(), updatedBy: by }, rep || {}); logAdd(d, 'Formulare geändert: ' + title); })
    .then(() => { if (lastSaveOk) { if (rep) dfRemove(oldPath); render(); flash('✓ Gespeichert'); } });
}
function dfDel(id){
  const f = dfById(id); if (!f || !canEdit()) return;
  dialog('🗑️ Datei löschen?', `<p style="margin-top:0">„${esc(f.title)}“ wird gelöscht – auch die abgelegte Datei im QM-Ordner. Ihr Original auf Ihrem PC bleibt bestehen.</p>`, [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { const i = d.dfiles.findIndex(x => x.id === id); if (i < 0) return false; d.dfiles.splice(i, 1); logAdd(d, 'Formulare gelöscht: ' + f.title); }).then(() => { if (lastSaveOk) { dfRemove(f.path); render(); flash('✓ Gelöscht'); } }); }]]);
}
const DF_MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', txt: 'text/plain', csv: 'text/csv' };
async function dfGet(f){ try { return await dfRead(f.path); } catch(e){ alertBox('Datei nicht gefunden', 'Die Datei „' + esc(f.fname) + '“ wurde im Ordner „' + DF_DIR + '“ nicht gefunden. Wurde sie von Hand verschoben oder gelöscht?'); return null; } }
async function dfOpen(id){
  const f = dfById(id); if (!f) return; const b = await dfGet(f); if (!b) return;
  saveBlob(new Blob([b], { type: DF_MIME[f.ext] || 'application/octet-stream' }), f.fname);
  flash('✓ Datei wird heruntergeladen – bitte im Download-Fenster von Edge öffnen');
}
async function dfPrint(id){
  const f = dfById(id); if (!f) return; const b = await dfGet(f); if (!b) return;
  try {
    if (f.ext === 'docx') {
      const r = await docxToHtml(b);
      doPrint(f.title, `${S2_PCSS}${f.tpl ? '<style>.body table{width:100%}.body td:first-child{width:45%}</style>' : ''}<section class="doc first"><div class="body">${sanitizeHtml(stripMiniToc(r.html))}</div></section>`);
      flash('Druckfenster öffnet sich – der Ausdruck kann vom Word-Original leicht abweichen. Genau wie in Word: „⬇️ Öffnen“ und in Word drucken.');
    } else if (f.ext === 'pdf') {
      const u = URL.createObjectURL(new Blob([b], { type: 'application/pdf' })); const w = window.open(u, '_blank');
      if (!w) saveBlob(new Blob([b], { type: 'application/pdf' }), f.fname);
      flash('PDF geöffnet – dort oben rechts auf das Druck-Symbol klicken (oder Strg + P)');
    } else if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'].includes(f.ext)) {
      const u = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(new Blob([b], { type: DF_MIME[f.ext] || 'image/png' })); });
      doPrint(f.title, `<section class="doc first"><div class="body"><img src="${u}" style="max-width:100%"></div></section>`);
    } else if (f.ext === 'txt') {
      doPrint(f.title, `<section class="doc first"><div class="body"><pre style="white-space:pre-wrap;font-family:inherit">${esc(new TextDecoder('utf-8').decode(b))}</pre></div></section>`);
    } else { saveBlob(new Blob([b], { type: DF_MIME[f.ext] || 'application/octet-stream' }), f.fname); alertBox('Zum Drucken öffnen', 'Dieser Dateityp kann nicht direkt gedruckt werden. Die Datei wurde heruntergeladen – bitte in dem passenden Programm (z. B. Excel) öffnen und von dort drucken.'); }
  } catch(e){ alertBox('Drucken nicht möglich', esc(e.message || e) + '<br>Bitte die Datei mit „⬇️ Öffnen“ herunterladen und in Word bzw. dem passenden Programm drucken.'); }
}

/* ---------- Ansicht ---------- */
function dfRowHtml(f, q){
  const snip = q && SM.dfl !== 'name' && f.text ? dfSnippet(f.text, q) : '';
  return `<div class="dfrow" id="df_${esc(f.id)}"><span class="dfic">${dfIcon(f.ext)}</span><div style="flex:1;min-width:220px"><b>${esc(f.title)}</b> <span class="small muted">${esc(f.fname)}</span>
      ${f.cat && (q || true) ? `<div class="small muted">📁 ${esc(dfPathTxt(f.cat))}</div>` : ''}${f.note ? `<div class="small">${esc(f.note)}</div>` : ''}${snip ? `<div class="small dfsnip">… ${snip} …</div>` : ''}
      <div class="small muted">${dfSize(f.size)} · ${fmtDate(isoDate(new Date(f.updatedAt || f.at)))}${f.by ? ' · ' + esc(f.updatedBy || f.by) : ''}</div></div>
    <div class="row"><button class="btn gold small" onclick="dfPrint(${jsq(f.id)})">🖨️ Drucken</button><button class="btn ghost small" onclick="dfOpen(${jsq(f.id)})">⬇️ Öffnen</button>${canEdit() ? `<button class="btn ghost small" onclick="dfEditDlg(${jsq(f.id)})">✏️</button><button class="btn ghost small" onclick="dfDel(${jsq(f.id)})" title="Löschen">🗑️</button>` : ''}</div></div>`;
}
function dfSnippet(text, q){
  const w = String(q).toLowerCase().split(/\s+/).filter(Boolean)[0]; if (!w) return '';
  const i = text.toLowerCase().indexOf(w); if (i < 0) return '';
  const a = Math.max(0, i - 40), s = esc(text.slice(a, i + w.length + 60)), re = new RegExp('(' + esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
  return s.replace(re, '<mark>$1</mark>');
}
function renderDfl(){
  if (dfCur && !dfCatById(dfCur)) dfCur = '';
  const E = canEdit(), q = (SQ.dfl || '').trim(), kids = dfKids(dfCur);
  let list, body;
  if (q) {
    list = data.dfiles.filter(f => smMatch('dfl', q, [f.title, f.fname, f.note, f.cat ? dfPathTxt(f.cat) : ''].join(' '), [f.text, f.note].join(' '))).sort((a, b) => a.title.localeCompare(b.title, 'de'));
    body = list.length ? list.map(f => dfRowHtml(f, q)).join('') : '<p class="empty">Nichts gefunden.</p>';
  } else {
    list = data.dfiles.filter(f => (f.cat || '') === dfCur).sort((a, b) => a.title.localeCompare(b.title, 'de'));
    body = `${kids.map(c => `<div class="dfrow dffold"><span class="dfic">📁</span><div style="flex:1;min-width:200px;cursor:pointer" onclick="dfCur=${jsq(c.id)};render()"><b>${esc(c.name)}</b> <span class="small muted">${dfCount(c.id)} ${dfCount(c.id) === 1 ? 'Datei' : 'Dateien'}</span></div>${E ? `<div class="row"><button class="btn ghost small" onclick="dfCatDlg(${jsq(c.id)})" title="Umbenennen">✏️</button><button class="btn ghost small" onclick="dfCatDel(${jsq(c.id)})" title="Löschen">🗑️</button></div>` : ''}</div>`).join('')}
      ${list.map(f => dfRowHtml(f, '')).join('')}${!kids.length && !list.length ? `<p class="empty">${data.dfiles.length || data.dfCats.length ? 'In dieser Kategorie ist noch nichts.' : 'Noch keine Formulare. ' + (E ? 'Mit „⬆️ Hochladen“ legen Sie die erste Datei ab – z. B. eine Word-Vorlage, die Sie öfter ausdrucken.' : '')}</p>` : ''}`;
  }
  const crumbs = `<span class="dfcr" onclick="dfCur='';render()">📑 Alle Formulare</span>${dfPath(dfCur).map(c => ` › <span class="dfcr" onclick="dfCur=${jsq(c.id)};render()">${esc(c.name)}</span>`).join('')}`;
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">📑 Formulare ${helpBtn('dfl')}</h2>${E ? `<button class="btn ghost small" onclick="dfCatDlg('', ${jsq(dfCur)})">📁 ${dfCur ? 'Neuer Unterordner' : 'Neue Kategorie'}</button><button class="btn ghost small" onclick="dfTplDlg()">📚 Fertige Vorlagen</button><button class="btn gold" onclick="dfUploadDlg()">⬆️ Hochladen</button>` : ''}</div>
    <p class="small muted">Hier liegen <b>Formulare und Vorlagen zu verschiedenen Themen</b> – z. B. Word-Dokumente, die Sie öfter ausdrucken. Ein Klick auf „🖨️ Drucken“ druckt die Datei.${modOn('ah') ? ' Dokumente, die <b>erklären, wie etwas geht</b>, gehören unter 🧰 Arbeitshilfen.' : ''}</p>
    ${smBar('dfl', '🔍 Formular suchen (Name oder Inhalt) …')}
    ${q ? `<p class="small muted" style="margin-bottom:0">${list.length} Treffer · <a href="#" onclick="SQ.dfl='';render();return false">Suche beenden</a></p>` : `<p style="margin:12px 0 0">${crumbs}</p>`}</div>
    <div class="card">${body}</div>`;
}

HELP.dfl = ['Formulare (Dateien ablegen und drucken)', `<p style="margin-top:0">Unter <b>📑 Formulare</b> liegen Dateien, die Sie immer wieder brauchen – z. B. Word-Vorlagen zum Ausdrucken. Word-Dokumente, die <b>erklären, wie etwas geht</b>, gehören unter 🧰 Arbeitshilfen.</p>
  <ul><li><b>Hochladen</b> (Leitung/Bearbeiter): „⬆️ Hochladen“ → Dateien wählen → Kategorie wählen. Die Datei wird <b>dauerhaft im QM-Ordner</b> abgelegt.</li>
  <li><b>📚 Fertige Vorlagen:</b> Wareneingang, Einarbeitung und Rückruf als Word-Datei ablegen lassen, dann drucken oder in Word anpassen.</li>
  <li><b>Kategorien:</b> „📁 Neue Kategorie“ (z. B. „Druckvorlagen“). Innerhalb einer Kategorie legen Sie mit „📁 Neuer Unterordner“ weitere Ordner an. Klicken Sie auf einen Ordner, um ihn zu öffnen; oben zeigt der Pfad, wo Sie sind.</li>
  <li><b>Drucken:</b> „🖨️ Drucken“. Bei Word-Dateien wird der Inhalt für den Druck umgesetzt – das Aussehen kann leicht vom Original abweichen. Für einen <b>originalgetreuen</b> Ausdruck: „⬇️ Öffnen“ und in Word drucken. PDF-Dateien öffnen sich zum Drucken in einem neuen Fenster.</li>
  <li><b>Suchen:</b> Suchfeld oben; daneben wählen Sie „in Name und Inhalt“, „nur im Namen“ oder „nur im Inhalt“. Der Inhalt ist bei <b>Word-Dateien (.docx)</b> und Textdateien durchsuchbar, bei PDF nur Name und Beschreibung.</li></ul>
  <p class="small muted">Nicht erlaubt sind Programmdateien (z. B. .exe). Bitte keine Patientendaten ablegen.</p>`];
HELP_ORDER.splice(HELP_ORDER.indexOf('inc') + 1, 0, 'dfl');

(function(){
  const st = document.createElement('style');
  st.textContent = `.dfrow{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 6px;border-bottom:1px solid #eee}.dffold{background:#f4f8f5}.dfic{font-size:24px;width:32px;text-align:center}.dfcr{cursor:pointer;color:var(--navy);text-decoration:underline}.dfsnip{background:#fffbea;padding:2px 6px;border-radius:4px}.dfsnip mark{background:#ffe38a}`;
  document.head.appendChild(st);
})();
