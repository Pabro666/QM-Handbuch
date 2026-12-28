/* ============================================================
   🌡️ TEMPERATUR- & HYGIENEPLÄNE (seit 3.2)
   Baut auf Vorlagen und Einträgen (p12) auf: Ein Plan ist eine Vorlage in data.formTpl mit th:'temp'|'hyg', die Einträge liegen in data.formRec.
   Zusätzliche Felder der Vorlage: days:[0..6] (Wochentage, 0 = Sonntag), thSince (ab wann Lücken zählen),
   gaps:{JJJJ-MM-TT:{note,by,at}} (Grund einer Lücke; Schlüssel = erster Tag des Zeitraums).
   settings.thClosed:{JJJJ-MM-TT:Grund} = geschlossene Tage (Feiertag, Betriebsferien) – gelten für alle Pläne.
   Lücken werden nie automatisch gefüllt. Eintragen und Grund notieren: alle. Geschlossene Tage: canEdit(). Pläne anlegen/ändern: canRelease().
   Ausgeschaltet (settings.mods.th = 0): die Pläne ruhen, alle Daten bleiben erhalten.
   ============================================================ */
const TH_KIND = { temp: ['🌡️', 'Temperaturplan', 'Temperatur'], hyg: ['🧽', 'Hygieneplan', 'Hygiene'] };
const TH_WD = [[1, 'Mo'], [2, 'Di'], [3, 'Mi'], [4, 'Do'], [5, 'Fr'], [6, 'Sa'], [0, 'So']];
const TH_MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const TH_COL = ['#1f7a4d', '#2a78d6', '#a9812f'];   // geprüft: unterscheidbar auch bei Farbfehlsichtigkeit, Kontrast ≥ 3:1
/* allgemeine Beispiele ohne Gewähr – Sollbereiche und Aufgaben prüft die Apotheke selbst */
const TH_MT = [['Arzneimittel-Kühlschrank', 2, 8, 1, 0], ['Lagerraum / Offizin', 15, 25, 0, 0], ['Rezeptur', 15, 25, 0, 1], ['Tiefkühlschrank', -25, -15, 1, 0]];
const TH_MH = [
  ['Rezeptur – täglich', 'tag', ['Arbeitsflächen – reinigen und desinfizieren', 'Waage und Geräte – reinigen', 'Waschbecken und Armaturen – reinigen', 'Abfall – entsorgen', 'Seife, Desinfektionsmittel, Handtücher – auffüllen']],
  ['Rezeptur – wöchentlich', 'woche', ['Schränke und Regale außen – abwischen', 'Fußboden – gründlich reinigen', 'Türgriffe und Schalter – desinfizieren', 'Kittel – wechseln']],
  ['Offizin – täglich', 'tag', ['Handverkaufstische – reinigen', 'Kartenterminals und Kontaktflächen – desinfizieren', 'Fußboden – reinigen']],
  ['Kühlschrank und Lager – monatlich', 'monat', ['Kühlschrank innen – auswischen', 'Türdichtung – prüfen und reinigen', 'Lagerregale – entstauben']]
];
let thCur = '', thRef = '', thSpan = 0, thN = null, thCh = {}, thArch = false;

/* ---------- Grundlagen ---------- */
function frmInTh(t){ return !!(t && t.th); }     // Plan (im Unterschied zu einer früheren Anleitung)
function thPlans(off){ return frmList(off).filter(t => t.th).sort((a, b) => (a.th === b.th ? 0 : a.th === 'temp' ? -1 : 1)); }
function thD(iso, n){ const [y, m, d] = iso.split('-').map(Number); return isoDate(new Date(y, m - 1, d + n)); }
function thDow(iso){ const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).getDay(); }
function thMonday(iso){ return thD(iso, -((thDow(iso) + 6) % 7)); }
function thKW(iso){ const th = thD(thMonday(iso), 3), y = +th.slice(0, 4), [, m, d] = th.split('-').map(Number); return Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000 / 7) + 1; }
function thClosed(){ const c = S().thClosed; return c && typeof c === 'object' ? c : {}; }
/* Gesetzliche Feiertage in NRW (seit 3.4), berechnet, nicht gespeichert; settings.thHol = 0 schaltet sie ab */
const TH_HOL = {};
function thHolOf(y){
  if (TH_HOL[y]) return TH_HOL[y];
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), z = h + l - 7 * m + 114;
  const o = y + '-' + pad(Math.floor(z / 31)) + '-' + pad(z % 31 + 1);   // Ostersonntag
  return TH_HOL[y] = { [y + '-01-01']: 'Neujahr', [thD(o, -2)]: 'Karfreitag', [thD(o, 1)]: 'Ostermontag', [y + '-05-01']: 'Tag der Arbeit', [thD(o, 39)]: 'Christi Himmelfahrt', [thD(o, 50)]: 'Pfingstmontag', [thD(o, 60)]: 'Fronleichnam', [y + '-10-03']: 'Tag der Deutschen Einheit', [y + '-11-01']: 'Allerheiligen', [y + '-12-25']: '1. Weihnachtstag', [y + '-12-26']: '2. Weihnachtstag' };
}
function thHolOn(){ return S().thHol !== 0; }
function thHol(iso){ return thHolOn() ? thHolOf(+iso.slice(0, 4))[iso] || '' : ''; }
function thShut(iso){ return iso in thClosed() || !!thHol(iso); }
function thShutWhy(iso){ return thClosed()[iso] || thHol(iso); }
function thHolSet(on){ if (!canEdit()) return; mutate(d => { d.settings.thHol = on ? 1 : 0; logAdd(d, 'Feiertage NRW bei Temperatur & Hygiene: ' + (on ? 'gelten als geschlossen' : 'ausgeschaltet')); }).then(() => { if (lastSaveOk) flash('✓ Gespeichert'); }); }
function thHolHtml(){
  const y = +today().slice(0, 4), l = yy => Object.entries(thHolOf(yy)).sort().map(([k, n]) => `<tr><td class="nw">${fmtDate(k)}</td><td>${esc(n)}</td></tr>`).join('');
  return `<label class="chk"><input type="checkbox" id="thHol" ${thHolOn() ? 'checked' : ''} onchange="thHolSet(this.checked)"> <span><b>Feiertage in NRW gelten automatisch als geschlossen</b><br><span class="small muted">Sie zählen dann nicht als Lücke. Eintragen können Sie trotzdem, z. B. im Notdienst. Heiligabend und Silvester sind keine Feiertage.</span></span></label><details style="margin:6px 0 12px"><summary class="small">Feiertage ${y} und ${y + 1} ansehen</summary><table class="lst"><tbody>${l(y)}${l(y + 1)}</tbody></table></details>`;
}
function thDays(t){ return Array.isArray(t.days) && t.days.length ? t.days : [1, 2, 3, 4, 5, 6]; }
function thDaysTxt(t){ const d = thDays(t); return d.length === 7 ? 'jeden Tag' : TH_WD.filter(x => d.includes(x[0])).map(x => x[1]).join(', '); }
function thOpenDay(t, iso){ return thDays(t).includes(thDow(iso)) && !thShut(iso); }
function thSince(t){ return t.thSince || isoDate(new Date(t.createdAt || Date.now())); }
/* Wird in diesem Zeitraum ein Eintrag erwartet? */
function thExpect(t, from, to){
  if (!t.freq || to < thSince(t)) return false;
  for (let x = from; x <= to; x = thD(x, 1)) if (thOpenDay(t, x)) return true;
  return false;
}
function thBadF(r){ return new Set(frmFlags(r.fields, r.vals).map(x => x.f.id)); }
/* Spalten (Tage, Wochen oder Monate), deren erster Tag zwischen a und b liegt */
function thCols(t, a, b){
  const td = today(), by = {}, out = []; frmRecs(t.id).forEach(r => (by[r.date] = by[r.date] || []).push(r));
  let x = t.freq === 'woche' ? (thMonday(a) < a ? thD(thMonday(a), 7) : a) : t.freq === 'monat' ? (a.slice(8) === '01' ? a : addMonths(a.slice(0, 8) + '01', 1)) : a;
  while (x <= b) {
    const to = t.freq === 'woche' ? thD(x, 6) : t.freq === 'monat' ? thD(addMonths(x, 1), -1) : x, recs = [];
    for (let d = x; d <= to; d = thD(d, 1)) if (by[d]) recs.push(...by[d].sort((p, q) => (p.createdAt || 0) - (q.createdAt || 0)));
    const exp = thExpect(t, x, to), g = t.gaps && t.gaps[x];
    let st;
    if (recs.length) { const checks = [...new Set(recs.flatMap(r => r.fields.filter(f => f.t === 'check').map(f => f.id)))]; st = recs.some(r => frmFlags(r.fields, r.vals).length) ? 'bad' : t.th === 'hyg' && checks.some(id => !recs.some(r => r.vals[id])) ? 'part' : 'ok'; }
    else st = x > td ? 'future' : !exp ? (to < thSince(t) ? 'pre' : 'closed') : to >= td ? 'due' : g ? 'why' : 'gap';
    out.push({ from: x, to, recs, exp, st, why: g || null, lab: t.freq === 'woche' ? 'KW ' + thKW(x) : t.freq === 'monat' ? TH_MON[+x.slice(5, 7) - 1].slice(0, 3) : String(+x.slice(8)), sub: t.freq === 'woche' ? x.slice(8) + '.' + x.slice(5, 7) + '.' : t.freq === 'monat' ? x.slice(0, 4) : TH_WD.find(w => w[0] === thDow(x))[1] });
    x = thD(to, 1);
  }
  return out;
}
const TH_ST = { ok: 'erledigt', bad: 'Abweichung', part: 'teilweise erledigt', gap: 'Lücke – kein Eintrag', why: 'Lücke mit Begründung', due: 'jetzt fällig', closed: 'kein Eintrag nötig', pre: 'vor Beginn des Plans', future: '' };
const TH_SY = { ok: '✓', bad: '⚠', part: '½', gap: '!', why: '✎', due: '…', closed: '', pre: '', future: '' };
function thPer(t, ref){   // Zeitraum der Ansicht: Tagesplan = Monat, Wochenplan = Quartal, Monatsplan = Jahr
  const y = +ref.slice(0, 4), m = +ref.slice(5, 7);
  if (t.freq === 'woche') { const q = Math.floor((m - 1) / 3), a = y + '-' + pad(q * 3 + 1) + '-01'; return { a, b: thD(addMonths(a, 3), -1), n: 3, t: (q + 1) + '. Quartal ' + y }; }
  if (t.freq === 'monat') return { a: y + '-01-01', b: y + '-12-31', n: 12, t: 'Jahr ' + y };
  const a = y + '-' + pad(m) + '-01'; return { a, b: thD(addMonths(a, 1), -1), n: 1, t: TH_MON[m - 1] + ' ' + y };
}
function thStats(t, cols){
  const e = cols.filter(c => c.exp && !['due', 'future'].includes(c.st)), rs = cols.flatMap(c => c.recs), first = t.fields.find(f => f.t === 'num');
  const v = t.th === 'temp' && first ? rs.flatMap(r => r.fields.filter(f => f.t === 'num' && (f.unit || '') === (first.unit || '') && frmIsNum(r.vals[f.id])).map(f => +r.vals[f.id])) : [];
  return { need: e.length, done: e.filter(c => c.recs.length).length, gaps: e.filter(c => c.st === 'gap').length, why: e.filter(c => c.st === 'why').length, bad: rs.filter(r => frmFlags(r.fields, r.vals).length).length, part: cols.filter(c => c.st === 'part').length, n: rs.length,
    min: v.length ? Math.min(...v) : null, max: v.length ? Math.max(...v) : null, unit: first ? first.unit || '' : '' };
}
function thPct(s){ return s.need ? Math.floor(s.done * 100 / s.need) + ' %' : '–'; }
/* offene Lücken der letzten Zeit (für Fristen und Startseite) */
function thGaps(t){ return thCols(t, thD(today(), t.freq === 'monat' ? -62 : -30), today()).filter(c => c.st === 'gap'); }

/* ---------- Aufbereiten geladener Daten (aus normData) ---------- */
function thNorm(d){
  const iso = v => /^\d{4}-\d{2}-\d{2}$/.test(v), obj = v => v && typeof v === 'object' && !Array.isArray(v);
  d.formTpl.forEach(t => {
    if (t.th && !TH_KIND[t.th]) delete t.th; if (!t.th) return;
    t.days = Array.isArray(t.days) ? [...new Set(t.days.filter(n => Number.isInteger(n) && n >= 0 && n <= 6))] : []; if (!t.days.length) t.days = [1, 2, 3, 4, 5, 6];
    if (!FRM_FREQ[t.freq]) t.freq = ''; if (!iso(t.thSince)) t.thSince = isoDate(new Date(t.createdAt || Date.now()));
    const g = {}; if (obj(t.gaps)) for (const [k, v] of Object.entries(t.gaps)) if (iso(k) && obj(v)) g[k] = { note: String(v.note || ''), by: String(v.by || ''), at: +v.at || 0 }; t.gaps = g;
  });
  if (d.settings.thClosed !== undefined) { const c = {}; if (obj(d.settings.thClosed)) for (const [k, v] of Object.entries(d.settings.thClosed)) if (iso(k)) c[k] = String(v || ''); d.settings.thClosed = c; }
  if (d.settings.thHol !== undefined) d.settings.thHol = d.settings.thHol ? 1 : 0;
}

/* ---------- Reiter ---------- */
function thOpen(id){ thCur = id; thRef = today(); thSpan = 0; view = 'th'; render(); window.scrollTo(0, 0); }
function thBadge(t){
  if (t.off) return '<span class="badge grey">archiviert</span>';
  const d = frmDue(t), g = thGaps(t).length;
  return (d === 'due' ? `<span class="badge draft">${esc(frmDueTxt(t).replace('ausgefüllt', 'eingetragen'))}</span>` : d === 'ok' ? '<span class="badge green">✓ aktuell</span>' : t.freq ? '<span class="badge grey">heute kein Eintrag nötig</span>' : '') + (g ? ` <span class="badge red">${g} Lücke${g === 1 ? '' : 'n'} in letzter Zeit</span>` : '');
}
function thClick(t, c){
  if (c.recs.length === 1) return `frmRecDlg(${jsq(c.recs[0].id)})`;
  if (c.recs.length) return `thDayDlg(${jsq(t.id)},${jsq(c.from)})`;
  if (t.off) return ''; if (c.st === 'due') return `frmFill(${jsq(t.id)})`;
  return ['gap', 'why'].includes(c.st) ? `thGapDlg(${jsq(t.id)},${jsq(c.from)})` : '';
}
function thTip(t, c){ return (c.from === c.to ? fmtDate(c.from) : fmtDate(c.from) + ' – ' + fmtDate(c.to)) + (TH_ST[c.st] ? ': ' + (c.st === 'closed' && c.from === c.to && thShutWhy(c.from) ? 'geschlossen (' + thShutWhy(c.from) + ')' : TH_ST[c.st]) : '') + (c.why ? ' (' + c.why.note + ')' : '') + (c.recs.length ? ' – ' + c.recs.map(r => r.by).join(', ') : ''); }
function thCell(t, c, txt){ const k = thClick(t, c); return `<button class="thc ${c.st}" ${k ? `onclick="${k}"` : 'disabled'} title="${esc(thTip(t, c))}" aria-label="${esc(thTip(t, c))}">${txt != null ? txt : TH_SY[c.st]}</button>`; }
function thLegend(){ return `<div class="small muted thleg">${['ok', 'part', 'bad', 'gap', 'why', 'due', 'closed'].map(k => `<span><i class="thc ${k}">${TH_SY[k]}</i> ${TH_ST[k]}</span>`).join('')}</div>`; }
function renderTh(){
  const t = thCur ? frmById(thCur) : null; if (thCur && (!t || !t.th || (t.off && !canRelease()))) thCur = '';
  if (thCur) return renderThDetail(t);
  const R = canRelease(), ps = thPlans(false), ar = R ? thPlans(true) : [];
  const card = x => { const back = x.freq === 'woche' ? 55 : x.freq === 'monat' ? 240 : 13, cs = thCols(x, thD(today(), -back), today());
    return `<div class="card frm ${frmDue(x) === 'due' ? 'thdue' : ''}" id="th_${esc(x.id)}"><div class="row"><div style="flex:1;min-width:240px;cursor:pointer" onclick="thOpen(${jsq(x.id)})"><b style="font-size:17px">${x.no ? `<span style="color:var(--gold)">${esc(x.no)}</span> ` : ''}${esc(x.title)}</b> ${thBadge(x)}
      <div class="small muted">${esc(FRM_FREQ[x.freq] || '')}${x.freq === 'tag' ? ' (' + esc(thDaysTxt(x)) + ')' : ''}${x.th === 'temp' ? x.fields.filter(f => f.t === 'num' && frmRange(f)).slice(0, 1).map(f => ' · ' + esc(frmRange(f))).join('') : ' · ' + x.fields.filter(f => f.t === 'check').length + ' Aufgaben'}</div></div>
      <div class="row"><button class="btn gold" onclick="frmFill(${jsq(x.id)})">✏️ Eintragen</button><button class="btn ghost small" onclick="thOpen(${jsq(x.id)})">📊 Übersicht ›</button></div></div>
      <div class="thstrip"><span class="small muted">${{ woche: 'Letzte Wochen', monat: 'Letzte Monate' }[x.freq] || 'Letzte 14 Tage'}:</span>${cs.map(c => `<span class="thsc">${thCell(x, c)}<small>${esc(x.freq === 'tag' || !x.freq ? c.sub : c.lab)}</small></span>`).join('')}</div></div>`; };
  app().innerHTML = `<div class="card"><div class="row"><h2 style="margin:0;flex:1">🌡️ Temperatur &amp; Hygiene ${helpBtn('th')}</h2>${ps.length ? '<button class="btn ghost small" onclick="thReportDlg()">📄 Monatsbericht (PDF)</button>' : ''}${canEdit() ? '<button class="btn ghost small" onclick="thClosedDlg()">🚪 Geschlossene Tage</button>' : ''}
      ${R ? `<button class="btn gold" onclick="thNewDlg('temp')">➕ Temperaturplan</button><button class="btn gold" onclick="thNewDlg('hyg')">➕ Hygieneplan</button>` : ''}</div>
    <p class="small muted" style="margin-bottom:0">Hier tragen alle ein, was regelmäßig <b>gemessen oder gereinigt</b> wird. Das Programm zeigt sofort, wo ein Eintrag fehlt. Die Werte werden <b>von Hand</b> eingetragen.</p>${ps.length ? thLegend() : ''}</div>
    ${['temp', 'hyg'].map(k => { const l = ps.filter(x => x.th === k); return l.length ? `<h3 style="margin:14px 0 8px">${TH_KIND[k][0]} ${TH_KIND[k][2]}</h3>${l.map(card).join('')}` : ''; }).join('')}
    ${!ps.length ? `<div class="card"><p class="empty">Noch keine Pläne.${R ? ' Klicken Sie oben auf „➕ Temperaturplan“ oder „➕ Hygieneplan“.' : ' Neue Pläne legt die Leitung an.'}</p></div>` : ''}
    ${R && thOld().length ? `<div class="card"><p class="small" style="margin:0">💡 Es gibt noch <b>${thOld().length} frühere Anleitung${thOld().length === 1 ? '' : 'en'}</b> aus dem entfernten Reiter „Anleitungen“. <button class="btn ghost small" onclick="setSec='al';setView('settings');setTimeout(()=>document.getElementById('thOld')?.scrollIntoView(),60)">Ansehen oder übernehmen →</button></p></div>` : ''}
    ${ar.length ? `<div class="card"><details id="thArchD"><summary><b>🗄️ Archivierte Pläne (${ar.length})</b></summary>${ar.map(x => `<div class="dfrow"><div style="flex:1">${esc((x.no ? x.no + ' ' : '') + x.title)}</div><button class="btn ghost small" onclick="thOpen(${jsq(x.id)})">Öffnen ›</button></div>`).join('')}</details></div>` : ''}`;
}
/* Wert einer Zeile in einer Spalte (mehrere Einträge am selben Tag werden zusammengefasst) */
function thVal(f, c){
  const rs = c.recs.filter(r => r.fields.some(x => x.id === f.id)); if (!rs.length) return { v: '', bad: false };
  const bad = rs.find(r => thBadF(r).has(f.id)), r = bad || rs[rs.length - 1], fo = r.fields.find(x => x.id === f.id), v = r.vals[f.id];
  if (f.t === 'check') return { v: rs.some(z => z.vals[f.id]) ? '✓' : '–', bad: false };
  if (f.t === 'yn') return { v: v === 'ja' ? '✓' : v === 'nein' ? 'Nein' : v === 'na' ? 'entf.' : '', bad: !!bad };
  if (f.t === 'num') return { v: v === '' || v == null ? '' : frmNum(v), bad: !!bad, n: rs.length };
  const x = frmValTxt(fo, v); return { v: x, bad: false, txt: 1 };
}
function thRows(t, cols){   // aktuelle Felder + frühere Felder, zu denen es im Zeitraum Werte gibt
  const out = t.fields.filter(f => f.t !== 'area'), ids = new Set(t.fields.map(f => f.id));
  cols.forEach(c => c.recs.forEach(r => r.fields.forEach(f => { if (!ids.has(f.id) && !['area', 'head'].includes(f.t)) { ids.add(f.id); out.push({ ...f, label: f.label + ' (früher)' }); } })));
  return out;
}
function thGrid(t, cols, print){
  const short = s => s.length > 9 ? s.slice(0, 8) + '…' : s;
  return `<table class="${print ? 's2 thp' : 'thg'}"><thead><tr><th class="l"></th>${cols.map(c => `<th class="${c.st === 'closed' ? 'c' : ''}">${esc(c.lab)}<br><small>${esc(c.sub)}</small></th>`).join('')}</tr></thead><tbody>
    <tr><td class="l"><b>Stand</b></td>${cols.map(c => print ? `<td class="${c.st}">${TH_SY[c.st]}</td>` : `<td>${thCell(t, c)}</td>`).join('')}</tr>
    ${thRows(t, cols).map(f => f.t === 'head' ? `<tr><td class="l h" colspan="${cols.length + 1}"><b>${esc(f.label)}</b></td></tr>` : `<tr><td class="l">${esc(f.label)}${f.unit ? ' (' + esc(f.unit) + ')' : ''}${frmRange(f) ? `<br><small>${esc(frmRange(f))}</small>` : ''}</td>${cols.map(c => { const v = thVal(f, c); return `<td class="${v.bad ? 'x' : c.st === 'closed' || c.st === 'pre' ? 'c' : ''}" ${v.txt ? `title="${esc(v.v)}"` : ''}>${esc(v.txt ? short(v.v) : v.v)}${v.n > 1 ? `<sup title="${v.n} Einträge">${v.n}×</sup>` : ''}</td>`; }).join('')}</tr>`).join('')}
    <tr><td class="l">Eingetragen von</td>${cols.map(c => `<td class="w">${esc([...new Set(c.recs.map(r => { const p = data.people.find(z => z.name === r.by); return p && p.short ? p.short : String(r.by || '').split(/\s+/).map(w => w[0] || '').join(''); }))].join(', '))}</td>`).join('')}</tr></tbody></table>`;
}
function thTiles(t, s){
  const tl = (v, l, c) => `<div class="thtile ${c || ''}"><b>${v}</b><span>${l}</span></div>`;
  return `<div class="thtiles">${tl(s.done + ' von ' + s.need, 'erfasst (' + thPct(s) + ')')}${tl((s.gaps ? '⚠ ' : '') + (s.gaps + s.why), 'Lücken' + (s.why ? ' (' + s.why + ' begründet)' : ''), s.gaps ? 'bad' : '')}${tl((s.bad ? '⚠ ' : '') + s.bad, 'Einträge mit Abweichung', s.bad ? 'bad' : '')}${t.th === 'temp' ? (s.min != null ? tl(frmNum(s.min) + ' bis ' + frmNum(s.max) + ' ' + esc(s.unit), 'kleinster und größter Wert') : '') : tl(s.part, 'nur teilweise erledigt')}</div>`;
}
function renderThDetail(t){
  const R = canRelease(), p = thPer(t, thRef = thRef || today()), cols = thCols(t, p.a, p.b), s = thStats(t, cols), open = t.counter ? cols.flatMap(c => c.recs).filter(r => !r.counter) : [];
  const span = thSpan || (t.freq === 'woche' ? 3 : t.freq === 'monat' ? 12 : 1), ca = addMonths(addMonths(p.a, p.n), -span) < p.a ? addMonths(addMonths(p.a, p.n), -span) : p.a;
  app().innerHTML = `<div class="card"><div class="row"><button class="btn ghost small" onclick="thOpen('')">‹ Alle Pläne</button><span style="flex:1"></span>${!t.off ? `<button class="btn gold" onclick="frmFill(${jsq(t.id)})">✏️ Eintragen</button>` : ''}</div>
      <h2 style="margin:14px 0 6px">${TH_KIND[t.th][0]} ${t.no ? esc(t.no) + ' ' : ''}${esc(t.title)} ${thBadge(t)}</h2>${t.descr ? `<p class="small" style="margin:0 0 8px">${nl2br(t.descr)}</p>` : ''}
      <div class="row"><button class="btn ghost small" title="früher" aria-label="früherer Zeitraum" onclick="thRef=${jsq(addMonths(p.a, -p.n))};render()">‹</button><b style="min-width:150px;text-align:center">${p.t}</b><button class="btn ghost small" title="später" aria-label="späterer Zeitraum" ${p.b >= today() ? 'disabled' : ''} onclick="thRef=${jsq(addMonths(p.a, p.n))};render()">›</button>
        <span style="flex:1"></span><button class="btn ghost small" onclick="thPdf([${jsq(t.id)}],${jsq(p.a)})">📄 Bericht als PDF</button><button class="btn ghost small" onclick="frmBlankPdf(${jsq(t.id)},true)">🖨️ Leeres Blatt (Papier)</button>${canEdit() && open.length ? `<button class="btn green small" onclick="frmCounterAll(${jsq(t.id)},${esc(JSON.stringify(open.map(r => r.id)))})">✍️ ${open.length} gegenzeichnen</button>` : ''}</div>
      ${thDevHtml(t)}${thTiles(t, s)}</div>
    <div class="card"><h2>🗓️ Übersicht ${p.t}</h2><div style="overflow:auto">${thGrid(t, cols)}</div>${thLegend()}<p class="small muted" style="margin-bottom:0">Klicken Sie in der Zeile „Stand“ auf ein Feld, um den Eintrag anzusehen oder eine Lücke zu klären.</p></div>
    ${t.th === 'temp' ? `<div class="card"><div class="row"><h2 style="margin:0;flex:1">📈 Verlauf</h2><label class="nw small">Zeitraum: <select id="thSpanS" data-nokeep="1" style="width:auto;font-size:14px;padding:6px 10px" onchange="thSpan=+this.value;render()">${[[1, '1 Monat'], [3, '3 Monate'], [12, '12 Monate']].filter(o => o[0] >= p.n).map(o => `<option value="${o[0]}" ${span === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label></div>${thChart(t, ca, p.b)}</div>` : ''}
    ${R ? `<div class="row"><button class="btn ghost small" onclick="frmTplDlg(${jsq(t.id)})">⚙️ Plan ändern</button><button class="btn ghost small" onclick="frmArchive(${jsq(t.id)},${!t.off})">${t.off ? '↩ Wiederherstellen' : '🗄️ Archivieren'}</button>${lead() && !frmRecs(t.id).length ? `<button class="btn danger small" onclick="frmTplDel(${jsq(t.id)})">🗑️ Löschen</button>` : ''}</div>` : ''}`;
}

/* Verbindung zum Gerät (devices[].plan = Plan-ID): Wartung dort, Messwerte hier */
function thDevHtml(t){
  if (t.th !== 'temp' || !modOn('dev')) return ''; const l = data.devices.filter(x => x.plan === t.id && !x.off), free = data.devices.some(x => !x.off && x.plan !== t.id);
  if (!l.length && !(canEdit() && free)) return '';
  return `<div class="row" id="thDev" style="margin-top:12px">${l.map(x => `<button class="btn ghost small" onclick="devOpen(${jsq(x.id)})">🔧 Gerät: ${esc(devName(x))}</button>${devState(x) === 'ok' ? '' : devBadge(x)}`).join('')}${canEdit() && free ? `<button class="btn ghost small" onclick="thDevDlg(${jsq(t.id)})">🔗 ${l.length ? 'Weiteres Gerät' : 'Mit einem Gerät'} verbinden</button>` : ''}</div>`;
}
function thDevDlg(tid){
  const t = frmById(tid); if (!t || !canEdit()) return;
  dialog('🔗 Gerät verbinden', `<p style="margin-top:0">Welches Gerät gehört zu „${esc(t.title)}“? Wartung und Prüfungen bleiben unter 🔧 Geräte, die Messwerte hier.</p><select id="tvG"><option value="">– bitte wählen –</option>${data.devices.filter(x => !x.off && x.plan !== tid).sort(eqSort).map(x => `<option value="${esc(x.id)}">${esc(devName(x))}${x.loc ? ' (' + esc(x.loc) + ')' : ''}</option>`).join('')}</select><p class="small muted">Die Verbindung lösen Sie beim Gerät unter „✏️ Bearbeiten“.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['Verbinden', 'gold', () => { const id = document.getElementById('tvG').value; if (!id) return flash('Bitte ein Gerät wählen'); closeDlg(); mutate(d => { const x = d.devices.find(z => z.id === id); if (!x) return false; x.plan = tid; logAdd(d, 'Gerät mit Temperaturplan verbunden: ' + devName(x)); }).then(() => { if (lastSaveOk) flash('✓ Verbunden'); }); }]]);
}

/* ---------- Kurve (Felder mit gleicher Einheit und gleichem Sollbereich zusammen, höchstens 3 je Bild) ---------- */
function thTicks(lo, hi){ const raw = (hi - lo) / 5, p = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 5, 10].map(k => k * p).find(k => k >= raw), out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) out.push(Math.round(v * 1000) / 1000); return out; }
function thChart(t, a, b, print){
  const recs = frmRecs(t.id).filter(r => r.date >= a && r.date <= b).sort((x, y) => x.date.localeCompare(y.date) || (x.createdAt || 0) - (y.createdAt || 0)), gr = {};
  t.fields.filter(f => f.t === 'num').forEach(f => { const k = [f.unit, f.min, f.max].join('|'); (gr[k] = gr[k] || []).push(f); });
  const sets = Object.values(gr).flatMap(l => Array.from({ length: Math.ceil(l.length / 3) }, (_, i) => l.slice(i * 3, i * 3 + 3)));
  const miss = thCols(t, a, b).filter(c => c.st === 'gap' || c.st === 'why').map(c => c.from), nd = Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000) || 1;
  const html = sets.map((fs, gi) => {
    const W = 1100, H = 250, L = 46, Rr = 14, T = 12, B = 26, dx = iso => Math.round((new Date(iso + 'T12:00') - new Date(a + 'T12:00')) / 86400000);
    const X = iso => L + dx(iso) / nd * (W - L - Rr), pts = fs.map(f => recs.filter(r => frmIsNum(r.vals[f.id])).map(r => ({ d: r.date, v: +r.vals[f.id], bad: thBadF(r).has(f.id), by: r.by }))), all = pts.flat();
    if (!all.length) return ''; const f0 = fs[0], mn = f0.min === '' || f0.min == null ? null : +f0.min, mx = f0.max === '' || f0.max == null ? null : +f0.max;
    const vs = [...all.map(q => q.v), ...[mn, mx].filter(v => v != null)]; let lo = Math.min(...vs), hi = Math.max(...vs); const pd = (hi - lo || 2) * .12; lo -= pd; hi += pd;
    const Y = v => T + (hi - v) / (hi - lo) * (H - T - B), id = 'thc' + gi, unit = esc(f0.unit || '');
    if (!print) thCh[id] = { X: {}, rows: {}, n: fs.map(f => f.label), unit: f0.unit || '' };
    const lines = pts.map((ps, i) => { let d = '', pv = null; ps.forEach(q => { const cut = pv && miss.some(m => m > pv.d && m < q.d); d += (pv && !cut ? 'L' : 'M') + X(q.d).toFixed(1) + ' ' + Y(q.v).toFixed(1); pv = q; if (!print) { const c = thCh[id]; c.X[q.d] = X(q.d); (c.rows[q.d] = c.rows[q.d] || []).push([i, q.v, q.bad]); } }); return `<path d="${d}" fill="none" stroke="${TH_COL[i]}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`; }).join('');
    const dots = pts.map((ps, i) => ps.length > 45 ? '' : ps.filter(q => !q.bad).map(q => `<circle cx="${X(q.d).toFixed(1)}" cy="${Y(q.v).toFixed(1)}" r="4" fill="${TH_COL[i]}" stroke="#fff" stroke-width="1.5"/>`).join('')).join('');
    const bad = all.filter(q => q.bad); let lx = -99;
    const reds = bad.map(q => { const x = X(q.d), y = Y(q.v), up = mx != null && q.v > mx, lb = x - lx > 34; if (lb) lx = x; return `<path d="M${(x - 6).toFixed(1)} ${y.toFixed(1)}l6 -6l6 6l-6 6z" fill="#b42318" stroke="#fff" stroke-width="1.5"/>${lb ? `<text x="${Math.min(Math.max(x, L + 14), W - 22).toFixed(1)}" y="${(up ? (y - 10 < 12 ? y + 20 : y - 10) : (y + 20 > H - B ? y - 10 : y + 20)).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="700" fill="#1d2433">${frmNum(q.v)}</text>` : ''}`; }).join('');
    const mon = nd > 45, xt = []; if (mon) { for (let m = a.slice(0, 8) + '01'; m <= b; m = addMonths(m, 1)) if (m >= a) xt.push([m, TH_MON[+m.slice(5, 7) - 1].slice(0, 3) + (m.slice(5, 7) === '01' || m === a ? ' ' + m.slice(2, 4) : '')]); } else for (let m = a; m <= b; m = thD(m, 1)) { const n = +m.slice(8); if (n === 1 || n % 5 === 0) xt.push([m, n + '.' + (+m.slice(5, 7)) + '.']); }
    const bt = mx != null ? Math.max(Y(mx), T) : T, bb = mn != null ? Math.min(Y(mn), H - B) : H - B;
    return `<div class="thchart"><div class="small thcl"><b>${fs.length > 1 ? unit || 'Werte' : esc(f0.label) + (unit ? ' (' + unit + ')' : '')}</b>${fs.length > 1 ? fs.map((f, i) => `<span><svg width="18" height="10" aria-hidden="true"><path d="M0 5H18" stroke="${TH_COL[i]}" stroke-width="2"/><circle cx="9" cy="5" r="4" fill="${TH_COL[i]}"/></svg> ${esc(f.label)}</span>`).join('') : ''}${bad.length ? '<span><svg width="14" height="14" aria-hidden="true"><path d="M1 7l6 -6l6 6l-6 6z" fill="#b42318"/></svg> außerhalb des Sollbereichs</span>' : ''}${frmRange(f0) ? `<span><svg width="16" height="12" aria-hidden="true"><rect width="16" height="12" fill="#dcefe3"/></svg> ${esc(frmRange(f0))}</span>` : ''}</div>
      <div style="position:relative"><svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block" role="img" aria-label="Verlauf ${esc(fs.map(f => f.label).join(', '))}" ${print ? '' : `onpointermove="thHover(event,'${id}')" onpointerleave="thHoverOff('${id}')"`}>
        ${mn != null || mx != null ? `<rect x="${L}" y="${bt.toFixed(1)}" width="${W - L - Rr}" height="${Math.max(0, bb - bt).toFixed(1)}" fill="#dcefe3"/>` : ''}
        ${thTicks(lo, hi).map(v => `<path d="M${L} ${Y(v).toFixed(1)}H${W - Rr}" stroke="#dbe3dd"/><text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="#6b7280">${frmNum(v)}</text>`).join('')}
        ${xt.map(([m, l]) => `<text x="${X(m).toFixed(1)}" y="${H - 7}" text-anchor="${X(m) < L + 8 ? 'start' : 'middle'}" font-size="12" fill="#6b7280">${l}</text>`).join('')}
        ${print ? '' : `<path id="${id}_x" d="" stroke="#6b7280" stroke-width="1"/>`}${lines}${dots}${reds}</svg>${print ? '' : `<div class="thtip" id="${id}_t" hidden></div>`}</div></div>`;
  }).join('');
  return html || '<p class="empty">In diesem Zeitraum gibt es noch keine Messwerte.</p>';
}
function thHover(ev, id){
  const c = thCh[id], sv = ev.currentTarget, b = sv.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width * 1100; if (!c) return;
  const d = Object.keys(c.X).sort((p, q) => Math.abs(c.X[p] - x) - Math.abs(c.X[q] - x))[0], tip = document.getElementById(id + '_t'); if (!d || !tip) return;
  document.getElementById(id + '_x').setAttribute('d', 'M' + c.X[d].toFixed(1) + ' 12V224');
  tip.innerHTML = '<b>' + fmtDate(d) + '</b>' + c.rows[d].map(([i, v, bad]) => `<div><i style="background:${TH_COL[i]}"></i>${esc(c.n[i])}: <b>${frmNum(v)} ${esc(c.unit)}</b>${bad ? ' ⚠️' : ''}</div>`).join('');
  tip.hidden = false; const px = c.X[d] / 1100 * b.width; tip.style.left = (px > b.width / 2 ? px - tip.offsetWidth - 12 : px + 12) + 'px';
}
function thHoverOff(id){ const t = document.getElementById(id + '_t'), x = document.getElementById(id + '_x'); if (t) t.hidden = true; if (x) x.setAttribute('d', ''); }

/* ---------- Lücken klären, geschlossene Tage ---------- */
function thWhoSel(id){
  const ppl = activePeople(), who = lsGet('frmBy') || '';
  return ppl.length ? `<select id="${id}"><option value="">– bitte Namen wählen –</option>${ppl.map(p => `<option value="${esc(p.name)}" ${who === p.name ? 'selected' : ''}>${esc(pplLabel(p))}</option>`).join('')}</select>` : `<input id="${id}" maxlength="80" value="${esc(who)}" placeholder="Name">`;
}
function thDayDlg(tid, from){
  const t = frmById(tid), c = t && thCols(t, from, from)[0]; if (!c) return;
  dialog('📋 ' + t.title, c.recs.map(r => `<div class="dfrow"><div style="flex:1">${fmtDate(r.date)} · ${esc(r.by || '')} <span class="small muted">${fmtTsT(r.createdAt)}</span>${frmFlags(r.fields, r.vals).length ? ' <span class="badge red">Abweichung</span>' : ''}</div><button class="btn ghost small" onclick="closeDlg();frmRecDlg(${jsq(r.id)})">Öffnen ›</button></div>`).join(''), [['Schließen', 'gold', closeDlg]]);
}
function thGapDlg(tid, from){
  const t = frmById(tid), c = t && thCols(t, from, from)[0]; if (!c || c.recs.length) return;
  dialog('❗ Hier fehlt ein Eintrag', `<p style="margin-top:0"><b>${esc(t.title)}</b> – ${c.from === c.to ? fmtDate(c.from) : fmtDate(c.from) + ' bis ' + fmtDate(c.to)}</p>${c.why ? `<div class="hint small">Bisherige Begründung: <b>${esc(c.why.note)}</b>${c.why.by ? ' (' + esc(c.why.by) + ')' : ''}</div>` : ''}
    <div class="card" style="margin:8px 0"><b>Es wurde gemacht und z. B. auf Papier notiert?</b><p class="small muted" style="margin:4px 0 8px">Bitte nur Werte nachtragen, die wirklich gemessen wurden. Der Zeitpunkt des Nachtrags wird gespeichert.</p><button class="btn ghost" onclick="closeDlg();frmFill(${jsq(tid)},'',${jsq(c.from)})">✏️ Nachtragen</button></div>
    ${canEdit() && c.from === c.to ? `<div class="card" style="margin:8px 0"><b>Die Apotheke war geschlossen?</b><p class="small muted" style="margin:4px 0 8px">Gilt für alle Pläne. An diesem Tag wird dann nichts erwartet.</p><button class="btn ghost" onclick="closeDlg();thClosedDlg(${jsq(c.from)})">🚪 Als geschlossen eintragen</button></div>` : ''}
    <div class="card" style="margin:8px 0"><b>Es wurde nicht gemacht?</b><p class="small muted" style="margin:4px 0 8px">Dann bitte den Grund notieren. Die Lücke bleibt sichtbar, ist aber geklärt.</p><label>Grund</label><input id="tgN" maxlength="200" value="${esc(c.why ? c.why.note : '')}" placeholder="z. B. vergessen, Thermometer defekt"><label style="margin-top:8px">Name</label>${thWhoSel('tgW')}</div>`,
    [['Abbrechen', 'ghost', closeDlg], ['💾 Grund speichern', 'gold', () => {
      const note = document.getElementById('tgN').value.trim(), by = document.getElementById('tgW').value.trim(); if (!note) return flash('Bitte einen Grund eintragen'); if (!by) return flash('Bitte Ihren Namen wählen');
      lsSet('frmBy', by); closeDlg(); mutate(d => { const y = d.formTpl.find(z => z.id === tid); if (!y) return false; y.gaps = { ...(y.gaps || {}), [from]: { note, by, at: Date.now() } }; logAdd(d, 'Lücke begründet: ' + y.title + ' ' + fmtDate(from)); }).then(() => { if (lastSaveOk) flash('✓ Grund gespeichert'); }); }]]);
}
function thClosedList(){   // zusammenhängende Tage zusammenfassen
  const c = thClosed(), out = []; Object.keys(c).sort().forEach(k => { const l = out[out.length - 1]; if (l && thD(l.b, 1) === k && l.n === c[k]) l.b = k; else out.push({ a: k, b: k, n: c[k] }); }); return out.reverse();
}
function thClosedRows(){ const l = thClosedList(); return l.length ? `<table class="lst"><tbody>${l.map(x => `<tr><td class="nw">${fmtDate(x.a)}${x.b !== x.a ? ' – ' + fmtDate(x.b) : ''}</td><td>${esc(x.n)}</td><td style="text-align:right"><button class="btn ghost small" title="Entfernen" onclick="thClosedDel(${jsq(x.a)},${jsq(x.b)})">🗑️</button></td></tr>`).join('')}</tbody></table>` : '<p class="small muted">Noch keine Tage eingetragen.</p>'; }
function thClosedDlg(day){
  if (!canEdit()) return;
  dialog('🚪 Geschlossene Tage', `<p style="margin-top:0">Betriebsferien und andere freie Tage: An diesen Tagen erwartet das Programm <b>keinen Eintrag</b> (gilt für alle Pläne). Die normalen Wochentage stellen Sie direkt beim Plan ein. ${thHolOn() ? 'Die <b>Feiertage in NRW</b> kennt das Programm schon, sie müssen nicht eingetragen werden.' : 'Die Feiertage in NRW sind ausgeschaltet (⚙️ Einstellungen → 🏪 Alltag).'}</p>
    <div class="grid g2"><div><label>Von *</label><input type="date" id="tcA" value="${esc(day || '')}"></div><div><label>Bis (leer = nur ein Tag)</label><input type="date" id="tcB"></div></div><label style="margin-top:8px">Grund</label><input id="tcN" maxlength="80" placeholder="z. B. Betriebsferien, Brückentag"><h3>Schon eingetragen</h3><div id="tcL">${thClosedRows()}</div>`,
    [['Schließen', 'ghost', closeDlg], ['💾 Eintragen', 'gold', () => {
      const a = document.getElementById('tcA').value, b = document.getElementById('tcB').value || a, n = document.getElementById('tcN').value.trim() || 'geschlossen';
      if (!a) return flash('Bitte ein Datum wählen'); if (b < a) return flash('„Bis“ liegt vor „Von“'); if (thD(a, 60) < b) return flash('Bitte höchstens 60 Tage auf einmal');
      closeDlg(); mutate(d => { const c = d.settings.thClosed = { ...(d.settings.thClosed || {}) }; for (let x = a; x <= b; x = thD(x, 1)) c[x] = n; logAdd(d, 'Geschlossene Tage eingetragen: ' + fmtDate(a) + (b !== a ? ' – ' + fmtDate(b) : '')); }).then(() => { if (lastSaveOk) flash('✓ Eingetragen'); }); }]], true);
}
function thClosedDel(a, b){
  if (!canEdit()) return;
  mutate(d => { const c = { ...(d.settings.thClosed || {}) }; for (let x = a; x <= b; x = thD(x, 1)) delete c[x]; d.settings.thClosed = c; logAdd(d, 'Geschlossene Tage entfernt: ' + fmtDate(a)); }).then(() => { const l = document.getElementById('tcL'); if (l) l.innerHTML = thClosedRows(); if (lastSaveOk) flash('✓ Entfernt'); });
}
function thSetCard(){ return `<div class="card" id="thSet"><h2>🚪 Geschlossene Tage (Temperatur &amp; Hygiene)</h2><p class="small muted" style="margin-top:0">An Feiertagen und in Betriebsferien wird kein Eintrag erwartet. Die Wochentage und den Rhythmus stellen Sie beim einzelnen Plan ein („⚙️ Plan ändern“).</p>${canEdit() ? thHolHtml() : ''}<h3>Weitere geschlossene Tage</h3>${thClosedRows()}<button class="btn ghost small" onclick="thClosedDlg()">➕ Tage eintragen</button></div>`; }

/* ---------- Pläne anlegen, übernehmen ---------- */
function thDaysHtml(days){ return `<div class="row">${TH_WD.map(([n, l]) => `<label class="chk" style="margin:0 6px 0 0"><input type="checkbox" class="thD" value="${n}" ${days.includes(n) ? 'checked' : ''}> <span>${l}</span></label>`).join('')}</div>`; }
function thDaysGet(){ return [...document.querySelectorAll('.thD:checked')].map(x => +x.value); }
function thNextNo(k){ const p = k === 'temp' ? 'T' : 'H'; let mx = 0; data.formTpl.forEach(t => { const m = String(t.no || '').match(new RegExp('^' + p + '\\s?(\\d+)$', 'i')); if (m) mx = Math.max(mx, +m[1]); }); return p + ' ' + (mx + 1); }
function thNewDlg(kind){
  if (!canRelease()) return; thN = kind;
  dialog('➕ Neuer ' + TH_KIND[kind][1], `<label>Vorschlag übernehmen</label><div class="row">${(kind === 'temp' ? TH_MT : TH_MH).map((m, i) => `<button class="btn ghost small" onclick="thPreset(${i})">${esc(m[0])}</button>`).join('')}</div>
    <label style="margin-top:12px">Name des Plans *</label><input id="tnT" maxlength="120" placeholder="${kind === 'temp' ? 'z. B. Kühlschrank Lager' : 'z. B. Rezeptur – täglich'}">
    ${kind === 'temp' ? `<div class="grid g2" style="margin-top:10px"><div><label>Sollbereich von (°C)</label><input id="tnA" inputmode="decimal"></div><div><label>bis (°C)</label><input id="tnB" inputmode="decimal"></div></div>
      <label class="chk" style="margin-top:8px"><input type="checkbox" id="tnM"> <span>Auch <b>kleinsten und größten Wert</b> seit der letzten Kontrolle eintragen (Min/Max-Thermometer)</span></label><label class="chk"><input type="checkbox" id="tnH"> <span>Auch <b>Luftfeuchte</b> eintragen (Soll bis 60 %)</span></label>`
    : `<label style="margin-top:10px">Aufgaben – eine pro Zeile *</label><textarea id="tnL" rows="7" placeholder="Arbeitsflächen – reinigen und desinfizieren"></textarea><p class="small muted" style="margin:2px 0 0">Tipp: gleich dazuschreiben, womit und wie, z. B. „Arbeitsflächen – Flächendesinfektion, Einwirkzeit beachten“.</p>`}
    <div class="grid g2" style="margin-top:10px"><div><label>Wie oft?</label><select id="tnF" onchange="document.getElementById('tnDW').style.display=this.value==='tag'?'':'none'">${['tag', 'woche', 'monat'].map(k => `<option value="${k}">${FRM_FREQ[k]}</option>`).join('')}</select></div><div id="tnDW"><label>An welchen Tagen?</label>${thDaysHtml([1, 2, 3, 4, 5, 6])}</div></div>
    <label class="chk" style="margin-top:10px"><input type="checkbox" id="tnG"> <span>Einträge werden von der <b>Leitung gegengezeichnet</b></span></label>
    <p class="small muted" style="margin-bottom:0">Die Vorschläge sind allgemeine Beispiele. Bitte prüfen Sie Sollbereich und Aufgaben für Ihre Apotheke. Alles lässt sich später ändern.</p>`, [['Abbrechen', 'ghost', closeDlg], ['💾 Plan anlegen', 'gold', thCreate]], true);
}
function thPreset(i){
  const g = id => document.getElementById(id), m = (thN === 'temp' ? TH_MT : TH_MH)[i]; g('tnT').value = m[0];
  if (thN === 'temp') { g('tnA').value = m[1]; g('tnB').value = m[2]; g('tnM').checked = !!m[3]; g('tnH').checked = !!m[4]; g('tnF').value = 'tag'; } else { g('tnF').value = m[1]; g('tnL').value = m[2].join('\n'); }
  g('tnF').onchange();
}
function thCreate(){
  const g = id => document.getElementById(id), kind = thN, title = g('tnT').value.trim(), freq = g('tnF').value, days = thDaysGet(); let raw;
  if (!title) { flash('Bitte einen Namen eintragen'); return g('tnT').focus(); }
  if (freq === 'tag' && !days.length) return flash('Bitte mindestens einen Wochentag wählen');
  if (kind === 'temp') {
    const a = g('tnA').value.trim().replace(',', '.'), b = g('tnB').value.trim().replace(',', '.');
    if ((a && !frmIsNum(a)) || (b && !frmIsNum(b)) || (!a && !b)) return flash('Bitte einen Sollbereich als Zahl eintragen (z. B. 2 bis 8)');
    if (a && b && +a > +b) return flash('„von“ ist größer als „bis“');
    const n = (label, req) => ({ t: 'num', label, unit: '°C', min: a, max: b, req });
    raw = [n('Aktuelle Temperatur', 1), ...(g('tnM').checked ? [n('Kleinster Wert (Min)', 0), n('Größter Wert (Max)', 0)] : []), ...(g('tnH').checked ? [{ t: 'num', label: 'Luftfeuchte', unit: '%', min: '', max: 60, req: 1 }] : [])];
  } else { raw = g('tnL').value.split(/\r?\n/).map(s => s.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean).map(label => ({ t: 'check', label })); if (!raw.length) return flash('Bitte mindestens eine Aufgabe eintragen'); if (raw.length > 40) return flash('Mehr als 40 Aufgaben sind nicht möglich – bitte auf zwei Pläne aufteilen'); }
  const t = { id: uid('ft'), th: kind, no: thNextNo(kind), title, descr: '', docId: '', freq, days: days.length ? days : [1, 2, 3, 4, 5, 6], counter: g('tnG').checked, fields: frmCleanFields(raw), gaps: {}, thSince: today(), off: false, createdAt: Date.now(), createdBy: whoAmI() };
  closeDlg(); mutate(d => { d.formTpl.push(t); logAdd(d, TH_KIND[kind][1] + ' angelegt: ' + title); }).then(() => { if (lastSaveOk) flash('✓ Plan angelegt'); });
}
/* Reste des bis 3.1 vorhandenen Reiters „Anleitungen“: Einträge sind Nachweise und bleiben erreichbar */
function thOld(){ return data.formTpl.filter(t => !t.th); }
function thOldCard(){
  const l = thOld(); if (!l.length || !canRelease()) return '';
  return `<div class="card" id="thOld"><h2>📄 Frühere Anleitungen</h2><p class="small muted" style="margin-top:0">Den Reiter „Anleitungen“ gibt es nicht mehr. Ihre alten Einträge sind noch da: als PDF ansehen oder die Anleitung mit allen Einträgen als Plan nach <b>🌡️ Temperatur &amp; Hygiene</b> übernehmen. Lücken zählen erst ab dem Tag der Übernahme.</p>
    ${l.map(t => { const n = frmRecs(t.id).length; return `<div class="dfrow"><div style="flex:1;min-width:200px"><b>${esc(t.title)}</b><div class="small muted">${n} Einträge</div></div>${n ? `<button class="btn ghost small" onclick="frmTablePdf(${jsq(t.id)},'')">📄 Einträge als PDF</button>` : ''}<button class="btn small ghost" onclick="thAdopt(${jsq(t.id)},'temp')">🌡️ als Temperaturplan</button><button class="btn small ghost" onclick="thAdopt(${jsq(t.id)},'hyg')">🧽 als Hygieneplan</button>${!n && lead() ? `<button class="btn danger small" onclick="frmTplDel(${jsq(t.id)})">🗑️</button>` : ''}</div>`; }).join('')}</div>`;
}
function thAdopt(id, kind){ if (!canRelease()) return; closeDlg(); mutate(d => { const t = d.formTpl.find(x => x.id === id); if (!t || t.th) return false; Object.assign(t, { th: kind, off: false, freq: t.freq || 'tag', thSince: today(), days: t.days && t.days.length ? t.days : [1, 2, 3, 4, 5, 6], gaps: t.gaps || {} }); logAdd(d, 'Frühere Anleitung als ' + TH_KIND[kind][1] + ' übernommen: ' + t.title); }).then(() => { if (lastSaveOk) flash('✓ Übernommen'); }); }

/* ---------- PDF ---------- */
function thReportDlg(){
  const ps = thPlans(false), ms = Array.from({ length: 13 }, (_, i) => addMonths(today().slice(0, 8) + '01', -i));
  dialog('📄 Monatsbericht', `<label>Monat</label><select id="trM">${ms.map((m, i) => `<option value="${m}" ${i === (+today().slice(8) < 8 ? 1 : 0) ? 'selected' : ''}>${TH_MON[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}</option>`).join('')}</select><label style="margin-top:12px">Welche Pläne?</label>${ps.map(t => `<label class="chk"><input type="checkbox" class="trP" value="${esc(t.id)}" checked> <span>${TH_KIND[t.th][0]} ${esc(t.title)}</span></label>`).join('')}<p class="small muted">Wochenpläne werden mit dem ganzen Quartal gedruckt, Monatspläne mit dem ganzen Jahr.</p>`,
    [['Abbrechen', 'ghost', closeDlg], ['📄 PDF erstellen', 'gold', () => { const ids = [...document.querySelectorAll('.trP:checked')].map(x => x.value), m = document.getElementById('trM').value; if (!ids.length) return flash('Bitte mindestens einen Plan wählen'); closeDlg(); thPdf(ids, m); }]]);
}
function thIssues(t, cols){   // Abweichungen und Lücken als Zeilen [Datum, Art, Einzelheit, Name]
  const out = [];
  cols.forEach(c => { const d = c.from === c.to ? fmtDate(c.from) : c.lab + ' (' + fmtDate(c.from) + ' – ' + fmtDate(c.to) + ')';
    c.recs.forEach(r => { const fl = frmFlags(r.fields, r.vals); if (fl.length) { const cm = r.fields.filter(f => f.t === 'area' && r.vals[f.id]).map(f => r.vals[f.id]), inc = data.incidents.filter(i => i.form === r.id).map(i => 'Meldung ' + i.no); out.push([fmtDate(r.date), 'Abweichung', fl.map(x => x.f.label + ': ' + frmValTxt(x.f, r.vals[x.f.id]) + ' (' + x.why + ')').concat(r.note || [], cm, inc).join('; '), r.by || '']); } });
    if (c.st === 'gap') out.push([d, 'Lücke', 'kein Eintrag, kein Grund angegeben', '']); if (c.st === 'why') out.push([d, 'Lücke', c.why.note, c.why.by]); });
  return out;
}
function thPdf(ids, ref){
  const css = `<style>.body table.thp{width:100%;font-size:7.5pt;table-layout:fixed}.body table.thp td,.body table.thp th{padding:2px 1px;text-align:center;overflow-wrap:anywhere}.body table.thp .l{width:42mm;text-align:left;padding-left:4px}.body table.thp td.h{background:#e9f1eb}.thp td.c,.thp th.c,.thp td.closed,.thp td.pre{background:#ececec}.thp td.x,.thp td.bad{color:#b42318;font-weight:700;background:#fdecea}.thp td.gap{color:#b42318;font-weight:700;border:1.5px solid #b42318}.thp td.w{font-size:6.5pt}.thcl span{margin-left:10px}.thchart{break-inside:avoid;margin:6px 0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}</style>`;
  const body = ids.map(frmById).filter(Boolean).map((t, i) => { const p = thPer(t, ref), cols = thCols(t, p.a, p.b), s = thStats(t, cols), is = thIssues(t, cols);
    return `<section class="doc ${i ? '' : 'first'} land"><h1 class="dt">${esc(t.title)}</h1>${metaTable([['Apotheke', apoName()], ['Zeitraum', p.t + ' · ' + FRM_FREQ[t.freq] + (t.freq === 'tag' ? ' (' + thDaysTxt(t) + ')' : '')], ['Ergebnis', s.done + ' von ' + s.need + ' erfasst (' + thPct(s) + ') · ' + s.bad + ' mit Abweichung · ' + (s.gaps + s.why) + ' Lücken' + (s.min != null ? ' · Werte ' + frmNum(s.min) + ' bis ' + frmNum(s.max) + ' ' + s.unit : '')], ['Stand', fmtTsT(Date.now())]])}
      <div class="body">${thGrid(t, cols, true)}<p class="s2note">✓ erledigt · ½ teilweise · ⚠ Abweichung · ! Lücke · ✎ Lücke begründet · … noch fällig · grau = kein Eintrag nötig</p>${t.th === 'temp' && s.n ? thChart(t, p.a, p.b, true) : ''}
      ${is.length ? `<h2>Abweichungen und Lücken</h2>${htmlTable(['Datum', 'Art', 'Einzelheiten', 'Name'], is)}` : ''}<div class="sigrow"><div>Datum, Unterschrift Apothekenleitung</div></div></div></section>`; }).join('');
  pdfHint(() => doPrint(fileSafe('Temperatur und Hygiene ' + ref.slice(0, 7)), S2_PCSS + AUD_PCSS + css + body));
}

/* ---------- Anbindung: Fristen, Zähler, Kachel, Managementbewertung, Amtsapotheker-Paket ---------- */
function thDlItems(add){ if (canEdit()) data.formTpl.filter(t => t.th && !t.off).forEach(t => { const n = thGaps(t).length; if (n) add('th', t.id + 'g', n + ' Lücke' + (n === 1 ? '' : 'n') + ' klären: ' + t.title, '', `thOpen(${jsq(t.id)})`, { sub: 'nachtragen, geschlossen oder Grund notieren' }); }); }
function thDueCount(){ return data.formTpl.filter(t => frmDue(t) === 'due').length; }
function thTile(tile){
  const ps = data.formTpl.filter(t => t.th && !t.off); if (!ps.length || !modOn('th')) return ''; const n = thDueCount(), g = canEdit() ? ps.reduce((s, t) => s + thGaps(t).length, 0) : 0;
  return tile('🌡️', 'Temperatur & Hygiene', n || g, n ? 'jetzt einzutragen' : g ? 'Lücken klären' : 'alles aktuell', n || g ? 'mid' : 'good', "thOpen('')");
}
function thSnap(from, to){
  const o = { tpl: 0, n: 0, need: 0, done: 0, gaps: 0, bad: 0 }; data.formTpl.filter(t => t.th).forEach(t => { const s = thStats(t, thCols(t, from, to).filter(c => !t.off || c.recs.length)); if (!t.off) o.tpl++; o.n += s.n; o.need += s.need; o.done += s.done; o.gaps += s.gaps + s.why; o.bad += s.bad; }); return o;
}
function thSnapRows(q){ return q && typeof q === 'object' && (q.tpl || q.n) ? [['Temperatur- und Hygienepläne', q.tpl + ' Pläne · ' + q.done + ' von ' + q.need + ' Kontrollen erfasst (' + thPct(q) + ') · ' + q.bad + ' mit Abweichung · ' + q.gaps + ' Lücken']] : []; }
function thSection(){
  const ps = modOn('th') ? [...thPlans(false), ...thPlans(true)].filter(t => !t.off || frmRecs(t.id).length) : []; if (!ps.length) return null; const m0 = addMonths(today().slice(0, 8) + '01', -11);
  return { title: 'Temperatur- und Hygienepläne', meta: [['Apotheke', apoName()], ['Zeitraum', fmtDate(m0) + ' bis ' + fmtDate(today())], ['Stand', fmtTsT(Date.now())]], html: ps.map(t => {
    const rows = [], is = []; for (let m = m0; m <= today(); m = addMonths(m, 1)) { const cs = thCols(t, m, thD(addMonths(m, 1), -1)).filter(c => !t.off || c.recs.length), s = thStats(t, cs); if (!s.n && !s.need) continue; rows.push([TH_MON[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4), s.done + ' von ' + s.need, String(s.bad), String(s.gaps + s.why), ...(t.th === 'temp' ? [s.min != null ? frmNum(s.min) + ' bis ' + frmNum(s.max) + ' ' + s.unit : '–'] : [])]); is.push(...thIssues(t, cs)); }
    return `<h2>${esc((t.no ? t.no + ' ' : '') + t.title)}${t.off ? ' (archiviert)' : ''}</h2><p>${esc(FRM_FREQ[t.freq])}${t.freq === 'tag' ? ' (' + esc(thDaysTxt(t)) + ')' : ''}. ${t.fields.filter(f => f.t !== 'head').map(f => esc(f.label) + (frmRange(f) ? ' (' + esc(frmRange(f)) + ')' : '')).join('; ')}</p>` + (rows.length ? htmlTable(['Monat', 'Erfasst', 'Mit Abweichung', 'Lücken', ...(t.th === 'temp' ? ['Werte'] : [])], rows) : '<p>Noch keine Einträge.</p>') + (is.length ? '<h3>Abweichungen und Lücken</h3>' + htmlTable(['Datum', 'Art', 'Einzelheiten', 'Name'], is) : '');
  }).join('') };
}

HELP.th = ['Temperatur- und Hygienepläne', `<p style="margin-top:0">Hier wird eingetragen, was regelmäßig <b>gemessen</b> (Kühlschrank, Lager, Rezeptur) oder <b>gereinigt</b> wird. Alles wird von Hand eingetragen, es ist kein Messgerät angeschlossen.</p>
  <p><b>Für alle:</b></p><ol class="steps"><li>Beim Plan auf <b>✏️ Eintragen</b> klicken, Namen wählen, Werte eintragen oder Aufgaben abhaken, <b>Speichern</b>.</li><li>Liegt ein Wert außerhalb des Sollbereichs, fragt das Programm, ob Sie das gleich melden möchten.</li>
  <li><b>Lücke</b> (rotes „!“): darauf klicken und <b>nachtragen</b> (nur wirklich gemessene Werte) oder den <b>Grund</b> notieren.</li></ol>
  <p><b>Für die Leitung:</b></p><ul><li><b>➕ Temperaturplan / ➕ Hygieneplan</b>: Vorschlag anklicken, anpassen, anlegen. Später: Plan öffnen → <b>⚙️ Plan ändern</b>.</li><li><b>🚪 Geschlossene Tage</b>: Betriebsferien eintragen, dann zählen sie nicht als Lücke. <b>Feiertage in NRW</b> kennt das Programm schon (abschaltbar unter ⚙️ Einstellungen → 🏪 Alltag).</li>
  <li><b>📊 Übersicht</b>: Tabelle für den Monat (Wochenpläne: Quartal, Monatspläne: Jahr) und bei Temperaturen die <b>Kurve</b>. Der grüne Streifen ist der Sollbereich, rote Rauten liegen außerhalb.</li><li><b>📄 Monatsbericht</b>: alle Pläne eines Monats als PDF zum Abheften und Unterschreiben.</li></ul>
  <p>Gefällt Ihnen der Bereich nicht? ⚙️ Einstellungen → <b>🏪 Alltag</b> → <b>Ausschalten</b>. Die Einträge bleiben erhalten. Einzelne Pläne können Sie <b>archivieren</b>.</p><p class="small muted">Die Vorschläge sind allgemeine Beispiele. Sollbereiche und Aufgaben legt die Apotheke fest.</p>`];
HELP_ORDER.splice(HELP_ORDER.indexOf('dfl') + 1, 0, 'th');

(function(){
  const st = document.createElement('style');
  st.textContent = `.thc{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;padding:0 3px;border-radius:5px;border:1px solid var(--line);background:#fff;font:700 13px "Segoe UI",Arial,sans-serif;color:var(--text);font-style:normal}button.thc:not(:disabled){cursor:pointer}button.thc:not(:disabled):hover,button.thc:focus-visible{outline:2px solid var(--navy2);outline-offset:1px}
  .thc.ok{background:var(--green-l);color:#14532d}.thc.bad{background:var(--red);border-color:var(--red);color:#fff}.thc.part{background:var(--orange-l);color:var(--orange);border-color:#e9c48b}.thc.gap{border:2px solid var(--red);color:var(--red)}.thc.why{border:1px dashed var(--red);color:var(--red)}.thc.due{background:var(--gold-l);border-color:var(--gold)}.thc.closed{background:#e8eae8}.thc.pre,.thc.future{background:#fafbfa;border-color:#eef1ee}
  .thleg{display:flex;gap:6px 14px;flex-wrap:wrap;margin-top:10px}.thleg span{display:inline-flex;align-items:center;gap:5px}.thleg .thc{min-width:20px;height:20px;font-size:11px}.thstrip{display:flex;gap:5px;align-items:flex-start;flex-wrap:wrap;margin-top:10px}.thstrip>.small{padding-top:4px;margin-right:4px}.thsc{display:flex;flex-direction:column;align-items:center}.thsc small{font-size:11px;color:var(--muted)}.card.thdue{border-left:4px solid var(--gold)}
  .thg{border-collapse:collapse;font-size:13px;width:100%}.thg th,.thg td{padding:3px 2px;text-align:center;border-bottom:1px solid var(--line)}.thg th{font-weight:600;color:var(--muted)}.thg th small{font-weight:400}.thg .l{text-align:left;min-width:170px;padding-right:8px;position:sticky;left:0;background:#fff}.thg .l small{color:var(--muted)}.thg td.h{background:#f2f6f2}.thg td.x{color:var(--red);font-weight:700;background:#fdecea}.thg td.c{background:#f3f4f3}.thg .w{font-size:11px;color:var(--muted)}
  .thtiles{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.thtile{flex:1;min-width:150px;border:1px solid var(--line);border-radius:10px;padding:10px 14px}.thtile b{display:block;font-size:20px;color:var(--navy)}.thtile.bad b{color:var(--red)}.thtile span{font-size:13px;color:var(--muted)}
  .thchart{margin-top:12px}.thcl{display:flex;gap:4px 16px;flex-wrap:wrap;align-items:center}.thcl span{display:inline-flex;align-items:center;gap:5px;color:var(--muted)}.thtip{position:absolute;top:8px;background:#fff;border:1px solid var(--line);border-radius:8px;padding:6px 10px;font-size:13px;box-shadow:0 3px 12px rgba(0,0,0,.15);pointer-events:none;white-space:nowrap}.thtip i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:6px}`;
  document.head.appendChild(st);
})();
