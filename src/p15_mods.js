/* ============================================================
   🧩 BEREICHE EIN-/AUSSCHALTEN, REITER-GRUPPEN, 🧰 ARBEITSHILFEN (seit 2.9)
   settings.mods = { schluessel: 0 }  → 0 = ausgeschaltet (fehlt = an). Daten bleiben beim Ausschalten immer erhalten.
   Arbeitshilfen: data.helps:[{id,title,cat,goal,who,steps:[text],notes,docId,off,createdAt,createdBy,updatedAt,updatedBy,hist:[{at,by,title,steps,notes,file,text}],
     file:{fname,path,size,at,by} + text (Suchtext) = Word-Dokument im Ordner „Arbeitshilfen“ (seit 3.5)}]
   Jeder darf Arbeitshilfen schreiben und ändern (Verlauf bleibt erhalten); archivieren canEdit(), löschen lead().
   ============================================================ */
const MODS = {
  dfl:   { ic: '📑', t: 'Formulare', d: 'Dateien (z. B. Word-Vorlagen) ablegen, in Kategorien ordnen, suchen und ausdrucken.' },
  ah:    { ic: '🧰', t: 'Arbeitshilfen', d: 'Einzelne Abläufe Schritt für Schritt erklärt – auch von Mitarbeitern selbst geschrieben.' },
  train: { ic: '🎓', t: 'Schulungen', d: 'Schulungen und Unterweisungen mit Nachweis und Quiz.' },
  inc:   { ic: '📝', t: 'Fehler & Beschwerden', d: 'Meldungen von Fehlern, Beinahe-Fehlern und Beschwerden.' },
  th:    { ic: '🌡️', t: 'Temperatur & Hygiene', d: 'Temperatur- und Hygienepläne mit Monatsübersicht, Lücken und Kurve.' },
  dev:   { ic: '🔧', t: 'Geräte & Prüfmittel', d: 'Wartung, Kalibrierung und Eichung mit Terminen und Nachweisen.' },
  sup:   { ic: '🚚', t: 'Lieferanten', d: 'Lieferanten mit Bewertung und Reklamationen.' },
  mgmt:  { ic: '🧭', t: 'Managementbewertung', d: 'Jährliche Bewertung des QM durch die Leitung.' }
};
const MOD_VIEW = { th: 'th', dev: 'dev', sup: 'sup', dfl: 'dfl', ah: 'ah', train: 'train', inc: 'inc', mgmt: 'mgmt' };
const MOD_AREA = { th: 'th', dev: 'dev', sup: 'sup', train: 'train', inc: 'inc', mgmt: 'mgmt' };   // Bereich in der Fristen-Übersicht → Schlüssel
function modOn(k){ const m = S().mods; return !(m && typeof m === 'object' && m[k] === 0) ; }
function modSet(k, on){
  if (!lead()) return;
  mutate(d => { const m = d.settings.mods = d.settings.mods && typeof d.settings.mods === 'object' ? d.settings.mods : {}; if (on) delete m[k]; else m[k] = 0; if (!Object.keys(m).length) delete d.settings.mods; logAdd(d, 'Bereich „' + (MODS[k] ? MODS[k].t : k) + '“ ' + (on ? 'eingeschaltet' : 'ausgeschaltet')); })
    .then(() => { if (!on && view === MOD_VIEW[k]) view = 'hb'; render(); flash(on ? '✓ Eingeschaltet' : '✓ Ausgeschaltet – die Daten bleiben erhalten'); });
}
function modsCardHtml(keys){
  if (!lead()) return '';
  const ks = (keys || Object.keys(MODS)).filter(k => MODS[k]);
  return `<div class="card"><h2>🧩 Bereiche ein- und ausschalten ${helpBtn('mods')}</h2>
    <p class="small muted" style="margin-top:0">Welche Bereiche zeigt das Programm? Gilt für <b>alle</b> Arbeitsplätze. Ein ausgeschalteter Bereich verschwindet aus den Reitern, von der Startseite und aus den Fristen. <b>Nichts wird gelöscht</b> – beim Wiedereinschalten ist alles wieder da.</p>
    <table class="lst"><tbody>${ks.map(k => { const m = MODS[k]; return `<tr><td style="width:36px;font-size:20px">${m.ic}</td><td><b>${esc(m.t)}</b><div class="small muted">${esc(m.d)}</div></td><td style="width:210px;text-align:right">${modOn(k) ? '<span class="badge green">eingeschaltet</span> <button class="btn ghost small" onclick="modSet(\'' + k + '\',false)">Ausschalten</button>' : '<span class="badge">ausgeschaltet</span> <button class="btn gold small" onclick="modSet(\'' + k + '\',true)">Einschalten</button>'}</td></tr>`; }).join('')}</tbody></table></div>`;
}

/* ---------- ⚙️ Einstellungen, geordnet wie die Reiter ---------- */
let setSec = '';
const SET_SECS = [
  ['hb', '📘 Handbuch', 'Reiter: Handbuch · Arbeitshilfen · Links · Archiv', 'lead'],
  ['dl', '⏰ Fristen', 'Reiter: Fristen (und die Erinnerungen oben im Programm)', 'all'],
  ['q', '✅ Qualität', 'Reiter: Interne Audits · Selbstinspektion · Maßnahmen · Fehler & Beschwerden · Managementbewertung', 'lead'],
  ['al', '🏪 Alltag', 'Reiter: Formulare · Temperatur & Hygiene · Schulungen · Geräte · Lieferanten', 'lead'],
  ['allg', '⚙️ Allgemein', 'Mitarbeiter, Rechte, Sicherung, dieser PC, App', 'all']
];
function setRhythmCard(){
  const sel = (id, fn, opts, cur) => `<select id="${id}" data-nokeep="1" style="width:auto" onchange="${fn}">${opts.map(([v, t]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `<div class="card"><h2>⏱️ Rhythmen und Fristen</h2><p class="small muted" style="margin-top:0">Wie oft sollen die einzelnen Dinge gemacht werden? Die Fristen erscheinen automatisch unter ⏰ Fristen.</p>
    <table class="lst"><tbody>
    <tr><td><b>📋 Interne Audits</b><div class="small muted">Reiter ✅ Qualität › Interne Audits</div></td><td>${sel('stAud', 'setAudPerYear(this.value)', [[1, '1× jährlich'], [2, '2× jährlich']], audPerYear())}</td></tr>
    <tr><td><b>🔍 Selbstinspektion</b><div class="small muted">Reiter ✅ Qualität › Selbstinspektion</div></td><td>${sel('stSi', "setS('siMonths', this.value)", [[6, 'alle 6 Monate'], [12, 'alle 12 Monate'], [24, 'alle 24 Monate']], siMonths())}</td></tr>
    <tr><td><b>🧭 Managementbewertung</b><div class="small muted">Reiter ✅ Qualität › Managementbewertung</div></td><td>${sel('stMg', 'setMgmtMonths(this.value)', [[6, 'alle 6 Monate'], [12, 'jährlich'], [24, 'alle 2 Jahre']], mgmtMonths())}</td></tr>
    <tr><td><b>📘 Überprüfung der Kapitel</b><div class="small muted">Reiter 📘 Handbuch – steht unter „Apotheke und Handbuch“</div></td><td><span class="small muted">alle ${reviewMonths()} Monate</span> <button class="btn ghost small" onclick="setSec='hb';render()">ändern →</button></td></tr>
    </tbody></table></div>`;
}
function settingsSecs(){ return SET_SECS.filter(s => s[3] === 'all' || lead()); }
function setSecHtml(k){
  const L = lead();
  if (k === 'hb') return setCardApo() + setCardGroups() + setCardVarch() + modsCardHtml(['ah']);
  if (k === 'dl') return (typeof remindCardHtml === 'function' ? remindCardHtml() : '');
  if (k === 'q') return setRhythmCard() + modsCardHtml(['inc', 'mgmt']) + '<div class="card"><p class="small muted" style="margin:0">💡 Die eigenen Fragen der Selbstinspektion und die Auditfragen ändern Sie direkt in den Reitern <b>Selbstinspektion</b> bzw. <b>Interne Audits</b>.</p></div>';
  if (k === 'al') return `<div class="card"><h2>⏱️ Bewertung der Lieferanten</h2><div class="row"><span>Lieferanten bewerten:</span><select id="stSup" data-nokeep="1" style="width:auto" onchange="setSupMonths(this.value)">${[6, 12, 24, 36].map(m => `<option value="${m}" ${supMonths() === m ? 'selected' : ''}>alle ${m} Monate</option>`).join('')}</select></div><p class="small muted" style="margin-bottom:0">Reiter 🏪 Alltag › Lieferanten. Gilt für alle Lieferanten, bei denen nichts anderes eingetragen ist. Die Abstände für Geräte stellen Sie direkt beim Gerät ein.</p></div>` + modsCardHtml(['dfl', 'th', 'train', 'dev', 'sup']) + thSetCard() + thOldCard() + '<div class="card"><p class="small muted" style="margin:0">💡 Temperatur- und Hygienepläne legen Sie im Reiter <b>Temperatur &amp; Hygiene</b> an, Kategorien für Formulare im Reiter <b>Formulare</b> („📁 Neue Kategorie“).</p></div>';
  return (L ? setCardPeople() + setCardPin() + setCardBackup() : '') + setCardPc() + installCard() + (!L ? loginCard() : '');
}
function renderSettings(){
  const secs = settingsSecs(); if (!secs.some(s => s[0] === setSec)) setSec = secs[0][0];
  const cur = secs.find(s => s[0] === setSec);
  app().innerHTML = `<div class="card setnav"><h2 style="margin:0 0 8px">⚙️ Einstellungen</h2><div class="row">${secs.map(s => `<button class="btn ${s[0] === setSec ? 'green' : 'ghost'}" data-sec="${s[0]}" onclick="setSec='${s[0]}';render();window.scrollTo(0,0)">${s[1]}</button>`).join('')}</div>
    <p class="small muted" style="margin:10px 0 0">${esc(cur[1])} – ${esc(cur[2])}${lead() ? '' : ' · Hier sehen Sie nur die Einstellungen für diesen PC.'}</p></div>${setSecHtml(setSec)}`;
}

/* ---------- Reiter in Gruppen ---------- */
const TAB_GROUPS = [['g_hb', '📘 Handbuch', ['hb', 'ah', 'links', 'archiv']], ['g_dl', '⏰ Fristen', ['dl']], ['g_q', '✅ Qualität', ['reads', 'si', 'mass', 'inc', 'mgmt']], ['g_al', '🏪 Alltag', ['dfl', 'th', 'train', 'dev', 'sup']], ['g_h', '⚙️ Hilfe & Einstellungen', ['hilfe', 'settings']]];
function viewOk(v){
  const e = VIEWS.find(x => x[0] === v); if (!e) return false;
  for (const [m, vv] of Object.entries(MOD_VIEW)) if (vv === v && !modOn(m)) return false;
  return !e[2] || (e[2] === 'rel' ? canRelease() : e[2] === 'edit' ? canEdit() : lead());
}
function tabsHtml(){
  const vis = VIEWS.filter(v => viewOk(v[0])), n = openReadCount();
  const btn = ([k, t]) => `<button class="tab sub ${view === k ? 'active' : ''}" data-view="${k}" onclick="setView('${k}')">${t}${tabBadge(k)}${k === 'reads' && n ? ` <span class="count" title="noch offene Lesebestätigungen (alle Mitarbeiter zusammen)">${n}</span>` : ''}${k === 'archiv' && data.docs.some(x => x.status === 'archiv') ? ` <span class="count">${data.docs.filter(x => x.status === 'archiv').length}</span>` : ''}</button>`;
  const gs = TAB_GROUPS.map(([g, t, ks]) => ({ g, t, items: ks.map(k => vis.find(v => v[0] === k)).filter(Boolean) })).filter(x => x.items.length);
  const act = (gs.find(x => x.items.some(i => i[0] === view)) || gs[0] || {}).g;
  const top = gs.map(x => {
    const red = x.items.some(i => /count red/.test(tabBadge(i[0])));
    const single = x.items.length === 1;
    return `<button class="tab grp ${x.g === act ? 'active' : ''}" data-grp="${x.g}" onclick="${single ? `setView('${x.items[0][0]}')` : `setView('${(x.items.find(i => i[0] === view) || x.items[0])[0]}')`}">${x.t}${red ? ' <span class="count red">!</span>' : ''}</button>`;
  }).join('');
  const subs = gs.map(x => `<div class="subrow ${x.g === act && x.items.length > 1 ? 'on' : ''}" data-g="${x.g}">${x.items.map(i => btn(i)).join('')}</div>`).join('');
  return `<div class="tabrow">${top}</div>${subs}`;
}

/* ---------- 🧰 Arbeitshilfen ---------- */
let ahCur = '', ahQ = '', ahCat = '', ahShowOff = false;
function ahById(id){ return data.helps.find(h => h.id === id); }
function ahCats(){ return [...new Set(data.helps.filter(h => !h.off).map(h => h.cat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')); }
function ahMatch(h, q){ return smMatch('ah', q, h.title + ' ' + (h.cat || ''), [h.goal, h.who, h.notes, h.file ? h.text : '', ...(h.steps || [])].join(' ')); }
/* Word-Dokumente (seit 3.5): Original im Ordner, Anzeige wird beim Öffnen aus der Datei erzeugt und je PC kurz gemerkt */
const AH_DIR = 'Arbeitshilfen', AH_DOC = new Map();
async function ahDocHtml(file){
  if (AH_DOC.has(file.path)) return AH_DOC.get(file.path);
  const r = await docxToHtml(await dfRead(file.path, AH_DIR)), v = { html: sanitizeHtml(stripMiniToc(r.html)), warn: r.warnings || [] };
  if (AH_DOC.size > 8) AH_DOC.clear(); AH_DOC.set(file.path, v); return v;
}
function ahMissing(file){ return `Die Datei „${esc(file.fname)}“ wurde im Ordner „${AH_DIR}“ nicht gefunden oder ist nicht lesbar.${demo ? '' : ' Wurde sie von Hand verschoben oder gelöscht?'}`; }
function ahDocBox(d){ return (d.warn.length ? `<div class="hint small">Die Anzeige weicht etwas vom Original ab. ${d.warn.map(esc).join(' ')}</div>` : '') + (d.html.trim() ? `<div class="doc-body">${d.html}</div>` : '<p class="empty">Das Dokument enthält keinen Text.</p>'); }
async function ahDocShow(id){
  const h = ahById(id); if (!h || !h.file) return; const path = h.file.path; let out;
  try { out = ahDocBox(await ahDocHtml(h.file)); } catch(e){ out = `<div class="warn">${ahMissing(h.file)}</div>`; }
  const el = document.getElementById('ahDoc'); if (el && el.dataset.path === path) el.innerHTML = out;
}
async function ahFileOpen(id, ix){
  const h = ahById(id), f = h && (ix == null ? h.file : (h.hist[ix] || {}).file); if (!f) return;
  try { saveBlob(new Blob([await dfRead(f.path, AH_DIR)], { type: DF_MIME.docx }), f.fname); flash('✓ Word-Datei wird heruntergeladen'); } catch(e){ alertBox('Datei nicht gefunden', ahMissing(f)); }
}
/* prüft und legt ab; wirft eine verständliche Meldung */
async function ahFilePut(f){
  const ext = dfExt(f.name);
  if (ext === 'doc') throw new Error('altes Word-Format. Bitte in Word öffnen und mit „Speichern unter“ als „Word-Dokument (.docx)“ speichern');
  if (ext !== 'docx') throw new Error('kein Word-Dokument (.docx)');
  if (f.size > DF_MAX) throw new Error('größer als 30 MB'); if (!f.size) throw new Error('leer');
  const buf = await f.arrayBuffer(); try { await docxToHtml(buf); } catch(e){ throw new Error('lässt sich nicht lesen (beschädigt oder mit Kennwort geschützt)'); }
  return { file: { fname: f.name.slice(0, 150), path: await dfSaveFile(f.name, new Uint8Array(buf), AH_DIR), size: f.size, at: Date.now(), by: whoAmI() }, text: await dfText('docx', buf) };
}
function ahUpDlg(){
  if (demo) return alertBox('Nicht im Probemodus', 'Zum Ablegen von Dateien muss das QM-Handbuch mit dem Ordner verbunden sein.');
  const docs = orderedDocs(visible).filter(x => x.kind === 'kap' || x.kind === 'sop');
  dialog('⬆️ Word-Dokument hochladen', `<p style="margin-top:0" class="small muted">Jedes Dokument wird eine eigene Arbeitshilfe. Der Inhalt ist danach <b>direkt hier lesbar</b>, und die Word-Datei bleibt als Original erhalten.</p>
    <label>Word-Dokumente (.docx) *</label><input type="file" id="auF" accept=".docx" multiple>
    <div class="grid g2" style="margin-top:10px"><div><label>Rubrik (zum Sortieren)</label><input id="auC" list="auCl" maxlength="40" value="${esc(ahCat)}" placeholder="z. B. Kasse, Labor, Lager"><datalist id="auCl">${ahCats().map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div><label>Verbindliche Regel dazu (optional)</label><select id="auD"><option value="">– keine –</option>${docs.map(x => `<option value="${esc(x.id)}">${esc(docName(x))}</option>`).join('')}</select></div></div>
    <p class="small muted" style="margin-bottom:0">Der Dateiname wird zum Titel, Sie können ihn später ändern. 🔒 Bitte keine Patientendaten hochladen. Vordrucke zum Ausfüllen gehören unter 📑 Formulare.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Hochladen', 'gold', ahUpload]]);
}
async function ahUpload(){
  const files = [...document.getElementById('auF').files]; if (!files.length) return flash('Bitte mindestens ein Word-Dokument auswählen');
  if (dfBusy) return; const cat = document.getElementById('auC').value.trim().slice(0, 40), docId = document.getElementById('auD').value, by = whoAmI(), add = [], bad = [], have = new Set(data.helps.map(h => h.title.toLowerCase()));
  dfBusy = true; flash('Wird abgelegt …');
  for (const f of files) {
    const title = f.name.replace(/\.[^.]+$/, '').trim().slice(0, 100) || 'Dokument';
    if (have.has(title.toLowerCase())) { bad.push(f.name + ': gibt es schon. Für eine neue Fassung bitte die Arbeitshilfe öffnen und „✏️ Bearbeiten“ wählen'); continue; }
    try { const r = await ahFilePut(f), t = Date.now(); add.push({ id: uid('ah'), title, cat, goal: '', who: '', steps: [], notes: '', docId, off: false, hist: [], createdAt: t, createdBy: by, updatedAt: t, updatedBy: by, ...r }); have.add(title.toLowerCase()); }
    catch(e){ bad.push(f.name + ': ' + (e.message || e)); }
  }
  dfBusy = false; const rest = () => bad.length && alertBox(add.length ? 'Nicht alle Dokumente wurden hochgeladen' : 'Nichts hochgeladen', bad.map(esc).join('<br>'));
  if (!add.length) return rest();
  closeDlg();
  mutate(d => { d.helps.push(...add); logAdd(d, 'Arbeitshilfe hochgeladen: ' + add.map(a => a.title).join(', ')); }).then(() => { if (!lastSaveOk) return; ahShowOff = false; ahCur = add.length === 1 ? add[0].id : ''; view = 'ah'; render(); flash('✓ ' + add.length + (add.length === 1 ? ' Dokument hochgeladen' : ' Dokumente hochgeladen')); rest(); });
}
function ahOld(h){ return { at: h.updatedAt || h.createdAt || Date.now(), by: h.updatedBy || h.createdBy || '', title: h.title, steps: h.steps, notes: h.notes, ...(h.file ? { file: h.file, text: h.text } : {}) }; }
function ahLines(s){ return String(s || '').split(/\r?\n/).map(x => x.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim()).filter(Boolean).slice(0, 60); }
function ahOpen(id){ ahCur = id; render(); window.scrollTo(0, 0); }
function renderAh(){
  const h = ahCur ? ahById(ahCur) : null; if (ahCur && !h) ahCur = '';
  if (h) { app().innerHTML = ahDetailHtml(h); if (h.file && !AH_DOC.has(h.file.path)) ahDocShow(h.id); return; }
  const q = ahQ.trim().toLowerCase(), list = data.helps.filter(x => (ahShowOff ? x.off : !x.off) && (!ahCat || x.cat === ahCat) && ahMatch(x, q)).sort((a, b) => String(a.cat || '~').localeCompare(String(b.cat || '~'), 'de') || a.title.localeCompare(b.title, 'de'));
  const cats = ahCats(), nOff = data.helps.filter(x => x.off).length;
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">🧰 Arbeitshilfen ${helpBtn('ah')}</h2>${canEdit() && nOff ? `<button class="btn ghost small" onclick="ahShowOff=!ahShowOff;render()">${ahShowOff ? '← zurück zu den aktiven' : '🗄️ Archivierte (' + nOff + ')'}</button>` : ''}<button class="btn ghost" onclick="ahUpDlg()">⬆️ Word-Dokument hochladen</button><button class="btn gold" onclick="ahDlg()">➕ Neue Arbeitshilfe</button></div>
    <p class="small muted">Hier wird erklärt, <b>wie etwas gemacht wird</b> – Schritt für Schritt, kurz und praktisch. Jede/r darf eine Arbeitshilfe schreiben, als Word-Dokument hochladen oder verbessern; frühere Fassungen bleiben erhalten.${modOn('dfl') ? ' Vordrucke zum <b>Ausdrucken und Ausfüllen</b> liegen unter 📑 Formulare.' : ''}</p>
    <div class="hint small" id="ahSop"><b>Arbeitshilfe oder SOP?</b> Arbeitshilfen sind <b>praktische Tipps vom Team</b> und nicht verbindlich. Die <b>verbindlichen, freigegebenen Regeln</b> sind die SOPs im <a href="#" onclick="setView('hb');return false">📘 Handbuch</a>. Widersprechen sich beide, gilt die SOP.</div>
    <div class="row">${smBar('ah', '🔍 Arbeitshilfe suchen (Name oder Inhalt) …', 'ahQ=this.value;ahList()', 'ahList()', ahQ)}</div>
    ${cats.length ? `<div class="row" style="margin-top:8px"><button class="btn ${ahCat ? 'ghost' : 'green'} small" onclick="ahCat='';render()">Alle</button>${cats.map(c => `<button class="btn ${ahCat === c ? 'green' : 'ghost'} small" onclick="ahCat=${jsq(c)};render()">${esc(c)}</button>`).join('')}</div>` : ''}</div>
    <div id="ahList">${ahListHtml(list)}</div>`;
}
function ahListHtml(list){
  if (!list.length) return `<div class="card"><p class="empty">${data.helps.length ? 'Nichts gefunden.' : 'Noch keine Arbeitshilfe. Mit „➕ Neue Arbeitshilfe“ oder „⬆️ Word-Dokument hochladen“ legen Sie die erste an – z. B. „Rezept bedrucken“, „Kühlschrank abtauen“ oder „Retoure abwickeln“.'}</p></div>`;
  return `<div class="card">${list.map(x => `<div class="ahrow" onclick="ahOpen(${jsq(x.id)})"><span class="ahic">${x.file ? '📝' : '🧰'}</span><div style="flex:1;min-width:200px"><b>${esc(x.title)}</b>${x.cat ? ` <span class="badge">${esc(x.cat)}</span>` : ''}<div class="small muted">${esc(x.goal || (x.file ? String(x.text || '').slice(0, 120) + (String(x.text || '').length > 120 ? ' …' : '') : (x.steps || []).slice(0, 2).join(' → ')))}</div>${x.file && ahQ.trim() && SM.ah !== 'name' && dfSnippet(x.text || '', ahQ.trim()) ? `<div class="small dfsnip">… ${dfSnippet(x.text, ahQ.trim())} …</div>` : ''}</div><div class="small muted" style="text-align:right">${x.file ? 'Word-Dokument' : (x.steps || []).length + ((x.steps || []).length === 1 ? ' Schritt' : ' Schritte')}<br>${x.updatedAt ? fmtDate(isoDate(new Date(x.updatedAt))) : ''}</div></div>`).join('')}</div>`;
}
function ahList(){
  const q = ahQ.trim().toLowerCase(), list = data.helps.filter(x => (ahShowOff ? x.off : !x.off) && (!ahCat || x.cat === ahCat) && ahMatch(x, q)).sort((a, b) => String(a.cat || '~').localeCompare(String(b.cat || '~'), 'de') || a.title.localeCompare(b.title, 'de'));
  const el = document.getElementById('ahList'); if (el) el.innerHTML = ahListHtml(list);
}
function ahDetailHtml(h){
  const doc = h.docId && byId(h.docId), when = h.updatedAt ? fmtDate(isoDate(new Date(h.updatedAt))) : '';
  return `<div class="card"><div class="row"><button class="btn ghost small" onclick="ahOpen('')">← Alle Arbeitshilfen</button><span style="flex:1"></span>
      <button class="btn ghost small" onclick="ahPdf(${jsq(h.id)})">${h.file ? '🖨️ Drucken / PDF' : '📄 Als PDF'}</button>${h.file ? `<button class="btn ghost small" onclick="ahFileOpen(${jsq(h.id)})">⬇️ Word-Datei öffnen</button>` : ''}<button class="btn gold small" onclick="ahDlg(${jsq(h.id)})">✏️ Bearbeiten</button></div>
    <h2 style="margin:14px 0 4px">🧰 ${esc(h.title)} ${h.off ? '<span class="badge">archiviert</span>' : ''}</h2>
    <p class="small muted" style="margin-top:0">${h.cat ? esc(h.cat) + ' · ' : ''}zuletzt geändert ${when}${h.updatedBy ? ' von ' + esc(h.updatedBy) : ''}${h.createdBy && h.createdBy !== h.updatedBy ? ' · angelegt von ' + esc(h.createdBy) : ''}</p>
    ${h.goal ? `<p><b>Wofür:</b> ${esc(h.goal)}</p>` : ''}${h.who ? `<p><b>Wer / wann:</b> ${esc(h.who)}</p>` : ''}
    ${h.file ? `<div id="ahDoc" data-path="${esc(h.file.path)}">${AH_DOC.has(h.file.path) ? ahDocBox(AH_DOC.get(h.file.path)) : '<p class="muted">Dokument wird geladen …</p>'}</div>` : `<ol class="ahsteps">${(h.steps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>`}
    ${h.notes ? `<div class="ahnote"><b>💡 Tipps und Hinweise</b><br>${nl2br(h.notes)}</div>` : ''}
    ${doc ? `<p style="margin-top:14px">📘 Verbindliche Regel dazu: <a href="#" onclick="openDoc(${jsq(doc.id)});return false">${esc(docName(doc))}</a></p>` : ''}
    <div class="row" style="margin-top:16px">${(h.hist || []).length ? `<button class="btn ghost small" onclick="ahHist(${jsq(h.id)})">🕘 Frühere Fassungen (${h.hist.length})</button>` : ''}
      ${canEdit() ? `<button class="btn ghost small" onclick="ahArch(${jsq(h.id)})">${h.off ? '↩️ Wiederherstellen' : '🗄️ Archivieren'}</button>` : ''}${lead() ? `<button class="btn danger small" onclick="ahDel(${jsq(h.id)})">🗑️ Löschen</button>` : ''}</div></div>`;
}
function ahDlg(id){
  const h = id ? ahById(id) : { title: '', cat: '', goal: '', who: '', steps: [], notes: '', docId: '' }; if (!h) return;
  const docs = orderedDocs(visible).filter(x => x.kind === 'kap' || x.kind === 'sop');
  dialog(id ? '✏️ Arbeitshilfe ändern' : '➕ Neue Arbeitshilfe', `<div class="grid g2"><div><label>Titel *</label><input id="ahT" maxlength="100" value="${esc(h.title)}" placeholder="z. B. Retoure abwickeln"></div>
    <div><label>Rubrik (zum Sortieren)</label><input id="ahC" list="ahCl" maxlength="40" value="${esc(h.cat || '')}" placeholder="z. B. Kasse, Labor, Lager"><datalist id="ahCl">${ahCats().map(c => `<option value="${esc(c)}">`).join('')}</datalist></div></div>
    <div style="margin-top:10px"><label>Wofür ist das? (ein Satz)</label><input id="ahG" maxlength="200" value="${esc(h.goal || '')}"></div>
    <div style="margin-top:10px"><label>Wer macht es, wann?</label><input id="ahW" maxlength="200" value="${esc(h.who || '')}" placeholder="z. B. PKA, jeden Morgen"></div>
    ${h.file ? `<div style="margin-top:10px"><label>Neue Fassung hochladen (optional, .docx)</label><input type="file" id="ahF" accept=".docx"><div class="small muted">Jetzige Datei: ${esc(h.file.fname)}. So ändern Sie den Inhalt: „⬇️ Word-Datei öffnen“, in Word ändern und speichern, dann hier hochladen. Die bisherige Fassung bleibt erhalten.</div></div>` : `<div style="margin-top:10px"><label>Schritte * – <span class="muted small">pro Zeile ein Schritt, die Nummerierung macht das Programm</span></label><textarea id="ahS" rows="9" style="width:100%">${esc((h.steps || []).join('\n'))}</textarea></div>`}
    <div style="margin-top:10px"><label>Tipps und Hinweise</label><textarea id="ahN" rows="3" style="width:100%">${esc(h.notes || '')}</textarea></div>
    <div style="margin-top:10px"><label>Verbindliche Regel dazu: Kapitel / SOP (optional, nur als Verweis)</label><select id="ahD"><option value="">– keins –</option>${docs.map(x => `<option value="${esc(x.id)}" ${h.docId === x.id ? 'selected' : ''}>${esc(docName(x))}</option>`).join('')}</select></div>`,
    [['Abbrechen', 'ghost', closeDlg], ['Speichern', 'gold', () => ahSave(id)]], true);
}
async function ahSave(id){
  const cur = id && ahById(id), isF = !!(cur && cur.file), g = i => document.getElementById(i).value, v = { title: g('ahT').trim().slice(0, 100), cat: g('ahC').trim().slice(0, 40), goal: g('ahG').trim().slice(0, 200), who: g('ahW').trim().slice(0, 200), steps: isF ? cur.steps : ahLines(g('ahS')), notes: g('ahN').trim().slice(0, 3000), docId: g('ahD') };
  if (!v.title) { flash('Bitte einen Titel eingeben'); return document.getElementById('ahT').focus(); }
  if (!isF && !v.steps.length) { flash('Bitte mindestens einen Schritt eingeben'); return document.getElementById('ahS').focus(); }
  const nf = isF && document.getElementById('ahF').files[0];
  if (nf) { if (dfBusy) return; dfBusy = true; try { Object.assign(v, await ahFilePut(nf)); } catch(e){ return alertBox('Datei nicht möglich', esc(nf.name + ': ' + (e.message || e))); } finally { dfBusy = false; } }
  const by = whoAmI(), nid = id || uid('ah');
  closeDlg();
  mutate(d => {
    let h = id && d.helps.find(x => x.id === id);
    if (id && !h) return false;
    if (!h) { h = { id: nid, hist: [], off: false, createdAt: Date.now(), createdBy: by }; d.helps.push(h); }
    else if (v.file || h.title !== v.title || h.notes !== v.notes || JSON.stringify(h.steps) !== JSON.stringify(v.steps)) { h.hist = (h.hist || []).concat([ahOld(h)]).slice(-10); }
    Object.assign(h, v, { updatedAt: Date.now(), updatedBy: by });
    logAdd(d, 'Arbeitshilfe ' + (id ? 'geändert' : 'angelegt') + ': ' + v.title);
  }).then(() => { if (lastSaveOk) { ahCur = nid; view = 'ah'; render(); flash('✓ Gespeichert'); } });
}
function ahHist(id){
  const h = ahById(id); if (!h) return;
  dialog('🕘 Frühere Fassungen', (h.hist || []).slice().reverse().map((x, i) => `<details style="margin:6px 0"><summary><b>${fmtDate(isoDate(new Date(x.at)))}</b> · ${esc(x.by || '–')} · ${esc(x.title)}</summary>${x.file ? `<p class="small">📝 ${esc(x.file.fname)} <button class="btn ghost small" onclick="ahFileOpen(${jsq(id)},${h.hist.length - 1 - i})">⬇️ Öffnen</button></p>` : `<ol>${(x.steps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>`}${x.notes ? `<p class="small">${nl2br(x.notes)}</p>` : ''}${canEdit() ? `<button class="btn ghost small" onclick="ahRestore(${jsq(id)},${(h.hist.length - 1 - i)})">↩️ Diese Fassung wiederherstellen</button>` : ''}</details>`).join(''), [['Schließen', 'ghost', closeDlg]], true);
}
function ahRestore(id, ix){
  const by = whoAmI(); closeDlg();
  mutate(d => { const h = d.helps.find(x => x.id === id); const o = h && h.hist && h.hist[ix]; if (!o) return false; h.hist = h.hist.concat([ahOld(h)]).slice(-10); h.title = o.title; h.steps = o.steps; h.notes = o.notes; if (o.file) { h.file = o.file; h.text = o.text || ''; } h.updatedAt = Date.now(); h.updatedBy = by; logAdd(d, 'Arbeitshilfe frühere Fassung wiederhergestellt: ' + h.title); }).then(() => { render(); flash('✓ Wiederhergestellt'); });
}
function ahArch(id){ if (!canEdit()) return; mutate(d => { const h = d.helps.find(x => x.id === id); if (!h) return false; h.off = !h.off; logAdd(d, 'Arbeitshilfe ' + (h.off ? 'archiviert' : 'wiederhergestellt') + ': ' + h.title); }).then(() => { ahCur = ''; ahShowOff = false; render(); flash('✓ Erledigt'); }); }
function ahDel(id){
  const h = ahById(id); if (!h || !lead()) return;
  dialog('🗑️ Arbeitshilfe löschen?', `<p style="margin-top:0">„${esc(h.title)}“ wird endgültig gelöscht${h.file ? ', auch die Word-Datei mit allen früheren Fassungen im QM-Ordner' : ''}. Tipp: Mit „Archivieren“ bleibt sie erhalten, ist aber nicht mehr sichtbar.</p>`, [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { const i = d.helps.findIndex(x => x.id === id); if (i < 0) return false; logAdd(d, 'Arbeitshilfe gelöscht: ' + d.helps[i].title); d.helps.splice(i, 1); }).then(() => { if (lastSaveOk) [h, ...(h.hist || [])].forEach(x => x.file && dfRemove(x.file.path, AH_DIR)); ahCur = ''; render(); flash('✓ Gelöscht'); }); }]]);
}
async function ahPdf(id){
  const h = ahById(id); if (!h) return; let doc = '';
  if (h.file) { try { doc = (await ahDocHtml(h.file)).html; } catch(e){ return alertBox('Datei nicht gefunden', ahMissing(h.file)); } }
  const body = `${S2_PCSS}<section class="doc first"><h1 class="dt">${esc(h.title)}</h1>${metaTable([['Apotheke', apoName()], ['Rubrik', h.cat || '–'], ['Wer / wann', h.who || '–'], ['Stand', fmtDate(isoDate(new Date(h.updatedAt || Date.now()))) + (h.updatedBy ? ' · ' + h.updatedBy : '')]])}
    <div class="body">${h.goal ? `<p><b>Wofür:</b> ${esc(h.goal)}</p>` : ''}${h.file ? doc : `<ol>${(h.steps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>`}${h.notes ? `<h2>Tipps und Hinweise</h2><p>${nl2br(h.notes)}</p>` : ''}<p class="s2note">Arbeitshilfe (praktische Tipps, nicht verbindlich). Es gelten die freigegebenen SOPs im QM-Handbuch.</p></div></section>`;
  pdfHint(() => doPrint(fileSafe('Arbeitshilfe ' + h.title), body));
}
/* Nachweis für das Amtsapotheker-Paket */
async function helpsSection(){
  const l = data.helps.filter(h => !h.off), docs = {}; if (!l.length) return null;
  for (const h of l) if (h.file) { try { docs[h.id] = (await ahDocHtml(h.file)).html; } catch(e){ docs[h.id] = `<p><i>${ahMissing(h.file)}</i></p><p>${esc(h.text || '')}</p>`; } }
  return { title: 'Arbeitshilfen', meta: [['Apotheke', apoName()], ['Anzahl', String(l.length)], ['Hinweis', 'Praktische Tipps, nicht verbindlich. Es gelten die freigegebenen SOPs.']], html: l.map(h => `<h2>${esc(h.title)}</h2>${h.cat ? `<p><i>${esc(h.cat)}</i></p>` : ''}${h.goal ? `<p>${esc(h.goal)}</p>` : ''}${h.file ? docs[h.id] : `<ol>${(h.steps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>`}${h.notes ? `<p>${nl2br(h.notes)}</p>` : ''}`).join('') };
}

HELP.ah = ['Arbeitshilfen', `<p style="margin-top:0">Eine <b>Arbeitshilfe</b> erklärt einen einzelnen Ablauf – kurz, in Schritten, so wie man es am Arbeitsplatz braucht (z. B. „Retoure abwickeln“).</p>
  <ul><li><b>Neu anlegen:</b> „➕ Neue Arbeitshilfe“ – Titel, Schritte (pro Zeile einer), optional Tipps und ein verknüpftes Kapitel.</li>
  <li><b>Word-Dokument hochladen:</b> „⬆️ Word-Dokument hochladen“ → Datei (.docx) wählen. Der Inhalt ist danach hier lesbar und durchsuchbar. <b>Ändern:</b> „⬇️ Word-Datei öffnen“, in Word ändern und speichern, dann „✏️ Bearbeiten“ → neue Fassung hochladen.</li>
  <li><b>Jede/r darf schreiben und verbessern.</b> Wer wann etwas geändert hat, steht dabei; unter „🕘 Frühere Fassungen“ ist die alte Fassung wieder da.</li>
  <li><b>Archivieren</b> (Leitung/Bearbeiter) nimmt eine Arbeitshilfe aus der Liste, ohne sie zu löschen. <b>Löschen</b> kann nur die Leitung.</li>
  <li>Als <b>PDF</b> können Sie eine Arbeitshilfe ausdrucken und aushängen.</li></ul>
  <p class="small muted">Arbeitshilfen und SOPs sind bewusst <b>getrennt</b>: SOPs stehen im Handbuch, werden freigegeben und sind <b>verbindlich</b>. Arbeitshilfen sind <b>praktische Tipps vom Team</b>. Bei Widersprüchen gilt die SOP.</p>`];
HELP.mods = ['Bereiche ein- und ausschalten', `<p style="margin-top:0">Unter ⚙️ Einstellungen → <b>🧩 Bereiche</b> (nur Leitung) schalten Sie Bereiche aus, die Sie nicht brauchen. Der Bereich verschwindet dann aus den Reitern, von der Startseite und aus den Fristen und Erinnerungen – für <b>alle</b> Arbeitsplätze.</p>
  <p><b>Es geht nichts verloren:</b> Alle Einträge bleiben gespeichert. Beim Wiedereinschalten ist alles wieder da.</p>`];
HELP_ORDER.splice(HELP_ORDER.indexOf('si'), 0, 'ah');
HELP_ORDER.push('mods');

(function(){
  const st = document.createElement('style');
  st.textContent = `.tabs{display:block}.tabrow{display:flex;gap:4px;flex-wrap:wrap}.tab.grp{font-weight:600}.subrow{display:none;gap:4px;flex-wrap:wrap;margin-top:8px;padding:5px 6px;background:rgba(0,0,0,.2);border-radius:10px}.subrow.on{display:flex}.tab.sub{font-size:15px;padding:6px 12px}
  .ahrow{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:10px 8px;border-bottom:1px solid #eee;cursor:pointer}.ahrow:hover{background:#f2f7f4}.ahic{font-size:22px}.ahsteps{font-size:17px;line-height:1.55}.ahsteps li{margin:6px 0}.ahnote{background:#fff6dc;border-left:4px solid var(--gold);padding:10px 14px;border-radius:6px;margin-top:12px}`;
  document.head.appendChild(st);
})();
