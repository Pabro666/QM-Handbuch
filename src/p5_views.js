/* ============================================================
   ANZEIGE
   ============================================================ */
const VIEWS = [['hb', '📘 Handbuch'], ['ah', '🧰 Arbeitshilfen'], ['dfl', '📑 Formulare'], ['reads', '📋 Interne Audits'], ['dl', '⏰ Fristen'], ['train', '🎓 Schulungen'], ['inc', '📝 Fehler & Beschwerden'], ['si', '🔍 Selbstinspektion', 'edit'], ['mass', '🛠️ Maßnahmen', 'edit'], ['mgmt', '🧭 Managementbewertung', 'rel'], ['links', '🔗 Links'], ['archiv', '🗄️ Archiv', 'rel'], ['hilfe', '❓ Hilfe'], ['th', '🌡️ Temperatur & Hygiene'], ['dev', '🔧 Geräte'], ['sup', '🚚 Lieferanten'], ['settings', '⚙️ Einstellungen']];
function updateTabs(){
  updateUserBtn();
  if (typeof viewOk === 'function' && !viewOk(view) && !editing) view = 'hb';
  document.getElementById('tabs').innerHTML = tabsHtml();
}
function setView(v){
  if (editing && !confirmLeave()) return;
  editing = null; view = v; if (v !== 'hb') search = '';
  render(); window.scrollTo(0, 0);
}
function render(){
  if (!connected || !ROLES[role] || document.getElementById('hdr').style.display === 'none') return;
  updateTabs();
  if (editing) return;   // Beim Bearbeiten nichts neu zeichnen (Eingaben bleiben erhalten)
  const keep = {}; app().querySelectorAll('input[id]:not([type=file]),textarea[id],select[id]').forEach(el => { if (!el.dataset.nokeep) keep[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
  const act = document.activeElement && app().contains(document.activeElement) ? document.activeElement.id : '';
  const opened = [...app().querySelectorAll('details[id]')].filter(d => d.open).map(d => d.id);
  const sy = window.scrollY, tocEl = document.querySelector('.toc'), tocY = tocEl ? tocEl.scrollTop : 0;
  if (view === 'hb') renderHb(); else if (view === 'reads') renderReads(); else if (view === 'links') renderLinks(); else if (view === 'archiv' && canRelease()) renderArchiv(); else if (view === 'settings') renderSettings(); else if (view === 'si' && canEdit()) renderSI(); else if (view === 'mass' && canEdit()) renderMass(); else if (view === 'hilfe') renderHilfe(); else if (view === 'train') renderTrain(); else if (view === 'inc') renderInc(); else if (view === 'dl') renderDl(); else if (view === 'ah') renderAh(); else if (view === 'dfl') renderDfl(); else if (view === 'th') renderTh(); else if (view === 'dev') renderDev(); else if (view === 'sup') renderSup(); else if (view === 'mgmt' && canRelease()) renderMgmt(); else { view = 'hb'; renderHb(); }
  if (typeof renderFlows === 'function') renderFlows(app());
  if (typeof renderStaff === 'function') renderStaff(app());
  Object.entries(keep).forEach(([id, v]) => { const el = document.getElementById(id); if (el && app().contains(el)) { if (el.type === 'checkbox') el.checked = v; else el.value = v; } });
  opened.forEach(id => { const d = document.getElementById(id); if (d) d.open = true; });
  if (act) { const el = document.getElementById(act); if (el) { el.focus(); if (el.setSelectionRange && el.type !== 'date') try { el.setSelectionRange(el.value.length, el.value.length); } catch(e){} } }
  const t2 = document.querySelector('.toc'); if (t2) t2.scrollTop = tocY;
  if (Math.abs(window.scrollY - sy) > 2) window.scrollTo(0, sy);
}

/* ---------- 📘 Handbuch ---------- */
function openDoc(id){ if (editing && !confirmLeave()) return; editing = null; cur = id; showDraft = false; search = ''; const x = byId(id); if (x && x.kind === 'sop' && x.parent) { tocOpen.add(x.parent); lsSet('tocOpen', JSON.stringify([...tocOpen])); } view = 'hb'; render(); window.scrollTo(0, 0); }
function tocToggle(id){ tocOpen.has(id) ? tocOpen.delete(id) : tocOpen.add(id); lsSet('tocOpen', JSON.stringify([...tocOpen])); render(); }
function tocItem(x){
  const dr = canEdit() && (x.draft || !x.v), rs = canEdit() ? reviewState(x) : '';
  return `<button class="it ${cur === x.id ? 'active' : ''}" data-doc="${esc(x.id)}" onclick="openDoc(${jsq(x.id)})"><span class="no">${esc(x.no || '')}</span><span class="t">${esc(x.title)}${dr ? ` <span class="badge draft">${x.v ? 'Entwurf' : 'neu'}</span>` : ''}${rs === 'over' ? ' <span class="badge red" title="Überprüfung überfällig">⏰</span>' : ''}</span></button>`;
}
function renderHb(){
  if (cur && !byId(cur)) cur = '';
  const x = cur ? byId(cur) : null;
  if (x && !visible(x) && x.status !== 'archiv') cur = '';
  const caps = chapters();
  const toc = `<aside class="card toc">
    <input class="search" id="q" placeholder="🔍 Im Handbuch suchen …" value="${esc(search)}" oninput="search=this.value;renderHbMain()" autocomplete="off">${tocFilterHtml()}
    <ul>${tocFiltered() ? (l => l.length ? l.map(x => `<li><div class="crow"><span class="tg"></span>${tocItem(x)}</div></li>`).join('') : '<li class="empty small">Keine passenden Einträge.</li>')(tocFiltered()) : (gs => caps.map(c => { const sops = sopsOf(c.id); return `${gs.has(c.id) ? `<li class="grp">${esc(gs.get(c.id))}</li>` : ''}<li><div class="crow">${sops.length ? `<button class="tg" title="SOPs anzeigen" onclick="tocToggle(${jsq(c.id)})">${tocOpen.has(c.id) ? '▾' : '▸'}</button>` : '<span class="tg"></span>'}${tocItem(c)}</div>
      ${sops.length && tocOpen.has(c.id) ? `<ul class="sopl">${sops.map(s => `<li>${tocItem(s)}</li>`).join('')}</ul>` : ''}</li>`; }).join(''))(groupStarts(caps))}
    ${tocFiltered() ? '' : orphanSops().map(s => `<li><div class="crow"><span class="tg"></span>${tocItem(s)}</div></li>`).join('')}</ul>
    ${!caps.length ? '<p class="empty small">Noch keine Kapitel.</p>' : ''}
    ${canEdit() ? `<div class="tools"><button class="btn ghost small" onclick="newDocDlg('kap')">➕ Neues Kapitel</button><button class="btn ghost small" onclick="importDlg()">📥 Einlesen (Word / QM-Paket)</button><button class="btn ghost small" onclick="pakExportDlg()">📦 Kapitel herunterladen (QM-Paket)</button>${canRelease() ? '<button class="btn ghost small" onclick="orderDlg()">🔢 Nummern ändern</button>' : ''}</div>` : ''}
  </aside>`;
  app().innerHTML = `<div class="hb">${toc}<section id="hbMain"></section></div>`;
  renderHbMain();
}
function orphanSops(){ return data.docs.filter(s => s.kind === 'sop' && visible(s) && !(byId(s.parent) && visible(byId(s.parent)))).sort(sortNo); }
function renderHbMain(){
  const el = document.getElementById('hbMain'); if (!el) return;
  if (search.trim().length >= 2) { el.innerHTML = searchHtml(); return; }
  const x = cur ? byId(cur) : null;
  el.innerHTML = x ? docHtml(x) : startHtml();
  if (typeof renderFlows === 'function') renderFlows(el);
  if (typeof renderStaff === 'function') renderStaff(el);
}
function searchHtml(){
  const q = search.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
  const hits = [];
  for (const x of orderedDocs(visible)) {
    const body = canEdit() && x.draft ? x.draft.body : x.body, t = htmlText(body) + flowsText(body), all = (docLabel(x) + ' ' + t).toLowerCase();
    if (!words.every(w => all.includes(w))) continue;
    const i = t.toLowerCase().indexOf(words[0]); const snip = i >= 0 ? (i > 60 ? '… ' : '') + t.slice(Math.max(0, i - 60), i + 140) + ' …' : t.slice(0, 160);
    let s = esc(snip); words.forEach(w => { s = s.replace(new RegExp('(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;') + ')', 'gi'), '<mark>$1</mark>'); });
    hits.push(`<div class="srch-hit" onclick="openDoc(${jsq(x.id)})"><b>${x.kind === 'sop' ? 'SOP: ' : ''}${esc(docLabel(x))}</b><div class="small muted">${s}</div></div>`);
  }
  return `<div class="card"><h2>Suche: „${esc(search.trim())}“</h2>${hits.length ? `<p class="small muted">${hits.length} Treffer</p>` + hits.join('') : '<p class="empty">Nichts gefunden.</p>'}
    <p><button class="btn ghost small" onclick="search='';render()">Suche beenden</button></p></div>`;
}
function startHtml(){
  const docs = orderedDocs(visible), rel = docs.filter(x => x.v > 0), last = Math.max(0, ...rel.map(x => x.relAt || 0));
  if (!data.docs.filter(x => x.status === 'aktiv').length) {
    return canEdit() ? `<div class="card"><h2>Willkommen – wie möchten Sie beginnen?</h2>
      <div class="choice c3"><button onclick="importDlg()"><span class="ic">📥</span>Ihre Word-Dateien einlesen<small>Empfohlen: Ihr bisheriges QM-Handbuch (z. B. 20 Kapitel) auf einmal übernehmen.</small></button>
      <button onclick="musterDlg()"><span class="ic">📋</span>Mustergliederung laden<small>Fertige Gliederung mit Mustertexten und SOP-Vorlagen als Entwurf zum Anpassen.</small></button>
      <button onclick="newDocDlg('kap')"><span class="ic">➕</span>Leer beginnen<small>Kapitel für Kapitel selbst anlegen.</small></button></div>
      <p class="small muted" style="margin-top:16px">Sie können das jederzeit kombinieren: erst Ihre Word-Dateien einlesen und danach fehlende Kapitel aus der Mustergliederung ergänzen.</p></div>`
      : `<div class="card center"><h2>Das Handbuch ist noch leer</h2><p>Die Leitung richtet es gerade ein.</p></div>`;
  }
  const due = canEdit() ? rel.filter(x => reviewState(x)).sort((a, b) => a.reviewDue.localeCompare(b.reviewDue)) : [];
  const drafts = canEdit() ? docs.filter(x => x.draft || !x.v) : [];
  const recent = [...rel].sort((a, b) => (b.relAt || 0) - (a.relAt || 0)).slice(0, 6);
  return `<div class="card" style="display:flex;gap:22px;align-items:center;flex-wrap:wrap"><img src="${LOGO}" alt="" style="width:120px;height:auto">
      <div style="flex:1;min-width:240px"><h2 style="font-size:24px;margin-bottom:4px">${esc(hbTitle())} ${helpBtn('start')}</h2><div class="muted">${esc(apoName())}</div>
      <div class="meta" style="margin-top:10px"><span><b>${rel.filter(x => x.kind === 'kap').length}</b> Kapitel</span><span><b>${rel.filter(x => x.kind === 'sop').length}</b> SOPs</span>${last ? `<span>Stand: <b>${fmtTs(last)}</b></span>` : ''}${S().qmb ? `<span>QM-Beauftragte/r: <b>${esc(S().qmb)}</b></span>` : ''}</div></div>
      <div class="row"><button class="btn gold" onclick="downloadMenu()">⬇️ Herunterladen</button></div></div>
    ${dashHtml()}
    ${lead() && !activePeople().length ? `<div class="card"><h2>👥 Mitarbeiter eintragen</h2><p style="margin-top:0">Für die Lesebestätigung braucht das Programm die Namen der Mitarbeiter. Am einfachsten übernehmen Sie Namen und Kürzel aus dem Kalender – weitere Mitarbeiter können Sie jederzeit ergänzen.</p><div class="row"><button class="btn gold" onclick="peopleFromCal()">📅 Aus dem Kalender übernehmen</button><button class="btn ghost" onclick="setView('settings')">Von Hand eintragen</button></div></div>` : ''}
    ${lead() && !varchOn() ? `<div class="hint">🗂️ Das Ablegen alter Versionen im Archivordner ist zurzeit <b>ausgeschaltet</b> (Einführungsphase). Bitte nach der Einführung wieder einschalten: ⚙️ Einstellungen → „Alte Versionen aufbewahren“.</div>` : ''}
    ${due.length ? `<div class="card"><h2>⏰ Überprüfung fällig</h2><table class="lst"><tbody>${due.map(x => `<tr><td><a href="#" onclick="openDoc(${jsq(x.id)});return false">${esc(docName(x))}</a></td><td class="nw">${reviewState(x) === 'over' ? '<span class="badge red">überfällig seit ' + fmtDate(x.reviewDue) + '</span>' : '<span class="badge draft">fällig am ' + fmtDate(x.reviewDue) + '</span>'}</td></tr>`).join('')}</tbody></table>
      <p class="small muted" style="margin-bottom:0">Kapitel lesen, ggf. anpassen und neu freigeben. Ist nichts zu ändern: im Kapitel auf „✔️ Geprüft – unverändert gültig“ klicken.</p></div>` : ''}
    ${drafts.length ? `<div class="card"><h2>✏️ Entwürfe (noch nicht freigegeben)</h2><table class="lst"><tbody>${drafts.map(x => `<tr><td><a href="#" onclick="openDoc(${jsq(x.id)});return false">${esc(docName(x))}</a></td><td class="small muted nw">${x.draft ? 'geändert ' + fmtTs(x.draft.at) : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
    <div class="card"><h2>Zuletzt freigegeben</h2>${recent.length ? `<table class="lst"><tbody>${recent.map(x => `<tr><td><a href="#" onclick="openDoc(${jsq(x.id)});return false">${esc(docName(x))}</a></td><td class="small muted nw">Version ${x.v} · ${fmtTs(x.relAt)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Noch nichts freigegeben.</p>'}</div>
    <p class="small muted">Links im Inhaltsverzeichnis ein Kapitel anklicken. Der Pfeil ▸ klappt die SOPs eines Kapitels auf.</p>`;
}
function metaHtml(x){
  const rs = reviewState(x);
  return `${x.ref ? `<div class="refline">§ Rechtsgrundlage: <b>${esc(x.ref)}</b></div>` : ''}<div class="meta">${x.v ? `<span>Version <b>${x.v}</b></span><span>Freigegeben <b>${fmtTs(x.relAt)}</b>${x.relBy ? ' von <b>' + esc(x.relBy) + '</b>' : ''}</span>` : '<span><span class="badge draft">Noch nicht freigegeben</span></span>'}
    ${x.author ? `<span>Erstellt/geprüft: <b>${esc(x.author)}</b></span>` : ''}
    ${x.reviewDue && x.v ? `<span>Nächste Überprüfung: <b ${rs === 'over' ? 'style="color:var(--red)"' : ''}>${fmtDate(x.reviewDue)}</b>${rs === 'over' ? ' <span class="badge red">überfällig</span>' : rs === 'soon' ? ' <span class="badge draft">bald fällig</span>' : ''}</span>` : ''}
    ${x.lastCheck ? `<span>Zuletzt geprüft: <b>${fmtTs(x.lastCheck.at)}</b>${x.lastCheck.by ? ' (' + esc(x.lastCheck.by) + ')' : ''}</span>` : ''}</div>`;
}
function docHtml(x){
  const par = x.kind === 'sop' ? byId(x.parent) : null;
  const arch = x.status === 'archiv';
  const draftView = canEdit() && x.draft && (showDraft || !x.v);
  const body = draftView ? x.draft.body : x.body;
  const sops = x.kind === 'kap' && !arch ? sopsOf(x.id) : [];
  const L = canEdit(), R = canRelease();
  return `<div class="card">
    ${par ? `<div class="crumb">📘 <a onclick="openDoc(${jsq(par.id)})">${esc(docLabel(par))}</a> › SOP</div>` : ''}
    ${arch ? `<div class="warn">🗄️ <b>Archiviert</b> am ${fmtTs(x.archivedAt)}${x.archivedBy ? ' von ' + esc(x.archivedBy) : ''}${x.archiveNote ? ' – „' + esc(x.archiveNote) + '“' : ''}. Gilt nicht mehr. ${R ? `<button class="btn small gold" onclick="restoreDoc(${jsq(x.id)})">Wiederherstellen</button>` : ''}</div>` : ''}
    <div class="doc-head"><h2>${x.no ? `<span class="no">${esc(draftView && x.draft.no != null ? x.draft.no : x.no)}</span>` : ''}${x.kind === 'sop' ? 'SOP: ' : ''}${esc(draftView && x.draft.title ? x.draft.title : x.title)}</h2></div>
    ${metaHtml(x)}
    ${L && x.draft && x.v ? `<div class="hint">✏️ Es gibt einen <b>Entwurf</b> mit Änderungen (${fmtTsT(x.draft.at)}). Mitarbeiter sehen weiterhin Version ${x.v}.
      <button class="btn small ${showDraft ? 'ghost' : 'gold'}" onclick="showDraft=!showDraft;render()">${showDraft ? 'Gültige Version ansehen' : 'Entwurf ansehen'}</button></div>` : ''}
    ${L && !x.v && !arch ? `<div class="hint">Dieses ${KIND[x.kind]} ist <b>noch nicht freigegeben</b>. Mitarbeiter sehen es erst nach der Freigabe.</div>` : ''}
    <div class="acts">
      ${L && !arch ? `<button class="btn gold" onclick="editDoc(${jsq(x.id)})">✏️ Bearbeiten</button>${R && (x.draft || !x.v) ? `<button class="btn green" onclick="releaseDlg(${jsq(x.id)})">✅ Freigeben …</button>` : ''}` : ''}
      <button class="btn ghost" onclick="exportWord(${jsq(x.id)}${draftView ? ',{draft:true}' : ''})">📄 Word</button>
      <button class="btn ghost" onclick="exportPdf(${jsq(x.id)}${draftView ? ',{draft:true}' : ''})">🖨️ PDF / Drucken</button>
      ${L && !arch ? `<button class="btn ghost" title="Dieses ${x.kind === 'sop' ? 'SOP' : 'Kapitel mit seinen SOPs'} als QM-Paket herunterladen (z. B. zur Überarbeitung) – danach mit „📥 Einlesen“ wieder hochladen" onclick="pakExportDlg([${jsq(x.id)}])">📦 Zur Überarbeitung herunterladen</button>` : ''}
      ${x.hist.length || x.v ? `<button class="btn ghost" onclick="versionsDlg(${jsq(x.id)})">🕘 Versionen (${x.hist.length + (x.v ? 1 : 0)})</button>` : ''}
      ${L && x.files.length ? `<button class="btn ghost" onclick="filesDlg(${jsq(x.id)})">📎 Original-Datei</button>` : ''}
      ${R && !arch && x.v && reviewState(x) ? `<button class="btn ghost" onclick="checkedDlg(${jsq(x.id)})">✔️ Geprüft – unverändert gültig</button>` : ''}
      ${R && !arch ? `<button class="btn danger" onclick="archiveDlg(${jsq(x.id)})">🗄️ Archivieren</button>` : ''}
    </div>
    <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">
    <div class="doc-body">${body ? sanitizeHtml(body) : '<p class="empty">Noch kein Inhalt.' + (L && !arch ? ' Klicken Sie auf „✏️ Bearbeiten“.' : '') + '</p>'}</div>
    ${x.kind === 'kap' && !arch ? bakBoxHtml(x, sops.length) : ''}
    ${!arch ? docLinksHtml(x) : ''}
    ${x.kind === 'kap' && !arch ? `<div class="sops"><h3>📑 SOPs zu diesem Kapitel ${L ? `<button class="btn ghost small" onclick="newDocDlg('sop', ${jsq(x.id)})">➕ SOP hinzufügen</button><button class="btn ghost small" onclick="importDlg(${jsq(x.id)})">📥 SOP aus Word</button>` : ''}</h3><p class="small muted" style="margin:0 0 8px">Verbindliche, freigegebene Regeln.${typeof modOn !== 'function' || modOn('ah') ? ' Praktische Tipps vom Team stehen getrennt davon unter 🧰 Arbeitshilfen.' : ''}</p>
      ${sops.length ? sops.map(s => `<details class="sop" id="sopd_${esc(s.id)}"><summary>📑 ${esc(docLabel(s))}<span class="s-r">${L && (s.draft || !s.v) ? '<span class="badge draft">Entwurf</span>' : ''}<span class="small muted">${s.v ? 'V' + s.v + ' · ' + fmtTs(s.relAt) : ''}</span><button class="btn ghost small" onclick="event.preventDefault();openDoc(${jsq(s.id)})">Öffnen ›</button></span></summary>
        <div class="sb doc-body">${(canEdit() && s.draft && !s.v ? s.draft.body : s.body) ? sanitizeHtml(canEdit() && s.draft && !s.v ? s.draft.body : s.body) : '<p class="empty">Noch kein Inhalt.</p>'}</div></details>`).join('') : '<p class="empty small">Keine SOPs.</p>'}</div>` : ''}
    ${needsRead(x) && !arch ? readBoxHtml(x) : ''}
  </div>`;
}
function readBoxHtml(x){
  const ppl = activePeople();
  return `<div class="readbox" id="readbox"><h3>✅ Gelesen und verstanden</h3>
    ${ppl.length ? `<p class="small muted" style="margin-top:0">Bitte nach dem Lesen auf <b>Ihren Namen</b> klicken. Grün = bestätigt, orange = nur eine ältere Fassung gelesen – bitte erneut bestätigen.</p>
    <div class="chips">${ppl.map(p => { const st = readState(x, p.id), r = readOf(x.id, p.id);
      return `<button class="chip ${st === 'y' ? 'ok' : st === 'o' ? 'old' : ''}" data-pid="${esc(p.id)}" title="${st === 'y' ? 'Bestätigt am ' + fmtTsT(r.at) : st === 'o' ? 'Version ' + r.v + ' gelesen – bitte die neue Version lesen' : 'Noch nicht bestätigt'}" onclick="readClick(${jsq(x.id)}, ${jsq(p.id)})">${st === 'y' ? '✓ ' : st === 'o' ? '⟳ ' : ''}${esc(p.name)}${p.short ? ' (' + esc(p.short) + ')' : ''}</button>`; }).join('')}</div>`
    : `<p class="empty small" style="margin:0">Es sind noch keine Mitarbeiter eingetragen.${lead() ? ' Bitte unter ⚙️ Einstellungen → Mitarbeiter anlegen.' : ''}</p>`}</div>`;
}
function readClick(docId, pid){
  const x = byId(docId), p = personById(pid); if (!x || !p) return;
  const st = readState(x, pid);
  if (st === 'y') {
    if (!lead()) return alertBox('Schon bestätigt', `${esc(p.name)} hat dieses ${KIND[x.kind]} am ${fmtTsT(readOf(docId, pid).at)} als gelesen bestätigt.`);
    return dialog('Bestätigung zurücknehmen?', `<p style="margin-top:0">${esc(p.name)} hat „${esc(docLabel(x))}“ am ${fmtTsT(readOf(docId, pid).at)} bestätigt. Soll diese Bestätigung gelöscht werden?</p>`,
      [['Abbrechen', 'ghost', closeDlg], ['Zurücknehmen', 'danger', () => { closeDlg(); mutate(d => { const r = d.reads[docId]; if (r) delete r[pid]; logAdd(d, 'Lesebestätigung zurückgenommen: ' + p.name + ' – ' + docLabel(x)); }); }]]);
  }
  dialog('✅ Gelesen und verstanden', `<p style="margin-top:0;font-size:17px">Hiermit bestätige ich, <b>${esc(p.name)}</b>, dass ich<br><b>${esc(docName(x))}</b> (Version ${x.v})<br>gelesen und verstanden habe.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['✓ Ja, bestätigen', 'green', () => { closeDlg(); confirmRead(docId, pid); }]]);
}
function confirmRead(docId, pid){
  const x = byId(docId), p = personById(pid);
  mutate(d => { const y = d.docs.find(z => z.id === docId); if (!y || !y.v) return false; (d.reads[docId] ||= {})[pid] = { v: y.v, at: Date.now(), pc: PC }; }).then(() => { if (lastSaveOk) flash('✓ Danke, ' + (p ? p.name : '') + '! Bestätigt: ' + (x ? docLabel(x) : '')); });
}

/* ---------- Neu, Bearbeiten, Freigeben ---------- */
function newDocDlg(kind, parent){
  if (!canEdit()) return;
  const caps = chapters();
  if (kind === 'sop' && !caps.length) return alertBox('Erst ein Kapitel anlegen', 'Eine SOP gehört immer zu einem Kapitel. Bitte legen Sie zuerst ein Kapitel an.');
  const kn = data.docs.filter(x => x.kind === 'kap' && x.status === 'aktiv').map(x => String(x.no || ''));
  const nextNo = kind === 'kap' && !kn.some(n => groupKey(n)) ? String(Math.max(0, ...kn.map(n => parseInt(n, 10) || 0)) + 1) : '';
  dialog(kind === 'sop' ? '➕ Neue SOP' : '➕ Neues Kapitel', `<div class="grid g4"><div><label>Nr.</label><input id="nNo" value="${esc(nextNo)}" maxlength="12" placeholder="${kind === 'sop' ? 'z. B. C 8.1' : 'z. B. C 12'}"></div><div><label>Titel *</label><input id="nTitle" maxlength="150" placeholder="${kind === 'sop' ? 'z. B. Umgang mit Rückrufen' : 'z. B. Personal und Schulung'}"></div></div>
    ${kind === 'sop' ? `<div style="margin-top:10px"><label>Gehört zu Kapitel</label><select id="nPar">${caps.map(c => `<option value="${esc(c.id)}" ${c.id === parent ? 'selected' : ''}>${esc(docLabel(c))}</option>`).join('')}</select></div>` : ''}
    ${kind === 'sop' ? `<div style="margin-top:10px"><label>Vorlage</label><select id="nTpl"><option value="sop">SOP-Gliederung (Zweck, Geltungsbereich, Zuständigkeit, Ablauf, Dokumentation)</option><option value="">Leer</option></select></div>` : ''}`,
    [['Abbrechen', 'ghost', closeDlg], ['Anlegen und bearbeiten', 'gold', () => {
      const title = document.getElementById('nTitle').value.trim(), no = normNo(document.getElementById('nNo').value);
      if (!title) return document.getElementById('nTitle').focus();
      const par = kind === 'sop' ? document.getElementById('nPar').value : '', tpl = kind === 'sop' && document.getElementById('nTpl').value === 'sop' ? SOP_TPL : '';
      const id = uid(kind === 'sop' ? 's' : 'k'), now = Date.now();
      closeDlg();
      mutate(d => { const ord = Math.max(0, ...d.docs.map(x => x.order || 0)) + 1; d.docs.push({ id, kind, parent: par, no, title, order: ord, status: 'aktiv', body: '', v: 0, readV: 0, readReq: true, hist: [], files: [], createdAt: now, updatedAt: now, reviewDue: '', draft: { body: tpl, title, no, at: now, by: whoAmI() } }); logAdd(d, KIND[kind] + ' angelegt: ' + (no ? no + ' ' : '') + title); })
        .then(() => { if (lastSaveOk) { cur = id; if (par) tocOpen.add(par); editDoc(id); } });
    }]]);
  setTimeout(() => document.getElementById('nTitle')?.focus(), 50);
}
let edDirty = false;
function relByDefault(){ return me() ? whoAmI() : (S().owner || lsGet('lastBy') || ''); }
function confirmLeave(){ if (!edDirty) return true; return window.confirm('Ihre Änderungen sind noch nicht gespeichert. Trotzdem verlassen?'); }
function editDoc(id){
  const x = byId(id); if (!x || !canEdit()) return;
  editing = { id }; edDirty = false; view = 'hb'; cur = id; updateTabs();
  const src = x.draft || { body: x.body, title: x.title, no: x.no };
  const caps = chapters().filter(c => c.id !== x.id);
  app().innerHTML = `<div class="card"><h2>✏️ ${x.kind === 'sop' ? 'SOP' : 'Kapitel'} bearbeiten ${helpBtn('edit')}</h2>
    <div class="grid" style="grid-template-columns:110px 1fr ${x.kind === 'sop' ? '1fr' : ''}"><div><label>Nr.</label><input id="edNo" value="${esc(src.no ?? x.no)}" maxlength="12" oninput="edDirty=true"></div>
      <div><label>Titel</label><input id="edTitle" value="${esc(src.title || x.title)}" maxlength="150" oninput="edDirty=true"></div>
      ${x.kind === 'sop' ? `<div><label>Gehört zu Kapitel</label><select id="edPar" onchange="edDirty=true">${caps.map(c => `<option value="${esc(c.id)}" ${c.id === x.parent ? 'selected' : ''}>${esc(docLabel(c))}</option>`).join('')}</select></div>` : ''}</div>
    <div class="row" style="margin:10px 0"><label class="chk"><input type="checkbox" id="edRead" ${x.readReq !== false ? 'checked' : ''} onchange="edDirty=true"> Mitarbeiter sollen das Lesen bestätigen</label>
      <span class="row"><label class="small" style="margin:0">§ Rechtsgrundlage</label><input id="edRef" value="${esc(x.ref || '')}" style="width:200px" maxlength="120" placeholder="z. B. § 4 ApBetrO" oninput="edDirty=true"></span>
      <span style="margin-left:auto" class="row"><label class="small" style="margin:0">Erstellt / geprüft von</label><input id="edAuthor" value="${esc(x.author || '')}" style="width:220px" placeholder="optional" oninput="edDirty=true"></span></div>
    ${x.kind === 'kap' ? `<details class="edbak"><summary>📚 Leitlinien der Bundesapothekerkammer unter diesem Kapitel (${bakClean(x.bak).length ? bakClean(x.bak).length + ' Link' + (bakClean(x.bak).length > 1 ? 's' : '') : 'Gesamtübersicht'}) ${helpBtn('bak')}</summary>
      <p class="small muted" style="margin:6px 0">Eine Zeile je Link: <b>Titel | https://…</b> – leer lassen = Link zur Gesamtübersicht der BAK-Leitlinien. Gilt sofort beim Speichern (kein neues Lesen nötig).</p>
      <textarea id="edBak" rows="4" style="width:100%;font-size:13px" placeholder="Leitlinie: Hygienemanagement | https://www.abda.de/…" oninput="edDirty=true">${esc(bakToText(x))}</textarea></details>` : ''}
    <div class="edbar" id="edbar">
      <select onchange="edCmd('formatBlock', this.value); this.value=''" title="Absatz-Art"><option value="">Absatz-Art …</option><option value="P">Normaler Text</option><option value="H2">Überschrift 1</option><option value="H3">Überschrift 2</option><option value="H4">Überschrift 3</option><option value="BLOCKQUOTE">Hinweis-Kasten</option></select>
      <span class="sep"></span><button onclick="edCmd('bold')" title="Fett (Strg+B)"><b>F</b></button><button onclick="edCmd('italic')" title="Kursiv (Strg+I)"><i>K</i></button><button onclick="edCmd('underline')" title="Unterstrichen (Strg+U)"><u>U</u></button>
      <span class="sep"></span><button onclick="edCmd('insertUnorderedList')" title="Aufzählung">• Liste</button><button onclick="edCmd('insertOrderedList')" title="Nummerierte Liste">1. Liste</button><button onclick="edCmd('outdent')" title="Einzug verringern">⇤</button><button onclick="edCmd('indent')" title="Einzug vergrößern">⇥</button>
      <span class="sep"></span><button onclick="edFlow()" title="Ablaufdiagramm (Flussdiagramm) an der Schreibmarke einfügen">🔀 Ablaufdiagramm</button><button onclick="edStaff()" title="Mitarbeiterliste einfügen – wird automatisch aus ⚙️ Einstellungen → Mitarbeiter erstellt">👥 Mitarbeiterliste</button><button onclick="edTable()" title="Tabelle einfügen">▦ Tabelle</button><button onclick="edRow()" title="Zeile unter der aktuellen Tabellenzeile einfügen">+ Zeile</button><button onclick="edLink()" title="Link einfügen">🔗 Link</button><button onclick="document.getElementById('edImg').click()" title="Bild einfügen">🖼️ Bild</button><button onclick="edCmd('insertHorizontalRule')" title="Trennlinie">―</button>
      <span class="sep"></span><button onclick="edCmd('removeFormat')" title="Formatierung entfernen">⌫ Format</button><button onclick="edCmd('undo')" title="Rückgängig (Strg+Z)">↶</button><button onclick="edCmd('redo')" title="Wiederholen (Strg+Y)">↷</button>
      <span class="sep"></span><button onclick="document.getElementById('edWord').click()" title="Inhalt aus einer Word-Datei übernehmen (ersetzt den Text)">📥 Aus Word</button>
      <input type="file" id="edImg" accept="image/png,image/jpeg,image/gif" style="display:none" onchange="edImage(this)"><input type="file" id="edWord" accept=".docx" style="display:none" onchange="edFromWord(this)">
    </div>
    <div class="editor doc-body" id="edBody" contenteditable="true" spellcheck="true" lang="de"></div>
    <div class="row" style="margin-top:14px"><button class="btn gold" onclick="edSave(false)">💾 Entwurf speichern</button>${canRelease() ? '<button class="btn green" onclick="edSave(true)">✅ Speichern und freigeben …</button>' : ''}<button class="btn ghost" onclick="edCancel()">Abbrechen</button>
      <span class="small muted" style="margin-left:auto">Ein <b>Entwurf</b> ist nur für die Leitung sichtbar. Mitarbeiter sehen weiterhin die freigegebene Version.</span></div></div>`;
  const ed = document.getElementById('edBody');
  ed.innerHTML = sanitizeHtml(src.body || '');
  window.onFlowChanged = () => { edDirty = true; };
  if (typeof renderFlows === 'function') renderFlows(ed, { edit: true });
  if (typeof renderStaff === 'function') renderStaff(ed, { edit: true });
  ed.addEventListener('input', () => edDirty = true);
  ed.addEventListener('paste', e => {
    const h = e.clipboardData && e.clipboardData.getData('text/html'), t = e.clipboardData && e.clipboardData.getData('text/plain');
    e.preventDefault();
    if (h) { document.execCommand('insertHTML', false, sanitizeHtml(h)); if (typeof renderFlows === 'function') renderFlows(ed, { edit: true }); if (typeof renderStaff === 'function') renderStaff(ed, { edit: true }); }
    else if (t) document.execCommand('insertText', false, t);
  });
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch(e){}
  window.scrollTo(0, 0); setTimeout(() => ed.focus(), 50);
}
function edCmd(c, v){ const ed = document.getElementById('edBody'); ed.focus(); if (c === 'formatBlock') { if (!v) return; v = '<' + v + '>'; } document.execCommand(c, false, v); edDirty = true; }
function edFlow(){
  saveSel();
  flowEditDlg(null, f => {
    const ed = document.getElementById('edBody'); if (!ed) return;
    ed.focus(); restoreSel();
    const mark = 'qf' + Date.now();
    const blk = flowNewBlockHtml(f).replace('<div class="qm-flow"', '<div class="qm-flow" id="' + mark + '"');
    if (!savedRange) { ed.insertAdjacentHTML('beforeend', blk + '<p><br></p>'); }
    else document.execCommand('insertHTML', false, blk + '<p><br></p>');
    let el = document.getElementById(mark);
    if (!el) { ed.insertAdjacentHTML('beforeend', blk + '<p><br></p>'); el = document.getElementById(mark); }   // falls der Browser den Block verworfen hat
    if (el) el.removeAttribute('id');
    renderFlows(ed, { edit: true }); edDirty = true;
    flash('✓ Ablaufdiagramm eingefügt – zum Ändern auf „✏️ Ablauf bearbeiten“ klicken');
  });
}
function edTable(){
  dialog('▦ Tabelle einfügen', `<div class="grid g2"><div><label>Spalten</label><input id="tC" type="number" min="1" max="12" value="3"></div><div><label>Zeilen</label><input id="tR" type="number" min="1" max="60" value="4"></div></div>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="tH" checked> Erste Zeile als Überschrift</label>`,
    [['Abbrechen', 'ghost', closeDlg], ['Einfügen', 'gold', () => {
      const c = Math.max(1, Math.min(12, +document.getElementById('tC').value || 3)), r = Math.max(1, Math.min(60, +document.getElementById('tR').value || 4)), h = document.getElementById('tH').checked;
      closeDlg();
      let x = '<table><tbody>'; for (let i = 0; i < r; i++) { x += '<tr>'; for (let j = 0; j < c; j++) x += i === 0 && h ? '<th>Überschrift</th>' : '<td><br></td>'; x += '</tr>'; } x += '</tbody></table><p><br></p>';
      const ed = document.getElementById('edBody'); ed.focus(); restoreSel(); document.execCommand('insertHTML', false, x); edDirty = true;
    }]]);
  saveSel();
}
let savedRange = null;
function saveSel(){ const s = getSelection(); savedRange = s.rangeCount && document.getElementById('edBody').contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null; }
function restoreSel(){ if (!savedRange) return; const s = getSelection(); s.removeAllRanges(); s.addRange(savedRange); }
function edRow(){
  const s = getSelection(); let n = s.anchorNode; while (n && n.nodeName !== 'TR' && n.id !== 'edBody') n = n.parentNode;
  if (!n || n.nodeName !== 'TR') return flash('Bitte zuerst in eine Tabellenzeile klicken');
  const tr = document.createElement('tr'); [...n.children].forEach(c => { const td = document.createElement('td'); td.innerHTML = '<br>'; if (c.colSpan > 1) td.colSpan = c.colSpan; tr.appendChild(td); });
  n.after(tr); edDirty = true;
}
function edLink(){
  saveSel();
  dialog('🔗 Link einfügen', `<label>Adresse (z. B. https://www.abda.de)</label><input id="lkU" placeholder="https://"><label style="margin-top:10px">Angezeigter Text (optional)</label><input id="lkT">`,
    [['Abbrechen', 'ghost', closeDlg], ['Einfügen', 'gold', () => {
      let u = document.getElementById('lkU').value.trim(); const t = document.getElementById('lkT').value.trim();
      if (u && !/^[a-z]+:/i.test(u)) u = (u.includes('@') ? 'mailto:' : 'https://') + u;
      if (!safeUrl(u)) return alertBox('Ungültige Adresse', 'Bitte eine Internet-Adresse eingeben, die mit https:// beginnt.');
      closeDlg(); const ed = document.getElementById('edBody'); ed.focus(); restoreSel();
      const sel = getSelection(); const txt = t || (sel && String(sel)) || u;
      document.execCommand('insertHTML', false, `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(txt)}</a>`); edDirty = true;
    }]]);
  setTimeout(() => document.getElementById('lkU')?.focus(), 50);
}
async function edImage(input){
  const f = input.files[0]; input.value = ''; if (!f) return;
  const mime = IMG_MIME[(f.name.split('.').pop() || '').toLowerCase()] || f.type; if (!/^image\/(png|jpeg|gif)$/.test(mime)) return alertBox('Format nicht möglich', 'Bitte ein Bild als PNG, JPG oder GIF wählen.');
  const src = await shrinkImage(new Uint8Array(await f.arrayBuffer()), mime);
  const ed = document.getElementById('edBody'); ed.focus(); document.execCommand('insertHTML', false, `<img src="${src}" alt="">`); edDirty = true;
}
function edValues(){
  return { body: sanitizeHtml(document.getElementById('edBody').innerHTML), title: document.getElementById('edTitle').value.trim(), no: normNo(document.getElementById('edNo').value),
    parent: document.getElementById('edPar') ? document.getElementById('edPar').value : null, readReq: document.getElementById('edRead').checked, author: document.getElementById('edAuthor').value.trim(), ref: (document.getElementById('edRef') || { value: '' }).value.trim() };
}
async function edSave(andRelease){
  const id = editing.id, v = edValues();
  const bt = document.getElementById('edBak'), bp = bt ? bakParse(bt.value) : null;
  if (bp && (bp.bad.length || bp.tooMany)) return alertBox('Leitlinien-Links prüfen', bp.tooMany ? 'Bitte höchstens 15 Links eintragen.' : 'Diese Zeilen enthalten keinen gültigen Link (er muss mit <b>https://</b> beginnen):<ul>' + bp.bad.map(z => '<li>' + esc(z) + '</li>').join('') + '</ul>Schreibweise: <b>Titel | https://…</b>');
  if (!canEdit()) return alertBox('Nicht mehr angemeldet', 'Sie sind nicht mehr angemeldet. Bitte oben über „🔑 Anmelden“ neu anmelden – Ihre Eingaben bleiben so lange hier stehen.');
  if (!v.title) return alertBox('Titel fehlt', 'Bitte geben Sie einen Titel ein.');
  let orig = '';
  if (editing.newFile) { try { orig = await saveOriginal(editing.newFile.name, editing.newFile.bytes); } catch(e){} }
  const nf = editing.newFile;
  await mutate(d => {
    const x = d.docs.find(y => y.id === id); if (!x) return false;
    x.draft = { body: v.body, title: v.title, no: v.no, at: Date.now(), by: whoAmI() };
    if (v.parent) x.parent = v.parent;
    x.readReq = v.readReq; x.author = v.author; if (v.ref) x.ref = v.ref; else delete x.ref; x.updatedAt = Date.now();
    if (bp && x.kind === 'kap') { if (bp.ok.length) x.bak = bp.ok; else delete x.bak; }
    if (orig) x.files.push({ name: nf.name, path: orig, at: Date.now(), size: nf.size });
  }, true);
  if (!lastSaveOk) return;
  edDirty = false; editing = null;
  if (andRelease) { render(); releaseDlg(id); } else { showDraft = true; render(); flash('✓ Entwurf gespeichert'); }
}
function edCancel(){ if (!confirmLeave()) return; edDirty = false; editing = null; render(); }
function releaseDlg(id){
  const x = byId(id); if (!x || !canRelease()) return;
  const first = !x.v;
  if (!x.draft && x.v) return alertBox('Nichts zu tun', 'Es gibt keine Änderungen, die freigegeben werden müssten.');
  const due = addMonths(today(), reviewMonths());
  dialog('✅ ' + KIND[x.kind] + ' freigeben', `<p style="margin-top:0"><b>${esc(docLabel({ ...x, ...(x.draft || {}) }))}</b> wird als <b>Version ${x.v + 1}</b> gültig. ${first ? '' : 'Die bisherige Version ' + x.v + ' bleibt im Verlauf erhalten' + (varchOn() && !demo ? ' und wird zusätzlich als Word-Datei im Ordner „' + esc(ARCH_DIR) + '“ abgelegt.' : '.')}</p>
    <div class="grid g2"><div><label>Freigegeben von *</label><input id="rBy" value="${esc(relByDefault())}" placeholder="Name"></div><div><label>Nächste Überprüfung</label><input id="rDue" type="date" value="${esc(x.reviewDue && x.reviewDue > today() && !first ? x.reviewDue : due)}"></div></div>
    <label style="margin-top:10px">Was wurde geändert? ${first ? '' : '*'}</label><input id="rNote" value="${first ? 'Erstfreigabe' : ''}" maxlength="300" placeholder="z. B. Ablauf bei Rückrufen ergänzt">
    ${!first && x.readReq !== false ? `<label class="chk" style="margin-top:12px"><input type="checkbox" id="rRe" checked> <span><b>Alle Mitarbeiter müssen die neue Version lesen und bestätigen</b><br><span class="small muted">Ohne Haken (z. B. nur Tippfehler korrigiert) bleiben die bisherigen Bestätigungen gültig.</span></span></label>` : ''}${trRelChk()}`,
    [['Abbrechen', 'ghost', closeDlg], ['✅ Jetzt freigeben', 'green', async () => {
      const by = document.getElementById('rBy').value.trim(), note = document.getElementById('rNote').value.trim(), dueV = document.getElementById('rDue').value, re = document.getElementById('rRe') ? document.getElementById('rRe').checked : true, tr = !!(document.getElementById('rTr') || {}).checked;
      if (!by) return document.getElementById('rBy').focus();
      if (!note && !first) return document.getElementById('rNote').focus();
      lsSet('lastBy', by);
      const btn = document.querySelector('#dlgF .btn.green'); if (btn) { btn.disabled = true; btn.textContent = 'Wird freigegeben …'; }
      const ent = first ? [] : await archiveOld([id], 'abgelöst durch Version ' + (x.v + 1)); if (ent === false) return;
      closeDlg();
      mutate(d => {
        const y = d.docs.find(z => z.id === id); if (!y) return false;
        d.varch.push(...ent);
        const dr = y.draft || { body: y.body, title: y.title, no: y.no };
        if (y.v) y.hist.push({ v: y.v, title: y.title, no: y.no, body: y.body, relAt: y.relAt, relBy: y.relBy, note: y.note, author: y.author });
        y.v = (y.v || 0) + 1; y.body = dr.body; y.title = dr.title || y.title; if (dr.no != null) y.no = dr.no;
        y.relAt = Date.now(); y.relBy = by; y.note = note || 'Erstfreigabe'; y.reviewDue = dueV || ''; y.draft = null; y.lastCheck = null;
        if (re || y.v === 1) y.readV = y.v;
        logAdd(d, KIND[y.kind] + ' freigegeben: ' + docLabel(y) + ' – Version ' + y.v + ' (' + y.note + ')');
      }).then(() => { if (lastSaveOk) { showDraft = false; flash('✓ Freigegeben – Version ' + byId(id).v); if (tr) trFromDocs([id], first ? '' : note); } });
    }]]);
}
function checkedDlg(id){
  const x = byId(id); if (!x || !canRelease()) return;
  dialog('✔️ Geprüft – unverändert gültig', `<p style="margin-top:0">„${esc(docLabel(x))}“ wurde überprüft und gilt <b>unverändert</b> weiter (Version ${x.v}). Das wird mit Datum festgehalten.</p>
    <div class="grid g2"><div><label>Geprüft von *</label><input id="cBy" value="${esc(relByDefault())}"></div><div><label>Nächste Überprüfung</label><input id="cDue" type="date" value="${addMonths(today(), reviewMonths())}"></div></div>`,
    [['Abbrechen', 'ghost', closeDlg], ['Bestätigen', 'gold', () => {
      const by = document.getElementById('cBy').value.trim(), due = document.getElementById('cDue').value; if (!by) return document.getElementById('cBy').focus();
      lsSet('lastBy', by); closeDlg(); mutate(d => { const y = d.docs.find(z => z.id === id); if (!y) return false; y.lastCheck = { at: Date.now(), by }; y.reviewDue = due; logAdd(d, 'Überprüft, unverändert gültig: ' + docLabel(y) + ' (' + by + ')'); });
    }]]);
}
function versionsDlg(id){
  const x = byId(id); if (!x) return;
  const all = [...x.hist.map((h, i) => ({ ...h, i })), ...(x.v ? [{ v: x.v, title: x.title, no: x.no, body: x.body, relAt: x.relAt, relBy: x.relBy, note: x.note, author: x.author, current: 1 }] : [])].sort((a, b) => b.v - a.v);
  dialog('🕘 Versionen: ' + docLabel(x), `<table class="lst"><thead><tr><th>Version</th><th>Freigegeben</th><th>Änderung</th><th></th></tr></thead><tbody>
    ${all.map(h => `<tr><td><b>${h.v}</b>${h.current ? ' <span class="badge green">gültig</span>' : ''}</td><td class="nw">${fmtTs(h.relAt)}<div class="small muted">${esc(h.relBy || '')}</div></td><td class="small">${esc(h.note || '')}</td>
      <td class="nw"><button class="btn ghost small" onclick="verView(${jsq(id)}, ${h.v})">Ansehen</button><button class="btn ghost small" onclick="verWord(${jsq(id)}, ${h.v})">📄</button>${canEdit() && !h.current && x.status === 'aktiv' ? `<button class="btn ghost small" title="Diese alte Version als Entwurf zurückholen" onclick="verRestore(${jsq(id)}, ${h.v})">↩️</button>` : ''}</td></tr>`).join('')}</tbody></table>
    ${x.draft ? `<p class="small muted">Dazu kommt ein Entwurf vom ${fmtTsT(x.draft.at)}.</p>` : ''}`, [['Schließen', 'ghost', closeDlg]], true);
}
function verOf(x, v){ return v === x.v ? x : x.hist.find(h => h.v === v); }
function verView(id, v){
  const x = byId(id), h = verOf(x, v); if (!h) return;
  dialog(docLabel({ ...x, ...h }) + ' – Version ' + v, `<div class="meta">Freigegeben ${fmtTs(h.relAt)}${h.relBy ? ' von ' + esc(h.relBy) : ''}${h.note ? ' · ' + esc(h.note) : ''}</div><div class="doc-body">${sanitizeHtml(h.body) || '<p class="empty">(leer)</p>'}</div>`,
    [['← Zurück', 'ghost', () => versionsDlg(id)], ['📄 Word', 'ghost', () => verWord(id, v)], ['🖨️ PDF', 'ghost', () => { closeDlg(); exportPdf(id, { ver: h }); }], ['Schließen', 'gold', closeDlg]], true);
}
function verWord(id, v){ const x = byId(id), h = verOf(x, v); if (h) exportWord(id, h === x ? {} : { ver: h }); }
function verRestore(id, v){
  const x = byId(id), h = verOf(x, v); if (!h || !canEdit()) return;
  dialog('Alte Version zurückholen?', `<p style="margin-top:0">Der Inhalt von <b>Version ${v}</b> wird als <b>Entwurf</b> übernommen${x.draft ? ' (der bisherige Entwurf wird ersetzt)' : ''}. Gültig wird er erst nach Ihrer Freigabe – dann als neue Version ${x.v + 1}.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Als Entwurf übernehmen', 'gold', () => { closeDlg(); mutate(d => { const y = d.docs.find(z => z.id === id); if (!y) return false; y.draft = { body: h.body, title: h.title, no: h.no, at: Date.now(), by: whoAmI() }; }).then(() => { showDraft = true; render(); flash('✓ Version ' + v + ' als Entwurf übernommen'); }); }]]);
}
function filesDlg(id){
  const x = byId(id);
  dialog('📎 Original-Dateien', `<p style="margin-top:0" class="small muted">Diese Word-Dateien wurden für „${esc(docLabel(x))}“ eingelesen. Sie liegen im Ordner „Originale“.</p>
    <table class="lst"><tbody>${x.files.map((f, i) => `<tr><td>${esc(f.name)}</td><td class="small muted nw">${fmtTs(f.at)}</td><td><button class="btn ghost small" onclick="openOriginal(${jsq(id)}, ${i})">⬇️ Herunterladen</button></td></tr>`).join('')}</tbody></table>`, [['Schließen', 'ghost', closeDlg]]);
}
/* ---------- Nummern (bestimmen die Reihenfolge) ---------- */
function orderDlg(){
  if (!canRelease()) return;
  const caps = data.docs.filter(x => x.kind === 'kap' && x.status === 'aktiv').sort(sortNo);
  dialog('🔢 Nummern ändern', `<p style="margin-top:0" class="small muted">Die Reihenfolge im Handbuch richtet sich nach der <b>Nummer</b> (1, 2, 3 … oder A 1, A 2, B 1 …). Nummer ändern und mit der Taste <b>Enter</b> bestätigen – wird sofort gespeichert.</p>
    <table class="lst"><tbody>${caps.map(c => `<tr><td style="width:100px"><input value="${esc(c.no || '')}" maxlength="12" data-nokeep="1" onchange="setNo(${jsq(c.id)}, this.value)"></td><td>${esc(c.title)}<div class="small muted">${sopsOfAll(c.id).map(s => esc(docLabel(s))).join(' · ')}</div></td></tr>`).join('')}</tbody></table>`,
    [['Fertig', 'gold', closeDlg]], true);
}
function sopsOfAll(id){ return data.docs.filter(x => x.kind === 'sop' && x.parent === id && x.status === 'aktiv').sort(sortNo); }
function setNo(id, v){ mutate(d => { const x = d.docs.find(y => y.id === id); if (!x) return false; x.no = normNo(v); if (x.draft) x.draft.no = x.no; }).then(() => { flash('✓ Gespeichert'); if (document.getElementById('dlg').open && document.getElementById('dlgH').textContent.includes('Nummern')) orderDlg(); }); }

/* ---------- 🗄️ Archiv ---------- */
function archiveDlg(id){
  const x = byId(id); if (!x || !canRelease()) return;
  const sops = x.kind === 'kap' ? sopsOfAll(x.id) : [];
  dialog('🗄️ Archivieren', `<p style="margin-top:0">„<b>${esc(docLabel(x))}</b>“ wird aus dem aktuellen Handbuch genommen und ins <b>Archiv</b> gelegt. Es wird <b>nicht gelöscht</b> – Sie können es jederzeit wiederherstellen. Alle Versionen und Lesebestätigungen bleiben erhalten.</p>
    ${sops.length ? `<div class="hint">Die ${sops.length} SOP(s) dieses Kapitels werden mit archiviert: ${sops.map(s => esc(docLabel(s))).join(', ')}</div>` : ''}
    <label>Grund (optional)</label><input id="aNote" maxlength="200" placeholder="z. B. Leistung wird nicht mehr angeboten">`,
    [['Abbrechen', 'ghost', closeDlg], ['🗄️ Archivieren', 'danger', async () => {
      const note = document.getElementById('aNote').value.trim();
      const ent = await archiveOld([id, ...sops.map(s => s.id)], 'Kapitel archiviert' + (note ? ' (' + note + ')' : '')); if (ent === false) return;
      closeDlg();
      mutate(d => { const now = Date.now(); const y = d.docs.find(z => z.id === id); if (!y) return false;
        d.varch.push(...ent);
        Object.assign(y, { status: 'archiv', archivedAt: now, archivedBy: whoAmI(), archiveNote: note });
        if (y.kind === 'kap') d.docs.filter(s => s.kind === 'sop' && s.parent === id && s.status === 'aktiv').forEach(s => Object.assign(s, { status: 'archiv', archivedAt: now, archivedBy: whoAmI(), archiveNote: note || 'mit Kapitel archiviert', archivedWith: id }));
        logAdd(d, KIND[y.kind] + ' archiviert: ' + docLabel(y) + (note ? ' (' + note + ')' : '')); })
        .then(() => { if (lastSaveOk) { cur = ''; flash('✓ Ins Archiv gelegt – zu finden unter 🗄️ Archiv'); } });
    }]]);
}
function restoreDoc(id){
  const x = byId(id); if (!x || !canRelease()) return;
  const par = x.kind === 'sop' ? byId(x.parent) : null;
  const caps = data.docs.filter(c => c.kind === 'kap' && c.status === 'aktiv').sort(sortNo);
  const needPar = x.kind === 'sop' && !(par && par.status === 'aktiv');
  if (needPar && !caps.length) return alertBox('Kein Kapitel vorhanden', 'Eine SOP gehört zu einem Kapitel. Bitte stellen Sie zuerst ein Kapitel wieder her oder legen Sie eines an.');
  const withS = x.kind === 'kap' ? data.docs.filter(s => s.kind === 'sop' && s.archivedWith === id && s.status === 'archiv') : [];
  dialog('Wiederherstellen', `<p style="margin-top:0">„<b>${esc(docLabel(x))}</b>“ kommt wieder ins aktuelle Handbuch – mit allen Versionen und Lesebestätigungen.</p>
    ${withS.length ? `<label class="chk"><input type="checkbox" id="rsS" checked> Die ${withS.length} mit archivierten SOP(s) ebenfalls wiederherstellen</label>` : ''}
    ${needPar ? `<label>Zu welchem Kapitel gehört die SOP jetzt?</label><select id="rsP">${caps.map(c => `<option value="${esc(c.id)}">${esc(docLabel(c))}</option>`).join('')}</select>` : ''}`,
    [['Abbrechen', 'ghost', closeDlg], ['Wiederherstellen', 'gold', () => {
      const ws = document.getElementById('rsS') ? document.getElementById('rsS').checked : false, np = needPar ? document.getElementById('rsP').value : null;
      closeDlg();
      mutate(d => { const y = d.docs.find(z => z.id === id); if (!y) return false;
        const back = z => { z.status = 'aktiv'; delete z.archivedWith; z.restoredAt = Date.now(); };
        back(y); if (np) y.parent = np;
        if (ws) d.docs.filter(s => s.kind === 'sop' && s.archivedWith === id && s.status === 'archiv').forEach(back);
        y.order = Math.max(0, ...d.docs.map(z => z.order || 0)) + 1;
        logAdd(d, KIND[y.kind] + ' aus dem Archiv wiederhergestellt: ' + docLabel(y)); })
        .then(() => { if (lastSaveOk) { cur = id; view = 'hb'; render(); flash('✓ Wiederhergestellt'); } });
    }]]);
}
let varchSel = new Set();
function varchCard(){
  const yrs = varchYears(), list = [...data.varch].sort((a, b) => b.at - a.at), L = lead();
  varchSel = new Set([...varchSel].filter(id => list.some(e => e.id === id)));
  const delAt = e => { if (!yrs) return 'nie'; const d = new Date(e.at); d.setFullYear(d.getFullYear() + yrs); return fmtTs(d.getTime()); };
  return `<div class="card" id="varchCard"><h2>🗂️ Alte Versionen (Ordner „${esc(ARCH_DIR)}“)</h2>
    <p class="small muted" style="margin-top:0">Wird ein Kapitel geändert und neu freigegeben (oder archiviert), legt das Programm die <b>bisherige Fassung als Word-Datei</b> in diesem Ordner ab. Aufbewahrung: <b>${yrs ? yrs + ' Jahre' : 'unbegrenzt'}</b>${yrs ? ', danach werden die Dateien automatisch gelöscht' : ''}.</p>
    <div class="row" style="margin-bottom:10px">${varchOn() ? '<span class="badge green">eingeschaltet</span>' : '<span class="badge red">ausgeschaltet (Einführungsphase)</span>'}${L ? `<button class="btn ghost small" onclick="setVarchOn(${varchOn() ? 'false' : 'true'})">${varchOn() ? 'Ausschalten' : 'Einschalten'}</button><button class="btn ghost small" onclick="setView('settings')">Einstellungen</button>` : ''}</div>
    ${list.length ? `<table class="lst"><thead><tr>${L ? `<th style="width:30px"><input type="checkbox" data-nokeep="1" title="Alle auswählen" onchange="varchAll(this.checked)" ${varchSel.size === list.length ? 'checked' : ''}></th>` : ''}<th>Kapitel / SOP</th><th>Version</th><th>Gültig bis</th><th>Grund</th><th>Löschen ab</th><th></th></tr></thead><tbody>
      ${list.map(e => `<tr>${L ? `<td><input type="checkbox" data-nokeep="1" class="vaSel" ${varchSel.has(e.id) ? 'checked' : ''} onchange="varchPick(${jsq(e.id)}, this.checked)"></td>` : ''}<td><b>${esc((e.kind === 'sop' ? 'SOP ' : '') + (e.no ? e.no + ' ' : '') + e.title)}</b><div class="small muted">${esc(e.file)}</div></td><td>V${e.v}</td><td class="nw">${fmtTs(e.at)}</td><td class="small">${esc(e.reason || '')}</td><td class="nw small">${delAt(e)}</td>
        <td class="nw"><button class="btn ghost small" title="Herunterladen" onclick="openVarch(${jsq(e.id)})">⬇️</button>${L ? `<button class="btn danger small" title="Löschen" onclick="varchDel([${jsq(e.id)}])">🗑️</button>` : ''}</td></tr>`).join('')}</tbody></table>
      ${L ? `<div class="row" style="margin-top:10px"><button class="btn danger small" ${varchSel.size ? '' : 'disabled'} onclick="varchDel([...varchSel])">🗑️ Ausgewählte löschen (${varchSel.size})</button></div>` : ''}`
    : '<p class="empty">Noch keine alten Versionen abgelegt.</p>'}</div>`;
}
function varchPick(id, on){ on ? varchSel.add(id) : varchSel.delete(id); render(); }
function varchAll(on){ varchSel = new Set(on ? data.varch.map(e => e.id) : []); render(); }
function varchDel(ids){
  if (!lead() || !ids.length) return;
  dialog('🗑️ Alte Versionen löschen?', `<p style="margin-top:0"><b>${ids.length} ${ids.length === 1 ? 'Datei' : 'Dateien'}</b> werden endgültig aus dem Ordner „${esc(ARCH_DIR)}“ gelöscht.</p><div class="hint">Frühere Versionen müssen in der Regel aufbewahrt werden. Bitte nur löschen, wenn sie sicher nicht mehr gebraucht werden (z. B. viele Zwischenstände aus der Einführungsphase). Die Versionen im Programm (🕘 Versionen) bleiben erhalten.</div>`,
    [['Abbrechen', 'ghost', closeDlg], ['Endgültig löschen', 'danger', async () => { closeDlg(); const n = await deleteVarch(ids, 'von Hand'); varchSel.clear(); render(); if (n) flash('✓ ' + n + (n === 1 ? ' Datei' : ' Dateien') + ' gelöscht'); }]]);
}
function setVarchOn(on){
  if (!lead()) return;
  if (!on) return dialog('Alte Versionen nicht mehr ablegen?', `<p style="margin-top:0">Solange ausgeschaltet, wird bei Änderungen <b>keine</b> Word-Kopie der bisherigen Fassung im Ordner „${esc(ARCH_DIR)}“ abgelegt. Das ist für die Einführungsphase gedacht, in der viele Änderungen gemacht werden.</p><div class="hint">Bitte danach unbedingt wieder einschalten – frühere Versionen müssen für den Amtsapotheker aufbewahrt werden. Die Startseite erinnert Sie daran.</div>`,
    [['Abbrechen', 'ghost', closeDlg], ['Ausschalten', 'danger', () => { closeDlg(); mutate(d => { d.settings.varchOff = 1; logAdd(d, 'Ablage alter Versionen im Archivordner ausgeschaltet'); }).then(() => flash('Ablage alter Versionen ist ausgeschaltet')); }]]);
  mutate(d => { delete d.settings.varchOff; logAdd(d, 'Ablage alter Versionen im Archivordner eingeschaltet'); }).then(() => flash('✓ Ablage alter Versionen ist eingeschaltet'));
}
function setVarchYears(v){ mutate(d => { d.settings.varchYears = parseInt(v, 10) || 0; logAdd(d, 'Aufbewahrung alter Versionen: ' + (parseInt(v, 10) ? v + ' Jahre' : 'unbegrenzt')); }).then(() => { flash('✓ Gespeichert'); varchCleanup(); }); }
function renderArchiv(){
  const arch = data.docs.filter(x => x.status === 'archiv').sort((a, b) => (b.archivedAt || 0) - (a.archivedAt || 0));
  const log = [...data.log].reverse().slice(0, 200);
  app().innerHTML = `<div class="card"><h2>🗄️ Archiv ${helpBtn('archiv')}</h2><p class="muted" style="margin-top:0">Hier liegen Kapitel und SOPs, die im aktuellen Handbuch nicht mehr gebraucht werden. Nichts geht verloren: Alles lässt sich ansehen, herunterladen und wiederherstellen.</p>
    ${arch.length ? `<table class="lst"><thead><tr><th>Titel</th><th>Art</th><th>Archiviert</th><th>Grund</th><th></th></tr></thead><tbody>${arch.map(x => `<tr><td><b>${esc(docLabel(x))}</b>${x.kind === 'sop' && byId(x.parent) ? `<div class="small muted">zu ${esc(docLabel(byId(x.parent)))}</div>` : ''}</td><td>${KIND[x.kind]}</td><td class="nw">${fmtTs(x.archivedAt)}<div class="small muted">${esc(x.archivedBy || '')}</div></td><td class="small">${esc(x.archiveNote || '')}</td>
      <td class="nw"><button class="btn ghost small" onclick="openDoc(${jsq(x.id)})">Ansehen</button><button class="btn ghost small" onclick="exportWord(${jsq(x.id)})">📄</button><button class="btn gold small" onclick="restoreDoc(${jsq(x.id)})">Wiederherstellen</button></td></tr>`).join('')}</tbody></table>` : '<p class="empty">Das Archiv ist leer.</p>'}</div>
    ${varchCard()}
    <div class="card"><h2>📋 Änderungsprotokoll</h2><p class="small muted" style="margin-top:0">Wer hat wann was freigegeben, archiviert oder eingelesen (die letzten 200 Einträge). Vollständig im Paket für den Amtsapotheker.</p>
      <div class="row" style="margin-bottom:10px"><button class="btn ghost small" onclick="chgDlg()">📋 Änderungsliste für einen Zeitraum (PDF)</button></div>
    ${log.length ? `<table class="lst"><tbody>${log.map(l => `<tr><td class="nw small">${fmtTsT(l.at)}</td><td>${esc(l.what)}</td><td class="small muted">${esc(l.who || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Noch keine Einträge.</p>'}</div>`;
}

/* ---------- ✅ Lesebestätigung (im Reiter „📋 Interne Audits“ unten, renderReads steht in p9) ---------- */
function readsHtml(){
  const ppl = activePeople(), docs = orderedDocs(x => x.status === 'aktiv' && x.v > 0).filter(needsRead);
  if (readPerson && !personById(readPerson)) readPerson = '';
  const mine = readPerson ? openReadsOf(readPerson) : [];
  const personPart = `<div class="card"><h2>Was muss ich noch lesen? ${helpBtn('reads')}</h2>
    ${ppl.length ? `<p class="small muted" style="margin-top:0">Klicken Sie auf Ihren Namen:</p><div class="chips">${ppl.map(p => { const n = openReadsOf(p.id).length; return `<button class="chip ${readPerson === p.id ? 'sel' : ''}" onclick="readPerson=${jsq(p.id)};render()">${esc(p.name)}${n ? ` <span class="badge red">${n}</span>` : ' ✓'}</button>`; }).join('')}</div>
    ${readPerson ? (mine.length ? `<table class="lst" style="margin-top:12px"><tbody>${mine.map(x => `<tr><td><a href="#" onclick="openDoc(${jsq(x.id)});setTimeout(()=>document.getElementById('readbox')?.scrollIntoView({behavior:'smooth'}),300);return false">${esc(docName(x))}</a></td><td class="small muted nw">Version ${x.v}${readState(x, readPerson) === 'o' ? ' – <b>neue Version</b>' : ''}</td><td><button class="btn small ghost" onclick="openDoc(${jsq(x.id)})">Lesen ›</button></td></tr>`).join('')}</tbody></table>`
      : `<div class="okbox">✓ ${esc(personById(readPerson).name)} hat alles gelesen. Vielen Dank!</div>`) : ''}`
    : `<p class="empty">Noch keine Mitarbeiter eingetragen.${lead() ? ' Bitte unter ⚙️ Einstellungen → Mitarbeiter anlegen.' : ''}</p>`}</div>`;
  if (!lead()) return personPart;
  const rows = readFilter === 'offen' ? docs.filter(x => ppl.some(p => readState(x, p.id) !== 'y')) : docs;
  return `<div class="card"><div class="row" style="margin-bottom:10px"><h2 style="margin:0;flex:1">✅ Übersicht Lesebestätigungen ${helpBtn('reads')}</h2>
      <div class="sub row"><button class="btn small ${readFilter === 'offen' ? '' : 'ghost'}" onclick="readFilter='offen';render()">Nur mit offenen</button><button class="btn small ${readFilter === 'alle' ? '' : 'ghost'}" onclick="readFilter='alle';render()">Alle</button></div>
      <button class="btn ghost small" onclick="exportReadsWord()">📄 Nachweis (Word)</button><button class="btn ghost small" onclick="exportReadsPdf()">🖨️ PDF</button></div>
    ${!ppl.length ? '<p class="empty">Bitte zuerst unter ⚙️ Einstellungen → Mitarbeiter anlegen.</p>' : !docs.length ? '<p class="empty">Noch keine freigegebenen Kapitel, die gelesen werden müssen.</p>' : `
    <table class="lst" style="margin-bottom:14px"><tbody>${ppl.map(p => { const open = openReadsOf(p.id).length, done = docs.length - open, pc = docs.length ? Math.round(done * 100 / docs.length) : 100;
      return `<tr><td style="width:220px"><b>${esc(p.name)}</b> <span class="small muted">${esc(p.short || '')}</span></td><td><div class="bar"><i style="width:${pc}%"></i></div></td><td class="nw small" style="width:170px">${done} von ${docs.length} (${pc} %)</td><td class="nw">${open ? `<span class="badge red">${open} offen</span>` : '<span class="badge green">vollständig</span>'}</td></tr>`; }).join('')}</tbody></table>
    ${rows.length ? `<div class="mx"><table><thead><tr><th class="dn">Kapitel / SOP</th>${ppl.map(p => `<th title="${esc(p.name)}">${esc(p.short || p.name.slice(0, 3))}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(x => `<tr class="${x.kind}"><td class="dn" title="${esc(docName(x))}"><a href="#" onclick="openDoc(${jsq(x.id)});return false">${x.kind === 'sop' ? '📑 ' : ''}${esc(docLabel(x))}</a> <span class="small muted">V${x.v}</span></td>${ppl.map(p => { const st = readState(x, p.id), r = readOf(x.id, p.id);
        return `<td class="${st}" title="${esc(p.name)}: ${st === 'y' ? 'gelesen am ' + fmtTsT(r.at) : st === 'o' ? 'nur Version ' + r.v + ' gelesen' : 'offen'}">${st === 'y' ? '✓' : st === 'o' ? '⟳' : '–'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="small muted">✓ gelesen · ⟳ nur eine ältere Version gelesen · – noch offen. Mit der Maus auf ein Feld zeigen, um das Datum zu sehen.</p>` : '<div class="okbox">✓ Alle Mitarbeiter haben alles gelesen.</div>'}`}</div>${personPart}`;
}

/* ---------- 🔗 Links ---------- */
function renderLinks(){
  const groups = [...new Set(data.links.map(l => l.group || 'Allgemein'))];
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">🔗 Wichtige Links ${helpBtn('links')}</h2>${canEdit() ? '<button class="btn gold" onclick="linkDlg()">➕ Link hinzufügen</button>' : ''}</div>
    <p class="small muted">Ein Klick öffnet die Seite in einem neuen Fenster.</p></div>
    ${groups.length ? groups.map(g => `<div class="card lgrp"><h3 style="margin-top:0">${esc(g)}</h3>${data.links.filter(l => (l.group || 'Allgemein') === g).map(l => `<div class="lnk"><div class="lt"><a href="${esc(safeUrl(l.url) || '#')}" target="_blank" rel="noopener">${esc(l.title)}</a>${l.note ? `<div class="small">${esc(l.note)}</div>` : ''}<div class="u">${esc(l.url)}</div></div>
      ${canEdit() ? `<div class="nw"><button class="btn ghost small" onclick="linkDlg(${jsq(l.id)})">✏️</button><button class="btn danger small" onclick="linkDel(${jsq(l.id)})">🗑️</button></div>` : ''}</div>`).join('')}</div>`).join('') : '<div class="card"><p class="empty">Noch keine Links.</p></div>'}`;
}
function linkDlg(id){
  const l = id ? data.links.find(x => x.id === id) : { title: '', url: '', group: '', note: '' }; if (!l) return;
  const groups = [...new Set(data.links.map(x => x.group).filter(Boolean))];
  dialog(id ? '✏️ Link ändern' : '➕ Link hinzufügen', `<label>Bezeichnung *</label><input id="lT" value="${esc(l.title)}" maxlength="120">
    <label style="margin-top:10px">Internet-Adresse *</label><input id="lU" value="${esc(l.url)}" placeholder="https://…" maxlength="500">
    <label style="margin-top:10px">Gruppe</label><input id="lG" value="${esc(l.group || '')}" list="lGl" placeholder="z. B. Behörden"><datalist id="lGl">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist>
    <label style="margin-top:10px">Notiz (optional)</label><input id="lN" value="${esc(l.note || '')}" maxlength="200">`,
    [['Abbrechen', 'ghost', closeDlg], ['Speichern', 'gold', () => {
      const t = document.getElementById('lT').value.trim(); let u = document.getElementById('lU').value.trim(); const g = document.getElementById('lG').value.trim(), n = document.getElementById('lN').value.trim();
      if (u && !/^[a-z]+:/i.test(u)) u = 'https://' + u;
      if (!t || !safeUrl(u)) return alertBox('Bitte prüfen', 'Bezeichnung und eine Internet-Adresse (https://…) sind nötig.');
      closeDlg();
      mutate(d => { if (id) { const x = d.links.find(y => y.id === id); if (!x) return false; Object.assign(x, { title: t, url: u, group: g, note: n }); } else d.links.push({ id: uid('l'), title: t, url: u, group: g, note: n }); }).then(() => flash('✓ Gespeichert'));
    }]]);
}
function linkDel(id){ const l = data.links.find(x => x.id === id); if (!l) return; dialog('Link löschen?', `<p style="margin-top:0">„${esc(l.title)}“ löschen?</p>`, [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { d.links = d.links.filter(x => x.id !== id); }); }]]); }

/* ---------- ⚙️ Einstellungen ---------- */
function setCardApo(){ const L = lead(); return `<div class="card"><h2>🏥 Apotheke und Handbuch</h2><div class="grid g2">
      <div><label>Name der Apotheke</label><input id="sApo" value="${esc(S().apoName || '')}" placeholder="Luisen-Apotheke" onchange="setS('apoName', this.value)"></div>
      <div><label>Titel des Handbuchs</label><input id="sTitle" value="${esc(S().hbTitle || '')}" placeholder="Qualitätsmanagement-Handbuch" onchange="setS('hbTitle', this.value)"></div>
      <div><label>Apothekenleitung (wird bei Freigaben vorgeschlagen)</label><input id="sOwner" value="${esc(S().owner || '')}" onchange="setS('owner', this.value)"></div>
      <div><label>QM-Beauftragte/r (Name oder Kürzel)</label><input id="sQmb" value="${esc(S().qmb || '')}" list="pplList" placeholder="z. B. Kürzel" onchange="setS('qmb', this.value)"><datalist id="pplList">${activePeople().map(p => `<option value="${esc(p.short ? p.name + ' (' + p.short + ')' : p.name)}">`).join('')}</datalist></div>
      <div><label>Überprüfung aller Kapitel alle … Monate</label><select id="sRev" onchange="setS('reviewMonths', this.value)">${[6, 12, 24, 36].map(m => `<option value="${m}" ${reviewMonths() === m ? 'selected' : ''}>${m} Monate</option>`).join('')}</select></div></div></div>`; }
function setCardPeople(){ const L = lead(); return `<div class="card"><div class="row"><h2 style="margin:0;flex:1">👥 Mitarbeiter ${helpBtn('people')}</h2><button class="btn ghost small" onclick="peopleFromCal()">📅 Aus dem Kalender übernehmen</button><button class="btn gold small" onclick="personDlg()">➕ Mitarbeiter</button></div>
    <p class="small muted">Diese Namen erscheinen bei der Lesebestätigung, bei den internen Audits und in der Mitarbeiterliste im Handbuch (automatisch). Bitte bei jedem Mitarbeiter die <b>Position</b> eintragen (Apotheker/in, PTA, PKA, Sonstige). Neue Mitarbeiter können Sie jederzeit ergänzen; wer ausscheidet, wird auf „ausgeschieden“ gesetzt – die bisherigen Bestätigungen bleiben als Nachweis erhalten. Unter „✏️ Ändern“ können Sie einzelnen Mitarbeitern <b>Rechte</b> geben (Bearbeiten oder Bearbeiten und Freigeben). Sie melden sich dann an jedem PC mit ihrer persönlichen PIN über „🔑 Anmelden“ oben an.</p>
    ${data.people.length ? `<table class="lst"><thead><tr><th>Name</th><th>Kürzel</th><th>Position</th><th>Status</th><th>Rechte</th><th>Gelesen</th><th></th></tr></thead><tbody>${[...data.people].sort((a, b) => (a.off ? 1 : 0) - (b.off ? 1 : 0) || a.name.localeCompare(b.name, 'de')).map(p => { const open = p.off ? 0 : openReadsOf(p.id).length;
      return `<tr ${p.off ? 'style="opacity:.55"' : ''}><td><b>${esc(p.name)}</b></td><td>${esc(p.short || '')}</td><td>${POS[p.pos] ? esc(POS[p.pos]) : '<span class="muted small">–</span>'}</td><td>${p.off ? 'ausgeschieden' : 'aktiv'}</td><td class="small">${p.perm && !p.off ? '🔑 ' + esc(PERM[p.perm] || '') : '<span class="muted">lesen</span>'}</td><td>${p.off ? '' : open ? `<span class="badge red">${open} offen</span>` : '<span class="badge green">alles</span>'}</td><td class="nw"><button class="btn ghost small" onclick="personDlg(${jsq(p.id)})">✏️ Ändern</button></td></tr>`; }).join('')}</tbody></table>` : '<p class="empty">Noch keine Mitarbeiter.</p>'}</div>`; }
function setCardPin(){ const L = lead(); return `<div class="card"><h2>🔒 PIN für die Leitung</h2><p class="small muted" style="margin-top:0">Mit PIN kann nur die Leitung bearbeiten und freigeben. Die PIN ist ein Komfortschutz – keine echte Sicherheit.</p>
    <div class="row">${S().pinHash ? '<span class="badge green">PIN ist gesetzt</span><button class="btn ghost small" onclick="pinDlg()">PIN ändern</button><button class="btn danger small" onclick="pinOff()">PIN entfernen</button>' : '<span class="badge grey">keine PIN</span><button class="btn gold small" onclick="pinDlg()">PIN festlegen</button>'}</div></div>`; }
function setCardGroups(){ const L = lead(); return `<div class="card"><h2>📚 Hauptkapitel (A, B, C …)</h2><p class="small muted" style="margin-top:0">Kapitel mit Nummern wie „A 1“, „B 2“ oder „C 10“ werden im Inhaltsverzeichnis unter ihrem Hauptkapitel zusammengefasst. Wenn Sie Ihre Datei „Inhaltsverzeichnis“ einlesen, werden die Namen automatisch übernommen.</p>
    <table class="lst"><tbody>${(S().groups || []).map(g => `<tr><td style="width:110px"><b>Kapitel ${esc(g.key)}</b></td><td><input value="${esc(g.title)}" maxlength="80" data-nokeep="1" onchange="setGroup(${jsq(g.key)}, this.value)"></td><td class="nw" style="width:60px"><button class="btn danger small" title="Entfernen" onclick="delGroup(${jsq(g.key)})">🗑️</button></td></tr>`).join('')}
      <tr><td><input id="gK" maxlength="1" placeholder="z. B. F" style="width:80px"></td><td><input id="gT" maxlength="80" placeholder="Name des Hauptkapitels"></td><td><button class="btn gold small" onclick="addGroup()">➕</button></td></tr></tbody></table></div>`; }
function setCardVarch(){ const L = lead(); return `<div class="card"><h2>🗂️ Alte Versionen aufbewahren</h2><p class="small muted" style="margin-top:0">Bei jeder Änderung eines Kapitels (neue Freigabe oder Archivierung) wird die bisherige Fassung als Word-Datei im Unterordner „${esc(ARCH_DIR)}“ abgelegt – als Nachweis für den Amtsapotheker. Die Dateien sehen, laden und löschen Sie unter 🗄️ Archiv.</p>
    <div class="grid g2"><div><label>Ablage alter Versionen</label><div class="row">${varchOn() ? '<span class="badge green">eingeschaltet</span><button class="btn ghost small" onclick="setVarchOn(false)">Ausschalten (Einführungsphase)</button>' : '<span class="badge red">ausgeschaltet</span><button class="btn gold small" onclick="setVarchOn(true)">Einschalten</button>'}</div></div>
    <div><label>Aufbewahrungsdauer</label><select id="sVy" onchange="setVarchYears(this.value)">${[[5, '5 Jahre (empfohlen)'], [10, '10 Jahre'], [0, 'unbegrenzt (nie automatisch löschen)']].map(([v, t]) => `<option value="${v}" ${varchYears() === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
    <p class="small muted" style="margin-bottom:0">Zurzeit ${data.varch.length} ${data.varch.length === 1 ? 'Datei' : 'Dateien'} im Archivordner.</p></div>`; }
function setCardBackup(){ const L = lead(); return `<div class="card"><h2>💾 Sicherung ${helpBtn('backup')}</h2><p class="small muted" style="margin-top:0">Alles wird bei jeder Änderung sofort gespeichert. Zusätzlich liegt jeden Tag eine Kopie im Unterordner „Sicherungen“.</p>
    <div class="row"><button class="btn ghost" onclick="backupNow()">💾 Jetzt eine Sicherungskopie anlegen</button><button class="btn ghost" onclick="exportJson()">⬇️ Alle Daten herunterladen</button><button class="btn danger" onclick="restoreDlg()">↩️ Sicherung wiederherstellen …</button></div></div>`; }
function setCardPc(){ const L = lead(); return `<div class="card"><h2>🖥️ Dieser PC</h2>
    <p style="margin-top:0">Eingestellt als: <b>${esc(ROLES[role])}</b> <button class="btn ghost small" onclick="roleMenu()">Ändern</button></p>
    <p>Ordner: <b>${demo ? 'Probemodus' : esc(dirHandle && dirHandle.name || '')}</b> ${demo ? '' : '<button class="btn ghost small" onclick="pickFolder()">Anderen Ordner wählen</button>'}</p>
    <p>Programmversion: <b>${APP_VERSION}</b> · Updates kommen automatisch. <button class="btn ghost small" onclick="checkUpdate(true)">Nach Update suchen</button></p>
    </div>`; }
function installCard(){
  const inst = isInstalled(), file = location.protocol === 'file:';
  return `<div class="card" id="installCard"><h2>📲 Als App installieren ${helpBtn('install')}</h2>
    ${inst ? '<div class="okbox" style="margin-top:0">✓ Das QM-Handbuch läuft an diesem PC als <b>App</b> – mit eigenem Fenster und eigenem Symbol.</div>'
    : file ? `<p style="margin-top:0">Dies ist die Notfall-Kopie. Installieren geht nur über den normalen Link: <a href="https://pabro666.github.io/QM-Handbuch/" target="_blank" rel="noopener">pabro666.github.io/QM-Handbuch</a> – dort unter ⚙️ Einstellungen auf „Als App installieren“ klicken.</p>`
    : `<p style="margin-top:0">Als App bekommt das QM-Handbuch ein <b>eigenes Fenster</b> und ein <b>Symbol auf dem Desktop und im Startmenü</b> – wie ein normales Programm. Es wird nichts auf dem Server installiert; die App ist nur eine Verknüpfung in Edge an diesem PC.</p>
      ${installedElsewhere ? '<div class="okbox">✓ Das QM-Handbuch ist an diesem PC <b>bereits als App installiert</b>. Öffnen Sie es am besten über das Symbol „QM-Handbuch“ auf dem Desktop oder im Startmenü.</div>' : ''}
      <p><button class="btn gold big" id="instGo" onclick="installApp(true)">📲 QM-Handbuch jetzt als App installieren</button></p><p class="small muted">${installEvt || window.__instEvt ? 'Es öffnet sich ein kleines Fenster von Edge → dort auf <b>„Installieren“</b> klicken. Fertig.' : 'Falls Edge die Installation gerade nicht anbietet, erklärt Ihnen der Knopf, woran es liegt und wie es von Hand geht.'}</p>
      <details><summary class="small" style="cursor:pointer"><b>So geht es von Hand:</b></summary>
      <ol class="steps"><li>Rechts in der Adresszeile von Edge auf das Symbol <b>„App verfügbar“</b> (⊞) klicken – oder oben rechts auf die <b>drei Punkte „…“</b> → <b>„Apps“</b> → <b>„Diese Website als App installieren“</b>.</li><li>Auf <b>„Installieren“</b> klicken.</li><li>Edge fragt evtl., ob die App an die <b>Taskleiste angeheftet</b> und eine <b>Desktop-Verknüpfung</b> erstellt werden soll → beides anhaken → <b>„Zulassen“</b>.</li></ol>
      <p class="small muted">Danach öffnen Sie das QM-Handbuch über das neue Symbol. Beim ersten Start bitte einmal den Ordner <b>X:\\QM-Handbuch</b> bestätigen.</p></details>`}</div>`;
}
function loginCard(){
  const p = me(), ppl = rightsPeople();
  if (!p && !ppl.length) return '';
  return `<div class="card"><h2>🔑 Anmelden zum Bearbeiten</h2>${p ? `<p style="margin-top:0">Angemeldet als <b>${esc(p.name)}</b> – ${esc(PERM[p.perm])}.</p><div class="row"><button class="btn ghost" onclick="myPinDlg()">Meine PIN ändern</button><button class="btn danger" onclick="logout()">Abmelden</button></div>`
    : `<p style="margin-top:0">Mitarbeiter mit Rechten melden sich hier oder oben über <b>„🔑 Anmelden“</b> mit ihrer persönlichen PIN an.</p><button class="btn gold" onclick="loginDlg()">🔑 Anmelden</button>`}</div>`;
}
/* ---------- Rechte für Mitarbeiter: Anmelden mit persönlicher PIN ---------- */
const PERM = { '': 'Nur lesen und bestätigen', edit: 'Bearbeiten (Entwürfe anlegen und ändern)', release: 'Bearbeiten und freigeben' };
let lastAct = Date.now();
function rightsPeople(){ return activePeople().filter(p => p.perm && p.pinHash); }
function personPinHash(id, pin){ return hash('person:' + id + ':' + pin); }
function updateUserBtn(){
  const sb = document.getElementById('saveBtn'); if (sb) sb.style.display = canEdit() ? '' : 'none';
  const b = document.getElementById('userBtn'); if (!b) return;
  const p = me();
  if (p) { b.style.display = ''; b.textContent = '🔑 ' + (p.short || p.name) + ' ▾'; b.title = 'Angemeldet: ' + p.name + ' – ' + PERM[p.perm]; }
  else if (!lead() && rightsPeople().length) { b.style.display = ''; b.textContent = '🔑 Anmelden'; b.title = 'Mit Namen und persönlicher PIN anmelden, um das Handbuch zu bearbeiten'; }
  else b.style.display = 'none';
}
function userMenu(){
  const p = me(); if (!p) return loginDlg();
  dialog('🔑 Angemeldet', `<p style="margin-top:0">Angemeldet als <b>${esc(p.name)}</b> – ${esc(PERM[p.perm])}.</p><p class="small muted">Nach 30 Minuten ohne Benutzung werden Sie automatisch abgemeldet.</p>`,
    [['Meine PIN ändern', 'ghost', myPinDlg], ['Abmelden', 'danger', () => { closeDlg(); logout(); }], ['Schließen', 'gold', closeDlg]]);
}
function loginDlg(){
  const ppl = rightsPeople(); if (!ppl.length) return alertBox('Keine Rechte vergeben', 'Die Leitung kann unter ⚙️ Einstellungen → Mitarbeiter einzelnen Personen Rechte zum Bearbeiten geben.');
  dialog('🔑 Anmelden', `<p style="margin-top:0">Anmelden, um das Handbuch zu bearbeiten. Nach 30 Minuten ohne Benutzung werden Sie automatisch abgemeldet.</p>
    <div class="grid g2"><div><label>Name</label><select id="lgP">${ppl.map(p => `<option value="${esc(p.id)}">${esc(p.name)}${p.short ? ' (' + esc(p.short) + ')' : ''}</option>`).join('')}</select></div>
    <div><label>Persönliche PIN</label><input id="lgPin" type="password" autocomplete="off" onkeydown="if(event.key==='Enter'){event.preventDefault();loginGo()}"></div></div><div id="lgErr"></div>`,
    [['Abbrechen', 'ghost', closeDlg], ['Anmelden', 'gold', loginGo]]);
  setTimeout(() => document.getElementById('lgPin')?.focus(), 50);
}
async function loginGo(){
  const p = personById(document.getElementById('lgP').value), v = document.getElementById('lgPin').value;
  if (!p || !p.pinHash || !p.perm || await personPinHash(p.id, v) !== p.pinHash) { document.getElementById('lgErr').innerHTML = '<div class="warn">PIN falsch.</div>'; document.getElementById('lgPin').select(); return; }
  ssSet('user', JSON.stringify({ id: p.id, h: p.pinHash.slice(0, 16) })); lastAct = Date.now();
  closeDlg(); updateUserBtn(); render(); flash('✓ Angemeldet als ' + p.name + ' – ' + PERM[p.perm]);
}
function logout(auto){
  if (!auto && editing && !confirmLeave()) return;
  editing = null; edDirty = false; ssSet('user', ''); updateUserBtn(); render();
  flash(auto ? 'Sie wurden nach 30 Minuten ohne Benutzung abgemeldet.' : 'Abgemeldet.');
}
function myPinDlg(){
  const p = me(); if (!p) return;
  dialog('Meine PIN ändern', `<label>Bisherige PIN</label><input id="mp0" type="password" autocomplete="off"><label style="margin-top:10px">Neue PIN (mindestens 4 Zeichen)</label><input id="mp1" type="password" autocomplete="new-password"><label style="margin-top:10px">Neue PIN noch einmal</label><input id="mp2" type="password" autocomplete="new-password"><div id="mpErr"></div>`,
    [['Abbrechen', 'ghost', closeDlg], ['Speichern', 'gold', async () => {
      const a = document.getElementById('mp0').value, b = document.getElementById('mp1').value, c = document.getElementById('mp2').value, err = t => document.getElementById('mpErr').innerHTML = '<div class="warn">' + t + '</div>';
      if (await personPinHash(p.id, a) !== p.pinHash) return err('Die bisherige PIN stimmt nicht.');
      if (b.length < 4) return err('Die neue PIN ist zu kurz (mindestens 4 Zeichen).'); if (b !== c) return err('Die beiden neuen PINs sind verschieden.');
      const h = await personPinHash(p.id, b); closeDlg();
      await mutate(d => { const x = d.people.find(y => y.id === p.id); if (!x) return false; x.pinHash = h; logAdd(d, 'Persönliche PIN geändert: ' + x.name); });
      if (lastSaveOk) { ssSet('user', JSON.stringify({ id: p.id, h: h.slice(0, 16) })); updateUserBtn(); flash('✓ PIN geändert'); }
    }]]);
}
/* ---------- Hauptkapitel ---------- */
function setGroup(k, t){ mutate(d => { const g = d.settings.groups.find(x => x.key === k); if (!g) return false; g.title = String(t).trim().slice(0, 80); }).then(() => flash('✓ Gespeichert')); }
function delGroup(k){ mutate(d => { d.settings.groups = d.settings.groups.filter(x => x.key !== k); }); }
function addGroup(){
  const k = document.getElementById('gK').value.trim().toUpperCase(), t = document.getElementById('gT').value.trim();
  if (!/^[A-Z]$/.test(k) || !t) return alertBox('Bitte prüfen', 'Bitte einen Buchstaben (z. B. F) und einen Namen eingeben.');
  if ((S().groups || []).some(g => g.key === k)) return alertBox('Schon vorhanden', 'Hauptkapitel ' + k + ' gibt es schon – den Namen können Sie direkt in der Liste ändern.');
  mutate(d => { d.settings.groups.push({ key: k, title: t.slice(0, 80) }); d.settings.groups.sort((a, b) => a.key.localeCompare(b.key)); }).then(() => { document.getElementById('gK').value = ''; document.getElementById('gT').value = ''; flash('✓ Hauptkapitel ' + k + ' angelegt'); });
}
function setS(k, v){ mutate(d => { const t = String(v).trim(); if (t) d.settings[k] = t; else delete d.settings[k]; }).then(() => flash('✓ Gespeichert')); }
function personDlg(id){
  const p = id ? personById(id) : { name: '', short: '', off: false }; if (!p) return;
  dialog(id ? '✏️ Mitarbeiter ändern' : '➕ Mitarbeiter', `<div class="grid" style="grid-template-columns:1fr 120px"><div><label>Name *</label><input id="pN" value="${esc(p.name)}" maxlength="60"></div><div><label>Kürzel</label><input id="pS" value="${esc(p.short || '')}" maxlength="6"></div></div>
    <div style="margin-top:12px"><label>Position</label><select id="pP"><option value="">– keine Angabe –</option>${Object.entries(POS).map(([k, t]) => `<option value="${k}" ${p.pos === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <p class="small muted" style="margin:4px 0 0">Wird für die Mitarbeiterliste im Handbuch und für die internen Audits gebraucht (welche Kapitel wer gefragt wird).</p></div>
    <div style="margin-top:12px"><label>Rechte im QM-Handbuch</label><select id="pR" onchange="document.getElementById('pPinBox').style.display=this.value?'':'none'">${Object.entries(PERM).map(([k, t]) => `<option value="${k}" ${(p.perm || '') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <div id="pPinBox" style="margin-top:10px;${p.perm ? '' : 'display:none'}"><label>Persönliche PIN ${p.pinHash ? '(leer lassen = bleibt unverändert)' : '(mindestens 4 Zeichen) *'}</label><input id="pPin" type="password" autocomplete="new-password">
      <p class="small muted" style="margin:6px 0 0">Mit Namen und dieser PIN meldet sich die Person an jedem PC oben über <b>„🔑 Anmelden“</b> an. Die PIN kann sie danach selbst ändern.</p></div>
    ${id ? `<label class="chk" style="margin-top:12px"><input type="checkbox" id="pO" ${p.off ? 'checked' : ''}> Ausgeschieden (erscheint nicht mehr bei Lesebestätigung und Audits, Nachweise bleiben)</label>` : ''}`,
    [['Abbrechen', 'ghost', closeDlg], ['Speichern', 'gold', async () => {
      const n = document.getElementById('pN').value.trim(), s = document.getElementById('pS').value.trim().toUpperCase(), off = id ? document.getElementById('pO').checked : false;
      const perm = document.getElementById('pR').value, pin = document.getElementById('pPin').value, pos = document.getElementById('pP').value;
      if (!n) return document.getElementById('pN').focus();
      if (data.people.some(x => x.id !== id && x.name.toLowerCase() === n.toLowerCase())) return alertBox('Name doppelt', 'Diesen Namen gibt es schon.');
      if (perm && !pin && !p.pinHash) return alertBox('PIN fehlt', 'Wer Rechte bekommt, braucht eine persönliche PIN (mindestens 4 Zeichen).');
      if (perm && pin && pin.length < 4) return alertBox('PIN zu kurz', 'Die PIN muss mindestens 4 Zeichen haben.');
      const pid = id || uid('p'), ph = perm && pin ? await personPinHash(pid, pin) : null;
      closeDlg();
      mutate(d => {
        let x = id ? d.people.find(y => y.id === id) : null; if (id && !x) return false;
        if (!x) { x = { id: pid, name: n, short: s, off: false }; d.people.push(x); }
        const before = x.perm || '';
        Object.assign(x, { name: n, short: s, off }); if (POS[pos]) x.pos = pos; else delete x.pos;
        if (perm) { x.perm = perm; if (ph) x.pinHash = ph; } else { delete x.perm; delete x.pinHash; }
        if (before !== perm) logAdd(d, 'Rechte für ' + n + ': ' + PERM[perm]);
      }).then(() => flash('✓ Gespeichert'));
    }]]);
  setTimeout(() => document.getElementById('pN')?.focus(), 50);
}
async function peopleFromCal(){
  if (!window.showOpenFilePicker) return alertBox('Nicht möglich', 'Bitte Microsoft Edge benutzen.');
  dialog('📅 Mitarbeiter aus dem Kalender übernehmen', `<ol class="steps"><li>Klicken Sie unten auf „Datei wählen“.</li><li>Gehen Sie zum Ordner <b>X:\\Kalender Büro Wawi</b> (oben in die Adresszeile tippen, Enter).</li><li>Wählen Sie die Datei <b>aufgaben-kalender-daten.json</b> und klicken Sie auf „Öffnen“.</li></ol>
    <p class="small muted">Die Datei wird nur <b>gelesen</b>, am Kalender wird nichts verändert.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Datei wählen', 'gold', async () => {
      try {
        const [h] = await window.showOpenFilePicker({ id: 'luisen-qm-cal', types: [{ description: 'Kalender-Daten', accept: { 'application/json': ['.json'] } }] });
        const d = JSON.parse(await (await h.getFile()).text());
        const ppl = (d.areas && Array.isArray(d.areas.people) ? d.areas.people : []).filter(p => p && p.name);
        closeDlg(); importPeople(ppl);
      } catch(e){ if (e.name !== 'AbortError') alertBox('Hat nicht geklappt', 'Die Datei konnte nicht gelesen werden. Bitte die Datei „aufgaben-kalender-daten.json“ wählen.'); }
    }]]);
}
function importPeople(ppl){
  const have = new Set(data.people.map(p => p.name.toLowerCase()));
  const neu = ppl.filter(p => !have.has(String(p.name).trim().toLowerCase()));
  if (!neu.length) return alertBox('Nichts Neues', ppl.length ? 'Alle Mitarbeiter aus dem Kalender sind schon eingetragen.' : 'Im Kalender sind (unter Arbeitsbereiche) keine Mitarbeiter eingetragen.');
  dialog('Mitarbeiter übernehmen', `<p style="margin-top:0">Bitte anhaken, wer übernommen werden soll (Gruppen wie „PKA“ ggf. abwählen):</p>${neu.map((p, i) => `<label class="chk"><input type="checkbox" class="impP" data-i="${i}" checked> ${esc(p.name)} ${p.short ? '(' + esc(p.short) + ')' : ''}</label>`).join('')}`,
    [['Abbrechen', 'ghost', closeDlg], ['Übernehmen', 'gold', () => {
      const sel = [...document.querySelectorAll('.impP')].filter(c => c.checked).map(c => neu[+c.dataset.i]); closeDlg();
      if (sel.length) mutate(d => { const h2 = new Set(d.people.map(p => p.name.toLowerCase())); sel.forEach(p => { const n = String(p.name).trim().slice(0, 60); if (!h2.has(n.toLowerCase())) { d.people.push({ id: uid('p'), name: n, short: String(p.short || '').trim().toUpperCase().slice(0, 6), off: false }); h2.add(n.toLowerCase()); } }); }).then(() => flash('✓ ' + sel.length + ' Mitarbeiter übernommen'));
    }]]);
}
function pinDlg(){
  dialog('🔒 PIN festlegen', `<label>Neue PIN bzw. Passwort (mindestens 4 Zeichen)</label><input id="pin1" type="password" autocomplete="new-password"><label style="margin-top:10px">Noch einmal</label><input id="pin2" type="password" autocomplete="new-password">`,
    [['Abbrechen', 'ghost', closeDlg], ['Speichern', 'gold', async () => {
      const a = document.getElementById('pin1').value, b = document.getElementById('pin2').value;
      if (a.length < 4) return alertBox('Zu kurz', 'Bitte mindestens 4 Zeichen.'); if (a !== b) return alertBox('Stimmt nicht überein', 'Die beiden Eingaben sind verschieden.');
      const h = await hash(a); closeDlg(); ssSet('leitOk', '1'); mutate(d => { d.settings.pinHash = h; }).then(() => flash('✓ PIN gespeichert'));
    }]]);
}
function pinOff(){ dialog('PIN entfernen?', '<p style="margin-top:0">Danach kann jeder PC als „Leitung“ bearbeiten.</p>', [['Abbrechen', 'ghost', closeDlg], ['Entfernen', 'danger', () => { closeDlg(); mutate(d => { delete d.settings.pinHash; }); }]]); }
async function backupNow(name){
  if (demo) return flash('Im Probemodus nicht möglich');
  try { const bd = await dirHandle.getDirectoryHandle(BACKUP_DIR, { create: true }); const n = new Date();
    const f = name || ('sicherung-' + today() + '-' + pad(n.getHours()) + pad(n.getMinutes()) + '-manuell.json');
    await writeFile(bd, f, JSON.stringify(await readDisk())); if (!name) flash('✓ Sicherungskopie angelegt: Sicherungen\\' + f); return true;
  } catch(e){ alertBox('Sicherung fehlgeschlagen', esc(e.message)); return false; }
}
/* 💾 Knopf oben rechts: alles speichern + Sicherungskopie des gesamten QM-Handbuchs */
async function saveAll(){
  if (!canEdit()) return;
  let ed = '';
  if (editing && edDirty) { const id = editing.id; await edSave(false); if (editing) return; ed = '<li>Ihr geöffnetes Kapitel wurde als <b>Entwurf</b> gespeichert.</li>'; if (!byId(id)) ed = ''; }
  else if (editing) { ed = '<li>Im geöffneten Kapitel gab es keine ungespeicherten Änderungen.</li>'; }
  if (demo) return alertBox('Probemodus', 'Im Probemodus wird nichts dauerhaft gespeichert.');
  const n = new Date(), f = 'sicherung-' + today() + '-' + pad(n.getHours()) + pad(n.getMinutes()) + '-gespeichert.json';
  const btn = document.getElementById('saveBtn'); if (btn) { btn.disabled = true; btn.textContent = '💾 Speichert …'; }
  const ok = await backupNow(f);
  if (btn) { btn.disabled = false; btn.textContent = '💾 Speichern'; }
  if (!ok) return;
  await mutate(d => { logAdd(d, 'Gesamtes QM-Handbuch gespeichert (Sicherungskopie ' + f + ')'); });
  dialog('💾 Alles gespeichert', `<div class="okbox" style="margin-top:0">✓ Das gesamte QM-Handbuch ist gespeichert.</div>
    <ul style="margin:6px 0 10px;padding-left:20px">${ed}<li>Alle Kapitel, Entwürfe, Audits, Lesebestätigungen, Selbstinspektionen und Maßnahmen liegen in der Datei im Ordner auf Laufwerk X:.</li>
      <li>Zusätzlich wurde eine <b>Sicherungskopie</b> angelegt: <b>Sicherungen\\${esc(f)}</b></li></ul>
    <p class="small muted" style="margin:0 0 8px">Gut zu wissen: Jede Änderung wird ohnehin sofort automatisch gespeichert. Der Knopf ist eine zusätzliche Sicherheit.</p>
    <h3 style="margin:12px 0 6px">Zusätzlich eine Kopie auf diesen PC (z. B. für einen USB-Stick)?</h3>
    <div class="row"><button class="btn ghost" id="saDl" onclick="exportJson();flash('✓ Kopie wird heruntergeladen (Ordner „Downloads“)')">💾 Komplette Sicherung herunterladen</button>
      <button class="btn ghost" id="saPak" onclick="pakExport(data.docs.filter(x=>x.status==='aktiv').map(x=>x.id),true)">📦 Ganzes Handbuch als QM-Paket</button></div>`,
    [['Schließen', 'gold', closeDlg]]);
}
async function exportJson(){ saveBlob(new Blob([JSON.stringify(await readDisk(), null, 1)], { type: 'application/json' }), 'qm-handbuch-daten-' + today() + '.json'); }
function restoreDlg(){
  dialog('↩️ Sicherung wiederherstellen', `<div class="warn" style="margin-top:0">Damit wird der <b>gesamte</b> Stand des Handbuchs durch die Sicherung ersetzt. Vorher wird automatisch eine Kopie des jetzigen Stands angelegt.</div>
    <p>Sicherungsdatei wählen (im Ordner „Sicherungen“):</p><input type="file" id="rsF" accept=".json">`,
    [['Abbrechen', 'ghost', closeDlg], ['Wiederherstellen', 'danger', async () => {
      const f = document.getElementById('rsF').files[0]; if (!f) return;
      let d; try { d = normData(JSON.parse(await f.text())); if (d.app !== 'luisen-qm') throw new Error(); } catch(e){ return alertBox('Falsche Datei', 'Das ist keine Sicherung des QM-Handbuchs.'); }
      const n = new Date(); if (!await backupNow('sicherung-' + today() + '-' + pad(n.getHours()) + pad(n.getMinutes()) + '-vor-wiederherstellung.json')) return;
      closeDlg();
      mutate(x => { const pin = x.settings.pinHash; for (const k of Object.keys(emptyData())) if (!['format', 'app'].includes(k) && d[k] !== undefined) x[k] = d[k]; if (pin) x.settings.pinHash = pin; logAdd(x, 'Sicherung wiederhergestellt: ' + f.name); }).then(() => { cur = ''; flash('✓ Sicherung wiederhergestellt'); });
    }]]);
}
