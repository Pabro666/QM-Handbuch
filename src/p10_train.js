/* ============================================================
   🎓 SCHULUNGEN & UNTERWEISUNGEN (seit 2.7)
   Leitung/Berechtigte legen eine Schulung an (Termin, Frist, Teilnehmerkreis, verknüpfte Kapitel, optional Quiz).
   Mitarbeiter bestätigen am PC mit einem Klick auf den eigenen Namen – oder machen das Quiz. Bei Präsenzschulungen
   hakt die Leitung die Anwesenden ab. Nachweise als PDF (Teilnehmerliste mit Unterschriftenfeldern, Einzelnachweis).
   Daten: data.trainings:[{id,title,kind,date,due,trainer,descr,docIds[],pos[],sel[],recur,quiz:{pass,qs:[{id,q,opts:[{t,ok}],expl}]}|null,
     att:{personId:{at,date,by,mode:'klick'|'quiz'|'praesenz',passed,score,total,pct,tries,note,pc}},closedAt,closedBy,prev,createdAt,createdBy,updatedAt}]
   ============================================================ */
const TR_KIND = { schulung: 'Schulung', unterweisung: 'Unterweisung', einarbeitung: 'Einarbeitung', sonst: 'Sonstiges' };
const TR_REC = { 0: 'keine Wiederholung', 6: 'alle 6 Monate', 12: 'jährlich', 24: 'alle 2 Jahre', 36: 'alle 3 Jahre' };
const TR_MODE = { klick: 'am PC bestätigt', quiz: 'Quiz bestanden', praesenz: 'Teilnahme durch Leitung erfasst' };
const S2_PCSS = `<style>
  .body table.s2{width:100%;font-size:9.5pt} .body table.s2 td,.body table.s2 th{padding:3px 6px}
  .body table.s2 td.s{height:12mm;width:28%} .body table.s2 td.r{color:#b42318;font-weight:700} .body table.s2 td.g{color:#166534;font-weight:600}
  .body table.s2 td.o{color:#a15c07;font-weight:600} .s2note{font-size:9pt;color:#6b7280}
  .s2box{border:1px solid #c9d4cc;border-radius:3px;padding:6px 10px;margin:6px 0 10px;font-size:10pt;background:#f7faf7}
  .s2line{display:inline-block;border-bottom:1px solid #333;min-width:60mm;height:6mm;vertical-align:bottom;margin-left:2mm}
  .s2cb{display:inline-block;width:3.4mm;height:3.4mm;border:1px solid #333;vertical-align:middle;margin-right:2mm}
</style>`;
let trFilter = 'offen', trPerson = '', trQz = null, trTake = null;

/* ---------- Hilfen ---------- */
function trById(id){ return data.trainings.find(t => t.id === id); }
function pplLabel(p){ return p.name + (p.short ? ' (' + p.short + ')' : ''); }
function nl2br(s){ return esc(s).replace(/\n/g, '<br>'); }
function trPosOf(p){ return posOf(p) || 'sonst'; }
function trTargets(t){
  if (t.sel && t.sel.length) return data.people.filter(p => !p.off && t.sel.includes(p.id));
  if (t.pos && t.pos.length) return activePeople().filter(p => t.pos.includes(trPosOf(p)));
  return activePeople();
}
function trAtt(t, pid){ return (t.att || {})[pid] || null; }
function trDone(t, pid){ const a = trAtt(t, pid); return !!(a && a.passed); }
function trStats(t){ const tg = trTargets(t), done = tg.filter(p => trDone(t, p.id)).length; return { total: tg.length, done, pct: tg.length ? Math.round(done * 100 / tg.length) : 100, open: tg.filter(p => !trDone(t, p.id)) }; }
function trOver(t){ if (t.closedAt || !t.due || t.due >= today()) return false; const s = trStats(t); return s.done < s.total; }
function trNextDate(t){ return t.recur > 0 ? addMonths(t.date || isoDate(new Date(t.closedAt || t.createdAt || Date.now())), t.recur) : ''; }
function trRepeatDue(t){ return !!(t.closedAt && t.recur > 0 && !data.trainings.some(x => x.prev === t.id) && trNextDate(t) <= addMonths(today(), 1)); }
function trDocs(t){ return (t.docIds || []).map(byId).filter(x => x && visible(x)); }
function trDocLinks(t){ const l = trDocs(t); return l.length ? `<div class="small" style="margin:4px 0">📎 Dazu lesen: ${l.map(x => `<a href="#" onclick="openDoc(${jsq(x.id)});return false">${esc(docName(x))}</a>`).join(' · ')}</div>` : ''; }
function trQuizMulti(q){ return q.opts.filter(o => o.ok).length > 1; }
function trWho(t){ return t.sel && t.sel.length ? 'ausgewählte Personen' : t.pos && t.pos.length ? t.pos.map(k => POS[k] || k).join(', ') : 'alle Mitarbeiter'; }
function trCleanQuiz(z){
  if (!z || typeof z !== 'object' || !Array.isArray(z.qs)) return null;
  const qs = z.qs.filter(q => q && typeof q.q === 'string' && q.q.trim() && Array.isArray(q.opts)).slice(0, 30).map(q => ({ id: q.id || uid('q'), q: q.q.trim().slice(0, 600), expl: String(q.expl || '').slice(0, 600),
    opts: q.opts.filter(o => o && String(o.t || '').trim()).slice(0, 6).map(o => ({ t: String(o.t).trim().slice(0, 300), ok: !!o.ok })) })).filter(q => q.opts.length >= 2 && q.opts.some(o => o.ok));
  return qs.length ? { pass: Math.min(100, Math.max(50, parseInt(z.pass, 10) || 80)), qs } : null;
}

/* ---------- Reiter „🎓 Schulungen“ ---------- */
function renderTrain(){
  const E = canEdit(), ppl = activePeople();
  if (trPerson && !personById(trPerson)) trPerson = '';
  const F = { offen: t => !t.closedAt, zu: t => !!t.closedAt, alle: () => true };
  if (!F[trFilter]) trFilter = 'offen';
  const cnt = k => data.trainings.filter(F[k]).length;
  const list = data.trainings.filter(F[trFilter]).sort((a, b) => trFilter === 'offen' ? String(a.due || a.date || '9999').localeCompare(String(b.due || b.date || '9999')) : String(b.date || '').localeCompare(String(a.date || '')) || (b.createdAt || 0) - (a.createdAt || 0));
  const mine = trPerson ? data.trainings.filter(t => !t.closedAt && trTargets(t).some(p => p.id === trPerson) && !trDone(t, trPerson)) : [];
  const repeat = E ? data.trainings.filter(trRepeatDue) : [];
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">🎓 Schulungen &amp; Unterweisungen ${helpBtn('train')}</h2>
      ${E ? `<button class="btn ghost small" onclick="trListPdf()">📄 Übersicht als PDF</button><button class="btn gold" id="trNew" onclick="trDlg('')">➕ Neue Schulung</button>` : ''}</div>
    <p class="muted" style="margin-bottom:8px">Hier stehen die Schulungen und Unterweisungen der Apotheke. <b>Klicken Sie bei einer Schulung auf Ihren Namen</b>, um Ihre Teilnahme zu bestätigen – oder das kurze Quiz zu machen. Die Leitung sieht, wer noch fehlt, und druckt die Nachweise.</p>
    <p class="small muted" style="margin:0 0 6px">Mein Schulungsnachweis – bitte Namen wählen:</p>
    <div class="chips">${ppl.map(p => { const n = data.trainings.filter(t => !t.closedAt && trTargets(t).some(q => q.id === p.id) && !trDone(t, p.id)).length; return `<button class="chip ${trPerson === p.id ? 'sel' : ''}" onclick="trPerson=trPerson===${jsq(p.id)}?'':${jsq(p.id)};render()">${esc(p.name)}${n ? ` <span class="badge red">${n}</span>` : ' ✓'}</button>`; }).join('') || '<span class="empty">Noch keine Mitarbeiter eingetragen.</span>'}</div>
    ${trPerson ? `<div style="margin-top:10px">${mine.length ? `<table class="lst"><tbody>${mine.map(t => `<tr><td><b>${esc(t.title)}</b> ${t.quiz ? '<span class="badge">Quiz</span>' : ''}<div class="small muted">${t.due ? 'bis ' + fmtDate(t.due) : t.date ? fmtDate(t.date) : ''}</div></td><td class="nw"><button class="btn small gold" onclick="trJoinDlg(${jsq(t.id)},${jsq(trPerson)})">${t.quiz ? '🧠 Quiz machen' : '✓ Teilnahme bestätigen'}</button></td></tr>`).join('')}</tbody></table>`
        : `<div class="okbox">✓ ${esc(personById(trPerson).name)} hat keine offene Schulung. Vielen Dank!</div>`}
      <div class="row" style="margin-top:6px"><button class="btn ghost small" onclick="trPersonPdf(${jsq(trPerson)})">📄 Meinen Schulungsnachweis als PDF</button></div></div>` : ''}</div>
    ${repeat.length ? `<div class="hint">🔁 <b>Wiederholung fällig:</b> ${repeat.map(t => `${esc(t.title)} (seit ${fmtDate(trNextDate(t))}) <button class="btn small ghost" onclick="trRepeatDlg(${jsq(t.id)})">Wiederholung anlegen</button>`).join(' · ')}</div>` : ''}
    <div class="card" style="padding:10px 14px"><div class="ftabs">${[['offen', 'Offen'], ['zu', 'Abgeschlossen'], ['alle', 'Alle']].map(([k, t]) => `<button class="${trFilter === k ? 'on' : ''}" onclick="trFilter='${k}';render()">${t} <span class="n">${cnt(k)}</span></button>`).join('')}</div></div>
    ${list.length ? list.map(trCardHtml).join('') : `<div class="card"><p class="empty">${trFilter === 'offen' ? 'Keine offenen Schulungen.' + (E ? ' Zum Anlegen oben auf „➕ Neue Schulung“ klicken.' : ' 👍') : 'Keine Einträge.'}</p></div>`}`;
}
function trCardHtml(t){
  const E = canEdit(), s = trStats(t), over = trOver(t), tg = trTargets(t);
  const chip = p => { const a = trAtt(t, p.id), done = a && a.passed;
    return `<button class="chip ${done ? 'ok' : a ? 'old' : ''}" title="${done ? 'Teilnahme am ' + fmtDate(a.date || isoDate(new Date(a.at))) : a ? 'Quiz noch nicht bestanden (' + (a.tries || 1) + '×)' : 'Klicken: Teilnahme bestätigen'}" onclick="trChip(${jsq(t.id)},${jsq(p.id)})">${done ? '✓ ' : ''}${esc(p.name)}${a && !done ? ' · Quiz offen' : ''}</button>`; };
  const gone = data.people.filter(p => p.off && trDone(t, p.id));
  return `<div class="card tr ${over ? 'over' : ''}" id="tr_${esc(t.id)}"><div class="row"><div style="flex:1;min-width:240px"><b style="font-size:17px">${esc(t.title)}</b>
      <span class="badge">${esc(TR_KIND[t.kind] || 'Schulung')}</span>${t.quiz ? ' <span class="badge">🧠 Quiz</span>' : ''}${t.closedAt ? ' <span class="badge green">abgeschlossen</span>' : over ? ' <span class="badge red">Frist überschritten</span>' : ''}${trRepeatDue(t) ? ' <span class="badge draft">🔁 Wiederholung fällig</span>' : ''}
      <div class="meta" style="margin:4px 0 0">${t.date ? `<span>Termin: <b>${fmtDate(t.date)}</b></span>` : ''}${t.due ? `<span>Frist: <b ${over ? 'style="color:var(--red)"' : ''}>${fmtDate(t.due)}</b></span>` : ''}${t.trainer ? `<span>Durchführung: <b>${esc(t.trainer)}</b></span>` : ''}<span>Für: <b>${esc(trWho(t))}</b></span>${t.recur ? `<span>${esc(TR_REC[t.recur] || 'Wiederholung')}${t.closedAt ? ' · nächste: <b>' + fmtDate(trNextDate(t)) + '</b>' : ''}</span>` : ''}</div>
      ${t.descr ? `<div class="small" style="margin-top:6px">${nl2br(t.descr)}</div>` : ''}${trDocLinks(t)}</div>
    ${E ? `<div class="row"><button class="btn ghost small" onclick="trDlg(${jsq(t.id)})">✏️ Ändern</button><button class="btn ghost small" onclick="trQuizDlg(${jsq(t.id)})">🧠 Quiz${t.quiz ? ' (' + t.quiz.qs.length + ')' : ''}</button>
      ${!t.closedAt ? `<button class="btn ghost small" onclick="trPresDlg(${jsq(t.id)})">👥 Teilnahme erfassen</button>` : ''}<button class="btn ghost small" onclick="trPdf(${jsq(t.id)})">🖨️ Teilnehmerliste</button>
      ${t.recur ? `<button class="btn ghost small" onclick="trRepeatDlg(${jsq(t.id)})">🔁 Wiederholung</button>` : ''}
      ${t.closedAt ? `<button class="btn ghost small" onclick="trReopen(${jsq(t.id)})">↩ Wieder öffnen</button>` : `<button class="btn green small" onclick="trCloseDlg(${jsq(t.id)})">✅ Abschließen</button>`}
      ${lead() ? `<button class="btn danger small" title="Schulung löschen" onclick="trDel(${jsq(t.id)})">🗑️</button>` : ''}</div>` : ''}</div>
    <div class="row" style="margin:10px 0 6px"><div class="bar" style="flex:1"><i style="width:${s.pct}%"></i></div><span class="small nw"><b>${s.done}</b> von ${s.total} (${s.pct} %)</span></div>
    <div class="chips">${tg.map(chip).join('') || '<span class="empty small">Keine Teilnehmer ausgewählt.</span>'}${gone.map(p => `<button class="chip ok" onclick="trChip(${jsq(t.id)},${jsq(p.id)})">✓ ${esc(p.name)} (ausgeschieden)</button>`).join('')}</div></div>`;
}
function trChip(id, pid){
  const t = trById(id), p = personById(pid); if (!t || !p) return;
  if (trDone(t, pid)) return trInfoDlg(id, pid);
  if (t.closedAt) return alertBox('Schulung abgeschlossen', 'Diese Schulung ist abgeschlossen. Die Leitung kann sie über „↩ Wieder öffnen“ erneut öffnen.');
  trJoinDlg(id, pid);
}
function trInfoDlg(id, pid){
  const t = trById(id), p = personById(pid), a = t && trAtt(t, pid); if (!a) return;
  dialog('✓ Teilnahme', `<p style="margin-top:0"><b>${esc(p.name)}</b> – ${esc(t.title)}</p><table class="lst"><tbody>
    <tr><td>Datum</td><td><b>${fmtDate(a.date || isoDate(new Date(a.at)))}</b></td></tr><tr><td>Nachweis</td><td>${esc(TR_MODE[a.mode] || '')}${a.mode === 'quiz' ? ' – ' + a.score + ' von ' + a.total + ' richtig (' + a.pct + ' %)' + (a.tries > 1 ? ', ' + a.tries + '. Versuch' : '') : ''}</td></tr>
    <tr><td>Erfasst</td><td>${fmtTsT(a.at)}${a.by ? ' · ' + esc(a.by) : ''}</td></tr>${a.note ? `<tr><td>Bemerkung</td><td>${esc(a.note)}</td></tr>` : ''}</tbody></table>`,
    [...(canEdit() ? [['Teilnahme zurücknehmen', 'danger', () => trUndo(id, pid)]] : []), ['Schließen', 'gold', closeDlg]]);
}
function trUndo(id, pid){
  const t = trById(id), p = personById(pid); if (!t || !p || !canEdit()) return;
  dialog('Teilnahme zurücknehmen?', `<p style="margin-top:0">Die Teilnahme von <b>${esc(p.name)}</b> an „${esc(t.title)}“ wird gelöscht. Nur für versehentliche Einträge.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Zurücknehmen', 'danger', () => { closeDlg(); mutate(d => { const y = d.trainings.find(z => z.id === id); if (!y || !y.att || !y.att[pid]) return false; delete y.att[pid]; logAdd(d, 'Schulung: Teilnahme zurückgenommen – ' + p.name + ' – ' + y.title); }); }]]);
}

/* ---------- Schulung anlegen / ändern ---------- */
/* Nach der Freigabe auf Wunsch: Schulung zu den geänderten Kapiteln vorbereiten (Fenster öffnet sich vorausgefüllt, gespeichert wird erst dort) */
function trRelChk(){ return modOn('train') ? `<label class="chk" style="margin-top:10px"><input type="checkbox" id="rTr"> <span><b>🎓 Schulung dazu anlegen</b><br><span class="small muted">Meist reicht die Lesebestätigung. Sinnvoll bei wichtigen Änderungen, die Sie gemeinsam besprechen möchten.</span></span></label>` : ''; }
function trFromDocs(ids, note){
  const l = ids.map(byId).filter(Boolean); if (!l.length) return;
  trDlg('', { title: ('Neuerungen: ' + (l.length <= 2 ? l.map(docName).join(', ') : l.length + ' Kapitel / SOPs')).slice(0, 160), date: '', due: isoDate(new Date(Date.now() + 28 * 864e5)), descr: note ? 'Was ist neu: ' + note : '', docIds: ids });
}
function trDlg(id, pre){
  if (!canEdit()) return;
  const t = id ? trById(id) : null, v = t || { title: '', kind: 'schulung', date: today(), due: '', trainer: '', descr: '', recur: 0, pos: [], sel: [], docIds: [], ...(pre || {}) };
  const who = v.sel && v.sel.length ? 'sel' : v.pos && v.pos.length ? 'pos' : 'all';
  const docs = orderedDocs(x => x.status === 'aktiv');
  dialog(t ? '✏️ Schulung ändern' : '🎓 Neue Schulung', `<label>Titel *</label><input id="tT" maxlength="160" value="${esc(v.title)}" placeholder="z. B. Hygieneschulung, Brandschutz, Datenschutz, neue SOP Rezeptur">
    <div class="grid g2" style="margin-top:10px"><div><label>Art</label><select id="tK">${Object.entries(TR_KIND).map(([k, n]) => `<option value="${k}" ${v.kind === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div><label>Durchgeführt von (Referent/in)</label><input id="tR" maxlength="80" value="${esc(v.trainer || '')}" placeholder="Name oder Firma"></div>
      <div><label>Termin</label><input id="tD" type="date" value="${esc(v.date || '')}"></div><div><label>Spätestens erledigt bis (Frist)</label><input id="tU" type="date" value="${esc(v.due || '')}"></div>
      <div><label>Wiederholung</label><select id="tRec">${Object.entries(TR_REC).map(([k, n]) => `<option value="${k}" ${+v.recur === +k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div><label>Wer nimmt teil?</label><select id="tWho" data-nokeep="1" onchange="trWhoToggle()"><option value="all" ${who === 'all' ? 'selected' : ''}>alle Mitarbeiter</option><option value="pos" ${who === 'pos' ? 'selected' : ''}>nach Position</option><option value="sel" ${who === 'sel' ? 'selected' : ''}>ausgewählte Personen</option></select></div></div>
    <div id="tPosBox" class="chk-row" style="display:${who === 'pos' ? '' : 'none'};margin-top:8px">${POS_KEYS.map(k => `<label class="chk"><input type="checkbox" class="tPos" value="${k}" ${(v.pos || []).includes(k) ? 'checked' : ''}> <span>${esc(POS[k])}</span></label>`).join('')}<div class="small muted">Mitarbeiter ohne Angabe der Position zählen zu „Sonstige“.</div></div>
    <div id="tSelBox" class="sichk" style="display:${who === 'sel' ? '' : 'none'};max-height:160px;margin-top:8px">${activePeople().map(p => `<label class="chk small"><input type="checkbox" class="tSel" value="${esc(p.id)}" ${(v.sel || []).includes(p.id) ? 'checked' : ''}> <span>${esc(pplLabel(p))}</span></label>`).join('')}</div>
    <label style="margin-top:10px">Inhalt / worum geht es? (wird den Mitarbeitern angezeigt)</label><textarea id="tC" rows="3" maxlength="2000">${esc(v.descr || '')}</textarea>
    <label style="margin-top:10px">Dazu passende Kapitel / SOPs (optional – die Mitarbeiter sehen den Link)</label>
    <div class="sichk" style="max-height:170px">${docs.length ? docs.map(x => `<label class="chk small"><input type="checkbox" class="tDoc" value="${esc(x.id)}" ${(v.docIds || []).includes(x.id) ? 'checked' : ''}> <span>${esc(docName(x))}</span></label>`).join('') : '<span class="empty small">Noch keine Kapitel.</span>'}</div>
    <p class="small muted" style="margin-bottom:0">🔒 Bitte keine Gesundheitsdaten eintragen. Das <b>Quiz</b> legen Sie nach dem Speichern über den Knopf „🧠 Quiz“ an.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['💾 Speichern', 'gold', () => {
      const title = document.getElementById('tT').value.trim(); if (!title) return document.getElementById('tT').focus();
      const w = document.getElementById('tWho').value, pos = w === 'pos' ? [...document.querySelectorAll('.tPos:checked')].map(x => x.value) : [], sel = w === 'sel' ? [...document.querySelectorAll('.tSel:checked')].map(x => x.value) : [];
      if (w === 'pos' && !pos.length) return flash('Bitte mindestens eine Position wählen');
      if (w === 'sel' && !sel.length) return flash('Bitte mindestens eine Person wählen');
      const date = document.getElementById('tD').value, due = document.getElementById('tU').value;
      if (date && due && due < date) return flash('Die Frist liegt vor dem Termin');
      const val = { title, kind: document.getElementById('tK').value, trainer: document.getElementById('tR').value.trim(), date, due, recur: +document.getElementById('tRec').value || 0, pos, sel,
        descr: document.getElementById('tC').value.trim(), docIds: [...document.querySelectorAll('.tDoc:checked')].map(x => x.value) };
      closeDlg(); let nid = id;
      mutate(d => {
        if (t) { const y = d.trainings.find(z => z.id === id); if (!y) return false; Object.assign(y, val, { updatedAt: Date.now() }); logAdd(d, 'Schulung geändert: ' + title); }
        else { nid = uid('t'); d.trainings.push({ id: nid, ...val, quiz: null, att: {}, createdAt: Date.now(), createdBy: whoAmI() }); logAdd(d, 'Schulung angelegt: ' + title); }
      }).then(() => { if (lastSaveOk) { flash('✓ Schulung gespeichert'); if (!t) setTimeout(() => { const el = document.getElementById('tr_' + nid); if (el) el.scrollIntoView({ block: 'center' }); }, 80); } });
    }]], true);
  setTimeout(() => document.getElementById('tT')?.focus(), 50);
}
function trWhoToggle(){ const w = document.getElementById('tWho').value; document.getElementById('tPosBox').style.display = w === 'pos' ? '' : 'none'; document.getElementById('tSelBox').style.display = w === 'sel' ? '' : 'none'; }
function trDel(id){
  const t = trById(id); if (!t || !lead()) return;
  dialog('🗑️ Schulung löschen?', `<p style="margin-top:0">„${esc(t.title)}“ mit allen Teilnahme-Nachweisen wird gelöscht. Abgeschlossene Schulungen besser als Nachweis behalten.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { d.trainings = d.trainings.filter(x => x.id !== id); logAdd(d, 'Schulung gelöscht: ' + t.title); }); }]]);
}

/* ---------- Teilnahme bestätigen / Quiz machen (Mitarbeiter) ---------- */
function trAttPut(d, id, pid, o){
  const y = d.trainings.find(z => z.id === id); if (!y || y.closedAt) return false;
  y.att = y.att && typeof y.att === 'object' ? y.att : {};
  const prev = y.att[pid]; if (prev && prev.passed && !o.force) return false;
  y.att[pid] = { at: Date.now(), date: o.date || today(), by: o.by, mode: o.mode, passed: o.passed !== false, pc: PC, ...(o.extra || {}), ...(o.note ? { note: o.note } : {}) };
  return y;
}
function trJoinDlg(id, pid){
  const t = trById(id), p = personById(pid); if (!t || !p) return;
  if (t.quiz && t.quiz.qs.length) return trTakeDlg(t, p);
  dialog('✓ Teilnahme bestätigen', `<p style="margin-top:0"><b>${esc(p.name)}</b> – ${esc(t.title)}</p>${t.descr ? `<p class="small">${nl2br(t.descr)}</p>` : ''}${trDocLinks(t)}
    <label class="chk" style="margin-top:12px"><input type="checkbox" id="tjOk"> <span>Ich habe an dieser ${esc((TR_KIND[t.kind] || 'Schulung').toLowerCase())} teilgenommen bzw. die Inhalte gelesen und <b>verstanden</b>.</span></label>`,
    [['Abbrechen', 'ghost', closeDlg], ['✓ Bestätigen', 'green', () => {
      if (!document.getElementById('tjOk').checked) return flash('Bitte das Kästchen anhaken');
      closeDlg(); mutate(d => { const y = trAttPut(d, id, pid, { by: p.name, mode: 'klick' }); if (!y) return false; logAdd(d, 'Schulung bestätigt: ' + p.name + ' – ' + y.title); }).then(() => { if (lastSaveOk) flash('✓ Danke, ' + p.name + '! Teilnahme gespeichert.'); });
    }]]);
}
function trTakeDlg(t, p){
  const qs = t.quiz.qs; trTake = { id: t.id, pid: p.id };
  dialog('🧠 ' + t.title, `<p style="margin-top:0"><b>${esc(p.name)}</b> – bitte alle ${qs.length} Fragen beantworten. Bestanden ist das Quiz ab <b>${t.quiz.pass} %</b> richtiger Antworten. Sie können es beliebig oft wiederholen.</p>${trDocLinks(t)}
    ${qs.map((q, i) => { const m = trQuizMulti(q); return `<div class="tq" id="tqq_${i}" style="border:1px solid var(--line);border-radius:8px;padding:8px 12px;margin:8px 0"><b>${i + 1}. ${esc(q.q)}</b><div class="small muted">${m ? 'Mehrere Antworten sind richtig.' : 'Eine Antwort ist richtig.'}</div>
      ${q.opts.map((o, j) => `<label class="chk"><input type="${m ? 'checkbox' : 'radio'}" name="ta_${i}" value="${j}"> <span>${esc(o.t)}</span></label>`).join('')}</div>`; }).join('')}`,
    [['Abbrechen', 'ghost', closeDlg], ['✓ Auswerten', 'gold', trTakeGo]], true);
}
function trTakeGo(){
  const k = trTake; if (!k) return; const t = trById(k.id), p = personById(k.pid); if (!t || !p || !t.quiz) return;
  const qs = t.quiz.qs; let score = 0, miss = -1; const res = [];
  qs.forEach((q, i) => {
    const sel = [...document.querySelectorAll(`[name="ta_${i}"]:checked`)].map(x => +x.value);
    if (!sel.length && miss < 0) miss = i;
    const ok = q.opts.every((o, j) => !!o.ok === sel.includes(j)); if (ok) score++; res.push(ok);
  });
  if (miss >= 0) { flash('Bitte alle Fragen beantworten (Frage ' + (miss + 1) + ' fehlt)'); const el = document.getElementById('tqq_' + miss); if (el) { el.scrollIntoView({ block: 'center' }); el.style.borderColor = 'var(--red)'; } return; }
  const pct = Math.round(score * 100 / qs.length), passed = pct >= t.quiz.pass, prev = trAtt(t, p.id), tries = ((prev && prev.tries) || 0) + 1;
  mutate(d => { const y = trAttPut(d, k.id, k.pid, { by: p.name, mode: 'quiz', passed, extra: { score, total: qs.length, pct, tries } }); if (!y) return false; logAdd(d, 'Schulungs-Quiz ' + (passed ? 'bestanden' : 'nicht bestanden') + ': ' + p.name + ' – ' + y.title + ' (' + pct + ' %)'); });
  const wrong = qs.map((q, i) => [q, i]).filter(([q, i]) => !res[i]);
  dialog(passed ? '🎉 Bestanden!' : 'Noch nicht bestanden', `<div class="${passed ? 'okbox' : 'warn'}" style="margin-top:0"><b style="font-size:18px">${score} von ${qs.length} richtig (${pct} %)</b><br>${passed ? 'Ihre Teilnahme ist gespeichert. Vielen Dank, ' + esc(p.name) + '!' : 'Zum Bestehen sind ' + t.quiz.pass + ' % nötig. Sie dürfen es gleich noch einmal versuchen.'}</div>
    ${wrong.length ? `<h3 style="margin:12px 0 4px">Das war noch nicht richtig:</h3>${wrong.map(([q, i]) => `<div class="small" style="margin:8px 0"><b>${i + 1}. ${esc(q.q)}</b><br>Richtig: <b>${esc(q.opts.filter(o => o.ok).map(o => o.t).join(' · '))}</b>${q.expl ? `<br><span class="muted">${esc(q.expl)}</span>` : ''}</div>`).join('')}` : ''}`,
    [...(passed ? [] : [['Nochmal versuchen', 'gold', () => trTakeDlg(trById(k.id), p)]]), ['Schließen', passed ? 'gold' : 'ghost', closeDlg]], true);
}

/* ---------- Teilnahme durch die Leitung erfassen (Präsenzschulung) ---------- */
function trPresDlg(id){
  const t = trById(id); if (!t || !canEdit() || t.closedAt) return;
  const open = trStats(t).open;
  if (!open.length) return alertBox('Alle sind schon erfasst', 'Alle Teilnehmer dieser Schulung haben bereits bestätigt. 👍');
  dialog('👥 Teilnahme erfassen', `<p style="margin-top:0"><b>${esc(t.title)}</b><br><span class="small muted">Haken Sie die Personen an, die <b>anwesend</b> waren. Wer am PC selbst bestätigt hat, steht hier nicht mehr.</span></p>
    <div class="grid g2"><div><label>Datum der Teilnahme</label><input id="tpD" type="date" value="${esc(t.date && t.date <= today() ? t.date : today())}" max="${today()}"></div><div><label>Bemerkung (optional)</label><input id="tpN" maxlength="200"></div></div>
    <div class="sichk" style="margin-top:10px;max-height:260px">${open.map(p => `<label class="chk"><input type="checkbox" class="tpP" value="${esc(p.id)}"> <span>${esc(pplLabel(p))}</span></label>`).join('')}</div>
    <div class="row small" style="margin-top:6px"><a href="#" onclick="document.querySelectorAll('.tpP').forEach(c=>c.checked=true);return false">alle</a><a href="#" onclick="document.querySelectorAll('.tpP').forEach(c=>c.checked=false);return false">keine</a></div>`,
    [['Abbrechen', 'ghost', closeDlg], ['💾 Speichern', 'green', () => {
      const ids = [...document.querySelectorAll('.tpP:checked')].map(x => x.value), date = document.getElementById('tpD').value || today(), note = document.getElementById('tpN').value.trim();
      if (!ids.length) return flash('Bitte mindestens eine Person anhaken');
      if (date > today()) return flash('Das Datum liegt in der Zukunft');
      closeDlg(); const by = whoAmI();
      mutate(d => { let n = 0, y = null; for (const pid of ids) { const r = trAttPut(d, id, pid, { by, mode: 'praesenz', date, note }); if (r) { y = r; n++; } } if (!y) return false; logAdd(d, 'Schulung: Teilnahme erfasst (' + n + ' Personen) – ' + y.title); }).then(() => { if (lastSaveOk) flash('✓ ' + ids.length + ' Teilnahme(n) gespeichert'); });
    }]]);
}
function trCloseDlg(id){
  const t = trById(id); if (!t || !canEdit()) return; const s = trStats(t);
  dialog('✅ Schulung abschließen', `<p style="margin-top:0"><b>${esc(t.title)}</b></p>${s.open.length ? `<div class="warn">Es fehlen noch <b>${s.open.length}</b> von ${s.total}: ${esc(s.open.map(p => p.name).join(', '))}.<br>Abschließen ist trotzdem möglich (z. B. bei Krankheit) – die Fehlenden bleiben in der Liste als „offen“ vermerkt.</div>` : '<div class="okbox">✓ Alle Teilnehmer haben bestätigt.</div>'}
    <p class="small muted">Nach dem Abschließen können keine Teilnahmen mehr eingetragen werden. „↩ Wieder öffnen“ ist jederzeit möglich.${t.recur ? ' Die Wiederholung wird dann rechtzeitig angezeigt.' : ''}</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['✅ Abschließen', 'green', () => { closeDlg(); const by = whoAmI(); mutate(d => { const y = d.trainings.find(z => z.id === id); if (!y || y.closedAt) return false; y.closedAt = Date.now(); y.closedBy = by; logAdd(d, 'Schulung abgeschlossen: ' + y.title); }); }]]);
}
function trReopen(id){ if (!canEdit()) return; mutate(d => { const y = d.trainings.find(z => z.id === id); if (!y || !y.closedAt) return false; delete y.closedAt; delete y.closedBy; logAdd(d, 'Schulung wieder geöffnet: ' + y.title); }); }
function trRepeatDlg(id){
  const t = trById(id); if (!t || !canEdit()) return;
  const nd = t.recur > 0 ? trNextDate(t) : addMonths(today(), 12);
  dialog('🔁 Wiederholung anlegen', `<p style="margin-top:0"><b>${esc(t.title)}</b> wird mit denselben Einstellungen (und Quiz) neu angelegt – ohne bisherige Teilnahmen.</p>
    <div class="grid g2"><div><label>Neuer Termin</label><input id="rpD" type="date" value="${esc(nd < today() ? today() : nd)}"></div><div><label>Neue Frist</label><input id="rpU" type="date" value="${esc(addMonths(nd < today() ? today() : nd, 1))}"></div></div>`,
    [['Abbrechen', 'ghost', closeDlg], ['🔁 Anlegen', 'gold', () => {
      const date = document.getElementById('rpD').value, due = document.getElementById('rpU').value; if (!date) return document.getElementById('rpD').focus();
      closeDlg(); let nid = '';
      mutate(d => { const o = d.trainings.find(z => z.id === id); if (!o) return false; nid = uid('t'); const c = JSON.parse(JSON.stringify(o)); delete c.closedAt; delete c.closedBy; delete c.updatedAt;
        d.trainings.push({ ...c, id: nid, date, due, att: {}, prev: o.id, createdAt: Date.now(), createdBy: whoAmI() }); logAdd(d, 'Schulung (Wiederholung) angelegt: ' + o.title); })
        .then(() => { if (lastSaveOk) { trFilter = 'offen'; render(); flash('✓ Wiederholung angelegt'); } });
    }]]);
}

/* ---------- Quiz bearbeiten ---------- */
function trQuizDlg(id){
  const t = trById(id); if (!t || !canEdit()) return;
  const z = t.quiz && t.quiz.qs.length ? JSON.parse(JSON.stringify(t.quiz)) : { pass: 80, qs: [trNewQ()] };
  trQz = { id, pass: z.pass, qs: z.qs };
  dialog('🧠 Quiz bearbeiten', '<div id="tqBody"></div>', [['Abbrechen', 'ghost', closeDlg], ...(t.quiz ? [['Quiz entfernen', 'danger', trQuizDel]] : []), ['💾 Quiz speichern', 'gold', trQuizSave]], true);
  trQzDraw();
}
function trNewQ(){ return { id: uid('q'), q: '', expl: '', opts: [{ t: '', ok: true }, { t: '', ok: false }, { t: '', ok: false }] }; }
function trQzDraw(){
  const z = trQz, t = trById(z.id);
  document.getElementById('tqBody').innerHTML = `<p style="margin-top:0"><b>${esc(t.title)}</b><br><span class="small muted">Je Frage 2 bis 6 Antworten. Haken Sie bei <b>jeder richtigen Antwort</b> das Kästchen an (eine oder mehrere). Die Mitarbeiter sehen die Haken nicht.</span></p>
    ${t.closedAt || Object.keys(t.att || {}).length ? '<div class="hint small">Bereits gespeicherte Ergebnisse bleiben unverändert, auch wenn Sie Fragen ändern.</div>' : ''}
    <div class="row"><label class="nw">Bestanden ab <input id="tqPass" type="number" min="50" max="100" step="5" value="${z.pass}" style="width:80px"> % richtig</label></div>
    ${z.qs.map((q, i) => `<div class="card" style="margin:10px 0;padding:10px 12px"><div class="row"><b style="flex:1">Frage ${i + 1}</b>
        <button class="btn ghost small" title="nach oben" onclick="trQzMove(${i},-1)" ${i ? '' : 'disabled'}>↑</button><button class="btn ghost small" title="nach unten" onclick="trQzMove(${i},1)" ${i < z.qs.length - 1 ? '' : 'disabled'}>↓</button><button class="btn danger small" title="Frage löschen" onclick="trQzDelQ(${i})">🗑️</button></div>
      <textarea id="tq_${i}" rows="2" maxlength="600" placeholder="Fragetext">${esc(q.q)}</textarea>
      ${q.opts.map((o, j) => `<div class="row" style="margin-top:4px;flex-wrap:nowrap"><input type="checkbox" id="tk_${i}_${j}" ${o.ok ? 'checked' : ''} title="richtige Antwort" style="width:22px;height:22px;flex:none"><input id="to_${i}_${j}" maxlength="300" value="${esc(o.t)}" placeholder="Antwort ${j + 1}" style="flex:1">${q.opts.length > 2 ? `<button class="btn ghost small" title="Antwort entfernen" onclick="trQzDelO(${i},${j})">✕</button>` : ''}</div>`).join('')}
      <div class="row" style="margin-top:6px">${q.opts.length < 6 ? `<button class="btn ghost small" onclick="trQzAddO(${i})">➕ Antwort</button>` : ''}<input id="te_${i}" maxlength="600" value="${esc(q.expl || '')}" placeholder="Erklärung bei falscher Antwort (optional)" style="flex:1;min-width:200px"></div></div>`).join('')}
    ${z.qs.length < 30 ? '<button class="btn ghost" onclick="trQzAddQ()">➕ Frage hinzufügen</button>' : ''}`;
}
function trQzCollect(){
  const z = trQz; if (!z || !document.getElementById('tqBody')) return;
  const pv = document.getElementById('tqPass'); if (pv) z.pass = parseInt(pv.value, 10) || 80;
  z.qs.forEach((q, i) => { const el = document.getElementById('tq_' + i); if (!el) return; q.q = el.value; q.expl = document.getElementById('te_' + i).value;
    q.opts.forEach((o, j) => { o.t = document.getElementById('to_' + i + '_' + j).value; o.ok = document.getElementById('tk_' + i + '_' + j).checked; }); });
}
function trQzAddQ(){ trQzCollect(); trQz.qs.push(trNewQ()); trQzDraw(); setTimeout(() => document.getElementById('tq_' + (trQz.qs.length - 1))?.focus(), 30); }
function trQzDelQ(i){ trQzCollect(); trQz.qs.splice(i, 1); if (!trQz.qs.length) trQz.qs.push(trNewQ()); trQzDraw(); }
function trQzMove(i, d){ trQzCollect(); const q = trQz.qs; if (i + d < 0 || i + d >= q.length) return; [q[i], q[i + d]] = [q[i + d], q[i]]; trQzDraw(); }
function trQzAddO(i){ trQzCollect(); trQz.qs[i].opts.push({ t: '', ok: false }); trQzDraw(); }
function trQzDelO(i, j){ trQzCollect(); trQz.qs[i].opts.splice(j, 1); trQzDraw(); }
function trQuizSave(){
  trQzCollect(); const z = trQz; if (!z) return;
  for (let i = 0; i < z.qs.length; i++) {
    const q = z.qs[i], filled = q.opts.filter(o => o.t.trim());
    if (!q.q.trim() && !filled.length) continue;   // leere Frage wird übersprungen
    const bad = !q.q.trim() ? ['tq_' + i, 'Frage ' + (i + 1) + ': Der Fragetext fehlt.'] : filled.length < 2 ? ['to_' + i + '_0', 'Frage ' + (i + 1) + ': Bitte mindestens 2 Antworten eintragen.'] : !q.opts.some(o => o.ok && o.t.trim()) ? ['tk_' + i + '_0', 'Frage ' + (i + 1) + ': Bitte mindestens eine richtige Antwort anhaken.'] : null;
    if (bad) { flash(bad[1]); const el = document.getElementById(bad[0]); if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); } return; }
  }
  const quiz = trCleanQuiz({ pass: z.pass, qs: z.qs });
  if (!quiz) return flash('Bitte mindestens eine vollständige Frage eintragen');
  const id = z.id; closeDlg();
  mutate(d => { const y = d.trainings.find(x => x.id === id); if (!y) return false; y.quiz = quiz; y.updatedAt = Date.now(); logAdd(d, 'Schulungs-Quiz gespeichert (' + quiz.qs.length + ' Fragen): ' + y.title); }).then(() => { if (lastSaveOk) flash('✓ Quiz gespeichert (' + quiz.qs.length + ' Fragen)'); });
}
function trQuizDel(){
  const id = trQz && trQz.id; if (!id) return;
  dialog('Quiz entfernen?', '<p style="margin-top:0">Das Quiz wird gelöscht. Danach bestätigen die Mitarbeiter einfach mit einem Klick. Schon gespeicherte Ergebnisse bleiben erhalten.</p>',
    [['Abbrechen', 'ghost', closeDlg], ['Quiz entfernen', 'danger', () => { closeDlg(); mutate(d => { const y = d.trainings.find(x => x.id === id); if (!y || !y.quiz) return false; y.quiz = null; logAdd(d, 'Schulungs-Quiz entfernt: ' + y.title); }); }]]);
}

/* ---------- PDF-Nachweise ---------- */
function trAttText(t, p){
  const a = trAtt(t, p.id); if (!a) return ['offen', 'r'];
  if (!a.passed) return ['Quiz nicht bestanden (' + (a.tries || 1) + '×)', 'o'];
  return [(a.mode === 'quiz' ? 'Quiz ' + a.pct + ' %' : a.mode === 'praesenz' ? 'anwesend (Leitung)' : 'am PC bestätigt'), 'g'];
}
function trPdf(id){
  const t = trById(id); if (!t) return;
  const s = trStats(t), rows = [...trTargets(t), ...data.people.filter(p => p.off && trDone(t, p.id))];
  const body = `${S2_PCSS}${AUD_PCSS}<section class="doc first land"><h1 class="dt">Teilnehmerliste – ${esc(TR_KIND[t.kind] || 'Schulung')}</h1>
    ${metaTable([['Apotheke', apoName()], ['Thema', t.title], ['Termin', t.date ? fmtDate(t.date) : '–'], ['Durchgeführt von', t.trainer || '–'], ['Teilnehmerkreis', trWho(t)], ...(t.descr ? [['Inhalt', t.descr]] : []),
      ...(trDocs(t).length ? [['Mitgeltende Dokumente', trDocs(t).map(docName).join('; ')]] : []), ...(t.quiz ? [['Wissenstest', t.quiz.qs.length + ' Fragen, bestanden ab ' + t.quiz.pass + ' %']] : []),
      ['Stand', fmtTsT(Date.now()) + ' – ' + s.done + ' von ' + s.total + ' haben teilgenommen' + (t.closedAt ? ' (abgeschlossen am ' + fmtTs(t.closedAt) + ')' : '')]])}
    <div class="body"><table class="s2"><thead><tr><th style="width:5%">Nr.</th><th>Name</th><th>Position</th><th>Datum</th><th>Nachweis</th><th>Unterschrift</th></tr></thead><tbody>
    ${rows.map((p, i) => { const a = trAtt(t, p.id), [txt, c] = trAttText(t, p); return `<tr><td>${i + 1}</td><td><b>${esc(p.name)}</b>${p.off ? '<br><span class="s2note">ausgeschieden</span>' : ''}</td><td>${esc(POS[posOf(p)] || '')}</td><td class="nw">${a && a.passed ? fmtDate(a.date || isoDate(new Date(a.at))) : ''}</td><td class="${c}">${esc(txt)}</td><td class="s"></td></tr>`; }).join('')}</tbody></table>
    <p class="s2note">Mit der Unterschrift wird die Teilnahme bestätigt. Am PC bestätigte Teilnahmen sind im QM-Handbuch mit Datum gespeichert; die Unterschrift ist dann nicht erforderlich.</p>
    <div class="sigrow"><div>Datum, Unterschrift Referent/in</div><div>Unterschrift Apothekenleitung</div></div></div></section>`;
  pdfHint(() => doPrint(fileSafe('Teilnehmerliste ' + t.title), body));
}
function trPersonRows(p){
  return data.trainings.filter(t => trDone(t, p.id) || (!t.closedAt && trTargets(t).some(q => q.id === p.id))).sort((a, b) => String((trAtt(b, p.id) || {}).date || b.date || '').localeCompare(String((trAtt(a, p.id) || {}).date || a.date || '')));
}
function trPersonPdf(pid){
  const p = personById(pid); if (!p) return; const rows = trPersonRows(p);
  const body = `${S2_PCSS}<section class="doc first"><h1 class="dt">Schulungsnachweis</h1>${metaTable([['Apotheke', apoName()], ['Mitarbeiter/in', p.name], ['Position', POS[posOf(p)] || '–'], ['Stand', fmtTsT(Date.now())]])}
    <div class="body">${rows.length ? `<table class="s2"><thead><tr><th>Schulung / Unterweisung</th><th>Art</th><th>Datum</th><th>Nachweis</th></tr></thead><tbody>${rows.map(t => { const a = trAtt(t, p.id), [txt, c] = trAttText(t, p); return `<tr><td><b>${esc(t.title)}</b>${t.trainer ? '<br><span class="s2note">' + esc(t.trainer) + '</span>' : ''}</td><td>${esc(TR_KIND[t.kind] || '')}</td><td class="nw">${a && a.passed ? fmtDate(a.date || isoDate(new Date(a.at))) : t.due ? 'fällig bis ' + fmtDate(t.due) : ''}</td><td class="${c}">${esc(txt)}</td></tr>`; }).join('')}</tbody></table>` : '<p><i>Noch keine Schulungen.</i></p>'}
    <div class="sigrow"><div>Datum, Unterschrift Mitarbeiter/in</div><div>Datum, Unterschrift Apothekenleitung</div></div></div></section>`;
  pdfHint(() => doPrint(fileSafe('Schulungsnachweis ' + p.name), body));
}
function trListPdf(){
  const all = [...data.trainings].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const body = `${S2_PCSS}${AUD_PCSS}<section class="doc first land"><h1 class="dt">Schulungsübersicht</h1>${metaTable([['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())], ['Schulungen', all.length + ' (' + all.filter(t => !t.closedAt).length + ' offen)']])}
    <div class="body"><table class="s2"><thead><tr><th>Schulung</th><th>Art</th><th>Termin</th><th>Frist</th><th>Teilnehmerkreis</th><th>Erledigt</th><th>Noch offen</th></tr></thead><tbody>
    ${all.map(t => { const s = trStats(t); return `<tr><td><b>${esc(t.title)}</b></td><td>${esc(TR_KIND[t.kind] || '')}</td><td class="nw">${fmtDate(t.date)}</td><td class="nw">${fmtDate(t.due)}</td><td>${esc(trWho(t))}</td><td class="nw">${s.done} von ${s.total}${t.closedAt ? '<br>abgeschlossen' : ''}</td><td>${esc(s.open.map(p => p.name).join(', ')) || '–'}</td></tr>`; }).join('')}</tbody></table></div></section>`;
  pdfHint(() => doPrint(fileSafe('Schulungsübersicht ' + today()), body));
}
/* Nachweis für den Amtsapotheker-Paket (Word) */
function trainSection(){
  const all = [...data.trainings].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  let html = '<h2>Übersicht</h2>' + htmlTable(['Schulung', 'Art', 'Termin', 'Frist', 'Erledigt', 'Stand'], all.map(t => { const s = trStats(t); return [t.title, TR_KIND[t.kind] || '', fmtDate(t.date), fmtDate(t.due), s.done + ' von ' + s.total, t.closedAt ? 'abgeschlossen ' + fmtTs(t.closedAt) : 'offen']; }));
  for (const t of all) {
    const rows = [...trTargets(t), ...data.people.filter(p => p.off && trDone(t, p.id))];
    html += '<h2>' + esc(t.title) + '</h2><p>' + esc((TR_KIND[t.kind] || '') + (t.trainer ? ' · ' + t.trainer : '') + (t.date ? ' · ' + fmtDate(t.date) : '')) + '</p>'
      + htmlTable(['Mitarbeiter', 'Position', 'Datum', 'Nachweis'], rows.map(p => { const a = trAtt(t, p.id); return [p.name + (p.off ? ' (ausgeschieden)' : ''), POS[posOf(p)] || '', a && a.passed ? fmtDate(a.date || isoDate(new Date(a.at))) : '', trAttText(t, p)[0]]; }));
  }
  return { title: 'Nachweis Schulungen und Unterweisungen', meta: [['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())]], html };
}
