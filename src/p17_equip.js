/* ============================================================
   🔧 GERÄTE & PRÜFMITTEL und 🚚 LIEFERANTEN (seit 3.1)
   devices:[{id,no,name,maker,serial,loc,resp,firm,note,checks:[{id,what,months,due}],status:'ok'|'defekt',off,
             log:[{id,date,kind:'pruef'|'defekt'|'ok'|'info',check,what,res:'ok'|'maengel'|'nein'|'',by,note,file:{name,path,size}|null,at,pc}],createdAt,createdBy}]
   suppliers:[{id,no,name,cat,contact,phone,mail,note,months,permit,permitUntil,status:''|'ja'|'bedingt'|'nein',off,
             evals:[{id,date,by,sc:{lief,qual,rekl,serv},avg,res,note,at}],claims:[{id,date,desc,by,done,doneNote,at}],createdAt,createdBy}]
   settings.supMonths = Abstand der Lieferantenbewertung (Standard 12). Zertifikate liegen im Unterordner „Nachweise Geräte“.
   Prüfungen eintragen, Defekt melden, Reklamation eintragen: alle. Anlegen/ändern/archivieren/bewerten: canEdit(). Löschen: lead().
   ============================================================ */
const EQ_DIR = 'Nachweise Geräte';
const EQ_RES = { ok: 'in Ordnung', maengel: 'mit Mängeln', nein: 'nicht bestanden' };
const EQ_KIND = { pruef: 'Prüfung', defekt: 'Defekt gemeldet', ok: 'wieder einsatzbereit', info: 'Hinweis' };
const EQ_WHAT = ['Wartung', 'Kalibrierung', 'Eichung', 'Messtechnische Kontrolle', 'Funktionsprüfung', 'Prüfung durch Fachfirma', 'Reinigung', 'Batteriewechsel'];
const EQ_MON = [[1, 'jeden Monat'], [3, 'alle 3 Monate'], [6, 'alle 6 Monate'], [12, 'jährlich'], [24, 'alle 2 Jahre'], [36, 'alle 3 Jahre'], [48, 'alle 4 Jahre'], [60, 'alle 5 Jahre']];
/* allgemeine Beispiele ohne Gewähr – Abstände prüft die Apotheke selbst */
const EQ_MUSTER = [['Arzneimittel-Kühlschrank', 'Wartung', 12], ['Thermometer Kühlschrank', 'Kalibrierung', 12], ['Thermometer Lagerraum', 'Kalibrierung', 12], ['Rezepturwaage', 'Eichung', 24], ['Analysenwaage', 'Eichung', 24], ['Blutdruckmessgerät', 'Messtechnische Kontrolle', 24], ['Rezepturabzug', 'Prüfung durch Fachfirma', 12], ['Kommissionierautomat', 'Wartung', 12], ['Feuerlöscher', 'Prüfung durch Fachfirma', 24]];
const SUP_CAT = ['Großhandel', 'Hersteller', 'Rezeptur / Ausgangsstoffe', 'Verpackung / Bedarf', 'Medizinprodukte', 'Dienstleister', 'Sonstige'];
const SUP_CRIT = { lief: 'Lieferzuverlässigkeit', qual: 'Qualität der Ware / Leistung', rekl: 'Umgang mit Reklamationen', serv: 'Erreichbarkeit und Service' };
const SUP_ST = { '': ['noch nicht bewertet', ''], ja: ['geeignet', 'green'], bedingt: ['bedingt geeignet', 'draft'], nein: ['nicht geeignet', 'red'] };
let eqCur = '', supCur = '', eqOff = false, supOff = false;
SM.dev = 'both'; SM.sup = 'both'; SQ.dev = ''; SQ.sup = '';

/* ---------- Aufbereiten geladener Daten (aus normData) ---------- */
function eqNorm(d){
  const arr = v => Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && x.id) : [], str = v => typeof v === 'string' ? v : '', iso = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  d.devices = arr(d.devices).filter(x => str(x.name));
  d.devices.forEach(x => {
    if (x.plan !== undefined) x.plan = str(x.plan);
    for (const k of ['no', 'maker', 'serial', 'loc', 'resp', 'firm', 'note']) x[k] = str(x[k]);
    x.off = !!x.off; x.status = x.status === 'defekt' ? 'defekt' : 'ok'; x.checks = arr(x.checks); x.log = arr(x.log);
    x.checks.forEach(c => { c.what = str(c.what) || 'Prüfung'; c.months = +c.months > 0 && +c.months <= 120 ? +c.months : 12; c.due = iso(c.due); });
    x.log.forEach(l => { l.date = iso(l.date); if (!EQ_KIND[l.kind]) l.kind = 'info'; if (!(l.file && typeof l.file === 'object' && str(l.file.path))) l.file = null; });
  });
  d.suppliers = arr(d.suppliers).filter(x => str(x.name));
  d.suppliers.forEach(x => {
    for (const k of ['no', 'cat', 'contact', 'phone', 'mail', 'note', 'permit']) x[k] = str(x[k]);
    x.permitUntil = iso(x.permitUntil); x.off = !!x.off; x.months = +x.months > 0 && +x.months <= 120 ? +x.months : 0; if (!SUP_ST[x.status]) x.status = '';
    x.evals = arr(x.evals).filter(e => iso(e.date)); x.evals.forEach(e => { if (!e.sc || typeof e.sc !== 'object') e.sc = {}; e.avg = +e.avg || 0; if (!SUP_ST[e.res]) e.res = ''; });
    x.claims = arr(x.claims); x.claims.forEach(c => { c.date = iso(c.date); c.desc = str(c.desc); c.done = iso(c.done); });
  });
}

/* ---------- Dateien (Prüfzertifikate) ---------- */
async function eqSaveFile(f){
  if (demo || !dirHandle) throw new Error('Im Probemodus können keine Dateien abgelegt werden.');
  if (DF_BLOCK.includes(dfExt(f.name)) || f.size > DF_MAX || !f.size) throw new Error('Dieser Dateityp ist nicht erlaubt, oder die Datei ist leer bzw. größer als 30 MB.');
  const dir = await dirHandle.getDirectoryHandle(EQ_DIR, { create: true });
  const path = today() + ' ' + Math.random().toString(36).slice(2, 6) + ' ' + f.name.replace(/[\\/:*?"<>|]+/g, '_').slice(-120);
  await writeFile(dir, path, new Blob([new Uint8Array(await f.arrayBuffer())]));
  return { name: f.name.slice(0, 150), path, size: f.size };
}
async function eqFile(id, lid){
  const x = devById(id), l = x && x.log.find(z => z.id === lid); if (!l || !l.file) return;
  try {
    const dir = await dirHandle.getDirectoryHandle(EQ_DIR), b = await (await (await dir.getFileHandle(l.file.path)).getFile()).arrayBuffer();
    saveBlob(new Blob([b], { type: DF_MIME[dfExt(l.file.name)] || 'application/octet-stream' }), l.file.name);
  } catch(e){ alertBox('Datei nicht gefunden', 'Die Datei „' + esc(l.file.name) + '“ wurde im Ordner „' + EQ_DIR + '“ nicht gefunden.'); }
}

/* ============================================================
   🔧 GERÄTE
   ============================================================ */
function devById(id){ return data.devices.find(x => x.id === id); }
function devName(x){ return (x.no ? x.no + ' ' : '') + x.name; }
function devNext(x){ return x.checks.map(c => c.due).filter(Boolean).sort()[0] || ''; }
function devState(x){ if (x.off) return 'off'; if (x.status === 'defekt') return 'defekt'; const n = devNext(x); return n && n < today() ? 'over' : n && dlDays(n) <= 30 ? 'soon' : x.checks.some(c => !c.due) ? 'open' : 'ok'; }
function devBadge(x){
  const s = devState(x), n = devNext(x);
  return s === 'off' ? '<span class="badge">ausgemustert</span>' : s === 'defekt' ? '<span class="badge red">⛔ defekt – nicht benutzen</span>' : s === 'over' ? `<span class="badge red">Prüfung überfällig seit ${fmtDate(n)}</span>` : s === 'soon' ? `<span class="badge draft">Prüfung fällig ${fmtDate(n)}</span>` : s === 'open' ? '<span class="badge draft">Termin fehlt</span>' : '<span class="badge green">✓ in Ordnung</span>';
}
function eqSort(a, b){ return String(a.no || '~').localeCompare(String(b.no || '~'), 'de', { numeric: true }) || a.name.localeCompare(b.name, 'de'); }
function eqMonTxt(m){ const f = EQ_MON.find(x => x[0] === +m); return f ? f[1] : 'alle ' + m + ' Monate'; }
function devPlan(x){ const t = x.plan && modOn('th') ? frmById(x.plan) : null; return t && t.th && (!t.off || canRelease()) ? t : null; }
function devOpen(id){ eqCur = id; view = 'dev'; render(); window.scrollTo(0, 0); }
function renderDev(){
  const x = eqCur ? devById(eqCur) : null; if (eqCur && !x) eqCur = '';
  if (x) { app().innerHTML = devDetailHtml(x); return; }
  const E = canEdit(), nOff = data.devices.filter(z => z.off).length; if (!nOff || !E) eqOff = false;
  const list = data.devices.filter(z => z.off === eqOff && smMatch('dev', SQ.dev, devName(z), [z.maker, z.serial, z.loc, z.resp, z.firm, z.note, ...z.checks.map(c => c.what), ...z.log.map(l => (l.note || '') + ' ' + (l.by || ''))].join(' '))).sort(eqSort);
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">🔧 Geräte &amp; Prüfmittel ${helpBtn('dev')}</h2>${E && nOff ? `<button class="btn ghost small" onclick="eqOff=!eqOff;render()">${eqOff ? '← Geräte in Benutzung' : '🗄️ Ausgemusterte (' + nOff + ')'}</button>` : ''}
      ${E ? `<button class="btn ghost small" onclick="devListPdf()">📄 Liste als PDF</button><button class="btn ghost small" onclick="devMusterDlg()">📚 Häufige Geräte</button><button class="btn gold" onclick="devDlg('')">➕ Neues Gerät</button>` : ''}</div>
    <p class="small muted">Alle Geräte, die <b>gewartet, kalibriert oder geeicht</b> werden müssen. Die Termine erscheinen automatisch unter ⏰ Fristen.</p>${smBar('dev', '🔍 Gerät suchen …')}</div>
    <div class="card">${list.length ? list.map(z => `<div class="dfrow"><span class="dfic">🔧</span><div style="flex:1;min-width:220px;cursor:pointer" onclick="devOpen(${jsq(z.id)})"><b>${esc(devName(z))}</b> ${devBadge(z)}<div class="small muted">${[z.loc && '📍 ' + esc(z.loc), z.resp && '👤 ' + esc(z.resp), z.checks.map(c => esc(c.what) + (c.due ? ' ' + fmtDate(c.due) : ' – Termin fehlt')).join(', ')].filter(Boolean).join(' · ')}</div></div>
      <div class="row">${!z.off ? `<button class="btn gold small" onclick="devLogDlg(${jsq(z.id)})">✅ Prüfung eintragen</button>` : ''}<button class="btn ghost small" onclick="devOpen(${jsq(z.id)})">Öffnen ›</button></div></div>`).join('')
    : `<p class="empty">${data.devices.length ? 'Nichts gefunden.' : 'Noch keine Geräte.' + (E ? ' Am schnellsten geht es mit „📚 Häufige Geräte“.' : '')}</p>`}</div>`;
}
function devDetailHtml(x){
  const E = canEdit(), logs = [...x.log].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.at || 0) - (a.at || 0));
  return `<div class="card"><div class="row"><button class="btn ghost small" onclick="devOpen('')">‹ Alle Geräte</button><span style="flex:1"></span><button class="btn ghost small" onclick="devPdf(${jsq(x.id)})">📄 Gerätenachweis (PDF)</button>${E ? `<button class="btn ghost small" onclick="devDlg(${jsq(x.id)})">✏️ Bearbeiten</button>` : ''}</div>
    <h2 style="margin:14px 0 6px">🔧 ${esc(devName(x))} ${devBadge(x)}</h2>
    <div class="meta">${[['Standort', x.loc], ['Verantwortlich', x.resp], ['Hersteller / Typ', x.maker], ['Seriennummer', x.serial], ['Fachfirma', x.firm]].filter(r => r[1]).map(r => `<span>${r[0]}: <b>${esc(r[1])}</b></span>`).join('')}</div>${x.note ? `<p class="small">${nl2br(x.note)}</p>` : ''}
    ${x.checks.length ? `<table class="lst"><thead><tr><th>Was</th><th>Abstand</th><th>Nächster Termin</th></tr></thead><tbody>${x.checks.map(c => `<tr><td><b>${esc(c.what)}</b></td><td>${esc(eqMonTxt(c.months))}</td><td>${c.due ? `<span class="${!x.off && c.due < today() ? 'dlred' : ''}">${fmtDate(c.due)}</span>` : '<span class="muted">bitte eintragen</span>'}</td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Für dieses Gerät ist keine regelmäßige Prüfung eingetragen.</p>'}
    <div class="row" style="margin-top:14px">${!x.off ? `<button class="btn gold" onclick="devLogDlg(${jsq(x.id)})">✅ Prüfung eintragen</button>${x.status === 'defekt' ? (E ? `<button class="btn green" onclick="devOkDlg(${jsq(x.id)})">👍 Wieder einsatzbereit</button>` : '') : `<button class="btn danger" onclick="devDefDlg(${jsq(x.id)})">⛔ Defekt melden</button>`}` : ''}${devPlan(x) ? `<button class="btn ghost" onclick="thOpen(${jsq(x.plan)})">🌡️ Messwerte ansehen</button>` : ''}
      ${E ? `<button class="btn ghost small" onclick="devArch(${jsq(x.id)})">${x.off ? '↩️ Wieder in Benutzung nehmen' : '🗄️ Ausmustern'}</button>` : ''}${lead() ? `<button class="btn danger small" onclick="devDel(${jsq(x.id)})">🗑️ Löschen</button>` : ''}</div></div>
    <div class="card"><h2>📜 Verlauf</h2>${logs.length ? `<table class="lst"><thead><tr><th>Datum</th><th>Was</th><th>Ergebnis</th><th>Durchgeführt von</th><th>Bemerkung</th><th></th></tr></thead><tbody>${logs.map(l => `<tr><td>${fmtDate(l.date)}</td><td>${esc(l.kind === 'pruef' ? l.what || 'Prüfung' : EQ_KIND[l.kind])}</td><td>${l.res && EQ_RES[l.res] ? `<span class="badge ${l.res === 'ok' ? 'green' : l.res === 'nein' ? 'red' : 'draft'}">${EQ_RES[l.res]}</span>` : ''}</td><td>${esc(l.by || '')}</td><td>${nl2br(l.note || '')}</td><td>${l.file ? `<button class="btn ghost small" onclick="eqFile(${jsq(x.id)},${jsq(l.id)})" title="${esc(l.file.name)}">📎 Nachweis</button>` : ''}${lead() ? ` <button class="btn ghost small" title="Eintrag löschen" onclick="devLogDel(${jsq(x.id)},${jsq(l.id)})">🗑️</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Noch keine Einträge.</p>'}</div>`;
}
function devCheckRow(c){
  c = c || { id: '', what: '', months: 12, due: '' };
  const mon = EQ_MON.some(m => m[0] === +c.months) ? EQ_MON : [...EQ_MON, [c.months, eqMonTxt(c.months)]];
  return `<div class="row dvck" data-id="${esc(c.id)}" style="margin-bottom:6px"><input class="ckW" list="dvWl" maxlength="60" style="flex:2;min-width:160px" placeholder="z. B. Kalibrierung" value="${esc(c.what)}"><select class="ckM" style="flex:1;min-width:130px">${mon.map(([v, t]) => `<option value="${v}" ${+c.months === v ? 'selected' : ''}>${t}</option>`).join('')}</select><input class="ckD" type="date" style="flex:1;min-width:140px" value="${esc(c.due)}" title="Nächster Termin"><button class="btn ghost small" title="Zeile entfernen" onclick="this.parentElement.remove()">✕</button></div>`;
}
function devDlg(id){
  if (!canEdit()) return;
  const x = id ? devById(id) : { no: '', name: '', maker: '', serial: '', loc: '', resp: '', firm: '', note: '', checks: [] }; if (!x) return;
  dialog(id ? '✏️ Gerät bearbeiten' : '➕ Neues Gerät', `<div class="grid" style="grid-template-columns:120px 1fr"><div><label>Nummer</label><input id="dvNo" maxlength="20" value="${esc(x.no)}" placeholder="z. B. G 1"></div><div><label>Bezeichnung *</label><input id="dvN" maxlength="100" value="${esc(x.name)}" placeholder="z. B. Rezepturwaage"></div></div>
    <div class="grid g2" style="margin-top:10px"><div><label>Standort</label><input id="dvL" maxlength="80" value="${esc(x.loc)}" placeholder="z. B. Labor"></div><div><label>Verantwortlich</label><input id="dvR" list="dvPpl" maxlength="80" value="${esc(x.resp)}"><datalist id="dvPpl">${pplOptions()}</datalist></div>
      <div><label>Hersteller / Typ</label><input id="dvM" maxlength="100" value="${esc(x.maker)}"></div><div><label>Seriennummer</label><input id="dvS" maxlength="60" value="${esc(x.serial)}"></div></div>
    <div style="margin-top:10px"><label>Fachfirma / Ansprechpartner für Wartung</label><input id="dvF" maxlength="150" value="${esc(x.firm)}"></div>
    ${modOn('th') && thPlans(false).some(t => t.th === 'temp') ? `<div style="margin-top:10px"><label>Temperaturplan zu diesem Gerät (z. B. beim Kühlschrank)</label><select id="dvP"><option value="">– keiner –</option>${thPlans(false).filter(t => t.th === 'temp').map(t => `<option value="${esc(t.id)}" ${x.plan === t.id ? 'selected' : ''}>${esc((t.no ? t.no + ' ' : '') + t.title)}</option>`).join('')}</select></div>` : ''}
    <div style="margin-top:14px"><label>Was muss regelmäßig gemacht werden? <span class="small muted">(Was · wie oft · nächster Termin)</span></label><datalist id="dvWl">${EQ_WHAT.map(w => `<option value="${w}">`).join('')}</datalist><div id="dvC">${(x.checks.length ? x.checks : [null]).map(devCheckRow).join('')}</div>
      <button class="btn ghost small" onclick="document.getElementById('dvC').insertAdjacentHTML('beforeend', devCheckRow())">➕ Weitere Prüfung</button></div>
    <div style="margin-top:10px"><label>Bemerkung</label><textarea id="dvB" rows="2" maxlength="1000">${esc(x.note)}</textarea></div>`, [['Abbrechen', 'ghost', closeDlg], ['Speichern', 'gold', () => devSave(id)]], true);
}
function devSave(id){
  const g = i => document.getElementById(i).value.trim(), v = { no: g('dvNo'), name: g('dvN'), loc: g('dvL'), resp: g('dvR'), maker: g('dvM'), serial: g('dvS'), firm: g('dvF'), note: g('dvB') };
  const ps = document.getElementById('dvP'); if (ps && (ps.value || !(id && devById(id) && devById(id).plan && !ps.querySelector(`option[value="${CSS.escape(devById(id).plan)}"]`)))) v.plan = ps.value;   // archivierter Plan: Verbindung bleibt
  if (!v.name) { flash('Bitte eine Bezeichnung eingeben'); return document.getElementById('dvN').focus(); }
  v.checks = [...document.querySelectorAll('.dvck')].map(r => ({ id: r.dataset.id || uid('ck'), what: r.querySelector('.ckW').value.trim(), months: +r.querySelector('.ckM').value, due: r.querySelector('.ckD').value })).filter(c => c.what);
  const nid = id || uid('dv'), by = whoAmI(); closeDlg();
  mutate(d => {
    let x = id && d.devices.find(z => z.id === id); if (id && !x) return false;
    if (!x) { x = { id: nid, status: 'ok', off: false, log: [], createdAt: Date.now(), createdBy: by }; d.devices.push(x); }
    Object.assign(x, v, { updatedAt: Date.now() }); logAdd(d, 'Gerät ' + (id ? 'geändert' : 'angelegt') + ': ' + devName(x));
  }).then(() => { if (lastSaveOk) { devOpen(nid); flash('✓ Gespeichert'); } });
}
function devMusterDlg(){
  if (!canEdit()) return;
  const have = new Set(data.devices.map(x => x.name.toLowerCase()));
  dialog('📚 Häufige Geräte übernehmen', `<p style="margin-top:0">Kreuzen Sie an, was es bei Ihnen gibt. Die Termine tragen Sie danach beim Gerät ein.</p>${EQ_MUSTER.map(([n, w, m], i) => `<label style="display:block;margin:6px 0;font-weight:400"><input type="checkbox" class="dvMu" value="${i}" ${have.has(n.toLowerCase()) ? 'disabled' : ''}> <b>${n}</b> <span class="small muted">– ${w}, ${eqMonTxt(m)}${have.has(n.toLowerCase()) ? ' (schon vorhanden)' : ''}</span></label>`).join('')}
    <div class="warn small">Die Abstände sind nur <b>Vorschläge</b>. Bitte prüfen Sie sie anhand der Herstellerangaben und der für Sie geltenden Vorschriften.</div>`, [['Abbrechen', 'ghost', closeDlg], ['Übernehmen', 'gold', () => {
    const sel = [...document.querySelectorAll('.dvMu:checked')].map(c => EQ_MUSTER[+c.value]); if (!sel.length) return flash('Bitte mindestens ein Gerät ankreuzen');
    const by = whoAmI(); closeDlg();
    mutate(d => { sel.forEach(([n, w, m]) => d.devices.push({ id: uid('dv'), no: '', name: n, maker: '', serial: '', loc: '', resp: '', firm: '', note: '', checks: [{ id: uid('ck'), what: w, months: m, due: '' }], status: 'ok', off: false, log: [], createdAt: Date.now(), createdBy: by })); logAdd(d, sel.length + ' Geräte aus der Vorschlagsliste angelegt'); }).then(() => { if (lastSaveOk) { render(); flash('✓ ' + sel.length + (sel.length === 1 ? ' Gerät angelegt' : ' Geräte angelegt')); } });
  }]]);
}
function eqWho(){ const p = me(); return p ? p.name : lsGet('eqBy') || (lead() ? S().owner || '' : ''); }
function devLogDlg(id){
  const x = devById(id); if (!x || x.off) return;
  const first = [...x.checks].sort((a, b) => String(a.due || '0').localeCompare(String(b.due || '0')))[0];
  dialog('✅ Prüfung eintragen: ' + devName(x), `<div class="grid g2"><div><label>Was wurde gemacht? *</label><select id="dlK" onchange="devLogNext(${jsq(id)})">${x.checks.map(c => `<option value="${esc(c.id)}" ${first && first.id === c.id ? 'selected' : ''}>${esc(c.what)}</option>`).join('')}<option value="">Sonstiges (einmalig)</option></select></div>
      <div><label>Datum *</label><input id="dlD" type="date" max="${today()}" value="${today()}" onchange="devLogNext(${jsq(id)})"></div>
      <div><label>Ergebnis *</label><select id="dlE" onchange="devLogNext(${jsq(id)})">${Object.entries(EQ_RES).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></div>
      <div><label>Durchgeführt von (Name oder Firma) *</label><input id="dlB" list="dlPpl" maxlength="100" value="${esc(eqWho())}"><datalist id="dlPpl">${pplOptions()}${x.firm ? `<option value="${esc(x.firm)}">` : ''}</datalist></div></div>
    <div style="margin-top:10px" id="dlNb"><label>Nächster Termin</label><input id="dlN" type="date" ${canEdit() ? '' : 'disabled'}><div class="small muted" id="dlNt"></div></div>
    <div style="margin-top:10px"><label>Bemerkung</label><textarea id="dlT" rows="2" maxlength="1000"></textarea></div>
    <div style="margin-top:10px"><label>Prüfzertifikat / Protokoll anhängen (optional)</label><input type="file" id="dlF"></div>`, [['Abbrechen', 'ghost', closeDlg], ['Eintragen', 'gold', () => devLogSave(id)]], true);
  devLogNext(id);
}
function devLogNext(id){
  const x = devById(id), c = x && x.checks.find(z => z.id === document.getElementById('dlK').value), dt = document.getElementById('dlD').value, no = document.getElementById('dlE').value === 'nein';
  document.getElementById('dlNb').style.display = c ? '' : 'none'; if (!c || !dt) return;
  document.getElementById('dlN').value = no ? c.due : addMonths(dt, c.months);
  document.getElementById('dlNt').textContent = no ? 'Nicht bestanden: Der Termin bleibt stehen und das Gerät wird als defekt gekennzeichnet.' : 'Automatisch berechnet (' + eqMonTxt(c.months) + ').';
}
async function devLogSave(id){
  const x = devById(id); if (!x || dfBusy) return; const g = i => document.getElementById(i).value, by = g('dlB').trim(), date = g('dlD'), res = g('dlE'), cid = g('dlK'), next = g('dlN'), note = g('dlT').trim(), f = document.getElementById('dlF').files[0];
  if (!date || date > today()) return flash('Bitte ein gültiges Datum (nicht in der Zukunft) eingeben');
  if (!by) { flash('Bitte eintragen, wer es gemacht hat'); return document.getElementById('dlB').focus(); }
  if (!cid && !note) { flash('Bitte in der Bemerkung schreiben, was gemacht wurde'); return document.getElementById('dlT').focus(); }
  if (res !== 'ok' && !note) { flash('Bitte die Mängel in der Bemerkung beschreiben'); return document.getElementById('dlT').focus(); }
  if (cid && res !== 'nein' && next && next <= date) return flash('Der nächste Termin muss nach dem Prüfdatum liegen');
  let file = null;
  if (f) { dfBusy = true; try { file = await eqSaveFile(f); } catch(e){ dfBusy = false; return flash('Anhang nicht möglich: ' + (e.message || e)); } dfBusy = false; }
  if (!lead() && !me()) lsSet('eqBy', by);
  const c0 = x.checks.find(c => c.id === cid); closeDlg();
  mutate(d => {
    const y = d.devices.find(z => z.id === id); if (!y) return false; const c = y.checks.find(z => z.id === cid);
    y.log.push({ id: uid('lg'), date, kind: 'pruef', check: cid, what: c0 ? c0.what : 'Sonstiges', res, by, note, file, at: Date.now(), pc: PC });
    /* ältere Prüfung nachgetragen: ein schon späterer Termin bleibt stehen */
    if (c && res !== 'nein' && !y.log.some(l => l.kind === 'pruef' && l.check === cid && l.res !== 'nein' && l.date > date)) c.due = next || addMonths(date, c.months);
    if (res === 'nein') y.status = 'defekt';
    logAdd(d, 'Geräteprüfung: ' + devName(y) + ' – ' + (c0 ? c0.what : 'Sonstiges') + ' (' + EQ_RES[res] + ')');
  }).then(() => { if (!lastSaveOk) return; render(); flash('✓ Eingetragen'); if (res === 'nein') devAskInc(id, note); });
}
function devAskInc(id, note){
  const x = devById(id); if (!x || !modOn('inc')) return;
  dialog('Auch als Meldung erfassen?', `<p style="margin-top:0">„${esc(devName(x))}“ ist jetzt als <b>defekt</b> gekennzeichnet. Soll der Ausfall zusätzlich unter 📝 Fehler &amp; Beschwerden gemeldet werden (z. B. weil Ware betroffen ist)?</p>`, [['Nein, reicht so', 'ghost', closeDlg], ['Ja, melden', 'gold', () => { closeDlg(); incDlg('', { kind: 'sonst', area: 'Technik / EDV', desc: 'Geräteausfall: ' + devName(x) + (note ? ' – ' + note : '') }); }]]);
}
function devDefDlg(id){
  const x = devById(id); if (!x) return;
  dialog('⛔ Defekt melden: ' + devName(x), `<label>Was ist kaputt? *</label><textarea id="ddT" rows="3" maxlength="1000"></textarea><div style="margin-top:10px"><label>Gemeldet von *</label><input id="ddB" list="ddPpl" maxlength="100" value="${esc(eqWho())}"><datalist id="ddPpl">${pplOptions()}</datalist></div>`, [['Abbrechen', 'ghost', closeDlg], ['Melden', 'danger', () => {
    const t = document.getElementById('ddT').value.trim(), by = document.getElementById('ddB').value.trim(); if (!t || !by) return flash('Bitte beide Felder ausfüllen');
    if (!lead() && !me()) lsSet('eqBy', by); closeDlg(); devState2(id, 'defekt', 'defekt', by, t, '⛔ Als defekt gekennzeichnet', () => devAskInc(id, t));
  }]]);
}
function devOkDlg(id){
  const x = devById(id); if (!x || !canEdit()) return;
  dialog('👍 Wieder einsatzbereit: ' + devName(x), `<label>Was wurde gemacht? *</label><textarea id="ddT" rows="3" maxlength="1000" placeholder="z. B. Fühler getauscht, Funktion geprüft"></textarea>`, [['Abbrechen', 'ghost', closeDlg], ['Freigeben', 'green', () => { const t = document.getElementById('ddT').value.trim(); if (!t) return flash('Bitte kurz beschreiben'); closeDlg(); devState2(id, 'ok', 'ok', whoAmI(), t, '✓ Wieder einsatzbereit'); }]]);
}
function devState2(id, status, kind, by, note, msg, then){
  return mutate(d => { const y = d.devices.find(z => z.id === id); if (!y) return false; y.status = status; y.log.push({ id: uid('lg'), date: today(), kind, check: '', what: '', res: '', by, note, file: null, at: Date.now(), pc: PC }); logAdd(d, 'Gerät ' + devName(y) + ': ' + EQ_KIND[kind]); }).then(() => { if (!lastSaveOk) return; render(); flash(msg); if (then) then(); });
}
function devArch(id){
  if (!canEdit()) return; const by = whoAmI();
  mutate(d => { const y = d.devices.find(z => z.id === id); if (!y) return false; y.off = !y.off; y.log.push({ id: uid('lg'), date: today(), kind: 'info', check: '', what: '', res: '', by, note: y.off ? 'Gerät ausgemustert' : 'Gerät wieder in Benutzung genommen', file: null, at: Date.now(), pc: PC }); logAdd(d, 'Gerät ' + (y.off ? 'ausgemustert: ' : 'wieder in Benutzung: ') + devName(y)); }).then(() => { if (lastSaveOk) { render(); flash('✓ Erledigt – der Verlauf bleibt erhalten'); } });
}
function devDel(id){
  const x = devById(id); if (!x || !lead()) return;
  dialog('🗑️ Gerät löschen?', `<p style="margin-top:0">„${esc(devName(x))}“ wird mit dem <b>gesamten Verlauf (${x.log.length} Einträge)</b> gelöscht. Wenn Sie die Nachweise noch brauchen, nehmen Sie besser „🗄️ Ausmustern“.</p>`, [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { const i = d.devices.findIndex(z => z.id === id); if (i < 0) return false; logAdd(d, 'Gerät gelöscht: ' + devName(d.devices[i])); d.devices.splice(i, 1); }).then(() => { if (lastSaveOk) { eqCur = ''; render(); flash('✓ Gelöscht'); } }); }]]);
}
function devLogDel(id, lid){
  const x = devById(id), l = x && x.log.find(z => z.id === lid); if (!l || !lead()) return;
  dialog('🗑️ Eintrag löschen?', `<p style="margin-top:0">Der Eintrag vom <b>${fmtDate(l.date)}</b> wird gelöscht. Der nächste Termin ändert sich dadurch <b>nicht</b> – bitte bei Bedarf unter „✏️ Bearbeiten“ anpassen.</p>`, [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { const y = d.devices.find(z => z.id === id), i = y ? y.log.findIndex(z => z.id === lid) : -1; if (i < 0) return false; y.log.splice(i, 1); logAdd(d, 'Eintrag im Geräteverlauf gelöscht: ' + devName(y) + ' (' + fmtDate(l.date) + ')'); }).then(() => { if (lastSaveOk) { render(); flash('✓ Gelöscht'); } }); }]]);
}
function devLogTable(x){ return `<table class="s2"><thead><tr><th>Datum</th><th>Was</th><th>Ergebnis</th><th>Durchgeführt von</th><th>Bemerkung</th></tr></thead><tbody>${[...x.log].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.at || 0) - (a.at || 0)).map(l => `<tr><td>${fmtDate(l.date)}</td><td>${esc(l.kind === 'pruef' ? l.what || 'Prüfung' : EQ_KIND[l.kind])}</td><td>${esc(EQ_RES[l.res] || '')}</td><td>${esc(l.by || '')}</td><td>${nl2br(l.note || '')}${l.file ? (l.note ? '<br>' : '') + 'Anlage: ' + esc(l.file.name) : ''}</td></tr>`).join('')}</tbody></table>`; }
function devTable(list){ return `<table class="s2"><thead><tr><th>Nr.</th><th>Gerät</th><th>Standort</th><th>Verantwortlich</th><th>Prüfung</th><th>Nächster Termin</th><th>Zustand</th></tr></thead><tbody>${list.map(x => `<tr><td>${esc(x.no)}</td><td><b>${esc(x.name)}</b>${x.serial ? '<br>SN ' + esc(x.serial) : ''}</td><td>${esc(x.loc)}</td><td>${esc(x.resp)}</td><td>${x.checks.map(c => esc(c.what) + ' (' + esc(eqMonTxt(c.months)) + ')').join('<br>') || '–'}</td><td>${x.checks.map(c => c.due ? fmtDate(c.due) + (c.due < today() ? ' (überfällig)' : '') : 'offen').join('<br>') || '–'}</td><td>${x.status === 'defekt' ? 'defekt' : 'in Betrieb'}</td></tr>`).join('')}</tbody></table>`; }
function devPdf(id){
  const x = devById(id); if (!x) return;
  const body = `${S2_PCSS}<section class="doc first"><h1 class="dt">Gerätenachweis: ${esc(devName(x))}</h1>${metaTable([['Apotheke', apoName()], ['Standort', x.loc || '–'], ['Verantwortlich', x.resp || '–'], ['Hersteller / Typ', x.maker || '–'], ['Seriennummer', x.serial || '–'], ['Zustand', x.off ? 'ausgemustert' : x.status === 'defekt' ? 'defekt' : 'in Betrieb'], ['Stand', fmtTsT(Date.now())]])}
    <div class="body"><h2>Regelmäßige Prüfungen</h2>${x.checks.length ? `<ul>${x.checks.map(c => `<li>${esc(c.what)} – ${esc(eqMonTxt(c.months))}, nächster Termin: ${c.due ? fmtDate(c.due) : 'offen'}</li>`).join('')}</ul>` : '<p>–</p>'}<h2>Verlauf</h2>${x.log.length ? devLogTable(x) : '<p>Noch keine Einträge.</p>'}</div></section>`;
  pdfHint(() => doPrint(fileSafe('Gerätenachweis ' + devName(x)), body));
}
function devListPdf(){
  const l = data.devices.filter(x => !x.off).sort(eqSort);
  pdfHint(() => doPrint('Geräteliste ' + today(), `${S2_PCSS}${AUD_PCSS}<section class="doc first land"><h1 class="dt">Geräte und Prüfmittel</h1>${metaTable([['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())], ['Anzahl', String(l.length)]])}<div class="body">${devTable(l)}</div></section>`));
}

/* ============================================================
   🚚 LIEFERANTEN
   ============================================================ */
function supById(id){ return data.suppliers.find(x => x.id === id); }
function supName(x){ return (x.no ? x.no + ' ' : '') + x.name; }
function supMonths(x){ const n = parseInt(S().supMonths, 10); return (x && x.months) || ([6, 12, 24, 36].includes(n) ? n : 12); }
function supLast(x){ return [...x.evals].sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0))[0] || null; }
function supNext(x){ const l = supLast(x); return l ? addMonths(l.date, supMonths(x)) : ''; }
function supAvgTxt(n){ return n ? n.toFixed(1).replace('.', ',') : '–'; }
function supRes(avg){ return avg <= 2.5 ? 'ja' : avg <= 3.9 ? 'bedingt' : 'nein'; }
function supBadge(x){
  const s = SUP_ST[x.status], n = supNext(x), oc = x.claims.filter(c => !c.done).length;
  return `<span class="badge ${s[1]}">${s[0]}</span>${!x.off && n && n < today() ? ' <span class="badge red">Bewertung überfällig</span>' : ''}${!x.off && x.permitUntil && x.permitUntil < today() ? ' <span class="badge red">Erlaubnis abgelaufen</span>' : ''}${oc ? ` <span class="badge draft">${oc} offene Reklamation${oc === 1 ? '' : 'en'}</span>` : ''}${x.off ? ' <span class="badge">nicht mehr aktiv</span>' : ''}`;
}
function supOpen(id){ supCur = id; view = 'sup'; render(); window.scrollTo(0, 0); }
function renderSup(){
  const x = supCur ? supById(supCur) : null; if (supCur && !x) supCur = '';
  if (x) { app().innerHTML = supDetailHtml(x); return; }
  const E = canEdit(), nOff = data.suppliers.filter(z => z.off).length; if (!nOff || !E) supOff = false;
  const list = data.suppliers.filter(z => z.off === supOff && smMatch('sup', SQ.sup, supName(z), [z.cat, z.contact, z.phone, z.mail, z.note, z.permit, ...z.evals.map(e => e.note || ''), ...z.claims.map(c => c.desc)].join(' '))).sort(eqSort);
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">🚚 Lieferanten ${helpBtn('sup')}</h2>${E && nOff ? `<button class="btn ghost small" onclick="supOff=!supOff;render()">${supOff ? '← aktive Lieferanten' : '🗄️ Nicht mehr aktive (' + nOff + ')'}</button>` : ''}
      ${E ? `<button class="btn ghost small" onclick="supListPdf()">📄 Liste als PDF</button><button class="btn gold" onclick="supDlg('')">➕ Neuer Lieferant</button>` : ''}</div>
    <p class="small muted">Lieferanten und Dienstleister mit <b>regelmäßiger Bewertung</b> und <b>Reklamationen</b>. Reklamationen kann jede/r eintragen.</p>${smBar('sup', '🔍 Lieferant suchen …')}</div>
    <div class="card">${list.length ? list.map(z => `<div class="dfrow"><span class="dfic">🚚</span><div style="flex:1;min-width:220px;cursor:pointer" onclick="supOpen(${jsq(z.id)})"><b>${esc(supName(z))}</b> ${supBadge(z)}<div class="small muted">${[esc(z.cat), z.contact && '👤 ' + esc(z.contact), z.phone && '📞 ' + esc(z.phone), supNext(z) && 'nächste Bewertung ' + fmtDate(supNext(z))].filter(Boolean).join(' · ')}</div></div>
      <div class="row">${!z.off ? `<button class="btn ghost small" onclick="supClaimDlg(${jsq(z.id)})">↩️ Reklamation</button>${E ? `<button class="btn gold small" onclick="supEvalDlg(${jsq(z.id)})">⭐ Bewerten</button>` : ''}` : ''}<button class="btn ghost small" onclick="supOpen(${jsq(z.id)})">Öffnen ›</button></div></div>`).join('')
    : `<p class="empty">${data.suppliers.length ? 'Nichts gefunden.' : 'Noch keine Lieferanten.'}</p>`}</div>`;
}
function supDetailHtml(x){
  const E = canEdit(), ev = [...x.evals].sort((a, b) => b.date.localeCompare(a.date) || (b.at || 0) - (a.at || 0)), cl = [...x.claims].sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0) || String(b.date).localeCompare(String(a.date)));
  return `<div class="card"><div class="row"><button class="btn ghost small" onclick="supOpen('')">‹ Alle Lieferanten</button><span style="flex:1"></span>${E ? `<button class="btn ghost small" onclick="supPdf(${jsq(x.id)})">📄 Nachweis (PDF)</button><button class="btn ghost small" onclick="supDlg(${jsq(x.id)})">✏️ Bearbeiten</button>` : ''}</div>
    <h2 style="margin:14px 0 6px">🚚 ${esc(supName(x))} ${supBadge(x)}</h2>
    <div class="meta">${[['Art', x.cat], ['Ansprechpartner', x.contact], ['Telefon', x.phone], ['E-Mail', x.mail], ['Erlaubnis / Zertifikat', x.permit + (x.permitUntil ? ' (gültig bis ' + fmtDate(x.permitUntil) + ')' : '')], ['Nächste Bewertung', supNext(x) ? fmtDate(supNext(x)) : '']].filter(r => r[1]).map(r => `<span>${r[0]}: <b>${esc(r[1])}</b></span>`).join('')}</div>${x.note ? `<p class="small">${nl2br(x.note)}</p>` : ''}
    <div class="row" style="margin-top:14px">${!x.off ? `${E ? `<button class="btn gold" onclick="supEvalDlg(${jsq(x.id)})">⭐ Bewerten</button>` : ''}<button class="btn ghost" onclick="supClaimDlg(${jsq(x.id)})">↩️ Reklamation eintragen</button>` : ''}
      ${E ? `<button class="btn ghost small" onclick="supArch(${jsq(x.id)})">${x.off ? '↩️ Wieder aktiv' : '🗄️ Nicht mehr aktiv'}</button>` : ''}${lead() ? `<button class="btn danger small" onclick="supDel(${jsq(x.id)})">🗑️ Löschen</button>` : ''}</div></div>
    <div class="card"><h2>⭐ Bewertungen <span class="small muted">(Schulnoten 1 bis 6)</span></h2>${ev.length ? supEvTable(ev, 'lst') : '<p class="empty">Noch keine Bewertung.</p>'}</div>
    <div class="card"><h2>↩️ Reklamationen</h2>${cl.length ? `<table class="lst"><thead><tr><th>Datum</th><th>Was</th><th>Eingetragen von</th><th>Stand</th><th></th></tr></thead><tbody>${cl.map(c => `<tr><td>${fmtDate(c.date)}</td><td>${nl2br(c.desc)}</td><td>${esc(c.by || '')}</td><td>${c.done ? `<span class="badge green">erledigt ${fmtDate(c.done)}</span>${c.doneNote ? `<div class="small muted">${esc(c.doneNote)}</div>` : ''}` : '<span class="badge draft">offen</span>'}</td><td>${E && !c.done ? `<button class="btn ghost small" onclick="supClaimDone(${jsq(x.id)},${jsq(c.id)})">✓ Erledigt</button>` : ''}${lead() ? ` <button class="btn ghost small" title="Reklamation löschen" onclick="supClaimDel(${jsq(x.id)},${jsq(c.id)})">🗑️</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Keine Reklamationen.</p>'}</div>`;
}
function supEvTable(ev, cls){ return `<table class="${cls}"><thead><tr><th>Datum</th>${Object.values(SUP_CRIT).map(t => `<th>${t}</th>`).join('')}<th>Schnitt</th><th>Ergebnis</th><th>Bemerkung</th></tr></thead><tbody>${ev.map(e => `<tr><td>${fmtDate(e.date)}<br>${esc(e.by || '')}</td>${Object.keys(SUP_CRIT).map(k => `<td>${esc(e.sc[k] || '–')}</td>`).join('')}<td><b>${supAvgTxt(e.avg)}</b></td><td>${esc(SUP_ST[e.res][0])}</td><td>${nl2br(e.note || '')}</td></tr>`).join('')}</tbody></table>`; }
function supDlg(id){
  if (!canEdit()) return;
  const x = id ? supById(id) : { no: '', name: '', cat: 'Großhandel', contact: '', phone: '', mail: '', note: '', months: 0, permit: '', permitUntil: '' }; if (!x) return;
  const cats = SUP_CAT.includes(x.cat) || !x.cat ? SUP_CAT : [...SUP_CAT, x.cat], mon = [0, 6, 12, 24, 36].includes(x.months) ? [0, 6, 12, 24, 36] : [0, 6, 12, 24, 36, x.months];
  dialog(id ? '✏️ Lieferant bearbeiten' : '➕ Neuer Lieferant', `<div class="grid" style="grid-template-columns:120px 1fr"><div><label>Nummer</label><input id="spNo" maxlength="20" value="${esc(x.no)}" placeholder="z. B. L 1"></div><div><label>Name *</label><input id="spN" maxlength="100" value="${esc(x.name)}"></div></div>
    <div class="grid g2" style="margin-top:10px"><div><label>Art</label><select id="spC">${cats.map(c => `<option ${x.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div><div><label>Ansprechpartner</label><input id="spA" maxlength="100" value="${esc(x.contact)}"></div>
      <div><label>Telefon</label><input id="spT" maxlength="60" value="${esc(x.phone)}"></div><div><label>E-Mail</label><input id="spE" maxlength="100" value="${esc(x.mail)}"></div>
      <div><label>Erlaubnis / Zertifikat</label><input id="spP" maxlength="120" value="${esc(x.permit)}" placeholder="z. B. Großhandelserlaubnis liegt vor"></div><div><label>gültig bis (falls befristet)</label><input id="spU" type="date" value="${esc(x.permitUntil)}"></div>
      <div><label>Bewertung</label><select id="spM">${mon.map(m => `<option value="${m}" ${x.months === m ? 'selected' : ''}>${m ? 'alle ' + m + ' Monate' : 'wie in den Einstellungen (alle ' + supMonths() + ' Monate)'}</option>`).join('')}</select></div></div>
    <div style="margin-top:10px"><label>Bemerkung</label><textarea id="spB" rows="2" maxlength="1000">${esc(x.note)}</textarea></div>`, [['Abbrechen', 'ghost', closeDlg], ['Speichern', 'gold', () => supSave(id)]], true);
}
function supSave(id){
  const g = i => document.getElementById(i).value.trim(), v = { no: g('spNo'), name: g('spN'), cat: g('spC'), contact: g('spA'), phone: g('spT'), mail: g('spE'), permit: g('spP'), permitUntil: g('spU'), months: +g('spM'), note: g('spB') };
  if (!v.name) { flash('Bitte einen Namen eingeben'); return document.getElementById('spN').focus(); }
  const nid = id || uid('sp'), by = whoAmI(); closeDlg();
  mutate(d => { let x = id && d.suppliers.find(z => z.id === id); if (id && !x) return false; if (!x) { x = { id: nid, status: '', off: false, evals: [], claims: [], createdAt: Date.now(), createdBy: by }; d.suppliers.push(x); } Object.assign(x, v, { updatedAt: Date.now() }); logAdd(d, 'Lieferant ' + (id ? 'geändert' : 'angelegt') + ': ' + supName(x)); })
    .then(() => { if (lastSaveOk) { supOpen(nid); flash('✓ Gespeichert'); } });
}
function supEvalDlg(id){
  const x = supById(id); if (!x || !canEdit()) return; const l = supLast(x), from = l ? l.date : '', rk = x.claims.filter(c => c.date > from);
  dialog('⭐ Lieferant bewerten: ' + supName(x), `<div class="${rk.length ? 'warn' : 'okbox'} small" style="margin-top:0">${rk.length ? '<b>' + rk.length + ' Reklamation' + (rk.length === 1 ? '' : 'en') + '</b>' : 'Keine Reklamationen'} ${l ? 'seit der letzten Bewertung am ' + fmtDate(l.date) + ' (Schnitt ' + supAvgTxt(l.avg) + ')' : 'eingetragen'}.</div>
    <div class="grid g2" style="margin-top:10px"><div><label>Datum *</label><input id="svD" type="date" max="${today()}" value="${today()}"></div><div></div>
      ${Object.entries(SUP_CRIT).map(([k, t]) => `<div><label>${t} *</label><select class="svS" data-k="${k}" onchange="supEvalCalc()"><option value="">– Note wählen –</option>${['sehr gut', 'gut', 'befriedigend', 'ausreichend', 'mangelhaft', 'ungenügend'].map((n, i) => `<option value="${i + 1}">${i + 1} – ${n}</option>`).join('')}<option value="0">nicht beurteilbar</option></select></div>`).join('')}
      <div><label>Ergebnis * <span class="small muted" id="svT"></span></label><select id="svR"><option value="">– bitte erst Noten wählen –</option>${['ja', 'bedingt', 'nein'].map(k => `<option value="${k}">${SUP_ST[k][0]}</option>`).join('')}</select></div></div>
    <div style="margin-top:10px"><label>Bemerkung <span class="small muted">(Pflicht bei „bedingt“ und „nicht geeignet“)</span></label><textarea id="svB" rows="2" maxlength="1000"></textarea></div>`, [['Abbrechen', 'ghost', closeDlg], ['Bewertung speichern', 'gold', () => supEvalSave(id)]], true);
}
function supEvalVals(){ const sc = {}; let all = true; document.querySelectorAll('.svS').forEach(s => { if (s.value === '') all = false; else sc[s.dataset.k] = +s.value; }); const n = Object.values(sc).filter(v => v > 0); return { sc, all, avg: n.length ? Math.round(n.reduce((a, b) => a + b, 0) / n.length * 10) / 10 : 0 }; }
function supEvalCalc(){ const v = supEvalVals(); if (v.avg) document.getElementById('svR').value = supRes(v.avg); document.getElementById('svT').textContent = v.avg ? '(Vorschlag aus Schnitt ' + supAvgTxt(v.avg) + ')' : ''; }
function supEvalSave(id){
  const v = supEvalVals(), date = document.getElementById('svD').value, res = document.getElementById('svR').value, note = document.getElementById('svB').value.trim();
  if (!date || date > today()) return flash('Bitte ein gültiges Datum (nicht in der Zukunft) eingeben');
  if (!v.all || !v.avg) return flash('Bitte alle Noten wählen (mindestens eine Note 1 bis 6)');
  if (!res) return flash('Bitte ein Ergebnis wählen');
  if (res !== 'ja' && !note) { flash('Bitte in der Bemerkung begründen'); return document.getElementById('svB').focus(); }
  const by = whoAmI(); closeDlg();
  mutate(d => { const x = d.suppliers.find(z => z.id === id); if (!x) return false; x.evals.push({ id: uid('ev'), date, by, sc: v.sc, avg: v.avg, res, note, at: Date.now() }); x.status = supLast(x).res; logAdd(d, 'Lieferant bewertet: ' + supName(x) + ' – ' + SUP_ST[res][0]); })
    .then(() => { if (lastSaveOk) { render(); flash('✓ Bewertung gespeichert – nächste am ' + fmtDate(supNext(supById(id)))); } });
}
/* Aufruf aus „Fehler & Beschwerden“: erst den Lieferanten wählen, schon Geschriebenes mitnehmen */
function supClaimPick(desc){
  const l = data.suppliers.filter(x => !x.off).sort(eqSort);
  if (!l.length) return dialog('🚚 Problem mit einem Lieferanten', `<p style="margin-top:0">Es ist noch kein Lieferant angelegt. ${canEdit() ? 'Legen Sie ihn zuerst an, danach können Sie die Reklamation dort eintragen.' : 'Bitte die Leitung, ihn unter 🏪 Alltag → 🚚 Lieferanten anzulegen.'}</p>`, [['Schließen', 'ghost', closeDlg], ...(canEdit() ? [['➕ Lieferant anlegen', 'gold', () => { closeDlg(); supOpen(''); supDlg(''); }]] : [])]);
  dialog('🚚 Problem mit einem Lieferanten', `<label>Um welchen Lieferanten geht es? *</label><select id="spPick"><option value="">– bitte wählen –</option>${l.map(x => `<option value="${esc(x.id)}">${esc(supName(x))}</option>`).join('')}</select>`,
    [['Abbrechen', 'ghost', closeDlg], ['Weiter', 'gold', () => { const id = document.getElementById('spPick').value; if (!id) return flash('Bitte einen Lieferanten wählen'); closeDlg(); supOpen(id); supClaimDlg(id, desc); }]]);
}
function supClaimDlg(id, desc){
  const x = supById(id); if (!x || x.off) return;
  dialog('↩️ Reklamation: ' + supName(x), `<div class="grid g2"><div><label>Datum *</label><input id="scD" type="date" max="${today()}" value="${today()}"></div><div><label>Eingetragen von *</label><input id="scB" list="scPpl" maxlength="100" value="${esc(eqWho())}"><datalist id="scPpl">${pplOptions()}</datalist></div></div>
    <div style="margin-top:10px"><label>Was war nicht in Ordnung? * <span class="small muted">(ohne Namen von Patienten)</span></label><textarea id="scT" rows="3" maxlength="1000" placeholder="z. B. Ware beschädigt, falsche Menge, zu warm geliefert">${esc(desc || '')}</textarea></div>`, [['Abbrechen', 'ghost', closeDlg], ['Eintragen', 'gold', () => {
    const date = document.getElementById('scD').value, by = document.getElementById('scB').value.trim(), desc = document.getElementById('scT').value.trim();
    if (!date || date > today()) return flash('Bitte ein gültiges Datum eingeben'); if (!by || !desc) return flash('Bitte alle Felder ausfüllen');
    if (!lead() && !me()) lsSet('eqBy', by); closeDlg();
    mutate(d => { const y = d.suppliers.find(z => z.id === id); if (!y) return false; y.claims.push({ id: uid('cl'), date, desc, by, done: '', doneNote: '', at: Date.now() }); logAdd(d, 'Reklamation eingetragen: ' + supName(y)); }).then(() => { if (lastSaveOk) { render(); flash('✓ Reklamation eingetragen'); } });
  }]]);
}
function supClaimDone(id, cid){
  if (!canEdit()) return;
  dialog('✓ Reklamation erledigt', `<label>Wie wurde sie gelöst? *</label><input id="scN" maxlength="300" placeholder="z. B. Gutschrift erhalten">`, [['Abbrechen', 'ghost', closeDlg], ['Speichern', 'gold', () => { const n = document.getElementById('scN').value.trim(); if (!n) return flash('Bitte kurz beschreiben'); closeDlg(); mutate(d => { const y = d.suppliers.find(z => z.id === id), c = y && y.claims.find(z => z.id === cid); if (!c) return false; c.done = today(); c.doneNote = n; logAdd(d, 'Reklamation erledigt: ' + supName(y)); }).then(() => { if (lastSaveOk) { render(); flash('✓ Erledigt'); } }); }]]);
}
function supClaimDel(id, cid){
  if (!lead()) return;
  dialog('🗑️ Reklamation löschen?', '<p style="margin-top:0">Der Eintrag wird endgültig gelöscht.</p>', [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { const y = d.suppliers.find(z => z.id === id), i = y ? y.claims.findIndex(z => z.id === cid) : -1; if (i < 0) return false; y.claims.splice(i, 1); logAdd(d, 'Reklamation gelöscht: ' + supName(y)); }).then(() => { if (lastSaveOk) { render(); flash('✓ Gelöscht'); } }); }]]);
}
function supArch(id){ if (!canEdit()) return; mutate(d => { const y = d.suppliers.find(z => z.id === id); if (!y) return false; y.off = !y.off; logAdd(d, 'Lieferant ' + (y.off ? 'nicht mehr aktiv: ' : 'wieder aktiv: ') + supName(y)); }).then(() => { if (lastSaveOk) { render(); flash('✓ Erledigt – alle Bewertungen bleiben erhalten'); } }); }
function supDel(id){
  const x = supById(id); if (!x || !lead()) return;
  dialog('🗑️ Lieferant löschen?', `<p style="margin-top:0">„${esc(supName(x))}“ wird mit <b>${x.evals.length} Bewertungen und ${x.claims.length} Reklamationen</b> gelöscht. Wenn Sie die Nachweise noch brauchen, nehmen Sie besser „🗄️ Nicht mehr aktiv“.</p>`, [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { const i = d.suppliers.findIndex(z => z.id === id); if (i < 0) return false; logAdd(d, 'Lieferant gelöscht: ' + supName(d.suppliers[i])); d.suppliers.splice(i, 1); }).then(() => { if (lastSaveOk) { supCur = ''; render(); flash('✓ Gelöscht'); } }); }]]);
}
function setSupMonths(v){ if (lead()) mutate(d => { d.settings.supMonths = String(v); }).then(() => { render(); flash('✓ Gespeichert'); }); }
function supTable(list){ return `<table class="s2"><thead><tr><th>Nr.</th><th>Lieferant</th><th>Art</th><th>Erlaubnis / Zertifikat</th><th>Letzte Bewertung</th><th>Ergebnis</th><th>Nächste Bewertung</th><th>Reklamationen</th></tr></thead><tbody>${list.map(x => { const l = supLast(x); return `<tr><td>${esc(x.no)}</td><td><b>${esc(x.name)}</b></td><td>${esc(x.cat)}</td><td>${esc(x.permit || '–')}${x.permitUntil ? '<br>bis ' + fmtDate(x.permitUntil) : ''}</td><td>${l ? fmtDate(l.date) + ' (Note ' + supAvgTxt(l.avg) + ')' : '–'}</td><td>${SUP_ST[x.status][0]}</td><td>${supNext(x) ? fmtDate(supNext(x)) : 'offen'}</td><td>${x.claims.length}${x.claims.some(c => !c.done) ? ' (' + x.claims.filter(c => !c.done).length + ' offen)' : ''}</td></tr>`; }).join('')}</tbody></table>`; }
function supListPdf(){
  const l = data.suppliers.filter(x => !x.off).sort(eqSort);
  pdfHint(() => doPrint('Lieferantenliste ' + today(), `${S2_PCSS}${AUD_PCSS}<section class="doc first land"><h1 class="dt">Lieferanten und ihre Bewertung</h1>${metaTable([['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())], ['Anzahl', String(l.length)]])}<div class="body">${supTable(l)}<p class="s2note">Bewertung in Schulnoten (1 = sehr gut bis 6 = ungenügend).</p></div></section>`));
}
function supPdf(id){
  const x = supById(id); if (!x) return;
  pdfHint(() => doPrint(fileSafe('Lieferant ' + supName(x)), `${S2_PCSS}<section class="doc first"><h1 class="dt">Lieferantenbewertung: ${esc(supName(x))}</h1>${metaTable([['Apotheke', apoName()], ['Art', x.cat || '–'], ['Erlaubnis / Zertifikat', (x.permit || '–') + (x.permitUntil ? ' (gültig bis ' + fmtDate(x.permitUntil) + ')' : '')], ['Ergebnis', SUP_ST[x.status][0]], ['Nächste Bewertung', supNext(x) ? fmtDate(supNext(x)) : 'offen'], ['Stand', fmtTsT(Date.now())]])}
    <div class="body"><h2>Bewertungen (Schulnoten 1 bis 6)</h2>${x.evals.length ? supEvTable([...x.evals].sort((a, b) => b.date.localeCompare(a.date)), 's2') : '<p>Noch keine Bewertung.</p>'}<h2>Reklamationen</h2>${x.claims.length ? `<table class="s2"><thead><tr><th>Datum</th><th>Was</th><th>Stand</th></tr></thead><tbody>${[...x.claims].sort((a, b) => String(b.date).localeCompare(String(a.date))).map(c => `<tr><td>${fmtDate(c.date)}</td><td>${nl2br(c.desc)}</td><td>${c.done ? 'erledigt ' + fmtDate(c.done) + (c.doneNote ? ': ' + esc(c.doneNote) : '') : 'offen'}</td></tr>`).join('')}</tbody></table>` : '<p>Keine.</p>'}</div></section>`));
}

/* ---------- Fristen, Kacheln, Zähler, Managementbewertung, Amtsapotheker-Paket ---------- */
function eqDlItems(add){
  data.devices.filter(x => !x.off).forEach(x => {
    if (x.status === 'defekt') add('dev', x.id + 'def', 'Defekt: ' + devName(x), '', `devOpen(${jsq(x.id)})`, { sub: 'reparieren oder ausmustern', late: true });
    x.checks.forEach(c => add('dev', x.id + c.id, c.what + ': ' + devName(x), c.due, `devOpen(${jsq(x.id)})`, { sub: c.due ? (x.loc || 'Gerät') : 'bitte den nächsten Termin eintragen' }));
  });
  data.suppliers.filter(x => !x.off).forEach(x => {
    add('sup', x.id, 'Lieferant bewerten: ' + supName(x), supNext(x), `supOpen(${jsq(x.id)})`, { sub: supNext(x) ? x.cat : 'noch nie bewertet' });
    if (x.permitUntil) add('sup', x.id + 'p', 'Erlaubnis läuft ab: ' + supName(x), x.permitUntil, `supOpen(${jsq(x.id)})`, { sub: x.permit || 'Erlaubnis / Zertifikat erneuern lassen' });
    x.claims.filter(c => !c.done && c.date).forEach(c => add('sup', x.id + c.id, 'Reklamation klären: ' + supName(x), isoDate(new Date(new Date(c.date + 'T12:00').getTime() + 14 * 86400000)), `supOpen(${jsq(x.id)})`, { sub: 'innerhalb von 14 Tagen' }));
  });
}
function s4Badge(k){
  if (k === 'th') { const n = thDueCount(); return n ? ` <span class="count red" title="jetzt einzutragen">${n}</span>` : ''; }
  if (k === 'dev') { const n = data.devices.filter(x => ['defekt', 'over'].includes(devState(x))).length; return n ? ` <span class="count red" title="defekt oder Prüfung überfällig">${n}</span>` : ''; }
  if (k === 'sup' && canEdit()) { const n = data.suppliers.filter(x => !x.off && ((supNext(x) && supNext(x) < today()) || (x.permitUntil && x.permitUntil < today()))).length; return n ? ` <span class="count red" title="Bewertung oder Erlaubnis überfällig">${n}</span>` : ''; }
  return '';
}
/* Kacheln erst, wenn es Geräte bzw. Lieferanten gibt (Startseite bleibt sonst übersichtlich) */
function s4Tiles(tile){
  const dv = data.devices.filter(x => !x.off), bad = dv.filter(x => ['defekt', 'over'].includes(devState(x))).length, soon = dv.filter(x => devState(x) === 'soon').length;
  const sp = data.suppliers.filter(x => !x.off), so = sp.filter(x => supNext(x) && supNext(x) < today()).length, sn = sp.filter(x => !x.evals.length).length;
  return thTile(tile) + (dv.length && modOn('dev') ? tile('🔧', 'Geräte', bad || soon, bad ? 'defekt oder überfällig' : soon ? 'Prüfung in 30 Tagen' : 'alles in Ordnung', bad ? 'bad' : soon ? 'mid' : 'good', "devOpen('')") : '')
    + (sp.length && modOn('sup') ? tile('🚚', 'Lieferanten', so || sn, so ? 'Bewertung überfällig' : sn ? 'noch nicht bewertet' : 'alle bewertet', so ? 'bad' : sn ? 'mid' : 'good', "supOpen('')") : '');
}
function eqSnap(from, to){
  const inP = x => x && x >= from && x <= to, dv = data.devices.filter(x => !x.off), sp = data.suppliers.filter(x => !x.off), pr = data.devices.flatMap(x => x.log).filter(l => l.kind === 'pruef' && inP(l.date));
  return { dev: dv.length, checks: pr.length, bad: pr.filter(l => l.res !== 'ok').length, over: dv.filter(x => devNext(x) && devNext(x) < today()).length, defekt: dv.filter(x => x.status === 'defekt').length,
    sup: sp.length, evals: data.suppliers.flatMap(x => x.evals).filter(e => inP(e.date)).length, crit: sp.filter(x => ['bedingt', 'nein'].includes(x.status)).length, claims: data.suppliers.flatMap(x => x.claims).filter(c => inP(c.date)).length };
}
function eqSnapRows(q){
  if (!q || typeof q !== 'object') return [];
  return [...(q.dev || q.checks ? [['Geräte und Prüfmittel', q.dev + ' Geräte · ' + q.checks + ' Prüfungen (' + q.bad + ' mit Mängeln / nicht bestanden) · ' + q.over + ' überfällig · ' + q.defekt + ' defekt']] : []),
    ...(q.sup || q.evals ? [['Lieferanten', q.sup + ' Lieferanten · ' + q.evals + ' Bewertungen · ' + q.crit + ' bedingt / nicht geeignet · ' + q.claims + ' Reklamationen']] : [])];
}
function eqSections(){
  const out = [], dv = [...data.devices].sort(eqSort), sp = data.suppliers.filter(x => !x.off).sort(eqSort), act = dv.filter(x => !x.off);
  if (dv.length) out.push({ title: 'Geräte und Prüfmittel', meta: [['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())]], html: (act.length ? devTable(act) : '') + dv.filter(x => x.log.length).map(x => `<h2>${esc(devName(x))}${x.off ? ' (ausgemustert)' : ''}</h2>${devLogTable(x)}`).join('') });
  if (sp.length) out.push({ title: 'Lieferanten', meta: [['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())], ['Bewertung', 'Schulnoten 1 bis 6']], html: supTable(sp) + sp.filter(x => x.evals.length).map(x => `<h2>${esc(supName(x))}</h2>${supEvTable([...x.evals].sort((a, b) => b.date.localeCompare(a.date)), 's2')}`).join('') });
  return out;
}

HELP.dev = ['Geräte und Prüfmittel', `<p style="margin-top:0">Hier stehen alle Geräte, die regelmäßig <b>gewartet, kalibriert oder geeicht</b> werden müssen.</p>
  <ol class="steps"><li><b>Anlegen:</b> „📚 Häufige Geräte“ (Vorschläge zum Ankreuzen) oder „➕ Neues Gerät“. Tragen Sie ein, was wie oft gemacht werden muss, und den nächsten Termin. Ein Gerät kann mehrere Prüfungen haben.</li>
  <li><b>Prüfung eintragen:</b> Datum, Ergebnis und Name (oder Firma). Der nächste Termin wird automatisch berechnet. Das Prüfzertifikat können Sie als Datei anhängen.</li>
  <li><b>Kühlschrank &amp; Co.:</b> Unter „✏️ Bearbeiten“ verbinden Sie das Gerät mit seinem Temperaturplan. Dann springen Sie mit einem Klick zwischen Wartung und Messwerten hin und her.</li>
  <li><b>Defekt melden:</b> Das Gerät wird rot gekennzeichnet („nicht benutzen“), bis Leitung oder Bearbeiter es wieder freigeben.</li></ol>
  <p>Die Termine erscheinen unter <b>⏰ Fristen</b>. Mit „📄 Gerätenachweis“ drucken Sie den ganzen Verlauf. Alte Geräte bitte <b>ausmustern</b> statt löschen – so bleiben die Nachweise erhalten.</p>
  <p class="small muted">Die vorgeschlagenen Abstände sind allgemeine Beispiele. Maßgeblich sind Herstellerangaben und Vorschriften.</p>`];
HELP.sup = ['Lieferanten', `<p style="margin-top:0">Liste Ihrer Lieferanten und Dienstleister mit <b>Bewertung</b> und <b>Reklamationen</b>.</p>
  <ul><li><b>Bewerten</b> (Leitung/Bearbeiter): vier Schulnoten vergeben – das Programm schlägt daraus „geeignet“ (bis 2,5), „bedingt geeignet“ (bis 3,9) oder „nicht geeignet“ vor. Sie können das ändern.</li>
  <li><b>Reklamation:</b> kann jede/r eintragen. Alle Probleme mit Lieferanten gehören hierher (nicht unter Fehler &amp; Beschwerden). Bei der nächsten Bewertung sehen Sie, wie viele es gab.</li>
  <li><b>Erlaubnis / Zertifikat:</b> Mit „gültig bis“ werden Sie rechtzeitig erinnert.</li></ul>
  <p>Wie oft bewertet wird, stellen Sie unter ⚙️ Einstellungen → <b>🏪 Alltag</b> ein; für einzelne Lieferanten auch direkt beim Lieferanten.</p>`];
HELP_ORDER.splice(HELP_ORDER.indexOf('dfl') + 1, 0, 'dev', 'sup');
