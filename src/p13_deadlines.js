/* ============================================================
   ⏰ FRISTEN-ÜBERSICHT & 🔔 ERINNERUNGEN (seit 2.8)
   Sammelt alle Termine und offenen Aufgaben aus dem ganzen Programm an einer Stelle (nur lesen, keine eigenen Daten):
   Kapitel-Überprüfung, Maßnahmen (+ Wirksamkeitsprüfung), Selbstinspektion, interne Audits, Schulungen, Fehler & Beschwerden,
   Temperatur- und Hygienepläne, Lesebestätigungen, Managementbewertung.
   Erinnerungen: je Arbeitsplatz (localStorage qm_remind) – Hinweis oben im Programm (beim Öffnen und einmal täglich) und
   optional Windows-Benachrichtigung; Bereiche, Vorlauf und Person frei wählbar. Das Programm erinnert, solange es geöffnet ist.
   ============================================================ */
const DL_AREA = { review: 'Kapitel-Überprüfung', mass: 'Maßnahmen', si: 'Selbstinspektion', audit: 'Interne Audits', train: 'Schulungen', inc: 'Fehler & Beschwerden', reads: 'Lesebestätigungen', mgmt: 'Managementbewertung', th: 'Temperatur & Hygiene', dev: 'Geräte & Prüfmittel', sup: 'Lieferanten' };
const DL_ICON = { review: '⏰', mass: '🛠️', si: '🔍', audit: '📋', train: '🎓', inc: '📝', reads: '✅', mgmt: '🧭', th: '🌡️', dev: '🔧', sup: '🚚' };
const DL_TEAM = ['train', 'th', 'reads'];           // Bereiche, die auch Mitarbeiter ohne Rechte sehen
const DL_VIEW = { review: 'hb', mass: 'mass', si: 'si', audit: 'reads', train: 'train', inc: 'inc', reads: 'reads', mgmt: 'mgmt', th: 'th', dev: 'dev', sup: 'sup' };
let dlArea = '', dlPerson = null;                      // dlPerson: null = Einstellung dieses Arbeitsplatzes, '' = alle

/* ---------- Termine einsammeln ---------- */
function dlDays(iso){ const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number), t = new Date(); return Math.round((new Date(y, m - 1, d) - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 86400000); }
function dlAreas(){ return Object.keys(DL_AREA).filter(k => (typeof modOn !== 'function' || !MOD_AREA[k] || modOn(MOD_AREA[k])) && (canEdit() ? (k !== 'mgmt' || canRelease()) : DL_TEAM.includes(k))); }
function dlWho(){ const p = dlPerson === null ? (rmGet().person || '') : dlPerson; return p && personById(p) && !personById(p).off ? p : ''; }
function dlKind(it){ if (it.late) return 'over'; if (it.days == null) return 'open'; return it.days < 0 ? 'over' : it.days <= 7 ? 'soon' : 'ok'; }
function dlRel(it){
  if (it.days == null) return '';
  return it.days === 0 ? 'heute' : it.days === 1 ? 'morgen' : it.days > 1 ? 'in ' + it.days + ' Tagen' : it.days === -1 ? 'seit gestern überfällig' : 'seit ' + (-it.days) + ' Tagen überfällig';
}
function dlItems(person){
  const out = [], E = canEdit(), R = canRelease(), td = today();
  const add = (area, key, title, due, go, o) => { o = o || {}; out.push({ area, key: area + ':' + key, title, due: due || '', days: due ? dlDays(due) : null, go, sub: o.sub || '', late: !!o.late }); };
  if (E) {
    data.docs.filter(x => x.status === 'aktiv' && x.v > 0 && x.reviewDue).forEach(x => add('review', x.id, 'Überprüfung: ' + docName(x), x.reviewDue, `openDoc(${jsq(x.id)})`, { sub: 'Kapitel auf Aktualität prüfen' }));
    data.measures.forEach(m => {
      if (m.status === 'offen' && m.due) add('mass', m.id, m.title, m.due, `msShow(${jsq(m.id)})`, { sub: 'Maßnahme' + (m.who ? ' · ' + m.who : '') });
      else if (m.status === 'erledigt' && m.effDue) add('mass', m.id + 'e', 'Wirksamkeit prüfen: ' + m.title, m.effDue, `msShow(${jsq(m.id)})`, { sub: 'Maßnahme erledigt – hat sie gewirkt?' });
    });
    const st = siState();
    if (st === 'never') add('si', 'never', 'Selbstinspektion noch nicht durchgeführt', '', "setView('si')", { sub: 'Nach § 2a ApBetrO', late: true });
    else if (st === 'over' || st === 'soon' || st === 'ok') add('si', 'next', 'Nächste Selbstinspektion', siNextDue(), "setView('si')", { sub: 'Nach § 2a ApBetrO' });
    else if (siOpenRun()) add('si', 'run', 'Selbstinspektion läuft – ' + siStats(siOpenRun()).pct + ' % erledigt', '', "setView('si')", { sub: 'weitermachen' });
    data.audits.filter(r => !r.closedAt).forEach(r => add('audit', r.id, audTitle(r) + ' abschließen', r.due || '', "setView('reads')", { sub: audStats(r).pct + ' % erledigt' }));
    const ap = audPeriodOf(td); if (!data.audits.some(r => audCovers(r, ap))) add('audit', 'plan' + audPeriodLabel(ap), 'Internes Audit ' + audPeriodLabel(ap) + ' starten', audPeriodEnd(ap), "setView('reads')", { sub: 'noch nicht begonnen' });
    data.incidents.filter(x => x.status === 'neu').forEach(x => add('inc', x.id, x.no + ': ' + incTitle(x), isoDate(new Date((x.createdAt || Date.now()) + 7 * 86400000)), `incShow(${jsq(x.id)})`, { sub: 'neue Meldung – bitte bearbeiten (innerhalb 7 Tagen)' }));
    data.incidents.filter(x => x.amk === 'noetig' && x.status !== 'zu').forEach(x => add('inc', x.id + 'a', 'AMK-Meldung nötig: ' + x.no, x.date, `incShow(${jsq(x.id)})`, { sub: incTitle(x), late: true }));
    data.trainings.filter(trRepeatDue).forEach(t => add('train', t.id + 'r', 'Wiederholung: ' + t.title, trNextDate(t), "setView('train')", { sub: 'Schulung wiederholen' }));
    eqDlItems(add);
    if (R) {
      const n = typeof mgmtNextDue === 'function' ? mgmtNextDue() : null;
      if (n !== null) { const dr = data.mgmt.find(m => m.status !== 'zu'); add('mgmt', 'next', dr ? 'Managementbewertung abschließen' : 'Managementbewertung', n || '', "setView('mgmt')", { sub: n ? (dr ? 'Entwurf liegt vor' : 'jährliche Bewertung durch die Leitung') : 'noch nie durchgeführt', late: !n }); }
    }
  }
  const who = person ? personById(person) : null;
  data.trainings.filter(t => !t.closedAt).forEach(t => {
    const s = trStats(t), mine = who ? trTargets(t).some(p => p.id === who.id) && !trDone(t, who.id) : s.done < s.total;
    if (mine) add('train', t.id, t.title, t.due, "setView('train')", { sub: who ? 'bitte Teilnahme bestätigen' : s.done + ' von ' + s.total + ' erledigt' });
  });
  data.formTpl.filter(t => frmDue(t) === 'due').forEach(t => add('th', t.id, (t.no ? t.no + ' ' : '') + t.title + ' eintragen', t.freq === 'tag' ? td : t.freq === 'woche' ? isoDate(new Date(Date.now() + (6 - ((new Date().getDay() + 6) % 7)) * 86400000)) : isoDate(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)), `thOpen('');frmFill(${jsq(t.id)})`, { sub: frmDueTxt(t).replace('ausgefüllt', 'eingetragen') }));
  thDlItems(add);
  const nOpen = who ? openReadsOf(who.id).length : openReadCount();
  if (nOpen) add('reads', 'open', nOpen + ' offene Lesebestätigung' + (nOpen === 1 ? '' : 'en') + (who ? ' für ' + who.name : ' (alle Mitarbeiter)'), '', "setView('reads');setTimeout(()=>document.getElementById('lesebest')?.scrollIntoView(),50)", { sub: 'Kapitel lesen und bestätigen' });
  return out.filter(i => !MOD_AREA[i.area] || modOn(MOD_AREA[i.area])).sort((a, b) => (a.days == null ? (dlKind(a) === 'over' ? -9999 : 99999) : a.days) - (b.days == null ? (dlKind(b) === 'over' ? -9999 : 99999) : b.days) || a.title.localeCompare(b.title, 'de'));
}
function dlCounts(items){ return { over: items.filter(i => dlKind(i) === 'over').length, soon: items.filter(i => dlKind(i) === 'soon').length, all: items.length }; }

/* ---------- Reiter „⏰ Fristen“ ---------- */
function renderDl(){
  const who = dlWho(), all = dlItems(who), areas = dlAreas(), items = all.filter(i => areas.includes(i.area)), shown = items.filter(i => !dlArea || i.area === dlArea), c = dlCounts(items);
  const grp = [['over', '🔴 Überfällig', i => dlKind(i) === 'over'], ['soon', '🟠 In den nächsten 7 Tagen', i => dlKind(i) === 'soon'], ['m', '🟢 Innerhalb von 30 Tagen', i => dlKind(i) === 'ok' && i.days <= 30], ['later', '⚪ Später', i => dlKind(i) === 'ok' && i.days > 30], ['open', '📌 Offen (ohne Termin)', i => dlKind(i) === 'open']];
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">⏰ Fristen &amp; Erinnerungen ${helpBtn('dl')}</h2>${canEdit() ? '<button class="btn ghost small" onclick="dlPdf()">📄 Als PDF</button>' : ''}<button class="btn ghost small" onclick="setView('settings');setTimeout(()=>document.getElementById('remindCard')?.scrollIntoView(),60)">🔔 Erinnerungen einstellen</button></div>
    <p class="muted" style="margin-bottom:8px">Alles, was <b>fällig oder offen</b> ist, an einer Stelle – aus Handbuch, Maßnahmen, Audits, Schulungen, Meldungen, Temperatur- und Hygieneplänen. Ein Klick auf „Öffnen“ führt direkt zur Aufgabe.</p>
    <div class="row"><span class="badge ${c.over ? 'red' : 'green'}">${c.over} überfällig</span><span class="badge ${c.soon ? 'draft' : 'green'}">${c.soon} in 7 Tagen</span><span class="badge grey">${c.all} insgesamt</span>
      <label class="nw" style="margin-left:auto">Für: <select id="dlWho" data-nokeep="1" style="width:auto;font-size:14px;padding:6px 10px" onchange="dlPerson=this.value;render()"><option value="">ganze Apotheke</option>${activePeople().map(p => `<option value="${esc(p.id)}" ${who === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label></div>
    <div class="ftabs" style="margin-top:10px"><button class="${dlArea ? '' : 'on'}" onclick="dlArea='';render()">Alle <span class="n">${items.length}</span></button>${areas.map(k => { const n = items.filter(i => i.area === k).length; return `<button class="${dlArea === k ? 'on' : ''}" onclick="dlArea='${k}';render()">${DL_ICON[k]} ${esc(DL_AREA[k])} <span class="n">${n}</span></button>`; }).join('')}</div></div>
    ${shown.length ? grp.map(([k, t, f]) => { const l = shown.filter(f); return l.length ? `<div class="card dlg"><h3 style="margin:0 0 6px">${t} <span class="muted small">(${l.length})</span></h3>${l.map(dlRowHtml).join('')}</div>` : ''; }).join('') : `<div class="card"><p class="empty">Nichts fällig – alles im grünen Bereich. 👍</p></div>`}`;
}
function dlRowHtml(it){
  const k = dlKind(it);
  return `<div class="dlrow ${k}"><span class="dlic">${DL_ICON[it.area]}</span><div style="flex:1;min-width:200px"><b>${esc(it.title)}</b><div class="small muted">${esc(DL_AREA[it.area])}${it.sub ? ' · ' + esc(it.sub) : ''}</div></div>
    <div class="dldue nw">${it.due ? `<b>${fmtDate(it.due)}</b><div class="small ${k === 'over' ? 'dlred' : 'muted'}">${esc(dlRel(it))}</div>` : ''}</div><button class="btn small ghost" onclick="${it.go}">Öffnen ›</button></div>`;
}
function dlPdf(){
  const who = dlWho(), items = dlItems(who).filter(i => dlAreas().includes(i.area));
  const body = `${S2_PCSS}${AUD_PCSS}<section class="doc first land"><h1 class="dt">Fristen-Übersicht</h1>${metaTable([['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())], ['Für', who ? personById(who).name : 'ganze Apotheke'], ['Einträge', items.length + ' (' + dlCounts(items).over + ' überfällig)']])}
    <div class="body"><table class="s2"><thead><tr><th>Bereich</th><th>Aufgabe</th><th>Fällig</th><th>Stand</th></tr></thead><tbody>${items.map(i => `<tr><td>${esc(DL_AREA[i.area])}</td><td><b>${esc(i.title)}</b>${i.sub ? '<br><span class="s2note">' + esc(i.sub) + '</span>' : ''}</td><td class="nw">${fmtDate(i.due)}</td><td class="${dlKind(i) === 'over' ? 'r' : ''}">${esc(dlRel(i) || 'offen')}</td></tr>`).join('')}</tbody></table></div></section>`;
  pdfHint(() => doPrint(fileSafe('Fristen ' + today()), body));
}
function s3Badge(k){
  if (k === 'dl') { const c = dlCounts(dlItems(dlWho()).filter(i => dlAreas().includes(i.area))); return c.over ? ` <span class="count red" title="überfällig">${c.over}</span>` : c.soon ? ` <span class="count" title="in den nächsten 7 Tagen fällig">${c.soon}</span>` : ''; }
  if (k === 'mgmt' && typeof mgmtNextDue === 'function') { const n = mgmtNextDue(); return n !== null && (!n || n < today()) ? ' <span class="count red" title="Managementbewertung fällig">!</span>' : ''; }
  return s4Badge(k);
}
function s3Tiles(tile){
  const c = dlCounts(dlItems('').filter(i => dlAreas().includes(i.area))), n = typeof mgmtNextDue === 'function' && canRelease() ? mgmtNextDue() : null;
  return `${tile('⏰', 'Fristen', c.over || c.soon, c.over ? 'überfällig (+ ' + c.soon + ' bald)' : c.soon ? 'in den nächsten 7 Tagen' : 'nichts fällig', c.over ? 'bad' : c.soon ? 'mid' : 'good', "dlArea='';setView('dl')")}
    ${n !== null && modOn('mgmt') ? tile('🧭', 'Managementbewertung', n ? fmtDate(n) : '–', !n ? 'noch nie durchgeführt' : n < today() ? 'überfällig!' : 'nächste fällig', !n || n < today() ? 'bad' : n <= addMonths(today(), 1) ? 'mid' : 'good', "setView('mgmt')") : ''}`;
}

/* ============================================================
   🔔 ERINNERUNGEN je Arbeitsplatz
   ============================================================ */
function rmGet(){
  let o = {}; try { o = JSON.parse(lsGet('remind') || '{}') || {}; } catch(e){}
  const def = canEdit() ? dlAreas() : DL_TEAM;
  return { on: o.on == null ? 1 : +!!o.on, sys: +!!o.sys, lead: [3, 7, 14, 30].includes(+o.lead) ? +o.lead : 7, person: o.person || '', areas: Array.isArray(o.areas) ? [...new Set([...o.areas, ...(o.v >= 2 || !canEdit() ? [] : ['dev', 'sup']), ...(o.v >= 3 || !o.areas.length ? [] : ['th'])])] : def,   /* v 2: Geräte und Lieferanten (3.1), v 3: Temperatur & Hygiene (3.2) sind bei älteren Einstellungen erst einmal an */
     last: o.last || '', sig: o.sig || '' };
}
function rmPut(o){ lsSet('remind', JSON.stringify(o)); }
function rmItems(){
  const r = rmGet(), who = r.person && personById(r.person) && !personById(r.person).off ? r.person : '';
  return dlItems(who).filter(i => dlAreas().includes(i.area) && r.areas.includes(i.area) && (dlKind(i) === 'over' || dlKind(i) === 'open' || (i.days != null && i.days <= r.lead)));
}
function rmSummary(items){
  const by = {}; items.forEach(i => (by[i.area] = by[i.area] || []).push(i));
  return Object.entries(by).map(([k, l]) => ({ area: k, n: l.length, over: l.filter(i => dlKind(i) === 'over').length, first: l[0].title }));
}
async function rmNotify(title, body){
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    try { new Notification(title, { body, icon: 'icon-192.png', tag: 'qm-erinnerung' }); return true; }
    catch(e){ const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg && reg.showNotification) { await reg.showNotification(title, { body, icon: 'icon-192.png', tag: 'qm-erinnerung' }); return true; } }
  } catch(e){}
  return false;
}
/* Wird beim Öffnen und alle 15 Minuten aufgerufen; meldet sich je Arbeitsplatz höchstens einmal täglich mit demselben Stand */
async function rmCheck(initial, force){
  if (!connected || !ROLES[role] || document.getElementById('hdr').style.display === 'none') return;
  const r = rmGet(); if (!force && !r.on && !r.sys) return;
  const items = rmItems(); if (!items.length) { rmBanner(null); return; }
  const sig = items.map(i => i.key + ':' + dlKind(i)).sort().join('|'), td = today();
  if (!force && r.last === td && r.sig === sig) { return; }
  const sm = rmSummary(items), over = items.filter(i => dlKind(i) === 'over').length;
  if (r.on || force) rmBanner(sm, items.length, over);
  if ((r.sys || force) && r.sys) await rmNotify('QM-Handbuch: ' + items.length + ' Erinnerung' + (items.length === 1 ? '' : 'en'), sm.map(s => DL_AREA[s.area] + ': ' + s.n).join('\n'));
  if (!force) rmPut({ ...JSON.parse(lsGet('remind') || '{}'), last: td, sig });
}
function rmBanner(sm, n, over){
  let el = document.getElementById('rmBanner');
  if (!sm) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'rmBanner'; const a = app(); a.parentNode.insertBefore(el, a); }
  el.className = 'rmbanner'; el.setAttribute('role', 'status');
  el.innerHTML = `<span>🔔 <b>Erinnerung:</b> ${n} Punkt${n === 1 ? '' : 'e'} ${over ? `(<b style="color:var(--red)">${over} überfällig</b>)` : ''} – ${sm.slice(0, 4).map(s => esc(DL_ICON[s.area] + ' ' + DL_AREA[s.area] + ' ' + s.n)).join(' · ')}${sm.length > 4 ? ' …' : ''}</span>
    <span class="row"><button class="btn small gold" onclick="rmBanner(null);setView('dl')">Fristen ansehen</button><button class="btn small ghost" onclick="rmBanner(null)" title="Ausblenden bis zur nächsten Erinnerung">✕</button></span>`;
}
setInterval(() => { try { rmCheck(false); } catch(e){} }, 15 * 60 * 1000);

/* ---------- Einstellungen an diesem Arbeitsplatz ---------- */
function remindCardHtml(){
  const r = rmGet(), perm = 'Notification' in window ? Notification.permission : 'nein', areas = dlAreas();
  return `<div class="card" id="remindCard"><h2>🔔 Erinnerungen an diesem Arbeitsplatz ${helpBtn('dl')}</h2>
    <p class="small muted" style="margin-top:0">Diese Einstellungen gelten <b>nur für diesen PC</b> – jeder Arbeitsplatz stellt sie für sich ein. Das Programm erinnert, <b>solange es geöffnet ist</b> (beim Öffnen und danach höchstens einmal täglich mit demselben Stand).</p>
    <label class="chk"><input type="checkbox" id="rmOn" data-nokeep="1" ${r.on ? 'checked' : ''} onchange="rmSave()"> <span>Hinweis oben im Programm anzeigen</span></label>
    <label class="chk"><input type="checkbox" id="rmSys" data-nokeep="1" ${r.sys ? 'checked' : ''} onchange="rmSave()"> <span>Zusätzlich <b>Windows-Benachrichtigung</b> senden ${perm === 'granted' ? '<span class="badge green">erlaubt</span>' : perm === 'denied' ? '<span class="badge red">in Edge blockiert</span>' : '<span class="badge grey">Erlaubnis fehlt</span>'}</span></label>
    ${r.sys && perm === 'default' ? '<div class="hint small">Bitte einmal auf „Erlaubnis erteilen“ klicken und in Edge <b>Zulassen</b> wählen.</div>' : ''}
    ${r.sys && perm === 'denied' ? '<div class="warn small">Edge blockiert Benachrichtigungen für diese Seite. Klicken Sie links in der Adresszeile auf das Schloss-Symbol → <b>Berechtigungen für diese Website</b> → Benachrichtigungen auf <b>Zulassen</b>.</div>' : ''}
    <div class="grid g2" style="margin-top:8px"><div><label>Erinnern, wenn etwas fällig ist in …</label><select id="rmLead" data-nokeep="1" onchange="rmSave()">${[[3, '3 Tagen'], [7, '7 Tagen (empfohlen)'], [14, '14 Tagen'], [30, '30 Tagen']].map(([v, t]) => `<option value="${v}" ${r.lead === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div><label>Für wen? (Schulungen und Lesebestätigungen)</label><select id="rmWho" data-nokeep="1" onchange="rmSave()"><option value="">ganze Apotheke</option>${activePeople().map(p => `<option value="${esc(p.id)}" ${r.person === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div></div>
    <label style="margin-top:10px">Woran soll dieser Arbeitsplatz erinnern?</label><div class="chips">${areas.map(k => `<label class="chk" style="margin:0 12px 4px 0"><input type="checkbox" class="rmA" value="${k}" ${r.areas.includes(k) ? 'checked' : ''} onchange="rmSave()"> <span>${DL_ICON[k]} ${esc(DL_AREA[k])}</span></label>`).join('')}</div>
    <div class="row" style="margin-top:10px">${perm === 'default' ? '<button class="btn ghost small" onclick="rmPerm()">🔓 Erlaubnis erteilen</button>' : ''}<button class="btn ghost small" id="rmTest" onclick="rmTest()">🔔 Test-Erinnerung jetzt zeigen</button><button class="btn ghost small" onclick="setView('dl')">⏰ Zur Fristen-Übersicht</button></div></div>`;
}
function rmSave(){
  const o = { ...JSON.parse(lsGet('remind') || '{}'), on: document.getElementById('rmOn').checked ? 1 : 0, sys: document.getElementById('rmSys').checked ? 1 : 0, lead: +document.getElementById('rmLead').value, person: document.getElementById('rmWho').value, areas: [...document.querySelectorAll('.rmA:checked')].map(x => x.value), v: 3, last: '', sig: '' };
  rmPut(o); flash('✓ Gespeichert'); if (o.sys && 'Notification' in window && Notification.permission === 'default') rmPerm(); else render();
}
async function rmPerm(){ try { await Notification.requestPermission(); } catch(e){} render(); }
async function rmTest(){
  const items = rmItems(), sm = rmSummary(items), r = rmGet();
  if (!items.length) { flash('Zurzeit gibt es nichts, woran erinnert werden müsste. 👍'); return; }
  rmBanner(sm, items.length, items.filter(i => dlKind(i) === 'over').length);
  if (r.sys) { const ok = await rmNotify('QM-Handbuch: ' + items.length + ' Erinnerung' + (items.length === 1 ? '' : 'en'), sm.map(s => DL_AREA[s.area] + ': ' + s.n).join('\n')); flash(ok ? '✓ Hinweis und Windows-Benachrichtigung gesendet' : 'Hinweis gezeigt – Windows-Benachrichtigung nicht möglich (Erlaubnis fehlt?)'); }
  else flash('✓ Hinweis oben im Programm gezeigt');
}

/* ---------- Hilfe, Darstellung ---------- */
Object.assign(HELP, {
  dl: ['Fristen und Erinnerungen', `<p style="margin-top:0">Unter <b>⏰ Fristen</b> steht alles, was <b>fällig oder offen</b> ist – aus Handbuch (Überprüfung), Maßnahmen, Selbstinspektion, Audits, Schulungen, Meldungen, Temperatur- und Hygieneplänen, Lesebestätigungen und Managementbewertung.</p>
    <ul><li><b>🔴 Überfällig</b>, <b>🟠 in 7 Tagen</b>, <b>🟢 in 30 Tagen</b>, <b>⚪ später</b>, <b>📌 ohne Termin</b>.</li><li><b>Bereich wählen</b> (Knöpfe oben) oder <b>„Für“ eine Person</b> – dann sehen Sie nur deren offene Schulungen und Lesebestätigungen.</li><li><b>Öffnen</b> führt direkt zur Aufgabe. <b>📄 Als PDF</b> druckt die Liste.</li></ul>
    <p><b>Erinnerungen einstellen</b> (⚙️ Einstellungen → 🔔 Erinnerungen): Jeder Arbeitsplatz wählt für sich, woran er erinnert wird, wie viele Tage vorher und ob zusätzlich eine <b>Windows-Benachrichtigung</b> kommen soll (Edge fragt einmal nach der Erlaubnis).</p>
    <p class="small muted">Das Programm erinnert, <b>solange es geöffnet ist</b> – beim Öffnen und danach höchstens einmal täglich mit demselben Stand. Mitarbeiter sehen nur Schulungen, Temperatur &amp; Hygiene und Lesebestätigungen; die Leitung alles.</p>`]
});
HELP_ORDER.splice(HELP_ORDER.indexOf('si'), 0, 'dl');
(function(){
  const st = document.createElement('style');
  st.textContent = `.dlrow{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:8px 6px;border-bottom:1px solid #eee;border-left:4px solid #c9d4cc;padding-left:10px;margin:3px 0}.dlrow.over{border-left-color:var(--red);background:#fff7f6}.dlrow.soon{border-left-color:#e08a00}.dlrow.ok{border-left-color:var(--green)}.dlrow.open{border-left-color:var(--gold)}
  .dlic{font-size:20px;width:28px;text-align:center}.dldue{text-align:right;min-width:130px}.dlred{color:var(--red);font-weight:600}
  .rmbanner{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:#fff6dc;border-bottom:2px solid var(--gold);padding:8px 22px;font-size:14px;color:#5a4310}`;
  document.head.appendChild(st);
})();
