/* ============================================================
   ABLAUFDIAGRAMME (Flussdiagramme)
   Anzeige als Tabelle mit Inline-SVG je Schritt, Bearbeitungs-
   fenster mit Live-Vorschau, Druck/PDF und Word-Export (PNG).
   Gespeichert im Kapitel-HTML als
   <div class="qm-flow" data-flow="…JSON…"></div>
   ============================================================ */

/* Arten von Schritten: Name und Symbol für die Auswahlliste */
const FLOW_TYPES = {
  start:    { name: 'Auslöser',            sym: '▱' },
  step:     { name: 'Tätigkeit',           sym: '▭' },
  decision: { name: 'Entscheidung',        sym: '◇' },
  doc:      { name: 'Dokument',            sym: '🗎' },
  sub:      { name: 'Verweis auf Prozess', sym: '⧉' },
  end:      { name: 'Ende',                sym: '⬭' }
};
const FLOW_MAX = 60;

/* Geometrie der Ablauf-Spalte (alle Maße in px) */
const QF_W = 300;        // Breite der Spalte „Ablauf“ bzw. des SVG
const QF_CX = 108;       // senkrechte Mittellinie der Formen
const QF_SW = 196;       // Breite der normalen Formen
const QF_DW = 176;       // Breite der Raute (Entscheidung)
const QF_FS = 13;        // Schriftgröße in den Formen
const QF_LH = 17;        // Zeilenhöhe in den Formen
const QF_TOP = 18;       // Platz über der Form (Pfeilspitze)
const QF_FAMILY = '"Segoe UI", Arial, sans-serif';
const QF_WORD_W = 260;   // Anzeigebreite der Bilder im Word-Export

/* Farben: Rückfallwerte, falls die CSS-Variablen nicht gesetzt sind */
const QF_COL = {
  'main': '#1f4d3a', 'main-l': '#e6f0ea', 'acc': '#b8975a', 'acc-l': '#f7efdf', 'acc-d': '#86672c',
  'line': '#d9e2dc', 'text': '#1d2433', 'muted': '#6b7280'
};

/* ---------- Hilfen ---------- */

/* Text bereinigen: nur Strings/Zahlen, Steuerzeichen raus, trimmen, kürzen (ohne Emoji zu zerschneiden) */
function qfStr(v, max){
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  let s = String(v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  const a = Array.from(s);
  if (a.length > max) s = a.slice(0, max).join('').trim();
  return s;
}

/* HTML-Escaping – nutzt esc() des Programms, sonst eigene Variante */
function qfEsc(s){
  if (typeof esc === 'function') return esc(s);
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* Neue, eindeutige Schritt-id */
function qfNewId(){
  return (typeof uid === 'function') ? uid('s') : 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* Farben für das SVG: 'css' → var(--x,#rückfall); 'raw' → feste Werte (für PNG-Bilder) */
function qfColors(mode){
  const o = {};
  let cs = null;
  if (mode === 'raw') { try { cs = getComputedStyle(document.documentElement); } catch (e) { cs = null; } }
  for (const k in QF_COL) {
    if (mode === 'raw') {
      let v = '';
      try { v = cs ? cs.getPropertyValue('--' + k).trim() : ''; } catch (e) { v = ''; }
      o[k] = /^#[0-9a-f]{3,8}$/i.test(v) || /^rgba?\([\d\s.,%]+\)$/i.test(v) ? v : QF_COL[k];
    } else o[k] = 'var(--' + k + ',' + QF_COL[k] + ')';
  }
  return o;
}

/* Textbreite messen (Canvas); ohne Canvas grobe Schätzung */
let qfCtx = null;
function qfMeasure(t, size, bold){
  if (qfCtx === null) { try { qfCtx = document.createElement('canvas').getContext('2d') || false; } catch (e) { qfCtx = false; } }
  if (qfCtx) { qfCtx.font = (bold ? '600 ' : '') + size + 'px ' + QF_FAMILY; return qfCtx.measureText(t).width; }
  return Array.from(t).length * size * (bold ? 0.6 : 0.55);
}

/* Automatischer Zeilenumbruch für SVG-Text. Bricht an Leerzeichen, nach „-“ und „/“,
   überlange Wörter werden mit Trennstrich zerlegt. Ergebnis: Array von Zeilen. */
function qfWrap(text, maxW, size, bold){
  const out = [];
  String(text || '').split('\n').forEach(par => {
    let cur = '';
    const words = par.split(/\s+/).filter(Boolean);
    words.forEach(word => {
      // Wort in Teile nach Bindestrich/Schrägstrich zerlegen (Teile werden ohne Leerzeichen verbunden)
      const parts = word.split(/(?<=[-\/])(?=.)/);
      parts.forEach((p, pi) => {
        const sep = (pi === 0 && cur) ? ' ' : '';
        // überlanges Teilstück zeichenweise trennen
        let chars = Array.from(p);
        while (qfMeasure(chars.join(''), size, bold) > maxW && chars.length > 1) {
          if (cur) { out.push(cur); cur = ''; }
          let k = chars.length - 1;
          while (k > 1 && qfMeasure(chars.slice(0, k).join('') + '-', size, bold) > maxW) k--;
          out.push(chars.slice(0, k).join('') + '-');
          chars = chars.slice(k);
        }
        p = chars.join('');
        const tryS = cur + (cur ? sep : '') + p;
        if (!cur || qfMeasure(tryS, size, bold) <= maxW) cur = tryS;
        else { out.push(cur); cur = p; }
      });
    });
    if (cur) out.push(cur);
  });
  return out.length ? out : ['…'];
}

/* ---------- 1. Einlesen & Bereinigen ---------- */
function flowParse(x){
  try {
    let o = x;
    if (typeof o === 'string') { if (!o.trim()) return null; o = JSON.parse(o); }
    if (!o || typeof o !== 'object' || Array.isArray(o) || !Array.isArray(o.steps)) return null;
    const steps = [], used = new Set();
    let n = 0;
    const freshId = () => { let id; do { id = 's' + (++n); } while (used.has(id)); return id; };
    for (const s of o.steps) {
      if (steps.length >= FLOW_MAX) break;
      if (!s || typeof s !== 'object' || Array.isArray(s)) continue;
      let id = qfStr(s.id, 40);
      if (!id || used.has(id)) id = '';           // fehlend/doppelt → wird unten neu vergeben
      const t = FLOW_TYPES.hasOwnProperty(s.type) ? s.type : 'step';
      steps.push({ _raw: s, id, type: t, text: qfStr(s.text, 160), who: qfStr(s.who, 60), note: qfStr(s.note, 600) });
      if (id) used.add(id);
    }
    steps.forEach(s => { if (!s.id) { s.id = freshId(); used.add(s.id); } });
    if (!steps.length) return null;
    // Sprungziele prüfen: müssen existieren und dürfen nicht auf sich selbst zeigen
    const target = (v, self) => { const t = qfStr(v, 40); return t && t !== self && used.has(t) ? t : ''; };
    const res = steps.map(s => {
      const r = s._raw, out = { id: s.id, type: s.type, text: s.text, who: s.who, note: s.note };
      if (s.type === 'decision') {
        const yes = target(r.yes, s.id), no = target(r.no, s.id);
        if (no) out.no = no; else if (yes) out.yes = yes;   // beide gesetzt → nur „no“ behalten
        const yl = qfStr(r.yesLabel, 20), nl = qfStr(r.noLabel, 20);
        if (yl) out.yesLabel = yl;
        if (nl) out.noLabel = nl;
      } else if (s.type !== 'end') {
        const nx = target(r.next, s.id);
        if (nx) out.next = nx;
      }
      return out;
    });
    return { title: qfStr(o.title, 150), steps: res };
  } catch (e) {
    return null;
  }
}

/* ---------- Verbindungen berechnen ---------- */
/* Je Schritt: hasIn (Linie von oben), hasOut (Linie nach unten), from (Nummern der Rücksprünge/Sprünge hierher),
   side (Seitenpfeil bei Entscheidung), bottom (Beschriftung an der unteren Linie), jump (Sprungziel bei „next“) */
function qfInfo(f){
  const idx = {}, n = f.steps.length;
  f.steps.forEach((s, i) => { idx[s.id] = i; });
  const info = f.steps.map((s, i) => ({ nr: i + 1, hasIn: false, hasOut: false, from: [], side: null, bottom: '', other: '', jump: 0 }));
  f.steps.forEach((s, i) => {
    const I = info[i];
    if (s.type === 'end') return;
    if (s.type === 'decision') {
      const yl = s.yesLabel || 'Ja', nl = s.noLabel || 'Nein';
      const j = s.no ? [s.no, nl, yl] : s.yes ? [s.yes, yl, nl] : null;
      if (j && idx[j[0]] != null) {
        I.side = { label: j[1], nr: idx[j[0]] + 1 };
        info[idx[j[0]]].from.push(i + 1);
        I.other = j[2];
      } else I.other = yl + ' / ' + nl;
      I.hasOut = i < n - 1;
      I.bottom = I.hasOut ? I.other : '';
    } else if (s.next && idx[s.next] != null && idx[s.next] !== i + 1) {
      I.jump = idx[s.next] + 1;
      info[idx[s.next]].from.push(i + 1);
    } else I.hasOut = i < n - 1;
    if (I.hasOut) info[i + 1].hasIn = true;
  });
  return info;
}

/* ---------- Form-Geometrie (Größe abhängig vom Text) ---------- */
function qfGeom(s){
  const text = s.text || '…';
  if (s.type === 'decision') {
    // Text muss in die Raute passen: tw/w + th/h ≤ 1  →  h ≥ th / (1 − tw/w)
    let best = null;
    for (const tw of [96, 108, 120, 132]) {
      const lines = qfWrap(text, tw, QF_FS);
      const h = Math.max(60, Math.ceil(lines.length * QF_LH / (1 - tw / QF_DW)) + 10);
      if (!best || h < best.h) best = { lines, h };
    }
    return { w: QF_DW, h: best.h, lines: best.lines, ty0: 0, ty1: best.h };
  }
  const tw = { start: QF_SW - 40, step: QF_SW - 28, doc: QF_SW - 28, sub: QF_SW - 46, end: QF_SW - 52 }[s.type] || QF_SW - 28;
  const lines = qfWrap(text, tw, QF_FS, s.type === 'start' || s.type === 'end');
  const wave = s.type === 'doc' ? 9 : 0;
  const h = Math.max(44, lines.length * QF_LH + 22) + wave;
  return { w: QF_SW, h, lines, ty0: 0, ty1: h - wave };
}

/* ---------- SVG einer Zeile ----------
   mode 'css': für die Anzeige (Linien oben/unten kommen aus der Tabellenzelle)
   mode 'raw': eigenständiges Bild für Word (Linienstücke im Bild, ohne Textbeschriftungen der Sprünge) */
function qfSvg(s, I, mode, scale){
  const C = qfColors(mode), raw = mode === 'raw';
  const g = qfGeom(s);
  const x0 = QF_CX - g.w / 2, x1 = QF_CX + g.w / 2, y0 = QF_TOP, y1 = QF_TOP + g.h, cy = y0 + g.h / 2;
  const bot = I.jump && !raw ? 28 : (I.bottom && !raw ? 22 : 18);
  const H = y1 + bot;
  const fill = (c) => raw ? `fill="${c}"` : `style="fill:${c}"`;
  const stroke = (f, c, w) => raw ? `fill="${f}" stroke="${c}" stroke-width="${w}"` : `style="fill:${f};stroke:${c};stroke-width:${w}px"`;
  const lineC = (xa, ya, xb, yb, c, w, dash) => raw
    ? `<line x1="${xa}" y1="${ya}" x2="${xb}" y2="${yb}" stroke="${c}" stroke-width="${w}"${dash ? ' stroke-dasharray="3 3"' : ''}/>`
    : `<line x1="${xa}" y1="${ya}" x2="${xb}" y2="${yb}" style="stroke:${c};stroke-width:${w}px${dash ? ';stroke-dasharray:3 3' : ''}"/>`;
  const txt = (x, y, t, size, color, anchor, weight) =>
    `<text x="${x}" y="${y}" font-size="${size}" font-family="${qfEsc(QF_FAMILY)}" text-anchor="${anchor || 'middle'}"${weight ? ` font-weight="${weight}"` : ''} ${fill(color)}>${qfEsc(t)}</text>`;
  let p = '';

  // Linienstücke (nur im Bild; in der Anzeige zeichnet die Zelle die Linien über die volle Höhe)
  if (raw && I.hasIn) p += lineC(QF_CX, 0, QF_CX, y0 - 6, C.main, 2);
  if (raw && I.hasOut) p += lineC(QF_CX, y1 - 2, QF_CX, H, C.main, 2);
  // Kleines Linienstück, wenn nur ein Sprung hierher führt
  if (!I.hasIn && I.from.length) p += lineC(QF_CX, 3, QF_CX, y0 - 6, C.main, 2, true);
  // Pfeilspitze am Eingang
  if (I.hasIn || I.from.length) p += `<polygon points="${QF_CX - 5.5},${y0 - 9} ${QF_CX + 5.5},${y0 - 9} ${QF_CX},${y0 - 0.5}" ${fill(C.main)}/>`;
  // Hinweis auf Rücksprung/Sprung hierher
  if (I.from.length && !raw) p += txt(QF_CX - 10, 12, '↩ von ' + I.from.join(', '), 11, C['acc-d'], 'end', 600);

  // Die Form selbst
  const sw = 1.6;
  if (s.type === 'start') {
    const sl = 12;
    p += `<polygon points="${x0 + sl},${y0} ${x1},${y0} ${x1 - sl},${y1} ${x0},${y1}" ${stroke(C['main-l'], C.main, sw)} stroke-linejoin="round"/>`;
  } else if (s.type === 'end') {
    const r = Math.min(g.h / 2, 22);
    p += `<rect x="${x0 + 6}" y="${y0}" width="${g.w - 12}" height="${g.h}" rx="${r}" ry="${r}" ${stroke(C['main-l'], C.main, 2)}/>`;
  } else if (s.type === 'decision') {
    p += `<polygon points="${QF_CX},${y0} ${x1},${cy} ${QF_CX},${y1} ${x0},${cy}" ${stroke(C['acc-l'], C.acc, 1.8)} stroke-linejoin="round"/>`;
  } else if (s.type === 'doc') {
    const yb = y1 - 6, w = g.w;
    p += `<path d="M${x0},${y0 + 4} Q${x0},${y0} ${x0 + 4},${y0} H${x1 - 4} Q${x1},${y0} ${x1},${y0 + 4} V${yb} Q${x1 - w / 4},${yb + 12} ${QF_CX},${yb} T${x0},${yb} Z" ${stroke('#ffffff', C.main, sw)} stroke-linejoin="round"/>`;
  } else if (s.type === 'sub') {
    p += `<rect x="${x0}" y="${y0}" width="${g.w}" height="${g.h}" rx="3" ry="3" ${stroke('#ffffff', C.main, sw)}/>`;
    p += lineC(x0 + 9, y0, x0 + 9, y1, C.main, 1.4) + lineC(x1 - 9, y0, x1 - 9, y1, C.main, 1.4);
  } else {
    p += `<rect x="${x0}" y="${y0}" width="${g.w}" height="${g.h}" rx="7" ry="7" ${stroke('#ffffff', C.main, sw)}/>`;
  }

  // Text in der Form (senkrecht mittig im Textbereich)
  const tcy = y0 + (g.ty0 + g.ty1) / 2;
  const bold = s.type === 'start' || s.type === 'end';
  const first = tcy - (g.lines.length - 1) * QF_LH / 2 + 4.5;
  const tColor = s.text ? C.text : C.muted;
  p += `<text x="${QF_CX}" text-anchor="middle" font-size="${QF_FS}" font-family="${qfEsc(QF_FAMILY)}"${bold ? ' font-weight="600"' : ''} ${fill(tColor)}>` +
    g.lines.map((l, i) => `<tspan x="${QF_CX}" y="${(first + i * QF_LH).toFixed(1)}">${qfEsc(l)}</tspan>`).join('') + '</text>';

  // Entscheidung: Seitenpfeil nach rechts mit Beschriftung und Zielnummer
  if (I.side) {
    const xe = 268;
    p += lineC(x1, cy, xe - 7, cy, C.acc, 2);
    p += `<polygon points="${xe - 9},${cy - 5} ${xe},${cy} ${xe - 9},${cy + 5}" ${fill(C.acc)}/>`;
    p += `<circle cx="${xe + 14}" cy="${cy}" r="12" ${fill(C.acc)}/>`;
    p += txt(xe + 14, cy + 4.2, String(I.side.nr), 12, '#ffffff', 'middle', 700);
    if (!raw) {
      const ll = qfWrap(I.side.label, xe - x1 - 8, 11.5, true);
      ll.forEach((l, i) => { p += txt(x1 + 5, cy - 6 - (ll.length - 1 - i) * 13, l, 11.5, C['acc-d'], 'start', 700); });
      p += txt(x1 + 5, cy + 15, 'weiter bei ' + I.side.nr, 10.5, C.muted, 'start');
    }
  }
  // Entscheidung: Beschriftung an der Linie nach unten
  if (I.bottom && !raw) p += txt(QF_CX + 8, y1 + 14, I.bottom, 11.5, C['acc-d'], 'start', 700);
  // Sprung statt Normalfluss
  if (I.jump && !raw) p += txt(QF_CX, y1 + 18, '→ weiter bei ' + I.jump, 11.5, C['acc-d'], 'middle', 700);

  const label = (FLOW_TYPES[s.type] || FLOW_TYPES.step).name + ': ' + (s.text || '');
  const sc = scale || 1;
  const head = raw
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(QF_W * sc)}" height="${Math.round(H * sc)}" viewBox="0 0 ${QF_W} ${H}">`
    : `<svg class="qf-svg" width="${QF_W}" height="${H}" viewBox="0 0 ${QF_W} ${H}" role="img" aria-label="${qfEsc(label)}">`;
  return { svg: head + p + '</svg>', h: H };
}

/* Kleine Symbol-Form für die Legende */
function qfMini(type){
  const C = qfColors('css'), m = 'style="fill:', sw = ';stroke-width:1.4px"';
  const S = (f, c) => `${m}${f};stroke:${c}${sw}`;
  let p;
  if (type === 'start') p = `<polygon points="6,2 29,2 24,15 1,15" ${S(C['main-l'], C.main)}/>`;
  else if (type === 'end') p = `<rect x="1" y="2" width="28" height="13" rx="6.5" ${S(C['main-l'], C.main)}/>`;
  else if (type === 'decision') p = `<polygon points="15,1 29,8.5 15,16 1,8.5" ${S(C['acc-l'], C.acc)}/>`;
  else if (type === 'doc') p = `<path d="M1,2 H29 V13 Q22,17 15,13 T1,13 Z" ${S('#fff', C.main)}/>`;
  else if (type === 'sub') p = `<rect x="1" y="2" width="28" height="13" rx="1.5" ${S('#fff', C.main)}/><line x1="5" y1="2" x2="5" y2="15" style="stroke:${C.main};stroke-width:1.2px"/><line x1="25" y1="2" x2="25" y2="15" style="stroke:${C.main};stroke-width:1.2px"/>`;
  else p = `<rect x="1" y="2" width="28" height="13" rx="3" ${S('#fff', C.main)}/>`;
  return `<svg width="30" height="17" viewBox="0 0 30 17" aria-hidden="true">${p}</svg>`;
}

/* Hinweise: Zeilen mit „- “ / „• “ werden zur Aufzählung */
function qfNoteHtml(t){
  let h = '', ul = [];
  const flush = () => { if (ul.length) { h += '<ul>' + ul.map(x => '<li>' + qfEsc(x) + '</li>').join('') + '</ul>'; ul = []; } };
  String(t || '').split('\n').forEach(l => {
    const m = l.match(/^\s*[-•*–]\s+(.*)$/);
    if (m) ul.push(m[1]);
    else { flush(); if (l.trim()) h += '<div>' + qfEsc(l.trim()) + '</div>'; }
  });
  flush();
  return h;
}

/* Verantwortlich: als Plaketten (getrennt an , ; /) */
function qfWhoHtml(t){
  const a = String(t || '').split(/\s*[,;\/]\s*/).map(x => x.trim()).filter(Boolean);
  return a.map(x => '<span class="qf-chip">' + qfEsc(x) + '</span>').join(' ');
}

/* ---------- 2. Anzeige ---------- */
function flowHtml(flow, opt){
  opt = opt || {};
  const f = flowParse(flow);
  if (!f) return '<div class="qf-inv">⚠️ Ablaufdiagramm konnte nicht gelesen werden.</div>';
  const info = qfInfo(f);
  const rows = f.steps.map((s, i) => {
    const I = info[i], sv = qfSvg(s, I, 'css');
    return `<tr class="qf-row qf-t-${s.type}">` +
      `<td class="qf-nr"><span class="qf-num">${I.nr}</span></td>` +
      `<td class="qf-fc">${I.hasIn ? '<div class="qf-ln qf-ln-in"></div>' : ''}${I.hasOut ? '<div class="qf-ln qf-ln-out"></div>' : ''}${sv.svg}</td>` +
      `<td class="qf-who">${qfWhoHtml(s.who)}</td>` +
      `<td class="qf-note">${qfNoteHtml(s.note)}</td></tr>`;
  }).join('');
  const used = Object.keys(FLOW_TYPES).filter(k => f.steps.some(s => s.type === k));
  const legend = `<div class="qf-legend"><b>Legende:</b>${used.map(k => `<span>${qfMini(k)}${qfEsc(FLOW_TYPES[k].name)}</span>`).join('')}</div>`;
  return `<div class="qf${opt.print ? ' qf-print' : ''}">` +
    `<div class="qf-head"><span class="qf-kick">Ablaufdiagramm</span>${f.title ? `<span class="qf-title">${qfEsc(f.title)}</span>` : ''}</div>` +
    `<div class="qf-scroll"><table class="qf-tab"><colgroup><col class="qf-c1"><col class="qf-c2"><col class="qf-c3"><col></colgroup>` +
    `<thead><tr><th class="qf-thnr">Nr.</th><th class="qf-thfc">Ablauf</th><th>Verantwortlich</th><th>Hinweise</th></tr></thead>` +
    `<tbody>${rows}</tbody></table></div>${legend}</div>`;
}

/* ---------- 3. CSS ---------- */
const FLOW_CSS = `
.qm-flow{margin:16px 0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.qm-flow[contenteditable="false"]{position:relative;cursor:default;user-select:none;border-radius:12px;outline:2px dashed transparent;outline-offset:4px;transition:outline-color .15s}
.qm-flow[contenteditable="false"]:hover{outline-color:var(--acc,#b8975a)}
.qf{color:var(--text,#1d2433);font-size:14px;line-height:1.45}
.qf-head{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;margin:0 0 8px}
.qf-kick{font-size:11px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--acc-d,#86672c);background:var(--acc-l,#f7efdf);border:1px solid #ecdcbc;padding:2px 9px;border-radius:20px}
.qf-title{font-size:17px;font-weight:700;color:var(--main,#1f4d3a)}
.qf-scroll{overflow-x:auto;border:1px solid var(--line,#d9e2dc);border-radius:10px;background:#fff}
.qf-tab{width:100%;min-width:640px;border-collapse:separate;border-spacing:0;table-layout:fixed;margin:0;font-size:14px}
.qf-tab .qf-c1{width:50px}.qf-tab .qf-c2{width:300px}.qf-tab .qf-c3{width:22%}
.qf-tab th{background:var(--main,#1f4d3a);color:#fff;font-weight:600;font-size:13px;text-align:left;padding:8px 12px;letter-spacing:.02em;border:0}
.qf-tab th.qf-thnr,.qf-tab th.qf-thfc{text-align:center}
.qf-tab td{border:0;border-top:1px solid var(--line,#d9e2dc);padding:8px 12px;vertical-align:middle;background:#fff}
.qf-tab tbody tr:first-child td{border-top:0}
.qf-tab td.qf-nr{text-align:center;padding:8px 4px}
.qf-tab td.qf-fc{position:relative;padding:0;border-top:0;background:#f7faf8;border-left:1px solid var(--line,#d9e2dc);border-right:1px solid var(--line,#d9e2dc)}
.qf-ln{position:absolute;left:107px;width:0;border-left:2px solid var(--main,#1f4d3a)}
.qf-ln-in{top:0;bottom:50%}.qf-ln-out{top:50%;bottom:0}
.qf-svg{display:block;position:relative;width:300px;height:auto;overflow:visible}
.qf-num{display:inline-flex;align-items:center;justify-content:center;min-width:28px;height:28px;padding:0 4px;border-radius:14px;border:2px solid var(--main,#1f4d3a);color:var(--main,#1f4d3a);font-weight:700;font-size:13px;background:#fff}
.qf-t-decision .qf-num{border-color:var(--acc,#b8975a);color:var(--acc-d,#86672c)}
.qf-chip{display:inline-block;background:var(--main-l,#e6f0ea);color:var(--main,#1f4d3a);border-radius:12px;padding:2px 10px;font-size:13px;font-weight:600;margin:2px 0;white-space:nowrap}
.qf-note{color:var(--text,#1d2433);font-size:13.5px}
.qf-note ul{margin:2px 0;padding-left:18px}.qf-note li{margin:1px 0}
.qf-note div+div,.qf-note div+ul,.qf-note ul+div{margin-top:3px}
.qf-legend{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;font-size:12px;color:var(--muted,#6b7280);margin:7px 2px 0}
.qf-legend b{font-weight:600}
.qf-legend span{display:inline-flex;align-items:center;gap:5px}
.qf-inv{border:1px dashed #e0a39b;background:#fff6f5;color:#b42318;border-radius:8px;padding:10px 14px;font-size:14px}
.qf-tools{display:flex;justify-content:flex-end;gap:8px;margin:0 0 -30px;position:relative;z-index:2}
.qf-tbtn{font:inherit;font-size:14px;border:1px solid var(--line,#d9e2dc);background:#fff;color:var(--main,#1f4d3a);border-radius:8px;padding:5px 11px;cursor:pointer;box-shadow:0 1px 3px rgba(0,0,0,.08);width:auto}
.qf-tbtn:hover{background:var(--main-l,#e6f0ea)}
.qf-tbtn.qf-del{color:#b42318}
.qf-tbtn.qf-del:hover{background:#fde8e6}
.qf-print .qf-scroll{overflow:visible}
.qf-print .qf-tab{min-width:0}
.qf-print .qf-tab .qf-c3{width:19%}
.qf-print .qf-tab tr,.qf-print .qf-head{break-inside:avoid;page-break-inside:avoid}
.qf-print .qf-head{break-after:avoid;page-break-after:avoid}
@media print{
  .qf-tools{display:none!important}
  .qm-flow[contenteditable="false"]{outline:0}
  .qf-scroll{overflow:visible}
  .qf-tab{min-width:0!important}
  .qf-tab tr{break-inside:avoid;page-break-inside:avoid}
  .qf-tab thead{display:table-header-group}
}
/* ---- Bearbeitungsfenster ---- */
.qf-ed{font-size:16px;color:var(--text,#1d2433)}
.qf-ed input,.qf-ed select,.qf-ed textarea{font:inherit;font-size:16px;padding:9px 11px;border:1px solid #c9d2cc;border-radius:8px;background:#fff;color:inherit;width:100%;box-sizing:border-box}
.qf-ed input:focus,.qf-ed select:focus,.qf-ed textarea:focus{outline:2px solid var(--main,#1f4d3a);outline-offset:0;border-color:var(--main,#1f4d3a)}
.qf-ed textarea{min-height:0;resize:vertical}
.qf-help{background:var(--main-l,#e6f0ea);border-left:4px solid var(--main,#1f4d3a);border-radius:8px;padding:10px 14px;font-size:15px;margin:0 0 14px;line-height:1.5}
.qf-err{background:#fde8e6;color:#b42318;border:1px solid #f0c7c2;border-radius:8px;padding:10px 14px;font-weight:600;margin:0 0 12px}
.qf-undo{background:#fff8e6;border:1px solid #ecdcbc;border-radius:8px;padding:8px 12px;margin:8px 0;display:flex;gap:10px;align-items:center;justify-content:space-between;font-size:15px}
.qf-lbl{display:block;font-size:14px;font-weight:600;color:var(--text,#1d2433);margin:0 0 4px}
.qf-lbl small{font-weight:400;color:var(--muted,#6b7280)}
.qf-card{display:grid;grid-template-columns:40px 1fr;gap:12px;border:1px solid var(--line,#d9e2dc);border-left:5px solid var(--main,#1f4d3a);border-radius:10px;padding:12px 14px;margin:12px 0;background:#fff}
.qf-card.qf-k-decision{border-left-color:var(--acc,#b8975a)}
.qf-card.qf-k-end,.qf-card.qf-k-start{background:#fbfdfc}
.qf-card .qf-num{margin-top:4px}
.qf-ctop{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}
.qf-ctop select{width:auto;min-width:240px;flex:1 1 240px;max-width:340px;font-weight:600}
.qf-ctop .qf-sp{flex:1 1 0}
.qf-ibtn{width:40px;height:40px;border:1px solid var(--line,#d9e2dc);background:#fff;border-radius:8px;cursor:pointer;font-size:16px;line-height:1;padding:0;display:inline-flex;align-items:center;justify-content:center}
.qf-ibtn:hover:not([disabled]){background:var(--main-l,#e6f0ea)}
.qf-ibtn[disabled]{opacity:.35;cursor:not-allowed}
.qf-ibtn.qf-x:hover:not([disabled]){background:#fde8e6}
.qf-f{margin-bottom:10px}
.qf-grid2{display:grid;grid-template-columns:1fr 1.5fr;gap:12px}
@media (max-width:680px){.qf-grid2{grid-template-columns:1fr}.qf-card{grid-template-columns:1fr}}
.qf-br{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:#fbf7ee;border:1px solid #f0e4cb;border-radius:8px;padding:8px 10px;margin-top:8px}
.qf-br .qf-brl{font-weight:600;white-space:nowrap}
.qf-br select{flex:1 1 260px;width:auto}
.qf-br input.qf-lab{width:110px;flex:0 0 110px}
.qf-brh{font-size:13px;color:var(--muted,#6b7280);margin-top:5px}
.qf-ed .qf-badf{border-color:#b42318!important;background:#fff6f5}
.qf-add{font:inherit;font-size:16px;width:100%;padding:12px;border:2px dashed #b9cbbf;border-radius:10px;background:#fbfdfc;color:var(--main,#1f4d3a);cursor:pointer;font-weight:600}
.qf-add:hover:not([disabled]){background:var(--main-l,#e6f0ea)}
.qf-add[disabled]{opacity:.5;cursor:not-allowed}
.qf-prevh{margin:22px 0 8px;font-weight:700;font-size:16px;color:var(--main,#1f4d3a);border-top:1px solid var(--line,#d9e2dc);padding-top:14px}
.qf-prevh span{font-weight:400;font-size:14px;color:var(--muted,#6b7280)}
.qf-prev{background:#fff}
`;

/* ---------- 4. Rendern im Dokument ---------- */
function renderFlows(root, opt){
  opt = opt || {};
  root = root || document;
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('div.qm-flow[data-flow]').forEach(el => qfRenderOne(el, opt));
}

function qfRenderOne(el, opt){
  const f = flowParse(el.getAttribute('data-flow'));
  let h = f ? flowHtml(f, { print: !!opt.print }) : '<div class="qf-inv">⚠️ Ablaufdiagramm konnte nicht gelesen werden.</div>';
  if (opt.edit) {
    el.setAttribute('contenteditable', 'false');
    h = '<div class="qf-tools"><button type="button" class="qf-tbtn" data-qf="edit">✏️ Ablauf bearbeiten</button>' +
        '<button type="button" class="qf-tbtn qf-del" data-qf="del">🗑️ Entfernen</button></div>' + h;
  }
  el.innerHTML = h;
  if (opt.edit && !el._qfBound) {
    el._qfBound = true;
    // Mausdruck auf die Knöpfe soll die Textauswahl im Editor nicht verändern
    el.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('[data-qf]')) e.preventDefault(); });
    const changed = () => { if (typeof window.onFlowChanged === 'function') window.onFlowChanged(); };
    const edit = () => flowEditDlg(flowParse(el.getAttribute('data-flow')), nf => {
      el.setAttribute('data-flow', JSON.stringify(nf));
      qfRenderOne(el, opt);
      changed();
    });
    el.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-qf]');
      if (!b || !el.contains(b)) return;
      e.preventDefault(); e.stopPropagation();
      if (b.getAttribute('data-qf') === 'edit') edit();
      else dialog('Ablaufdiagramm entfernen?', '<p style="margin-top:0">Soll dieses Ablaufdiagramm wirklich aus dem Kapitel entfernt werden?</p>', [
        ['Abbrechen', 'ghost', closeDlg],
        ['🗑️ Entfernen', 'gold', () => { closeDlg(); el.remove(); changed(); }]
      ]);
    });
    // Doppelklick auf das Diagramm öffnet ebenfalls das Bearbeitungsfenster
    el.addEventListener('dblclick', e => { if (!(e.target.closest && e.target.closest('[data-qf]'))) { e.preventDefault(); edit(); } });
  }
}

/* Für das Speichern: gerenderten Inhalt aus den Diagramm-Blöcken entfernen (nur data-flow bleibt) */
function flowsClean(html){
  html = String(html || '');
  if (html.indexOf('qm-flow') < 0) return html;
  const t = document.createElement('template');
  t.innerHTML = html;
  t.content.querySelectorAll('div.qm-flow').forEach(el => {
    const d = document.createElement('div');
    d.className = 'qm-flow';
    d.setAttribute('data-flow', el.getAttribute('data-flow') || '');
    el.replaceWith(d);
  });
  return t.innerHTML;
}

/* ---------- 5. Statisches HTML für Druck/PDF ---------- */
function flowsStatic(html, opt){
  html = String(html || '');
  if (html.indexOf('qm-flow') < 0) return html;
  const t = document.createElement('template');
  t.innerHTML = html;
  t.content.querySelectorAll('div.qm-flow').forEach(el => {
    const d = document.createElement('div');
    d.className = 'qm-flow';
    d.innerHTML = flowHtml(el.getAttribute('data-flow'), Object.assign({}, opt || {}, { print: true }));
    el.replaceWith(d);
  });
  return t.innerHTML;
}

/* ---------- 6. Word-Export: Diagramm als Tabelle mit PNG-Bildern ---------- */
function qfPng(svg, w, h){
  return new Promise(resolve => {
    let done = false;
    const fin = v => { if (!done) { done = true; resolve(v); } };
    setTimeout(() => fin(''), 4000);
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const x = c.getContext('2d');
          x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
          x.drawImage(img, 0, 0, w, h);
          fin(c.toDataURL('image/png'));
        } catch (e) { fin(''); }
      };
      img.onerror = () => fin('');
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    } catch (e) { fin(''); }
  });
}

async function qfWordBlock(raw){
  const f = flowParse(raw);
  if (!f) return '<p><i>Ablaufdiagramm konnte nicht gelesen werden.</i></p>';
  const info = qfInfo(f);
  const dispW = Math.min(QF_WORD_W, QF_W), sc = 2 * dispW / QF_W;   // doppelte Auflösung
  let rows = '';
  for (let i = 0; i < f.steps.length; i++) {
    const s = f.steps[i], I = info[i];
    const sv = qfSvg(s, I, 'raw', sc);
    const png = await qfPng(sv.svg, Math.round(QF_W * sc), Math.round(sv.h * sc));
    const notes = [];
    if (I.from.length) notes.push('↩ Zulauf von Schritt ' + I.from.join(', '));
    if (I.side) { notes.push(I.side.label + ' → weiter bei Schritt ' + I.side.nr); if (I.hasOut) notes.push(I.other + ' → nächster Schritt'); }
    if (I.jump) notes.push('→ weiter bei Schritt ' + I.jump);
    const cell = (png ? `<p style="text-align:center"><img src="${png}" width="${dispW}" alt="${qfEsc((FLOW_TYPES[s.type] || FLOW_TYPES.step).name + ': ' + s.text)}"></p>`
                      : `<p style="text-align:center"><b>${qfEsc((FLOW_TYPES[s.type] || FLOW_TYPES.step).sym + ' ' + s.text)}</b></p>`) +
      notes.map(n => `<p style="text-align:center"><i>${qfEsc(n)}</i></p>`).join('');
    const note = qfNoteHtml(s.note).replace(/<div>/g, '<p>').replace(/<\/div>/g, '</p>');
    rows += `<tr><td style="text-align:center"><b>${I.nr}</b></td><td>${cell}</td><td>${qfEsc(s.who)}</td><td>${note}</td></tr>`;
  }
  return `<p><b>${qfEsc(f.title || 'Ablaufdiagramm')}</b></p><table><thead><tr><th>Nr.</th><th>Ablauf</th><th>Verantwortlich</th><th>Hinweise</th></tr></thead><tbody>${rows}</tbody></table>`;
}

async function flowsForWord(html){
  html = String(html || '');
  if (html.indexOf('qm-flow') < 0) return html;
  try {
    const t = document.createElement('template');
    t.innerHTML = html;
    for (const el of [...t.content.querySelectorAll('div.qm-flow')]) {
      const t2 = document.createElement('template');
      t2.innerHTML = await qfWordBlock(el.getAttribute('data-flow'));
      el.replaceWith(t2.content);
    }
    return t.innerHTML;
  } catch (e) {
    return html;
  }
}

/* ---------- 8. Neuer Block zum Einfügen ---------- */
function qfDefaultFlow(){
  return { title: '', steps: [
    { id: qfNewId(), type: 'start', text: '', who: '', note: '' },
    { id: qfNewId(), type: 'step', text: '', who: '', note: '' },
    { id: qfNewId(), type: 'end', text: '', who: '', note: '' }
  ] };
}
function flowNewBlockHtml(flow){
  const f = flowParse(flow) || qfDefaultFlow();
  return '<div class="qm-flow" data-flow="' + qfEsc(JSON.stringify(f)) + '"></div>';
}

/* ---------- 7. Bearbeitungsfenster ---------- */
function flowEditDlg(flow, onSave){
  const f0 = flowParse(flow);
  const E = f0 ? JSON.parse(JSON.stringify(f0)) : qfDefaultFlow();
  if (!f0) { E.steps[0].text = ''; }
  let undo = null;   // { msg, snapshot } – letzter löschbarer Schritt

  const html = `<div class="qf-ed" id="qfEd">
    <div class="qf-help"><b>So funktioniert’s:</b> Jede Karte ist ein Schritt des Ablaufs – von oben nach unten.
      Wählen Sie die <b>Art</b> (z. B. Tätigkeit oder Entscheidung), schreiben Sie kurz, <b>was</b> passiert, und <b>wer</b> es macht.
      Mit ▲ ▼ verschieben, mit ➕ einen Schritt darunter einfügen, mit 🗑️ löschen. Unten sehen Sie sofort die <b>Vorschau</b>.</div>
    <div class="qf-err" id="qfErr" hidden></div>
    <div class="qf-f"><label class="qf-lbl" for="qfTitle">Überschrift des Ablaufs <small>(z. B. „Ablauf Defektur“)</small></label>
      <input id="qfTitle" data-k="title" maxlength="150" value="${qfEsc(E.title)}" placeholder="z. B. Ablauf Defektur"></div>
    <div id="qfUndo"></div>
    <div id="qfList"></div>
    <button type="button" class="qf-add" data-act="addEnd">➕ Neuen Schritt am Ende hinzufügen</button>
    <div class="qf-prevh">👁️ Vorschau <span>– so erscheint der Ablauf im Handbuch</span></div>
    <div class="qf-prev" id="qfPrev"></div>
  </div>`;

  const short = t => { const a = Array.from(String(t || '').replace(/\s+/g, ' ').trim()); return a.length ? (a.length > 40 ? a.slice(0, 40).join('') + '…' : a.join('')) : '(noch ohne Text)'; };
  const optLabel = j => 'Schritt ' + (j + 1) + ': ' + short(E.steps[j].text);
  const targets = (cur, i, def) => `<option value="">${qfEsc(def)}</option>` +
    E.steps.map((t, j) => j === i ? '' : `<option value="${qfEsc(t.id)}" data-t="${qfEsc(t.id)}"${t.id === cur ? ' selected' : ''}>↪ Sprung zu ${qfEsc(optLabel(j))}</option>`).join('');

  const card = (s, i) => {
    const n = E.steps.length, last = i === n - 1;
    const nextDef = last ? 'Ablauf endet hier (kein weiterer Schritt)' : 'weiter mit dem nächsten Schritt (' + (i + 2) + ')';
    const types = Object.keys(FLOW_TYPES).map(k => `<option value="${k}"${s.type === k ? ' selected' : ''}>${FLOW_TYPES[k].sym}  ${qfEsc(FLOW_TYPES[k].name)}</option>`).join('');
    let br = '';
    if (s.type === 'decision') {
      const row = (k, lk, def) => `<div class="qf-br"><span class="qf-brl">Bei Antwort</span>
        <input class="qf-lab" data-k="${lk}" data-i="${i}" maxlength="20" value="${qfEsc(s[lk] || def)}" aria-label="Beschriftung der Antwort ${def}">
        <span class="qf-brl">:</span>
        <select data-k="${k}" data-i="${i}" aria-label="Wohin bei ${def}?">${targets(s[k], i, nextDef)}</select></div>`;
      br = row('yes', 'yesLabel', 'Ja') + row('no', 'noLabel', 'Nein') +
        '<div class="qf-brh">ℹ️ Nur <b>eine</b> Antwort kann zu einem anderen Schritt springen – die andere führt immer zum nächsten Schritt.</div>';
    } else if (s.type !== 'end') {
      br = `<div class="qf-br"><span class="qf-brl">Danach:</span><select data-k="next" data-i="${i}" aria-label="Was kommt danach?">${targets(s.next, i, nextDef)}</select></div>`;
    }
    return `<div class="qf-card qf-k-${s.type}" data-card="${i}">
      <div><span class="qf-num">${i + 1}</span></div>
      <div>
        <div class="qf-ctop">
          <select data-k="type" data-i="${i}" aria-label="Art des Schritts ${i + 1}">${types}</select>
          <span class="qf-sp"></span>
          <button type="button" class="qf-ibtn" data-act="up" data-i="${i}" title="Nach oben verschieben" aria-label="Nach oben"${i === 0 ? ' disabled' : ''}>▲</button>
          <button type="button" class="qf-ibtn" data-act="down" data-i="${i}" title="Nach unten verschieben" aria-label="Nach unten"${last ? ' disabled' : ''}>▼</button>
          <button type="button" class="qf-ibtn" data-act="ins" data-i="${i}" title="Neuen Schritt darunter einfügen" aria-label="Schritt darunter einfügen"${n >= FLOW_MAX ? ' disabled' : ''}>➕</button>
          <button type="button" class="qf-ibtn qf-x" data-act="del" data-i="${i}" title="Diesen Schritt löschen" aria-label="Schritt löschen">🗑️</button>
        </div>
        <div class="qf-f"><label class="qf-lbl" for="qfT${i}">Was passiert? <small>(Pflichtfeld, kurz und klar)</small></label>
          <textarea id="qfT${i}" data-k="text" data-i="${i}" rows="2" maxlength="160" placeholder="${s.type === 'decision' ? 'z. B. Ist die Prüfung in Ordnung?' : s.type === 'start' ? 'z. B. Lieferung trifft ein' : s.type === 'end' ? 'z. B. Vorgang abgeschlossen' : 'z. B. Ware auf Beschädigung prüfen'}">${qfEsc(s.text)}</textarea></div>
        <div class="qf-grid2">
          <div><label class="qf-lbl" for="qfW${i}">Verantwortlich <small>(z. B. APO, PTA)</small></label>
            <input id="qfW${i}" data-k="who" data-i="${i}" maxlength="60" value="${qfEsc(s.who)}"></div>
          <div><label class="qf-lbl" for="qfN${i}">Hinweise <small>(Zeilen mit „- “ werden Aufzählungspunkte)</small></label>
            <textarea id="qfN${i}" data-k="note" data-i="${i}" rows="2" maxlength="600">${qfEsc(s.note)}</textarea></div>
        </div>
        ${br}
      </div></div>`;
  };

  let root, list, prev, errBox, undoBox, addBtn;
  const draw = () => {
    list.innerHTML = E.steps.map(card).join('');
    addBtn.disabled = E.steps.length >= FLOW_MAX;
    undoBox.innerHTML = undo ? `<div class="qf-undo"><span>${qfEsc(undo.msg)}</span><button type="button" class="qf-tbtn" data-act="undo">↶ Rückgängig</button></div>` : '';
  };
  const preview = () => { prev.innerHTML = flowHtml(E, {}); };
  const snap = () => JSON.parse(JSON.stringify(E));
  const fixType = s => {
    // Felder an die neue Art anpassen
    if (s.type === 'decision') { if (s.next) { s.no = s.next; delete s.yes; } delete s.next; }
    else {
      const j = s.no || s.yes;
      delete s.yes; delete s.no; delete s.yesLabel; delete s.noLabel;
      if (s.type === 'end') delete s.next; else if (j && !s.next) s.next = j;
    }
  };

  const save = () => {
    const bad = [];
    root.querySelectorAll('.qf-badf').forEach(x => x.classList.remove('qf-badf'));
    E.title = qfStr(E.title, 150);
    E.steps.forEach((s, i) => { if (!qfStr(s.text, 160)) { bad.push(i + 1); const t = root.querySelector('#qfT' + i); if (t) t.classList.add('qf-badf'); } });
    let msg = '';
    if (E.steps.length < 2) msg = 'Ein Ablauf braucht mindestens 2 Schritte.';
    else if (bad.length) msg = (bad.length === 1 ? 'Bei Schritt ' + bad[0] + ' fehlt' : 'Bei den Schritten ' + bad.join(', ') + ' fehlt') + ' noch der Text („Was passiert?“).';
    if (msg) {
      errBox.textContent = '⚠️ ' + msg;
      errBox.hidden = false;
      errBox.scrollIntoView({ block: 'nearest' });
      const t = root.querySelector('.qf-badf'); if (t) t.focus();
      return;
    }
    const out = snap();
    out.steps.forEach(s => {
      if (s.yesLabel === 'Ja') delete s.yesLabel;
      if (s.noLabel === 'Nein') delete s.noLabel;
    });
    const res = flowParse(out);
    if (!res) { errBox.textContent = '⚠️ Der Ablauf konnte nicht gespeichert werden.'; errBox.hidden = false; return; }
    closeDlg();
    if (typeof onSave === 'function') onSave(res);
  };

  dialog(f0 ? 'Ablaufdiagramm bearbeiten' : 'Neues Ablaufdiagramm', html, [['Abbrechen', 'ghost', closeDlg], ['✔ Übernehmen', 'gold', save]], true);
  root = document.getElementById('qfEd');
  list = root.querySelector('#qfList'); prev = root.querySelector('#qfPrev');
  errBox = root.querySelector('#qfErr'); undoBox = root.querySelector('#qfUndo'); addBtn = root.querySelector('[data-act="addEnd"]');
  draw(); preview();

  // Texteingaben: nur Daten + Vorschau aktualisieren (Fokus bleibt erhalten)
  root.addEventListener('input', e => {
    const el = e.target, k = el.getAttribute('data-k');
    if (!k || el.tagName === 'SELECT') return;
    if (k === 'title') E.title = el.value;
    else {
      const s = E.steps[+el.getAttribute('data-i')];
      if (!s) return;
      s[k] = el.value;
      if (k === 'text') {
        el.classList.remove('qf-badf');
        const j = E.steps.indexOf(s);
        root.querySelectorAll(`option[data-t="${CSS.escape(s.id)}"]`).forEach(o => { o.textContent = '↪ Sprung zu ' + optLabel(j); });
      }
    }
    preview();
  });
  // Auswahllisten: Art / Sprungziele
  root.addEventListener('change', e => {
    const el = e.target, k = el.getAttribute('data-k');
    if (!k || el.tagName !== 'SELECT') return;
    const s = E.steps[+el.getAttribute('data-i')];
    if (!s) return;
    if (k === 'type') { s.type = FLOW_TYPES.hasOwnProperty(el.value) ? el.value : 'step'; fixType(s); }
    else {
      if (el.value) s[k] = el.value; else delete s[k];
      // nur eine Antwort darf springen
      if (k === 'yes' && el.value) delete s.no;
      if (k === 'no' && el.value) delete s.yes;
    }
    draw(); preview();
    const again = root.querySelector(`[data-k="${k}"][data-i="${el.getAttribute('data-i')}"]`);
    if (again) again.focus();
  });
  // Knöpfe
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const act = b.getAttribute('data-act'), i = +b.getAttribute('data-i');
    let focusSel = null;
    if (act === 'up' && i > 0) { [E.steps[i - 1], E.steps[i]] = [E.steps[i], E.steps[i - 1]]; focusSel = `[data-act="up"][data-i="${i - 1}"]`; }
    else if (act === 'down' && i < E.steps.length - 1) { [E.steps[i + 1], E.steps[i]] = [E.steps[i], E.steps[i + 1]]; focusSel = `[data-act="down"][data-i="${i + 1}"]`; }
    else if ((act === 'ins' || act === 'addEnd') && E.steps.length < FLOW_MAX) {
      const at = act === 'ins' ? i + 1 : E.steps.length;
      E.steps.splice(at, 0, { id: qfNewId(), type: 'step', text: '', who: '', note: '' });
      focusSel = '#qfT' + at;
    } else if (act === 'del' && E.steps[i]) {
      const before = snap(), gone = E.steps[i];
      E.steps.splice(i, 1);
      // Sprünge auf den gelöschten Schritt entfernen
      E.steps.forEach(s => { ['yes', 'no', 'next'].forEach(k => { if (s[k] === gone.id) delete s[k]; }); });
      undo = { msg: 'Schritt ' + (i + 1) + (gone.text ? ' („' + short(gone.text) + '“)' : '') + ' wurde gelöscht.', snapshot: before };
    } else if (act === 'undo' && undo) {
      E.title = undo.snapshot.title; E.steps = undo.snapshot.steps; undo = null;
    } else return;
    if (act !== 'del' && act !== 'undo') undo = null;
    errBox.hidden = true;
    draw(); preview();
    const fe = focusSel && root.querySelector(focusSel);
    if (fe) { fe.focus(); if (fe.scrollIntoView) fe.scrollIntoView({ block: 'nearest' }); }
  });
}
