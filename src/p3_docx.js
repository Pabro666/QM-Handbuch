/* ============================================================
   INHALTE SÄUBERN (nur erlaubte Formatierungen – nichts Ausführbares)
   ============================================================ */
const ALLOWED = { H2:1, H3:1, H4:1, P:1, BR:1, B:1, STRONG:1, I:1, EM:1, U:1, S:1, SUP:1, SUB:1, UL:1, OL:1, LI:1, TABLE:1, THEAD:1, TBODY:1, TR:1, TD:1, TH:1, A:1, IMG:1, BLOCKQUOTE:1, HR:1 };
const DROP = { SCRIPT:1, STYLE:1, IFRAME:1, OBJECT:1, EMBED:1, NOSCRIPT:1, TEMPLATE:1, SVG:1, MATH:1, META:1, LINK:1, TITLE:1, HEAD:1, BUTTON:1, INPUT:1, SELECT:1, TEXTAREA:1, FORM:1, VIDEO:1, AUDIO:1, CANVAS:1 };
const RENAME = { H1: 'H2', H5: 'H4', H6: 'H4', DIV: 'P', SECTION: 'P', ARTICLE: 'P', HEADER: 'P', FOOTER: 'P', PRE: 'P', CAPTION: 'P', DL: 'P', DT: 'P', DD: 'P', CENTER: 'P' };
function safeUrl(u){ u = String(u || '').trim(); return /^(https?:|mailto:|file:)/i.test(u) ? u : ''; }
function safeImg(u){ u = String(u || '').trim(); return /^data:image\/(png|jpe?g|gif|webp|bmp);base64,[a-z0-9+/=\s]+$/i.test(u) ? u : ''; }
function sanitizeHtml(html){
  const doc = new DOMParser().parseFromString('<body>' + String(html || '') + '</body>', 'text/html');
  const out = document.createElement('div');
  const walk = (src, dst) => {
    for (const n of [...src.childNodes]) {
      if (n.nodeType === 3) { dst.appendChild(document.createTextNode(n.nodeValue)); continue; }
      if (n.nodeType !== 1) continue;
      let tag = n.tagName.toUpperCase();
      if (DROP[tag]) continue;
      if (n.classList && n.classList.contains('ph')) tag = 'MARKPH';
      // Ablaufdiagramm: nur die (geprüften) Daten behalten, die Anzeige wird neu gezeichnet
      if (tag === 'DIV' && n.classList && n.classList.contains('qm-flow')) {
        const f = typeof flowParse === 'function' ? flowParse(n.getAttribute('data-flow')) : null;
        if (f) { const e = document.createElement('div'); e.className = 'qm-flow'; e.setAttribute('data-flow', JSON.stringify(f)); dst.appendChild(e); }
        continue;
      }
      // Automatische Mitarbeiterliste: nur den leeren Platzhalter behalten
      if (tag === 'DIV' && n.classList && n.classList.contains('qm-staff')) { const e = document.createElement('div'); e.className = 'qm-staff'; dst.appendChild(e); continue; }
      tag = RENAME[tag] || tag;
      // Word-Einfügen: fett/kursiv über style
      const st = (n.getAttribute && n.getAttribute('style') || '').toLowerCase();
      if (tag === 'MARKPH') { const s = document.createElement('span'); s.className = 'ph'; walk(n, s); dst.appendChild(s); continue; }
      if (!ALLOWED[tag]) {
        let target = dst;
        if (/font-weight:\s*(bold|[6-9]00)/.test(st)) { const b = document.createElement('b'); dst.appendChild(b); target = b; }
        if (/font-style:\s*italic/.test(st)) { const i = document.createElement('i'); target.appendChild(i); target = i; }
        if (/text-decoration[^;]*underline/.test(st)) { const u = document.createElement('u'); target.appendChild(u); target = u; }
        walk(n, target); continue;
      }
      const e = document.createElement(tag);
      if (tag === 'A') { const h = safeUrl(n.getAttribute('href')); if (!h) { walk(n, dst); continue; } e.setAttribute('href', h); e.setAttribute('target', '_blank'); e.setAttribute('rel', 'noopener'); }
      if (tag === 'IMG') { const s = safeImg(n.getAttribute('src')); if (!s) continue; e.setAttribute('src', s); const al = n.getAttribute('alt'); if (al) e.setAttribute('alt', al.slice(0, 200));
        for (const a of ['width', 'height']) { const v = parseInt(n.getAttribute(a), 10); if (v > 0 && v < 5000) e.setAttribute(a, v); } }
      if (tag === 'TD' || tag === 'TH') for (const a of ['colspan', 'rowspan']) { const v = parseInt(n.getAttribute(a), 10); if (v > 1 && v < 100) e.setAttribute(a, v); }
      if (tag === 'OL') { const v = parseInt(n.getAttribute('start'), 10); if (v > 1 && v < 100000) e.setAttribute('start', v); const ty = n.getAttribute('type'); if (/^[aAiI]$/.test(ty || '')) e.setAttribute('type', ty); }
      if (tag === 'P' || tag === 'H2' || tag === 'H3' || tag === 'H4' || tag === 'TD' || tag === 'TH') { const m = st.match(/text-align:\s*(center|right|justify)/) || [null, n.getAttribute('align')]; if (m[1] && /^(center|right|justify)$/.test(m[1])) e.setAttribute('style', 'text-align:' + m[1]); }
      walk(n, e); dst.appendChild(e);
    }
  };
  walk(doc.body, out);
  // Aufräumen: leere Absätze am Anfang/Ende, P innerhalb von P vermeiden
  out.querySelectorAll('p p, h2 p, h3 p, h4 p, li p').forEach(p => { const f = document.createDocumentFragment(); while (p.firstChild) f.appendChild(p.firstChild); if (p.nextSibling) f.appendChild(document.createElement('br')); p.replaceWith(f); });
  while (out.firstChild && isBlankNode(out.firstChild)) out.firstChild.remove();
  while (out.lastChild && isBlankNode(out.lastChild)) out.lastChild.remove();
  return out.innerHTML;
}
function isBlankNode(n){ if (n.nodeType === 3) return !n.nodeValue.trim(); if (n.nodeType !== 1) return true; if (n.classList && (n.classList.contains('qm-flow') || n.classList.contains('qm-staff'))) return false; if (n.tagName === 'IMG' || n.tagName === 'HR' || n.tagName === 'TABLE') return false; return !n.textContent.trim() && !n.querySelector('img,table,hr'); }
function htmlText(html){ const d = document.createElement('div'); d.innerHTML = html || ''; return d.textContent || ''; }
/* Texte aus Ablaufdiagrammen (für die Suche) */
function flowsText(html){
  if (!html || String(html).indexOf('qm-flow') < 0 || typeof flowParse !== 'function') return '';
  const d = document.createElement('div'); d.innerHTML = html; let t = '';
  d.querySelectorAll('div.qm-flow').forEach(el => { const f = flowParse(el.getAttribute('data-flow')); if (f) t += ' ' + f.title + ' ' + f.steps.map(s => s.text + ' ' + s.who + ' ' + s.note).join(' '); });
  return t.replace(/\s+/g, ' ');
}

/* ============================================================
   ZIP lesen und schreiben (Word-Dateien sind ZIP-Archive) – ohne fremde Bibliotheken
   ============================================================ */
async function unzip(buf){
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('Die Datei ist keine gültige Word-Datei (.docx).');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  const files = {}, dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Die Word-Datei ist beschädigt.');
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    files[dec.decode(u8.subarray(p + 46, p + 46 + nlen))] = { method, csize, off };
    p += 46 + nlen + xlen + clen;
  }
  const z = {
    names: Object.keys(files),
    async get(name){
      const f = files[name]; if (!f) return null;
      const start = f.off + 30 + dv.getUint16(f.off + 26, true) + dv.getUint16(f.off + 28, true);
      const raw = u8.subarray(start, start + f.csize);
      if (f.method === 0) return raw.slice();
      if (f.method === 8) return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      throw new Error('Packverfahren der Word-Datei wird nicht unterstützt.');
    },
    async text(name){ const b = await z.get(name); return b ? dec.decode(b) : null; }
  };
  return z;
}
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8){ let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
/* entries: [{ name, data: Uint8Array | string }] → Blob (ZIP, ungepackt – von Word, Windows und allen Programmen lesbar) */
function makeZip(entries){
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const now = new Date(), dt = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dd = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const used = new Set();
  for (const en of entries) {
    let name = en.name; let i = 2; while (used.has(name.toLowerCase())) { name = en.name.replace(/(\.[^.\/]+)?$/, m => ' (' + i++ + ')' + m); } used.add(name.toLowerCase());
    const nm = enc.encode(name), data = typeof en.data === 'string' ? enc.encode(en.data) : en.data, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
    parts.push(h.buffer, nm, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
    central.push(c.buffer, nm);
    off += 30 + nm.length + data.length;
  }
  const csz = central.reduce((s, x) => s + x.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, csz, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}

/* ============================================================
   WORD (.docx) EINLESEN → HTML
   ============================================================ */
const IMG_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' };
function kids(el, name){ const r = []; if (el) for (const c of el.childNodes) if (c.nodeType === 1 && (!name || c.localName === name)) r.push(c); return r; }
function kid(el, name){ if (el) for (const c of el.childNodes) if (c.nodeType === 1 && c.localName === name) return c; return null; }
function desc(el, name){ return el ? [...el.getElementsByTagName('*')].filter(x => x.localName === name) : []; }
/* Zeichen aus den Schriften Wingdings / Symbol → normale Unicode-Zeichen (sonst leere Kästchen) */
const WINGDINGS = { 0x20: ' ', 0x46: '☞', 0x4a: '☺', 0x4b: '😐', 0x4c: '☹', 0x6c: '●', 0x6e: '■', 0x6f: '□', 0x70: '◻', 0x71: '❑', 0x72: '❒', 0x75: '◆', 0x76: '❖', 0x77: '⬥', 0x9f: '•', 0xa7: '▪', 0xa8: '◻', 0xd8: '➢', 0xe0: '➔', 0xe8: '➔', 0xf0: '⇨', 0xfb: '✗', 0xfc: '✓', 0xfd: '☒', 0xfe: '☑' };
const SYMBOLF = { 0x20: ' ', 0xb7: '•', 0xae: '→', 0xac: '←', 0xde: '⇒', 0xdb: '⇔', 0xb3: '≥', 0xa3: '≤', 0xb1: '±', 0xb0: '°', 0xd7: '×', 0x6d: 'μ', 0x61: 'α', 0x62: 'β', 0x44: 'Δ', 0xa5: '∞', 0xb9: '≠', 0xbb: '≈' };
function symChar(code, font){
  font = (font || '').toLowerCase(); const c = code >= 0xf000 && code <= 0xf0ff ? code - 0xf000 : code;
  const map = font.startsWith('wingdings') ? WINGDINGS : font === 'symbol' ? SYMBOLF : null;
  if (map) return map[c] || (code >= 0xf000 ? '•' : String.fromCharCode(code));
  return code >= 0xf000 && code <= 0xf0ff ? (WINGDINGS[c] || '•') : String.fromCharCode(code);
}
function fixSymText(t, font){
  const f = (font || '').toLowerCase(), sym = f.startsWith('wingdings') || f === 'symbol';
  return sym || /[\uf000-\uf0ff]/.test(t) ? Array.from(t, ch => { const k = ch.codePointAt(0); return sym || (k >= 0xf000 && k <= 0xf0ff) ? symChar(k, font) : ch; }).join('') : t;
}
function wv(el, a){ if (!el) return null; a = a || 'val'; for (const at of el.attributes) if (at.localName === a) return at.value; return null; }
function onOff(el){ if (!el) return false; const v = wv(el); return v == null || !/^(0|false|off|none)$/i.test(v); }
function bytesToB64(u8){ let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function b64ToBytes(b){ const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
/* Große Bilder verkleinern, damit die Datendatei klein bleibt */
async function shrinkImage(bytes, mime){
  try {
    if (bytes.length < 250000 || mime === 'image/gif') return 'data:' + mime + ';base64,' + bytesToB64(bytes);
    const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
    const s = Math.min(1, 1400 / bmp.width), w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(bmp, 0, 0, w, h);
    const out = cv.toDataURL(mime === 'image/png' ? 'image/png' : 'image/jpeg', 0.85);
    return out.length < bytes.length * 1.4 ? out : 'data:' + mime + ';base64,' + bytesToB64(bytes);
  } catch(e){ return 'data:' + mime + ';base64,' + bytesToB64(bytes); }
}
async function docxToHtml(buf){
  const z = await unzip(buf);
  const docXml = await z.text('word/document.xml');
  if (!docXml) throw new Error('Das ist keine Word-Datei im .docx-Format.');
  const P = s => { const x = new DOMParser().parseFromString(s, 'application/xml'); if (x.getElementsByTagName('parsererror').length) throw new Error('Die Word-Datei ist beschädigt.'); return x; };
  const doc = P(docXml), warn = new Set();
  const rels = {};
  const relsXml = await z.text('word/_rels/document.xml.rels');
  if (relsXml) for (const r of desc(P(relsXml), 'Relationship')) rels[r.getAttribute('Id')] = { t: r.getAttribute('Target'), ext: r.getAttribute('TargetMode') === 'External' };
  // Formatvorlagen: Überschriften und Listen erkennen
  const sty = {};
  const stXml = await z.text('word/styles.xml');
  if (stXml) for (const s of desc(P(stXml), 'style')) {
    const id = wv(s, 'styleId'); if (!id) continue;
    const name = (wv(kid(s, 'name')) || '').toLowerCase();
    const ppr = kid(s, 'pPr'), ol = wv(kid(ppr, 'outlineLvl')), np = kid(ppr, 'numPr');
    sty[id] = { name, based: wv(kid(s, 'basedOn')), outline: ol != null ? +ol : null, numId: np ? wv(kid(np, 'numId')) : null, ilvl: np ? +(wv(kid(np, 'ilvl')) || 0) : 0, type: wv(s, 'type') };
  }
  const headLevel = id => {
    for (let k = 0, s = sty[id]; s && k < 6; k++, s = sty[s.based]) {
      const m = s.name.match(/^(?:heading|überschrift|berschrift)\s*(\d)$/); if (m) return +m[1];
      if (s.name === 'title' || s.name === 'titel') return 1;
      if (s.name === 'subtitle' || s.name === 'untertitel') return 2;
      if (s.outline != null && s.outline < 9) return s.outline + 1;
    }
    return 0;
  };
  // Nummerierung: numId → Ebene → bullet / Zahl
  const nums = {}, abs = {};
  const numXml = await z.text('word/numbering.xml');
  if (numXml) {
    const nx = P(numXml);
    for (const a of desc(nx, 'abstractNum')) {
      const lv = {};
      for (const l of kids(a, 'lvl')) { const st = parseInt(wv(kid(l, 'start')), 10); lv[+wv(l, 'ilvl')] = { fmt: wv(kid(l, 'numFmt')) || 'decimal', text: wv(kid(l, 'lvlText')), start: isNaN(st) ? 1 : st }; }
      abs[wv(a, 'abstractNumId')] = lv;
    }
    for (const n of desc(nx, 'num')) {
      const aid = wv(kid(n, 'abstractNumId')), base = abs[aid] || {}, lv = {};
      for (const k in base) lv[k] = Object.assign({}, base[k]);
      let ovr = false;
      for (const o of kids(n, 'lvlOverride')) {
        const i = +wv(o, 'ilvl'), so = kid(o, 'startOverride'), l2 = kid(o, 'lvl');
        if (l2) { const st = parseInt(wv(kid(l2, 'start')), 10); lv[i] = { fmt: wv(kid(l2, 'numFmt')) || 'decimal', text: wv(kid(l2, 'lvlText')), start: isNaN(st) ? 1 : st }; ovr = true; }
        if (so && lv[i]) { const st = parseInt(wv(so), 10); if (!isNaN(st)) { lv[i].start = st; ovr = true; } }
      }
      // Listen ohne eigenen Neustart zählen wie in Word gemeinsam weiter (gleiche Vorlage)
      // Gliederungsliste („1.“, „1.1.“ …): alle Ebenen bekommen die Nummer als Text, damit sie bündig untereinander stehen
      const outline = Object.values(lv).some(l => l.fmt !== 'bullet' && ((l.text || '').match(/%[1-9]/g) || []).length > 1);
      nums[wv(n, 'numId')] = { lv, outline, key: ovr ? 'n' + wv(n, 'numId') : 'a' + aid };
    }
  }
  // Zähler wie in Word: je Liste und Ebene; eine höhere Ebene setzt die tieferen zurück
  const counters = {};
  const romanN = n => { let r = ''; for (const [v, c] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { r += c; n -= v; } return r; };
  const letterN = n => { let r = ''; while (n > 0) { n--; r = String.fromCharCode(97 + n % 26) + r; n = Math.floor(n / 26); } return r; };
  const fmtNum = (n, f) => f === 'lowerLetter' ? letterN(n) : f === 'upperLetter' ? letterN(n).toUpperCase() : f === 'lowerRoman' ? romanN(n) : f === 'upperRoman' ? romanN(n).toUpperCase() : f === 'decimalZero' ? String(n).padStart(2, '0') : String(n);
  const countItem = (numId, ilvl) => {
    const nd = nums[numId]; if (!nd) return null;
    const c = counters[nd.key] || (counters[nd.key] = []);
    const lvAt = i => nd.lv[i] || { fmt: 'decimal', text: '', start: 1 };
    c[ilvl] = c[ilvl] == null ? lvAt(ilvl).start : c[ilvl] + 1;
    c.length = ilvl + 1;                          // tiefere Ebenen beginnen neu
    for (let i = 0; i < ilvl; i++) if (c[i] == null) c[i] = lvAt(i).start;
    const text = (lvAt(ilvl).text || '').replace(/%([1-9])/g, (m, d) => { const i = +d - 1; return c[i] == null ? '' : fmtNum(c[i], lvAt(i).fmt); });
    return { n: c[ilvl], text, multi: nd.outline };
  };
  const listInfo = (ppr, sid) => {
    let np = kid(ppr, 'numPr'), numId = np ? wv(kid(np, 'numId')) : null, ilvl = np && kid(np, 'ilvl') ? +wv(kid(np, 'ilvl')) : null;
    if (numId == null) for (let k = 0, s = sty[sid]; s && k < 6; k++, s = sty[s.based]) if (s.numId) { numId = s.numId; if (ilvl == null) ilvl = s.ilvl; break; }
    if (numId == null || numId === '0') return null;
    ilvl = Math.max(0, Math.min(8, ilvl || 0));
    const l = ((nums[numId] || {}).lv || {})[ilvl], fmt = l ? l.fmt : 'bullet';
    const tag = fmt === 'bullet' || fmt === 'none' ? 'ul' : 'ol';
    return { ilvl, tag, numId, fmt, type: { lowerLetter: 'a', upperLetter: 'A', lowerRoman: 'i', upperRoman: 'I' }[fmt] || '' };
  };
  const imgCache = {};
  const image = async rid => {
    const r = rels[rid]; if (!r || r.ext) return null;
    const path = r.t.startsWith('/') ? r.t.slice(1) : 'word/' + r.t.replace(/^\.\//, '');
    const ext = (path.split('.').pop() || '').toLowerCase(), mime = IMG_MIME[ext];
    if (!mime) { warn.add('Ein Bild im Format „' + ext.toUpperCase() + '“ kann nicht angezeigt werden (bitte in Word als PNG/JPG einfügen). Die Original-Datei bleibt gespeichert.'); return ''; }
    if (!(path in imgCache)) { const b = await z.get(path); imgCache[path] = b ? await shrinkImage(b, mime) : null; }
    return imgCache[path];
  };
  // Inhalt eines Absatzes → Liste von Stücken {t | br | img, b, i, u, s, sup, sub, href}
  const inline = async (p) => {
    const segs = []; let fld = [];
    const run = async (r, href) => {
      const rp = kid(r, 'rPr');
      const f = { b: onOff(kid(rp, 'b')), i: onOff(kid(rp, 'i')), u: kid(rp, 'u') ? (wv(kid(rp, 'u')) || 'single') !== 'none' : false, s: onOff(kid(rp, 'strike')), va: wv(kid(rp, 'vertAlign')) };
      if (onOff(kid(rp, 'vanish'))) return;
      const rf = kid(rp, 'rFonts'), font = rf ? (wv(rf, 'ascii') || wv(rf, 'hAnsi') || '') : '';
      const top = fld[fld.length - 1];
      const link = href || (top && top.sep && top.href) || null;
      const runKids = async (r) => { for (const c of r.childNodes) {
        if (c.nodeType !== 1) continue;
        const n = c.localName;
        if (n === 'fldChar') { const t = wv(c, 'fldCharType'); if (t === 'begin') fld.push({ instr: '', sep: false }); else if (t === 'separate' && top) { top.sep = true; const m = top.instr.match(/HYPERLINK\s+"([^"]+)"/i); if (m) top.href = m[1]; } else if (t === 'end') fld.pop(); continue; }
        if (n === 'instrText') { if (top) top.instr += c.textContent; continue; }
        if (top && !top.sep) continue;                       // Feld-Befehle nicht anzeigen
        if (n === 't') segs.push({ t: fixSymText(c.textContent, font), ...f, href: link });
        else if (n === 'tab' || n === 'ptab') segs.push({ t: '\u00a0\u00a0\u00a0\u00a0', ...f, href: link });
        else if (n === 'br' || n === 'cr') { if (wv(c, 'type') !== 'page') segs.push({ br: 1 }); }
        else if (n === 'noBreakHyphen') segs.push({ t: '-', ...f, href: link });
        else if (n === 'sym') segs.push({ t: symChar(parseInt(wv(c, 'char') || 'f0b7', 16) || 0xf0b7, wv(c, 'font')), ...f });
        else if (n === 'AlternateContent') {   // neue + alte Form desselben Objekts: nur eine davon nehmen
          const ch = kid(c, 'Choice') || kid(c, 'Fallback');
          if (ch) { const fake = { childNodes: ch.childNodes }; await runKids(fake); }
        }
        else if (n === 'drawing' || n === 'pict' || n === 'object') {
          const tb = desc(c, 'txbxContent')[0];
          if (tb) { segs.push({ box: tb }); continue; }   // Textfeld: Inhalt wird als eigener Kasten übernommen
          const blip = desc(c, 'blip')[0] || desc(c, 'imagedata')[0];
          const rid = blip ? (wv(blip, 'embed') || wv(blip, 'id')) : null;
          const src = rid ? await image(rid) : null;
          const ext = desc(c, 'extent')[0], w = ext ? Math.round(+wv(ext, 'cx') / 9525) : 0;
          if (src) segs.push({ img: src, w: w > 0 && w < 2000 ? w : 0 });
          else if (n !== 'object' && src !== '') warn.add(desc(c, 'wsp').length || desc(c, 'shape').length || desc(c, 'line').length
            ? 'Linien und Pfeile aus Zeichnungen (z. B. Ablaufdiagramme) werden nicht übernommen – die Texte der Kästen schon. Die Original-Datei bleibt gespeichert.'
            : 'Ein Bild oder eine Zeichnung konnte nicht übernommen werden. Die Original-Datei bleibt gespeichert.');
        }
      } };
      await runKids(r);
    };
    const walkIn = async (el, href) => {
      for (const c of el.childNodes) {
        if (c.nodeType !== 1) continue;
        const n = c.localName;
        if (n === 'r') await run(c, href);
        else if (n === 'hyperlink') { const r = rels[wv(c, 'id')]; const h = r && r.ext ? r.t : (wv(c, 'anchor') ? null : null); await walkIn(c, h || href); }
        else if (n === 'ins' || n === 'smartTag' || n === 'customXml' || n === 'fldSimple' || n === 'bdo' || n === 'dir') {
          if (n === 'fldSimple') { const m = (wv(c, 'instr') || '').match(/HYPERLINK\s+"([^"]+)"/i); await walkIn(c, m ? m[1] : href); } else await walkIn(c, href);
        }
        else if (n === 'sdt') await walkIn(kid(c, 'sdtContent') || c, href);
        else if (n === 'AlternateContent') { const ch = kid(c, 'Choice') || kid(c, 'Fallback'); if (ch) await walkIn(ch, href); }
        else if (n === 'oMath' || n === 'oMathPara') segs.push({ t: c.textContent });
      }
    };
    await walkIn(p, null);
    return segs;
  };
  const segHtml = segs => {
    let h = '', i = 0;
    const fmt = s => [s.b && 'b', s.i && 'i', s.u && 'u', s.s && 's', s.va === 'superscript' && 'sup', s.va === 'subscript' && 'sub'].filter(Boolean);
    while (i < segs.length) {
      const s = segs[i];
      if (s.br) { h += '<br>'; i++; continue; }
      if (s.img) { h += `<img src="${s.img}"${s.w ? ` width="${s.w}"` : ''} alt="">`; i++; continue; }
      let txt = s.t; const key = fmt(s).join() + '|' + (s.href || ''); i++;
      while (i < segs.length && segs[i].t != null && (fmt(segs[i]).join() + '|' + (segs[i].href || '')) === key) { txt += segs[i].t; i++; }
      let x = esc(txt);
      for (const t of fmt(s).reverse()) x = `<${t}>${x}</${t}>`;
      const u = safeUrl(s.href); if (u) x = `<a href="${esc(u)}">${x}</a>`;
      h += x;
    }
    return h;
  };
  // Blöcke (Absätze, Tabellen, Listen)
  const blocks = async (container) => {
    let html = ''; const stack = [];   // offene Listen: {tag, ilvl}
    const closeTo = lvl => { while (stack.length && stack[stack.length - 1].ilvl >= lvl) { html += '</li></' + stack.pop().tag + '>'; } };
    const closeAll = () => closeTo(-1);
    const items = [];
    const collect = el => { for (const c of kids(el)) { if (c.localName === 'sdt') collect(kid(c, 'sdtContent') || c); else if (c.localName === 'customXml') collect(c); else items.push(c); } };
    collect(container);
    let boxes = '';   // Textfelder des vorigen Absatzes: als umrandeter Kasten danach
    const flushBoxes = () => { if (boxes) { closeAll(); html += boxes; boxes = ''; } };
    for (const el of items) {
      flushBoxes();
      if (el.localName === 'p') {
        const ppr = kid(el, 'pPr'), sid = wv(kid(ppr, 'pStyle'));
        // Word-Inhaltsverzeichnis (Seitenzahlen stimmen im Programm nicht; das Programm hat eine eigene Gliederung) weglassen
        const sname = (sty[sid] || {}).name || '';
        if (/^(toc|verzeichnis|inhaltsverzeichnis) ?\d$/.test(sname) || tocParas.has(el)) {
          closeAll(); html = html.replace(/<(h[1-4]|p)[^>]*>(<b>)?\s*inhalt(sverzeichnis)?:?\s*(<\/b>)?<\/\1>$/i, ''); continue;
        }
        if (sname === 'toc heading' || sname === 'inhaltsverzeichnisüberschrift') continue;
        const sg = await inline(el);
        for (const b of sg.filter(x => x.box)) { const bh = await blocks(b.box); if (bh.replace(/<[^>]+>|&nbsp;|\s/g, '')) boxes += `<table><tbody><tr><td>${bh}</td></tr></tbody></table>`; }
        const inner = segHtml(sg.filter(x => !x.box)).replace(/^(\s|&nbsp;|\u00a0)+$/, '');
        const li = listInfo(ppr, sid), hl = headLevel(sid);
        const jc = wv(kid(ppr, 'jc')), al = jc === 'center' ? ' style="text-align:center"' : (jc === 'right' || jc === 'end') ? ' style="text-align:right"' : '';
        if (li && li.tag === 'ol' && !inner) continue;           // leere Nummern zählt Word nicht mit
        const cnt = li && li.tag === 'ol' ? countItem(li.numId, li.ilvl) : null;
        // Gliederungs-Nummern („4.1.“) und nummerierte Überschriften: Nummer als Text übernehmen
        const lit = cnt && (hl || cnt.multi) ? cnt.text.replace(/\s+$/, '') : '';
        const numTxt = lit ? (/^\s*<(b|strong)>/.test(inner) ? '<b>' + esc(lit) + '</b>' : esc(lit)) + '&nbsp;&nbsp;' : '';
        if (li && !hl && !lit) {
          if (!inner) continue;
          const top = stack[stack.length - 1];
          const open = () => { const st = cnt && cnt.n !== 1 && cnt.n > 0 ? ` start="${cnt.n}"` : '', ty = li.tag === 'ol' && li.type ? ` type="${li.type}"` : ''; html += `<${li.tag}${st}${ty}><li>` + inner; stack.push({ tag: li.tag, ilvl: li.ilvl, numId: li.numId }); };
          const same = t => t && t.ilvl === li.ilvl && t.tag === li.tag && (li.tag === 'ul' || t.numId === li.numId);
          if (same(top)) html += '</li><li>' + inner;
          else if (top && top.ilvl > li.ilvl) { closeTo(li.ilvl + 1); const t2 = stack[stack.length - 1]; if (same(t2)) html += '</li><li>' + inner; else { if (t2 && t2.ilvl === li.ilvl) closeTo(li.ilvl); open(); } }
          else if (top && top.ilvl === li.ilvl) { closeTo(li.ilvl); open(); }
          else open();
          continue;
        }
        closeAll();
        if (!inner) continue;
        if (hl) { const h = 'h' + Math.min(4, hl + 1); html += `<${h}${al}>${numTxt}${inner}</${h}>`; }
        else if (lit) html += `<p${al}>${numTxt}${inner}</p>`;
        else html += `<p${al}>${inner}</p>`;
      } else if (el.localName === 'tbl') {
        closeAll(); html += await table(el);
      }
    }
    flushBoxes(); closeAll();
    return html;
  };
  const table = async (tbl) => {
    const rows = [];
    for (const tr of kids(tbl, 'tr')) {
      const head = !!desc(kid(tr, 'trPr'), 'tblHeader').length;
      const cells = []; let col = 0;
      const cellEls = []; for (const c of kids(tr)) { if (c.localName === 'tc') cellEls.push(c); else if (c.localName === 'sdt') kids(kid(c, 'sdtContent'), 'tc').forEach(x => cellEls.push(x)); }
      for (const tc of cellEls) {
        const pr = kid(tc, 'tcPr'), span = Math.max(1, +(wv(kid(pr, 'gridSpan')) || 1)), vm = kid(pr, 'vMerge');
        cells.push({ col, span, vm: vm ? (wv(vm) === 'restart' ? 'r' : 'c') : '', html: await blocks(tc), head });
        col += span;
      }
      rows.push(cells);
    }
    let h = '<table><tbody>';
    rows.forEach((cells, ri) => {
      h += '<tr>';
      for (const c of cells) {
        if (c.vm === 'c') continue;
        let rs = 1;
        if (c.vm === 'r') for (let k = ri + 1; k < rows.length; k++) { const x = rows[k].find(y => y.col === c.col); if (x && x.vm === 'c') rs++; else break; }
        const t = c.head ? 'th' : 'td';
        const inner = c.html.replace(/^<p>([\s\S]*)<\/p>$/, (m, a) => a.includes('<p') ? m : a);
        h += `<${t}${c.span > 1 ? ` colspan="${c.span}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}>${inner}</${t}>`;
      }
      h += '</tr>';
    });
    return h + '</tbody></table>';
  };
  const body = desc(doc, 'body')[0];
  // Absätze innerhalb eines Word-Feldes „TOC“ (Inhaltsverzeichnis, auch ohne Verzeichnis-Formatvorlage) finden
  const tocParas = new Set(); { const fs = [];
    for (const p of desc(body, 'p')) {
      let inToc = fs.some(f => f.toc);
      for (const e of p.getElementsByTagName('*')) {
        if (e.localName === 'fldChar') { const t = wv(e, 'fldCharType'); if (t === 'begin') fs.push({ instr: '', toc: false }); else if (t === 'end') fs.pop(); }
        else if (e.localName === 'instrText' && fs.length) { const f = fs[fs.length - 1]; f.instr += e.textContent; if (/^\s*TOC\b/.test(f.instr)) { f.toc = true; inToc = true; } }
      }
      if (inToc) tocParas.add(p);
    }
    // Sicherheit: nie geschlossenes Feld oder ungewöhnlich lange Einträge → nichts weglassen
    if (fs.some(f => f.toc) || [...tocParas].some(p => p.textContent.length > 300)) tocParas.clear(); }
  const html = sanitizeHtml(await blocks(body));
  return { html, warnings: [...warn] };
}
/* Dateiname „03 Personal und Schulung.docx“ → Nr. 3, Titel „Personal und Schulung“ */
function parseName(fname){
  let s = fname.replace(/\.(docx|doc|dotx)$/i, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  let kind = 'kap';
  if (/\b(sop|verfahrensanweisung|arbeitsanweisung|va)\b/i.test(s)) kind = 'sop';
  s = s.replace(/^(qm[- ]?h(andbuch)?|qm)\s*[-:]?\s*/i, '');
  const m = s.match(/^(?:(?:kapitel|kap\.?|sop|va)\s*)?(\d+(?:\.\d+)*)\.?\s*[-–:.)]?\s*(.*)$/i);
  const ml = s.match(/^(?:(?:kapitel|kap\.?|sop|va)\s*)?([A-Za-z])\s?(\d+(?:\.\d+)*)\.?(?:\s+|\s*[-–:)]\s*|$)(.*)$/i);   // „A 1 Vorwort“, „C10 …“
  let no = '', title = s;
  if (m) { no = m[1].replace(/^0+(?=\d)/, ''); title = m[2] || s; }
  else if (ml) { no = ml[1].toUpperCase() + ' ' + ml[2]; title = ml[3] || s; }
  title = title.replace(/^(sop|verfahrensanweisung|arbeitsanweisung)\s*[-–:]\s*/i, '').trim() || s;
  return { no, title, kind };
}

/* ============================================================
   WORD (.docx) ERSTELLEN aus HTML
   ============================================================ */
function xe(s){ return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); }
async function imgInfo(src){
  const m = src.match(/^data:image\/([a-z]+);base64,(.*)$/i); if (!m) return null;
  let ext = m[1].toLowerCase(); if (ext === 'jpeg') ext = 'jpg';
  let bytes = b64ToBytes(m[2].replace(/\s/g, '')), w = 400, h = 300;
  try { const b = await createImageBitmap(new Blob([bytes], { type: 'image/' + (ext === 'jpg' ? 'jpeg' : ext) })); w = b.width; h = b.height;
    if (ext === 'webp' || ext === 'bmp') { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(b, 0, 0); bytes = b64ToBytes(cv.toDataURL('image/png').split(',')[1]); ext = 'png'; } } catch(e){}
  return { ext, bytes, w, h };
}
/* sections: [{ title, no, kind, meta: [[Bezeichnung, Wert]…], html, pageBreak }] */
async function buildDocx(sections, opt){
  opt = opt || {};
  const rels = [], media = [];
  let relN = 10, numN = 0, imgN = 0;
  const numDefs = [];   // {id, abs}
  const addRel = (type, target, ext) => { const id = 'rId' + (++relN); rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${xe(target)}"${ext ? ' TargetMode="External"' : ''}/>`); return id; };
  const run = (text, f) => {
    // Reihenfolge wie im Word-Schema vorgeschrieben: rStyle, b, i, strike, highlight, u, vertAlign
    const pr = [f.link && '<w:rStyle w:val="Hyperlink"/>', f.b && '<w:b/><w:bCs/>', f.i && '<w:i/><w:iCs/>', f.s && '<w:strike/>', f.ph && '<w:highlight w:val="yellow"/>', f.u && '<w:u w:val="single"/>', f.sup && '<w:vertAlign w:val="superscript"/>', f.sub && '<w:vertAlign w:val="subscript"/>'].filter(Boolean).join('');
    return `<w:r>${pr ? '<w:rPr>' + pr + '</w:rPr>' : ''}<w:t xml:space="preserve">${xe(text)}</w:t></w:r>`;
  };
  const drawing = async (src, wAttr) => {
    const im = await imgInfo(src); if (!im) return '';
    imgN++; const name = 'image' + imgN + '.' + im.ext; media.push({ name: 'word/media/' + name, data: im.bytes });
    const rid = addRel('image', 'media/' + name);
    let w = +wAttr || im.w, h = Math.round(im.h * (w / im.w)); const max = 620; if (w > max) { h = Math.round(h * max / w); w = max; }
    const cx = Math.round(w * 9525), cy = Math.round(h * 9525);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${imgN}" name="Bild ${imgN}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${imgN}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  // Inline-Inhalt eines Elements → Runs
  const inl = async (el, f) => {
    let x = '';
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { const t = n.nodeValue.replace(/[\r\n\t]+/g, ' '); if (t) x += run(t, f); continue; }
      if (n.nodeType !== 1) continue;
      const t = n.tagName;
      if (t === 'BR') { x += '<w:r><w:br/></w:r>'; continue; }
      if (t === 'IMG') { x += await drawing(n.getAttribute('src'), n.getAttribute('width')); continue; }
      if (t === 'UL' || t === 'OL' || t === 'TABLE') continue;   // werden als eigene Blöcke behandelt
      const g = { ...f };
      if (t === 'B' || t === 'STRONG') g.b = 1; if (t === 'I' || t === 'EM') g.i = 1; if (t === 'U') g.u = 1; if (t === 'S') g.s = 1;
      if (t === 'SUP') g.sup = 1; if (t === 'SUB') g.sub = 1; if (n.classList && n.classList.contains('ph')) g.ph = 1;
      if (t === 'A') { const h = safeUrl(n.getAttribute('href')); if (h) { const id = addRel('hyperlink', h, true); x += `<w:hyperlink r:id="${id}" w:history="1">${await inl(n, { ...g, link: 1 })}</w:hyperlink>`; continue; } }
      x += await inl(n, g);
    }
    return x;
  };
  const para = (runs, style, extra) => `<w:p>${style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra || ''}</w:pPr>` : ''}${runs}</w:p>`;
  const jcOf = el => { const m = (el.getAttribute('style') || '').match(/text-align:\s*(center|right|justify)/); return m ? `<w:jc w:val="${m[1] === 'justify' ? 'both' : m[1]}"/>` : ''; };
  const list = async (el, lvl, numId) => {
    let x = '';
    if (numId == null) { numId = ++numN; numDefs.push({ id: numId, abs: el.tagName === 'OL' ? 2 : 1, lvl: Math.min(lvl, 8), start: el.tagName === 'OL' ? Math.max(1, parseInt(el.getAttribute('start'), 10) || 1) : 1 }); }
    for (const li of kids2(el, 'LI')) {
      x += para(await inl(li, {}), 'ListParagraph', `<w:numPr><w:ilvl w:val="${Math.min(lvl, 8)}"/><w:numId w:val="${numId}"/></w:numPr>`);
      for (const sub of li.children) if (sub.tagName === 'UL' || sub.tagName === 'OL') x += await list(sub, lvl + 1, sub.tagName === el.tagName ? numId : null);
        else if (sub.tagName === 'TABLE') x += await tbl(sub);
    }
    return x;
  };
  const kids2 = (el, tag) => [...el.children].filter(c => c.tagName === tag);
  const tbl = async (el) => {
    const rows = [...el.querySelectorAll(':scope > tr, :scope > tbody > tr, :scope > thead > tr')];
    // Raster berechnen (colspan/rowspan)
    const grid = []; let cols = 0;
    rows.forEach((tr, r) => { grid[r] ||= []; let c = 0; for (const td of [...tr.children].filter(x => x.tagName === 'TD' || x.tagName === 'TH')) {
      while (grid[r][c]) c++;
      const cs = Math.max(1, +td.getAttribute('colspan') || 1), rs = Math.max(1, +td.getAttribute('rowspan') || 1);
      for (let i = 0; i < rs; i++) { grid[r + i] ||= []; for (let j = 0; j < cs; j++) grid[r + i][c + j] = i === 0 && j === 0 ? { td, cs, rs } : { cont: i > 0 && j === 0 ? td : null, skip: j > 0, cs }; }
      c += cs; } cols = Math.max(cols, grid[r].length); });
    if (!cols) return '';
    const tw = 9000, cw = Math.floor(tw / cols);
    // Spaltenbreiten: Spalten mit Bildern so breit wie das Bild, sehr kurze Spalten (z. B. „Nr.“) schmal, Rest gleichmäßig
    const ws = Array(cols).fill(cw);
    { const need = Array(cols).fill(0), short = Array(cols).fill(true);
      grid.forEach(row => row.forEach((g, c) => { if (!g || !g.td || g.cs !== 1) { if (g && g.td) short[c] = false; return; }
        let mw = 0; g.td.querySelectorAll('img').forEach(im => { mw = Math.max(mw, Math.min(620, +im.getAttribute('width') || 0)); });
        if (mw) need[c] = Math.max(need[c], mw * 15 + 260);
        if ((g.td.textContent || '').trim().length > 4 || g.td.querySelector('img,table')) short[c] = false; }));
      if (need.some(Boolean)) {
        const fix = need.map((n, c) => n || (short[c] ? 750 : 0)), rest = fix.filter(f => !f).length, used = fix.reduce((s, f) => s + f, 0);
        if (rest && (tw - used) / rest >= 1300) fix.forEach((f, c) => { ws[c] = f || Math.floor((tw - used) / rest); });
      } }
    const wOf = (c, n) => ws.slice(c, c + n).reduce((s, w) => s + w, 0);
    let x = `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${tw}" w:type="dxa"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${ws.map(w => '<w:gridCol w:w="' + w + '"/>').join('')}</w:tblGrid>`;
    for (let r = 0; r < grid.length; r++) {
      const isHead = rows[r] && rows[r].parentElement && rows[r].parentElement.tagName === 'THEAD' || (rows[r] && [...rows[r].children].every(c => c.tagName === 'TH'));
      x += `<w:tr>${isHead ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}`;
      for (let c = 0; c < cols; c++) {
        const g = grid[r][c];
        if (g && g.skip) continue;
        if (!g) { x += `<w:tc><w:tcPr><w:tcW w:w="${wOf(c, 1)}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`; continue; }
        if (g.cont) { const o = grid.slice(0, r).map(row => row[c]).reverse().find(y => y && y.td === g.cont); const cs = o ? o.cs : 1; x += `<w:tc><w:tcPr><w:tcW w:w="${wOf(c, cs)}" w:type="dxa"/>${cs > 1 ? `<w:gridSpan w:val="${cs}"/>` : ''}<w:vMerge/></w:tcPr><w:p/></w:tc>`; continue; }
        const td = g.td, head = td.tagName === 'TH';
        const inner = await blocks(td, head);
        x += `<w:tc><w:tcPr><w:tcW w:w="${wOf(c, g.cs)}" w:type="dxa"/>${g.cs > 1 ? `<w:gridSpan w:val="${g.cs}"/>` : ''}${g.rs > 1 ? '<w:vMerge w:val="restart"/>' : ''}${head ? '<w:shd w:val="clear" w:color="auto" w:fill="E9F1EB"/>' : ''}</w:tcPr>${inner || '<w:p/>'}</w:tc>`;
      }
      x += '</w:tr>';
    }
    return x + '</w:tbl><w:p/>';
  };
  // Block-Inhalt eines Containers
  const blocks = async (root, bold) => {
    let x = '', pend = null;
    const flush = async () => { if (pend && pend.childNodes.length) { const r = await inl(pend, bold ? { b: 1 } : {}); if (r) x += para(r); } pend = null; };
    for (const n of [...root.childNodes]) {
      const t = n.nodeType === 1 ? n.tagName : '';
      if (n.nodeType === 3 || ['B', 'STRONG', 'I', 'EM', 'U', 'S', 'SUP', 'SUB', 'A', 'BR', 'IMG', 'SPAN'].includes(t)) { pend ||= document.createElement('span'); pend.appendChild(n.cloneNode(true)); continue; }
      await flush();
      if (t === 'H2') x += para(await inl(n, {}), 'Heading1', jcOf(n));
      else if (t === 'H3') x += para(await inl(n, {}), 'Heading2', jcOf(n));
      else if (t === 'H4') x += para(await inl(n, {}), 'Heading3', jcOf(n));
      else if (t === 'P') { const r = await inl(n, bold ? { b: 1 } : {}); x += para(r, null, jcOf(n)); }
      else if (t === 'UL' || t === 'OL') x += await list(n, 0, null);
      else if (t === 'TABLE') x += await tbl(n);
      else if (t === 'BLOCKQUOTE') { let q = null; const qf = async () => { if (q) { const r = await inl(q, {}); if (r) x += para(r, 'Quote'); } q = null; };
        for (const c of [...n.childNodes]) { if (c.nodeType === 1 && c.tagName === 'P') { await qf(); x += para(await inl(c, {}), 'Quote', jcOf(c)); } else if (c.nodeType === 1 && ['UL', 'OL', 'TABLE', 'H2', 'H3', 'H4'].includes(c.tagName)) { await qf(); const d2 = document.createElement('div'); d2.appendChild(c.cloneNode(true)); x += await blocks(d2); } else { q ||= document.createElement('span'); q.appendChild(c.cloneNode(true)); } }
        await qf(); }
      else if (t === 'HR') x += para('', null, '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="B8975A"/></w:pBdr>');
      else if (n.nodeType === 1) x += await blocks(n, bold);
    }
    await flush();
    return x;
  };
  let body = '';
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i];
    if (s.raw) { body += s.raw; continue; }
    if (i > 0 && s.pageBreak !== false) body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    if (s.title) body += para(run((s.no ? s.no + ' ' : '') + s.title, {}), s.sub ? 'Heading1' : 'Title');
    if (s.meta && s.meta.length) {
      body += `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="9000" w:type="dxa"/></w:tblPr><w:tblGrid><w:gridCol w:w="2600"/><w:gridCol w:w="6400"/></w:tblGrid>` +
        s.meta.map(([k, v]) => `<w:tr><w:tc><w:tcPr><w:tcW w:w="2600" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="E9F1EB"/></w:tcPr>${para(run(k, { b: 1 }), 'Small')}</w:tc><w:tc><w:tcPr><w:tcW w:w="6400" w:type="dxa"/></w:tcPr>${para(run(v, {}), 'Small')}</w:tc></w:tr>`).join('') + '</w:tbl><w:p/>';
    }
    const div = document.createElement('div'); let sh = sanitizeHtml(s.html || ''); if (sh.indexOf('qm-staff') >= 0 && typeof staffStatic === 'function') sh = sanitizeHtml(staffStatic(sh));
    div.innerHTML = sh.indexOf('qm-flow') >= 0 && typeof flowsForWord === 'function' ? sanitizeHtml(await flowsForWord(sh)) : sh;
    body += await blocks(div) || (s.html === undefined ? '' : para(run('(kein Inhalt)', { i: 1 })));
  }
  const footRel = 'rId3';
  const footerTxt = xe(opt.footer || (apoName() + ' · ' + hbTitle()));
  const sect = `<w:sectPr><w:footerReference w:type="default" r:id="${footRel}"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1200" w:bottom="1300" w:left="1300" w:header="600" w:footer="600" w:gutter="0"/></w:sectPr>`;
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ${NS}><w:body>${body}${sect}</w:body></w:document>`;
  const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:tabs><w:tab w:val="right" w:pos="9300"/></w:tabs></w:pPr><w:r><w:t xml:space="preserve">${footerTxt}</w:t></w:r><w:r><w:tab/><w:t xml:space="preserve">Seite </w:t></w:r><w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple><w:r><w:t xml:space="preserve"> von </w:t></w:r><w:fldSimple w:instr=" NUMPAGES "><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`;
  const lvls = (abs) => Array.from({ length: 9 }, (_, i) => abs === 1
    ? `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${['•', 'o', '▪'][i % 3]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr>${i % 3 === 1 ? '<w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/></w:rPr>' : ''}</w:lvl>`
    : `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${['decimal', 'lowerLetter', 'lowerRoman'][i % 3]}"/><w:lvlText w:val="%${i + 1}${i % 3 === 0 ? '.' : ')'}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr></w:lvl>`).join('');
  const numberingXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvls(1)}</w:abstractNum><w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="hybridMultilevel"/>${lvls(2)}</w:abstractNum>` +
    numDefs.map(n => `<w:num w:numId="${n.id}"><w:abstractNumId w:val="${n.abs}"/>${n.abs === 2 ? Array.from({ length: 9 }, (_, i) => `<w:lvlOverride w:ilvl="${i}"><w:startOverride w:val="${i === n.lvl ? n.start : 1}"/></w:lvlOverride>`).join('') : ''}</w:num>`).join('') + '</w:numbering>';
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="de-DE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="B8975A"/></w:pBdr><w:spacing w:after="200"/></w:pPr><w:rPr><w:b/><w:color w:val="1F4D3A"/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="1F4D3A"/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="220" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="1F4D3A"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="60"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:color w:val="2B634B"/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="40"/><w:ind w:left="720"/><w:contextualSpacing/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="B8975A"/></w:pBdr><w:ind w:left="567"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Small"><w:name w:val="Small"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:color w:val="6B7280"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:style>
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="B9C6BD"/><w:left w:val="single" w:sz="4" w:space="0" w:color="B9C6BD"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="B9C6BD"/><w:right w:val="single" w:sz="4" w:space="0" w:color="B9C6BD"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="B9C6BD"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="B9C6BD"/></w:tblBorders><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;
  const exts = [...new Set(media.map(m => m.name.split('.').pop()))];
  const ct = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${exts.map(e => `<Default Extension="${e}" ContentType="${e === 'jpg' ? 'image/jpeg' : 'image/' + e}"/>`).join('')}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/><Relationship Id="${footRel}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>${rels.join('')}</Relationships>`;
  const nowIso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(opt.title || hbTitle())}</dc:title><dc:creator>${xe(apoName())}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified></cp:coreProperties>`;
  const bytes = await makeZip([
    { name: '[Content_Types].xml', data: ct }, { name: '_rels/.rels', data: rootRels }, { name: 'docProps/core.xml', data: core },
    { name: 'word/document.xml', data: documentXml }, { name: 'word/styles.xml', data: stylesXml }, { name: 'word/numbering.xml', data: numberingXml },
    { name: 'word/footer1.xml', data: footerXml }, { name: 'word/_rels/document.xml.rels', data: docRels }, ...media
  ]).arrayBuffer();
  return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
/* Einfache Tabelle als HTML (für Nachweise) */
function htmlTable(head, rows){ return '<table><thead><tr>' + head.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>'; }

/* ---------- Datei herunterladen ---------- */
function fileSafe(s){ return String(s || 'Dokument').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Dokument'; }
function saveBlob(blob, name){
  window.__lastDownload = { name, size: blob.size, blob };
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 30000);
}
