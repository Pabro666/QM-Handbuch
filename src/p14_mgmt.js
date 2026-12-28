/* ============================================================
   🧭 MANAGEMENTBEWERTUNG (seit 2.8) – jährliche Bewertung des QM-Systems durch die Apothekenleitung
   Das Programm trägt die Zahlen des Zeitraums automatisch zusammen (Audits, Selbstinspektion, Maßnahmen, Fehler & Beschwerden,
   Schulungen, Lesebestätigungen, Temperatur- und Hygienepläne, Handbuch); die Leitung bewertet, legt Ziele/Entscheidungen fest und schließt ab.
   Daten: data.mgmt:[{id,date,people,status:'entwurf'|'zu',snap,snapAt,prevGoals:[{t,res,note}],goals:[t],wirk,aend,res,entsch,
     closedAt,closedBy,createdAt,createdBy}]   Verknüpfung zu Maßnahmen: measures[].mgmt = Bewertungs-ID (Anlass „mgmt“)
   Rhythmus: settings.mgmtMonths (6|12|24, Standard 12)
   ============================================================ */
MS_SRC.mgmt = 'Managementbewertung';
const MG_RES = { ja: 'erreicht', teil: 'teilweise erreicht', nein: 'nicht erreicht' };
function mgmtMonths(){ const n = parseInt(S().mgmtMonths, 10); return [6, 12, 24].includes(n) ? n : 12; }
function mgmtById(id){ return data.mgmt.find(m => m.id === id); }
function mgmtLastClosed(){ return data.mgmt.filter(m => m.status === 'zu').sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null; }
function mgmtDraft(){ return data.mgmt.find(m => m.status !== 'zu') || null; }
/* null = Bereich nicht relevant; '' = noch nie durchgeführt; sonst Datum der nächsten Bewertung */
function mgmtNextDue(){ const l = mgmtLastClosed(); return l ? addMonths(l.date, mgmtMonths()) : ''; }

/* ---------- Zahlen des Zeitraums zusammentragen ---------- */
function mgmtSnap(){
  const last = mgmtLastClosed(), to = today(), from = last ? last.date : addMonths(to, -12), inP = iso => !!iso && String(iso).slice(0, 10) >= from && String(iso).slice(0, 10) <= to, ts = t => t ? isoDate(new Date(t)) : '';
  const docs = data.docs.filter(x => x.status === 'aktiv'), rel = docs.filter(x => x.v > 0), ppl = activePeople(), rd = docs.filter(x => x.v > 0 && needsRead(x));
  let pairs = 0, done = 0; ppl.forEach(p => rd.forEach(x => { pairs++; if (readState(x, p.id) === 'y') done++; }));
  const aud = data.audits.filter(r => r.closedAt && inP(ts(r.closedAt))).map(r => { const s = audStats(r); return { t: audTitle(r), need: s.need, done: s.done, abw: s.abw }; });
  const si = data.siRuns.filter(r => r.closedAt && inP(ts(r.closedAt))).map(r => { const s = siStats(r); return { d: r.start, score: s.score, total: s.total, done: s.done, nein: s.nein, teil: s.teil }; });
  const msNew = data.measures.filter(m => inP(ts(m.created))), msOpen = data.measures.filter(m => m.status === 'offen');
  const inc = data.incidents.filter(x => inP(x.date)), cl = inc.filter(x => x.status === 'zu');
  const trs = data.trainings.filter(t => inP(t.date) || inP(ts(t.createdAt)) || !t.closedAt); let tn = 0, td = 0; trs.forEach(t => { const s = trStats(t); tn += s.total; td += s.done; });
  const fr = data.formRec.filter(r => inP(r.date) && !frmInTh(frmById(r.tpl)));
  return { from, to, people: ppl.length, eq: eqSnap(from, to), th: thSnap(from, to),
    hb: { kap: rel.filter(x => x.kind === 'kap').length, sop: rel.filter(x => x.kind === 'sop').length, over: rel.filter(x => reviewState(x) === 'over').length, drafts: docs.filter(x => x.draft || !x.v).length, changed: rel.filter(x => inP(ts(x.relAt)) && x.v > 1).length },
    reads: { pairs, done, pct: pairs ? Math.round(done * 100 / pairs) : 100 }, aud, si,
    ms: { neu: msNew.length, open: msOpen.length, over: msOpen.filter(msOver).length, eff: data.measures.filter(m => m.status === 'wirksam' && inP(ts(m.effAt))).length, pending: data.measures.filter(m => m.status === 'erledigt').length },
    inc: { n: inc.length, fehler: inc.filter(x => x.kind === 'fehler').length, beinahe: inc.filter(x => x.kind === 'beinahe').length, besch: inc.filter(x => x.kind === 'besch').length, amk: inc.filter(x => x.kind === 'amk').length, open: data.incidents.filter(incOpen).length, avg: cl.length ? Math.round(cl.reduce((s, x) => s + incAge(x), 0) / cl.length) : 0 },
    tr: { n: trs.length, pct: tn ? Math.round(td * 100 / tn) : 100, open: data.trainings.filter(t => !t.closedAt).length },
    fr: { n: fr.length, abw: fr.filter(r => frmFlags(r.fields, r.vals).length).length, tpl: data.formTpl.filter(t => !t.off && !frmInTh(t)).length } };
}
function mgmtSnapRows(s){
  const sc = s.si.length ? s.si.map(x => fmtDate(x.d) + ': Erfüllungsgrad ' + x.score + ' % (' + x.done + ' von ' + x.total + ' Fragen' + (x.nein ? ', ' + x.nein + ' × Nein' : '') + ')').join('; ') : 'keine Selbstinspektion im Zeitraum';
  return [
    ['Handbuch', s.hb.kap + ' Kapitel, ' + s.hb.sop + ' SOPs freigegeben · ' + s.hb.changed + ' überarbeitet · ' + s.hb.over + ' Überprüfung überfällig · ' + s.hb.drafts + ' Entwürfe'],
    ['Lesebestätigungen', s.reads.done + ' von ' + s.reads.pairs + ' (' + s.reads.pct + ' %) bei ' + s.people + ' Mitarbeitern'],
    ['Interne Audits', s.aud.length ? s.aud.map(a => a.t + ': ' + a.done + ' von ' + a.need + ' erledigt, ' + (a.abw ? a.abw + ' Abweichung(en)' : 'keine Abweichung')).join('; ') : 'kein Audit im Zeitraum abgeschlossen'],
    ['Selbstinspektion (§ 2a ApBetrO)', sc],
    ['Maßnahmen', s.ms.neu + ' neu angelegt · ' + s.ms.eff + ' als wirksam abgeschlossen · ' + s.ms.open + ' offen (' + s.ms.over + ' überfällig) · ' + s.ms.pending + ' warten auf Wirksamkeitsprüfung'],
    ['Fehler, Beinahe-Fehler, Beschwerden', s.inc.n + ' Meldungen (' + s.inc.fehler + ' Fehler, ' + s.inc.beinahe + ' Beinahe-Fehler, ' + s.inc.besch + ' Beschwerden, ' + s.inc.amk + ' Arzneimittelrisiko) · ' + s.inc.open + ' noch offen' + (s.inc.avg ? ' · Bearbeitung durchschnittlich ' + s.inc.avg + ' Tage' : '')],
    ['Schulungen', s.tr.n + ' Schulungen · Teilnahmequote ' + s.tr.pct + ' % · ' + s.tr.open + ' noch offen'],
    ...(s.fr && s.fr.n ? [['Anleitungen / Protokolle (früher)', s.fr.n + ' Einträge in ' + s.fr.tpl + ' Vorlagen · ' + s.fr.abw + ' mit Abweichung']] : []),
    ...thSnapRows(s.th), ...eqSnapRows(s.eq)
  ];
}

/* ---------- Reiter „🧭 Managementbewertung“ ---------- */
function renderMgmt(){
  const L = lead(), list = [...data.mgmt].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.createdAt || 0) - (a.createdAt || 0)), nd = mgmtNextDue(), dr = mgmtDraft();
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">🧭 Managementbewertung ${helpBtn('mgmt')}</h2>${!dr ? `<button class="btn gold" id="mgNew" onclick="mgmtNew()">➕ Neue Managementbewertung</button>` : ''}</div>
    <p class="muted" style="margin-bottom:8px">Einmal im Jahr bewertet die <b>Apothekenleitung</b>, ob das Qualitätsmanagement <b>funktioniert</b>: Das Programm trägt die Zahlen (Audits, Maßnahmen, Meldungen, Schulungen …) <b>automatisch zusammen</b> – Sie bewerten, setzen neue Ziele und halten Entscheidungen fest. Das Ergebnis ist ein <b>PDF-Bericht</b> zum Unterschreiben.</p>
    <div class="row small"><span>Stand: ${nd === '' ? '<b style="color:var(--red)">noch nie durchgeführt</b>' : nd < today() ? 'nächste fällig seit <b style="color:var(--red)">' + fmtDate(nd) + '</b>' : 'nächste fällig am <b>' + fmtDate(nd) + '</b>'}</span>
      ${L ? `<label class="nw">Rhythmus: <select id="mgFreq" data-nokeep="1" style="width:auto;font-size:14px;padding:6px 10px" onchange="setMgmtMonths(this.value)">${[[6, 'alle 6 Monate'], [12, 'jährlich'], [24, 'alle 2 Jahre']].map(([v, t]) => `<option value="${v}" ${mgmtMonths() === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}</div></div>
    ${list.length ? list.map(mgmtCardHtml).join('') : '<div class="card"><p class="empty">Noch keine Managementbewertung. Zum Starten oben auf „➕ Neue Managementbewertung“ klicken.</p></div>'}`;
}
function setMgmtMonths(v){ if (lead()) mutate(d => { d.settings.mgmtMonths = String(v); }).then(() => flash('✓ Gespeichert')); }
function mgmtCardHtml(m){
  const R = canRelease(), draft = m.status !== 'zu', ms = data.measures.filter(x => x.mgmt === m.id), prev = (m.prevGoals || []).length;
  return `<div class="card mg" id="mg_${esc(m.id)}"><div class="row"><div style="flex:1;min-width:240px"><b style="font-size:17px">Managementbewertung ${fmtDate(m.date)}</b> ${draft ? '<span class="badge draft">Entwurf</span>' : '<span class="badge green">abgeschlossen</span>'}
      <div class="meta" style="margin:4px 0 0"><span>Zeitraum: <b>${fmtDate(m.snap.from)} – ${fmtDate(m.snap.to)}</b></span>${m.people ? `<span>Teilnehmer: <b>${esc(m.people)}</b></span>` : ''}${m.closedAt ? `<span>abgeschlossen ${fmtTs(m.closedAt)}${m.closedBy ? ' von ' + esc(m.closedBy) : ''}</span>` : ''}</div></div>
    <div class="row">${draft ? `<button class="btn gold small" onclick="mgmtDlg(${jsq(m.id)})">✏️ Bearbeiten</button>` : ''}<button class="btn ghost small" onclick="mgmtPdf(${jsq(m.id)})">🖨️ Bericht (PDF)</button>${draft ? `<button class="btn ghost small" onclick="mgmtMeasure(${jsq(m.id)})">🛠️ Maßnahme</button>` : ''}
      ${draft && R ? `<button class="btn green small" onclick="mgmtCloseDlg(${jsq(m.id)})">✅ Abschließen</button>` : ''}${!draft && lead() ? `<button class="btn ghost small" onclick="mgmtReopen(${jsq(m.id)})">↩ Wieder öffnen</button>` : ''}${lead() && draft ? `<button class="btn danger small" title="Entwurf löschen" onclick="mgmtDel(${jsq(m.id)})">🗑️</button>` : ''}</div></div>
    <details style="margin-top:8px" ${draft ? 'open' : ''}><summary class="small"><b>Zahlen des Zeitraums</b></summary><table class="lst">${mgmtSnapRows(m.snap).map(([k, v]) => `<tr><td style="width:28%"><b>${esc(k)}</b></td><td>${esc(v)}</td></tr>`).join('')}</table></details>
    ${m.wirk ? `<div style="margin-top:8px"><b>Bewertung:</b> ${nl2br(m.wirk)}</div>` : ''}${m.entsch ? `<div style="margin-top:6px"><b>Entscheidungen:</b> ${nl2br(m.entsch)}</div>` : ''}
    ${prev ? `<div class="small" style="margin-top:6px"><b>Ziele des Vorzeitraums:</b> ${m.prevGoals.map(g => esc(g.t) + ' – ' + esc(MG_RES[g.res] || 'offen')).join(' · ')}</div>` : ''}${(m.goals || []).length ? `<div class="small" style="margin-top:4px"><b>Neue Qualitätsziele:</b> ${m.goals.map(esc).join(' · ')}</div>` : ''}
    ${ms.length ? `<div class="small" style="margin-top:6px"><b>Maßnahmen:</b> ${ms.map(x => `<a href="#" onclick="msShow(${jsq(x.id)});return false">${esc(x.title)}</a> (${esc(MS_ST[x.status] || '')})`).join(' · ')}</div>` : ''}</div>`;
}
function mgmtNew(){
  if (!canRelease() || mgmtDraft()) return;
  const last = mgmtLastClosed(), snap = mgmtSnap(), people = [S().owner, S().qmb].filter(Boolean).join(', ');
  mutate(d => { if (d.mgmt.some(m => m.status !== 'zu')) return false; d.mgmt.push({ id: uid('mg'), date: today(), people, status: 'entwurf', snap, snapAt: Date.now(), prevGoals: ((last && last.goals) || []).map(t => ({ t, res: '', note: '' })), goals: [], wirk: '', aend: '', res: '', entsch: '', createdAt: Date.now(), createdBy: whoAmI() }); logAdd(d, 'Managementbewertung begonnen'); })
    .then(() => { const m = mgmtDraft(); if (m && lastSaveOk) mgmtDlg(m.id); });
}
function mgmtDlg(id){
  const m = mgmtById(id); if (!m || !canEdit() || m.status === 'zu') return;
  dialog('🧭 Managementbewertung ' + fmtDate(m.date), `<div class="grid g2"><div><label>Datum der Bewertung *</label><input id="mgD" type="date" value="${esc(m.date)}" max="${today()}"></div><div><label>Teilnehmer</label><input id="mgP" maxlength="200" value="${esc(m.people || '')}" placeholder="z. B. Apothekenleitung, QM-Beauftragte/r"></div></div>
    <h3 style="margin:14px 0 4px">1. Zahlen des Zeitraums (${fmtDate(m.snap.from)} – ${fmtDate(m.snap.to)})</h3><table class="lst">${mgmtSnapRows(m.snap).map(([k, v]) => `<tr><td style="width:28%"><b>${esc(k)}</b></td><td class="small">${esc(v)}</td></tr>`).join('')}</table>
    <div class="row small" style="margin:4px 0"><span class="muted">Stand ${fmtTsT(m.snapAt)}</span><button class="btn ghost small" onclick="mgmtRefresh(${jsq(id)})">🔄 Zahlen aktualisieren</button></div>
    ${(m.prevGoals || []).length ? `<h3 style="margin:14px 0 4px">2. Ziele der letzten Bewertung – erreicht?</h3>${m.prevGoals.map((g, i) => `<div class="row" style="margin:4px 0;flex-wrap:nowrap"><span style="flex:1.2">${esc(g.t)}</span><select id="mgR_${i}" style="width:170px;flex:none"><option value="">– bitte wählen –</option>${Object.entries(MG_RES).map(([k, t]) => `<option value="${k}" ${g.res === k ? 'selected' : ''}>${t}</option>`).join('')}</select><input id="mgN_${i}" maxlength="200" value="${esc(g.note || '')}" placeholder="Bemerkung" style="flex:1"></div>`).join('')}` : ''}
    <h3 style="margin:14px 0 4px">${(m.prevGoals || []).length ? '3' : '2'}. Bewertung des QM-Systems *</h3><label class="small muted">Ist das QM-System geeignet, angemessen und wirksam? Was lief gut, was nicht? (Auffälligkeiten aus den Zahlen, Rückmeldungen von Kunden/Behörde/Team)</label><textarea id="mgW" rows="4" maxlength="3000">${esc(m.wirk || '')}</textarea>
    <label style="margin-top:8px">Änderungs- und Verbesserungsbedarf</label><textarea id="mgA" rows="3" maxlength="3000">${esc(m.aend || '')}</textarea>
    <label style="margin-top:8px">Bedarf an Personal, Ausstattung, Schulung (Ressourcen)</label><textarea id="mgRs" rows="2" maxlength="2000">${esc(m.res || '')}</textarea>
    <label style="margin-top:8px">Entscheidungen und Beschlüsse</label><textarea id="mgE" rows="3" maxlength="3000">${esc(m.entsch || '')}</textarea>
    <label style="margin-top:8px">Neue Qualitätsziele (ein Ziel je Zeile, messbar, z. B. „Alle Schulungen bis 30.06. abgeschlossen“)</label><textarea id="mgG" rows="3" maxlength="2000">${esc((m.goals || []).join('\n'))}</textarea>
    <p class="small muted" style="margin-bottom:0">Maßnahmen legen Sie nach dem Speichern über „🛠️ Maßnahme“ an. 🔒 Keine Patientendaten.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['💾 Speichern', 'gold', () => mgmtSave(id)]], true);
}
function mgmtCollect(m){
  const g = id => document.getElementById(id).value;
  return { date: g('mgD'), people: g('mgP').trim(), wirk: g('mgW').trim(), aend: g('mgA').trim(), res: g('mgRs').trim(), entsch: g('mgE').trim(), goals: g('mgG').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 20),
    prevGoals: (m.prevGoals || []).map((x, i) => ({ t: x.t, res: g('mgR_' + i), note: g('mgN_' + i).trim() })) };
}
function mgmtSave(id){
  const m = mgmtById(id); if (!m) return; const v = mgmtCollect(m);
  if (!v.date) return document.getElementById('mgD').focus(); if (v.date > today()) return flash('Das Datum liegt in der Zukunft');
  closeDlg(); mutate(d => { const y = d.mgmt.find(z => z.id === id); if (!y || y.status === 'zu') return false; Object.assign(y, v, { updatedAt: Date.now() }); logAdd(d, 'Managementbewertung gespeichert'); }).then(() => { if (lastSaveOk) flash('✓ Gespeichert'); });
}
function mgmtRefresh(id){
  const m = mgmtById(id); if (!m) return; const v = mgmtCollect(m), snap = mgmtSnap();
  mutate(d => { const y = d.mgmt.find(z => z.id === id); if (!y || y.status === 'zu') return false; Object.assign(y, v, { snap, snapAt: Date.now() }); }, true).then(() => { mgmtDlg(id); flash('✓ Zahlen aktualisiert'); });
}
function mgmtMeasure(id){
  const m = mgmtById(id); if (!m || !canEdit()) return;
  msDlg('', { src: 'mgmt', why: 'Managementbewertung ' + fmtDate(m.date), mgmt: id });
}
function mgmtCloseDlg(id){
  const m = mgmtById(id); if (!m || !canRelease()) return;
  if (!m.wirk) return alertBox('Bewertung fehlt', 'Bitte zuerst unter „✏️ Bearbeiten“ die <b>Bewertung des QM-Systems</b> eintragen.');
  const miss = (m.prevGoals || []).filter(g => !g.res).length;
  dialog('✅ Managementbewertung abschließen', `<p style="margin-top:0">Die Bewertung vom <b>${fmtDate(m.date)}</b> wird abgeschlossen. Die Zahlen werden als Nachweis <b>festgehalten</b>; danach ist sie nur noch lesbar (die Leitung kann sie wieder öffnen).</p>
    ${miss ? `<div class="hint small">Bei ${miss} Ziel(en) der letzten Bewertung fehlt noch, ob sie erreicht wurden.</div>` : ''}<p>Der nächste Termin ist dann am <b>${fmtDate(addMonths(m.date, mgmtMonths()))}</b>. Bitte danach den <b>Bericht als PDF</b> drucken und unterschreiben.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['✅ Abschließen', 'green', () => { closeDlg(); const by = whoAmI(); mutate(d => { const y = d.mgmt.find(z => z.id === id); if (!y || y.status === 'zu') return false; y.status = 'zu'; y.closedAt = Date.now(); y.closedBy = by; logAdd(d, 'Managementbewertung abgeschlossen: ' + fmtDate(y.date)); }); }]]);
}
function mgmtReopen(id){ if (!lead()) return; mutate(d => { const y = d.mgmt.find(z => z.id === id); if (!y || y.status !== 'zu' || d.mgmt.some(z => z.status !== 'zu')) return false; y.status = 'entwurf'; delete y.closedAt; delete y.closedBy; logAdd(d, 'Managementbewertung wieder geöffnet'); }); }
function mgmtDel(id){
  const m = mgmtById(id); if (!m || !lead() || m.status === 'zu') return;
  dialog('🗑️ Entwurf löschen?', '<p style="margin-top:0">Der Entwurf der Managementbewertung wird gelöscht. Verknüpfte Maßnahmen bleiben bestehen.</p>', [['Abbrechen', 'ghost', closeDlg], ['Löschen', 'danger', () => { closeDlg(); mutate(d => { d.mgmt = d.mgmt.filter(z => z.id !== id); logAdd(d, 'Managementbewertung (Entwurf) gelöscht'); }); }]]);
}
function mgmtPdf(id){
  const m = mgmtById(id); if (!m) return; const ms = data.measures.filter(x => x.mgmt === m.id);
  const body = `${S2_PCSS}<section class="doc first"><h1 class="dt">Managementbewertung ${fmtDate(m.date)}</h1>${metaTable([['Apotheke', apoName()], ['Datum', fmtDate(m.date)], ['Bewertungszeitraum', fmtDate(m.snap.from) + ' – ' + fmtDate(m.snap.to)], ['Teilnehmer', m.people || '–'], ['Status', m.status === 'zu' ? 'abgeschlossen am ' + fmtTs(m.closedAt) + (m.closedBy ? ' (' + m.closedBy + ')' : '') : 'Entwurf (Stand ' + fmtTsT(Date.now()) + ')']])}
    <div class="body"><h2>1. Eingangsgrößen (Zahlen des Zeitraums)</h2><table class="s2"><tbody>${mgmtSnapRows(m.snap).map(([k, v]) => `<tr><td style="width:28%"><b>${esc(k)}</b></td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>
    ${(m.prevGoals || []).length ? `<h2>2. Qualitätsziele der letzten Bewertung</h2><table class="s2"><thead><tr><th>Ziel</th><th>Ergebnis</th><th>Bemerkung</th></tr></thead><tbody>${m.prevGoals.map(g => `<tr><td>${esc(g.t)}</td><td>${esc(MG_RES[g.res] || 'nicht bewertet')}</td><td>${esc(g.note || '')}</td></tr>`).join('')}</tbody></table>` : ''}
    <h2>Bewertung des QM-Systems (Eignung, Angemessenheit, Wirksamkeit)</h2><p>${m.wirk ? nl2br(m.wirk) : '–'}</p><h2>Änderungs- und Verbesserungsbedarf</h2><p>${m.aend ? nl2br(m.aend) : '–'}</p><h2>Ressourcenbedarf</h2><p>${m.res ? nl2br(m.res) : '–'}</p><h2>Entscheidungen und Beschlüsse</h2><p>${m.entsch ? nl2br(m.entsch) : '–'}</p>
    <h2>Neue Qualitätsziele</h2>${(m.goals || []).length ? `<ol>${m.goals.map(g => `<li>${esc(g)}</li>`).join('')}</ol>` : '<p>–</p>'}
    <h2>Festgelegte Maßnahmen</h2>${ms.length ? `<table class="s2"><thead><tr><th>Maßnahme</th><th>Verantwortlich</th><th>Frist</th><th>Stand</th></tr></thead><tbody>${ms.map(x => `<tr><td>${esc(x.title)}</td><td>${esc(x.who || '')}</td><td>${fmtDate(x.due)}</td><td>${esc(MS_ST[x.status] || '')}</td></tr>`).join('')}</tbody></table>` : '<p>–</p>'}
    <div class="sigrow"><div>Datum, Unterschrift Apothekenleitung</div><div>Datum, Unterschrift QM-Beauftragte/r</div></div></div></section>`;
  pdfHint(() => doPrint(fileSafe('Managementbewertung ' + m.date), body));
}
/* Nachweis für das Amtsapotheker-Paket (nur abgeschlossene Bewertungen) */
function mgmtSection(){
  const l = data.mgmt.filter(m => m.status === 'zu').sort((a, b) => String(b.date).localeCompare(String(a.date)));
  let html = '';
  for (const m of l) html += '<h2>Managementbewertung ' + fmtDate(m.date) + '</h2><p>Zeitraum ' + fmtDate(m.snap.from) + ' – ' + fmtDate(m.snap.to) + (m.people ? ' · Teilnehmer: ' + esc(m.people) : '') + '</p>' + htmlTable(['Bereich', 'Zahlen'], mgmtSnapRows(m.snap))
    + (m.wirk ? '<h3>Bewertung</h3><p>' + esc(m.wirk) + '</p>' : '') + (m.entsch ? '<h3>Entscheidungen</h3><p>' + esc(m.entsch) + '</p>' : '') + ((m.goals || []).length ? '<h3>Neue Qualitätsziele</h3><ul>' + m.goals.map(g => '<li>' + esc(g) + '</li>').join('') + '</ul>' : '');
  return { title: 'Nachweis Managementbewertung', meta: [['Apotheke', apoName()], ['Stand', fmtTsT(Date.now())]], html };
}
Object.assign(HELP, {
  mgmt: ['Managementbewertung', `<p style="margin-top:0">Einmal im Jahr bewertet die Apothekenleitung, ob das QM-System <b>funktioniert</b> – das fordern QM-Normen und prüft gern die Behörde. Das Programm erledigt die Fleißarbeit.</p>
    <ol class="steps"><li>Reiter <b>🧭 Managementbewertung</b> → <b>➕ Neue Managementbewertung</b>. Die <b>Zahlen</b> (Audits, Selbstinspektion, Maßnahmen, Meldungen, Schulungen, Lesebestätigungen, Temperatur- und Hygienepläne) stehen automatisch da.</li>
    <li>Sie tragen ein: Teilnehmer, ob die <b>Ziele der letzten Bewertung</b> erreicht wurden, Ihre <b>Bewertung</b>, Verbesserungsbedarf, Ressourcen, Entscheidungen und <b>neue Qualitätsziele</b>.</li>
    <li>Folgt aus der Bewertung etwas zu tun, legen Sie mit <b>🛠️ Maßnahme</b> eine Maßnahme an (Frist, Verantwortlicher).</li>
    <li><b>✅ Abschließen</b> hält die Zahlen fest. Danach <b>🖨️ Bericht (PDF)</b> drucken und <b>unterschreiben</b>. Die nächste Bewertung wird rechtzeitig angezeigt (⏰ Fristen).</li></ol>
    <p class="small muted">Der Bericht ist auch im Paket für den Amtsapotheker enthalten.</p>`]
});
HELP_ORDER.splice(HELP_ORDER.indexOf('mass') + 1, 0, 'mgmt');
