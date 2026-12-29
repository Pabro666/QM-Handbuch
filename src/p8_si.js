/* ============================================================
   SELBSTINSPEKTION (§ 2a ApBetrO), MASSNAHMEN, ANLEITUNG + HILFE, ÜBERSICHT
   ============================================================ */
const SI_ANS = [['ja', '✓ Ja', 'y'], ['teil', '◐ Teilweise', 't'], ['nein', '✗ Nein', 'n'], ['na', '– Entfällt', 'x']];
const SI_ANS_T = { ja: 'Ja', teil: 'Teilweise', nein: 'Nein', na: 'Entfällt' };
const MS_SRC = { si: 'Selbstinspektion', audit: 'Internes Audit', fehler: 'Fehler / Beinahe-Fehler', besch: 'Kundenbeschwerde', amt: 'Begehung / Behörde', ring: 'Ringversuch', schul: 'Schulung / Unterweisung', sonst: 'Sonstiges' };
const MS_ST = { offen: 'offen', erledigt: 'erledigt – Wirksamkeit prüfen', wirksam: 'abgeschlossen (wirksam)' };
let siArea = '', siRunView = '', msFilter = 'offen', tocFilter = lsGet('tocFilter') || 'alle';

function siMonths(){ const n = parseInt(S().siMonths, 10); return n > 0 && n <= 36 ? n : 12; }
function siCustom(){ const c = S().siCustom; return c && typeof c === 'object' ? { areas: Array.isArray(c.areas) ? c.areas : [], items: Array.isArray(c.items) ? c.items : [], off: Array.isArray(c.off) ? c.off : [] } : { areas: [], items: [], off: [] }; }
/* Fragenkatalog = Vorlage im Programm + eigene Bereiche/Fragen − ausgeblendete Fragen */
function siCatalog(withOff){
  const c = siCustom(), base = (typeof SI_TEMPLATE !== 'undefined' && Array.isArray(SI_TEMPLATE) ? SI_TEMPLATE : []);
  const areas = [...base, ...c.areas.map(a => ({ id: a.id, title: a.title, own: 1, items: [] }))].map(a => ({ id: a.id, title: a.title, own: a.own, items: [...(a.items || []), ...c.items.filter(i => i.area === a.id).map(i => ({ ...i, own: 1 }))] }));
  return areas.map(a => ({ ...a, items: a.items.filter(i => withOff || !c.off.includes(i.id)) })).filter(a => withOff || a.items.length);
}
function siOpenRun(){ return data.siRuns.find(r => !r.closedAt && !r.dropped); }
function siRuns(){ return data.siRuns.filter(r => !r.dropped).sort((a, b) => String(b.start).localeCompare(String(a.start))); }
function siLastClosed(){ return siRuns().find(r => r.closedAt); }
function siNextDue(){ const l = siLastClosed(); return l ? (l.nextDue || addMonths(l.start, siMonths())) : ''; }
function siState(){ if (siOpenRun()) return 'run'; const n = siNextDue(); if (!n) return 'never'; if (n < today()) return 'over'; if (n <= addMonths(today(), 1)) return 'soon'; return 'ok'; }
function siStats(run, areaId){
  const s = { total: 0, done: 0, ja: 0, teil: 0, nein: 0, na: 0 };
  run.areas.filter(a => !areaId || a.id === areaId).forEach(a => a.items.forEach(i => { s.total++; const v = run.ans[i.id] && run.ans[i.id].a; if (v) { s.done++; s[v]++; } }));
  const app = s.ja + s.teil + s.nein;
  s.pct = s.total ? Math.round(s.done / s.total * 100) : 0;
  s.score = app ? Math.round((s.ja + s.teil * 0.5) / app * 100) : 0;
  return s;
}
function siBar(p, cls){ return `<span class="sibar ${cls || ''}"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></span>`; }

/* ---------- Ansicht ---------- */
function renderSI(){
  const run = siRunView ? data.siRuns.find(r => r.id === siRunView) : siOpenRun();
  if (siRunView && !run) siRunView = '';
  app().innerHTML = run ? siRunHtml(run) : siHomeHtml();
}
function siHomeHtml(){
  const st = siState(), runs = siRuns(), nd = siNextDue(), L = lead();
  return `<div class="card"><div class="row"><h2 style="margin:0;flex:1">🔍 Selbstinspektion ${helpBtn('si')}</h2>
      ${L ? '<button class="btn ghost small" onclick="siCatalogDlg()">✏️ Fragen anpassen</button>' : ''}<button class="btn gold" onclick="siStartDlg()">▶️ Neue Selbstinspektion beginnen</button></div>
    ${prfInfo('si')}
    <p class="muted" style="margin-bottom:6px">Die Apotheke muss sich regelmäßig selbst überprüfen (§ 2a ApBetrO) – üblich ist <b>mindestens einmal im Jahr</b> über alle Bereiche. Gehen Sie die Fragen Bereich für Bereich durch, klicken Sie <b>Ja / Teilweise / Nein / Entfällt</b> und legen Sie bei „Nein“ gleich eine <b>Maßnahme</b> an. Am Ende erzeugt das Programm das <b>Protokoll als PDF</b>.</p>
    ${st === 'never' ? '<div class="hint">Es wurde noch keine Selbstinspektion mit dem Programm durchgeführt.</div>'
      : st === 'over' ? `<div class="warn">⏰ Die nächste Selbstinspektion war fällig am <b>${fmtDate(nd)}</b>.</div>`
      : st === 'soon' ? `<div class="hint">Die nächste Selbstinspektion ist bald fällig: <b>${fmtDate(nd)}</b>.</div>`
      : `<div class="okbox">✓ Nächste Selbstinspektion fällig am <b>${fmtDate(nd)}</b>.</div>`}
    <div class="small muted">Fragenkatalog: ${siCatalog().length} Bereiche, ${siCatalog().reduce((n, a) => n + a.items.length, 0)} Fragen · Abstand: alle ${siMonths()} Monate${L ? ` <select id="siMon" style="width:auto;display:inline-block;margin-left:6px;padding:3px 6px" onchange="setS('siMonths', this.value)">${[6, 12, 24].map(m => `<option value="${m}" ${siMonths() === m ? 'selected' : ''}>alle ${m} Monate</option>`).join('')}</select>` : ''}</div></div>
    <div class="card"><h2>📋 Bisherige Selbstinspektionen</h2>${runs.length ? `<table class="lst"><thead><tr><th>Datum</th><th>Umfang</th><th>Durchgeführt von</th><th>Ergebnis</th><th></th></tr></thead><tbody>${runs.map(r => { const s = siStats(r); return `<tr><td class="nw"><b>${fmtDate(r.start)}</b>${r.closedAt ? '' : ' <span class="badge draft">läuft</span>'}</td><td class="small">${r.areas.length} Bereiche · ${s.total} Fragen</td><td class="small">${esc(r.closedBy || r.by || '')}</td>
        <td class="small">${siBar(s.score)} ${s.score} % erfüllt · <span style="color:var(--red)">${s.nein} × Nein</span></td>
        <td class="nw"><button class="btn ghost small" onclick="siOpen(${jsq(r.id)})">Öffnen</button><button class="btn ghost small" onclick="siPdf(${jsq(r.id)})">📄 Protokoll</button></td></tr>`; }).join('')}</tbody></table>` : '<p class="empty">Noch keine.</p>'}</div>`;
}
function siOpen(id){ const r = data.siRuns.find(x => x.id === id); if (!r) return; siRunView = r.closedAt ? id : ''; siArea = ''; render(); window.scrollTo(0, 0); }
function siBack(){ siRunView = ''; siArea = ''; const r = siOpenRun(); if (r) { /* laufende bleibt offen */ } render(); }
function siRunHtml(run){
  const closed = !!run.closedAt, all = siStats(run);
  if (!run.areas.some(a => a.id === siArea)) siArea = (run.areas.find(a => siStats(run, a.id).done < a.items.length) || run.areas[0] || {}).id || '';
  const area = run.areas.find(a => a.id === siArea), ai = run.areas.indexOf(area);
  const nav = run.areas.map((a, i) => { const s = siStats(run, a.id); return `<button class="it ${a.id === siArea ? 'active' : ''}" onclick="siArea=${jsq(a.id)};render();window.scrollTo(0,0)"><span class="no">${i + 1}</span><span class="t">${esc(a.title)}${s.nein ? ` <span class="badge red">${s.nein} ✗</span>` : ''}<span class="sinav">${siBar(s.pct, s.pct === 100 ? 'full' : '')} ${s.done}/${s.total}</span></span></button>`; }).join('');
  return `<div class="card"><div class="row"><div style="flex:1;min-width:260px"><h2 style="margin:0">🔍 Selbstinspektion vom ${fmtDate(run.start)} ${closed ? '<span class="badge green">abgeschlossen</span>' : '<span class="badge draft">läuft</span>'} ${helpBtn('si')}</h2>
      <div class="meta" style="margin:6px 0 0"><span>Bearbeitet: <b>${all.done} von ${all.total}</b> Fragen (${all.pct} %)</span><span>Erfüllt: <b>${all.score} %</b></span><span style="color:var(--red)">Nein: <b>${all.nein}</b></span><span>Teilweise: <b>${all.teil}</b></span>${closed ? `<span>Abgeschlossen ${fmtTs(run.closedAt)} von <b>${esc(run.closedBy || '')}</b></span>` : ''}</div>
      <div style="margin-top:8px">${siBar(all.pct, 'big')}</div></div>
      <div class="row"><button class="btn ghost" onclick="siPdf(${jsq(run.id)})">📄 Protokoll (PDF)</button>${!closed ? `<button class="btn green" onclick="siCloseDlg(${jsq(run.id)})">✅ Abschließen …</button>${lead() ? `<button class="btn danger small" onclick="siDrop(${jsq(run.id)})">🗑️ Verwerfen</button>` : ''}` : ''}<button class="btn ghost" onclick="siBack()">↩ Übersicht</button></div></div></div>
    <div class="hb"><aside class="card toc sitoc"><div class="small muted" style="margin:0 0 6px">Bereiche</div>${nav}</aside>
    <section>${area ? `<div class="card"><h2>${ai + 1}. ${esc(area.title)}</h2>
      ${area.items.map((it, k) => siItemHtml(run, it, ai + 1 + '.' + (k + 1), closed)).join('')}
      <div class="row" style="margin-top:14px">${ai > 0 ? `<button class="btn ghost" onclick="siArea=${jsq(run.areas[ai - 1].id)};render();window.scrollTo(0,0)">← ${esc(run.areas[ai - 1].title)}</button>` : ''}<span style="flex:1"></span>${ai < run.areas.length - 1 ? `<button class="btn gold" onclick="siArea=${jsq(run.areas[ai + 1].id)};render();window.scrollTo(0,0)">${esc(run.areas[ai + 1].title)} →</button>` : (!closed ? `<button class="btn green" onclick="siCloseDlg(${jsq(run.id)})">✅ Selbstinspektion abschließen …</button>` : '')}</div></div>` : '<div class="card"><p class="empty">Keine Fragen.</p></div>'}</section></div>`;
}
function siItemHtml(run, it, n, closed){
  const a = run.ans[it.id] || {}, v = a.a || '', key = run.id + '_' + it.id;
  const ms = data.measures.filter(m => m.run === run.id && m.item === it.id);
  return `<div class="siq ${v ? 'a-' + v : ''}" data-item="${esc(it.id)}"><div class="sin">${esc(n)}</div><div class="sib">
    <div class="sit">${esc(it.q)}${it.own ? ' <span class="badge grey">eigene Frage</span>' : ''}</div>
    <div class="small muted">${it.ref ? `<span class="badge">${esc(it.ref)}</span> ` : ''}${it.hint ? esc(it.hint) : ''}</div>
    <div class="sia">${SI_ANS.map(([k, t, c]) => `<button class="sib-${c} ${v === k ? 'on' : ''}" ${closed ? 'disabled' : ''} onclick="siAns(${jsq(run.id)}, ${jsq(it.id)}, '${k}')">${t}</button>`).join('')}
      ${a.by ? `<span class="small muted">${esc(a.by)} · ${fmtTs(a.at)}</span>` : ''}</div>
    ${closed ? (a.note ? `<div class="small"><b>Bemerkung:</b> ${esc(a.note)}</div>` : '') : `<input id="sin_${esc(key)}" class="sinote" value="${esc(a.note || '')}" maxlength="500" placeholder="Bemerkung / Nachweis (optional, keine Patientendaten)" onchange="siNote(${jsq(run.id)}, ${jsq(it.id)}, this.value)">`}
    ${ms.length ? `<div class="small" style="margin-top:6px">${ms.map(m => `🛠️ <a href="#" onclick="msShow(${jsq(m.id)});return false">${esc(m.title)}</a> ${msBadge(m)}`).join('<br>')}</div>` : ''}
    ${(v === 'nein' || v === 'teil') && !closed ? `<button class="btn ghost small" style="margin-top:6px" onclick="msDlg('', {src:'si', run:${jsq(run.id)}, item:${jsq(it.id)}, q:${jsq(it.q)}})">🛠️ Maßnahme anlegen</button>` : ''}
  </div></div>`;
}
function siAns(runId, itemId, v){
  if (!canEdit()) return;
  mutate(d => { const r = d.siRuns.find(x => x.id === runId); if (!r || r.closedAt) return false; const o = r.ans[itemId] || {};
    if (o.a === v) { delete o.a; delete o.at; delete o.by; } else Object.assign(o, { a: v, at: Date.now(), by: whoAmI() });
    if (!o.a && !o.note) delete r.ans[itemId]; else r.ans[itemId] = o; });
}
function siNote(runId, itemId, t){
  if (!canEdit()) return;
  mutate(d => { const r = d.siRuns.find(x => x.id === runId); if (!r || r.closedAt) return false; const o = r.ans[itemId] || {}; o.note = String(t).trim().slice(0, 500); if (!o.note) delete o.note; if (!o.a && !o.note) delete r.ans[itemId]; else r.ans[itemId] = o; }, true);
}
function siStartDlg(){
  if (!canEdit()) return;
  if (siOpenRun()) { siRunView = ''; render(); return flash('Es läuft bereits eine Selbstinspektion – hier geht es weiter.'); }
  const cat = siCatalog();
  if (!cat.length) return alertBox('Keine Fragen', 'Der Fragenkatalog ist leer.');
  dialog('▶️ Neue Selbstinspektion', `<div class="grid g2"><div><label>Datum</label><input id="siD" type="date" value="${today()}"></div><div><label>Durchgeführt von *</label><input id="siBy" value="${esc(relByDefault())}" placeholder="Name(n)"></div></div>
    <label style="margin-top:12px">Welche Bereiche sollen geprüft werden?</label>
    <p class="small muted" style="margin:0 0 6px">Bereiche, die es in Ihrer Apotheke nicht gibt (z. B. Heimversorgung, Versand), einfach abhaken. Sie können die Selbstinspektion auch über mehrere Tage verteilen – alles wird sofort gespeichert.</p>
    <div class="sichk">${cat.map(a => `<label class="chk"><input type="checkbox" class="siA" value="${esc(a.id)}" checked> ${esc(a.title)} <span class="small muted">(${a.items.length})</span></label>`).join('')}</div>
    <div class="row small" style="margin-top:6px"><a href="#" onclick="document.querySelectorAll('.siA').forEach(c=>c.checked=true);return false">alle</a><a href="#" onclick="document.querySelectorAll('.siA').forEach(c=>c.checked=false);return false">keine</a></div>`,
    [['Abbrechen', 'ghost', closeDlg], ['Beginnen', 'gold', () => {
      const by = document.getElementById('siBy').value.trim(), dt = document.getElementById('siD').value || today();
      const sel = [...document.querySelectorAll('.siA:checked')].map(c => c.value);
      if (!by) return document.getElementById('siBy').focus();
      if (!sel.length) return flash('Bitte mindestens einen Bereich wählen');
      lsSet('lastBy', by); closeDlg();
      const id = uid('si'), areas = cat.filter(a => sel.includes(a.id)).map(a => ({ id: a.id, title: a.title, items: a.items.map(i => ({ id: i.id, q: i.q, ref: i.ref || '', hint: i.hint || '', ...(i.own ? { own: 1 } : {}) })) }));
      mutate(d => { if (d.siRuns.some(r => !r.closedAt && !r.dropped)) return false; d.siRuns.push({ id, start: dt, by, areas, ans: {}, createdAt: Date.now() }); logAdd(d, 'Selbstinspektion begonnen (' + areas.length + ' Bereiche)'); })
        .then(() => { siRunView = ''; siArea = ''; render(); window.scrollTo(0, 0); });
    }]], true);
}
function siCloseDlg(runId){
  const r = data.siRuns.find(x => x.id === runId); if (!r) return; const s = siStats(r);
  const nm = data.measures.filter(m => m.run === r.id).length;
  dialog('✅ Selbstinspektion abschließen', `${s.done < s.total ? `<div class="hint" style="margin-top:0">Noch <b>${s.total - s.done}</b> von ${s.total} Fragen sind nicht beantwortet. Sie erscheinen im Protokoll als „nicht geprüft“.</div>` : '<div class="okbox" style="margin-top:0">✓ Alle Fragen sind beantwortet.</div>'}
    ${s.nein + s.teil > nm ? `<div class="hint">${s.nein + s.teil} Fragen mit „Nein“ oder „Teilweise“, aber erst ${nm} Maßnahme(n) angelegt. Zu jeder Abweichung sollte eine Maßnahme festgelegt werden.</div>` : ''}
    <div class="grid g2"><div><label>Abgeschlossen von *</label><input id="scBy" value="${esc(relByDefault())}"></div><div><label>Nächste Selbstinspektion</label><input id="scDue" type="date" value="${addMonths(r.start, siMonths())}"></div></div>
    <label style="margin-top:10px">Beteiligte (Namen/Kürzel, optional)</label><input id="scWho" maxlength="300" value="${esc(r.by || '')}">
    <label style="margin-top:10px">Gesamtbewertung / Fazit (optional)</label><textarea id="scSum" rows="3" maxlength="2000" placeholder="z. B. Insgesamt guter Stand; Schwerpunkt Kühlkette nacharbeiten."></textarea>`,
    [['Abbrechen', 'ghost', closeDlg], ['✅ Abschließen', 'green', () => {
      const by = document.getElementById('scBy').value.trim(); if (!by) return document.getElementById('scBy').focus();
      const due = document.getElementById('scDue').value, who = document.getElementById('scWho').value.trim(), sum = document.getElementById('scSum').value.trim();
      lsSet('lastBy', by); closeDlg();
      mutate(d => { const y = d.siRuns.find(x => x.id === runId); if (!y || y.closedAt) return false; Object.assign(y, { closedAt: Date.now(), closedBy: by, nextDue: due, team: who, summary: sum }); logAdd(d, 'Selbstinspektion vom ' + fmtDate(y.start) + ' abgeschlossen'); })
        .then(() => { if (lastSaveOk) { siRunView = runId; render(); flash('✓ Abgeschlossen – das Protokoll können Sie jetzt als PDF speichern'); } });
    }]], true);
}
function siDrop(runId){
  dialog('🗑️ Selbstinspektion verwerfen?', '<p style="margin-top:0">Die laufende Selbstinspektion wird verworfen (z. B. versehentlich begonnen). Sie bleibt in der Datei als „verworfen“ vermerkt, erscheint aber nicht mehr.</p>',
    [['Abbrechen', 'ghost', closeDlg], ['Verwerfen', 'danger', () => { closeDlg(); mutate(d => { const y = d.siRuns.find(x => x.id === runId); if (!y || y.closedAt) return false; y.dropped = Date.now(); logAdd(d, 'Selbstinspektion vom ' + fmtDate(y.start) + ' verworfen'); }); }]]);
}
/* Fragenkatalog anpassen (Leitung): eigene Fragen und Bereiche, Fragen ausblenden */
function siCatalogDlg(){
  if (!lead()) return;
  const cat = siCatalog(true), c = siCustom();
  dialog('✏️ Fragenkatalog anpassen', `<p class="small muted" style="margin-top:0">Haken entfernen = Frage wird bei künftigen Selbstinspektionen nicht mehr gestellt. Eigene Fragen können Sie unten ergänzen. Bereits begonnene Selbstinspektionen ändern sich nicht.</p>
    ${cat.map(a => `<details class="sicat"><summary><b>${esc(a.title)}</b> <span class="small muted">(${a.items.filter(i => !c.off.includes(i.id)).length}/${a.items.length})</span>${a.own ? ' <span class="badge grey">eigener Bereich</span>' : ''}</summary>
      ${a.items.map(i => `<label class="chk small"><input type="checkbox" class="siOn" value="${esc(i.id)}" ${c.off.includes(i.id) ? '' : 'checked'}> <span>${esc(i.q)}${i.ref ? ' <span class="badge">' + esc(i.ref) + '</span>' : ''}${i.own ? ` <a href="#" onclick="siDelOwn(${jsq(i.id)});return false" title="eigene Frage löschen">🗑️</a>` : ''}</span></label>`).join('')}</details>`).join('')}
    <div class="card" style="margin:14px 0 0;background:#f6f9f6"><b>➕ Eigene Frage</b><div class="grid g2" style="margin-top:6px"><div><label>Bereich</label><select id="scA">${cat.map(a => `<option value="${esc(a.id)}">${esc(a.title)}</option>`).join('')}<option value="__new">➕ Neuer Bereich …</option></select></div><div><label>Neuer Bereich (nur wenn gewählt)</label><input id="scAn" maxlength="80"></div></div>
      <label style="margin-top:6px">Frage</label><input id="scQ" maxlength="300" placeholder="Ist … ?"><div class="grid g2" style="margin-top:6px"><div><label>Rechtsgrundlage (optional)</label><input id="scR" maxlength="60" placeholder="z. B. § 4 ApBetrO"></div><div><label>Hinweis (optional)</label><input id="scH" maxlength="200"></div></div>
      <p style="margin-bottom:0"><button class="btn gold small" onclick="siAddOwn()">➕ Frage hinzufügen</button></p></div>`,
    [['Schließen', 'ghost', closeDlg], ['💾 Auswahl speichern', 'gold', () => {
      const off = [...document.querySelectorAll('.siOn')].filter(x => !x.checked).map(x => x.value);
      closeDlg(); mutate(d => { const cc = siCustomOf(d); cc.off = off; d.settings.siCustom = cc; }).then(() => flash('✓ Fragenkatalog gespeichert'));
    }]], true);
}
function siCustomOf(d){ const c = d.settings.siCustom; return c && typeof c === 'object' ? { areas: Array.isArray(c.areas) ? c.areas : [], items: Array.isArray(c.items) ? c.items : [], off: Array.isArray(c.off) ? c.off : [] } : { areas: [], items: [], off: [] }; }
function siAddOwn(){
  let a = document.getElementById('scA').value; const an = document.getElementById('scAn').value.trim(), q = document.getElementById('scQ').value.trim();
  if (!q) return document.getElementById('scQ').focus();
  if (a === '__new' && !an) return document.getElementById('scAn').focus();
  const ref = document.getElementById('scR').value.trim(), hint = document.getElementById('scH').value.trim();
  const off = [...document.querySelectorAll('.siOn')].filter(x => !x.checked).map(x => x.value);
  mutate(d => { const c = siCustomOf(d); c.off = off; if (a === '__new') { a = uid('ar'); c.areas.push({ id: a, title: an }); } c.items.push({ id: uid('q'), area: a, q, ref, hint }); d.settings.siCustom = c; }, true).then(() => { siCatalogDlg(); flash('✓ Frage hinzugefügt'); });
}
function siDelOwn(id){
  mutate(d => { const c = siCustomOf(d); c.items = c.items.filter(i => i.id !== id); c.areas = c.areas.filter(a => c.items.some(i => i.area === a.id)); d.settings.siCustom = c; }, true).then(() => siCatalogDlg());
}
/* Protokoll als PDF */
const SI_PCSS = `<style>.sip td.r{white-space:nowrap;font-weight:600}.sip td.r.nein{color:#b42318}.sip td.r.teil{color:#a15c07}.sip td.r.ja{color:#1f7a4d}.sip td.r.na,.sip td.r.np{color:#6b7280}
  .sip table{width:100%} .sip h2{margin-top:18px} .sum td{border:1px solid #c9d4cc;padding:4px 8px} .sig{display:flex;gap:30px;margin-top:40px}.sig div{flex:1;border-top:1px solid #333;padding-top:4px;font-size:9pt;color:#555}</style>`;
function siPdf(runId){
  const r = data.siRuns.find(x => x.id === runId); if (!r) return; const s = siStats(r);
  const ms = data.measures.filter(m => m.run === r.id);
  const body = `${SI_PCSS}<section class="doc first sip"><h1 class="dt">Protokoll Selbstinspektion</h1>
    <table class="meta"><tr><td>Apotheke</td><td>${esc(apoName())}</td></tr><tr><td>Datum der Selbstinspektion</td><td>${fmtDate(r.start)}</td></tr><tr><td>Durchgeführt von</td><td>${esc(r.team || r.by || '')}</td></tr>
      <tr><td>Status</td><td>${r.closedAt ? 'abgeschlossen am ' + fmtTs(r.closedAt) + ' von ' + esc(r.closedBy || '') : 'noch nicht abgeschlossen (Zwischenstand ' + fmtTsT(Date.now()) + ')'}</td></tr>
      <tr><td>Ergebnis</td><td>${s.done} von ${s.total} Fragen bearbeitet · ${s.ja} × Ja, ${s.teil} × Teilweise, ${s.nein} × Nein, ${s.na} × Entfällt · Erfüllungsgrad ${s.score} %</td></tr>
      ${r.nextDue ? `<tr><td>Nächste Selbstinspektion</td><td>${fmtDate(r.nextDue)}</td></tr>` : ''}<tr><td>Grundlage</td><td>§ 2a Apothekenbetriebsordnung</td></tr></table>
    ${r.summary ? `<h2>Gesamtbewertung</h2><p>${esc(r.summary)}</p>` : ''}
    <div class="body">${r.areas.map((a, ai) => { const t = siStats(r, a.id); return `<h2>${ai + 1}. ${esc(a.title)} <span style="font-size:9pt;color:#6b7280;font-weight:400">(${t.done}/${t.total} bearbeitet)</span></h2>
      <table><thead><tr><th style="width:7%">Nr.</th><th>Frage</th><th style="width:13%">Ergebnis</th><th style="width:28%">Bemerkung</th></tr></thead><tbody>${a.items.map((i, k) => { const x = r.ans[i.id] || {}; return `<tr><td>${ai + 1}.${k + 1}</td><td>${esc(i.q)}${i.ref ? `<br><span style="font-size:8.5pt;color:#6b7280">${esc(i.ref)}</span>` : ''}</td><td class="r ${x.a || 'np'}">${x.a ? SI_ANS_T[x.a] : 'nicht geprüft'}</td><td>${esc(x.note || '')}</td></tr>`; }).join('')}</tbody></table>`; }).join('')}
    <h2>Festgelegte Maßnahmen</h2>${ms.length ? `<table><thead><tr><th>Maßnahme</th><th>Verantwortlich</th><th>Frist</th><th>Stand</th></tr></thead><tbody>${ms.map(m => `<tr><td>${esc(m.title)}${m.why ? '<br><span style="font-size:9pt;color:#6b7280">' + esc(m.why) + '</span>' : ''}</td><td>${esc(m.who || '')}</td><td>${fmtDate(m.due)}</td><td>${esc(MS_ST[m.status] || '')}${m.doneAt ? ' (' + fmtTs(m.doneAt) + ')' : ''}</td></tr>`).join('')}</tbody></table>` : '<p><i>Keine Maßnahmen angelegt.</i></p>'}</div>
    <div class="sig"><div>Datum, Unterschrift Durchführende/r</div><div>Datum, Unterschrift Apothekenleitung</div></div></section>`;
  pdfHint(() => doPrint(fileSafe('Selbstinspektion ' + r.start), body));
}

/* ---------- 🛠️ Maßnahmen (Korrektur- und Vorbeugemaßnahmen) ---------- */
function msOver(m){ return m.status === 'offen' && m.due && m.due < today(); }
function msBadge(m){ return m.status === 'wirksam' ? '<span class="badge green">abgeschlossen</span>' : m.status === 'erledigt' ? '<span class="badge">erledigt – Wirksamkeit prüfen</span>' : msOver(m) ? '<span class="badge red">überfällig</span>' : '<span class="badge draft">offen</span>'; }
function renderMass(){
  const all = [...data.measures].sort((a, b) => String(a.due || '9999').localeCompare(String(b.due || '9999')) || (a.created || 0) - (b.created || 0));
  const f = { offen: m => m.status === 'offen', erledigt: m => m.status === 'erledigt', wirksam: m => m.status === 'wirksam', alle: () => true }[msFilter] || (m => m.status === 'offen');
  const list = all.filter(f), cnt = k => all.filter({ offen: m => m.status === 'offen', erledigt: m => m.status === 'erledigt', wirksam: m => m.status === 'wirksam', alle: () => true }[k]).length;
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">🛠️ Maßnahmen ${helpBtn('mass')}</h2><button class="btn ghost small" onclick="msPdf()">📄 Liste als PDF</button><button class="btn gold" onclick="msDlg('')">➕ Neue Maßnahme</button></div>
    <p class="muted" style="margin-bottom:8px">Hier steht, was verbessert werden muss – aus der Selbstinspektion, aus Fehlern, Beschwerden oder einer Begehung. Jede Maßnahme hat <b>eine verantwortliche Person</b> und <b>eine Frist</b>. Ist sie erledigt, wird später geprüft, <b>ob sie gewirkt hat</b>.</p>
    <div class="ftabs">${[['offen', 'Offen'], ['erledigt', 'Wirksamkeit prüfen'], ['wirksam', 'Abgeschlossen'], ['alle', 'Alle']].map(([k, t]) => `<button class="${msFilter === k ? 'on' : ''}" onclick="msFilter='${k}';render()">${t} <span class="n">${cnt(k)}</span></button>`).join('')}</div></div>
    ${list.length ? list.map(m => `<div class="card ms ${msOver(m) ? 'over' : ''}" id="ms_${esc(m.id)}"><div class="row"><div style="flex:1;min-width:240px"><b style="font-size:17px">${esc(m.title)}</b> ${msBadge(m)}
        <div class="meta" style="margin:4px 0 0"><span>Anlass: <b>${esc(MS_SRC[m.src] || 'Sonstiges')}</b></span>${m.who ? `<span>Verantwortlich: <b>${esc(m.who)}</b></span>` : ''}${m.due ? `<span>Frist: <b ${msOver(m) ? 'style="color:var(--red)"' : ''}>${fmtDate(m.due)}</b></span>` : ''}<span>angelegt ${fmtTs(m.created)}${m.createdBy ? ' von ' + esc(m.createdBy) : ''}</span></div>
        ${m.why ? `<div class="small" style="margin-top:6px"><b>Anlass / Ursache:</b> ${esc(m.why)}</div>` : ''}${m.siQ ? `<div class="small muted">Frage der Selbstinspektion: ${esc(m.siQ)}</div>` : ''}${typeof incRefHtml === 'function' ? incRefHtml(m) : ''}
        ${m.doneAt ? `<div class="small" style="margin-top:4px">✓ Erledigt ${fmtTs(m.doneAt)} (${esc(m.doneBy || '')})${m.doneNote ? ': ' + esc(m.doneNote) : ''}</div>` : ''}
        ${m.effAt ? `<div class="small">✔ Wirksamkeit geprüft ${fmtTs(m.effAt)} (${esc(m.effBy || '')})${m.effNote ? ': ' + esc(m.effNote) : ''}</div>` : ''}</div>
      <div class="row">${m.status === 'offen' ? `<button class="btn green small" onclick="msDone(${jsq(m.id)})">✓ Erledigt …</button>` : m.status === 'erledigt' ? `<button class="btn green small" onclick="msEff(${jsq(m.id)})">✔ Hat gewirkt …</button><button class="btn ghost small" onclick="msReopen(${jsq(m.id)})">↩ Wieder offen</button>` : ''}
        <button class="btn ghost small" onclick="msDlg(${jsq(m.id)})">✏️</button>${lead() ? `<button class="btn danger small" onclick="msDel(${jsq(m.id)})">🗑️</button>` : ''}</div></div></div>`).join('')
      : `<div class="card"><p class="empty">${msFilter === 'offen' ? 'Keine offenen Maßnahmen. 👍' : 'Keine Einträge.'}</p></div>`}`;
}
function msShow(id){ const m = data.measures.find(x => x.id === id); if (!m) return; view = 'mass'; msFilter = m.status; render(); setTimeout(() => { const el = document.getElementById('ms_' + id); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flashy'); } }, 50); }
function msDlg(id, pre){
  if (!canEdit()) return;
  const m = id ? data.measures.find(x => x.id === id) : null; pre = pre || {};
  const v = m || { title: pre.title || '', src: pre.src || 'sonst', who: pre.who || '', due: addMonths(today(), 1), why: pre.why || (pre.q ? 'Selbstinspektion: ' + pre.q : '') };
  dialog(m ? '✏️ Maßnahme bearbeiten' : '🛠️ Neue Maßnahme', `<label>Was ist zu tun? *</label><input id="mT" maxlength="200" value="${esc(v.title)}" placeholder="z. B. Kühlschrank-Thermometer kalibrieren lassen">
    <div class="grid g2" style="margin-top:10px"><div><label>Anlass</label><select id="mS">${Object.entries(MS_SRC).map(([k, t]) => `<option value="${k}" ${v.src === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div><label>Frist</label><input id="mD" type="date" value="${esc(v.due || '')}"></div>
      <div><label>Verantwortlich</label><input id="mW" list="mPpl" value="${esc(v.who || '')}" maxlength="80" placeholder="Name oder Kürzel"><datalist id="mPpl">${activePeople().map(p => `<option value="${esc(p.name + (p.short ? ' (' + p.short + ')' : ''))}">`).join('')}</datalist></div></div>
    <label style="margin-top:10px">Anlass / Ursache (warum?)</label><textarea id="mY" rows="3" maxlength="1500">${esc(v.why || '')}</textarea>
    <p class="small muted" style="margin-bottom:0">🔒 Bitte <b>keine Patientennamen oder Gesundheitsdaten</b> eintragen – nur den Sachverhalt (z. B. „Verwechslung bei der Abgabe, Stärke 5 mg statt 10 mg“).</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['💾 Speichern', 'gold', () => {
      const t = document.getElementById('mT').value.trim(); if (!t) return document.getElementById('mT').focus();
      const val = { title: t, src: document.getElementById('mS').value, due: document.getElementById('mD').value, who: document.getElementById('mW').value.trim(), why: document.getElementById('mY').value.trim() };
      closeDlg();
      mutate(d => {
        if (m) { const y = d.measures.find(x => x.id === id); if (!y) return false; Object.assign(y, val, { updatedAt: Date.now() }); logAdd(d, 'Maßnahme geändert: ' + t); }
        else { d.measures.push({ id: uid('m'), ...val, status: 'offen', created: Date.now(), createdBy: whoAmI(), ...(pre.run ? { run: pre.run, item: pre.item, siQ: pre.q } : {}), ...(pre.audit ? { audit: pre.audit, ap: pre.ap, ad: pre.ad } : {}), ...(pre.inc ? { inc: pre.inc } : {}), ...(pre.mgmt ? { mgmt: pre.mgmt } : {}) }); logAdd(d, 'Maßnahme angelegt: ' + t); if (pre.inc) { const iv = (d.incidents || []).find(z => z.id === pre.inc); if (iv && iv.status === 'neu') iv.status = 'bearb'; } }
      }).then(() => { if (lastSaveOk) flash('✓ Maßnahme gespeichert'); });
    }]], true);
  setTimeout(() => document.getElementById('mT')?.focus(), 50);
}
function msDone(id){
  const m = data.measures.find(x => x.id === id); if (!m) return;
  dialog('✓ Maßnahme erledigt', `<p style="margin-top:0"><b>${esc(m.title)}</b></p><div class="grid g2"><div><label>Erledigt von *</label><input id="mdB" value="${esc(relByDefault())}"></div><div><label>Wirksamkeit prüfen am</label><input id="mdE" type="date" value="${addMonths(today(), 3)}"></div></div>
    <label style="margin-top:10px">Was wurde gemacht? (optional)</label><input id="mdN" maxlength="500">`,
    [['Abbrechen', 'ghost', closeDlg], ['✓ Erledigt', 'green', () => {
      const by = document.getElementById('mdB').value.trim(); if (!by) return document.getElementById('mdB').focus();
      const n = document.getElementById('mdN').value.trim(), e = document.getElementById('mdE').value; lsSet('lastBy', by); closeDlg();
      mutate(d => { const y = d.measures.find(x => x.id === id); if (!y) return false; Object.assign(y, { status: 'erledigt', doneAt: Date.now(), doneBy: by, doneNote: n, effDue: e }); logAdd(d, 'Maßnahme erledigt: ' + y.title); });
    }]]);
}
function msEff(id){
  const m = data.measures.find(x => x.id === id); if (!m) return;
  dialog('✔ Wirksamkeit geprüft', `<p style="margin-top:0"><b>${esc(m.title)}</b><br><span class="small muted">Hat die Maßnahme gewirkt? Ist der Fehler nicht wieder aufgetreten?</span></p><label>Geprüft von *</label><input id="meB" value="${esc(relByDefault())}">
    <label style="margin-top:10px">Ergebnis (optional)</label><input id="meN" maxlength="500" placeholder="z. B. seit 3 Monaten keine Abweichung mehr">`,
    [['Abbrechen', 'ghost', closeDlg], ['✔ Hat gewirkt – abschließen', 'green', () => {
      const by = document.getElementById('meB').value.trim(); if (!by) return document.getElementById('meB').focus();
      const n = document.getElementById('meN').value.trim(); lsSet('lastBy', by); closeDlg();
      mutate(d => { const y = d.measures.find(x => x.id === id); if (!y) return false; Object.assign(y, { status: 'wirksam', effAt: Date.now(), effBy: by, effNote: n }); logAdd(d, 'Maßnahme wirksam abgeschlossen: ' + y.title); });
    }]]);
}
function msReopen(id){ mutate(d => { const y = d.measures.find(x => x.id === id); if (!y) return false; y.status = 'offen'; delete y.doneAt; delete y.doneBy; delete y.doneNote; logAdd(d, 'Maßnahme wieder geöffnet: ' + y.title); }); }
function msDel(id){
  const m = data.measures.find(x => x.id === id); if (!m || !lead()) return;
  dialog('🗑️ Maßnahme löschen?', `<p style="margin-top:0">„${esc(m.title)}“ wird gelöscht. Nur für versehentlich angelegte Einträge – erledigte Maßnahmen besser als Nachweis behalten.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { d.measures = d.measures.filter(x => x.id !== id); logAdd(d, 'Maßnahme gelöscht: ' + m.title); }); }]]);
}
function msPdf(){
  const all = [...data.measures].sort((a, b) => ({ offen: 0, erledigt: 1, wirksam: 2 }[a.status] - { offen: 0, erledigt: 1, wirksam: 2 }[b.status]) || String(a.due || '').localeCompare(String(b.due || '')));
  pdfHint(() => doPrint(fileSafe('Maßnahmen ' + today()), `<section class="doc first"><h1 class="dt">Maßnahmenliste (Korrektur- und Vorbeugemaßnahmen)</h1><table class="meta"><tr><td>Apotheke</td><td>${esc(apoName())}</td></tr><tr><td>Stand</td><td>${fmtTsT(Date.now())}</td></tr><tr><td>Offen / Wirksamkeit prüfen / abgeschlossen</td><td>${all.filter(m => m.status === 'offen').length} / ${all.filter(m => m.status === 'erledigt').length} / ${all.filter(m => m.status === 'wirksam').length}</td></tr></table>
    <div class="body"><table style="width:100%"><thead><tr><th>Maßnahme</th><th>Anlass</th><th>Verantwortlich</th><th>Frist</th><th>Stand</th></tr></thead><tbody>${all.map(m => `<tr><td><b>${esc(m.title)}</b>${m.why ? '<br><span style="font-size:9pt">' + esc(m.why) + '</span>' : ''}</td><td>${esc(MS_SRC[m.src] || '')}</td><td>${esc(m.who || '')}</td><td>${fmtDate(m.due)}</td><td>${esc(MS_ST[m.status] || '')}${m.doneAt ? '<br>erledigt ' + fmtTs(m.doneAt) : ''}${m.effAt ? '<br>wirksam ' + fmtTs(m.effAt) : ''}</td></tr>`).join('')}</tbody></table></div></section>`));
}

/* ---------- Übersicht auf der Startseite + Zähler an den Reitern ---------- */
function tabBadge(k){
  if (k === 'mass') { const o = data.measures.filter(msOver).length, n = data.measures.filter(m => m.status === 'offen').length; return o ? ` <span class="count red" title="überfällige Maßnahmen">${o}</span>` : n ? ` <span class="count" title="offene Maßnahmen">${n}</span>` : ''; }
  if (k === 'si') { const s = siState(); return s === 'over' ? ' <span class="count red" title="Selbstinspektion fällig">!</span>' : s === 'run' ? ' <span class="count" title="Selbstinspektion läuft">…</span>' : ''; }
  if (k === 'reads' && typeof audState === 'function') { const s = audState(); return s === 'late' ? ' <span class="count red" title="Internes Audit: Frist überschritten">!</span>' : s === 'due' && canRelease() ? ' <span class="count" title="Internes Audit noch nicht begonnen">!</span>' : ''; }
  return typeof s2Badge === 'function' ? s2Badge(k) : '';
}
function dashHtml(){
  if (!canEdit()) return '';
  const st = siState(), run = siOpenRun(), nd = siNextDue();
  const mo = data.measures.filter(m => m.status === 'offen'), mov = mo.filter(msOver), me2 = data.measures.filter(m => m.status === 'erledigt');
  const rel = orderedDocs(visible).filter(x => x.v > 0), due = rel.filter(x => reviewState(x)), drafts = orderedDocs(visible).filter(x => x.draft || !x.v), rd = openReadCount();
  const tile = (ic, t, big, sub, cls, on) => `<button class="tile ${cls || ''}" onclick="${on}"><span class="ic">${ic}</span><span class="tt">${t}</span><span class="big">${big}</span><span class="sub">${sub}</span></button>`;
  return `<div class="tiles">
    ${tile('🔍', 'Selbstinspektion', run ? siStats(run).pct + ' %' : st === 'never' ? '–' : fmtDate(nd), run ? 'läuft – weitermachen' : st === 'never' ? 'noch keine durchgeführt' : st === 'over' ? 'überfällig!' : 'nächste fällig', st === 'over' || st === 'never' ? 'bad' : st === 'soon' || st === 'run' ? 'mid' : 'good', "setView('si')")}
    ${tile('🛠️', 'Maßnahmen', mo.length, mov.length ? mov.length + ' überfällig' : me2.length ? me2.length + ' × Wirksamkeit prüfen' : 'offen', mov.length ? 'bad' : mo.length || me2.length ? 'mid' : 'good', "msFilter='offen';setView('mass')")}
    ${(() => { const as = audState(), ar = audOpen()[0], ap = audPeriodOf(today()); return tile('📋', 'Interne Audits', ar ? audStats(ar).pct + ' %' : as === 'ok' ? '✓' : '–', ar ? 'läuft – ' + (audOpen().length > 1 ? audOpen().length + ' Audits' : esc(audTitle(ar).slice(0, 40))) : as === 'ok' ? 'Audit ' + esc(audPeriodLabel(ap)) + ' erledigt' : 'Audit ' + esc(audPeriodLabel(ap)) + ' noch offen', as === 'late' ? 'bad' : as === 'ok' ? 'good' : 'mid', "setView('reads')"); })()}
    ${typeof s2Tiles === 'function' ? s2Tiles(tile) : ''}
    ${typeof s3Tiles === 'function' ? s3Tiles(tile) : ''}
    ${s4Tiles(tile)}
    ${tile('✅', 'Lesebestätigungen', rd, rd ? 'noch offen (alle Mitarbeiter)' : 'alles gelesen', rd ? 'mid' : 'good', "setView('reads');setTimeout(()=>document.getElementById('lesebest')?.scrollIntoView(),50)")}
    ${tile('⏰', 'Überprüfung', due.length, due.length ? 'Kapitel fällig' : 'nichts fällig', due.some(x => reviewState(x) === 'over') ? 'bad' : due.length ? 'mid' : 'good', "tocFilter='review';lsSet('tocFilter','review');render()")}
    ${tile('✏️', 'Entwürfe', drafts.length, drafts.length ? 'warten auf Freigabe' : 'keine', drafts.length ? 'mid' : 'good', "tocFilter='draft';lsSet('tocFilter','draft');render()")}
  </div><div class="row" style="margin:-6px 0 14px">${canRelease() && drafts.length > 1 ? `<button class="btn green small" onclick="bulkReleaseDlg()">✅ Mehrere Entwürfe auf einmal freigeben …</button>` : ''}<button class="btn ghost small" id="dashImp" onclick="importDlg()">📥 QM-Paket / Kapitel hochladen</button><button class="btn ghost small" id="dashExp" onclick="pakExportDlg()">📦 Kapitel zur Überarbeitung herunterladen</button></div>`;
}
/* Inhaltsverzeichnis-Filter */
const TOC_F = { alle: ['Alle', () => true], draft: ['Entwürfe / neu', x => x.draft || !x.v], rel: ['Freigegeben', x => x.v > 0], review: ['Überprüfung fällig', x => !!reviewState(x)], ref: ['mit Rechtsgrundlage', x => !!x.ref] };
function tocFilterHtml(){
  if (!canEdit()) return '';
  if (!TOC_F[tocFilter]) tocFilter = 'alle';
  return `<select id="tocF" class="tocf" data-nokeep="1" onchange="tocFilter=this.value;lsSet('tocFilter',this.value);render()">${Object.entries(TOC_F).map(([k, [t]]) => `<option value="${k}" ${tocFilter === k ? 'selected' : ''}>Anzeigen: ${t}</option>`).join('')}</select>`;
}
function tocFiltered(){ if (!canEdit() || tocFilter === 'alle' || !TOC_F[tocFilter]) return null; const f = TOC_F[tocFilter][1]; return orderedDocs(visible).filter(f); }

/* Mehrere Entwürfe auf einmal freigeben (z. B. nach dem Einlesen eines QM-Pakets) */
function bulkReleaseDlg(){
  if (!canRelease()) return;
  const list = orderedDocs(visible).filter(x => x.draft || !x.v);
  if (!list.length) return alertBox('Nichts zu tun', 'Es gibt keine Entwürfe.');
  dialog('✅ Mehrere Entwürfe freigeben', `<p style="margin-top:0">Bitte nur freigeben, was Sie <b>gelesen und geprüft</b> haben. Gelb markierte Stellen <span class="ph">[bitte prüfen: …]</span> sollten vorher ergänzt sein.</p>
    <div class="sichk" style="max-height:300px">${list.map(x => { const b = x.draft ? x.draft.body : x.body, ph = (String(b).match(/class="ph"/g) || []).length; return `<label class="chk small"><input type="checkbox" class="brC" value="${esc(x.id)}" ${ph ? '' : 'checked'}> <span>${x.kind === 'sop' ? 'SOP ' : ''}${esc(docLabel(x.draft ? { ...x, ...x.draft } : x))} ${x.v ? `<span class="muted">(neue Version ${x.v + 1})</span>` : '<span class="muted">(Erstfreigabe)</span>'}${ph ? ` <span class="badge draft">${ph} × bitte prüfen</span>` : ''}</span></label>`; }).join('')}</div>
    <div class="row small" style="margin-top:6px"><a href="#" onclick="document.querySelectorAll('.brC').forEach(c=>c.checked=true);return false">alle</a><a href="#" onclick="document.querySelectorAll('.brC').forEach(c=>c.checked=false);return false">keine</a></div>
    <div class="grid g2" style="margin-top:10px"><div><label>Freigegeben von *</label><input id="brBy" value="${esc(relByDefault())}"></div><div><label>Nächste Überprüfung</label><input id="brDue" type="date" value="${addMonths(today(), reviewMonths())}"></div></div>
    <label style="margin-top:10px">Was wurde geändert? *</label><input id="brNote" maxlength="300" value="Überarbeitete Fassung (neues QM-Handbuch)">
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="brRe" checked> <span><b>Alle Mitarbeiter müssen die neuen Versionen lesen und bestätigen</b></span></label>${trRelChk()}`,
    [['Abbrechen', 'ghost', closeDlg], ['✅ Ausgewählte freigeben', 'green', async () => {
      const ids = [...document.querySelectorAll('.brC:checked')].map(c => c.value), by = document.getElementById('brBy').value.trim(), note = document.getElementById('brNote').value.trim(), due = document.getElementById('brDue').value, re = document.getElementById('brRe').checked, tr = !!(document.getElementById('rTr') || {}).checked;
      if (!ids.length) return flash('Bitte mindestens ein Dokument wählen');
      if (!by) return document.getElementById('brBy').focus(); if (!note) return document.getElementById('brNote').focus();
      lsSet('lastBy', by);
      const btn = document.querySelector('#dlgF .btn.green'); if (btn) { btn.disabled = true; btn.textContent = 'Wird freigegeben …'; }
      const old = ids.filter(id => byId(id) && byId(id).v > 0);
      const ent = old.length ? await archiveOld(old, 'abgelöst durch neue Version') : []; if (ent === false) return;
      closeDlg();
      await mutate(d => {
        d.varch.push(...ent); let n = 0;
        for (const id of ids) {
          const y = d.docs.find(z => z.id === id); if (!y || y.status !== 'aktiv' || (!y.draft && y.v)) continue;
          const dr = y.draft || { body: y.body, title: y.title, no: y.no };
          if (y.v) y.hist.push({ v: y.v, title: y.title, no: y.no, body: y.body, relAt: y.relAt, relBy: y.relBy, note: y.note, author: y.author });
          y.v = (y.v || 0) + 1; y.body = dr.body; y.title = dr.title || y.title; if (dr.no != null) y.no = dr.no;
          y.relAt = Date.now(); y.relBy = by; y.note = y.v === 1 ? 'Erstfreigabe' : note; y.reviewDue = due || ''; y.draft = null; y.lastCheck = null;
          if (re || y.v === 1) y.readV = y.v; n++;
        }
        logAdd(d, n + ' Dokument(e) gemeinsam freigegeben (' + note + ')');
      });
      if (lastSaveOk) { showDraft = false; flash('✓ ' + ids.length + ' freigegeben'); if (tr) trFromDocs(ids, note); }
    }]], true);
}

/* ============================================================
   QM-PAKET einlesen (.json, z. B. das überarbeitete Handbuch)
   ============================================================ */
let pakList = null;
async function pakRead(file){
  const out = document.getElementById('impOut');
  let p; try { p = JSON.parse(await file.text()); } catch(e){ out.innerHTML = '<div class="warn">Die Datei ist kein QM-Paket.</div>'; return; }
  if (p && p.app === 'luisen-qm-auditfragen' && typeof audQImportDlg === 'function') { closeDlg(); return audQImportDlg(p); }
  if (p && p.app === 'luisen-qm-bak') { closeDlg(); return bakImportDlg(p); }
  if (!p || p.app !== 'luisen-qm-paket' || !Array.isArray(p.docs)) { out.innerHTML = '<div class="warn">Die Datei ist kein QM-Paket. (Eine Sicherungsdatei spielen Sie unter ⚙️ Einstellungen → „Sicherung zurückspielen“ ein.)</div>'; return; }
  const k = s => String(s || '').toLowerCase().replace(/\s+/g, '');
  pakList = { meta: p, groups: Array.isArray(p.groups) ? p.groups.filter(g => g && /^[A-Z]$/.test(g.key) && g.title) : [], items: p.docs.filter(x => x && (x.kind === 'kap' || x.kind === 'sop') && x.title).map((x, i) => {
    const no = normNo(x.no), ex = data.docs.find(y => y.status === 'aktiv' && y.kind === x.kind && (no ? k(y.no) === k(no) : !y.no && k(y.title) === k(x.title)));
    const body = sanitizeHtml(x.body || ''), title = String(x.title).slice(0, 150), ref = String(x.ref || '').slice(0, 120);
    // unverändert? (gleicher Text, Titel, Nummer wie der aktuelle Stand – Entwurf, falls vorhanden)
    const curB = ex ? (ex.draft ? ex.draft.body : ex.body) : '', curT = ex ? (ex.draft && ex.draft.title ? ex.draft.title : ex.title) : '', curN = ex ? (ex.draft && ex.draft.no != null ? ex.draft.no : ex.no) : '';
    const bak = x.kind === 'kap' && Array.isArray(x.bak) ? bakClean(x.bak) : null, bakChg = !!ex && !!bak && !bakSame(ex.bak, bak);
    const sameText = !!ex && sanitizeHtml(curB || '') === body && curT === title && k(curN) === k(no) && (!ref || ref === (ex.ref || ''));
    const same = sameText && !bakChg;
    return { i, key: String(x.key || i), kind: x.kind, no, title, ref, body, bak, onlyBak: sameText && bakChg, parentKey: x.parentKey ? String(x.parentKey) : '', parentNo: normNo(x.parentNo || ''), readReq: x.readReq !== false, dup: ex ? ex.id : '', same, hadDraft: !!(ex && ex.draft && ex.v), act: ex ? (same ? 'skip' : sameText ? 'meta' : 'draft') : 'new', ph: (String(x.body || '').match(/class="ph"/g) || []).length };
  }) };
  const kaps = pakList.items.filter(x => x.kind === 'kap'), sops = pakList.items.filter(x => x.kind === 'sop');
  const nSame = pakList.items.filter(x => x.same).length, nChg = pakList.items.filter(x => x.dup && !x.same).length, nNew = pakList.items.filter(x => !x.dup).length;
  const allKaps = data.docs.filter(y => y.kind === 'kap' && y.status === 'aktiv'), missing = kaps.length >= Math.max(3, allKaps.length / 2) ? allKaps.filter(y => !kaps.some(z => z.dup === y.id)).sort(sortNo) : [];
  out.innerHTML = `<div class="okbox">📦 <b>${esc(p.title || 'QM-Paket')}</b>${p.created ? ' vom ' + fmtDate(p.created) : ''}: <b>${kaps.length}</b> Kapitel und <b>${sops.length}</b> SOPs${pakList.groups.length ? ', ' + pakList.groups.length + ' Hauptkapitel' : ''}.<br>
      Davon <b>${nChg}</b> geändert, <b>${nNew}</b> neu${nSame ? ', <b>' + nSame + '</b> unverändert (werden übersprungen)' : ''}.</div>
    ${missing.length ? `<div class="hint small">Diese Kapitel sind im Handbuch, aber <b>nicht im Paket</b>: ${missing.map(y => esc(docLabel(y))).join(', ')}. Sie bleiben unverändert. Wenn sie nicht mehr gelten, im Kapitel mit „🗄️ Archivieren“ ablegen.</div>` : ''}
    <table class="lst"><thead><tr><th>Nr.</th><th>Titel</th><th>Was passiert?</th></tr></thead><tbody>${pakList.items.map(it => `<tr><td class="nw">${esc(it.no)}</td><td>${it.kind === 'sop' ? '<span class="muted">SOP</span> ' : ''}${esc(it.title)}${it.ph ? ` <span class="badge draft" title="gelb markierte Stellen, die Sie bitte prüfen">${it.ph} × prüfen</span>` : ''}</td>
      <td>${it.dup ? `<select class="pakAct" onchange="pakList.items[${it.i}].act=this.value">${it.onlyBak ? '<option value="meta" selected>Text unverändert – nur Leitlinien-Links aktualisieren</option>' : ''}<option value="draft" ${it.act === 'draft' ? 'selected' : ''}>${it.same ? 'Trotzdem als Entwurf übernehmen' : 'Als neuer Entwurf für das vorhandene ' + (it.kind === 'sop' ? 'SOP' : 'Kapitel')}</option><option value="skip" ${it.act === 'skip' ? 'selected' : ''}>${it.same ? '✓ Unverändert – nicht übernehmen' : 'Nicht übernehmen'}</option><option value="new">Zusätzlich neu anlegen</option></select>${it.hadDraft && !it.same ? '<div class="small" style="color:var(--orange)">⚠️ ersetzt den vorhandenen Entwurf</div>' : ''}` : `<select onchange="pakList.items[${it.i}].act=this.value"><option value="new" selected>Neu anlegen (als Entwurf)</option><option value="skip">Nicht übernehmen</option></select>`}</td></tr>`).join('')}</tbody></table>
    <p class="small muted">Alles wird als <b>Entwurf</b> übernommen. Ihre bisher gültigen Kapitel bleiben gültig, bis Sie die Entwürfe freigeben – einzeln im Kapitel oder alle auf einmal mit „✅ Mehrere Entwürfe auf einmal freigeben“ auf der Startseite. Gelb markierte Stellen bitte vorher prüfen.</p>`;
  document.getElementById('dlgF').innerHTML = `<button class="btn ghost" onclick="closeDlg()">Abbrechen</button><button class="btn gold" id="impGo" onclick="pakDo()">📦 Paket übernehmen</button>`;
}
/* Kapitel / SOPs als QM-Paket herunterladen (zur Überarbeitung, danach wieder einlesen) */
function pakExportDlg(pre){
  if (!canEdit()) return;
  pre = Array.isArray(pre) ? pre : [];
  const caps = data.docs.filter(x => x.kind === 'kap' && x.status === 'aktiv').sort(sortNo);
  if (!caps.length) return alertBox('Noch keine Kapitel', 'Im Handbuch gibt es noch keine Kapitel.');
  const orph = data.docs.filter(s => s.kind === 'sop' && s.status === 'aktiv' && !caps.some(c => c.id === s.parent)).sort(sortNo);
  const on = x => pre.includes(x.id) || (x.kind === 'sop' && pre.includes(x.parent));
  const row = (x, sop) => `<label class="chk small" style="${sop ? 'margin-left:26px' : 'font-weight:600'}"><input type="checkbox" class="pxC" value="${esc(x.id)}" ${sop ? 'data-p="' + esc(x.parent || '') + '"' : `onchange="document.querySelectorAll('.pxC[data-p=\\'${esc(x.id)}\\']').forEach(c=>c.checked=this.checked)"`} ${on(x) ? 'checked' : ''}> <span>${sop ? 'SOP ' : ''}${esc(docLabel(x.draft ? { ...x, ...x.draft, no: x.draft.no ?? x.no, title: x.draft.title || x.title } : x))}${x.draft || !x.v ? ' <span class="badge draft">Entwurf</span>' : ''}</span></label>`;
  dialog('📦 Kapitel zur Überarbeitung herunterladen', `<p style="margin-top:0">Wählen Sie die Kapitel und SOPs. Sie werden als <b>eine Datei (QM-Paket)</b> heruntergeladen – mit allen Ablaufdiagrammen. Nach der Überarbeitung laden Sie die Datei mit <b>„📥 Einlesen (Word / QM-Paket)“</b> wieder hoch; geänderte Kapitel kommen als <b>Entwurf</b> zurück, unveränderte werden übersprungen.</p>
    <div class="row small" style="margin-bottom:4px"><a href="#" onclick="document.querySelectorAll('.pxC').forEach(c=>c.checked=true);return false">ganzes Handbuch</a><a href="#" onclick="document.querySelectorAll('.pxC').forEach(c=>c.checked=false);return false">keine</a><span class="muted">Ein Haken beim Kapitel wählt auch seine SOPs.</span></div>
    <div class="asbox" style="padding:6px 10px">${caps.map(c => row(c, false) + data.docs.filter(s => s.kind === 'sop' && s.status === 'aktiv' && s.parent === c.id).sort(sortNo).map(s => row(s, true)).join('')).join('')}${orph.map(s => row(s, true)).join('')}</div>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="pxD" checked> <span>Wenn es einen <b>Entwurf</b> gibt, den Entwurf nehmen (empfohlen – sonst fehlen Ihre letzten Änderungen)</span></label>`,
    [['Abbrechen', 'ghost', closeDlg], ['📦 Herunterladen', 'gold', () => {
      const ids = [...document.querySelectorAll('.pxC:checked')].map(c => c.value);
      if (!ids.length) return flash('Bitte mindestens ein Kapitel oder eine SOP ankreuzen');
      const dr = document.getElementById('pxD').checked; closeDlg(); pakExport(ids, dr);
    }]], true);
}
function pakExport(ids, useDraft){
  const order = orderedDocs(x => x.status === 'aktiv'), docs = order.filter(x => ids.includes(x.id));
  const used = new Set(), keyOf = x => { let k = (x.kind === 'sop' ? 's_' : 'k_') + (String(x.no || '').replace(/\s+/g, '') || x.id); while (used.has(k)) k += '_'; return k; };
  const keys = {}; docs.forEach(x => { keys[x.id] = keyOf(x); used.add(keys[x.id]); });
  const out = docs.map(x => {
    const d = useDraft && x.draft ? x.draft : null, par = x.kind === 'sop' ? byId(x.parent) : null;
    return { key: keys[x.id], kind: x.kind, no: d && d.no != null ? d.no : x.no || '', title: (d && d.title) || x.title, ref: x.ref || '', readReq: x.readReq !== false, body: d ? d.body : x.body || '', ...(x.kind === 'kap' ? { bak: bakClean(x.bak) } : {}),
      ...(x.kind === 'sop' ? { parentKey: par ? (keys[par.id] || 'k_' + String(par.no || '').replace(/\s+/g, '')) : '', parentNo: par ? par.no || '' : '' } : {}), version: x.v || 0, fromDraft: !!d };
  });
  const groups = (S().groups || []).filter(g => out.some(x => x.kind === 'kap' && groupKey(x.no) === g.key));
  const pak = { app: 'luisen-qm-paket', format: 1, title: hbTitle() + ' – ' + apoName() + ' (zur Überarbeitung)', created: today(), exportedAt: Date.now(), groups, docs: out };
  const nm = docs.length <= 3 ? docs.map(x => (x.kind === 'sop' ? 'SOP ' : '') + (x.no || x.title)).join(', ') : docs.filter(x => x.kind === 'kap').length + ' Kapitel, ' + docs.filter(x => x.kind === 'sop').length + ' SOPs';
  saveBlob(new Blob([JSON.stringify(pak)], { type: 'application/json' }), fileSafe('QM-Paket ' + nm + ' ' + today()) + '.json');
  flash('✓ Das QM-Paket wird heruntergeladen (Ordner „Downloads“).');
}
async function pakDo(){
  if (!pakList || !canEdit()) return;
  const now = Date.now(), items = pakList.items.filter(x => x.act !== 'skip');
  if (!items.length) { closeDlg(); pakList = null; return alertBox('Nichts zu übernehmen', 'Alle Kapitel im Paket sind <b>unverändert</b> oder abgewählt – es wurde nichts geändert.'); }
  const btn = document.getElementById('impGo'); if (btn) { btn.disabled = true; btn.textContent = 'Wird übernommen …'; }
  let firstId = '', nNew = 0, nDraft = 0, nMeta = 0;
  await mutate(d => {
    let ord = Math.max(0, ...d.docs.map(x => x.order || 0));
    const idOf = {};
    // zuerst Kapitel (damit SOPs ihr Kapitel finden)
    for (const it of [...items.filter(x => x.kind === 'kap'), ...items.filter(x => x.kind === 'sop')]) {
      if (it.act === 'meta') { const m = it.dup ? d.docs.find(y => y.id === it.dup) : null; if (m && it.bak) { if (it.bak.length) m.bak = it.bak; else delete m.bak; m.updatedAt = now; nMeta++; idOf[it.key] = m.id; } continue; }
      const ex = it.act === 'draft' && it.dup ? d.docs.find(y => y.id === it.dup) : null;
      if (ex) {
        if (it.bak) { if (it.bak.length) ex.bak = it.bak; else delete ex.bak; }
        ex.draft = { body: it.body, title: it.title, no: it.no, at: now, by: whoAmI() };
        if (it.ref) ex.ref = it.ref; ex.updatedAt = now; idOf[it.key] = ex.id; nDraft++;
      } else {
        let parent = '';
        if (it.kind === 'sop') {
          parent = idOf[it.parentKey] || '';
          if (!parent) { const pk = pakList.items.find(y => y.key === it.parentKey); if (pk && pk.dup) parent = pk.dup; }
          if (!parent && it.parentNo) { const c = d.docs.find(y => y.kind === 'kap' && y.status === 'aktiv' && String(y.no).replace(/\s+/g, '').toLowerCase() === it.parentNo.replace(/\s+/g, '').toLowerCase()); if (c) parent = c.id; }
          if (!parent) { const top = String(it.no).replace(/\.\d+$/, ''); const c = d.docs.find(y => y.kind === 'kap' && y.status === 'aktiv' && String(y.no).replace(/\s+/g, '').toLowerCase() === top.replace(/\s+/g, '').toLowerCase()); if (c) parent = c.id; }
        }
        const x = { id: uid(it.kind === 'sop' ? 's' : 'k'), kind: it.kind, parent, no: it.no, title: it.title, ref: it.ref, order: ++ord, status: 'aktiv', body: '', v: 0, readV: 0, readReq: it.readReq, hist: [], files: [], createdAt: now, updatedAt: now, reviewDue: '',
          draft: { body: it.body, title: it.title, no: it.no, at: now, by: whoAmI() } };
        if (it.bak && it.bak.length) x.bak = it.bak;
        d.docs.push(x); idOf[it.key] = x.id; nNew++;
      }
      firstId ||= idOf[it.key];
    }
    const gl = d.settings.groups; pakList.groups.forEach(g => { const e = gl.find(x => x.key === g.key); if (e) e.title = g.title; else gl.push({ key: g.key, title: g.title }); }); gl.sort((a, b) => a.key.localeCompare(b.key));
    logAdd(d, 'QM-Paket übernommen: ' + nNew + ' neu, ' + nDraft + ' als neuer Entwurf' + (nMeta ? ', bei ' + nMeta + ' nur Leitlinien-Links' : ''));
  });
  if (!lastSaveOk) return;
  closeDlg(); pakList = null; cur = ''; view = 'hb'; tocFilter = 'draft'; lsSet('tocFilter', 'draft'); render();
  alertBox('📦 QM-Paket übernommen', `<b>${nNew}</b> Dokumente neu angelegt, <b>${nDraft}</b> als neuer Entwurf für vorhandene Kapitel.${nMeta ? ' Bei <b>' + nMeta + '</b> Kapiteln wurden nur die Leitlinien-Links aktualisiert (gilt sofort).' : ''}<br><br>So geht es weiter:<ol class="steps"><li>Links im Inhaltsverzeichnis stehen jetzt nur die <b>Entwürfe</b> (Auswahl „Anzeigen: …“ oben links).</li><li>Jedes Kapitel lesen, <span class="ph">gelb markierte Stellen</span> über „✏️ Bearbeiten“ ergänzen.</li><li>Dann freigeben – einzeln oder auf der Startseite mit „✅ Mehrere Entwürfe auf einmal freigeben“.</li></ol>`);
}

/* ============================================================
   BAK-LEITLINIEN je Kapitel (seit 2.6): Hinweis + Links unter jedem Kapitel
   docs[].bak = [{t, u}] (nur https). Leer = Gesamtübersicht der BAK.
   ============================================================ */
const BAK_URL = 'https://www.abda.de/fuer-apotheker/qualitaetssicherung/leitlinien/leitlinien-und-arbeitshilfen/';
const BAK_DEF = [{ t: 'Leitlinien und Arbeitshilfen der Bundesapothekerkammer (Übersicht)', u: BAK_URL }];
function bakClean(a){
  return (Array.isArray(a) ? a : []).filter(l => l && typeof l === 'object')
    .map(l => ({ t: String(l.t || '').replace(/\s+/g, ' ').trim().slice(0, 200), u: String(l.u || '').trim() }))
    .filter(l => l.u.length <= 500 && /^https:\/\/[^\s"'<>`\\]+$/i.test(l.u)).map(l => ({ t: l.t || l.u, u: l.u })).slice(0, 15);
}
function bakLinks(x){ const l = bakClean(x && x.bak); return l.length ? l : BAK_DEF; }
function bakSame(a, b){ return JSON.stringify(bakClean(a)) === JSON.stringify(bakClean(b)); }
const BAK_T1 = 'Für die in diesem Kapitel beschriebenen Prozesse gelten ergänzend die Leitlinien, Empfehlungen und Arbeitshilfen der Bundesapothekerkammer (BAK) zur Qualitätssicherung in ihrer jeweils aktuellen Fassung. Wir richten unsere Abläufe verbindlich danach aus.';
function bakT2(n){ return n ? 'Die betriebsspezifischen Standardarbeitsanweisungen (SOPs) der ' + apoName() + ', die diese Vorgaben für unseren Betrieb konkretisieren, sind nachfolgend aufgeführt' : 'Für dieses Kapitel bestehen keine gesonderten betriebsspezifischen SOPs; die Umsetzung in der ' + apoName() + ' ist im vorstehenden Kapiteltext geregelt.'; }
/* Anzeige im Programm (die SOP-Liste folgt direkt darunter) */
function bakBoxHtml(x, nSops){
  const l = bakLinks(x);
  return `<div class="bakbox" id="bakbox"><h3>📚 Mitgeltende Leitlinien der Bundesapothekerkammer ${helpBtn('bak')}</h3>
    <p>${esc(BAK_T1)} ${l.length > 1 ? 'Maßgeblich sind insbesondere:' : 'Fundstelle:'}</p>
    <ul>${l.map(k => `<li><a href="${esc(k.u)}" target="_blank" rel="noopener noreferrer">${esc(k.t)}</a></li>`).join('')}</ul>
    <p>${esc(bakT2(nSops))}${nSops ? ' (📑 SOPs zu diesem Kapitel).' : ''}</p></div>`;
}
/* Für Word / PDF: als normaler Text am Kapitelende, mit Liste der SOPs */
function bakDocHtml(x, sops){
  const l = bakLinks(x);
  return `<h3>Mitgeltende Leitlinien der Bundesapothekerkammer</h3><p>${esc(BAK_T1)} ${l.length > 1 ? 'Maßgeblich sind insbesondere:' : 'Fundstelle:'}</p>
    <ul>${l.map(k => `<li><a href="${esc(k.u)}">${esc(k.t)}</a></li>`).join('')}</ul>
    <p>${esc(bakT2(sops.length))}${sops.length ? ':' : ''}</p>${sops.length ? `<ul>${sops.map(s => `<li>SOP ${esc(docLabel(s))}</li>`).join('')}</ul>` : ''}`;
}
/* Editor: eine Zeile je Link „Titel | https://…“ */
function bakToText(x){ return bakClean(x && x.bak).map(l => l.t + ' | ' + l.u).join('\n'); }
function bakParse(txt){
  const ok = [], bad = [];
  String(txt || '').split(/\r?\n/).map(z => z.trim()).filter(Boolean).forEach(z => {
    const i = z.lastIndexOf('|'); const t = i >= 0 ? z.slice(0, i).trim() : '', u = (i >= 0 ? z.slice(i + 1) : z).trim();
    const c = bakClean([{ t, u }]); if (c.length) ok.push(c[0]); else bad.push(z);
  });
  return { ok: ok.slice(0, 15), bad, tooMany: ok.length > 15 };
}
/* Datei mit Links je Kapitelnummer: {app:'luisen-qm-bak', items:[{no, links:[{t,u}]}]} – ändert nie den Text */
let bakImp = null;
function bakImportDlg(p){
  if (!canEdit()) return alertBox('Keine Berechtigung', 'Die Leitlinien-Links kann nur ändern, wer Kapitel bearbeiten darf.');
  const k = s => String(s || '').toUpperCase().replace(/\s+/g, '');
  const caps = data.docs.filter(x => x.kind === 'kap' && x.status === 'aktiv');
  const rows = (Array.isArray(p.items) ? p.items : []).filter(it => it && it.no).map(it => {
    const no = normNo(it.no), links = bakClean(it.links), ex = caps.find(c => k(c.no) === k(no));
    return { no, links, id: ex ? ex.id : '', title: ex ? ex.title : '', st: !ex ? 'none' : !links.length ? 'empty' : bakSame(ex.bak, links) ? 'same' : 'chg' };
  });
  bakImp = rows;
  const n = st => rows.filter(r => r.st === st).length;
  const lab = { chg: '✏️ wird übernommen', same: '✓ unverändert', none: '⚠️ Kapitel nicht gefunden', empty: '⚠️ keine gültigen Links' };
  dialog('📚 Leitlinien-Links der Bundesapothekerkammer übernehmen', `<p style="margin-top:0"><b>${esc(p.title || 'Leitlinien-Links')}</b>${p.created ? ' vom ' + fmtDate(p.created) : ''}: Links für <b>${rows.length}</b> Kapitel. Davon <b>${n('chg')}</b> neu oder geändert, <b>${n('same')}</b> unverändert${n('none') ? ', <b>' + n('none') + '</b> Kapitel nicht im Handbuch' : ''}.</p>
    <p class="small muted">Es werden <b>nur die Links</b> unter den Kapiteln gesetzt – der Text der Kapitel und SOPs bleibt unverändert, Lesebestätigungen bleiben gültig.</p>
    <div class="asbox" style="max-height:48vh;overflow:auto;padding:0"><table class="lst"><thead><tr><th>Nr.</th><th>Kapitel</th><th>Links</th><th>Was passiert?</th></tr></thead><tbody>${rows.map(r => `<tr><td class="nw">${esc(r.no)}</td><td>${esc(r.title || '–')}</td><td class="small">${r.links.map(l => esc(l.t)).join('<br>') || '–'}</td><td class="small nw">${lab[r.st]}</td></tr>`).join('')}</tbody></table></div>`,
    [['Abbrechen', 'ghost', () => { bakImp = null; closeDlg(); }], ['📚 Links übernehmen', 'gold', bakImportDo]], true);
}
async function bakImportDo(){
  const rows = (bakImp || []).filter(r => r.st === 'chg');
  if (!rows.length) { closeDlg(); bakImp = null; return alertBox('Nichts zu übernehmen', 'Alle Links sind schon so eingetragen – es wurde nichts geändert.'); }
  let n = 0;
  await mutate(d => { rows.forEach(r => { const x = d.docs.find(y => y.id === r.id); if (x) { x.bak = r.links; x.updatedAt = Date.now(); n++; } }); if (!n) return false; logAdd(d, 'Leitlinien-Links (BAK) für ' + n + ' Kapitel übernommen'); });
  if (!lastSaveOk) return;
  closeDlg(); bakImp = null; render(); flash('✓ Leitlinien-Links für ' + n + ' Kapitel übernommen');
}

/* ============================================================
   ANLEITUNG + ?-HILFE
   ============================================================ */
function helpBtn(k){ return `<button class="qhelp" title="Hilfe zu diesem Bereich" onclick="event.stopPropagation();showHelp('${k}')">?</button>`; }
function showHelp(k){ const h = HELP[k]; if (!h) return; dialog('❓ ' + h[0], h[1] + `<p class="small" style="margin-bottom:0"><a href="#" onclick="closeDlg();setView('hilfe');setTimeout(()=>{const e=document.getElementById('hl_${k}');if(e){e.open=true;e.scrollIntoView();}},50);return false">📖 Ganze Anleitung öffnen</a></p>`, [['OK', 'gold', closeDlg]], true); }
const HELP = {
  start: ['Überblick: Was kann das QM-Handbuch?', `<p style="margin-top:0">Das Programm ist das <b>Qualitätsmanagement-Handbuch</b> der Apotheke – am Bildschirm statt im Ordner. Oben sind die Reiter:</p><ul>
    <li><b>📘 Handbuch</b> – alle Kapitel und SOPs (Arbeitsanweisungen) mit Ablaufdiagrammen. Links das Inhaltsverzeichnis, rechts der Text.</li>
    <li><b>📋 Interne Audits</b> – oben die <b>internen Audits</b> (Mitarbeiter auditieren sich gegenseitig und haken Kapitel ab), darunter die <b>Lesebestätigungen</b> (jede/r bestätigt, dass er/sie die gültige Fassung gelesen hat).</li>
    <li><b>🎓 Schulungen</b> – Schulungen und Unterweisungen: Teilnahme am PC bestätigen oder ein kurzes Quiz machen; Nachweise als PDF.</li>
    <li><b>📝 Fehler &amp; Beschwerden</b> – Fehler, Beinahe-Fehler und Beschwerden melden (auch anonym); die Leitung sucht die Ursache und legt Maßnahmen fest.</li>
    <li><b>🌡️ Temperatur &amp; Hygiene</b> – Temperaturen und Reinigung am PC eintragen, fehlende Einträge sofort sehen.</li>
    <li><b>🔍 Selbstinspektion</b> – die jährliche Selbstüberprüfung nach § 2a ApBetrO mit fertigen Fragen und PDF-Protokoll (nur Leitung / Berechtigte).</li>
    <li><b>🛠️ Maßnahmen</b> – was verbessert werden muss, mit Verantwortlichem, Frist und Wirksamkeitsprüfung (nur Leitung / Berechtigte).</li>
    <li><b>🔗 Links</b> – wichtige Internetseiten (ABDA, AMK, Behörden …).</li>
    <li><b>🗄️ Archiv</b> – nicht mehr gültige Kapitel und alte Versionen.</li>
    <li><b>❓ Hilfe</b> – diese Hilfe. Überall im Programm führt ein <span class="qhelp" style="cursor:default">?</span> direkt zur passenden Erklärung.</li>
    <li><b>⚙️ Einstellungen</b> – Mitarbeiter, Rechte, PIN, Sicherung, „Als App installieren“.</li></ul>
    <p>Alles wird <b>sofort und automatisch gespeichert</b> – in der Datei im Ordner auf Laufwerk X:. Alle PCs sehen denselben Stand.</p>`],
  hb: ['Handbuch lesen und suchen', `<ol class="steps" style="margin-top:0"><li>Links im <b>Inhaltsverzeichnis</b> ein Kapitel anklicken. Kapitel sind nach Hauptkapiteln (A, B, C …) geordnet.</li><li>Der kleine Pfeil <b>▸</b> klappt die <b>SOPs</b> eines Kapitels auf. Die SOPs stehen außerdem unten im Kapitel.</li>
    <li>Oben links im Feld <b>„🔍 Im Handbuch suchen“</b> ein Wort eingeben (z. B. „Rezeptur“) – alle Fundstellen erscheinen, auch in Ablaufdiagrammen.</li><li><b>📄 Word</b> und <b>🖨️ PDF / Drucken</b> geben das Kapitel aus – mit Kopf, Version und Seitenzahl.</li></ol>
    <p>Für die Leitung zeigt die Auswahl <b>„Anzeigen: …“</b> unter dem Suchfeld nur Entwürfe, nur Freigegebene oder nur Kapitel mit fälliger Überprüfung.</p>`],
  bak: ['Leitlinien der Bundesapothekerkammer', `<p style="margin-top:0">Unter <b>jedem Kapitel</b> steht der Hinweis, dass für dieses Kapitel ergänzend die <b>Leitlinien, Empfehlungen und Arbeitshilfen der Bundesapothekerkammer (BAK)</b> in der jeweils aktuellen Fassung gelten – mit Link. Darunter folgen Ihre eigenen SOPs zu dem Kapitel. Der Hinweis erscheint auch im Word- und PDF-Ausdruck.</p>
    <ul><li>Passt eine BAK-Leitlinie genau zum Kapitel, führt der Link direkt zu dieser Leitlinie bzw. Themenseite. Sonst führt er zur <b>Gesamtübersicht</b> aller BAK-Leitlinien.</li>
    <li><b>Links für alle Kapitel auf einmal eintragen:</b> links unten <b>„📥 Einlesen“</b> → die Datei <b>„BAK-Leitlinien_….json“</b> wählen → <b>„📚 Links übernehmen“</b>. Es werden nur die Links gesetzt; Texte und Lesebestätigungen bleiben unverändert.</li>
    <li><b>Einzeln ändern:</b> im Kapitel <b>„✏️ Bearbeiten“</b> → Feld <b>„📚 Leitlinien der Bundesapothekerkammer“</b> aufklappen → eine Zeile je Link: <b>Titel | https://…</b>. Leer lassen = Gesamtübersicht.</li>
    <li>Die BAK überarbeitet ihre Leitlinien regelmäßig. Führt ein Link einmal ins Leere, den Link im Kapitel anpassen oder auf die Gesamtübersicht zurückstellen (Feld leeren).</li></ul>`],
  audit: ['Interne Audits', `<p style="margin-top:0">Interne Audits prüfen, ob das QM-Handbuch im Alltag <b>bekannt</b> ist und so gelebt wird: Mitarbeiter befragen sich gegenseitig. Den <b>Betrieb</b> (Räume, Geräte, Unterlagen) prüft die 🔍 Selbstinspektion nach § 2a ApBetrO. Das Programm ist so gebaut, dass die <b>Mitarbeiter die Arbeit selbst machen</b> und die Leitung nur noch <b>prüft</b>.</p>
    <p><b>Für die Leitung (ca. 5 Minuten):</b></p><ol class="steps"><li>Reiter <b>📋 Interne Audits</b> → <b>„▶️ Audit … starten“</b>. Kapitel und Positionen sind vorausgewählt – einfach <b>„▶️ Audit starten“</b> klicken.</li>
    <li>Im Team ansagen: „Bitte bis … gegenseitig auditieren und abhaken.“ (Die Fragen-Checkliste kann man auch ausdrucken: 🖨️ Drucken.)</li>
    <li>Ab und zu in die <b>„📊 Übersicht für die Leitung“</b> schauen: Wer hat was erledigt? Gibt es <b>Abweichungen</b>? Zu jeder Abweichung mit einem Klick eine <b>🛠️ Maßnahme</b> anlegen.</li>
    <li>Zum Schluss <b>„✅ Prüfen und abschließen“</b> → dann <b>Unterschriftenliste</b> und <b>Auditbericht</b> drucken, unterschreiben lassen, in den Auditordner legen.</li></ol>
    <p><b>Für die Mitarbeiter:</b></p><ol class="steps"><li>Reiter <b>📋 Interne Audits</b> → beim laufenden Audit auf den <b>eigenen Namen</b> klicken.</li>
    <li>Ein Kollege (Auditor/in) stellt die Fragen zu einem Kapitel – sie stehen unter <b>„❓ Fragen zu diesem Kapitel“</b>, mit der richtigen Antwort („Soll“).</li>
    <li>Danach <b>„✓ Abhaken“</b>: Auditor/in eintragen, Ergebnis „In Ordnung“ oder „Abweichung“ (mit kurzer Beschreibung). Mehrere Kapitel auf einmal: Kästchen ankreuzen → <b>„✓ Ausgewählte Kapitel abhaken“</b>.</li></ol>
    <p><b>Rhythmus:</b> Regelaudits 1× jährlich, umstellbar auf 2× jährlich (Auswahl „Rhythmus“). Zusätzlich gibt es <b>außerplanmäßige Audits</b> und <b>Nachaudits</b> zu einzelnen Kapiteln (z. B. nach einem Fehler) – Knopf „➕ Außerplanmäßiges Audit“.</p>
    <p><b>Neue Mitarbeiter:</b> Läuft ein Audit, erscheint ein Hinweis „Noch nicht in diesem Audit: … ➕ aufnehmen“. Ist das Audit schon abgeschlossen: <b>„👤 Audit für neue Mitarbeiter“</b>. Den eigenen Nachweis gibt es unter 🖨️ Drucken → <b>Einzelnachweis</b>.</p>
    <p><b>Positionen:</b> Unter ⚙️ Einstellungen → Mitarbeiter jedem die Position geben (Apotheker/in, PTA, PKA, Sonstige). Beim Start eines Audits legen Sie je Kapitel fest, welche Positionen befragt werden (z. B. Rezeptur nur Apotheker/in und PTA). Das Programm merkt sich das fürs nächste Mal.</p>
    <p><b>Auditfragen:</b> Knopf <b>„❓ Auditfragen“</b> → Datei „Auditfragen“ hochladen. Danach können Sie Fragen ergänzen (➕), ändern (✏️), <b>archivieren (🗄️)</b> und löschen (🗑️) und als Datei sichern. Archivierte Fragen bleiben sichtbar (grau), erscheinen aber <b>nicht im Audit</b> und nicht auf der Checkliste. Mit <b>„↩️ Wiederherstellen“</b> sind sie wieder dabei.</p>`],
  reads: ['Lesebestätigung', `<ol class="steps" style="margin-top:0"><li>Reiter <b>📋 Interne Audits</b> öffnen, nach unten zu <b>„✅ Lesebestätigungen“</b> gehen und den <b>eigenen Namen</b> wählen.</li><li>Es erscheinen alle Kapitel, die man noch lesen muss. Kapitel öffnen, lesen, unten auf <b>„Gelesen und verstanden“</b> klicken.</li><li>Die Leitung sieht in der Übersicht, wer was noch nicht gelesen hat, und kann den <b>Nachweis</b> als Word/PDF herunterladen (z. B. für den Amtsapotheker).</li></ol>
    <p>Wird ein Kapitel neu freigegeben, müssen es alle wieder bestätigen – außer die Leitung nimmt bei kleinen Korrekturen den Haken heraus.</p>`],
  edit: ['Bearbeiten und Entwürfe', `<ol class="steps" style="margin-top:0"><li>Kapitel öffnen → <b>✏️ Bearbeiten</b>.</li><li>Den Text ändern wie in Word. Oben in der Leiste: Überschriften, <b>F</b>ett, Listen, Tabelle, Bild, Link, <b>🔀 Ablaufdiagramm</b> und <b>📥 Aus Word</b>.</li>
    <li>Das Feld <b>„Rechtsgrundlage“</b> (z. B. „§ 4 ApBetrO“) erscheint oben im Kapitel.</li><li><b>💾 Entwurf speichern</b>: Die Änderung ist gespeichert, Mitarbeiter sehen aber weiter die gültige Version.</li><li>Gelb markierte Stellen <span class="ph">[bitte prüfen: …]</span> sind Lücken, die Sie ergänzen sollten. Danach die Markierung löschen (Text markieren → <b>⌫ Format</b>).</li></ol>
    <p>Neue Kapitel/SOPs: links unten <b>„➕ Neues Kapitel“</b> bzw. im Kapitel <b>„➕ SOP hinzufügen“</b>.</p>`],
  release: ['Freigeben und Versionen', `<ol class="steps" style="margin-top:0"><li>Im Kapitel <b>✅ Freigeben …</b> klicken, Namen und kurz „Was wurde geändert?“ eintragen.</li><li>Das Kapitel bekommt eine neue <b>Versionsnummer</b>. Die alte Version bleibt unter <b>🕘 Versionen</b> erhalten und wird zusätzlich als Word-Datei im Ordner „Archiv alte Versionen“ abgelegt (Aufbewahrung 5 Jahre).</li>
    <li>Viele Entwürfe auf einmal (z. B. nach dem QM-Paket): Startseite → <b>„✅ Mehrere Entwürfe auf einmal freigeben“</b>.</li><li>Jedes Kapitel hat ein Datum <b>„Nächste Überprüfung“</b>. Ist nichts zu ändern: <b>„✔️ Geprüft – unverändert gültig“</b>.</li></ol>`],
  flow: ['Ablaufdiagramme', `<p style="margin-top:0">Abläufe werden als <b>Ablaufdiagramm</b> gezeigt: Schritt für Schritt von oben nach unten, mit Verantwortlichen und Hinweisen. Formen: <b>Oval</b> = Start/Ende, <b>Rechteck</b> = Tätigkeit, <b>Raute</b> = Entscheidung (Ja/Nein), <b>Wellenform</b> = Dokument/Formular, <b>Doppelrahmen</b> = Verweis auf einen anderen Ablauf.</p>
    <ol class="steps"><li>Kapitel → <b>✏️ Bearbeiten</b>. Am Diagramm erscheint <b>✏️ Diagramm bearbeiten</b>.</li><li>Im Diagramm-Fenster jeden Schritt als Zeile bearbeiten: Art, Text, Wer, Hinweis. Bei einer <b>Entscheidung</b> wählen, wohin es bei „Nein“ (bzw. „Ja“) weitergeht.</li><li>Mit ↑ ↓ Schritte verschieben, mit ➕ einfügen, mit 🗑️ löschen. Rechts sehen Sie sofort die Vorschau.</li><li><b>Übernehmen</b> → dann den Entwurf speichern und freigeben.</li></ol>
    <p>Neues Diagramm: im Editor an die gewünschte Stelle klicken → <b>🔀 Ablaufdiagramm</b>. In Word und PDF erscheint das Diagramm als Grafik.</p>`],
  import: ['Word-Dateien und QM-Paket einlesen', `<p style="margin-top:0"><b>Word-Dateien:</b> links unten <b>„📥 Einlesen“</b> → Dateien wählen (mit Strg + A alle). Das Programm erkennt Nummer und Titel aus dem Dateinamen. Gibt es das Kapitel schon, können Sie wählen: <b>überspringen</b> oder <b>als neuen Entwurf</b> übernehmen. Die Original-Dateien werden im Ordner „Originale“ aufbewahrt.</p>
    <p><b>QM-Paket (.json):</b> Ein fertig überarbeitetes Handbuch – oder auch nur einzelne Kapitel – kommt als eine Datei. Startseite → <b>„📥 QM-Paket / Kapitel hochladen“</b> (oder links unten „📥 Einlesen“) → Datei wählen → Übersicht prüfen → <b>„📦 Paket übernehmen“</b>. Geänderte Kapitel kommen als <b>Entwurf</b>, unveränderte werden übersprungen; die bisher gültigen Kapitel bleiben gültig, bis Sie freigeben.</p>
    <p><b>Kapitel zur Überarbeitung herausgeben:</b></p><ol class="steps"><li>Startseite → <b>„📦 Kapitel zur Überarbeitung herunterladen“</b> (oder im Kapitel der Knopf „📦 Zur Überarbeitung herunterladen“).</li><li>Kapitel ankreuzen (ein Haken beim Kapitel nimmt seine SOPs mit) → <b>„📦 Herunterladen“</b>. Die Datei liegt im Ordner „Downloads“.</li><li>Die Datei überarbeiten lassen (z. B. von Claude).</li><li>Die zurückbekommene Datei wie oben hochladen, Entwürfe lesen und freigeben.</li></ol>
    <p>Kleine Änderungen machen Sie weiterhin direkt im Programm: Kapitel öffnen → <b>✏️ Bearbeiten</b>.</p>`],
  si: ['Selbstinspektion', `<p style="margin-top:0">Nach <b>§ 2a ApBetrO</b> muss die Apotheke regelmäßig <b>Selbstinspektionen</b> durchführen und Korrekturmaßnahmen festlegen – üblich ist <b>einmal im Jahr</b> über alle Bereiche. Geprüft wird der <b>Betrieb</b> mit einer Checkliste. Ob die <b>Mitarbeiter</b> das Handbuch kennen, zeigen die 📋 Internen Audits.</p>
    <ol class="steps"><li>Reiter <b>🔍 Selbstinspektion</b> → <b>„▶️ Neue Selbstinspektion beginnen“</b>. Bereiche abwählen, die es bei Ihnen nicht gibt.</li><li>Links einen <b>Bereich</b> wählen. Zu jeder Frage <b>✓ Ja</b>, <b>◐ Teilweise</b>, <b>✗ Nein</b> oder <b>– Entfällt</b> klicken; bei Bedarf eine Bemerkung schreiben. Nochmal klicken nimmt die Antwort zurück.</li>
    <li>Bei „Nein“ oder „Teilweise“: <b>„🛠️ Maßnahme anlegen“</b> – mit Verantwortlichem und Frist.</li><li>Sie können jederzeit aufhören; alles ist gespeichert. Später geht es an derselben Stelle weiter.</li><li>Zum Schluss <b>„✅ Abschließen“</b> und <b>„📄 Protokoll (PDF)“</b> speichern bzw. ausdrucken und unterschreiben.</li></ol>
    <p>Die Leitung kann unter <b>„✏️ Fragen anpassen“</b> Fragen ausblenden und eigene Fragen ergänzen. Die Rechtsgrundlagen an den Fragen sind eine Orientierung; die ApBetrO wurde 2026 geändert – bitte im Zweifel am aktuellen Text prüfen.</p>`],
  mass: ['Maßnahmen (Korrektur und Vorbeugung)', `<p style="margin-top:0">Jede Abweichung braucht eine <b>Maßnahme</b>: Was ist zu tun, wer macht es, bis wann? Quellen sind z. B. die Selbstinspektion, Fehler und Beinahe-Fehler, Kundenbeschwerden oder eine Begehung.</p>
    <ol class="steps"><li><b>➕ Neue Maßnahme</b> → Text, Anlass, Verantwortlich, Frist.</li><li>Ist sie umgesetzt: <b>„✓ Erledigt …“</b> und ein Datum für die Wirksamkeitsprüfung.</li><li>Später prüfen, ob es gewirkt hat: <b>„✔ Hat gewirkt …“</b> → die Maßnahme ist abgeschlossen.</li></ol>
    <p>Überfällige Maßnahmen sind rot und zählen oben am Reiter. <b>📄 Liste als PDF</b> dient als Nachweis. 🔒 Bitte keine Patientennamen oder Gesundheitsdaten eintragen.</p>`],
  links: ['Links', '<p style="margin-top:0">Wichtige Internetseiten zum Anklicken (z. B. AMK-Meldungen, Apothekerkammer). Die Leitung kann Links ergänzen, ändern und löschen.</p>'],
  archiv: ['Archiv und alte Versionen', `<p style="margin-top:0">Kapitel, die nicht mehr gelten, werden <b>archiviert</b> statt gelöscht – sie bleiben als Nachweis erhalten und können wiederhergestellt werden.</p><p>Zusätzlich liegt jede abgelöste Version als Word-Datei im Ordner <b>„Archiv alte Versionen“</b> (Aufbewahrung 5 Jahre, einstellbar unter ⚙️ Einstellungen). Danach löscht das Programm diese Word-Kopien <b>automatisch</b> (am PC der Leitung). Möchten Sie das nicht, wählen Sie dort „unbegrenzt“.</p>`],
  download: ['Herunterladen und Ausdrucken', '<p style="margin-top:0">Startseite → <b>⬇️ Herunterladen</b>: das ganze Handbuch als eine Word-Datei oder PDF, alle Kapitel einzeln (ZIP) oder das <b>Paket für den Amtsapotheker</b> (Handbuch, Lesebestätigungen, interne Audits, Änderungsübersicht). Die <b>📋 Änderungsliste</b> gibt es dort auch einzeln als PDF, für einen Zeitraum Ihrer Wahl. Für PDF im Druckfenster „Als PDF speichern“ wählen.</p>'],
  people: ['Mitarbeiter und Rechte', `<p style="margin-top:0">⚙️ Einstellungen → <b>👥 Mitarbeiter</b>: Namen, Kürzel und <b>Position</b> (Apotheker/in, PTA, PKA, Sonstige) eintragen (oder aus dem Kalender übernehmen und danach mit ✏️ die Position ergänzen). Wer ausscheidet, wird auf „ausgeschieden“ gesetzt – die Bestätigungen bleiben erhalten.</p>
    <p><b>Mitarbeiterliste im Handbuch:</b> Im Editor fügt der Knopf <b>„👥 Mitarbeiterliste“</b> eine Tabelle ein, die sich <b>automatisch</b> aus dieser Liste füllt (Apothekenleitung, QM-Beauftragte/r, dann nach Position). Neue Mitarbeiter erscheinen dort von selbst.</p>
    <p>Mit <b>✏️</b> beim Namen kann die Leitung einzelnen Mitarbeitern <b>Rechte</b> geben: „Bearbeiten“ oder „Bearbeiten und Freigeben“, jeweils mit eigener PIN. Diese melden sich oben mit <b>🔑 Anmelden</b> an.</p>`],
  install: ['Als App installieren', `<ol class="steps" style="margin-top:0"><li>⚙️ Einstellungen → Karte <b>„📲 Als App installieren“</b> → großer Knopf <b>„📲 QM-Handbuch jetzt als App installieren“</b>.</li><li>Im kleinen Fenster von Edge auf <b>„Installieren“</b> klicken. Danach gibt es ein Symbol auf dem Desktop und im Startmenü.</li><li>Erscheint kein Fenster, ist die App meist schon installiert – oder die Seite einmal mit <b>F5</b> neu laden und den Knopf nochmal drücken.</li></ol>`],
  backup: ['Sicherung', '<p style="margin-top:0">Jede Änderung wird sofort gespeichert. Zusätzlich legt das Programm jeden Tag eine Kopie im Unterordner „Sicherungen“ an. Unter ⚙️ Einstellungen → <b>💾 Sicherung</b> können Sie eine Kopie von Hand anlegen oder eine Sicherung zurückspielen. Bitte die Dateien im Ordner nicht von Hand ändern.</p><p><b>Wichtig:</b> Hochgeladene Dateien (Arbeitshilfen, Formulare, Nachweise zu Geräten) liegen in eigenen Unterordnern und stehen <b>nicht</b> in der Sicherungsdatei. Für eine vollständige Sicherung bitte den <b>ganzen QM-Ordner</b> kopieren.</p>'],
  faq: ['Häufige Fragen', `<p style="margin-top:0"><b>Ich sehe meine Änderung auf dem anderen PC nicht.</b> – Das Programm schaut alle 10 Sekunden nach. Notfalls F5 drücken.</p><p><b>Speichern hat nicht geklappt.</b> – Ist Laufwerk X: erreichbar? Explorer öffnen und X: einmal anklicken, dann nochmal versuchen.</p>
    <p><b>Ich kann nicht bearbeiten.</b> – Bearbeiten darf die Leitung und wer Rechte hat (oben „🔑 Anmelden“).</p><p><b>Das Programm ist neu – was ist anders?</b> – Oben erscheint dann „Neue Version ist da“. Updates kommen automatisch; Ihre Daten bleiben unverändert.</p>`]
};
const HELP_ORDER = ['start', 'hb', 'bak', 'audit', 'reads', 'edit', 'release', 'flow', 'import', 'si', 'mass', 'links', 'archiv', 'download', 'people', 'install', 'backup', 'faq'];
function renderHilfe(){
  app().innerHTML = `<div class="card"><h2 style="margin-bottom:4px">❓ Hilfe</h2><p class="muted" style="margin-top:0">Klicken Sie auf ein Thema, um es aufzuklappen. Im Programm führt das runde <span class="qhelp" style="cursor:default">?</span> neben einer Überschrift direkt zur passenden Erklärung.</p>
    ${HELP_ORDER.filter(k => HELP[k]).map((k, i) => `<details class="hlp" id="hl_${k}" ${i === 0 ? 'open' : ''}><summary>${esc(HELP[k][0])}</summary><div class="hlpb">${HELP[k][1]}</div></details>`).join('')}</div>
    <p class="small muted">Programmversion ${esc(APP_VERSION)} · Bei Fragen zur Einrichtung hilft Claude.</p>`;
}
(function(){
  const css = `.qhelp{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;border:1.5px solid var(--gold);background:#fff;color:var(--navy);font-weight:700;font-size:13px;cursor:pointer;vertical-align:middle;margin-left:6px;padding:0;font-family:inherit;line-height:1}
  .qhelp:hover{background:var(--gold)}
  .hlp{border:1px solid var(--line);border-radius:10px;margin:8px 0;background:#fff}.hlp summary{cursor:pointer;padding:11px 14px;font-weight:600;font-size:17px;color:var(--navy)}.hlp[open] summary{border-bottom:1px solid var(--line);background:#f6f9f6;border-radius:10px 10px 0 0}.hlpb{padding:4px 16px 10px}
  .sibar{display:inline-block;width:70px;height:8px;background:#e3e9e4;border-radius:5px;overflow:hidden;vertical-align:middle}.sibar i{display:block;height:100%;background:var(--gold)}.sibar.full i{background:var(--green)}.sibar.big{width:100%;height:10px}
  .sitoc .it{align-items:flex-start}.sinav{display:block;font-size:12px;color:var(--muted);margin-top:3px}
  .siq{display:flex;gap:12px;padding:12px 10px;border-bottom:1px solid var(--line);border-left:4px solid transparent}.siq.a-ja{border-left-color:var(--green)}.siq.a-nein{border-left-color:var(--red);background:#fffafa}.siq.a-teil{border-left-color:#d9a23a;background:#fffcf4}.siq.a-na{border-left-color:#c9d4cc;opacity:.8}
  .sin{font-weight:700;color:var(--gold);min-width:38px}.sib{flex:1}.sit{font-size:16px;margin-bottom:3px}
  .sia{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0 6px}.sia button{border:1.5px solid var(--line);background:#fff;border-radius:8px;padding:6px 12px;cursor:pointer;font-size:14px;font-family:inherit}
  .sia button.sib-y.on{background:var(--green);border-color:var(--green);color:#fff}.sia button.sib-t.on{background:#d9a23a;border-color:#d9a23a;color:#fff}.sia button.sib-n.on{background:var(--red);border-color:var(--red);color:#fff}.sia button.sib-x.on{background:#8a958d;border-color:#8a958d;color:#fff}
  .sia button:disabled{cursor:default;opacity:.75}.sia button:not(:disabled):hover{border-color:var(--gold)}.sinote{font-size:14px;padding:6px 9px}
  .sichk{display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;max-height:340px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px}.sicat{border-bottom:1px solid var(--line);padding:6px 0}.sicat summary{cursor:pointer}
  .ftabs{display:flex;gap:6px;flex-wrap:wrap}.ftabs button{border:1px solid var(--line);background:#fff;border-radius:20px;padding:6px 14px;cursor:pointer;font-family:inherit;font-size:14px;color:var(--navy)}.ftabs button.on{background:var(--navy);color:#fff;border-color:var(--navy)}.ftabs .n{opacity:.7;margin-left:3px}
  .card.ms.over{border-left:4px solid var(--red)}.flashy{box-shadow:0 0 0 3px var(--gold)}
  .tiles{display:grid;grid-template-columns:repeat(6,1fr);gap:12px;margin-bottom:16px}.tile{background:#fff;border:1px solid var(--line);border-top:4px solid #c9d4cc;border-radius:12px;padding:12px 14px;text-align:left;cursor:pointer;font-family:inherit;display:flex;flex-direction:column;gap:2px;color:var(--text)}
  .tile:hover{border-color:var(--gold)}.tile .ic{font-size:20px}.tile .tt{font-size:13px;color:var(--muted);font-weight:600}.tile .big{font-size:24px;font-weight:700;color:var(--navy)}.tile .sub{font-size:12.5px;color:var(--muted)}
  .tile.good{border-top-color:var(--green)}.tile.mid{border-top-color:var(--gold)}.tile.bad{border-top-color:var(--red)}.tile.bad .big{color:var(--red)}
  .tocf{font-size:13px;padding:5px 8px;margin:0 0 8px;width:100%}
  .refline{font-size:14px;color:var(--navy2);margin:-4px 0 10px}.refline b{color:var(--navy)}
  @media (max-width:1100px){.tiles{grid-template-columns:repeat(3,1fr)}} @media (max-width:700px){.tiles{grid-template-columns:1fr 1fr}.sichk{grid-template-columns:1fr}}`;
  const st = document.createElement('style'); st.textContent = ':root{--main:var(--navy);--main-l:#e6f0ea;--acc:var(--gold);--acc-l:#f7efdf;--acc-d:#86672c}' + css + (typeof FLOW_CSS === 'string' ? FLOW_CSS : ''); document.head.appendChild(st);
})();
