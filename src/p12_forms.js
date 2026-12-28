/* ============================================================
   📄 FORMULARE (seit 2.7) – ausfüllbare Anleitungen und Protokolle
   Die Leitung (bzw. wer freigeben darf) legt Vorlagen an (oder übernimmt eine Mustervorlage) und bearbeitet sie.
   Alle Mitarbeiter füllen sie am PC aus (Name + Datum, Pflichtfelder, Sollbereiche). Werte außerhalb des Sollbereichs
   werden rot markiert und führen auf Wunsch zu einer Meldung. Gegenzeichnung durch die Leitung, PDF (ausgefüllt,
   leer zum Ausdrucken, Tabelle für einen Zeitraum).
   Daten: data.formTpl:[{id,no,title,descr,docId,freq:''|'tag'|'woche'|'monat',counter,fields:[{id,t,label,req,unit,min,max,opts[]}],off,createdAt,createdBy,updatedAt}]
          data.formRec:[{id,tpl,tplNo,tplTitle,fields(Kopie),vals:{fieldId:wert},date,by,note,counter:{at,by}|null,edits[],createdAt,pc}]
   ============================================================ */
const FRM_T = { text: 'Text (kurz)', area: 'Text (lang)', num: 'Zahl (z. B. Temperatur)', date: 'Datum', yn: 'Ja / Nein', check: 'Haken (erledigt)', sel: 'Auswahl', head: '── Zwischenüberschrift' };
const FRM_FREQ = { '': 'bei Bedarf', tag: 'täglich', woche: 'wöchentlich', monat: 'monatlich' };
const FRM_YN = { ja: 'Ja', nein: 'Nein', na: 'Entfällt' };
let frmSel = '', frmMonth = '', frmT = null, frmCur = null;

/* ---------- Mustervorlagen (allgemein gehalten, zum Anpassen) ---------- */
const FRM_MUSTER = [
  { key: 'kuehl', title: 'Kühlschrank-Temperaturkontrolle', freq: 'tag', counter: true, descr: 'Arzneimittelkühlschrank täglich ablesen. Sollbereich 2–8 °C.', fields: [
    { t: 'num', label: 'Aktuelle Temperatur', unit: '°C', min: 2, max: 8, req: 1 }, { t: 'num', label: 'Minimum seit der letzten Kontrolle', unit: '°C', min: 2, max: 8 }, { t: 'num', label: 'Maximum seit der letzten Kontrolle', unit: '°C', min: 2, max: 8 },
    { t: 'yn', label: 'Tür schließt dicht, Gerät ohne Auffälligkeit', req: 1 }, { t: 'area', label: 'Bemerkung / getroffene Maßnahme' }] },
  { key: 'reinig', title: 'Reinigungsprotokoll', freq: 'woche', counter: true, descr: 'Regelmäßige Reinigung der Räume und Geräte abhaken.', fields: [
    { t: 'head', label: 'Bitte abhaken, was erledigt wurde' }, { t: 'check', label: 'Offizin und Handverkaufstische' }, { t: 'check', label: 'Rezeptur: Arbeitsflächen' }, { t: 'check', label: 'Rezeptur: Geräte und Waagen' },
    { t: 'check', label: 'Waschbecken und Sanitärbereich' }, { t: 'check', label: 'Kühlschrank innen' }, { t: 'check', label: 'Fußböden' }, { t: 'area', label: 'Bemerkung' }] },
  { key: 'ware', title: 'Wareneingangskontrolle', freq: '', counter: false, descr: 'Stichprobe oder Besonderheiten beim Wareneingang festhalten.', fields: [
    { t: 'text', label: 'Lieferant', req: 1 }, { t: 'text', label: 'Lieferschein-Nr.' }, { t: 'yn', label: 'Verpackung unbeschädigt', req: 1 }, { t: 'yn', label: 'Kühlware ordnungsgemäß temperiert angeliefert' },
    { t: 'yn', label: 'Menge und Artikel stimmen mit dem Lieferschein überein', req: 1 }, { t: 'yn', label: 'Verfalldaten in Ordnung' }, { t: 'area', label: 'Auffälligkeiten / Maßnahmen' }] },
  { key: 'einarb', title: 'Einarbeitung neuer Mitarbeiter (Checkliste)', freq: '', counter: true, descr: 'Pro neuer Mitarbeiterin bzw. neuem Mitarbeiter einmal ausfüllen.', fields: [
    { t: 'text', label: 'Name der neuen Mitarbeiterin / des neuen Mitarbeiters', req: 1 }, { t: 'date', label: 'Eintrittsdatum' }, { t: 'head', label: 'Eingewiesen in' }, { t: 'check', label: 'Rundgang durch die Apotheke' }, { t: 'check', label: 'QM-Handbuch (Zugang, Aufbau, Lesebestätigung)' },
    { t: 'check', label: 'Hygiene' }, { t: 'check', label: 'Datenschutz und Schweigepflicht' }, { t: 'check', label: 'Brandschutz und Fluchtwege' }, { t: 'check', label: 'Kasse und Warenwirtschaft' }, { t: 'check', label: 'Rezeptur' }, { t: 'check', label: 'Verhalten bei Notfällen / wichtige Telefonnummern' }, { t: 'area', label: 'Bemerkung' }] },
  { key: 'geraet', title: 'Gerätewartung / Kalibrierung', freq: '', counter: true, descr: 'Wartung, Kalibrierung oder Prüfung eines Geräts (Waage, Thermometer, Kühlschrank …).', fields: [
    { t: 'text', label: 'Gerät', req: 1 }, { t: 'sel', label: 'Art', opts: ['Wartung', 'Kalibrierung', 'Prüfung', 'Reparatur'], req: 1 }, { t: 'text', label: 'Durchgeführt von (Firma / Person)' }, { t: 'yn', label: 'Ergebnis in Ordnung', req: 1 }, { t: 'date', label: 'Nächster Termin' }, { t: 'area', label: 'Bemerkung' }] },
  { key: 'rueck', title: 'Arzneimittel-Rückruf (Bearbeitung)', freq: '', counter: true, descr: 'Jeden Rückruf bzw. jede Chargenüberprüfung dokumentieren.', fields: [
    { t: 'text', label: 'Arzneimittel / Charge', req: 1 }, { t: 'sel', label: 'Quelle der Meldung', opts: ['AMK', 'Hersteller', 'Behörde (BfArM)', 'Großhandel', 'Sonstige'], req: 1 }, { t: 'yn', label: 'Bestand geprüft', req: 1 },
    { t: 'yn', label: 'Betroffene Ware ausgesondert / gesperrt' }, { t: 'yn', label: 'Kunden informiert (falls erforderlich)' }, { t: 'check', label: 'Rückgabe bzw. Vernichtung dokumentiert' }, { t: 'area', label: 'Bemerkung' }] }
];

/* ---------- Hilfen ---------- */
function frmById(id){ return data.formTpl.find(t => t.id === id); }
function frmRecs(tid){ return data.formRec.filter(r => r.tpl === tid); }
function frmRecById(id){ return data.formRec.find(r => r.id === id); }
function frmList(off){ return data.formTpl.filter(t => !!t.off === !!off).sort((a, b) => String(a.no || '￿').localeCompare(String(b.no || '￿'), 'de', { numeric: true }) || a.title.localeCompare(b.title, 'de')); }
function frmNum(v){ return String(v).replace('.', ','); }
function frmIsNum(s){ return /^-?\d+(\.\d+)?$/.test(String(s)); }
function frmWeekStart(){ const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoDate(d); }
function frmDue(t){
  if (t.off || !t.freq) return '';
  const rs = frmRecs(t.id), td = today();
  if (t.freq === 'tag') return new Date().getDay() === 0 ? '' : rs.some(r => r.date === td) ? 'ok' : 'due';
  if (t.freq === 'woche') { const w = frmWeekStart(); return rs.some(r => r.date >= w) ? 'ok' : 'due'; }
  if (t.freq === 'monat') return rs.some(r => String(r.date).slice(0, 7) === td.slice(0, 7)) ? 'ok' : 'due';
  return '';
}
function frmDueTxt(t){ return { tag: 'heute noch nicht ausgefüllt', woche: 'diese Woche noch nicht ausgefüllt', monat: 'diesen Monat noch nicht ausgefüllt' }[t.freq] || ''; }
function frmDueCount(){ return data.formTpl.filter(t => frmDue(t) === 'due').length; }
function frmFlags(fields, vals){
  const out = [];
  for (const f of fields) {
    const v = vals[f.id];
    if (f.t === 'num' && frmIsNum(v)) { const n = parseFloat(v); if (f.min !== '' && f.min != null && n < +f.min) out.push({ f, why: 'unter ' + frmNum(f.min) + (f.unit ? ' ' + f.unit : '') }); else if (f.max !== '' && f.max != null && n > +f.max) out.push({ f, why: 'über ' + frmNum(f.max) + (f.unit ? ' ' + f.unit : '') }); }
    if (f.t === 'yn' && v === 'nein') out.push({ f, why: 'mit „Nein“ beantwortet' });
  }
  return out;
}
function frmValTxt(f, v){
  if (f.t === 'yn') return FRM_YN[v] || '';
  if (f.t === 'check') return v ? '✓' : '–';
  if (f.t === 'num') return v === '' || v == null ? '' : frmNum(v) + (f.unit ? ' ' + f.unit : '');
  if (f.t === 'date') return fmtDate(v);
  return String(v ?? '');
}
function frmRange(f){ return f.t === 'num' && ((f.min !== '' && f.min != null) || (f.max !== '' && f.max != null)) ? 'Soll: ' + (f.min !== '' && f.min != null ? frmNum(f.min) : '') + ' bis ' + (f.max !== '' && f.max != null ? frmNum(f.max) : '') + (f.unit ? ' ' + f.unit : '') : ''; }
function frmCleanFields(fs){
  return (Array.isArray(fs) ? fs : []).filter(f => f && FRM_T[f.t] && String(f.label || '').trim()).slice(0, 40).map(f => ({ id: f.id || uid('f'), t: f.t, label: String(f.label).trim().slice(0, 160), req: f.t !== 'head' && !!f.req,
    ...(f.t === 'num' ? { unit: String(f.unit || '').slice(0, 12), min: frmIsNum(String(f.min ?? '').replace(',', '.')) ? parseFloat(String(f.min).replace(',', '.')) : '', max: frmIsNum(String(f.max ?? '').replace(',', '.')) ? parseFloat(String(f.max).replace(',', '.')) : '' } : {}),
    ...(f.t === 'sel' ? { opts: (Array.isArray(f.opts) ? f.opts : []).map(o => String(o).trim().slice(0, 80)).filter(Boolean).slice(0, 15) } : {}) }));
}

/* ---------- Reiter „📄 Anleitungen“ ---------- */
function renderForms(){
  if (frmSel && (!frmById(frmSel) || (frmById(frmSel).off && !canRelease()))) frmSel = '';   // archivierte Vorlagen sehen nur Berechtigte
  if (frmSel) return renderFormDetail();
  const R = canRelease(), act = frmList(false).filter(t => smMatch('forms', SQ.forms, (t.no || '') + ' ' + t.title, [t.descr, ...(t.fields || []).map(f => f.label + ' ' + (f.opts || []).join(' ')), ...frmRecs(t.id).map(r => Object.values(r.vals || {}).join(' ') + ' ' + (r.note || ''))].join(' '))), arch = R ? frmList(true) : [];
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">📄 Anleitungen ${helpBtn('forms')}</h2>
      ${R ? `<button class="btn ghost small" id="frmMuster" onclick="frmMusterDlg()">📚 Mustervorlage übernehmen</button><button class="btn gold" id="frmNew" onclick="frmTplDlg('')">➕ Neue Vorlage</button>` : ''}</div>
    <p class="muted" style="margin-bottom:0">Protokolle und Checklisten <b>am PC ausfüllen</b> statt auf Papier – z. B. Temperaturkontrolle, Reinigung, Wareneingang. Jeder Eintrag wird mit <b>Datum und Name</b> gespeichert. Werte außerhalb des Sollbereichs werden <b style="color:var(--red)">rot</b> markiert.${R ? '' : ' Neue Anleitungen legt die Leitung an.'}</p></div>
    ${smBar('forms', '🔍 Anleitung suchen (Name oder Inhalt) …')}
    ${act.length ? act.map(frmCardHtml).join('') : `<div class="card"><p class="empty">Noch keine Anleitungen.${R ? ' Über „📚 Mustervorlage übernehmen“ geht es am schnellsten.' : ''}</p></div>`}
    ${arch.length ? `<div class="card"><details id="frmArch"><summary><b>🗄️ Archivierte Vorlagen (${arch.length})</b></summary><table class="lst" style="margin-top:8px"><tbody>${arch.map(t => `<tr><td>${esc((t.no ? t.no + ' ' : '') + t.title)}<div class="small muted">${frmRecs(t.id).length} Einträge</div></td><td class="nw"><button class="btn ghost small" onclick="frmSel=${jsq(t.id)};render()">📋 Einträge</button><button class="btn ghost small" onclick="frmArchive(${jsq(t.id)},false)">↩ Wiederherstellen</button></td></tr>`).join('')}</tbody></table></details></div>` : ''}`;
}
function frmCardHtml(t){
  const R = canRelease(), rs = frmRecs(t.id), last = rs.map(r => r.date).sort().pop(), due = frmDue(t), doc = t.docId && byId(t.docId);
  const nFlag = rs.filter(r => frmFlags(r.fields, r.vals).length).length;
  return `<div class="card frm ${due === 'due' ? 'over' : ''}" id="frm_${esc(t.id)}"><div class="row"><div style="flex:1;min-width:240px"><b style="font-size:17px">${t.no ? `<span style="color:var(--gold)">${esc(t.no)}</span> ` : ''}${esc(t.title)}</b>
      ${t.freq ? ` <span class="badge">${esc(FRM_FREQ[t.freq])}</span>` : ''}${due === 'due' ? ` <span class="badge red">${esc(frmDueTxt(t))}</span>` : due === 'ok' ? ' <span class="badge green">✓ aktuell</span>' : ''}${t.counter ? ' <span class="badge grey" title="Einträge werden von der Leitung gegengezeichnet">Gegenzeichnung</span>' : ''}
      ${t.descr ? `<div class="small" style="margin-top:4px">${nl2br(t.descr)}</div>` : ''}
      <div class="meta" style="margin:4px 0 0"><span>${rs.length} Einträge</span>${last ? `<span>letzter: <b>${fmtDate(last)}</b></span>` : ''}${nFlag && canEdit() ? `<span style="color:var(--red)">${nFlag} mit Abweichung</span>` : ''}${doc && visible(doc) ? `<span>Siehe: <a href="#" onclick="openDoc(${jsq(doc.id)});return false">${esc(docName(doc))}</a></span>` : ''}</div></div>
    <div class="row"><button class="btn gold small" onclick="frmFill(${jsq(t.id)})">✏️ Ausfüllen</button><button class="btn ghost small" onclick="frmSel=${jsq(t.id)};frmMonth='';render();window.scrollTo(0,0)">📋 Einträge (${rs.length})</button>
      ${R ? `<button class="btn ghost small" onclick="frmTplDlg(${jsq(t.id)})">⚙️ Vorlage</button>` : ''}</div></div></div>`;
}
function renderFormDetail(){
  const t = frmById(frmSel), E = canEdit(), R = canRelease();
  const all = frmRecs(t.id).sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0));
  const months = [...new Set(all.map(r => String(r.date).slice(0, 7)))].sort().reverse();
  if (frmMonth && !months.includes(frmMonth)) frmMonth = '';
  const rs = all.filter(r => !frmMonth || String(r.date).slice(0, 7) === frmMonth), cols = t.fields.filter(f => f.t !== 'head' && f.t !== 'area').slice(0, 12), shown = rs.slice(0, 300);
  const open = t.counter ? rs.filter(r => !r.counter) : [];
  app().innerHTML = `<div class="card"><div class="row"><button class="btn ghost small" onclick="frmSel='';render();window.scrollTo(0,0)">‹ Alle Anleitungen</button><h2 style="margin:0;flex:1">${t.no ? esc(t.no) + ' ' : ''}${esc(t.title)}${t.off ? ' <span class="badge grey">archiviert</span>' : ''}</h2>
      ${!t.off ? `<button class="btn gold" onclick="frmFill(${jsq(t.id)})">✏️ Ausfüllen</button>` : ''}</div>
    <div class="row" style="margin-top:10px"><label class="nw">Zeitraum: <select id="frmMonthSel" data-nokeep="1" style="width:auto;font-size:14px;padding:6px 10px" onchange="frmMonth=this.value;render()"><option value="">alle (${all.length})</option>${months.map(m => `<option value="${m}" ${frmMonth === m ? 'selected' : ''}>${m.slice(5)}/${m.slice(0, 4)}</option>`).join('')}</select></label>
      <button class="btn ghost small" onclick="frmTablePdf(${jsq(t.id)},frmMonth)">📄 Tabelle als PDF</button><button class="btn ghost small" onclick="frmBlankPdf(${jsq(t.id)})">🖨️ Leere Anleitung</button><button class="btn ghost small" onclick="frmBlankPdf(${jsq(t.id)},true)">🖨️ Leeres Tabellenblatt</button>
      ${E && open.length ? `<button class="btn green small" onclick="frmCounterAll(${jsq(t.id)})">✍️ Alle ${open.length} offenen gegenzeichnen</button>` : ''}</div></div>
    <div class="card" style="overflow:auto">${rs.length ? `<table class="lst frmtab"><thead><tr><th>Datum</th><th>Name</th>${cols.map(f => `<th title="${esc(frmRange(f))}">${esc(f.label)}${f.unit ? ' (' + esc(f.unit) + ')' : ''}</th>`).join('')}${t.counter ? '<th>Gegengezeichnet</th>' : ''}<th></th></tr></thead><tbody>
      ${shown.map(r => { const fl = frmFlags(r.fields, r.vals), bad = new Set(fl.map(x => x.f.id));
        return `<tr id="fr_${esc(r.id)}" class="${fl.length ? 'frmbad' : ''}" style="cursor:pointer" onclick="frmRecDlg(${jsq(r.id)})"><td class="nw">${fmtDate(r.date)}</td><td class="nw">${esc(r.by || '')}</td>${cols.map(f => { const fo = r.fields.find(x => x.id === f.id); return `<td class="${bad.has(f.id) ? 'frmx' : ''}">${fo ? esc(frmValTxt(fo, r.vals[f.id])) : ''}</td>`; }).join('')}
        ${t.counter ? `<td class="small nw">${r.counter ? '✓ ' + fmtTs(r.counter.at) + (r.counter.by ? ' · ' + esc(r.counter.by) : '') : '<span class="muted">offen</span>'}</td>` : ''}<td class="nw"><button class="btn ghost small" onclick="event.stopPropagation();frmRecDlg(${jsq(r.id)})">🔍</button></td></tr>`; }).join('')}</tbody></table>
      ${rs.length > shown.length ? `<p class="small muted">Es werden die neuesten ${shown.length} von ${rs.length} Einträgen angezeigt. Über „Zeitraum“ lassen sich ältere ansehen.</p>` : ''}` : '<p class="empty">Noch keine Einträge.</p>'}</div>
    ${R ? `<div class="row" style="margin-top:4px"><button class="btn ghost small" onclick="frmTplDlg(${jsq(t.id)})">⚙️ Vorlage bearbeiten</button><button class="btn ghost small" onclick="frmArchive(${jsq(t.id)},${t.off ? 'false' : 'true'})">${t.off ? '↩ Wiederherstellen' : '🗄️ Archivieren'}</button>${lead() && !all.length ? `<button class="btn danger small" onclick="frmTplDel(${jsq(t.id)})">🗑️ Vorlage löschen</button>` : ''}</div>` : ''}`;
}

/* ---------- Ausfüllen ---------- */
function frmFieldHtml(f, v){
  const id = 'fv_' + f.id, req = f.req ? ' <span style="color:var(--red)">*</span>' : '', rg = frmRange(f);
  if (f.t === 'head') return `<h3 style="margin:14px 0 2px;color:var(--navy)">${esc(f.label)}</h3>`;
  let inp = '';
  if (f.t === 'text') inp = `<input id="${id}" maxlength="200" value="${esc(v || '')}">`;
  else if (f.t === 'area') inp = `<textarea id="${id}" rows="3" maxlength="2000">${esc(v || '')}</textarea>`;
  else if (f.t === 'num') inp = `<div class="row" style="flex-wrap:nowrap"><input id="${id}" inputmode="decimal" maxlength="12" value="${esc(v === '' || v == null ? '' : frmNum(v))}" oninput="frmLive()" style="max-width:150px">${f.unit ? `<b>${esc(f.unit)}</b>` : ''}${rg ? `<span class="small muted">${esc(rg)}</span>` : ''}</div><div class="small" id="${id}_w" style="color:var(--red);font-weight:600"></div>`;
  else if (f.t === 'date') inp = `<input id="${id}" type="date" value="${esc(v || '')}">`;
  else if (f.t === 'yn') inp = `<div class="row">${Object.entries(FRM_YN).map(([k, n]) => `<label class="chk"><input type="radio" name="${id}" value="${k}" ${v === k ? 'checked' : ''} onchange="frmLive()"> <span>${n}</span></label>`).join('')}</div>`;
  else if (f.t === 'check') return `<label class="chk" style="margin-top:6px"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> <span>${esc(f.label)}${req}</span></label>`;
  else if (f.t === 'sel') inp = `<select id="${id}"><option value="">– bitte wählen –</option>${(f.opts || []).map(o => `<option ${v === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  return `<div style="margin-top:10px" data-ff="${esc(f.id)}"><label>${esc(f.label)}${req}</label>${inp}</div>`;
}
function frmCollect(fields){
  const vals = {};
  for (const f of fields) {
    if (f.t === 'head') continue; const id = 'fv_' + f.id;
    if (f.t === 'yn') { const c = document.querySelector(`[name="${id}"]:checked`); vals[f.id] = c ? c.value : ''; }
    else if (f.t === 'check') vals[f.id] = !!document.getElementById(id).checked;
    else { let v = document.getElementById(id).value.trim(); if (f.t === 'num') v = v.replace(',', '.'); vals[f.id] = v; }
  }
  return vals;
}
function frmLive(){
  const c = frmCur; if (!c) return; const vals = frmCollect(c.fields), fl = frmFlags(c.fields, vals);
  for (const f of c.fields) { if (f.t !== 'num' && f.t !== 'yn') continue; const bad = fl.find(x => x.f.id === f.id), w = document.getElementById('fv_' + f.id + '_w');
    if (f.t === 'num') { const el = document.getElementById('fv_' + f.id); if (el) el.style.borderColor = bad ? 'var(--red)' : ''; if (w) w.textContent = bad ? '⚠️ Wert ' + bad.why + ' – bitte prüfen' : ''; } }
}
function frmFill(tid, rid){
  const t = frmById(tid); if (!t) return; const rec = rid ? frmRecById(rid) : null;
  if (rec && !canEdit()) return;
  if (t.off && !rec) return alertBox('Vorlage archiviert', 'Diese Vorlage ist archiviert und kann nicht mehr ausgefüllt werden.');
  const fields = rec ? rec.fields : t.fields, vals = rec ? rec.vals : {}, ppl = activePeople(), who = rec ? rec.by : (lsGet('frmBy') || '');
  frmCur = { tid, rid: rid || '', fields };
  dialog((rec ? '✏️ Eintrag korrigieren – ' : '✏️ ') + t.title, `${rec ? '<div class="hint small" style="margin-top:0">Eine Korrektur wird mit Name und Zeitpunkt protokolliert; eine Gegenzeichnung entfällt dann und muss neu erfolgen.</div>' : ''}
    <div class="grid g2"><div><label>Datum *</label><input id="fvDate" type="date" value="${esc(rec ? rec.date : today())}" max="${today()}"></div>
      <div><label>Ausgefüllt von *</label>${ppl.length ? `<select id="fvWho"><option value="">– bitte Namen wählen –</option>${ppl.map(p => `<option value="${esc(p.name)}" ${who === p.name ? 'selected' : ''}>${esc(pplLabel(p))}</option>`).join('')}${who && !ppl.some(p => p.name === who) ? `<option selected>${esc(who)}</option>` : ''}</select>` : `<input id="fvWho" maxlength="80" value="${esc(who)}" placeholder="Name">`}</div></div>
    ${fields.map(f => frmFieldHtml(f, vals[f.id])).join('')}
    <label style="margin-top:12px">Bemerkung (optional)</label><input id="fvNote" maxlength="300" value="${esc(rec ? rec.note || '' : '')}">
    <p class="small muted" style="margin-bottom:0">🔒 Bitte keine Patientennamen oder Gesundheitsdaten eintragen.</p>`,
    [['Abbrechen', 'ghost', () => { frmCur = null; closeDlg(); }], ['💾 Speichern', 'gold', () => frmSave(tid, rid || '')]], true);
  frmLive();
}
function frmSave(tid, rid){
  const t = frmById(tid), c = frmCur; if (!t || !c) return; const fields = c.fields;
  const date = document.getElementById('fvDate').value, by = document.getElementById('fvWho').value.trim(), note = document.getElementById('fvNote').value.trim();
  if (!date) return document.getElementById('fvDate').focus(); if (date > today()) return flash('Das Datum liegt in der Zukunft');
  if (!by) { flash('Bitte Ihren Namen wählen'); return document.getElementById('fvWho').focus(); }
  const vals = frmCollect(fields);
  for (const f of fields) {
    if (f.t === 'head') continue; const v = vals[f.id], el = document.getElementById('fv_' + f.id) || document.querySelector(`[name="fv_${f.id}"]`);
    const miss = f.req && (f.t === 'check' ? !v : v === '' || v == null), badNum = f.t === 'num' && v !== '' && !frmIsNum(v);
    if (miss || badNum) { flash(badNum ? '„' + f.label + '“: Bitte eine Zahl eintragen (z. B. 4,5)' : 'Bitte ausfüllen: ' + f.label); if (el) { el.scrollIntoView({ block: 'center' }); el.focus && el.focus(); } return; }
  }
  const fl = frmFlags(fields, vals); lsSet('frmBy', by); frmCur = null; closeDlg(); let nid = rid;
  mutate(d => {
    if (rid) { const y = d.formRec.find(z => z.id === rid); if (!y) return false; Object.assign(y, { date, by, note, vals, counter: null }); y.edits = [...(y.edits || []), { at: Date.now(), by: whoAmI() }]; logAdd(d, 'Anleitung korrigiert: ' + y.tplTitle + ' ' + fmtDate(date)); }
    else { nid = uid('r'); d.formRec.push({ id: nid, tpl: tid, tplNo: t.no || '', tplTitle: t.title, fields: JSON.parse(JSON.stringify(fields)), vals, date, by, note, counter: null, createdAt: Date.now(), pc: PC }); logAdd(d, 'Anleitung ausgefüllt: ' + t.title + ' (' + fmtDate(date) + ', ' + by + ')'); }
  }).then(() => {
    if (!lastSaveOk) return;
    if (fl.length) frmFlagDlg(tid, nid, fl); else flash('✓ Gespeichert – danke, ' + by + '!');
  });
}
function frmFlagDlg(tid, rid, fl){
  const t = frmById(tid);
  dialog('⚠️ Abweichung festgestellt', `<p style="margin-top:0">Der Eintrag ist gespeichert. Folgendes liegt <b>nicht im Sollbereich</b>:</p><ul>${fl.map(x => `<li><b>${esc(x.f.label)}</b>: ${esc(x.why)}</li>`).join('')}</ul>
    <p>Bitte sofort die nötigen Schritte einleiten (z. B. Ware prüfen, Kühlkette kontrollieren). Möchten Sie das gleich unter <b>📝 Fehler &amp; Beschwerden</b> melden, damit die Leitung es bearbeitet?</p>`,
    [['Später', 'ghost', closeDlg], ['📝 Jetzt melden', 'gold', () => { closeDlg(); incDlg('', { kind: 'sonst', area: 'Sonstiges', docId: t.docId || '', form: rid, desc: 'Abweichung in der Anleitung „' + t.title + '“ (' + fmtDate(frmRecById(rid) ? frmRecById(rid).date : today()) + '): ' + fl.map(x => x.f.label + ' ' + x.why).join('; ') + '.' }); }]]);
}
function frmRecDlg(rid){
  const r = frmRecById(rid); if (!r) return; const t = frmById(r.tpl), fl = frmFlags(r.fields, r.vals), bad = new Set(fl.map(x => x.f.id)), E = canEdit();
  dialog('🔍 ' + r.tplTitle, `<div class="meta" style="margin-top:0"><span>Datum: <b>${fmtDate(r.date)}</b></span><span>Ausgefüllt von: <b>${esc(r.by || '')}</b></span><span class="small muted">gespeichert ${fmtTsT(r.createdAt)}</span></div>
    ${fl.length ? `<div class="warn small">⚠️ Abweichung: ${fl.map(x => esc(x.f.label + ' ' + x.why)).join('; ')}</div>` : ''}
    <table class="lst"><tbody>${r.fields.map(f => f.t === 'head' ? `<tr><td colspan="2"><b>${esc(f.label)}</b></td></tr>` : `<tr><td>${esc(f.label)}</td><td class="${bad.has(f.id) ? 'frmx' : ''}" style="white-space:pre-wrap"><b>${esc(frmValTxt(f, r.vals[f.id]))}</b></td></tr>`).join('')}${r.note ? `<tr><td>Bemerkung</td><td>${esc(r.note)}</td></tr>` : ''}</tbody></table>
    ${r.edits && r.edits.length ? `<div class="small muted">Korrigiert: ${r.edits.map(e => fmtTsT(e.at) + (e.by ? ' (' + esc(e.by) + ')' : '')).join('; ')}</div>` : ''}
    ${t && t.counter ? (r.counter ? `<div class="okbox small">✍️ Gegengezeichnet ${fmtTsT(r.counter.at)}${r.counter.by ? ' von ' + esc(r.counter.by) : ''}</div>` : '<div class="small muted">Noch nicht gegengezeichnet.</div>') : ''}`,
    [...(E ? [['✏️ Korrigieren', 'ghost', () => { closeDlg(); frmFill(r.tpl, rid); }]] : []), ...(E && t && t.counter && !r.counter ? [['✍️ Gegenzeichnen', 'green', () => { closeDlg(); frmCounter([rid]); }]] : []), ['🖨️ PDF', 'ghost', () => frmRecPdf(rid)],
      ...(lead() ? [['🗑️ Löschen', 'danger', () => frmRecDel(rid)]] : []), ['Schließen', 'gold', closeDlg]], true);
}
function frmCounter(ids){
  if (!canEdit()) return; const by = whoAmI();
  mutate(d => { let n = 0; for (const id of ids) { const y = d.formRec.find(z => z.id === id); if (y && !y.counter) { y.counter = { at: Date.now(), by }; n++; } } if (!n) return false; logAdd(d, 'Anleitung gegengezeichnet (' + n + '): ' + ((d.formRec.find(z => z.id === ids[0]) || {}).tplTitle || '')); }).then(() => { if (lastSaveOk) flash('✓ Gegengezeichnet'); });
}
function frmCounterAll(tid){
  const t = frmById(tid); if (!t || !canEdit()) return;
  const open = frmRecs(tid).filter(r => !r.counter && (!frmMonth || String(r.date).slice(0, 7) === frmMonth)), bad = open.filter(r => frmFlags(r.fields, r.vals).length);
  if (!open.length) return;
  dialog('✍️ Gegenzeichnen', `<p style="margin-top:0"><b>${open.length}</b> Einträge von „${esc(t.title)}“${frmMonth ? ' (' + frmMonth.slice(5) + '/' + frmMonth.slice(0, 4) + ')' : ''} werden von <b>${esc(whoAmI())}</b> gegengezeichnet.</p>
    ${bad.length ? `<div class="warn small">Davon haben <b>${bad.length}</b> eine Abweichung (rot markiert). Bitte vorher prüfen, ob sie bearbeitet wurde.</div>` : ''}<p class="small muted">Damit bestätigen Sie, dass Sie die Einträge gesehen und geprüft haben.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['✍️ Gegenzeichnen', 'green', () => { closeDlg(); frmCounter(open.map(r => r.id)); }]]);
}
function frmRecDel(rid){
  const r = frmRecById(rid); if (!r || !lead()) return;
  dialog('🗑️ Eintrag löschen?', `<p style="margin-top:0">Der Eintrag vom ${fmtDate(r.date)} (${esc(r.by || '')}) wird gelöscht. Einträge sind ein Nachweis – bitte nur Fehleingaben löschen (besser: ✏️ korrigieren).</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { d.formRec = d.formRec.filter(z => z.id !== rid); logAdd(d, 'Anleitungs-Eintrag gelöscht: ' + r.tplTitle + ' ' + fmtDate(r.date)); }); }]]);
}

/* ---------- Vorlagen ---------- */
function frmMusterDlg(){
  if (!canRelease()) return;
  dialog('📚 Mustervorlage übernehmen', `<p style="margin-top:0">Wählen Sie eine Vorlage. Sie wird <b>kopiert</b> und kann danach beliebig angepasst werden.</p>
    ${FRM_MUSTER.map(m => `<div class="card" style="margin:8px 0;padding:10px 14px"><div class="row"><div style="flex:1"><b>${esc(m.title)}</b> <span class="badge">${esc(FRM_FREQ[m.freq])}</span><div class="small muted">${esc(m.descr)} (${m.fields.filter(f => f.t !== 'head').length} Felder)</div></div><button class="btn small gold" onclick="frmMusterUse(${jsq(m.key)})">Übernehmen</button></div></div>`).join('')}`,
    [['Schließen', 'ghost', closeDlg]], true);
}
function frmMusterUse(key){ const m = FRM_MUSTER.find(x => x.key === key); if (m) { closeDlg(); frmTplDlg('', m); } }
function frmNextNo(){ let mx = 0; data.formTpl.forEach(t => { const m = String(t.no || '').match(/^F\s?(\d+)$/i); if (m) mx = Math.max(mx, +m[1]); }); return 'F ' + (mx + 1); }
function frmTplDlg(id, muster){
  if (!canRelease()) return;
  const t = id ? frmById(id) : null; if (id && !t) return;
  const src = t || muster || { title: '', descr: '', freq: '', counter: false, fields: [{ t: 'text', label: '' }] };
  frmT = { id, no: t ? t.no || '' : frmNextNo(), title: src.title, descr: src.descr || '', docId: t ? t.docId || '' : '', freq: src.freq || '', counter: !!src.counter,
    fields: JSON.parse(JSON.stringify(src.fields)).map(f => ({ id: f.id || uid('f'), t: f.t, label: f.label || '', req: !!f.req, unit: f.unit || '', min: f.min ?? '', max: f.max ?? '', opts: (f.opts || []).join('; ') })) };
  dialog(t ? '⚙️ Vorlage bearbeiten' : '➕ Neue Vorlage', '<div id="ftBody"></div>', [['Abbrechen', 'ghost', closeDlg], ['💾 Speichern', 'gold', frmTplSave]], true);
  frmTDraw();
}
function frmTDraw(){
  const z = frmT, docs = orderedDocs(x => x.status === 'aktiv'), used = z.id ? frmRecs(z.id).length : 0;
  document.getElementById('ftBody').innerHTML = `${used ? `<div class="hint small" style="margin-top:0">Es gibt schon ${used} Einträge. Diese behalten ihr altes Aussehen – Änderungen gelten nur für <b>neue</b> Einträge.</div>` : ''}
    <div class="grid g2"><div><label>Titel *</label><input id="ftT" maxlength="120" value="${esc(z.title)}"></div><div><label>Nummer</label><input id="ftN" maxlength="12" value="${esc(z.no)}" placeholder="z. B. F 1"></div>
      <div><label>Wie oft auszufüllen?</label><select id="ftF">${Object.entries(FRM_FREQ).map(([k, n]) => `<option value="${k}" ${z.freq === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div><label>Gehört zu Kapitel / SOP</label><select id="ftD"><option value="">–</option>${docs.map(d => `<option value="${esc(d.id)}" ${z.docId === d.id ? 'selected' : ''}>${esc(docName(d))}</option>`).join('')}</select></div></div>
    <label style="margin-top:10px">Kurzbeschreibung / Hinweis zum Ausfüllen</label><textarea id="ftC" rows="2" maxlength="600">${esc(z.descr)}</textarea>
    <label class="chk" style="margin-top:8px"><input type="checkbox" id="ftG" ${z.counter ? 'checked' : ''}> <span>Einträge werden von der <b>Leitung gegengezeichnet</b> (z. B. monatlich)</span></label>
    <h3 style="margin:14px 0 4px">Felder</h3><p class="small muted" style="margin-top:0">Formulieren Sie Ja/Nein-Fragen so, dass <b>„Ja“ = in Ordnung</b> bedeutet – „Nein“ gilt als Abweichung. Bei Zahlen können Sie einen Sollbereich (von – bis) festlegen.</p>
    ${z.fields.map((f, i) => `<div class="card" style="margin:6px 0;padding:8px 10px"><div class="row" style="flex-wrap:nowrap"><select id="ff_${i}_t" style="width:210px;flex:none" onchange="frmTCollect();frmTDraw()">${Object.entries(FRM_T).map(([k, n]) => `<option value="${k}" ${f.t === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <input id="ff_${i}_l" maxlength="160" value="${esc(f.label)}" placeholder="${f.t === 'head' ? 'Überschrift' : 'Bezeichnung des Felds'}" style="flex:1">
        <button class="btn ghost small" title="nach oben" onclick="frmTMove(${i},-1)" ${i ? '' : 'disabled'}>↑</button><button class="btn ghost small" title="nach unten" onclick="frmTMove(${i},1)" ${i < z.fields.length - 1 ? '' : 'disabled'}>↓</button><button class="btn danger small" title="Feld löschen" onclick="frmTDel(${i})">🗑️</button></div>
      <div class="row small" style="margin-top:4px">${f.t !== 'head' ? `<label class="chk"><input type="checkbox" id="ff_${i}_r" ${f.req ? 'checked' : ''}> <span>Pflichtfeld</span></label>` : ''}
        ${f.t === 'num' ? `<label class="nw">Einheit <input id="ff_${i}_u" maxlength="12" value="${esc(f.unit)}" style="width:70px"></label><label class="nw">Soll von <input id="ff_${i}_a" inputmode="decimal" value="${esc(f.min === '' ? '' : frmNum(f.min))}" style="width:70px"></label><label class="nw">bis <input id="ff_${i}_b" inputmode="decimal" value="${esc(f.max === '' ? '' : frmNum(f.max))}" style="width:70px"></label>` : ''}
        ${f.t === 'sel' ? `<label style="flex:1">Auswahl (mit Semikolon trennen) <input id="ff_${i}_o" maxlength="600" value="${esc(f.opts)}" placeholder="z. B. Wartung; Prüfung; Reparatur"></label>` : ''}</div></div>`).join('')}
    <button class="btn ghost" onclick="frmTAdd()">➕ Feld hinzufügen</button>`;
}
function frmTCollect(){
  const z = frmT; if (!z || !document.getElementById('ftBody')) return;
  z.title = document.getElementById('ftT').value; z.no = document.getElementById('ftN').value; z.freq = document.getElementById('ftF').value; z.docId = document.getElementById('ftD').value; z.descr = document.getElementById('ftC').value; z.counter = document.getElementById('ftG').checked;
  z.fields.forEach((f, i) => { const g = s => document.getElementById('ff_' + i + '_' + s); f.t = g('t').value; f.label = g('l').value; f.req = f.t !== 'head' && !!(g('r') && g('r').checked);
    if (g('u')) { f.unit = g('u').value; f.min = g('a').value; f.max = g('b').value; } if (g('o')) f.opts = g('o').value; });
}
function frmTAdd(){ frmTCollect(); if (frmT.fields.length >= 40) return flash('Mehr als 40 Felder sind nicht möglich'); frmT.fields.push({ id: uid('f'), t: 'text', label: '', req: false, unit: '', min: '', max: '', opts: '' }); frmTDraw(); setTimeout(() => document.getElementById('ff_' + (frmT.fields.length - 1) + '_l')?.focus(), 30); }
function frmTDel(i){ frmTCollect(); frmT.fields.splice(i, 1); frmTDraw(); }
function frmTMove(i, d){ frmTCollect(); const a = frmT.fields; if (i + d < 0 || i + d >= a.length) return; [a[i], a[i + d]] = [a[i + d], a[i]]; frmTDraw(); }
function frmTplSave(){
  frmTCollect(); const z = frmT; if (!z) return;
  if (!z.title.trim()) { flash('Bitte einen Titel eintragen'); return document.getElementById('ftT').focus(); }
  const fields = frmCleanFields(z.fields.map(f => ({ ...f, opts: String(f.opts || '').split(';') })));
  if (!fields.some(f => f.t !== 'head')) return flash('Bitte mindestens ein Feld mit Bezeichnung anlegen');
  for (const f of fields) {
    if (f.t === 'sel' && f.opts.length < 2) return flash('„' + f.label + '“: Bitte mindestens 2 Auswahlmöglichkeiten angeben');
    if (f.t === 'num' && f.min !== '' && f.max !== '' && f.min > f.max) return flash('„' + f.label + '“: „Soll von“ ist größer als „bis“');
  }
  const val = { no: normNo(z.no) || z.no.trim().slice(0, 12), title: z.title.trim(), descr: z.descr.trim(), docId: z.docId, freq: z.freq, counter: z.counter, fields }, id = z.id; let nid = id;
  closeDlg(); frmT = null;
  mutate(d => {
    if (id) { const y = d.formTpl.find(x => x.id === id); if (!y) return false; Object.assign(y, val, { updatedAt: Date.now() }); logAdd(d, 'Anleitungsvorlage geändert: ' + val.title); }
    else { nid = uid('ft'); d.formTpl.push({ id: nid, ...val, off: false, createdAt: Date.now(), createdBy: whoAmI() }); logAdd(d, 'Anleitungsvorlage angelegt: ' + val.title); }
  }).then(() => { if (lastSaveOk) { flash('✓ Vorlage gespeichert'); setTimeout(() => { const el = document.getElementById('frm_' + nid); if (el) el.scrollIntoView({ block: 'center' }); }, 80); } });
}
function frmArchive(id, off){
  const t = frmById(id); if (!t || !canRelease()) return;
  mutate(d => { const y = d.formTpl.find(x => x.id === id); if (!y) return false; y.off = !!off; logAdd(d, 'Anleitungsvorlage ' + (off ? 'archiviert' : 'wiederhergestellt') + ': ' + y.title); }).then(() => { if (off && lastSaveOk) { frmSel = ''; render(); } });
}
function frmTplDel(id){
  const t = frmById(id); if (!t || !lead() || frmRecs(id).length) return;
  dialog('🗑️ Vorlage löschen?', `<p style="margin-top:0">Die Vorlage „${esc(t.title)}“ (noch ohne Einträge) wird gelöscht.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); frmSel = ''; mutate(d => { d.formTpl = d.formTpl.filter(x => x.id !== id); logAdd(d, 'Anleitungsvorlage gelöscht: ' + t.title); }); }]]);
}

/* ---------- PDF ---------- */
function frmBlankField(f){
  if (f.t === 'head') return `<tr><td colspan="2" style="background:#e9f1eb"><b>${esc(f.label)}</b></td></tr>`;
  const cb = '<span class="s2cb"></span>', rg = frmRange(f);
  const inp = f.t === 'yn' ? `${cb}Ja &nbsp; ${cb}Nein &nbsp; ${cb}Entfällt` : f.t === 'check' ? cb + 'erledigt' : f.t === 'sel' ? (f.opts || []).map(o => cb + esc(o)).join(' &nbsp; ') : f.t === 'area' ? '<div style="height:20mm"></div>'
    : f.t === 'num' ? '<span class="s2line" style="min-width:30mm"></span> ' + esc(f.unit || '') + (rg ? ' <span class="s2note">(' + esc(rg) + ')</span>' : '') : f.t === 'date' ? '<span class="s2line" style="min-width:30mm"></span>' : '<span class="s2line" style="min-width:90mm"></span>';
  return `<tr><td style="width:42%">${esc(f.label)}${f.req ? ' *' : ''}</td><td>${inp}</td></tr>`;
}
function frmHead(t, extra){ return metaTable([['Apotheke', apoName()], ['Anleitung', (t.no ? t.no + ' – ' : '') + t.title], ...(t.descr ? [['Hinweis', t.descr]] : []), ...(extra || [])]); }
function frmBlankPdf(tid, tab){
  const t = frmById(tid); if (!t) return;
  let body;
  if (tab) {
    const cols = t.fields.filter(f => f.t !== 'head' && f.t !== 'area');
    body = `${S2_PCSS}${AUD_PCSS}<section class="doc first land"><h1 class="dt">${esc(t.title)}</h1>${frmHead(t)}<div class="body"><table class="s2"><thead><tr><th>Datum</th><th>Name / Kürzel</th>${cols.map(f => `<th>${esc(f.label)}${f.unit ? ' (' + esc(f.unit) + ')' : ''}${frmRange(f) ? '<br><span class="s2note">' + esc(frmRange(f)) + '</span>' : ''}</th>`).join('')}<th>Bemerkung</th>${t.counter ? '<th>Gegenzeichnung</th>' : ''}</tr></thead><tbody>
      ${Array.from({ length: 22 }, () => `<tr style="height:8mm"><td></td><td></td>${cols.map(() => '<td></td>').join('')}<td></td>${t.counter ? '<td></td>' : ''}</tr>`).join('')}</tbody></table></div></section>`;
  } else {
    body = `${S2_PCSS}<section class="doc first"><h1 class="dt">${esc(t.title)}</h1>${frmHead(t)}<div class="body"><table class="s2"><tbody><tr><td style="width:42%">Datum *</td><td><span class="s2line" style="min-width:40mm"></span></td></tr><tr><td>Ausgefüllt von (Name) *</td><td><span class="s2line"></span></td></tr>
      ${t.fields.map(frmBlankField).join('')}<tr><td>Bemerkung</td><td><div style="height:14mm"></div></td></tr></tbody></table>
      <div class="sigrow"><div>Datum, Unterschrift</div>${t.counter ? '<div>Gegenzeichnung Apothekenleitung</div>' : ''}</div></div></section>`;
  }
  pdfHint(() => doPrint(fileSafe((tab ? 'Tabellenblatt ' : 'Anleitung ') + t.title), body));
}
function frmRecPdf(rid){
  const r = frmRecById(rid); if (!r) return; const t = frmById(r.tpl) || { title: r.tplTitle, no: r.tplNo, descr: '', counter: false }, fl = frmFlags(r.fields, r.vals), bad = new Set(fl.map(x => x.f.id));
  const body = `${S2_PCSS}<section class="doc first"><h1 class="dt">${esc(r.tplTitle)}</h1>${frmHead(t, [['Datum', fmtDate(r.date)], ['Ausgefüllt von', r.by || ''], ['Gespeichert', fmtTsT(r.createdAt)], ...(fl.length ? [['Abweichung', fl.map(x => x.f.label + ' ' + x.why).join('; ')]] : [])])}
    <div class="body"><table class="s2"><tbody>${r.fields.map(f => f.t === 'head' ? `<tr><td colspan="2" style="background:#e9f1eb"><b>${esc(f.label)}</b></td></tr>` : `<tr><td style="width:42%">${esc(f.label)}</td><td class="${bad.has(f.id) ? 'r' : ''}">${esc(frmValTxt(f, r.vals[f.id]))}${frmRange(f) ? ' <span class="s2note">(' + esc(frmRange(f)) + ')</span>' : ''}</td></tr>`).join('')}${r.note ? `<tr><td>Bemerkung</td><td>${esc(r.note)}</td></tr>` : ''}</tbody></table>
    ${r.edits && r.edits.length ? `<p class="s2note">Korrigiert: ${r.edits.map(e => fmtTsT(e.at) + (e.by ? ' (' + esc(e.by) + ')' : '')).join('; ')}</p>` : ''}
    <div class="sigrow"><div>${r.counter ? 'Gegengezeichnet am ' + fmtTsT(r.counter.at) + (r.counter.by ? ' von ' + esc(r.counter.by) : '') : 'Datum, Unterschrift'}</div>${t.counter && !r.counter ? '<div>Gegenzeichnung Apothekenleitung</div>' : ''}</div></div></section>`;
  pdfHint(() => doPrint(fileSafe(r.tplTitle + ' ' + r.date), body));
}
function frmTablePdf(tid, month){
  const t = frmById(tid); if (!t) return; const rs = frmRecs(tid).filter(r => !month || String(r.date).slice(0, 7) === month).sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.createdAt || 0) - (b.createdAt || 0));
  const cols = t.fields.filter(f => f.t !== 'head');
  const body = `${S2_PCSS}${AUD_PCSS}<section class="doc first land"><h1 class="dt">${esc(t.title)}</h1>${frmHead(t, [['Zeitraum', month ? month.slice(5) + '/' + month.slice(0, 4) : 'alle Einträge'], ['Einträge', rs.length + (rs.filter(r => frmFlags(r.fields, r.vals).length).length ? ' (davon mit Abweichung: ' + rs.filter(r => frmFlags(r.fields, r.vals).length).length + ')' : '')], ['Stand', fmtTsT(Date.now())]])}
    <div class="body"><table class="s2"><thead><tr><th>Datum</th><th>Name</th>${cols.map(f => `<th>${esc(f.label)}${f.unit ? ' (' + esc(f.unit) + ')' : ''}</th>`).join('')}<th>Bemerkung</th>${t.counter ? '<th>Gegenzeichnung</th>' : ''}</tr></thead><tbody>
    ${rs.map(r => { const bad = new Set(frmFlags(r.fields, r.vals).map(x => x.f.id)); return `<tr><td class="nw">${fmtDate(r.date)}</td><td>${esc(r.by || '')}</td>${cols.map(f => { const fo = r.fields.find(x => x.id === f.id); return `<td class="${bad.has(f.id) ? 'r' : ''}">${fo ? esc(frmValTxt(fo, r.vals[f.id])) : ''}</td>`; }).join('')}<td>${esc(r.note || '')}</td>${t.counter ? `<td class="nw">${r.counter ? esc(fmtTs(r.counter.at) + (r.counter.by ? ' ' + r.counter.by : '')) : ''}</td>` : ''}</tr>`; }).join('')}</tbody></table>
    ${t.counter ? '<div class="sigrow"><div>Datum, Unterschrift Apothekenleitung</div></div>' : ''}</div></section>`;
  pdfHint(() => doPrint(fileSafe(t.title + (month ? ' ' + month : '')), body));
}

/* ---------- Verknüpfungen im Kapitel: Anleitungen und Schulungen zum Dokument ---------- */
function docLinksHtml(x){
  const fs = data.formTpl.filter(t => !t.off && t.docId === x.id), ts = data.trainings.filter(t => !t.closedAt && (t.docIds || []).includes(x.id));
  if (!fs.length && !ts.length) return '';
  return `<div class="bakbox" id="doclinks"><h3>🔗 Dazu im Programm</h3>
    ${fs.length ? `<p style="margin:4px 0"><b>📄 Anleitungen:</b> ${fs.map(t => `<a href="#" onclick="setView('forms');frmSel=${jsq(t.id)};render();return false">${esc((t.no ? t.no + ' ' : '') + t.title)}</a> <button class="btn small ghost" onclick="setView('forms');frmFill(${jsq(t.id)})">✏️ Ausfüllen</button>`).join(' · ')}</p>` : ''}
    ${ts.length ? `<p style="margin:4px 0"><b>🎓 Offene Schulungen:</b> ${ts.map(t => `<a href="#" onclick="setView('train');setTimeout(()=>document.getElementById('tr_${esc(t.id)}')?.scrollIntoView({block:'center'}),60);return false">${esc(t.title)}</a>`).join(' · ')}</p>` : ''}</div>`;
}

/* ---------- Reiter-Zähler und Kacheln auf der Startseite (Stufe 2) ---------- */
function s2Badge(k){
  if (k === 'train') { const o = data.trainings.filter(t => !t.closedAt && trStats(t).done < trStats(t).total), over = o.filter(trOver).length; return over ? ` <span class="count red" title="Schulungen mit überschrittener Frist">${over}</span>` : o.length ? ` <span class="count" title="offene Schulungen">${o.length}</span>` : ''; }
  if (k === 'inc' && canEdit()) { const o = data.incidents.filter(incOpen), n = o.filter(x => x.status === 'neu').length; return n ? ` <span class="count red" title="neue Meldungen">${n}</span>` : o.length ? ` <span class="count" title="offene Meldungen">${o.length}</span>` : ''; }
  if (k === 'forms') { const n = frmDueCount(); return n ? ` <span class="count red" title="Anleitungen, die jetzt ausgefüllt werden sollten">${n}</span>` : ''; }
  return typeof s3Badge === 'function' ? s3Badge(k) : '';
}
function s2Tiles(tile){
  const to = data.trainings.filter(t => !t.closedAt && trStats(t).done < trStats(t).total), tov = to.filter(trOver), io = data.incidents.filter(incOpen), inew = io.filter(x => x.status === 'neu'), fd = frmDueCount();
  const M = typeof modOn === 'function' ? modOn : () => true;
  return `${M('train') ? tile('🎓', 'Schulungen', to.length, tov.length ? tov.length + ' mit überschrittener Frist' : to.length ? 'noch offen' : 'alles erledigt', tov.length ? 'bad' : to.length ? 'mid' : 'good', "setView('train')") : ''}
    ${M('inc') ? tile('📝', 'Fehler & Beschwerden', io.length, inew.length ? inew.length + ' neu – bitte ansehen' : io.length ? 'in Bearbeitung' : 'nichts offen', inew.length ? 'bad' : io.length ? 'mid' : 'good', "incFilter='offen';setView('inc')") : ''}
    ${M('forms') ? tile('📄', 'Anleitungen', fd, fd ? 'jetzt auszufüllen' : 'alles aktuell', fd ? 'mid' : 'good', "setView('forms')") : ''}`;
}

/* ---------- Hilfe (Anleitung) ---------- */
Object.assign(HELP, {
  train: ['Schulungen und Unterweisungen', `<p style="margin-top:0">Hier stehen alle Schulungen der Apotheke (z. B. Hygiene, Brandschutz, Datenschutz, neue SOPs).</p>
    <p><b>Als Mitarbeiter:</b></p><ol class="steps"><li>Reiter <b>🎓 Schulungen</b> öffnen.</li><li>Bei der Schulung auf <b>Ihren Namen</b> klicken (oder oben Ihren Namen wählen – dann sehen Sie nur Ihre offenen Schulungen).</li>
    <li>Ohne Quiz: Kästchen „Ich habe teilgenommen und verstanden“ anhaken und <b>Bestätigen</b>. Mit Quiz: alle Fragen beantworten und <b>Auswerten</b>. Das Quiz darf beliebig oft wiederholt werden.</li></ol>
    <p><b>Als Leitung / mit Rechten:</b></p><ol class="steps"><li><b>➕ Neue Schulung</b>: Titel, Termin, Frist, Teilnehmerkreis (alle, nach Position oder ausgewählte Personen), Inhalt, passende Kapitel.</li>
    <li>Optional <b>🧠 Quiz</b> anlegen: Fragen mit 2–6 Antworten, die richtigen Antworten anhaken, Bestehensgrenze festlegen.</li>
    <li>Fand die Schulung vor Ort statt: <b>👥 Teilnahme erfassen</b> – Anwesende anhaken.</li><li><b>🖨️ Teilnehmerliste</b> druckt eine Liste mit Unterschriftenfeldern, <b>Schulungsnachweis</b> je Mitarbeiter gibt es über den Namen.</li>
    <li>Wenn alle fertig sind: <b>✅ Abschließen</b>. Bei Wiederholung (z. B. jährlich) erinnert das Programm rechtzeitig und legt mit <b>🔁 Wiederholung</b> die nächste Schulung an.</li></ol>
    <p class="small muted">Neue Mitarbeiter, die später eingetragen werden, erscheinen automatisch bei den offenen Schulungen.</p>`],
  inc: ['Fehler und Beschwerden melden', `<p style="margin-top:0">Hier werden Fehler, <b>Beinahe-Fehler</b> und Beschwerden festgehalten – damit sie sich <b>nicht wiederholen</b>. Es geht nicht um Schuld.</p>
    <p><b>Melden (jeder):</b></p><ol class="steps"><li>Reiter <b>📝 Fehler &amp; Beschwerden</b> → <b>➕ Etwas melden</b>.</li><li>Art, Datum und Bereich wählen, kurz und sachlich beschreiben, was passiert ist und was sofort getan wurde.</li>
    <li>Namen wählen – oder <b>anonym</b> lassen. Speichern.</li></ol><div class="hint small">🔒 Bitte <b>keine Patienten- oder Kundennamen</b> und keine Gesundheitsdaten eintragen.</div>
    <p><b>Bearbeiten (Leitung / mit Rechten):</b></p><ol class="steps"><li><b>✏️ Bearbeiten</b>: Ursache, Verantwortlichen und – bei Arzneimittelrisiken – den Stand der <b>AMK-Meldung</b> eintragen.</li><li><b>🛠️ Maßnahme</b> legt direkt eine Maßnahme an (mit Frist und Verantwortlichem); sie erscheint auch unter 🛠️ Maßnahmen.</li>
    <li><b>✅ Abschließen</b> (Leitung): Ergebnis eintragen. Bei „AMK-Meldung nötig“ geht das erst, wenn sie erfolgt ist.</li><li><b>📊 Auswertung</b> zeigt die Zahlen je Jahr; <b>📄 Auswertung als PDF</b> und <b>🖨️ Protokoll</b> sind die Nachweise für Behörde und Managementbewertung.</li></ol>`],
  forms: ['Anleitungen ausfüllen und anlegen', `<p style="margin-top:0">Protokolle und Checklisten werden am PC ausgefüllt statt auf Papier. Jeder Eintrag bekommt <b>Datum, Name und Zeitstempel</b>.</p>
    <p><b>Ausfüllen:</b></p><ol class="steps"><li>Reiter <b>📄 Anleitungen</b> → bei der Anleitung auf <b>✏️ Ausfüllen</b>.</li><li>Datum prüfen, <b>Ihren Namen wählen</b>, Felder ausfüllen (<b>*</b> = Pflicht). Zahlen mit Komma, z. B. 4,5.</li>
    <li>Liegt ein Wert <b>außerhalb des Sollbereichs</b> (z. B. Kühlschrank über 8 °C), wird er rot markiert; danach können Sie die Abweichung gleich melden.</li></ol>
    <p><b>Einträge ansehen / korrigieren:</b> <b>📋 Einträge</b> zeigt die Tabelle (Monat wählbar). Ein Klick auf eine Zeile zeigt Einzelheiten; Berechtigte können <b>korrigieren</b> (wird protokolliert) und <b>gegenzeichnen</b>.</p>
    <p><b>Drucken:</b> <b>📄 Tabelle als PDF</b> (ausgefüllt), <b>🖨️ Leere Anleitung</b> oder <b>Leeres Tabellenblatt</b> (z. B. falls der PC mal nicht zur Verfügung steht).</p>
    <p><b>Neue Vorlage (Leitung / Freigeber):</b> <b>📚 Mustervorlage übernehmen</b> (Temperatur, Reinigung, Wareneingang, Einarbeitung, Gerätewartung, Rückruf) oder <b>➕ Neue Vorlage</b>. Felder: Text, Zahl mit Sollbereich, Datum, Ja/Nein, Haken, Auswahl. Formulieren Sie Ja/Nein-Fragen so, dass <b>„Ja“ = in Ordnung</b> ist.</p>
    <p class="small muted">Wer ein Anleitung einem Kapitel zuordnet, sieht im Kapitel einen Link zum Ausfüllen. Fehlt ein Eintrag (z. B. täglich), zeigt das Programm ein rotes Zeichen am Reiter.</p>`]
});
HELP_ORDER.splice(HELP_ORDER.indexOf('si'), 0, 'train', 'inc', 'forms');

/* ---------- Darstellung ---------- */
(function(){
  const st = document.createElement('style');
  st.textContent = `.frmtab{min-width:100%}.frmtab th{font-size:13px;vertical-align:bottom;max-width:150px}.frmtab td{vertical-align:top}.frmtab td.frmx,td.frmx{color:var(--red);font-weight:700;background:#fdecea}.frmtab tr.frmbad td:first-child{border-left:3px solid var(--red)}.frmtab tr:hover td{background:#f4f8f3}
  .card.tr.over,.card.frm.over,.card.inc.over{border-left:4px solid var(--red)}.card.tr .chip.old{border-style:dashed}`;
  document.head.appendChild(st);
})();
