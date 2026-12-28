/* ============================================================
   📋 INTERNE AUDITS (seit 2.2)
   Ablauf: Leitung startet ein Audit (1 Klick) → die Mitarbeiter
   auditieren sich gegenseitig Kapitel für Kapitel und haken ab →
   die Leitung prüft nur noch und schließt ab → Unterschriftenliste,
   Auditbericht und Einzelnachweise drucken.
   Daten: data.audits, data.auditQ, settings.auditPerYear, settings.auditRoles,
   people[].pos
   ============================================================ */
const POS = { apo: 'Apotheker/in', pta: 'PTA', pka: 'PKA', sonst: 'Sonstige' };
const POS_SH = { apo: 'Apo', pta: 'PTA', pka: 'PKA', sonst: 'Sonst.' };
const POS_GRP = { apo: 'Apotheker/in', pta: 'PTA', pka: 'PKA', sonst: 'Mitarbeiter/in', '': 'Mitarbeiter/in' };
const POS_KEYS = ['apo', 'pta', 'pka', 'sonst'];
const AUD_KIND = { plan: 'Regelaudit', extra: 'Außerplanmäßiges Audit', nach: 'Nachaudit', neu: 'Audit für neue Mitarbeiter' };
let audPerson = {};      // Runde → gewählte Person (nur Anzeige)
let audSub = '';         // '' = Audits, 'fragen' = Auditfragen bearbeiten
let audQFilter = '';
let audImp = null;       // eingelesene Auditfragen-Datei (vor dem Übernehmen)
let audQState = '';      // Anzeige der Fragen: '' alle, 'aktiv', 'archiv'

/* ---------- Hilfen ---------- */
function posOf(p){ return p && POS[p.pos] ? p.pos : ''; }
function nk(s){ return String(s ?? '').toUpperCase().replace(/\s+/g, ''); }
function audPerYear(){ return +S().auditPerYear === 2 ? 2 : 1; }
function audPeriodOf(iso){ const y = +String(iso).slice(0, 4), m = +String(iso).slice(5, 7); return audPerYear() === 2 ? { year: y, half: m <= 6 ? 1 : 2 } : { year: y, half: 0 }; }
function audPeriodLabel(p){ return p.half ? p.half + '. Halbjahr ' + p.year : String(p.year); }
function audPeriodEnd(p){ return p.half === 1 ? p.year + '-06-30' : p.year + '-12-31'; }
function audNextPeriod(p){ return !p.half ? { year: p.year + 1, half: 0 } : p.half === 1 ? { year: p.year, half: 2 } : { year: p.year + 1, half: 1 }; }
/* Deckt ein Regelaudit den Zeitraum ab? (auch nach einem Wechsel zwischen 1× und 2× jährlich) */
function audCovers(r, p){
  if (r.kind !== 'plan' || r.year !== p.year) return false;
  if (!p.half) return true;
  if (r.half) return r.half === p.half;
  return (+String(r.start || '').slice(5, 7) <= 6 ? 1 : 2) === p.half;
}
function audById(id){ return data.audits.find(r => r.id === id); }
function audOpen(){ return data.audits.filter(r => !r.closedAt).sort((a, b) => String(a.start).localeCompare(String(b.start))); }
function audTitle(r){
  if (r.kind === 'plan') return 'Internes Audit ' + audPeriodLabel({ year: r.year, half: r.half || 0 });
  if (r.kind === 'neu') return 'Audit für neue Mitarbeiter' + (r.people.length ? ': ' + r.people.map(x => (personById(x.id) || {}).name || '?').join(', ') : '');
  return (r.kind === 'nach' ? 'Nachaudit' : 'Außerplanmäßiges Audit') + (r.reason ? ': ' + r.reason : '');
}
function audState(){   // 'run' | 'late' | 'ok' | 'due'
  const p = audPeriodOf(today()), rs = data.audits.filter(r => audCovers(r, p));
  const o = rs.find(r => !r.closedAt);
  if (o) return o.due && o.due < today() ? 'late' : 'run';
  return rs.length ? 'ok' : 'due';
}
function audChLabel(r, ch){ const x = !r.closedAt ? byId(ch.id) : null; return x && x.status === 'aktiv' ? docLabel(x) : (ch.no ? ch.no + ' ' : '') + ch.title; }
function audChNo(r, ch){ const x = !r.closedAt ? byId(ch.id) : null; return x && x.status === 'aktiv' ? (x.no || '') : (ch.no || ''); }
function audApplies(ch, p){ const pos = posOf(p); return !pos || !Array.isArray(ch.roles) || !ch.roles.length || ch.roles.includes(pos); }
function audPeople(r){ return r.people.map(x => personById(x.id)).filter(Boolean); }
function audTick(r, pid, cid){ return ((r.ticks || {})[pid] || {})[cid] || null; }
function audStats(r){
  let need = 0, done = 0, abw = 0; const per = {};
  for (const p of audPeople(r)) {
    let n = 0, dn = 0;
    for (const ch of r.chapters) { if (!audApplies(ch, p)) continue; n++; const t = audTick(r, p.id, ch.id); if (t) { dn++; if (t.res === 'abw') abw++; } }
    per[p.id] = { need: n, done: dn };
    if (!p.off) { need += n; done += dn; }
  }
  return { need, done, abw, per, pct: need ? Math.round(done * 100 / need) : 100 };
}
/* Fragen zu einem Kapitel (auch Unternummern). Archivierte Fragen (q.off) nur mit all=true – im Audit und auf der Checkliste erscheinen sie nicht. */
function audQOf(no, all){ const k = nk(no); if (!k) return []; return data.auditQ.filter(q => (all || !q.off) && (nk(q.no) === k || nk(q.no).startsWith(k + '.'))); }
function audQActive(){ return data.auditQ.filter(q => !q.off); }
function audCaps(){ return data.docs.filter(x => x.kind === 'kap' && x.status === 'aktiv').sort(sortNo); }
function audDevs(r){
  const out = [];
  for (const p of audPeople(r)) for (const ch of r.chapters) { const t = audTick(r, p.id, ch.id); if (t && t.res === 'abw') out.push({ p, ch, t, m: data.measures.find(m => m.audit === r.id && m.ap === p.id && m.ad === ch.id) }); }
  return out;
}
function pplOptions(exceptId){ return activePeople().filter(p => p.id !== exceptId).map(p => `<option value="${esc(p.name + (p.short ? ' (' + p.short + ')' : ''))}">`).join(''); }

/* ---------- Reiter „📋 Interne Audits“ ---------- */
function renderReads(){
  if (audSub === 'fragen' && canEdit()) { app().innerHTML = audQHtml(); return; }
  audSub = '';
  app().innerHTML = audHtml() + `<div class="secthd" id="lesebest">✅ Lesebestätigungen</div>` + readsHtml();
}
/* Unterschied Audit / Selbstinspektion (seit 3.4, steht in beiden Bereichen) */
function prfInfo(k){
  const a = '<b>📋 Internes Audit:</b> Kennen die <b>Mitarbeiter</b> das Handbuch? Kollegen befragen sich zu den Kapiteln.', s = '<b>🔍 Selbstinspektion:</b> Ist im <b>Betrieb</b> alles in Ordnung? Räume, Geräte und Unterlagen werden mit einer Checkliste geprüft.', go = (v, t) => viewOk(v) ? ` <a href="#" onclick="setView('${v}');return false">${t}</a>` : '';
  return `<div class="hint small prfinfo">${k === 'si' ? s + '<br>' + a + go('reads', 'Zu den Audits →') : a + '<br>' + s + go('si', 'Zur Selbstinspektion →')}</div>`;
}
function audHtml(){
  const R = canRelease(), p = audPeriodOf(today()), st = audState(), open = audOpen();
  const closed = data.audits.filter(r => r.closedAt).sort((a, b) => b.closedAt - a.closedAt);
  const stTxt = { run: 'läuft', late: 'läuft – <b style="color:var(--red)">Frist überschritten</b>', ok: '✓ durchgeführt', due: 'noch nicht begonnen – fällig bis ' + fmtDate(audPeriodEnd(p)) }[st];
  const latestPlan = closed.find(r => r.kind === 'plan');
  const newcomers = latestPlan && !open.some(r => r.kind === 'plan') ? activePeople().filter(x => !latestPlan.people.some(y => y.id === x.id) && !data.audits.some(o => o.kind === 'neu' && (o.createdAt || 0) >= (latestPlan.createdAt || 0) && o.people.some(y => y.id === x.id))) : [];
  return `<div class="secthd">📋 Interne Audits</div>
  <div class="card"><div class="row"><h2 style="margin:0;flex:1">📋 Interne Audits ${helpBtn('audit')}</h2>
    ${R ? `<button class="btn gold" id="audStart" onclick="audStartDlg('plan')">▶️ ${data.audits.some(r => audCovers(r, p)) ? 'Nächstes Regelaudit starten' : 'Audit ' + esc(audPeriodLabel(p)) + ' starten'}</button>
      <button class="btn ghost small" onclick="audStartDlg('extra')">➕ Außerplanmäßiges Audit</button><button class="btn ghost small" onclick="audStartDlg('neu')">👤 Audit für neue Mitarbeiter</button>` : ''}
    ${canEdit() ? `<button class="btn ghost small" id="audQBtn" onclick="audSub='fragen';render();window.scrollTo(0,0)">❓ Auditfragen (${audQActive().length})</button>` : ''}</div>
    ${prfInfo('aud')}
    <p class="small muted" style="margin-bottom:6px">So einfach geht's: Die Mitarbeiter <b>auditieren sich gegenseitig</b>. Ein Kollege stellt die Fragen zu einem Kapitel, danach wird das Kapitel beim Namen der befragten Person <b>abgehakt</b>. Die Leitung prüft am Ende nur die Übersicht und schließt das Audit ab. Zum Schluss die <b>Unterschriftenliste</b> drucken und unterschreiben lassen.</p>
    <div class="row small" style="gap:14px"><span>Regelaudit <b>${esc(audPeriodLabel(p))}</b>: ${stTxt}</span>
      ${R ? `<label class="nw">Rhythmus: <select id="audFreq" data-nokeep="1" onchange="setAudPerYear(this.value)"><option value="1" ${audPerYear() === 1 ? 'selected' : ''}>1× jährlich</option><option value="2" ${audPerYear() === 2 ? 'selected' : ''}>2× jährlich (halbjährlich)</option></select></label>` : `<span class="muted">Rhythmus: ${audPerYear() === 2 ? '2× jährlich' : '1× jährlich'}</span>`}</div>
    ${!audQActive().length && canEdit() ? (data.auditQ.length ? `<div class="warn">Alle Auditfragen sind <b>archiviert</b> – im Audit erscheinen deshalb keine Fragen. Bitte unter <b>„❓ Auditfragen“</b> Fragen wiederherstellen oder neue anlegen.</div>` : `<div class="warn">Es sind noch <b>keine Auditfragen</b> hinterlegt. Bitte auf <b>„❓ Auditfragen“</b> klicken und die Datei „Auditfragen“ hochladen.</div>`) : ''}
    ${newcomers.length && R ? `<div class="okbox">👤 Neu seit dem letzten Audit: <b>${newcomers.map(x => esc(x.name)).join(', ')}</b>. <button class="btn small green" onclick="audStartDlg('neu',{people:${esc(JSON.stringify(newcomers.map(x => x.id)))}})">Audit für neue Mitarbeiter anlegen</button></div>` : ''}
  </div>
  ${open.length ? open.map(audRunHtml).join('') : `<div class="card"><p class="empty">Zurzeit läuft kein Audit.${R ? ' Zum Starten oben auf „▶️ … starten“ klicken.' : ''}</p></div>`}
  ${closed.length ? `<div class="card"><details id="audClosed"><summary><b>🗂️ Abgeschlossene Audits (${closed.length})</b></summary>
    <table class="lst" style="margin-top:8px"><tbody>${closed.map(r => { const s = audStats(r);
      return `<tr><td><b>${esc(audTitle(r))}</b><div class="small muted">${esc(AUD_KIND[r.kind] || '')} · abgeschlossen am ${fmtTs(r.closedAt)}${r.closedBy ? ' von ' + esc(r.closedBy) : ''}</div></td>
      <td class="nw small">${s.done} von ${s.need} erledigt${s.abw ? ` · <span class="badge red">${s.abw} Abweichung${s.abw > 1 ? 'en' : ''}</span>` : ' · <span class="badge green">keine Abweichung</span>'}</td>
      <td class="nw"><button class="btn ghost small" onclick="audPrintDlg(${jsq(r.id)})">🖨️ Drucken</button>${lead() ? `<button class="btn ghost small" onclick="audReopen(${jsq(r.id)})">↩️ Wieder öffnen</button>` : ''}</td></tr>`; }).join('')}</tbody></table></details></div>` : ''}`;
}
function audRunHtml(r){
  const R = canRelease(), s = audStats(r), ppl = audPeople(r).filter(p => !p.off);
  if (audPerson[r.id] && !ppl.some(p => p.id === audPerson[r.id])) delete audPerson[r.id];
  const sel = audPerson[r.id] ? personById(audPerson[r.id]) : null;
  const missing = r.kind === 'plan' ? activePeople().filter(p => !r.people.some(x => x.id === p.id)) : [];
  const late = r.due && r.due < today();
  return `<div class="card aud" id="aud_${esc(r.id)}"><div class="row"><div style="flex:1"><h2 style="margin:0">${esc(audTitle(r))}</h2>
      <div class="small muted">${esc(AUD_KIND[r.kind] || '')} · begonnen am ${fmtDate(r.start)}${r.due ? ' · <span ' + (late ? 'style="color:var(--red);font-weight:700"' : '') + '>fertig bis ' + fmtDate(r.due) + '</span>' : ''} · ${r.chapters.length} Kapitel · ${ppl.length} Mitarbeiter</div></div>
    <button class="btn ghost small" onclick="audPrintDlg(${jsq(r.id)})">🖨️ Drucken</button>
    ${R ? `<button class="btn ghost small" onclick="audStartDlg(${jsq(r.kind)},{edit:${jsq(r.id)}})">⚙️ Ändern</button><button class="btn green small" onclick="audCloseDlg(${jsq(r.id)})">✅ Prüfen und abschließen</button>` : ''}
    ${lead() ? `<button class="btn danger small" title="Audit löschen" onclick="audDel(${jsq(r.id)})">🗑️</button>` : ''}</div>
    <div class="row" style="margin:10px 0 4px"><div class="bar" style="flex:1"><i style="width:${s.pct}%"></i></div><span class="small nw"><b>${s.done}</b> von ${s.need} Kapitel-Audits erledigt (${s.pct} %)${s.abw ? ` · <span class="badge red">${s.abw} Abweichung${s.abw > 1 ? 'en' : ''}</span>` : ''}</span></div>
    ${r.reason && r.kind !== 'plan' ? `<p class="small" style="margin:4px 0"><b>Anlass:</b> ${esc(r.reason)}</p>` : ''}
    ${missing.length && canEdit() ? `<div class="okbox small">👤 Noch nicht in diesem Audit: ${missing.map(p => `<b>${esc(p.name)}</b> <button class="btn small green" onclick="audAddPerson(${jsq(r.id)},${jsq(p.id)})">➕ aufnehmen</button>`).join(' ')}<br><span class="muted">Zum Beispiel neue Mitarbeiter, die mitten im Jahr dazukommen. Sie bekommen dieselben Kapitel und einen eigenen Nachweis (🖨️ Drucken → Einzelnachweis).</span></div>` : ''}
    <p class="small muted" style="margin:12px 0 6px">Wer wird auditiert? <b>Bitte auf den eigenen Namen klicken:</b></p>
    <div class="chips">${ppl.map(p => { const x = s.per[p.id] || { need: 0, done: 0 }, full = x.done >= x.need;
      return `<button class="chip ${sel && sel.id === p.id ? 'sel' : full ? 'ok' : ''}" onclick="audPerson[${jsq(r.id)}]=${jsq(p.id)};render()">${esc(p.name)} <span class="small">${full ? '✓' : x.done + '/' + x.need}</span></button>`; }).join('') || '<span class="muted">Keine Teilnehmer.</span>'}</div>
    ${sel ? audListHtml(r, sel) : ''}
    ${R ? audMatrixHtml(r) : ''}
  </div>`;
}
function audListHtml(r, p){
  const chs = r.chapters.filter(ch => audApplies(ch, p)), rp = r.people.find(x => x.id === p.id) || {};
  if (!chs.length) return `<p class="empty">Für ${esc(p.name)} sind in diesem Audit keine Kapitel vorgesehen.</p>`;
  const openN = chs.filter(ch => !audTick(r, p.id, ch.id)).length;
  return `<div class="audlist" id="audl_${esc(r.id)}">
    <div class="row" style="margin:14px 0 6px"><h3 style="margin:0;flex:1">Kapitel für ${esc(p.name)}${posOf(p) ? ' <span class="small muted">(' + esc(POS[posOf(p)]) + ')</span>' : ''}${rp.late ? ' <span class="badge draft">nachträglich aufgenommen am ' + fmtTs(rp.added) + '</span>' : ''}</h3>
      ${openN ? `<label class="chk small nw"><input type="checkbox" data-nokeep="1" onclick="document.querySelectorAll('#audl_${esc(r.id)} .audC').forEach(c=>c.checked=this.checked)"> alle offenen auswählen</label>` : `<span class="badge green">✓ alles auditiert</span>`}</div>
    ${chs.map(ch => { const t = audTick(r, p.id, ch.id), qs = audQOf(audChNo(r, ch)), did = 'audq_' + r.id + '_' + p.id + '_' + ch.id;
      return `<div class="audch ${t ? (t.res === 'abw' ? 'abw' : 'ok') : ''}">
        <div class="audrow">${t ? `<span class="audst">${t.res === 'abw' ? '⚠️' : '✅'}</span>` : `<input type="checkbox" class="audC" data-nokeep="1" value="${esc(ch.id)}" title="auswählen">`}
          <span class="audt">${esc(audChLabel(r, ch))}</span>
          <span class="small ${t ? '' : 'muted'} audinfo">${t ? `${t.res === 'abw' ? '<b style="color:var(--red)">Abweichung</b> · ' : ''}${fmtDate(t.date)} · Auditor/in: ${esc(t.by)}` : 'noch offen'}</span>
          ${t ? `<button class="btn ghost small" title="Haken zurücknehmen" onclick="audUntick(${jsq(r.id)},${jsq(p.id)},${jsq(ch.id)})">↩️</button>` : `<button class="btn green small" onclick="audTickDlg(${jsq(r.id)},${jsq(p.id)},[${jsq(ch.id)}])">✓ Abhaken</button>`}</div>
        ${t && t.note ? `<div class="small audnote">📝 ${esc(t.note)}</div>` : ''}
        <details id="${esc(did)}" class="audq"><summary>❓ ${qs.length ? qs.length + ' Frage' + (qs.length > 1 ? 'n' : '') + ' zu diesem Kapitel' : 'keine Fragen hinterlegt – Kapitel gemeinsam durchgehen'}</summary>
          ${qs.length ? `<ol>${qs.map(q => `<li><b>${esc(q.q)}</b>${q.hint ? `<div class="small muted">Soll: ${esc(q.hint)}</div>` : ''}</li>`).join('')}</ol>` : ''}
          ${byId(ch.id) && byId(ch.id).status === 'aktiv' ? `<p class="small" style="margin:4px 0 0"><a href="#" onclick="openDoc(${jsq(ch.id)});return false">📘 Kapitel im Handbuch öffnen</a></p>` : ''}</details>
      </div>`; }).join('')}
    ${openN ? `<div class="row" style="margin-top:10px"><button class="btn gold" onclick="audTickSel(${jsq(r.id)},${jsq(p.id)})">✓ Ausgewählte Kapitel abhaken</button><span class="small muted">Tipp: Mehrere Kapitel ankreuzen und auf einmal abhaken.</span></div>` : ''}
  </div>`;
}
function audMatrixHtml(r){
  const ppl = audPeople(r).filter(p => !p.off || Object.keys((r.ticks || {})[p.id] || {}).length), devs = audDevs(r);
  return `<details class="audmx" id="audmx_${esc(r.id)}"><summary><b>📊 Übersicht für die Leitung</b> <span class="small muted">(wer hat welches Kapitel? Abweichungen)</span></summary>
    ${r.chapters.length && ppl.length ? `<div class="mx" style="margin-top:8px"><table><thead><tr><th class="dn">Kapitel</th>${ppl.map(p => `<th title="${esc(p.name)}">${esc(p.short || p.name.slice(0, 3))}</th>`).join('')}</tr></thead><tbody>
      ${r.chapters.map(ch => `<tr><td class="dn" title="${esc(audChLabel(r, ch))}">${esc(audChLabel(r, ch))}</td>${ppl.map(p => { if (!audApplies(ch, p)) return '<td class="n" title="nicht vorgesehen">·</td>'; const t = audTick(r, p.id, ch.id);
        return t ? `<td class="${t.res === 'abw' ? 'o' : 'y'}" title="${esc(p.name)}: ${fmtDate(t.date)}, Auditor/in ${esc(t.by)}${t.note ? ' – ' + esc(t.note) : ''}">${t.res === 'abw' ? '⚠' : '✓'}</td>` : `<td title="${esc(p.name)}: offen">–</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="small muted">✓ auditiert · ⚠ Abweichung · – noch offen · · für diese Position nicht vorgesehen</p>` : '<p class="empty">Keine Kapitel oder Teilnehmer.</p>'}
    <h3>⚠️ Abweichungen (${devs.length})</h3>
    ${devs.length ? `<table class="lst"><tbody>${devs.map(d => `<tr><td><b>${esc(audChLabel(r, d.ch))}</b><div class="small">${esc(d.p.name)} · ${fmtDate(d.t.date)} · Auditor/in ${esc(d.t.by)}</div><div class="small">📝 ${esc(d.t.note || '')}</div></td>
      <td class="nw">${d.m ? `<a href="#" onclick="msShow(${jsq(d.m.id)});return false">🛠️ ${esc(d.m.title)}</a> <span class="badge ${d.m.status === 'offen' ? 'red' : 'green'}">${esc(MS_ST[d.m.status] || d.m.status)}</span>` : `<button class="btn gold small" onclick="audMs(${jsq(r.id)},${jsq(d.p.id)},${jsq(d.ch.id)})">🛠️ Maßnahme anlegen</button>`}</td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Keine Abweichungen. 👍</p>'}
  </details>`;
}

/* ---------- Abhaken ---------- */
function audTickSel(rid, pid){
  const ids = [...document.querySelectorAll('#audl_' + rid + ' .audC:checked')].map(c => c.value);
  if (!ids.length) return alertBox('Nichts ausgewählt', 'Bitte zuerst bei den Kapiteln links das Kästchen anklicken – oder direkt beim Kapitel auf „✓ Abhaken“.');
  audTickDlg(rid, pid, ids);
}
function audTickDlg(rid, pid, ids){
  const r = audById(rid), p = personById(pid); if (!r || !p || r.closedAt) return;
  const chs = r.chapters.filter(ch => ids.includes(ch.id));
  const last = lsGet('audBy') || '';
  dialog('✓ Als auditiert abhaken', `<p style="margin-top:0">Auditierte Person: <b>${esc(p.name)}</b><br>${chs.length === 1 ? 'Kapitel' : chs.length + ' Kapitel'}: ${chs.map(ch => esc(audChLabel(r, ch))).join(' · ')}</p>
    <div class="grid g2"><div><label>Auditor/in (wer hat die Fragen gestellt?) *</label><input id="atBy" list="atPpl" maxlength="80" value="${esc(last && last.indexOf(p.name) < 0 ? last : '')}" placeholder="Name oder Kürzel"><datalist id="atPpl">${pplOptions(p.id)}</datalist></div>
      <div><label>Datum</label><input id="atD" type="date" value="${today()}" max="${today()}"></div></div>
    <label style="margin-top:12px">Ergebnis</label>
    <label class="chk"><input type="radio" name="atR" value="ok" checked> <span>✅ <b>In Ordnung</b> – Inhalte bekannt und werden so umgesetzt</span></label>
    <label class="chk"><input type="radio" name="atR" value="abw"> <span>⚠️ <b>Abweichung</b> – etwas wird anders gemacht, ist unklar oder fehlt</span></label>
    <label style="margin-top:10px">Bemerkung <span class="small muted">(bei Abweichung bitte kurz beschreiben)</span></label><textarea id="atN" rows="2" maxlength="600"></textarea>
    <p class="small muted" style="margin-bottom:0">🔒 Bitte keine Patientennamen oder Gesundheitsdaten eintragen.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['✓ Abhaken', 'green', () => {
      const by = document.getElementById('atBy').value.trim(), date = document.getElementById('atD').value || today(), res = document.querySelector('input[name="atR"]:checked').value, note = document.getElementById('atN').value.trim();
      if (!by) return document.getElementById('atBy').focus();
      const low = by.toLowerCase();
      if (low === p.name.toLowerCase() || (p.short && (low === p.short.toLowerCase() || low === (p.name + ' (' + p.short + ')').toLowerCase()))) return alertBox('Bitte einen Kollegen eintragen', 'Beim Audit stellt ein <b>Kollege</b> die Fragen – man auditiert sich nicht selbst. Bitte tragen Sie als Auditor/in die Person ein, die Sie befragt hat.');
      if (res === 'abw' && !note) { document.getElementById('atN').focus(); return flash('Bitte die Abweichung kurz beschreiben'); }
      if (date > today()) return flash('Das Datum darf nicht in der Zukunft liegen');
      lsSet('audBy', by); closeDlg();
      mutate(d => {
        const x = d.audits.find(y => y.id === rid); if (!x || x.closedAt) return false;
        x.ticks ||= {}; x.ticks[pid] ||= {};
        let n = 0; for (const id of ids) if (x.chapters.some(c => c.id === id)) { x.ticks[pid][id] = { at: Date.now(), date, by: by.slice(0, 80), res, ...(note ? { note: note.slice(0, 600) } : {}), pc: PC }; n++; }
        if (!n) return false;
        logAdd(d, audTitle(x) + ': ' + p.name + ' – ' + n + ' Kapitel auditiert' + (res === 'abw' ? ' (Abweichung)' : '') + ', Auditor/in ' + by);
      }).then(() => { if (lastSaveOk) flash(res === 'abw' ? '✓ Gespeichert – die Leitung sieht die Abweichung' : '✓ Abgehakt'); });
    }]], true);
  setTimeout(() => { const el = document.getElementById('atBy'); if (el && !el.value) el.focus(); }, 50);
}
function audUntick(rid, pid, cid){
  const r = audById(rid), p = personById(pid); if (!r || !p || r.closedAt) return;
  const ch = r.chapters.find(c => c.id === cid); if (!ch) return;
  dialog('↩️ Haken zurücknehmen?', `<p style="margin-top:0">Bei <b>${esc(p.name)}</b> wird „${esc(audChLabel(r, ch))}“ wieder auf „offen“ gesetzt.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['↩️ Zurücknehmen', 'danger', () => { closeDlg();
      mutate(d => { const x = d.audits.find(y => y.id === rid); if (!x || x.closedAt || !x.ticks || !x.ticks[pid] || !x.ticks[pid][cid]) return false; delete x.ticks[pid][cid]; logAdd(d, audTitle(x) + ': Haken zurückgenommen – ' + p.name + ', ' + (ch.no || ch.title)); });
    }]]);
}
function audAddPerson(rid, pid){
  const p = personById(pid); if (!p || !canEdit()) return;
  mutate(d => { const x = d.audits.find(y => y.id === rid); if (!x || x.closedAt || x.people.some(y => y.id === pid)) return false; x.people.push({ id: pid, added: Date.now(), late: true }); logAdd(d, audTitle(x) + ': ' + p.name + ' nachträglich aufgenommen'); })
    .then(() => { if (lastSaveOk) { audPerson[rid] = pid; render(); flash('✓ ' + p.name + ' ist jetzt im Audit'); } });
}
function audMs(rid, pid, cid){
  const r = audById(rid), p = personById(pid); if (!r || !p) return;
  const ch = r.chapters.find(c => c.id === cid), t = audTick(r, pid, cid); if (!ch || !t) return;
  msDlg(null, { src: 'audit', audit: rid, ap: pid, ad: cid, why: 'Internes Audit (' + audTitle(r) + '), Kapitel ' + audChLabel(r, ch) + ': ' + (t.note || 'Abweichung') });
}
function setAudPerYear(v){ mutate(d => { if (+v === 2) d.settings.auditPerYear = 2; else delete d.settings.auditPerYear; logAdd(d, 'Interne Audits: ' + (+v === 2 ? '2× jährlich' : '1× jährlich')); }).then(() => flash('✓ Gespeichert')); }

/* ---------- Audit starten / ändern ---------- */
function audStartDlg(kind, opt){
  if (!canRelease()) return;
  opt = opt || {};
  const ed = opt.edit ? audById(opt.edit) : null; if (opt.edit && (!ed || ed.closedAt)) return;
  if (ed) kind = ed.kind;
  const caps = audCaps();
  if (!caps.length) return alertBox('Noch keine Kapitel', 'Im Handbuch gibt es noch keine Kapitel. Bitte zuerst das QM-Handbuch einlesen.');
  if (!activePeople().length) return alertBox('Noch keine Mitarbeiter', 'Bitte zuerst unter ⚙️ Einstellungen → Mitarbeiter die Mitarbeiter eintragen.');
  const AR = S().auditRoles || {};
  const base = kind === 'neu' ? (opt.base ? audById(opt.base) : [...data.audits].filter(r => r.kind === 'plan').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0]) : null;
  // Kapitel vorbelegen
  const pre = {};
  for (const c of caps) {
    let inc, roles;
    if (ed) { const e = ed.chapters.find(x => x.id === c.id); inc = !!e; roles = e ? e.roles : null; }
    else if (kind === 'plan') { const a = AR[nk(c.no) || c.id]; inc = !(Array.isArray(a) && !a.length); roles = Array.isArray(a) && a.length ? a : null; }
    else if (kind === 'neu' && base) { const e = base.chapters.find(x => x.id === c.id); inc = !!e; roles = e ? e.roles : null; }
    else if (kind === 'neu') { const a = AR[nk(c.no) || c.id]; inc = !(Array.isArray(a) && !a.length); roles = Array.isArray(a) && a.length ? a : null; }
    else inc = (opt.chapters || []).includes(c.id);
    pre[c.id] = { inc, roles: roles && roles.length ? roles : POS_KEYS };
  }
  // Zeitraum für Regelaudits
  let periods = [];
  if (kind === 'plan' && !ed) { let p = audPeriodOf(today()); for (let i = 0; i < 6 && periods.length < 2; i++) { if (!data.audits.some(r => audCovers(r, p))) periods.push(p); p = audNextPeriod(p); } }
  if (kind === 'plan' && !ed && !periods.length) return alertBox('Schon geplant', 'Für die nächsten Zeiträume gibt es bereits Regelaudits.');
  const prePpl = ed ? ed.people.map(x => x.id) : opt.people || (kind === 'neu' ? [] : activePeople().map(p => p.id));
  const dueDef = ed ? ed.due : kind === 'plan' ? audPeriodEnd(periods[0]) : addMonths(today(), 1);
  const title = ed ? '⚙️ Audit ändern' : kind === 'plan' ? '▶️ Regelaudit starten' : kind === 'neu' ? '👤 Audit für neue Mitarbeiter' : '➕ Außerplanmäßiges Audit';
  dialog(title, `${kind === 'plan' && !ed ? `<p style="margin-top:0">Die Kapitel und Positionen sind wie beim letzten Mal vorausgewählt. Sie müssen normalerweise <b>nichts ändern</b> – einfach unten auf „Audit starten“ klicken.</p>` : ''}
    ${kind === 'neu' && !ed ? `<p style="margin-top:0">Für Mitarbeiter, die nach dem Regelaudit neu dazugekommen sind. Sie bekommen dieselben Kapitel wie beim letzten Regelaudit und einen eigenen Nachweis.</p>` : ''}
    ${kind === 'extra' && !ed ? `<p style="margin-top:0">Zum Beispiel nach einem Fehler, einer Beschwerde, einer Gesetzesänderung oder zur Kontrolle, ob eine Maßnahme gewirkt hat (Nachaudit). Wählen Sie nur die <b>betroffenen Kapitel</b>.</p>` : ''}
    <div class="grid g2">
      ${kind === 'plan' ? (ed ? `<div><label>Zeitraum</label><input value="${esc(audPeriodLabel({ year: ed.year, half: ed.half || 0 }))}" disabled></div>` : `<div><label>Zeitraum</label><select id="asPer" onchange="const o=this.selectedOptions[0];document.getElementById('asDue').value=o.dataset.end">${periods.map((p, i) => `<option value="${p.year}|${p.half}" data-end="${audPeriodEnd(p)}" ${i === 0 ? 'selected' : ''}>${esc(audPeriodLabel(p))}</option>`).join('')}</select></div>`)
        : (kind === 'extra' || kind === 'nach') ? `<div><label>Art</label><select id="asKind"><option value="extra" ${kind === 'extra' ? 'selected' : ''}>Außerplanmäßiges Audit</option><option value="nach" ${kind === 'nach' ? 'selected' : ''}>Nachaudit (Wirksamkeit einer Maßnahme prüfen)</option></select></div>` : '<div></div>'}
      <div><label>Fertig bis</label><input id="asDue" type="date" value="${esc(dueDef || '')}"></div></div>
    ${kind !== 'plan' ? `<label style="margin-top:10px">Anlass ${kind === 'neu' ? '' : '*'}</label><input id="asWhy" maxlength="200" value="${esc(ed ? ed.reason || '' : kind === 'neu' ? 'Einarbeitung neuer Mitarbeiter' : opt.reason || '')}" placeholder="${kind === 'neu' ? '' : 'z. B. Verwechslung bei der Abgabe am 12.03.'}">` : ''}
    <h3 style="margin:14px 0 4px">Kapitel <span class="small muted">– und welche Positionen dazu befragt werden</span></h3>
    <div class="row small" style="margin-bottom:4px"><a href="#" onclick="document.querySelectorAll('.asC').forEach(c=>c.checked=true);return false">alle</a><a href="#" onclick="document.querySelectorAll('.asC').forEach(c=>c.checked=false);return false">keine</a></div>
    <div class="asbox"><table class="lst astab"><thead><tr><th></th><th>Kapitel</th>${POS_KEYS.map(k => `<th class="c" title="${esc(POS[k])}">${esc(POS_SH[k])}</th>`).join('')}</tr></thead><tbody>
      ${caps.map(c => `<tr><td><input type="checkbox" class="asC" value="${esc(c.id)}" ${pre[c.id].inc ? 'checked' : ''}></td><td>${esc(docLabel(c))}${!c.v ? ' <span class="badge draft">noch nicht freigegeben</span>' : ''}</td>
        ${POS_KEYS.map(k => `<td class="c"><input type="checkbox" class="asR" data-c="${esc(c.id)}" value="${k}" ${pre[c.id].roles.includes(k) ? 'checked' : ''} title="${esc(POS[k])}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="small muted" style="margin:4px 0 0">Apo = Apotheker/in, PTA, PKA, Sonst. = Sonstige. Mitarbeiter ohne eingetragene Position bekommen alle angekreuzten Kapitel. Die Position stellen Sie unter ⚙️ Einstellungen → Mitarbeiter ein.</p>
    <h3 style="margin:14px 0 4px">Teilnehmer</h3>
    <div class="row small" style="margin-bottom:4px"><a href="#" onclick="document.querySelectorAll('.asP').forEach(c=>c.checked=true);return false">alle</a><a href="#" onclick="document.querySelectorAll('.asP').forEach(c=>c.checked=false);return false">keine</a></div>
    <div class="sichk">${activePeople().map(p => `<label class="chk small"><input type="checkbox" class="asP" value="${esc(p.id)}" ${prePpl.includes(p.id) ? 'checked' : ''}> <span>${esc(p.name)}${posOf(p) ? ' <span class="muted">(' + esc(POS[posOf(p)]) + ')</span>' : ''}</span></label>`).join('')}</div>`,
    [['Abbrechen', 'ghost', closeDlg], [ed ? '💾 Speichern' : '▶️ Audit starten', 'gold', () => {
      const chs = caps.filter(c => document.querySelector('.asC[value="' + c.id + '"]').checked).map(c => {
        const roles = [...document.querySelectorAll('.asR[data-c="' + c.id + '"]:checked')].map(x => x.value);
        return { id: c.id, no: c.no || '', title: c.title, roles: roles.length === POS_KEYS.length ? [] : roles };
      });
      const ppl = [...document.querySelectorAll('.asP:checked')].map(x => x.value);
      if (!chs.length) return alertBox('Bitte Kapitel wählen', 'Bitte mindestens ein Kapitel ankreuzen.');
      if (chs.some(c => !c.roles.length && [...document.querySelectorAll('.asR[data-c="' + c.id + '"]:checked')].length === 0)) return alertBox('Bitte Positionen prüfen', 'Bei einem angekreuzten Kapitel ist keine Position ausgewählt. Bitte mindestens eine Position ankreuzen (oder das Kapitel abwählen).');
      if (!ppl.length) return alertBox('Bitte Teilnehmer wählen', 'Bitte mindestens einen Mitarbeiter ankreuzen.');
      const due = document.getElementById('asDue').value, whyEl = document.getElementById('asWhy'), why = whyEl ? whyEl.value.trim() : '';
      const k2 = document.getElementById('asKind') ? document.getElementById('asKind').value : kind;
      if ((k2 === 'extra' || k2 === 'nach') && !why) return whyEl.focus();
      let per = null;
      if (kind === 'plan' && !ed) { const [y, h] = document.getElementById('asPer').value.split('|').map(Number); per = { year: y, half: h }; }
      // Positionen je Kapitel für das nächste Regelaudit merken
      const roleMap = {}; if (k2 === 'plan' || k2 === 'neu') for (const c of caps) { const e = chs.find(x => x.id === c.id); roleMap[nk(c.no) || c.id] = e ? (e.roles.length ? e.roles : null) : []; }
      closeDlg();
      const now = Date.now(); let newId = '';
      mutate(d => {
        if ((k2 === 'plan' || k2 === 'neu') && Object.keys(roleMap).length) { const m = d.settings.auditRoles && typeof d.settings.auditRoles === 'object' ? d.settings.auditRoles : {}; for (const [k, v] of Object.entries(roleMap)) { if (v === null) delete m[k]; else m[k] = v; } d.settings.auditRoles = m; }
        if (ed) {
          const x = d.audits.find(y => y.id === ed.id); if (!x || x.closedAt) return false;
          x.chapters = chs; x.due = due; if (x.kind !== 'plan') { x.kind = k2; x.reason = why; }
          const old = new Set(x.people.map(y => y.id));
          x.people = [...x.people.filter(y => ppl.includes(y.id)), ...ppl.filter(id => !old.has(id)).map(id => ({ id, added: now, late: true }))];
          logAdd(d, 'Audit geändert: ' + audTitle(x)); return;
        }
        if (per && d.audits.some(r => audCovers(r, per))) return false;
        newId = uid('a');
        const x = { id: newId, kind: k2, ...(per ? { year: per.year, half: per.half } : {}), start: today(), due, ...(why ? { reason: why } : {}), chapters: chs, people: ppl.map(id => ({ id, added: now })), ticks: {}, createdAt: now, createdBy: whoAmI() };
        d.audits.push(x); logAdd(d, 'Audit gestartet: ' + audTitle(x) + ' (' + chs.length + ' Kapitel, ' + ppl.length + ' Mitarbeiter)');
      }).then(() => { if (lastSaveOk) { flash(ed ? '✓ Gespeichert' : '✓ Audit gestartet – die Mitarbeiter können jetzt abhaken'); if (newId) setTimeout(() => document.getElementById('aud_' + newId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100); } });
    }]], true);
}

/* ---------- Abschließen / Wieder öffnen / Löschen ---------- */
function audCloseDlg(rid){
  const r = audById(rid); if (!r || r.closedAt || !canRelease()) return;
  const s = audStats(r), devs = audDevs(r), noMs = devs.filter(d => !d.m);
  const miss = audPeople(r).filter(p => !p.off).map(p => [p, (s.per[p.id] || { need: 0, done: 0 })]).filter(([, x]) => x.done < x.need);
  const def = (s.abw ? 'Audit durchgeführt. ' + s.abw + (s.abw > 1 ? ' Abweichungen' : ' Abweichung') + ' festgestellt; Korrektur- und Vorbeugemaßnahmen siehe Maßnahmenliste.' : 'Audit durchgeführt. Keine Abweichungen festgestellt.') + (miss.length ? ' Nicht alle Kapitel wurden auditiert (siehe Bericht).' : '');
  dialog('✅ Audit prüfen und abschließen', `<p style="margin-top:0"><b>${esc(audTitle(r))}</b><br>${s.done} von ${s.need} Kapitel-Audits erledigt (${s.pct} %) · ${s.abw} Abweichung${s.abw === 1 ? '' : 'en'}</p>
    ${miss.length ? `<div class="warn"><b>Noch nicht vollständig:</b> ${miss.map(([p, x]) => esc(p.name) + ' (' + (x.need - x.done) + ' offen)').join(', ')}.<br>Sie können trotzdem abschließen – die offenen Kapitel stehen dann im Bericht als „nicht auditiert“.</div>` : '<div class="okbox">✓ Alle Kapitel wurden auditiert.</div>'}
    ${noMs.length ? `<div class="warn">⚠️ ${noMs.length} Abweichung${noMs.length > 1 ? 'en haben' : ' hat'} noch <b>keine Maßnahme</b>. Tipp: Abbrechen → „📊 Übersicht für die Leitung“ → „🛠️ Maßnahme anlegen“.</div>` : ''}
    <div class="grid g2"><div><label>Geprüft und abgeschlossen von *</label><input id="acBy" value="${esc(relByDefault())}" maxlength="80"></div><div></div></div>
    <label style="margin-top:10px">Ergebnis / Bewertung (steht im Auditbericht)</label><textarea id="acS" rows="3" maxlength="2000">${esc(def)}</textarea>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="acOk"> <span>Ich habe die Ergebnisse geprüft.</span></label>`,
    [['Abbrechen', 'ghost', closeDlg], ['✅ Abschließen', 'green', () => {
      const by = document.getElementById('acBy').value.trim(), sum = document.getElementById('acS').value.trim();
      if (!by) return document.getElementById('acBy').focus();
      if (!document.getElementById('acOk').checked) return flash('Bitte bestätigen: „Ich habe die Ergebnisse geprüft.“');
      lsSet('lastBy', by); closeDlg();
      mutate(d => {
        const x = d.audits.find(y => y.id === rid); if (!x || x.closedAt) return false;
        x.chapters.forEach(c => { const doc = d.docs.find(y => y.id === c.id); if (doc && doc.status === 'aktiv') { c.no = doc.no || ''; c.title = doc.title; } });
        Object.assign(x, { closedAt: Date.now(), closedBy: by, summary: sum, complete: !miss.length });
        logAdd(d, 'Audit abgeschlossen: ' + audTitle(x));
      }).then(() => { if (lastSaveOk) { flash('✓ Audit abgeschlossen'); setTimeout(() => audPrintDlg(rid, true), 300); } });
    }]], true);
}
function audReopen(rid){
  const r = audById(rid); if (!r || !lead()) return;
  dialog('↩️ Audit wieder öffnen?', `<p style="margin-top:0">„${esc(audTitle(r))}“ wird wieder geöffnet, damit noch Kapitel abgehakt oder Haken korrigiert werden können. Danach bitte erneut abschließen.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['↩️ Wieder öffnen', 'gold', () => { closeDlg(); mutate(d => { const x = d.audits.find(y => y.id === rid); if (!x) return false; delete x.closedAt; delete x.closedBy; delete x.complete; logAdd(d, 'Audit wieder geöffnet: ' + audTitle(x)); }); }]]);
}
function audDel(rid){
  const r = audById(rid); if (!r || !lead()) return;
  const n = Object.values(r.ticks || {}).reduce((a, t) => a + Object.keys(t).length, 0);
  dialog('🗑️ Audit löschen?', `<p style="margin-top:0">„${esc(audTitle(r))}“ wird <b>endgültig gelöscht</b>${n ? ' – mit <b>' + n + ' Haken</b> der Mitarbeiter' : ''}. Nur für versehentlich angelegte Audits!</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['🗑️ Löschen', 'danger', () => { closeDlg(); mutate(d => { const b = d.audits.length; d.audits = d.audits.filter(x => x.id !== rid); if (d.audits.length === b) return false; logAdd(d, 'Audit gelöscht: ' + audTitle(r)); }); }]]);
}

/* ---------- Drucken ---------- */
function audPrintDlg(rid, after){
  const r = audById(rid); if (!r) return;
  const ppl = audPeople(r).filter(p => !p.off || Object.keys((r.ticks || {})[p.id] || {}).length);
  dialog('🖨️ Audit drucken', `${after ? '<div class="okbox" style="margin-top:0">✓ Das Audit ist abgeschlossen. Bitte jetzt die <b>Unterschriftenliste</b> und den <b>Auditbericht</b> drucken und in den Auditordner legen.</div>' : `<p style="margin-top:0"><b>${esc(audTitle(r))}</b></p>`}
    <div class="audpr">
      <button class="btn gold" id="apSig" onclick="closeDlg();audPrint(${jsq(rid)},'sig')">📝 Unterschriftenliste<small>Jeder Mitarbeiter unterschreibt, dass er auditiert wurde</small></button>
      <button class="btn ghost" id="apRep" onclick="closeDlg();audPrint(${jsq(rid)},'rep')">📄 Auditbericht<small>Übersicht, Abweichungen, Maßnahmen, Bewertung</small></button>
      <button class="btn ghost" id="apChk" onclick="closeDlg();audPrint(${jsq(rid)},'chk')">❓ Fragen-Checkliste<small>zum Ausfüllen auf Papier</small></button>
    </div>
    <h3 style="margin:14px 0 4px">👤 Einzelnachweis</h3><p class="small muted" style="margin:0 0 6px">Ein Blatt je Mitarbeiter mit allen Kapiteln und Unterschriftsfeldern – z. B. für neue Mitarbeiter.</p>
    <div class="row"><select id="apPer" style="flex:1"><option value="">Alle Mitarbeiter (je eine Seite)</option>${ppl.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select><button class="btn ghost" id="apOne" onclick="const v=document.getElementById('apPer').value;closeDlg();audPrint(${jsq(rid)},'one',v)">🖨️ Einzelnachweis</button></div>`,
    [['Schließen', 'ghost', closeDlg]]);
}
const AUD_PCSS = `<style>
  @page land{size:A4 landscape;margin:14mm 14mm 18mm 14mm}
  .land{page:land}
  .body table.au{width:100%;font-size:9.5pt} .body table.au td,.body table.au th{padding:3px 6px}
  .body table.sig td.s{height:13mm;width:30%} .body table.sig td{vertical-align:middle}
  .body table.amx{font-size:8.5pt} .body table.amx th,.body table.amx td{text-align:center;padding:2px 3px} .body table.amx td.l,.body table.amx th.l{text-align:left}
  .body table.amx td.y{color:#166534;font-weight:700} .body table.amx td.o{color:#b91c1c;font-weight:700;background:#fdecea} .body table.amx td.n{color:#aaa}
  .sigrow{display:flex;gap:16mm;margin-top:16mm;break-inside:avoid} .sigrow div{flex:1;border-top:1px solid #333;padding-top:2mm;font-size:9pt;color:#444}
  .stmt{border:1.5px solid #b8975a;background:#faf6ee;padding:6px 10px;margin:8px 0 10px;font-size:10.5pt}
  .chkbox{display:inline-block;width:4mm;height:4mm;border:1px solid #333}
  .body .note{height:9mm}
</style>`;
function audMeta(r){
  return [['Apotheke', apoName()], ['Audit', audTitle(r)], ['Art', AUD_KIND[r.kind] || ''], ...(r.reason && r.kind !== 'plan' ? [['Anlass', r.reason]] : []),
    ['Begonnen', fmtDate(r.start) + (r.createdBy ? ' von ' + r.createdBy : '')], ['Fertig bis', fmtDate(r.due)],
    ['Status', r.closedAt ? 'abgeschlossen am ' + fmtTs(r.closedAt) + (r.closedBy ? ' von ' + r.closedBy : '') : 'läuft (Stand ' + fmtTsT(Date.now()) + ')']];
}
function metaTable(rows){ return `<table class="meta">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>`; }
function audPrint(rid, what, pid){
  const r = audById(rid); if (!r) return;
  const s = audStats(r), ppl = audPeople(r).filter(p => !p.off || Object.keys((r.ticks || {})[p.id] || {}).length);
  const fn = { sig: 'Unterschriftenliste', rep: 'Auditbericht', chk: 'Audit-Checkliste', one: 'Audit-Nachweis' }[what];
  let html = '';
  if (what === 'sig') {
    html = `<section class="doc first land"><h1 class="dt">Unterschriftenliste internes Audit</h1>${metaTable(audMeta(r))}
      <div class="stmt">Mit meiner Unterschrift bestätige ich, dass ich zu den aufgeführten Kapiteln des QM-Handbuchs <b>auditiert</b> wurde (Selbstinspektion nach § 2a ApBetrO).</div>
      <div class="body"><table class="au sig"><thead><tr><th>Nr.</th><th>Name</th><th>Position</th><th>Auditierte Kapitel</th><th>Datum</th><th>Unterschrift</th></tr></thead><tbody>
      ${ppl.map((p, i) => { const chs = r.chapters.filter(ch => audApplies(ch, p)), dn = chs.filter(ch => audTick(r, p.id, ch.id)), op = chs.filter(ch => !audTick(r, p.id, ch.id)), rp = r.people.find(x => x.id === p.id) || {};
        const last = dn.map(ch => audTick(r, p.id, ch.id).date).sort().pop();
        return `<tr><td>${i + 1}</td><td><b>${esc(p.name)}</b>${p.short ? ' (' + esc(p.short) + ')' : ''}${rp.late ? '<br><span style="font-size:8pt">nachträglich aufgenommen am ' + fmtTs(rp.added) + '</span>' : ''}${p.off ? '<br><span style="font-size:8pt">ausgeschieden</span>' : ''}</td><td>${esc(POS[posOf(p)] || '')}</td>
          <td style="font-size:8.5pt">${dn.length} von ${chs.length}: ${esc(dn.map(ch => audChNo(r, ch) || ch.title).join(', ')) || '–'}${op.length ? '<br><b>offen:</b> ' + esc(op.map(ch => audChNo(r, ch) || ch.title).join(', ')) : ''}</td><td class="nw">${last ? fmtDate(last) : ''}</td><td class="s"></td></tr>`; }).join('')}</tbody></table>
      <div class="sigrow"><div>Datum</div><div>Unterschrift Apothekenleitung</div><div>Unterschrift QM-Beauftragte/r</div></div></div></section>`;
  } else if (what === 'rep') {
    const devs = audDevs(r), auds = [...new Set(Object.values(r.ticks || {}).flatMap(t => Object.values(t).map(x => x.by)))].sort();
    const miss = []; for (const p of ppl) for (const ch of r.chapters) if (audApplies(ch, p) && !audTick(r, p.id, ch.id) && !p.off) miss.push([p, ch]);
    html = `<section class="doc first land"><h1 class="dt">Auditbericht – internes Audit</h1>${metaTable([...audMeta(r), ['Teilnehmer', ppl.length + ' Mitarbeiter'], ['Auditoren', auds.join(', ') || '–'], ['Ergebnis', s.done + ' von ' + s.need + ' Kapitel-Audits erledigt (' + s.pct + ' %), ' + s.abw + (s.abw === 1 ? ' Abweichung' : ' Abweichungen')]])}
      <div class="body"><h2>Bewertung</h2><p>${esc(r.summary || (r.closedAt ? '' : 'Das Audit läuft noch.')) || '–'}</p>
      <h2>Übersicht</h2><table class="amx"><thead><tr><th class="l">Kapitel</th>${ppl.map(p => `<th>${esc(p.short || p.name.slice(0, 3))}</th>`).join('')}</tr></thead><tbody>
      ${r.chapters.map(ch => `<tr><td class="l">${esc(audChLabel(r, ch))}</td>${ppl.map(p => { if (!audApplies(ch, p)) return '<td class="n">·</td>'; const t = audTick(r, p.id, ch.id); return t ? `<td class="${t.res === 'abw' ? 'o' : 'y'}">${t.res === 'abw' ? '⚠' : '✓'}</td>` : '<td>–</td>'; }).join('')}</tr>`).join('')}</tbody></table>
      <p style="font-size:8.5pt">✓ auditiert · ⚠ Abweichung · – nicht auditiert · · für diese Position nicht vorgesehen. Kürzel: ${ppl.map(p => esc((p.short || p.name.slice(0, 3)) + ' = ' + p.name)).join('; ')}</p>
      <h2>Abweichungen und Maßnahmen</h2>${devs.length ? `<table class="au"><thead><tr><th>Kapitel</th><th>Mitarbeiter</th><th>Feststellung</th><th>Auditor/in, Datum</th><th>Maßnahme</th></tr></thead><tbody>${devs.map(d => `<tr><td>${esc(audChLabel(r, d.ch))}</td><td>${esc(d.p.name)}</td><td>${esc(d.t.note || '')}</td><td>${esc(d.t.by)}, ${fmtDate(d.t.date)}</td><td>${d.m ? esc(d.m.title) + '<br><span style="font-size:8.5pt">' + esc(MS_ST[d.m.status] || '') + (d.m.due ? ', Frist ' + fmtDate(d.m.due) : '') + (d.m.who ? ', ' + esc(d.m.who) : '') + '</span>' : '<i>noch keine</i>'}</td></tr>`).join('')}</tbody></table>` : '<p>Keine Abweichungen festgestellt.</p>'}
      ${miss.length ? `<h2>Nicht auditiert</h2><p>${miss.map(([p, ch]) => esc(p.name + ': ' + (audChNo(r, ch) || ch.title))).join(' · ')}</p>` : ''}
      <div class="sigrow"><div>Datum</div><div>Unterschrift Apothekenleitung</div><div>Unterschrift QM-Beauftragte/r</div></div></div></section>`;
  } else if (what === 'one') {
    const list = pid ? ppl.filter(p => p.id === pid) : ppl;
    if (!list.length) return alertBox('Keine Teilnehmer', 'In diesem Audit sind keine Mitarbeiter.');
    html = list.map((p, i) => { const rp = r.people.find(x => x.id === p.id) || {}, chs = r.chapters.filter(ch => audApplies(ch, p));
      return `<section class="doc ${i === 0 ? 'first' : ''}"><h1 class="dt">Audit-Nachweis: ${esc(p.name)}</h1>${metaTable([['Mitarbeiter/in', p.name + (p.short ? ' (' + p.short + ')' : '')], ['Position', POS[posOf(p)] || '–'], ['Apotheke', apoName()], ['Audit', audTitle(r)], ...(rp.late ? [['Hinweis', 'Nachträglich in das Audit aufgenommen am ' + fmtTs(rp.added) + ' (z. B. neu eingestellt)']] : []), ['Stand', fmtTsT(Date.now())]])}
        <div class="body"><table class="au"><thead><tr><th>Kapitel</th><th>Datum</th><th>Auditor/in</th><th>Ergebnis</th><th>Bemerkung</th></tr></thead><tbody>
        ${chs.map(ch => { const t = audTick(r, p.id, ch.id); return `<tr><td>${esc(audChLabel(r, ch))}</td><td class="nw">${t ? fmtDate(t.date) : ''}</td><td>${t ? esc(t.by) : ''}</td><td>${t ? (t.res === 'abw' ? '⚠ Abweichung' : '✓ in Ordnung') : 'offen'}</td><td>${t && t.note ? esc(t.note) : ''}</td></tr>`; }).join('')}</tbody></table>
        <div class="stmt">Ich bestätige, dass ich zu den oben aufgeführten Kapiteln des QM-Handbuchs auditiert wurde.</div>
        <div class="sigrow"><div>Datum, Unterschrift ${esc(p.name)}</div><div>Unterschrift Auditor/in</div><div>Unterschrift Apothekenleitung / QMB</div></div></div></section>`; }).join('');
  } else if (what === 'chk') {
    html = audChecklistHtml(r.chapters.map(ch => ({ id: ch.id, label: audChLabel(r, ch), no: audChNo(r, ch) })), audTitle(r));
  }
  const nm = fn + ' ' + audTitle(r) + (what === 'one' && pid ? ' ' + (personById(pid) || {}).name : '');
  pdfHint(() => doPrint(fileSafe(nm), AUD_PCSS + html));
}
function audChecklistHtml(chs, title){
  return `<section class="doc first"><h1 class="dt">Audit-Checkliste${title ? ': ' + esc(title) : ''}</h1>
    <table class="meta"><tr><td>Apotheke</td><td>${esc(apoName())}</td></tr><tr><td>Auditierte Person</td><td>&nbsp;</td></tr><tr><td>Auditor/in</td><td>&nbsp;</td></tr><tr><td>Datum</td><td>&nbsp;</td></tr></table>
    <div class="body">${chs.map(c => { const qs = audQOf(c.no);
      return `<h2>${esc(c.label)}</h2>${qs.length ? `<table class="au"><thead><tr><th style="width:5%">Nr.</th><th style="width:38%">Frage</th><th style="width:37%">Soll-Antwort / Hinweis</th><th style="width:5%">✓</th><th>Bemerkung</th></tr></thead><tbody>${qs.map((q, i) => `<tr><td>${i + 1}</td><td>${esc(q.q)}</td><td style="font-size:8.5pt">${esc(q.hint || '')}</td><td><span class="chkbox"></span></td><td class="note"></td></tr>`).join('')}</tbody></table>` : '<p><i>Keine Fragen hinterlegt – Kapitel gemeinsam durchgehen.</i></p>'}`; }).join('')}
    <div class="sigrow"><div>Unterschrift auditierte Person</div><div>Unterschrift Auditor/in</div></div></div></section>`;
}

/* Nachweis für das Paket an den Amtsapotheker (Word) */
function auditsSection(){
  const rs = [...data.audits].sort((a, b) => String(b.start).localeCompare(String(a.start)));
  let html = '<h2>Übersicht</h2>' + htmlTable(['Audit', 'Art', 'Begonnen', 'Abgeschlossen', 'Erledigt', 'Abweichungen'], rs.map(r => { const s = audStats(r); return [audTitle(r), AUD_KIND[r.kind] || '', fmtDate(r.start), r.closedAt ? fmtTs(r.closedAt) + (r.closedBy ? ' (' + r.closedBy + ')' : '') : 'läuft', s.done + ' von ' + s.need, String(s.abw)]; }));
  for (const r of rs) {
    const ppl = audPeople(r).filter(p => !p.off || Object.keys((r.ticks || {})[p.id] || {}).length), devs = audDevs(r);
    html += '<h2>' + esc(audTitle(r)) + '</h2>' + (r.summary ? '<p><b>Bewertung:</b> ' + esc(r.summary) + '</p>' : '')
      + htmlTable(['Mitarbeiter', 'Position', 'Auditierte Kapitel', 'Offen'], ppl.map(p => { const chs = r.chapters.filter(ch => audApplies(ch, p)); return [p.name + (p.off ? ' (ausgeschieden)' : ''), POS[posOf(p)] || '', chs.filter(ch => audTick(r, p.id, ch.id)).map(ch => audChNo(r, ch) || ch.title).join(', '), chs.filter(ch => !audTick(r, p.id, ch.id)).map(ch => audChNo(r, ch) || ch.title).join(', ')]; }))
      + (devs.length ? '<h3>Abweichungen</h3>' + htmlTable(['Kapitel', 'Mitarbeiter', 'Feststellung', 'Auditor/in', 'Maßnahme'], devs.map(d => [audChLabel(r, d.ch), d.p.name, d.t.note || '', d.t.by + ', ' + fmtDate(d.t.date), d.m ? d.m.title + ' (' + (MS_ST[d.m.status] || '') + ')' : '–'])) : '');
  }
  return { title: 'Nachweis interne Audits', meta: [['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())], ['Rhythmus', audPerYear() === 2 ? '2× jährlich' : '1× jährlich']], html };
}

/* ---------- ❓ Auditfragen verwalten ---------- */
function audQHtml(){
  const caps = audCaps(), known = new Set(caps.map(c => nk(c.no)));
  const capsWith = caps.filter(c => c.no), nAct = audQActive().length, nOff = data.auditQ.length - nAct;
  if (!['', 'aktiv', 'archiv'].includes(audQState)) audQState = '';
  if (audQState === 'archiv' && !nOff) audQState = '';
  const vis = q => audQState === 'aktiv' ? !q.off : audQState === 'archiv' ? !!q.off : true;
  const orphanAll = data.auditQ.filter(q => { const k = nk(q.no); return !capsWith.some(c => k === nk(c.no) || k.startsWith(nk(c.no) + '.')); }), orphan = orphanAll.filter(vis);
  if (audQFilter && audQFilter !== '_' && !capsWith.some(c => c.id === audQFilter)) audQFilter = '';
  if (audQFilter === '_' && !orphanAll.length) audQFilter = '';
  const show = audQFilter === '_' ? [] : audQFilter ? capsWith.filter(c => c.id === audQFilter) : capsWith;
  const qRow = q => `<li id="aq_${esc(q.id)}" class="${q.off ? 'aqoff' : ''}"><div class="row" style="align-items:flex-start"><div style="flex:1">${q.off ? '<span class="badge grey">🗄️ archiviert</span> ' : ''}<b>${esc(q.q)}</b>${q.hint ? `<div class="small muted">Soll: ${esc(q.hint)}</div>` : ''}${!known.has(nk(q.no)) ? `<div class="small muted">Nr. ${esc(q.no || '–')}</div>` : ''}${q.off && q.offAt ? `<div class="small muted">archiviert am ${fmtTs(q.offAt)}${q.offBy ? ' von ' + esc(q.offBy) : ''} – erscheint nicht im Audit</div>` : ''}</div>
    <button class="btn ghost small" title="Bearbeiten" onclick="audQDlg(${jsq(q.id)})">✏️</button>${q.off ? `<button class="btn ghost small aqRe" title="Wiederherstellen – erscheint wieder im Audit" onclick="audQArch(${jsq(q.id)},false)">↩️ Wiederherstellen</button>` : `<button class="btn ghost small aqAr" title="Archivieren – bleibt sichtbar, erscheint aber nicht mehr im Audit" onclick="audQArch(${jsq(q.id)},true)">🗄️ Archivieren</button>`}<button class="btn ghost small" title="Endgültig löschen" onclick="audQDel(${jsq(q.id)})">🗑️</button></div></li>`;
  const list = qs => { const a = qs.filter(q => !q.off && vis(q)), o = qs.filter(q => q.off && vis(q));
    return (a.length ? `<ol class="aqlist">${a.map(qRow).join('')}</ol>` : '') + (o.length ? `<div class="aqarch small">🗄️ Archiviert (${o.length}) – nur zur Ansicht, erscheint nicht im Audit</div><ol class="aqlist">${o.map(qRow).join('')}</ol>` : '') || '<p class="small muted">Keine Fragen.</p>'; };
  const cnt = qs => { const a = qs.filter(q => !q.off).length, o = qs.length - a; return a + (o ? ' + ' + o + ' archiviert' : ''); };
  return `<div class="card"><div class="row"><button class="btn ghost small" onclick="audSub='';render()">‹ Zurück zu den Audits</button><h2 style="margin:0;flex:1">❓ Auditfragen ${helpBtn('audit')}</h2>
      <button class="btn gold small" id="aqUp" onclick="audQUpload()">📥 Datei „Auditfragen“ hochladen</button><button class="btn ghost small" onclick="audQDlg()">➕ Frage</button>
      <button class="btn ghost small" onclick="audQExport()" ${data.auditQ.length ? '' : 'disabled'}>💾 Als Datei sichern</button><button class="btn ghost small" id="aqPrint" onclick="pdfHint(()=>doPrint('Auditfragen',AUD_PCSS+audChecklistHtml(audCaps().map(c=>({id:c.id,label:docLabel(c),no:c.no})),'')))" ${nAct ? '' : 'disabled'}>🖨️ Drucken</button></div>
    <p class="small muted">Zu jedem Kapitel ein paar Fragen, die der Auditor beim Audit stellt – mit der richtigen Antwort („Soll“). Sie können Fragen jederzeit <b>ergänzen (➕), ändern (✏️), archivieren (🗄️) und löschen (🗑️)</b>. <b>Archivierte</b> Fragen bleiben hier sichtbar, erscheinen aber <b>nicht im Audit</b> und nicht auf der Checkliste; mit „↩️ Wiederherstellen“ sind sie wieder dabei.</p>
    <p class="small" style="margin:0 0 8px"><b>${nAct}</b> aktive Fragen${nOff ? ` · <b>${nOff}</b> archiviert` : ''}</p>
    <div class="row"><select id="aqF" data-nokeep="1" style="flex:1;min-width:260px;width:auto" onchange="audQFilter=this.value;render()"><option value="">Alle Kapitel anzeigen</option>${capsWith.map(c => `<option value="${esc(c.id)}" ${audQFilter === c.id ? 'selected' : ''}>${esc(docLabel(c))} (${cnt(audQOf(c.no, true))})</option>`).join('')}${orphanAll.length ? `<option value="_" ${audQFilter === '_' ? 'selected' : ''}>Ohne passendes Kapitel (${orphanAll.length})</option>` : ''}</select>
      ${nOff ? `<select id="aqS" data-nokeep="1" style="width:auto;flex:0 0 230px" onchange="audQState=this.value;render()"><option value="" ${audQState === '' ? 'selected' : ''}>Aktive und archivierte</option><option value="aktiv" ${audQState === 'aktiv' ? 'selected' : ''}>Nur aktive</option><option value="archiv" ${audQState === 'archiv' ? 'selected' : ''}>Nur archivierte</option></select>` : ''}</div></div>
  ${!data.auditQ.length ? `<div class="card"><p class="empty">Noch keine Fragen. Bitte oben auf <b>„📥 Datei „Auditfragen“ hochladen“</b> klicken – oder einzelne Fragen mit „➕ Frage“ anlegen.</p></div>` : ''}
  ${data.auditQ.length ? show.filter(c => audQState !== 'archiv' || audQOf(c.no, true).some(q => q.off)).map(c => { const qs = audQOf(c.no, true); return `<div class="card aqcap"><div class="row"><h3 style="margin:0;flex:1">${esc(docLabel(c))} <span class="small muted">(${cnt(qs)})</span></h3><button class="btn ghost small" onclick="audQDlg('',${jsq(c.no)})">➕ Frage zu diesem Kapitel</button></div>
      ${list(qs)}</div>`; }).join('') : ''}
  ${orphan.length && (!audQFilter || audQFilter === '_') ? `<div class="card aqcap"><h3 style="margin-top:0">Ohne passendes Kapitel (${orphan.length})</h3><p class="small muted">Diese Fragen gehören zu einer Kapitelnummer, die es im Handbuch (noch) nicht gibt. Mit ✏️ einem Kapitel zuordnen, archivieren oder löschen.</p>${list(orphan)}</div>` : ''}`;
}
function audQArch(id, on){
  const q = data.auditQ.find(x => x.id === id); if (!q || !canEdit() || !!q.off === !!on) return;
  mutate(d => {
    const x = d.auditQ.find(y => y.id === id); if (!x || !!x.off === !!on) return false;
    if (on) Object.assign(x, { off: true, offAt: Date.now(), offBy: whoAmI() }); else { delete x.off; delete x.offAt; delete x.offBy; }
    logAdd(d, 'Auditfrage ' + (on ? 'archiviert' : 'wiederhergestellt') + ' (' + x.no + '): ' + x.q.slice(0, 80));
  }).then(() => { if (lastSaveOk) flash(on ? '🗄️ Archiviert – die Frage erscheint nicht mehr im Audit' : '↩️ Wiederhergestellt – die Frage erscheint wieder im Audit'); });
}
function audQDlg(id, no){
  if (!canEdit()) return;
  const q = id ? data.auditQ.find(x => x.id === id) : null; if (id && !q) return;
  const caps = audCaps().filter(c => c.no), cur = q ? q.no : no || '';
  const inList = caps.some(c => nk(c.no) === nk(cur));
  dialog(q ? '✏️ Auditfrage ändern' : '➕ Neue Auditfrage', `<label>Kapitel *</label><select id="aqNo">${!inList && cur ? `<option value="${esc(cur)}" selected>${esc(cur)} (nicht im Handbuch)</option>` : ''}${!cur ? '<option value="">– bitte wählen –</option>' : ''}${caps.map(c => `<option value="${esc(c.no)}" ${nk(c.no) === nk(cur) ? 'selected' : ''}>${esc(docLabel(c))}</option>`).join('')}</select>
    <label style="margin-top:10px">Frage *</label><textarea id="aqQ" rows="2" maxlength="500" placeholder="z. B. Wo steht der Notfallkoffer?">${esc(q ? q.q : '')}</textarea>
    <label style="margin-top:10px">Soll-Antwort / Hinweis für den Auditor</label><textarea id="aqH" rows="3" maxlength="1500" placeholder="Was sollte die richtige Antwort sein?">${esc(q ? q.hint || '' : '')}</textarea>
    ${q && q.off ? '<p class="small muted" style="margin-bottom:0">🗄️ Diese Frage ist archiviert und bleibt es auch nach dem Speichern. Zum Zurückholen „↩️ Wiederherstellen“ klicken.</p>' : ''}`,
    [['Abbrechen', 'ghost', closeDlg], ['💾 Speichern', 'gold', () => {
      const n = normNo(document.getElementById('aqNo').value), t = document.getElementById('aqQ').value.trim(), h = document.getElementById('aqH').value.trim();
      if (!n) return document.getElementById('aqNo').focus(); if (!t) return document.getElementById('aqQ').focus();
      closeDlg();
      mutate(d => {
        if (q) { const x = d.auditQ.find(y => y.id === id); if (!x) return false; Object.assign(x, { no: n, q: t, hint: h }); logAdd(d, 'Auditfrage geändert (' + n + ')'); }
        else { // hinter der letzten Frage desselben Kapitels einsortieren
          const k = nk(n); let at = -1; d.auditQ.forEach((y, i) => { if (nk(y.no) === k || nk(y.no).startsWith(k + '.')) at = i; });
          const x = { id: uid('q'), no: n, q: t, hint: h }; if (at >= 0) d.auditQ.splice(at + 1, 0, x); else d.auditQ.push(x);
          logAdd(d, 'Auditfrage angelegt (' + n + ')');
        }
      }).then(() => { if (lastSaveOk) flash('✓ Gespeichert'); });
    }]], true);
  setTimeout(() => document.getElementById('aqQ')?.focus(), 50);
}
function audQDel(id){
  const q = data.auditQ.find(x => x.id === id); if (!q || !canEdit()) return;
  dialog('🗑️ Frage löschen?', `<p style="margin-top:0">„${esc(q.q)}“</p>`, [['Abbrechen', 'ghost', closeDlg], ['🗑️ Löschen', 'danger', () => { closeDlg(); mutate(d => { const b = d.auditQ.length; d.auditQ = d.auditQ.filter(x => x.id !== id); if (d.auditQ.length === b) return false; logAdd(d, 'Auditfrage gelöscht (' + q.no + ')'); }); }]]);
}
function audQExport(){
  const out = { app: 'luisen-qm-auditfragen', format: 1, created: today(), title: 'Auditfragen – ' + apoName(), items: data.auditQ.map(q => ({ no: q.no, q: q.q, hint: q.hint || '', ...(q.off ? { off: true } : {}) })) };
  saveBlob(new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }), fileSafe('Auditfragen ' + today()) + '.json');
  flash('✓ Die Datei „Auditfragen“ wird heruntergeladen (Ordner „Downloads“).');
}
function audQUpload(){
  if (!canEdit()) return;
  audImp = null;
  dialog('📥 Datei „Auditfragen“ hochladen', `<ol class="steps" style="margin-top:0"><li>Unten auf <b>„Datei auswählen“</b> klicken.</li><li>Die Datei <b>Auditfragen….json</b> wählen (meist im Ordner „Downloads“) und auf „Öffnen“ klicken.</li></ol>
    <input type="file" id="aqFile" accept=".json,application/json" onchange="audQRead(this.files[0])"><div id="aqOut"></div>`, [['Abbrechen', 'ghost', closeDlg]], true);
}
async function audQRead(file){
  const out = document.getElementById('aqOut'); if (!file || !out) return;
  let p; try { p = JSON.parse(await file.text()); } catch(e){ p = null; }
  audQShow(p, out);
}
function audQParse(p){
  if (!p || p.app !== 'luisen-qm-auditfragen' || !Array.isArray(p.items)) return null;
  return p.items.filter(x => x && typeof x.q === 'string' && x.q.trim()).slice(0, 5000).map(x => ({ no: normNo(x.no), q: String(x.q).trim().slice(0, 500), hint: String(x.hint || '').trim().slice(0, 1500), ...(x.off === true ? { off: true } : {}) }));
}
function audQShow(p, out){
  const items = audQParse(p);
  if (!items) { out.innerHTML = '<div class="warn">Das ist keine Datei „Auditfragen“. Bitte die richtige Datei wählen.</div>'; return; }
  if (!items.length) { out.innerHTML = '<div class="warn">Die Datei enthält keine Fragen.</div>'; return; }
  audImp = items;
  const caps = audCaps().filter(c => c.no), nos = [...new Set(items.map(x => x.no))];
  const miss = nos.filter(n => !caps.some(c => nk(n) === nk(c.no) || nk(n).startsWith(nk(c.no) + '.')));
  const nOffImp = items.filter(x => x.off).length;
  out.innerHTML = `<div class="okbox"><b>${items.length} Fragen</b> zu <b>${nos.length} Kapiteln</b>${p.created ? ' (Stand ' + esc(fmtDate(p.created)) + ')' : ''}.${nOffImp ? ' Davon ' + nOffImp + ' archiviert (bleiben archiviert).' : ''}</div>
    ${miss.length ? `<div class="warn small">Zu diesen Nummern gibt es (noch) kein Kapitel im Handbuch: ${esc(miss.join(', '))}. Die Fragen werden trotzdem übernommen und erscheinen, sobald es das Kapitel gibt.</div>` : ''}
    ${data.auditQ.length ? `<p style="margin-bottom:4px">Im Programm sind schon <b>${data.auditQ.length}</b> Fragen. Was soll passieren?</p>
      <label class="chk"><input type="radio" name="aqM" value="add" checked> <span><b>Ergänzen</b> – nur neue Fragen hinzufügen (gleiche werden übersprungen, auch archivierte – sie bleiben archiviert)</span></label>
      <label class="chk"><input type="radio" name="aqM" value="rep"> <span><b>Ersetzen</b> – alle bisherigen Fragen löschen und durch die Datei ersetzen</span></label>` : ''}`;
  document.getElementById('dlgF').innerHTML = `<button class="btn ghost" onclick="closeDlg()">Abbrechen</button><button class="btn gold" id="aqGo" onclick="audQDo()">📥 Fragen übernehmen</button>`;
}
function audQImportDlg(p){
  audImp = null;
  dialog('📥 Datei „Auditfragen“', '<div id="aqOut"></div>', [['Abbrechen', 'ghost', closeDlg]], true);
  audQShow(p, document.getElementById('aqOut'));
}
function audQDo(){
  if (!audImp || !canEdit()) return;
  const mode = (document.querySelector('input[name="aqM"]:checked') || { value: 'rep' }).value, items = audImp; audImp = null;
  closeDlg(); let n = 0;
  mutate(d => {
    if (mode === 'rep') d.auditQ = [];
    const have = new Set(d.auditQ.map(q => nk(q.no) + '|' + q.q.trim().toLowerCase()));
    for (const x of items) { const k = nk(x.no) + '|' + x.q.toLowerCase(); if (have.has(k)) continue; have.add(k); d.auditQ.push({ id: uid('q'), ...x }); n++; }
    logAdd(d, 'Auditfragen eingelesen: ' + n + (mode === 'rep' ? ' (ersetzt)' : ' (ergänzt)'));
  }).then(() => { if (lastSaveOk) { audSub = 'fragen'; view = 'reads'; render(); flash('✓ ' + n + ' Fragen übernommen'); } });
}

/* ---------- 👥 Automatische Mitarbeiterliste im Handbuch (<div class="qm-staff">) ---------- */
function staffMatch(txt){
  const t = String(txt || '').trim().toLowerCase(); if (!t) return null;
  return activePeople().find(p => p.name.toLowerCase() === t || (p.short && (p.short.toLowerCase() === t || t.indexOf('(' + p.short.toLowerCase() + ')') >= 0)) || t.indexOf(p.name.toLowerCase()) === 0) || null;
}
function staffTableHtml(){
  const rows = [], al = S().owner || '', qmb = S().qmb || '';
  const alP = staffMatch(al), qmP = staffMatch(qmb);
  rows.push(['Apothekenleitung (AL)', alP ? alP.name : al || '—', alP ? alP.short || '' : '']);
  rows.push(['QM-Beauftragte/r (QMB)', qmP ? qmP.name : qmb || '—', qmP ? qmP.short || '' : '']);
  for (const k of [...POS_KEYS, '']) activePeople().filter(p => posOf(p) === k).forEach(p => rows.push([POS_GRP[k], p.name, p.short || '']));
  return `<table class="qmstafft"><thead><tr><th>Funktion</th><th>Name</th><th>Kürzel</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table><p class="qmstaffnote"><i>Automatisch aus der Mitarbeiterliste (Stand ${fmtDate(today())}).</i></p>`;
}
function renderStaff(root, opt){
  if (!root) return;
  root.querySelectorAll('div.qm-staff').forEach(el => {
    el.innerHTML = staffTableHtml() + (opt && opt.edit ? '<p class="qmstaffed">👥 Wird automatisch aus ⚙️ Einstellungen → Mitarbeiter erstellt – hier nicht bearbeitbar.</p>' : '');
    if (opt && opt.edit) el.setAttribute('contenteditable', 'false');
  });
}
function staffStatic(html){
  if (String(html || '').indexOf('qm-staff') < 0) return html;
  const t = document.createElement('template'); t.innerHTML = html;
  t.content.querySelectorAll('div.qm-staff').forEach(el => { const w = document.createElement('template'); w.innerHTML = staffTableHtml(); el.replaceWith(w.content); });
  return t.innerHTML;
}
function edStaff(){
  const ed = document.getElementById('edBody'); if (!ed) return;
  saveSel(); ed.focus(); restoreSel();
  const mark = 'qs' + Date.now(), blk = '<div class="qm-staff" id="' + mark + '">Mitarbeiterliste</div><p><br></p>';
  if (!savedRange) ed.insertAdjacentHTML('beforeend', blk); else document.execCommand('insertHTML', false, blk);
  let el = document.getElementById(mark);
  if (!el || !el.classList.contains('qm-staff')) { if (el) el.remove(); ed.insertAdjacentHTML('beforeend', blk); el = document.getElementById(mark); }
  if (el) el.removeAttribute('id');
  renderStaff(ed, { edit: true }); edDirty = true;
  flash('✓ Mitarbeiterliste eingefügt – sie aktualisiert sich automatisch');
}

(function(){
  const css = `.secthd{font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--gold);margin:22px 4px 8px;border-bottom:2px solid #e6dcc8;padding-bottom:4px}.secthd:first-child{margin-top:4px}
  .audlist{margin-top:6px}.audch{border:1px solid var(--line);border-left:4px solid #c9d4cc;border-radius:8px;padding:6px 10px;margin:6px 0;background:#fff}
  .audch.ok{border-left-color:var(--green);background:#f6fbf7}.audch.abw{border-left-color:var(--red);background:#fff7f6}
  .audrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.audrow input[type=checkbox]{width:20px;height:20px;margin:0}.audst{width:20px;text-align:center}
  .audt{flex:1;font-weight:600;min-width:200px}.audinfo{white-space:nowrap}.audnote{margin:4px 0 0 30px;color:#7a1d14}
  .audq{margin:4px 0 0 30px}.audq summary{cursor:pointer;font-size:13px;color:var(--navy2)}.audq ol{margin:6px 0;padding-left:22px}.audq li{margin:4px 0}
  .audmx{margin-top:16px;border-top:1px solid var(--line);padding-top:10px}.audmx summary{cursor:pointer}
  .asbox{max-height:330px;overflow:auto;border:1px solid var(--line);border-radius:8px}.astab{margin:0}.astab th{position:sticky;top:0;background:#f6f9f6;z-index:1}.astab td,.astab th{padding:3px 8px}.astab .c{text-align:center;width:48px}
  .audpr{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}.audpr .btn{display:flex;flex-direction:column;align-items:flex-start;text-align:left;padding:12px;height:auto;white-space:normal}.audpr small{font-weight:400;font-size:12px;opacity:.85;margin-top:3px}
  .aqlist{margin:6px 0 0;padding-left:24px}.aqlist li{padding:6px 0;border-bottom:1px solid #f0ece4}
  .aqlist li.aqoff{opacity:.62;background:#f7f6f3}.aqlist li.aqoff b{font-weight:600;text-decoration:line-through;text-decoration-color:#b9b4aa}.aqarch{margin:12px 0 0;color:var(--muted);font-weight:600;border-top:1px dashed #d8d2c6;padding-top:8px}
  div.qm-staff{margin:10px 0}div.qm-staff[contenteditable=false]{outline:2px dashed #c9d4cc;outline-offset:4px;border-radius:6px;user-select:none}
  .qmstafft{border-collapse:collapse;min-width:60%}.qmstafft td,.qmstafft th{border:1px solid #c9d4cc;padding:5px 10px;text-align:left}.qmstafft th{background:#e9f1eb}
  .qmstaffnote{font-size:12px;color:var(--muted);margin:4px 0 0}.qmstaffed{font-size:12px;color:var(--gold);margin:4px 0 0}
  @media (max-width:800px){.audpr{grid-template-columns:1fr}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
})();
