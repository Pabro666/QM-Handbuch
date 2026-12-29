<script>
/* ============================================================
   QM-HANDBUCH der Luisen-Apotheke Aachen
   Eigenes Programm (getrennt vom Kalender). Die Daten liegen NUR im gewählten Ordner (X:\QM-Handbuch):
     qm-handbuch-daten.json   – alles (Kapitel, SOPs, Versionen, Lesebestätigungen, Links, Mitarbeiter)
     Sicherungen/             – tägliche Sicherungskopie + manuelle Kopien
     Originale/               – die eingelesenen Original-Word-Dateien (nichts geht verloren)
   Dieses Repository ist öffentlich: hier steht nur das Programm, niemals Inhalte des Handbuchs.
   ============================================================ */
const APP_VERSION = '3.5';
const DATA_FILE = 'qm-handbuch-daten.json';
const BACKUP_DIR = 'Sicherungen';
const ORIG_DIR = 'Originale';
const ARCH_DIR = 'Archiv alte Versionen';   // Word-Kopie jeder abgelösten Version (Aufbewahrung, Standard 5 Jahre)
const POLL_MS = 10000;
const ROLES = { leitung: 'Leitung (Chef-Büro)', team: 'Mitarbeiter' };
const ROLE_DESC = { leitung: 'Handbuch bearbeiten, freigeben, Übersicht über alle Lesebestätigungen', team: 'Handbuch lesen und das Lesen bestätigen' };
const KIND = { kap: 'Kapitel', sop: 'SOP' };
const PC = lsGet('pc') || (() => { const v = 'pc' + Math.random().toString(36).slice(2, 9); lsSet('pc', v); return v; })();

let dirHandle = null, demo = false, data = emptyData(), lastMod = 0;
let role = lsGet('rolle'), connected = false, queue = Promise.resolve(), lastSaveOk = true;
let view = 'hb', cur = '', showDraft = false, editing = null, search = '', readPerson = '', readFilter = 'offen', tocOpen = new Set(JSON.parse(lsGet('tocOpen') || '[]'));

function emptyData(){ return { format: 1, app: 'luisen-qm', settings: { groups: [] }, people: [], docs: [], reads: {}, links: [], log: [], varch: [], siRuns: [], measures: [], audits: [], auditQ: [], trainings: [], incidents: [], formTpl: [], formRec: [], mgmt: [], helps: [], dfCats: [], dfiles: [], devices: [], suppliers: [] }; }
function lsGet(k){ try { return localStorage.getItem('qm_' + k); } catch(e){ return null; } }
function lsSet(k, v){ try { v == null ? localStorage.removeItem('qm_' + k) : localStorage.setItem('qm_' + k, v); } catch(e){} }
function ssGet(k){ try { return sessionStorage.getItem('qm_' + k); } catch(e){ return null; } }
function ssSet(k, v){ try { sessionStorage.setItem('qm_' + k, v); } catch(e){} }
function uid(p){ return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function esc(s){ return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function jsq(s){ return esc(JSON.stringify(String(s ?? ''))); }   // sicher als Text-Argument in onclick="…"
function pad(n){ return String(n).padStart(2, '0'); }
function isoDate(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function today(){ return isoDate(new Date()); }
function addMonths(iso, m){ const [y, mo, d] = iso.split('-').map(Number); const x = new Date(y, mo - 1 + m, 1); const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(d, last)); return isoDate(x); }
function fmtDate(iso){ if (!iso) return ''; const [y, m, d] = String(iso).slice(0, 10).split('-'); return d + '.' + m + '.' + y; }
function fmtTs(ts){ if (!ts) return ''; const d = new Date(ts); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear(); }
function fmtTsT(ts){ if (!ts) return ''; const d = new Date(ts); return fmtTs(ts) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ' Uhr'; }
function app(){ return document.getElementById('app'); }
function lead(){ return role === 'leitung'; }
function S(){ return data.settings || (data.settings = {}); }
function apoName(){ return S().apoName || 'Luisen-Apotheke'; }
function hbTitle(){ return S().hbTitle || 'Qualitätsmanagement-Handbuch'; }
function reviewMonths(){ const n = parseInt(S().reviewMonths, 10); return n > 0 && n <= 60 ? n : 12; }

/* ---------- Ordner-Zugriff merken (IndexedDB) ---------- */
function idb(){ return new Promise((res, rej) => { const r = indexedDB.open('luisen-qm', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
async function idbGet(k){ try { const db = await idb(); return await new Promise(res => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); } catch(e){ return null; } }
async function idbSet(k, v){ try { const db = await idb(); await new Promise(res => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = res; }); } catch(e){} }

/* ---------- Datei lesen / schreiben ---------- */
function normData(d){
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new SyntaxError('Keine QM-Handbuch-Datei');
  d.settings = d.settings && typeof d.settings === 'object' ? d.settings : {};
  for (const k of ['people', 'docs', 'links', 'log']) if (!Array.isArray(d[k])) d[k] = [];
  if (!d.reads || typeof d.reads !== 'object') d.reads = {};
  if (!Array.isArray(d.varch)) d.varch = [];
  if (!Array.isArray(d.siRuns)) d.siRuns = [];
  if (!Array.isArray(d.measures)) d.measures = [];
  d.siRuns.forEach(r => { r.areas ||= []; r.ans = r.ans && typeof r.ans === 'object' ? r.ans : {}; });
  if (!Array.isArray(d.audits)) d.audits = [];
  if (!Array.isArray(d.auditQ)) d.auditQ = [];
  d.audits = d.audits.filter(r => r && typeof r === 'object' && r.id);
  d.audits.forEach(r => { if (!Array.isArray(r.chapters)) r.chapters = []; if (!Array.isArray(r.people)) r.people = []; r.ticks = r.ticks && typeof r.ticks === 'object' ? r.ticks : {}; });
  d.auditQ = d.auditQ.filter(q => q && typeof q.q === 'string');
  if (!Array.isArray(d.settings.groups)) d.settings.groups = [];
  /* Stufe 2 (seit 2.7): Schulungen, Fehler & Beschwerden, Vorlagen und Einträge */
  for (const k of ['trainings', 'incidents', 'formTpl', 'formRec']) if (!Array.isArray(d[k])) d[k] = [];
  eqNorm(d);   /* seit 3.1: Geräte, Lieferanten */
  if (!Array.isArray(d.dfCats)) d.dfCats = [];   /* seit 3.0: Formulare (Dateiablage) */
  d.dfCats = d.dfCats.filter(c => c && typeof c === 'object' && c.id && typeof c.name === 'string' && c.name);
  d.dfCats.forEach(c => { c.parent = typeof c.parent === 'string' ? c.parent : ''; });
  d.dfCats.forEach(c => { let n = 0, p = c; while (p && p.parent && n++ < 8) p = d.dfCats.find(x => x.id === p.parent); if (p && p.parent) c.parent = ''; if (!c.parent) return; if (!d.dfCats.some(x => x.id === c.parent)) c.parent = ''; });
  if (!Array.isArray(d.dfiles)) d.dfiles = [];
  d.dfiles = d.dfiles.filter(f => f && typeof f === 'object' && f.id && typeof f.path === 'string' && f.path && typeof f.title === 'string');
  d.dfiles.forEach(f => { for (const k of ['fname', 'ext', 'note', 'text', 'cat']) f[k] = typeof f[k] === 'string' ? f[k] : ''; f.size = +f.size || 0; if (f.cat && !d.dfCats.some(c => c.id === f.cat)) f.cat = ''; });
  if (!Array.isArray(d.helps)) d.helps = [];   /* seit 2.9: Arbeitshilfen */
  d.helps = d.helps.filter(h => h && typeof h === 'object' && h.id && typeof h.title === 'string' && h.title);
  d.helps.forEach(h => { h.steps = Array.isArray(h.steps) ? h.steps.map(x => String(x)).filter(Boolean) : []; if (!Array.isArray(h.hist)) h.hist = []; h.hist = h.hist.filter(x => x && typeof x === 'object').slice(-10); h.off = !!h.off; for (const k of ['cat', 'goal', 'who', 'notes', 'docId']) h[k] = typeof h[k] === 'string' ? h[k] : ''; [h, ...h.hist].forEach(x => { if (x.file && !(typeof x.file.path === 'string' && x.file.path && !/[\\/]/.test(x.file.path))) delete x.file; if (x.file) { x.file.fname = String(x.file.fname || 'Dokument.docx'); x.file.size = +x.file.size || 0; x.text = typeof x.text === 'string' ? x.text : ''; } }); });   /* file seit 3.5: Word-Dokument */
  if (d.settings.mods && typeof d.settings.mods !== 'object') delete d.settings.mods;
  if (!Array.isArray(d.mgmt)) d.mgmt = [];   /* seit 2.8: Managementbewertung */
  d.mgmt = d.mgmt.filter(m => m && typeof m === 'object' && m.id && m.snap && typeof m.snap === 'object');
  d.mgmt.forEach(m => { m.status = m.status === 'zu' ? 'zu' : 'entwurf'; if (!Array.isArray(m.goals)) m.goals = []; if (!Array.isArray(m.prevGoals)) m.prevGoals = []; for (const k of ['hb', 'reads', 'ms', 'inc', 'tr', 'fr']) if (!m.snap[k] || typeof m.snap[k] !== 'object') m.snap[k] = {}; if (!Array.isArray(m.snap.aud)) m.snap.aud = []; if (!Array.isArray(m.snap.si)) m.snap.si = []; });
  d.trainings = d.trainings.filter(t => t && typeof t === 'object' && t.id && typeof t.title === 'string');
  d.trainings.forEach(t => { t.att = t.att && typeof t.att === 'object' && !Array.isArray(t.att) ? t.att : {}; for (const k of ['docIds', 'pos', 'sel']) if (!Array.isArray(t[k])) t[k] = []; t.recur = +t.recur || 0; t.quiz = trCleanQuiz(t.quiz); });
  d.incidents = d.incidents.filter(x => x && typeof x === 'object' && x.id && typeof x.desc === 'string');
  d.incidents.forEach(x => { if (!x.status) x.status = 'neu'; if (!x.kind) x.kind = 'sonst'; if (!x.date) x.date = isoDate(new Date(x.createdAt || Date.now())); if (!x.no) x.no = 'V-?'; });
  d.formTpl = d.formTpl.filter(t => t && typeof t === 'object' && t.id && typeof t.title === 'string');
  d.formTpl.forEach(t => { t.fields = frmCleanFields(t.fields); });
  d.formRec = d.formRec.filter(r => r && typeof r === 'object' && r.id && r.tpl);
  d.formRec.forEach(r => { r.fields = frmCleanFields(r.fields); r.vals = r.vals && typeof r.vals === 'object' ? r.vals : {}; if (!r.date) r.date = isoDate(new Date(r.createdAt || Date.now())); });
  thNorm(d);   /* seit 3.2: Temperatur- und Hygienepläne */
  d.docs.forEach(x => { x.hist ||= []; x.files ||= []; x.status ||= 'aktiv'; if (x.v == null) x.v = 0; if (x.readV == null) x.readV = x.v; });
  return d;
}
async function readDisk(){
  if (demo) { const t = lsGet('demo'); return normData(t ? JSON.parse(t) : emptyData()); }
  const fh = await dirHandle.getFileHandle(DATA_FILE, { create: true });
  const f = await fh.getFile();
  lastMod = f.lastModified;
  const text = await f.text();
  if (!text.trim()) return emptyData();
  return normData(JSON.parse(text));   // Fehler hier → Datei wird NICHT überschrieben
}
async function writeFile(dir, name, content){
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable(); await w.write(content); await w.close();
  return fh;
}
async function writeDisk(d){
  d.savedAt = Date.now(); d.savedBy = PC;
  const json = JSON.stringify(d);
  if (demo) { lsSet('demo', json); return; }
  const fh = await writeFile(dirHandle, DATA_FILE, json);
  lastMod = (await fh.getFile()).lastModified;
  try {   // tägliche Sicherungskopie
    const bd = await dirHandle.getDirectoryHandle(BACKUP_DIR, { create: true });
    const name = 'sicherung-' + today() + '.json';
    let exists = true; try { await bd.getFileHandle(name); } catch(e){ exists = false; }
    if (!exists) await writeFile(bd, name, json);
  } catch(e){}
}
/* Jede Änderung: frisch von der Platte lesen, ändern, sofort speichern (in einer Warteschlange).
   So überschreibt kein PC die Änderungen eines anderen. */
function mutate(fn, quiet){
  queue = queue.then(async () => {
    try {
      const fresh = await readDisk();
      const r = fn(fresh);
      if (r === false) { data = fresh; return; }
      await writeDisk(fresh);
      data = fresh; setStatus(true); lastSaveOk = true; if (!quiet) render();
    } catch(e){
      console.error(e); lastSaveOk = false; setStatus(false, e);
      alertBox('Speichern hat nicht geklappt', 'Die Änderung konnte nicht gespeichert werden. Ist das Laufwerk X: erreichbar?<br><br><small>' + esc(e.message || e) + '</small>');
    }
  });
  return queue;
}
function logAdd(d, what){ d.log.push({ at: Date.now(), who: whoAmI(), pc: PC, what }); if (d.log.length > 3000) d.log.splice(0, d.log.length - 3000); }
function whoAmI(){ const p = me(); if (p) return p.name + (p.short ? ' (' + p.short + ')' : ''); return lead() ? (S().owner || 'Leitung') : 'Mitarbeiter'; }
/* Rechte: Leitungs-PC darf alles. Andere Mitarbeiter mit Rechten melden sich mit Namen + persönlicher PIN an (gilt für dieses Fenster). */
function me(){
  const s = ssGet('user'); if (!s) return null;
  let o; try { o = JSON.parse(s); } catch(e){ return null; }
  const p = data.people.find(q => q.id === o.id);
  if (!p || p.off || !p.perm || !p.pinHash || p.pinHash.slice(0, 16) !== o.h) return null;   // Rechte entzogen oder PIN geändert → abgemeldet
  return p;
}
function canEdit(){ return lead() || !!me(); }
function canRelease(){ if (lead()) return true; const p = me(); return !!(p && p.perm === 'release'); }
async function reload(force){
  if (!connected) return;
  try {
    if (!demo && !force) {
      const fh = await dirHandle.getFileHandle(DATA_FILE, { create: true });
      const f = await fh.getFile();
      if (f.lastModified === lastMod) { setStatus(true); return; }
    }
    data = await readDisk(); setStatus(true); if (!editing) render(); else updateTabs();
  } catch(e){ console.error(e); setStatus(false, e); }
}
function setStatus(ok, err){
  const dot = document.getElementById('dot'), t = document.getElementById('statusTxt'); if (!dot) return;
  dot.className = 'dot ' + (ok ? 'ok' : 'err');
  const n = new Date();
  t.textContent = ok ? (demo ? 'Probemodus' : pad(n.getHours()) + ':' + pad(n.getMinutes())) : (err && err.name === 'SyntaxError' ? 'Datendatei beschädigt' : 'Keine Verbindung');
  t.parentElement.title = ok ? 'Verbunden mit dem Ordner – zuletzt geprüft ' + t.textContent : t.textContent;
}
/* Zusatzdateien (Original-Word-Dateien) im Unterordner „Originale“ */
async function saveOriginal(name, bytes){
  if (demo) return '';
  const dir = await dirHandle.getDirectoryHandle(ORIG_DIR, { create: true });
  const safe = name.replace(/[\\/:*?"<>|]+/g, '_').slice(-120);
  const fname = new Date().toISOString().slice(0, 10) + ' ' + Math.random().toString(36).slice(2, 6) + ' ' + safe;
  await writeFile(dir, fname, new Blob([bytes]));
  return fname;
}
async function readOriginal(fname){
  const dir = await dirHandle.getDirectoryHandle(ORIG_DIR);
  const f = await (await dir.getFileHandle(fname)).getFile();
  return await f.arrayBuffer();
}

/* ---------- Start / Verbindung ---------- */
async function start(){
  document.getElementById('verLbl').textContent = APP_VERSION;
  if (new URLSearchParams(location.search).has('demo')) { demo = true; return afterConnect(); }
  if (!window.showDirectoryPicker) {
    app().innerHTML = `<div class="center card"><h2>Bitte mit Microsoft Edge öffnen</h2>
      <p>Dieser Browser kann nicht auf den gemeinsamen Ordner zugreifen. Bitte öffnen Sie das QM-Handbuch mit <b>Microsoft Edge</b>.</p>
      <p><button class="btn ghost" onclick="startDemo()">Trotzdem im Probemodus ansehen</button></p></div>`;
    return;
  }
  const h = await idbGet('dir');
  if (h) {
    dirHandle = h;
    let p = 'prompt'; try { p = await h.queryPermission({ mode: 'readwrite' }); } catch(e){}
    if (p === 'granted') return afterConnect();
    app().innerHTML = `<div class="center card"><h2>Guten Tag!</h2>
      <p>Bitte einmal kurz bestätigen, dass das QM-Handbuch den Ordner <b>${esc(h.name)}</b> benutzen darf.</p>
      <p><button class="btn gold big" onclick="regrant()">Verbinden</button></p>
      <p class="small muted">Tipp: Wählen Sie im Edge-Fenster „<b>Bei jedem Besuch zulassen</b>“, dann entfällt dieser Schritt künftig.</p>
      <p><a style="cursor:pointer;color:var(--navy);text-decoration:underline;font-size:14px" onclick="pickFolder()">Anderen Ordner wählen</a></p></div>`;
    return;
  }
  app().innerHTML = `<div class="center card"><h2>Einrichtung: Ordner für das QM-Handbuch wählen</h2>
    <ol class="steps" style="text-align:left">
      <li>Legen Sie – falls noch nicht geschehen – im Explorer den Ordner <b>X:\\QM-Handbuch</b> an (oben in die Adresszeile <b>X:\\</b> tippen, Enter, dann rechte Maustaste → <b>Neu</b> → <b>Ordner</b>).</li>
      <li>Klicken Sie hier unten auf „<b>Ordner auswählen</b>“.</li>
      <li>Im nächsten Fenster oben in die Adresszeile klicken, <b>X:\\QM-Handbuch</b> eintippen, Enter drücken und auf „<b>Ordner auswählen</b>“ klicken.</li>
      <li>Edge fragt, ob Änderungen erlaubt sind → <b>Änderungen zulassen</b>.</li></ol>
    <p class="small muted">Alle PCs müssen <b>denselben</b> Ordner wählen – dort liegt das gemeinsame Handbuch. Bitte <b>nicht</b> den Ordner des Kalenders nehmen.</p>
    <p><button class="btn gold big" onclick="pickFolder()">Ordner auswählen</button></p></div>`;
}
async function pickFolder(){
  try {
    const h = await window.showDirectoryPicker({ id: 'luisen-qm', mode: 'readwrite' });
    let isCal = false; try { await h.getFileHandle('aufgaben-kalender-daten.json'); isCal = true; } catch(e){}
    if (isCal) return alertBox('Das ist der Ordner des Kalenders', 'Bitte wählen Sie für das QM-Handbuch einen <b>eigenen</b> Ordner, z. B. <b>X:\\QM-Handbuch</b>. So bleiben die Daten von Kalender und QM-Handbuch sauber getrennt.');
    dirHandle = h; await idbSet('dir', h); afterConnect();
  } catch(e){ if (e.name !== 'AbortError') alertBox('Ordner konnte nicht geöffnet werden', esc(e.message)); }
}
async function regrant(){
  try { const p = await dirHandle.requestPermission({ mode: 'readwrite' }); if (p === 'granted') afterConnect(); } catch(e){ alertBox('Verbindung fehlgeschlagen', esc(e.message)); }
}
function startDemo(){ demo = true; afterConnect(); }
async function afterConnect(){
  try { data = await readDisk(); connected = true; setStatus(true); }
  catch(e){
    console.error(e);
    app().innerHTML = `<div class="center card"><h2>Die Daten konnten nicht gelesen werden</h2>
      <div class="warn">${e.name === 'SyntaxError' ? 'Die Datei „' + DATA_FILE + '“ ist beschädigt oder keine QM-Datei. Sie wurde <b>nicht</b> verändert. Im Unterordner „Sicherungen“ liegt eine Kopie von jedem Tag.' : 'Der Ordner ist gerade nicht erreichbar (ist X: verbunden?).'}</div>
      <p><button class="btn" onclick="afterConnect()">Erneut versuchen</button> <button class="btn ghost" onclick="pickFolder()">Anderen Ordner wählen</button></p></div>`;
    return;
  }
  if (!data.links.length && !S().linksInit) await mutate(d => { if (d.settings.linksInit) return false; d.settings.linksInit = 1; if (!d.links.length) d.links = DEFAULT_LINKS.map(l => ({ id: uid('l'), ...l })); }, true);
  if (!ROLES[role]) return chooseRole();
  enterApp();
}
function chooseRole(){
  document.getElementById('hdr').style.display = 'none'; document.getElementById('ftr').style.display = 'none';
  app().innerHTML = `<div class="center"><h2 style="font-size:24px">Wie wird das QM-Handbuch an diesem PC benutzt?</h2>
    <p>Das wird an diesem PC gespeichert und muss nur einmal gewählt werden.</p>
    <div class="choice c2">${Object.entries(ROLES).map(([k, n]) => `<button onclick="setRole('${k}')"><span class="ic">${k === 'leitung' ? '🗝️' : '👥'}</span>${n}<small>${ROLE_DESC[k]}</small></button>`).join('')}</div>
    <p class="small muted" style="margin-top:18px">Ändern geht jederzeit oben rechts über den Knopf mit dem Namen des Arbeitsplatzes.</p></div>`;
}
function setRole(r){ if (!ROLES[r]) return; role = r; lsSet('rolle', r); ssSet('leitOk', ''); ssSet('user', ''); enterApp(); }
function roleMenu(){
  dialog('Arbeitsplatz wechseln', `<p style="margin-top:0">Dieser PC ist eingestellt als: <b>${esc(ROLES[role])}</b></p>
    <div class="choice c2">${Object.entries(ROLES).map(([k, n]) => `<button onclick="closeDlg();switchRole('${k}')" ${k === role ? 'style="border-color:var(--gold)"' : ''}>${n}<small>${ROLE_DESC[k]}</small></button>`).join('')}</div>`,
    [['Schließen', 'ghost', closeDlg]]);
}
function switchRole(r){ if (r === role) return; if (editing && !confirmLeave()) return; editing = null; setRole(r); }

/* ---------- PIN für die Leitung (Komfortschutz, keine echte Sicherheit) ---------- */
async function hash(s){
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('luisen-qm:' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch(e){ let h = 0; for (const c of 'luisen-qm:' + s) h = (h * 31 + c.charCodeAt(0)) | 0; return 'x' + h; }
}
function askPin(){
  document.getElementById('hdr').style.display = 'none'; document.getElementById('ftr').style.display = 'none';
  app().innerHTML = `<div class="center card"><h2>🔒 Leitung</h2><p>Bitte PIN bzw. Passwort eingeben:</p>
    <p><input id="pinIn" type="password" autocomplete="off" style="max-width:240px;text-align:center;font-size:22px" onkeydown="if(event.key==='Enter'){event.preventDefault();checkPin()}"></p>
    <div id="pinErr"></div>
    <p><button class="btn gold big" onclick="checkPin()">Öffnen</button></p>
    <p class="small"><a style="cursor:pointer;color:var(--navy);text-decoration:underline" onclick="setRole('team')">Als Mitarbeiter öffnen</a></p></div>`;
  setTimeout(() => document.getElementById('pinIn')?.focus(), 50);
}
async function checkPin(){
  const v = document.getElementById('pinIn').value;
  if (await hash(v) === S().pinHash) { ssSet('leitOk', '1'); enterApp(); }
  else document.getElementById('pinErr').innerHTML = '<div class="warn">PIN falsch.</div>';
}
function enterApp(){
  if (lead() && S().pinHash && ssGet('leitOk') !== '1') return askPin();
  document.getElementById('hdr').style.display = ''; document.getElementById('ftr').style.display = '';
  document.getElementById('roleBtn').textContent = ROLES[role] + ' ▾';
  render();
  updateUserBtn(); updateInstBtn();
  if (lead()) setTimeout(varchCleanup, 3000);
  setTimeout(() => { if (typeof rmCheck === 'function') rmCheck(true); }, 3500);
  if (!lsGet('welcome1')) { lsSet('welcome1', '1'); setTimeout(welcome, 300); }
}
function welcome(){
  dialog('Willkommen im QM-Handbuch', lead() ? `<p style="margin-top:0">Hier pflegen Sie das QM-Handbuch der Apotheke:</p>
    <ul><li><b>📘 Handbuch</b>: Kapitel und SOPs lesen, bearbeiten und freigeben. Jede Freigabe bekommt eine neue Version; alte Versionen bleiben erhalten.</li>
    <li><b>📋 Interne Audits</b>: oben die internen Audits, darunter die Lesebestätigungen (wer welches Kapitel gelesen hat).</li>
    <li><b>🎓 Schulungen</b>, <b>📝 Fehler &amp; Beschwerden</b> und <b>🌡️ Temperatur &amp; Hygiene</b>: Teilnahme bestätigen, Meldungen erfassen, Temperaturen und Reinigung eintragen.</li>
    <li><b>⬇️ Herunterladen</b>: einzelne Kapitel oder das ganze Handbuch als Word oder PDF – auch als Paket für den Amtsapotheker.</li>
    <li><b>🗄️ Archiv</b>: Nicht mehr benötigte Kapitel werden archiviert, nicht gelöscht.</li></ul>
    ${S().pinHash ? '' : '<div class="hint">Tipp: Legen Sie unter ⚙️ Einstellungen eine <b>PIN</b> fest, damit nur die Leitung bearbeiten kann. Einzelnen Mitarbeitern können Sie dort ebenfalls Rechte zum Bearbeiten oder Freigeben geben.</div>'}`
    : `<p style="margin-top:0">Hier lesen Sie das QM-Handbuch der Apotheke. Am Ende jedes Kapitels bestätigen Sie mit einem Klick auf Ihren Namen, dass Sie es <b>gelesen und verstanden</b> haben.</p>
    <p>Unter <b>📋 Interne Audits</b> sehen Sie Ihre Audit-Kapitel und weiter unten, was Sie noch lesen sollten. Unter <b>🎓 Schulungen</b> bestätigen Sie Ihre Teilnahme, unter <b>📝 Fehler &amp; Beschwerden</b> melden Sie, was nicht gut gelaufen ist (auch anonym), und unter <b>🌡️ Temperatur &amp; Hygiene</b> tragen Sie Messwerte und Reinigung ein.</p>`,
    [['Los geht’s', 'gold', closeDlg]]);
}

/* ---------- Zugriff auf Dokumente ---------- */
function byId(id){ return data.docs.find(x => x.id === id); }
/* Reihenfolge = Nummer (1, 2, 10 … bzw. A 1, A 2, B 1, C 10 …); Dokumente ohne Nummer kommen danach */
function sortNo(a, b){
  const an = String(a.no || ''), bn = String(b.no || '');
  if (an && bn) { const c = an.localeCompare(bn, 'de', { numeric: true, sensitivity: 'base' }); if (c) return c; }
  else if (an || bn) return an ? -1 : 1;
  return (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title, 'de');
}
function normNo(s){ return String(s ?? '').trim().replace(/\s+/g, ' ').replace(/^([A-Za-z])\s?(?=\d)/, (m, l) => l.toUpperCase() + ' ').slice(0, 12); }
/* Hauptkapitel (A, B, C …): Kapitel „A 1“, „A 2“ gehören zu Hauptkapitel A */
function groupKey(no){ const m = String(no || '').match(/^([A-Za-z])\s?\d/); return m ? m[1].toUpperCase() : ''; }
function groupTitle(k){ const g = (S().groups || []).find(x => x.key === k); return g ? g.title : ''; }
function groupLabel(k){ const t = groupTitle(k); return 'Kapitel ' + k + (t ? ' – ' + t : ''); }
function groupStarts(docs){ const m = new Map(); let last = null; for (const x of docs) { if (x.kind !== 'kap') continue; const g = groupKey(x.no); if (g && g !== last) m.set(x.id, groupLabel(g)); last = g; } return m; }
function visible(x){ return x.status === 'aktiv' && (canEdit() || x.v > 0); }
function chapters(){ return data.docs.filter(x => x.kind === 'kap' && visible(x)).sort(sortNo); }
function sopsOf(id){ return data.docs.filter(x => x.kind === 'sop' && x.parent === id && visible(x)).sort(sortNo); }
function activeDocs(){ return data.docs.filter(x => x.status === 'aktiv'); }
/* Reihenfolge wie im Handbuch: Kapitel, jeweils gefolgt von seinen SOPs (SOPs ohne gültiges Kapitel am Ende) */
function orderedDocs(filter){
  const out = [], f = filter || (x => x.status === 'aktiv' && x.v > 0);
  const caps = data.docs.filter(x => x.kind === 'kap' && f(x)).sort(sortNo);
  caps.forEach(c => { out.push(c); data.docs.filter(s => s.kind === 'sop' && s.parent === c.id && f(s)).sort(sortNo).forEach(s => out.push(s)); });
  data.docs.filter(s => s.kind === 'sop' && f(s) && !out.includes(s)).sort(sortNo).forEach(s => out.push(s));
  return out;
}
function docLabel(x){ return (x.no ? x.no + ' ' : '') + x.title; }
function docName(x){ return (x.kind === 'sop' ? 'SOP ' : 'Kapitel ') + docLabel(x); }
function reviewState(x){ if (!x.reviewDue || !x.v) return ''; const t = today(); if (x.reviewDue < t) return 'over'; if (x.reviewDue <= addMonths(t, 1)) return 'soon'; return ''; }
function activePeople(){ return data.people.filter(p => !p.off).sort((a, b) => a.name.localeCompare(b.name, 'de')); }
function personById(id){ return data.people.find(p => p.id === id); }
/* Lesebestätigung: gilt, wenn die bestätigte Version ≥ der Version ist, die gelesen werden muss */
function readOf(docId, pid){ const r = data.reads[docId]; return r && r[pid] || null; }
function readState(x, pid){ const r = readOf(x.id, pid); if (!r) return 'n'; return r.v >= (x.readV || x.v) ? 'y' : 'o'; }
function needsRead(x){ return x.status === 'aktiv' && x.v > 0 && x.readReq !== false; }
function openReadsOf(pid){ return orderedDocs().filter(x => needsRead(x) && readState(x, pid) !== 'y'); }
function openReadCount(){ let n = 0; activePeople().forEach(p => n += openReadsOf(p.id).length); return n; }
</script>
