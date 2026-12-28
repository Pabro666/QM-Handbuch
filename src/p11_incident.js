/* ============================================================
   📝 FEHLER & BESCHWERDEN (seit 2.7) – Fehler-, Beinahe-Fehler- und Beschwerdeprotokoll
   Jeder Mitarbeiter kann etwas melden (auch ohne Anmeldung, auf Wunsch ohne Namen). Leitung/Berechtigte bewerten,
   suchen die Ursache, legen Maßnahmen an (🛠️) und schließen ab. Auswertung je Jahr, Protokoll als PDF.
   Daten: data.incidents:[{id,no:'V-JJJJ-NNN',kind,date,area,desc,immediate,sev,by,cause,resp,reply,amk,amkNote,docId,
     status:'neu'|'bearb'|'zu',closedAt,closedBy,closeNote,createdAt,createdBy,updatedAt,updatedBy,pc}]
   Verknüpfung zu Maßnahmen: measures[].inc = Vorkommnis-ID.
   ============================================================ */
const INC_KIND = { fehler: 'Fehler', beinahe: 'Beinahe-Fehler', besch: 'Kundenbeschwerde', amk: 'Arzneimittelrisiko / Qualitätsmangel', sonst: 'Sonstiges (Hinweis, Lob …)' };
const INC_ICON = { fehler: '⚠️', beinahe: '🟡', besch: '💬', amk: '💊', sonst: '📝' };
const INC_MS = { fehler: 'fehler', beinahe: 'fehler', amk: 'fehler', besch: 'besch', sonst: 'sonst' };
const INC_AREA = ['Rezeptur / Defektur', 'Rezeptbelieferung', 'Selbstmedikation / Handverkauf', 'Warenwirtschaft / Lager', 'Botendienst', 'Kasse / Abrechnung', 'Hygiene / Räume', 'Technik / EDV', 'Sonstiges'];
const INC_SEV = { gering: 'gering (ohne Folgen)', mittel: 'mittel', schwer: 'schwer (Gesundheitsgefährdung möglich)' };
const INC_ST = { neu: 'neu', bearb: 'in Bearbeitung', zu: 'abgeschlossen' };
const INC_AMK = { '': 'nicht relevant', noetig: 'Meldung an die AMK nötig', erfolgt: 'AMK-Meldung erfolgt' };
let incFilter = 'offen', incKindF = '', incYearF = '';

function incById(id){ return data.incidents.find(x => x.id === id); }
function incTitle(x){ const s = String(x.desc || '').replace(/\s+/g, ' ').trim(); return s.length > 90 ? s.slice(0, 88) + '…' : s || '(ohne Text)'; }
function incMeasures(x){ return data.measures.filter(m => m.inc === x.id); }
function incOpen(x){ return x.status !== 'zu'; }
function incBadge(x){ return x.status === 'zu' ? '<span class="badge green">abgeschlossen</span>' : x.status === 'bearb' ? '<span class="badge">in Bearbeitung</span>' : '<span class="badge draft">neu</span>'; }
function incAge(x){ return Math.max(0, Math.round(((x.closedAt || Date.now()) - (x.createdAt || Date.now())) / 86400000)); }
function incYears(){ const s = new Set([String(new Date().getFullYear())]); data.incidents.forEach(x => s.add(String(x.date || '').slice(0, 4))); s.delete(''); return [...s].sort().reverse(); }
function incRefHtml(m){ const x = m && m.inc ? incById(m.inc) : null; return x ? `<div class="small muted">Zu Meldung <a href="#" onclick="incShow(${jsq(x.id)});return false">${esc(x.no)}</a>: ${esc(incTitle(x))}</div>` : ''; }
function incShow(id){ const x = incById(id); if (!x) return; if (editing && !confirmLeave()) return; editing = null; view = 'inc'; incFilter = incOpen(x) ? 'offen' : 'zu'; incKindF = ''; incYearF = ''; render(); setTimeout(() => { const el = document.getElementById('inc_' + id); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flashy'); } }, 60); }

/* ---------- Reiter „📝 Fehler & Beschwerden“ ---------- */
function renderInc(){
  const E = canEdit(), all = data.incidents, years = incYears();
  if (incYearF && !years.includes(incYearF)) incYearF = '';
  const base = all.filter(x => (!incKindF || x.kind === incKindF) && (!incYearF || String(x.date).slice(0, 4) === incYearF));
  const F = { offen: x => incOpen(x), zu: x => !incOpen(x), alle: () => true };
  if (!F[incFilter]) incFilter = 'offen';
  const list = base.filter(F[incFilter]).sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0));
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">📝 Fehler &amp; Beschwerden ${helpBtn('inc')}</h2>
      ${E ? `<button class="btn ghost small" onclick="incYearPdf(${jsq(incYearF || String(new Date().getFullYear()))})">📄 Auswertung als PDF</button>` : ''}<button class="btn gold" id="incNew" onclick="incDlg('')">➕ Etwas melden</button></div>
    <p class="muted" style="margin-bottom:8px">Ein Fehler, ein <b>Beinahe-Fehler</b> oder eine Beschwerde? Bitte <b>hier eintragen</b> – es geht nicht um Schuld, sondern darum, dass es <b>nicht wieder passiert</b>. ${modOn('sup') ? 'Reklamationen an <b>Lieferanten</b> gehören unter 🏪 Alltag → 🚚 Lieferanten. ' : ''}Sie können auf Wunsch auch ohne Ihren Namen melden. Die Leitung sucht gemeinsam mit dem Team die Ursache und legt Maßnahmen fest.</p>
    <div class="hint small">🔒 Bitte <b>keine Patienten- oder Kundennamen und keine Gesundheitsdaten</b> eintragen – nur den Sachverhalt (z. B. „Verwechslung bei der Abgabe: 5 mg statt 10 mg“).</div>
    <div class="row" style="margin-top:8px"><div class="ftabs" style="flex:1">${[['offen', 'Offen'], ['zu', 'Abgeschlossen'], ['alle', 'Alle']].map(([k, t]) => `<button class="${incFilter === k ? 'on' : ''}" onclick="incFilter='${k}';render()">${t} <span class="n">${base.filter(F[k]).length}</span></button>`).join('')}</div>
      <select id="incKF" data-nokeep="1" onchange="incKindF=this.value;render()" style="width:auto;font-size:14px;padding:6px 10px"><option value="">Alle Arten</option>${Object.entries(INC_KIND).map(([k, n]) => `<option value="${k}" ${incKindF === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <select id="incYF" data-nokeep="1" onchange="incYearF=this.value;render()" style="width:auto;font-size:14px;padding:6px 10px"><option value="">Alle Jahre</option>${years.map(y => `<option value="${y}" ${incYearF === y ? 'selected' : ''}>${y}</option>`).join('')}</select></div></div>
    ${E && all.length ? incStatsHtml(incYearF || String(new Date().getFullYear())) : ''}
    ${list.length ? list.map(incCardHtml).join('') : `<div class="card"><p class="empty">${incFilter === 'offen' ? 'Keine offenen Meldungen. 👍' : 'Keine Einträge.'}</p></div>`}`;
}
function incCardHtml(x){
  const E = canEdit(), R = canRelease(), ms = incMeasures(x), doc = x.docId && byId(x.docId);
  const over = ms.some(m => m.status === 'offen' && m.due && m.due < today());
  return `<div class="card inc ${x.sev === 'schwer' ? 'over' : ''}" id="inc_${esc(x.id)}"><div class="row"><div style="flex:1;min-width:240px"><b style="font-size:16px">${INC_ICON[x.kind] || ''} ${esc(x.no)} · ${esc(INC_KIND[x.kind] || '')}</b> ${incBadge(x)}${x.sev === 'schwer' ? ' <span class="badge red">schwer</span>' : x.sev === 'mittel' ? ' <span class="badge draft">mittel</span>' : ''}${x.amk === 'noetig' ? ' <span class="badge red">AMK-Meldung offen</span>' : x.amk === 'erfolgt' ? ' <span class="badge green">AMK gemeldet</span>' : ''}
      <div class="meta" style="margin:4px 0 0"><span>Datum: <b>${fmtDate(x.date)}</b></span>${x.area ? `<span>Bereich: <b>${esc(x.area)}</b></span>` : ''}${E ? `<span>gemeldet von: <b>${esc(x.by || 'anonym')}</b></span>` : ''}${x.resp ? `<span>Verantwortlich: <b>${esc(x.resp)}</b></span>` : ''}${doc && visible(doc) ? `<span>Betrifft: <a href="#" onclick="openDoc(${jsq(doc.id)});return false">${esc(docName(doc))}</a></span>` : ''}</div></div>
    <div class="row">${E ? `<button class="btn ghost small" onclick="incDlg(${jsq(x.id)})">✏️ Bearbeiten</button>` : ''}${E && incOpen(x) ? `<button class="btn ghost small" onclick="incMeasure(${jsq(x.id)})">🛠️ Maßnahme</button>` : ''}${E ? `<button class="btn ghost small" onclick="incPdf(${jsq(x.id)})">🖨️ Protokoll</button>` : ''}
      ${R && incOpen(x) ? `<button class="btn green small" onclick="incCloseDlg(${jsq(x.id)})">✅ Abschließen</button>` : ''}${R && !incOpen(x) ? `<button class="btn ghost small" onclick="incReopen(${jsq(x.id)})">↩ Wieder öffnen</button>` : ''}${lead() ? `<button class="btn danger small" title="Meldung löschen" onclick="incDel(${jsq(x.id)})">🗑️</button>` : ''}</div></div>
    <div style="margin-top:8px"><b>Was ist passiert?</b><div>${nl2br(x.desc)}</div></div>
    ${x.immediate ? `<div style="margin-top:6px"><b>Sofort getan:</b> ${nl2br(x.immediate)}</div>` : ''}${x.cause ? `<div style="margin-top:6px"><b>Ursache:</b> ${nl2br(x.cause)}</div>` : ''}${x.reply ? `<div style="margin-top:6px"><b>Rückmeldung / Antwort:</b> ${nl2br(x.reply)}</div>` : ''}${x.amkNote ? `<div class="small" style="margin-top:4px">AMK: ${esc(x.amkNote)}</div>` : ''}
    ${ms.length ? `<div class="small" style="margin-top:8px"><b>Maßnahmen:</b><ul style="margin:2px 0">${ms.map(m => `<li><a href="#" onclick="msShow(${jsq(m.id)});return false">${esc(m.title)}</a> – ${esc(MS_ST[m.status] || '')}${m.due ? ' (Frist ' + fmtDate(m.due) + ')' : ''}</li>`).join('')}</ul>${over ? '<span class="badge red">Maßnahme überfällig</span>' : ''}</div>` : ''}
    ${x.status === 'zu' ? `<div class="okbox small" style="margin-bottom:0">✅ Abgeschlossen ${fmtTs(x.closedAt)}${x.closedBy ? ' von ' + esc(x.closedBy) : ''} (nach ${incAge(x)} Tagen)${x.closeNote ? ': ' + esc(x.closeNote) : ''}</div>` : ''}</div>`;
}
/* ---------- Auswertung ---------- */
function incStats(year){
  const l = data.incidents.filter(x => String(x.date).slice(0, 4) === year), n = k => l.filter(x => x.kind === k).length;
  const by = {}; l.forEach(x => { const a = x.area || 'ohne Angabe'; by[a] = (by[a] || 0) + 1; });
  const mon = Array(12).fill(0); l.forEach(x => { mon[+String(x.date).slice(5, 7) - 1]++; });
  const cl = l.filter(x => x.status === 'zu'), avg = cl.length ? Math.round(cl.reduce((s, x) => s + incAge(x), 0) / cl.length) : 0;
  return { l, n, by: Object.entries(by).sort((a, b) => b[1] - a[1]), mon, open: l.filter(incOpen).length, avg, nCl: cl.length };
}
function incStatsHtml(year){
  const s = incStats(year), mx = Math.max(1, ...s.mon);
  return `<div class="card"><details id="incStat" ${incYearF ? 'open' : ''}><summary><b>📊 Auswertung ${esc(year)}</b> – ${s.l.length} Meldung${s.l.length === 1 ? '' : 'en'}${s.open ? `, davon ${s.open} offen` : ''}</summary>
    ${s.l.length ? `<div class="grid g2" style="margin-top:10px"><div><table class="lst"><tbody>${Object.entries(INC_KIND).map(([k, t]) => `<tr><td>${INC_ICON[k]} ${esc(t)}</td><td class="nw"><b>${s.n(k)}</b></td></tr>`).join('')}</tbody></table>
      <p class="small muted">${s.n('beinahe') ? 'Beinahe-Fehler sind <b>wertvoll</b>: Sie zeigen Schwachstellen, bevor etwas passiert.' : 'Tipp: Auch Beinahe-Fehler melden – sie zeigen Schwachstellen, bevor etwas passiert.'}${s.nCl ? ' Durchschnittliche Bearbeitungsdauer: <b>' + s.avg + ' Tage</b>.' : ''}</p></div>
      <div><div class="small muted" style="margin-bottom:4px">Nach Bereich</div>${s.by.map(([a, c]) => `<div class="row small" style="margin:2px 0;flex-wrap:nowrap"><span style="width:210px">${esc(a)}</span><div class="bar" style="flex:1"><i style="width:${Math.round(c * 100 / s.l.length)}%"></i></div><b>${c}</b></div>`).join('')}
      <div class="small muted" style="margin:8px 0 4px">Nach Monat</div><div style="display:flex;gap:3px;align-items:flex-end;height:46px">${s.mon.map((c, i) => `<div title="${['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'][i]}: ${c}" style="flex:1;background:var(--green);opacity:${c ? 1 : .15};height:${Math.max(3, Math.round(c * 44 / mx))}px;border-radius:2px"></div>`).join('')}</div></div></div>` : '<p class="empty">Keine Meldungen in diesem Jahr.</p>'}</details></div>`;
}

/* ---------- Melden / Bearbeiten ---------- */
function incDlg(id, pre){
  const x = id ? incById(id) : null; pre = pre || {}; const E = canEdit();
  if (x && !E) return;
  const v = x || { kind: pre.kind || 'beinahe', date: today(), area: pre.area || '', desc: pre.desc || '', immediate: '', sev: 'gering', by: '', cause: '', resp: '', reply: '', amk: '', amkNote: '', docId: pre.docId || '' };
  const docs = orderedDocs(x => x.status === 'aktiv');
  const who = lsGet('incBy') || '';
  dialog(x ? '✏️ ' + x.no + ' bearbeiten' : '📝 Etwas melden', `${!x && modOn('sup') ? `<div class="hint small" id="iSup" style="margin-top:0">🚚 <b>Problem mit einem Lieferanten</b> (falsch, beschädigt oder zu spät geliefert)? Das gehört direkt zum Lieferanten. <button class="btn ghost small" onclick="const v=document.getElementById('iY').value;closeDlg();supClaimPick(v)">↩️ Reklamation beim Lieferanten eintragen</button><br>Bei Verdacht auf einen <b>Qualitätsmangel eines Arzneimittels</b> bitte hier melden (AMK).</div>` : ''}
    <label>Was ist es? *</label><select id="iK" data-nokeep="1" onchange="incKindHint()">${Object.entries(INC_KIND).map(([k, n]) => `<option value="${k}" ${v.kind === k ? 'selected' : ''}>${INC_ICON[k]} ${n}</option>`).join('')}</select>
    <div class="small muted" id="iKh" style="margin-top:3px"></div>
    <div class="grid g2" style="margin-top:10px"><div><label>Datum *</label><input id="iD" type="date" value="${esc(v.date)}" max="${today()}"></div>
      <div><label>Bereich</label><select id="iA"><option value="">– bitte wählen –</option>${INC_AREA.map(a => `<option ${v.area === a ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></div></div>
    <label style="margin-top:10px">Was ist passiert? * <span class="small muted">(sachlich, ohne Namen von Patienten/Kunden)</span></label><textarea id="iY" rows="4" maxlength="2000">${esc(v.desc)}</textarea>
    <label style="margin-top:10px">Was wurde sofort getan?</label><textarea id="iI" rows="2" maxlength="1000" placeholder="z. B. Packung zurückgeholt, Kunde angerufen, Chef informiert">${esc(v.immediate || '')}</textarea>
    <div class="grid g2" style="margin-top:10px"><div><label>Wie schwer?</label><select id="iS">${Object.entries(INC_SEV).map(([k, n]) => `<option value="${k}" ${v.sev === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div><label>Gemeldet von</label>${x && !E ? '' : `<select id="iW"><option value="">anonym (ohne Namen)</option>${activePeople().map(p => `<option value="${esc(p.name)}" ${(x ? v.by : who) === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}${x && v.by && !activePeople().some(p => p.name === v.by) ? `<option value="${esc(v.by)}" selected>${esc(v.by)}</option>` : ''}</select>`}</div></div>
    ${E ? `<div style="border-top:1px solid var(--line);margin-top:14px;padding-top:6px"><div class="small muted"><b>Bearbeitung durch die Leitung</b></div>
      <label style="margin-top:6px">Ursache (warum ist es passiert?)</label><textarea id="iC" rows="3" maxlength="2000">${esc(v.cause || '')}</textarea>
      <div class="grid g2" style="margin-top:10px"><div><label>Verantwortlich für die Bearbeitung</label><input id="iR" list="iPpl" maxlength="80" value="${esc(v.resp || '')}"><datalist id="iPpl">${activePeople().map(p => `<option value="${esc(pplLabel(p))}">`).join('')}</datalist></div>
        <div><label>Betrifft Kapitel / SOP</label><select id="iDoc"><option value="">–</option>${docs.map(d => `<option value="${esc(d.id)}" ${v.docId === d.id ? 'selected' : ''}>${esc(docName(d))}</option>`).join('')}</select></div>
        <div><label>AMK / Arzneimittelrisiko</label><select id="iAmk">${Object.entries(INC_AMK).map(([k, n]) => `<option value="${k}" ${(v.amk || '') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
        <div><label>AMK-Hinweis (z. B. Vorgangsnummer)</label><input id="iAn" maxlength="120" value="${esc(v.amkNote || '')}"></div></div>
      <label style="margin-top:10px">Rückmeldung / Antwort (bei Beschwerden)</label><textarea id="iRe" rows="2" maxlength="1000">${esc(v.reply || '')}</textarea></div>` : ''}`,
    [['Abbrechen', 'ghost', closeDlg], ['💾 Speichern', 'gold', () => incSave(id, pre)]], true);
  incKindHint();
  setTimeout(() => document.getElementById('iY')?.focus(), 60);
}
function incKindHint(){
  const k = document.getElementById('iK'); if (!k) return;
  const h = { fehler: 'Etwas ist schiefgelaufen und hat den Kunden erreicht.', beinahe: 'Fast wäre etwas passiert – wurde aber rechtzeitig bemerkt.', besch: 'Ein Kunde hat sich beschwert.', amk: 'Verdacht auf Qualitätsmangel, Fälschung oder Nebenwirkung – ggf. Meldung an die AMK (Arzneimittelkommission der Apotheker).', sonst: 'Alles andere, was für das Qualitätsmanagement wichtig ist.' }[k.value];
  document.getElementById('iKh').textContent = h || '';
}
function incSave(id, pre){
  const E = canEdit(), g = n => { const el = document.getElementById(n); return el ? el.value.trim() : null; };
  const desc = g('iY'), date = g('iD'); if (!desc) { flash('Bitte beschreiben, was passiert ist'); return document.getElementById('iY').focus(); }
  if (!date) return document.getElementById('iD').focus(); if (date > today()) return flash('Das Datum liegt in der Zukunft');
  const val = { kind: g('iK'), date, area: g('iA'), desc, immediate: g('iI'), sev: g('iS') };
  const by = g('iW'); if (by !== null) val.by = by;
  if (!E && pre && pre.docId) val.docId = pre.docId;   // aus einer Anleitung gemeldet: Bezug zum Kapitel bleibt erhalten
  if (E) Object.assign(val, { cause: g('iC'), resp: g('iR'), docId: g('iDoc'), amk: g('iAmk'), amkNote: g('iAn'), reply: g('iRe') });
  if (!INC_KIND[val.kind]) return;
  if (by) lsSet('incBy', by); else if (by === '') lsSet('incBy', null);
  closeDlg(); let nno = '', nid = id;
  mutate(d => {
    if (id) {
      const y = d.incidents.find(z => z.id === id); if (!y) return false;
      Object.assign(y, val, { updatedAt: Date.now(), updatedBy: whoAmI() }); if (y.status === 'neu' && (y.cause || y.resp)) y.status = 'bearb';
      logAdd(d, 'Meldung geändert: ' + y.no);
    } else {
      const yr = date.slice(0, 4); let mx = 0; d.incidents.forEach(z => { const m = String(z.no).match(/^V-(\d{4})-(\d+)$/); if (m && m[1] === yr) mx = Math.max(mx, +m[2]); });
      nno = 'V-' + yr + '-' + String(mx + 1).padStart(3, '0'); nid = uid('v');
      d.incidents.push({ id: nid, no: nno, ...val, status: 'neu', createdAt: Date.now(), createdBy: whoAmI(), pc: PC, ...(pre && pre.form ? { form: pre.form } : {}) });
      logAdd(d, 'Meldung angelegt: ' + nno + ' (' + INC_KIND[val.kind] + ')');
    }
  }).then(() => { if (!lastSaveOk) return; if (!id) { flash('✓ ' + nno + ' gespeichert. Danke für die Meldung!'); if (view !== 'inc') { view = 'inc'; incFilter = 'offen'; render(); } setTimeout(() => { const el = document.getElementById('inc_' + nid); if (el) el.scrollIntoView({ block: 'center' }); }, 80); } else flash('✓ Gespeichert'); });
}
function incMeasure(id){
  const x = incById(id); if (!x || !canEdit()) return;
  msDlg('', { src: INC_MS[x.kind] || 'sonst', why: x.no + ' (' + INC_KIND[x.kind] + '): ' + incTitle(x) + (x.cause ? ' – Ursache: ' + x.cause.slice(0, 200) : ''), who: x.resp || '', inc: id });
}
function incCloseDlg(id){
  const x = incById(id); if (!x || !canRelease()) return; const ms = incMeasures(x), open = ms.filter(m => m.status === 'offen');
  if (x.amk === 'noetig') return alertBox('AMK-Meldung noch offen', 'Bei dieser Meldung ist eine <b>Meldung an die AMK</b> nötig. Bitte zuerst melden und dann unter „✏️ Bearbeiten“ bei <b>AMK</b> auf „AMK-Meldung erfolgt“ stellen. Danach kann abgeschlossen werden.');
  dialog('✅ ' + x.no + ' abschließen', `<p style="margin-top:0"><b>${esc(incTitle(x))}</b></p>
    ${!x.cause ? '<div class="hint small">Es ist noch keine <b>Ursache</b> eingetragen. Bitte unter „✏️ Bearbeiten“ ergänzen – das ist der wichtigste Teil.</div>' : ''}
    ${open.length ? `<div class="warn small">Noch <b>${open.length}</b> offene Maßnahme(n): ${esc(open.map(m => m.title).join('; '))}.<br>Sie können trotzdem abschließen – die Maßnahmen bleiben unter 🛠️ Maßnahmen offen.</div>` : ms.length ? '<div class="okbox small">✓ Alle Maßnahmen sind erledigt.</div>' : '<div class="small muted">Es wurde keine Maßnahme angelegt.</div>'}
    <label style="margin-top:10px">Ergebnis / Abschluss * <span class="small muted">(z. B. „Ursache behoben, Team informiert, SOP angepasst“)</span></label><textarea id="icN" rows="3" maxlength="1000"></textarea>`,
    [['Abbrechen', 'ghost', closeDlg], ['✅ Abschließen', 'green', () => {
      const n = document.getElementById('icN').value.trim(); if (!n) return document.getElementById('icN').focus(); closeDlg(); const by = whoAmI();
      mutate(d => { const y = d.incidents.find(z => z.id === id); if (!y || y.status === 'zu') return false; y.status = 'zu'; y.closedAt = Date.now(); y.closedBy = by; y.closeNote = n; logAdd(d, 'Meldung abgeschlossen: ' + y.no); });
    }]]);
  setTimeout(() => document.getElementById('icN')?.focus(), 50);
}
function incReopen(id){ if (!canRelease()) return; mutate(d => { const y = d.incidents.find(z => z.id === id); if (!y || y.status !== 'zu') return false; y.status = 'bearb'; delete y.closedAt; delete y.closedBy; delete y.closeNote; logAdd(d, 'Meldung wieder geöffnet: ' + y.no); }); }
function incDel(id){
  const x = incById(id); if (!x || !lead()) return;
  dialog('🗑️ Meldung löschen?', `<p style="margin-top:0">${esc(x.no)} „${esc(incTitle(x))}“ wird gelöscht. Nur für versehentliche Einträge – Meldungen sind ein Nachweis und sollten erhalten bleiben. Verknüpfte Maßnahmen bleiben bestehen.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { d.incidents = d.incidents.filter(z => z.id !== id); logAdd(d, 'Meldung gelöscht: ' + x.no); }); }]]);
}

/* ---------- PDF ---------- */
function incPdf(id){
  const x = incById(id); if (!x) return; const ms = incMeasures(x), doc = x.docId && byId(x.docId);
  const body = `${S2_PCSS}<section class="doc first"><h1 class="dt">${esc(INC_KIND[x.kind] || 'Meldung')} – Protokoll ${esc(x.no)}</h1>
    ${metaTable([['Apotheke', apoName()], ['Nummer', x.no], ['Art', INC_KIND[x.kind] || ''], ['Datum', fmtDate(x.date)], ['Bereich', x.area || '–'], ['Schweregrad', INC_SEV[x.sev] || '–'], ['Gemeldet von', x.by || 'anonym'], ['Status', INC_ST[x.status] + (x.closedAt ? ' am ' + fmtTs(x.closedAt) + (x.closedBy ? ' (' + x.closedBy + ')' : '') : '')],
      ...(doc ? [['Betrifft', docName(doc)]] : []), ...(x.amk ? [['AMK', INC_AMK[x.amk] + (x.amkNote ? ' – ' + x.amkNote : '')]] : []), ...(x.resp ? [['Verantwortlich', x.resp]] : [])])}
    <div class="body"><h2>Was ist passiert?</h2><p>${nl2br(x.desc)}</p><h2>Sofortmaßnahme</h2><p>${x.immediate ? nl2br(x.immediate) : '–'}</p><h2>Ursache</h2><p>${x.cause ? nl2br(x.cause) : '<span class="s2line"></span>'}</p>
    ${x.reply ? `<h2>Rückmeldung / Antwort</h2><p>${nl2br(x.reply)}</p>` : ''}
    <h2>Maßnahmen</h2>${ms.length ? `<table class="s2"><thead><tr><th>Maßnahme</th><th>Verantwortlich</th><th>Frist</th><th>Stand</th></tr></thead><tbody>${ms.map(m => `<tr><td>${esc(m.title)}</td><td>${esc(m.who || '')}</td><td>${fmtDate(m.due)}</td><td>${esc(MS_ST[m.status] || '')}${m.effAt ? ' (' + fmtTs(m.effAt) + ')' : ''}</td></tr>`).join('')}</tbody></table>` : '<p>–</p>'}
    ${x.closeNote ? `<h2>Abschluss</h2><p>${nl2br(x.closeNote)}</p>` : ''}
    <div class="sigrow"><div>Datum, Unterschrift Melder/in</div><div>Datum, Unterschrift Apothekenleitung</div></div></div></section>`;
  pdfHint(() => doPrint(fileSafe('Meldung ' + x.no), body));
}
function incYearPdf(year){
  const s = incStats(year), list = [...s.l].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const body = `${S2_PCSS}${AUD_PCSS}<section class="doc first land"><h1 class="dt">Auswertung Fehler, Beinahe-Fehler und Beschwerden ${esc(year)}</h1>
    ${metaTable([['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())], ['Meldungen', s.l.length + ' (' + Object.entries(INC_KIND).map(([k, n]) => s.n(k) + ' × ' + n).join(', ') + ')'], ['Offen / abgeschlossen', s.open + ' / ' + (s.l.length - s.open) + (s.nCl ? ' – durchschnittliche Bearbeitungsdauer ' + s.avg + ' Tage' : '')],
      ['Nach Bereich', s.by.map(([a, c]) => a + ' (' + c + ')').join(', ') || '–']])}
    <div class="body"><table class="s2"><thead><tr><th>Nr.</th><th>Datum</th><th>Art</th><th>Bereich</th><th>Sachverhalt</th><th>Ursache</th><th>Maßnahmen</th><th>Stand</th></tr></thead><tbody>
    ${list.map(x => `<tr><td class="nw">${esc(x.no)}</td><td class="nw">${fmtDate(x.date)}</td><td>${esc(INC_KIND[x.kind] || '')}</td><td>${esc(x.area || '')}</td><td>${esc(x.desc)}</td><td>${esc(x.cause || '')}</td><td>${esc(incMeasures(x).map(m => m.title + ' (' + (MS_ST[m.status] || '') + ')').join('; '))}</td><td class="nw">${esc(INC_ST[x.status])}${x.closedAt ? '<br>' + fmtTs(x.closedAt) : ''}</td></tr>`).join('')}</tbody></table></div></section>`;
  pdfHint(() => doPrint(fileSafe('Auswertung Meldungen ' + year), body));
}
/* Nachweis für das Amtsapotheker-Paket (ohne Namen der Meldenden) */
function incSection(){
  const yrs = incYears(); let html = '<h2>Übersicht je Jahr</h2>' + htmlTable(['Jahr', ...Object.values(INC_KIND), 'offen'], yrs.map(y => { const s = incStats(y); return [y, ...Object.keys(INC_KIND).map(k => String(s.n(k))), String(s.open)]; }));
  for (const y of yrs) { const l = incStats(y).l.sort((a, b) => String(a.date).localeCompare(String(b.date))); if (!l.length) continue;
    html += '<h2>' + esc(y) + '</h2>' + htmlTable(['Nr.', 'Datum', 'Art', 'Bereich', 'Sachverhalt', 'Ursache', 'Maßnahmen', 'Stand'], l.map(x => [x.no, fmtDate(x.date), INC_KIND[x.kind] || '', x.area || '', x.desc, x.cause || '', incMeasures(x).map(m => m.title + ' (' + (MS_ST[m.status] || '') + ')').join('; '), INC_ST[x.status] + (x.closedAt ? ' ' + fmtTs(x.closedAt) : '')])); }
  return { title: 'Nachweis Fehler, Beinahe-Fehler und Beschwerden', meta: [['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())]], html };
}
