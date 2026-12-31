(() => {
'use strict';
// =====================================================================
// Environment: desktop app (window.blush) or browser on TV / phone (HTTP)
// =====================================================================
const desk = window.blush || null;
const isWeb = !desk && /^https?:$/.test(location.protocol);
document.documentElement.classList.add(desk ? 'desk' : 'web');
const enc = encodeURIComponent;
const CID = 'w' + Math.random().toString(36).slice(2, 10);
async function call(name, ...args) {
  const r = await fetch('/api/' + name + '?args=' + enc(JSON.stringify(args)));
  const j = await r.json().catch(() => ({ error: 'réponse invalide' }));
  if (!r.ok) throw new Error(j && j.error || 'erreur');
  return j;
}
const api = desk || (isWeb ? {
  defaultDir: () => call('defaultDir'), dirs: () => call('dirs'), scan: (pid, t) => call('scan', pid, t), privSet: (pid, t, k, on, paths) => call('privSet', pid, t, k, on, paths), probe: p => call('probe', p),
  keyframe: (p, t) => call('keyframe', p, t), subs: (p, s) => call('subs', p, s), stopStreams: async () => true, on() {},
  stateGet: () => call('stateGet'), unlockProfile: (id, pw) => call('unlockProfile', id, pw), profileData: (id, t) => call('profileData', id, t),
  profileSave: (p, t, pw) => call('profileSave', p, t, pw), profileDelete: (id, t) => call('profileDelete', id, t),
  statePatch: (id, t, k, v) => call('statePatch', id, t, k, v), nowPlaying: () => call('nowPlaying'), reviews: k => call('reviews', k), ratingStats: () => call('ratingStats'), groupSave: (t, g) => call('groupSave', t, g), groupDelete: (t, id) => call('groupDelete', t, id), profileMove: (t, p, g) => call('profileMove', t, p, g), adminClearPassword: (t, p) => call('adminClearPassword', t, p), adminTransfer: (t, p) => call('adminTransfer', t, p), sprite: p => call('sprite', p), loudness: p => call('loudness', p), cropInfo: p => call('cropInfo', p), accent: p => call('accent', p),
  journalPlay: (i, t, title) => call('journalPlay', i, t, title), guestJoin: c => call('guestJoin', c), tmdbSearch: q => call('tmdbSearch', q), tmdbMovie: id => call('tmdbMovie', id), tmdbPerson: (n, id) => call('tmdbPerson', n, id), tmdbSuggest: l => call('tmdbSuggest', l), tmdbMood: q => call('tmdbMood', q), subSearch: q => call('subSearch', q), requestList: (i, t) => call('requestList', i, t), requestAdd: (i, t, it) => call('requestAdd', i, t, it), requestSet: (i, t, r, st) => call('requestSet', i, t, r, st), requestDelete: (i, t, r) => call('requestDelete', i, t, r), requestAck: (i, t) => call('requestAck', i, t),
  hubSend: (t, d) => call('hubSend', t, d, CID)
} : null);
const URLS = {
  file: (p, v, dl) => desk ? 'media://file/' + enc(p) + (v ? '?v=' + v : '') : '/media/file?p=' + enc(p) + (v ? '&v=' + v : '') + (dl ? '&dl=1' : ''),
  stream: (p, o) => {
    const qs = 't=' + o.t.toFixed(3) + '&a=' + o.a + (o.enc ? '&enc=1' : '') + (o.vc ? '&vc=' + o.vc : '') + (o.q ? '&q=' + o.q : '') + (o.ad ? '&ad=' + o.ad : '') + '&n=' + Date.now();
    return desk ? 'media://stream/' + enc(p) + '?' + qs : '/media/stream?p=' + enc(p) + '&' + qs;
  },
  hls: (p, o) => '/media/hls/index.m3u8?p=' + enc(p) + '&a=' + o.a + (o.q ? '&q=' + o.q : '') + (o.ad ? '&ad=' + o.ad : '') + '&s=' + HLS_SID
};
// iPhone, iPad et Safari refusent le flux MP4 continu : ils passent par HLS, qu'ils lisent nativement
const UA = navigator.userAgent;
const APPLE = !desk && (/iP(hone|ad|od)/.test(UA) || (/Macintosh/.test(UA) && /Safari/.test(UA) && !/Chrome|Chromium|Edg|Android/.test(UA)));
const HLS_SID = Math.random().toString(36).slice(2, 12);
const TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches;
if (TOUCH) document.body.classList.add('touch');

// =====================================================================
// Helpers
// =====================================================================
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('blush.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('blush.' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('blush.' + k); } catch (e) {} }
};
const ICON = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5.5c0-1 1.1-1.6 1.9-1.1l10 6.5c.8.5.8 1.7 0 2.2l-10 6.5c-.8.5-1.9-.1-1.9-1.1z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2"><path d="m15 5-7 7 7 7"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke-width="2"><path d="m9 5 7 7-7 7"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="m17 9 5 6M22 9l-5 6"/></svg>',
  star: '<svg viewBox="0 0 24 24" width="14" height="14" fill="var(--pink)" style="vertical-align:-2px"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>',
  dl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>'
};
const PAL = [['#ff5fa2', '#5a1035'], ['#ffb3d1', '#3b0d2a'], ['#ff7eb6', '#2a0f3d'], ['#f9a8c9', '#4a1426'], ['#ff4d8d', '#1f0b24'], ['#ffd0e4', '#5b2142'], ['#ff8fb8', '#33102e']];
const SWATCH = [['#ffc2dc', '#ff5fa2'], ['#ffd6a8', '#ff7a59'], ['#c9b8ff', '#7b5cff'], ['#a8ecd8', '#22b38a'], ['#a8d8ff', '#3a8dff'], ['#fff0a8', '#f2b705'], ['#e3e3e3', '#8a7f86']];
const THEMES = [
  { name: 'Rose', pink: '#ff5fa2', soft: '#ffc2dc' }, { name: 'Rouge', pink: '#ff4d5e', soft: '#ffc0c6' },
  { name: 'Violet', pink: '#a77bff', soft: '#ddcdff' }, { name: 'Bleu', pink: '#4da3ff', soft: '#c3e0ff' },
  { name: 'Vert', pink: '#2fd08a', soft: '#b9f1d8' }, { name: 'Orange', pink: '#ff8a3d', soft: '#ffd3b5' }
];
const LANG = { fre: 'Français', fra: 'Français', fr: 'Français', eng: 'Anglais', en: 'Anglais', spa: 'Espagnol', es: 'Espagnol', ger: 'Allemand', deu: 'Allemand', de: 'Allemand', ita: 'Italien', it: 'Italien', jpn: 'Japonais', ja: 'Japonais', por: 'Portugais', pt: 'Portugais', kor: 'Coréen', ko: 'Coréen', chi: 'Chinois', zho: 'Chinois', rus: 'Russe', ara: 'Arabe', dut: 'Néerlandais', nld: 'Néerlandais', und: '' };
const langName = l => LANG[(l || '').toLowerCase()] ?? (l || '');
const isFr = l => /^(fre|fra|fr|french|vf|vff)/i.test(l || '');
const noAcc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
function parse(name) {
  const base = name.replace(/\.[^.]+$/, '');
  const m = base.match(/(?:^|[\s._(\[-])((?:19|20)\d{2})(?=[\s._)\]-]|$)/);
  const year = m ? m[1] : '';
  let t = base;
  if (year) { const i = t.lastIndexOf(year); if (i > 0) t = t.slice(0, i); }
  t = t.replace(/\b(2160p|1080p|720p|480p|4k|uhd|imax|x264|x265|h\.?264|h\.?265|hevc|bluray|brrip|web-?dl|webrip|hdrip|dvdrip|multi|vff|vf2|vfq|vf|vostfr|french|truefrench|subfrench|ac3|dts)\b.*$/i, '');
  t = t.replace(/[._]+/g, ' ').replace(/[\s\-\[(]+$/, '').replace(/\s+/g, ' ').trim() || base;
  return { ptitle: t.charAt(0).toUpperCase() + t.slice(1), pyear: year };
}
const fmtSize = b => b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' Go' : Math.max(1, Math.round(b / 1e6)) + ' Mo';
const fmtDate = ms => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const fmtRun = m => m ? (m >= 60 ? Math.floor(m / 60) + ' h ' + String(Math.round(m % 60)).padStart(2, '0') : Math.round(m) + ' min') : '';
function fmtTime(s) {
  if (!isFinite(s) || s < 0) s = 0;
  s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
}
const epCode = f => 'S' + String(f.ep.s).padStart(2, '0') + 'E' + String(f.ep.e).padStart(2, '0');
window.addEventListener('error', e => { if (desk && desk.logError) desk.logError(e.message + ' @' + (e.lineno || '')); });
window.addEventListener('unhandledrejection', e => { if (desk && desk.logError) desk.logError('promesse : ' + (e.reason && e.reason.message || e.reason)); });

// =====================================================================
// State
// =====================================================================
let films = [], metas = {}, showMetas = {}, dirs = [], sig = null, query = '', current = null;
let view = 'home', person = '', viewArg = '';
let profiles = [], me = null, token = '';
const D = {}; // current profile data
const DEF = { progress: {}, seen: {}, watched: {}, prefs: {}, list: {}, cols: [], ratings: {}, reviews: {}, reviewAt: {}, stats: { time: 0, genres: {}, plays: {}, days: {} }, filmPrefs: {}, queue: [], bookmarks: {}, tags: {}, pnotes: {}, sessions: [], badges: {}, hidden: {}, smart: [], sagaEdit: { out: {}, custom: [] }, dirsOff: {}, follow: { people: [], seen: {}, noSug: {} }, quiz: { best: 0, plays: 0 }, duel: { elo: {}, cnt: {}, n: 0 }, home: { order: [], hide: {} } };
const tokens = store.get('tokens', {});
const saveTimers = {};
function saveP(k) {
  if (!me) return;
  clearTimeout(saveTimers[k]);
  const pid = me.id, val = D[k];
  saveTimers[k] = setTimeout(() => { api.statePatch(pid, token, k, val).catch(e => { if (/verrouill/.test(e.message)) showWho(); }); }, 400);
}
const progress = new Proxy({}, { get: (_, k) => (D.progress || {})[k], set: (_, k, v) => { D.progress[k] = v; return true; }, deleteProperty: (_, k) => { delete D.progress[k]; return true; }, has: (_, k) => k in (D.progress || {}) });

const meta = f => { const m = metas[f.path]; return m && m.tmdbId && !m.episode ? m : null; };
const epMeta = f => { const m = metas[f.path]; return m && m.episode ? m : null; };
const showMeta = key => { const m = showMetas[key]; return m && m.tmdbId ? m : null; };
const T = f => f.ep ? (showMeta(f.ep.key) ? showMeta(f.ep.key).title : f.ep.name) : (meta(f) ? meta(f).title : f.ptitle);
const Y = f => { const m = meta(f); return (m && m.year) || f.pyear; };
const epTitle = f => { const m = epMeta(f); return m && m.name ? m.name : f.ep.title || 'Épisode ' + f.ep.e; };
// nom d'une saison : celui de son dossier quand la série est rangée à la main (Partie 3 - …), sinon « Saison N »
const seasonName = (key, n) => { const f = films.find(x => x.ep && x.ep.key === key && x.ep.s === n && x.ep.sname); return f ? f.ep.sname : 'Saison ' + n; };
const keyOf = f => f.ep ? 's:' + f.ep.key : 'f:' + f.path;
function cardImg(f) {
  const m = meta(f), em = epMeta(f);
  if (f.poster) { const [p, v] = f.poster.split('?v='); return URLS.file(p, v); }
  if (em && em.still) return URLS.file(em.still);
  if (m && m.backdrop) return URLS.file(m.backdrop);
  if (f.thumb) return URLS.file(f.thumb, f.thumbV || 1);
  return '';
}
function heroImg(f) {
  const m = f.ep ? showMeta(f.ep.key) : meta(f);
  if (m && m.backdropHd) return URLS.file(m.backdropHd);
  return cardImg(f);
}
function pct(f) { const p = progress[f.id]; return p && p.d ? Math.min(100, p.t / p.d * 100) : 0; }
function badges(f) {
  const pr = f.probe; if (!pr) return [];
  const out = [];
  if (pr.height >= 2000) out.push('4K'); else if (pr.height >= 1000) out.push('HD');
  if (pr.hdr) out.push('HDR');
  if (pr.audios.some(a => a.ch >= 6)) out.push('5.1');
  const fr = pr.audios.some(a => isFr(a.lang) || /\bvf/i.test(a.title));
  const other = pr.audios.some(a => a.lang && !isFr(a.lang) && a.lang !== 'und');
  if (fr) out.push('VF');
  if (other && (f.extSubs.length || pr.subs.some(s => s.text))) out.push('VOSTFR');
  return out;
}
const KID_OK = ['U', 'TP', '0', '6', '10'];
const pnorm = p => String(p).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
function dirOfPath(p) {
  const n = pnorm(p); let best = '';
  for (const d of dirs) { const x = pnorm(d); if ((n === x || n.startsWith(x + '/')) && x.length > best.length) best = x; }
  return best;
}
function visible(f) {
  if (me && D.hidden && D.hidden[keyOf(f)]) return false;
  if (me && D.dirsOff) { const off = Object.keys(D.dirsOff).filter(x => D.dirsOff[x]); if (off.length) { const d = dirOfPath(f.path); if (d && off.some(x => pnorm(x) === d)) return false; } }
  if (!me || !me.kid) return true;
  const m = f.ep ? showMeta(f.ep.key) : meta(f);
  if (!m) return false;
  if (m.cert) return KID_OK.includes(String(m.cert).toUpperCase());
  return (m.genres || []).some(g => /animation|familial|famille/i.test(g));
}

// Movies grouped by identity (same film in several files = versions), episodes grouped by show
let movies = [], shows = [];
let sagas = [], sagaIdx = new Map(), sagaBack = 'films';
function bestOf(list) { return list.slice().sort((a, b) => ((b.probe || {}).height || 0) - ((a.probe || {}).height || 0) || b.size - a.size)[0]; }
function buildIndex() {
  const groups = new Map();
  for (const f of films) {
    if (f.ep || !visible(f)) continue;
    const m = meta(f);
    const k = m ? 't' + m.tmdbId : 'n' + noAcc(f.ptitle) + f.pyear;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(f);
  }
  movies = [...groups.entries()].map(([gk, list]) => { const rep = bestOf(list); rep.versions = list.length > 1 ? list : null; for (const x of list) { x.rep = rep; x.gk = gk; } return rep; });
  const sm = new Map();
  for (const f of films) {
    if (!f.ep || !visible(f)) continue;
    if (!sm.has(f.ep.key)) sm.set(f.ep.key, { key: f.ep.key, name: f.ep.name, eps: [] });
    sm.get(f.ep.key).eps.push(f);
  }
  shows = [...sm.values()].map(s => { s.eps.sort((a, b) => a.ep.s - b.ep.s || a.ep.e - b.ep.e); s.added = Math.max(...s.eps.map(e => e.added)); return s; });
  buildSagas();
}
// Sagas : collection TMDB quand elle existe, sinon regroupement par début de titre
const SG_STOP = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'de', 'des', 'du', 'd', 'et', 'a', 'au', 'aux', 'the', 'of', 'and', 'an', 'en', 'sur', 'dans']);
const sgToks = t => noAcc(t).split(/[^a-z0-9]+/).filter(w => w && !SG_STOP.has(w));
const sgNorm = w => noAcc(w).replace(/[^a-z0-9]/g, '');
const sgClean = n => { const r = String(n || '').replace(/\s*[-–:]?\s*\(?(saga|collection|trilogie|franchise|anthologie)\)?\s*$/i, '').replace(/^(la |le |les )?(saga|collection|trilogie)\s+(de |du |des |d['’])?/i, '').trim(); return r || String(n || ''); };
const sgKey = f => { const m = meta(f); return (m && m.release) || (Y(f) ? Y(f) + '-00-00' : '9999'); };
const sgOrder = (a, b) => sgKey(a).localeCompare(sgKey(b)) || T(a).localeCompare(T(b), 'fr', { numeric: true });
function sgPrefixName(list) {
  const ws = list.map(f => String(T(f)).split(/\s+/).filter(Boolean));
  const max = Math.min(...ws.map(w => w.length)); let n = 0;
  for (; n < max; n++) { const k = sgNorm(ws[0][n]); if (!ws.every(w => sgNorm(w[n]) === k)) break; }
  const out = ws[0].slice(0, n);
  while (out.length) { const k = sgNorm(out[out.length - 1]); if (!k || SG_STOP.has(k) || /^(\d+|i{1,3}|iv|vi{0,3}|ix|x)$/.test(k)) out.pop(); else break; }
  return out.join(' ').replace(/[\s:–—-]+$/, '') || String(T(list[0]));
}
function buildSagas() {
  sagas = []; sagaIdx = new Map();
  const se = D.sagaEdit || {}, out = se.out || {}, custom = se.custom || [];
  const taken = new Set(); for (const c of custom) for (const g of c.ids) taken.add(g);
  const byDir = new Map(); // films rangés dans Sagas/<Nom> : le dossier fait la saga
  for (const f of movies) if (f.saga) { const k = f.saga.toLowerCase(); if (!byDir.has(k)) byDir.set(k, { name: f.saga, list: [] }); byDir.get(k).list.push(f); }
  const inDir = new Set([...byDir.values()].flatMap(g => g.list.map(f => f.id)));
  const pool = movies.filter(f => !out[f.gk] && !taken.has(f.gk) && !inDir.has(f.id));
  const used = new Set(), byCol = new Map();
  for (const f of pool) { const m = meta(f); if (m && m.collection) { const l = byCol.get(m.collection.id) || []; l.push(f); byCol.set(m.collection.id, l); } }
  const add = (key, name, list) => { const sg = { key, name, films: list.slice().sort(sgOrder), added: Math.max(...list.map(f => f.added)) }; sagas.push(sg); for (const f of list) { sagaIdx.set(f.id, sg); used.add(f.id); } };
  for (const [k, g] of byDir) add('d' + k, g.name, g.list);
  const tm = [];
  for (const [id, l] of byCol) if (l.length >= 2) { const name = sgClean(meta(l[0]).collection.name); tm.push({ key: 'c' + id, name, list: l, tk: sgToks(name) }); }
  // un film sans fiche rejoint la saga TMDB dont son titre commence par le nom
  const inTm = new Set(tm.flatMap(g => g.list.map(f => f.id))), rest = [];
  for (const f of pool) {
    if (inTm.has(f.id)) continue;
    const t = sgToks(T(f)), g = tm.find(x => x.tk.length && x.tk.every((w, i) => t[i] === w) && (x.tk.length >= 2 || x.tk[0].length >= 5));
    if (g) g.list.push(f); else rest.push(f);
  }
  for (const g of tm) add(g.key, g.name, g.list);
  const tk = new Map(rest.map(f => [f.id, sgToks(T(f))])), par = new Map(rest.map(f => [f.id, f.id]));
  const find = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; };
  const buckets = new Map();
  for (const f of rest) { const w = tk.get(f.id)[0]; if (!w) continue; if (!buckets.has(w)) buckets.set(w, []); buckets.get(w).push(f); }
  for (const l of buckets.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = tk.get(l[i].id), b = tk.get(l[j].id); let c = 0;
    while (c < a.length && c < b.length && a[c] === b[c]) c++;
    if (c >= 2 || (c === Math.min(a.length, b.length) && c >= 1 && a[0].length >= 5)) par.set(find(l[i].id), find(l[j].id));
  }
  const cl = new Map();
  for (const f of rest) { const r = find(f.id); if (!cl.has(r)) cl.set(r, []); cl.get(r).push(f); }
  for (const l of cl.values()) if (l.length >= 2) { const name = sgPrefixName(l); add('t' + (sgNorm(name) || l[0].id), name, l); }
  const byGk = new Map(movies.map(f => [f.gk, f]));
  for (const c of custom) { const l = c.ids.map(g => byGk.get(g)).filter(Boolean); if (l.length) add('u' + c.id, c.name, l); }
  sagas.sort((a, b) => b.added - a.added);
}
function collapseSagas(list) {
  if (!store.get('sagas', true)) return list;
  const cnt = new Map();
  for (const f of list) { const sg = sagaIdx.get(f.id); if (sg) cnt.set(sg, (cnt.get(sg) || 0) + 1); }
  const done = new Set(), out = [];
  for (const f of list) { const sg = sagaIdx.get(f.id); if (sg && cnt.get(sg) >= 2) { if (!done.has(sg)) { done.add(sg); out.push(sg); } } else out.push(f); }
  return out;
}
const showOf = key => shows.find(s => s.key === key);
const showTitle = s => showMeta(s.key) ? showMeta(s.key).title : s.name;
const queueBtn = k => '<button class="btn sec" data-queue="' + esc(k) + '" aria-pressed="' + (D.queue || []).includes(k) + '">' + ((D.queue || []).includes(k) ? 'Dans la file' : 'À suivre') + '</button>';
const privBlock = k => {
  const tg = (D.tags && D.tags[k]) || [];
  return '<div class="priv" data-pblock="' + esc(k) + '"><h4>Mes tags et notes</h4><div class="tagrow">' + tg.map(t => '<span class="tagchip"><button data-tagq="' + esc(t) + '">' + esc(t) + '</button><button class="tx" data-tagdel="' + esc(t) + '" data-k="' + esc(k) + '" aria-label="Retirer le tag ' + esc(t) + '">×</button></span>').join('') +
    '<input class="field tagin" data-tagadd="' + esc(k) + '" maxlength="24" placeholder="+ tag" aria-label="Ajouter un tag"></div>' +
    '<textarea class="field" data-pnote="' + esc(k) + '" rows="2" maxlength="1000" placeholder="Note privée, visible par toi seul">' + esc((D.pnotes || {})[k] || '') + '</textarea></div>';
};
const sessBtn = k => '<button class="btn sec" data-sessform="' + esc(k) + '">Programmer une séance</button>';
const sessForm = k => '<div class="sessform" id="sessForm" hidden><div class="seg"><button data-sessq="tonight">Ce soir 21 h</button><button data-sessq="tomorrow">Demain 21 h</button><button data-sessq="sat">Samedi 20 h 30</button></div><div class="pickrow mini"><input type="datetime-local" class="field" id="sessAt" aria-label="Date et heure de la séance"><button class="btn pri sm" data-sessgo="' + esc(k) + '">Programmer</button><button class="btn sec sm" data-sesscal="' + esc(k) + '">Google Agenda</button></div></div>';
const seenBtns = (s, cs) => {
  const allS = s.eps.filter(e => e.ep.s === cs).every(e => D.watched[e.path]), all = s.eps.every(e => D.watched[e.path]);
  return '<div class="acts seenacts"><button class="btn sec sm" data-seen="season" data-skey="' + esc(s.key) + '" data-s="' + cs + '">Saison ' + cs + (allS ? ' : marquer non vue' : ' : marquer comme vue') + '</button><button class="btn sec sm" data-seen="all" data-skey="' + esc(s.key) + '" data-s="' + cs + '">' + (all ? 'Tout marquer non vu' : 'Tout marquer comme vu') + '</button></div>';
};
const bkSheet = f => { const l = bkOf(f); return l.length ? '<div class="bks"><h4>Signets</h4><div class="bkrow2">' + l.map(b => '<button data-bkopen="' + esc(f.id) + '" data-t="' + b.t + '"><b>' + fmtTime(b.t) + '</b>' + esc(b.note || 'Signet') + '</button>').join('') + '</div></div>' : ''; };
const spoilCls = f => (!D.watched[f.path] && !progress[f.id]) ? ' sp' : '';
function showResume(s) {
  const withP = s.eps.filter(e => progress[e.id]).sort((a, b) => progress[b.id].at - progress[a.id].at)[0];
  if (withP) return withP;
  const lastSeen = s.eps.filter(e => D.watched[e.path]).sort((a, b) => D.watched[b.path] - D.watched[a.path])[0];
  if (lastSeen) { const i = s.eps.indexOf(lastSeen); if (i < s.eps.length - 1) return s.eps[i + 1]; }
  return s.eps.find(e => !D.watched[e.path]) || s.eps[0];
}

// =====================================================================
// Cards & rows
// =====================================================================
function art(f, extra, src, cls) {
  src = src === undefined ? cardImg(f) : src;
  if (src) return '<div class="art ' + (cls || '') + '"><img alt="" loading="lazy" src="' + esc(src) + '">' + (extra || '') + '</div>';
  const title = f.ep ? T(f) : T(f), h = hash(title), p = PAL[h % PAL.length];
  return '<div class="art gen ' + (cls || '') + '" style="--a:' + p[0] + ';--b:' + p[1] + ';--r:' + (h % 360) + 'deg"><span class="ring"></span><span class="ring"></span><span class="t">' + esc(title) + '</span>' + (f.ep ? '<span class="y">' + epCode(f) + '</span>' : Y(f) ? '<span class="y">' + esc(Y(f)) + '</span>' : '') + (extra || '') + '</div>';
}
function card(f) {
  const p = pct(f), m = meta(f), pr = progress[f.id];
  const bd = badges(f).filter(b => b === '4K' || b === 'HDR')[0];
  const rs = RS[keyOf(f.rep || f)];
  const extra = '<span class="hover-play">' + ICON.play + '</span>' + (bd ? '<span class="qb">' + bd + '</span>' : '') + (rs && !f.ep ? '<span class="rs">★ ' + String(rs.avg).replace('.', ',') + '</span>' : '') + (D.watched[f.path] ? '<span class="seen">Vu</span>' : '') + (p > 0 ? '<span class="prog"><i style="width:' + p.toFixed(1) + '%"></i></span>' : '');
  if (f.ep) {
    return '<button class="card" data-play="' + esc(f.id) + '" data-hover="' + esc(f.id) + '">' + art(f, extra) +
      '<p class="nm">' + esc(T(f)) + '</p><p class="sm">' + esc(epCode(f) + ' · ' + epTitle(f)) + (pr ? ' · reste ' + fmtRun((pr.d - pr.t) / 60) : '') + '</p></button>';
  }
  const sub = pr ? ['Reste ' + fmtRun((pr.d - pr.t) / 60)] : [Y(f), m && m.runtime ? fmtRun(m.runtime) : fmtSize(f.size), m && m.genres[0]].filter(Boolean);
  return '<button class="card" data-id="' + esc(f.id) + '" data-hover="' + esc(f.id) + '">' + art(f, extra) +
    '<p class="nm">' + esc(T(f)) + '</p><p class="sm">' + sub.map(esc).join(' · ') + '</p></button>';
}
function showCard(s) {
  const m = showMeta(s.key), rs = RS['s:' + s.key];
  const img = m && m.backdrop ? URLS.file(m.backdrop) : cardImg(s.eps[0]);
  const seasons = new Set(s.eps.map(e => e.ep.s)).size;
  const fake = { ep: s.eps[0].ep, path: s.eps[0].path, extSubs: [], probe: null };
  return '<button class="card" data-show="' + esc(s.key) + '">' + art(fake, '<span class="hover-play">' + ICON.info + '</span>' + (rs ? '<span class="rs">★ ' + String(rs.avg).replace('.', ',') + '</span>' : ''), img) +
    '<p class="nm">' + esc(showTitle(s)) + '</p><p class="sm">' + esc(seasons + (seasons > 1 ? ' saisons' : ' saison') + ' · ' + s.eps.length + ' épisode' + (s.eps.length > 1 ? 's' : '')) + '</p></button>';
}
function anyCard(x) { return x.tf ? tfAny(x) : x.ann ? annCard(x) : x.dirName ? dirCard(x) : x.films ? sagaCard(x) : x.eps ? showCard(x) : card(x); }
function row(key, title, list, sub) {
  if (!list.length) return '';
  return '<section class="row" data-row="' + esc(key) + '"><div class="rh"><h2>' + esc(title) + '<span class="n">' + list.length + '</span></h2>' + (sub || '') + '<div class="nav"><button data-scroll="-1" aria-label="Précédent">' + ICON.left + '</button><button data-scroll="1" aria-label="Suivant">' + ICON.right + '</button></div></div><div class="track">' + list.map(anyCard).join('') + '</div></section>';
}
const grid = list => list.length ? '<div class="grid">' + list.map(anyCard).join('') + '</div>' : '';
const sgRun = fs => { const r = fs.map(f => (meta(f) || {}).runtime || 0); return r.every(Boolean) ? r.reduce((n, x) => n + x, 0) : 0; };
const sagaOf = f => { const sg = sagaIdx.get((f.rep || f).id); return sg ? sg.films : []; };
function sagaCard(sg) {
  const fs = sg.films, seen = fs.filter(f => D.watched[f.path]).length, p = seen / fs.length * 100;
  const ys = fs.map(f => Number(Y(f))).filter(Boolean), y0 = Math.min(...ys), y1 = Math.max(...ys), yr = ys.length ? (y0 === y1 ? String(y0) : y0 + ' à ' + y1) : '';
  const tot = sgRun(fs);
  const extra = '<span class="hover-play">' + ICON.info + '</span><span class="qb">' + fs.length + ' films</span>' + (seen ? '<span class="prog"><i style="width:' + p.toFixed(1) + '%"></i></span>' : '');
  return '<button class="card saga" data-saga="' + esc(sg.key) + '"><div class="stk">' + art(fs[0], extra) + '</div><p class="nm">' + esc(sg.name) + '</p><p class="sm">' + [yr, seen ? seen + '/' + fs.length + ' vus' : fmtRun(tot)].filter(Boolean).map(esc).join(' · ') + '</p></button>';
}
function nextOf(f) {
  if (f.ep) { const s = showOf(f.ep.key); if (!s) return null; const i = s.eps.findIndex(x => x.id === f.id); return i >= 0 && i < s.eps.length - 1 ? s.eps[i + 1] : null; }
  const s = sagaOf(f.rep || f); const i = s.findIndex(x => x.id === (f.rep || f).id); return i >= 0 && i < s.length - 1 ? s[i + 1] : null;
}
const keyItem = k => k.startsWith('s:') ? showOf(k.slice(2)) : movies.find(m => 'f:' + m.path === k || (m.versions || []).some(v => 'f:' + v.path === k));
const queueItems = () => (D.queue || []).map(keyItem).filter(Boolean);
const queueKeyOf = f => f.ep ? 's:' + f.ep.key : 'f:' + (f.rep || f).path;
function queueDrop(f) {
  if (!D.queue || !D.queue.length) return;
  const ks = f.ep ? ['s:' + f.ep.key] : ['f:' + f.path, 'f:' + (f.rep || f).path, ...((f.rep || f).versions || []).map(v => 'f:' + v.path)];
  const n = D.queue.filter(k => !ks.includes(k)); if (n.length !== D.queue.length) { D.queue = n; saveP('queue'); scheduleRender(); }
}
// what plays after f: next episode, otherwise what the person queued, otherwise the next film of the saga
function nextPlay(f) {
  nextPlay.q = false;
  const q = () => { for (const k of D.queue || []) { const it = keyItem(k); if (!it) continue; if (it.eps) { const e = showResume(it); if (e && e.id !== f.id) { nextPlay.q = true; return e; } } else if (it.id !== f.id && it.path !== f.path) { nextPlay.q = true; return it; } } return null; };
  if (f.ep) return nextOf(f) || q();
  return q() || nextOf(f);
}
const listItems = () => Object.entries(D.list).sort((a, b) => b[1] - a[1]).map(([k]) => k.startsWith('s:') ? showOf(k.slice(2)) : movies.find(m => 'f:' + m.path === k || (m.versions || []).some(v => 'f:' + v.path === k))).filter(Boolean);
const colItems = c => c.items.map(k => k.startsWith('s:') ? showOf(k.slice(2)) : movies.find(m => 'f:' + m.path === k || (m.versions || []).some(v => 'f:' + v.path === k))).filter(Boolean);

// =====================================================================
// Recommendations & smart search
// =====================================================================
function recommendations() {
  const recent = Object.entries(D.seen).sort((a, b) => b[1] - a[1]).map(([p]) => movies.find(m => m.path === p)).filter(f => f && meta(f)).slice(0, 2);
  return recent.map(src => {
    const ms = meta(src);
    const scored = movies.filter(f => f !== src && !D.watched[f.path] && meta(f)).map(f => {
      const m = meta(f); let s = 0;
      for (const g of m.genres) if (ms.genres.includes(g)) s += 1;
      for (const c of m.cast) if (ms.cast.includes(c)) s += 2;
      for (const d of m.director) if (ms.director.includes(d)) s += 3;
      if (m.collection && ms.collection && m.collection.id === ms.collection.id) s += 4;
      return { f, s: s + (m.vote || 0) / 20 };
    }).filter(x => x.s >= 1.5).sort((a, b) => b.s - a.s).slice(0, 12).map(x => x.f);
    return { src, list: scored };
  }).filter(r => r.list.length);
}
const GENRE_WORDS = { action: 'Action', aventure: 'Aventure', animation: 'Animation', anime: 'Animation', dessin: 'Animation', comedie: 'Comédie', drole: 'Comédie', crime: 'Crime', policier: 'Crime', documentaire: 'Documentaire', drame: 'Drame', famille: 'Familial', familial: 'Familial', fantastique: 'Fantastique', histoire: 'Histoire', historique: 'Histoire', horreur: 'Horreur', peur: 'Horreur', musique: 'Musique', musical: 'Musique', mystere: 'Mystère', romance: 'Romance', romantique: 'Romance', amour: 'Romance', sf: 'Science-Fiction', 'science-fiction': 'Science-Fiction', science: 'Science-Fiction', thriller: 'Thriller', guerre: 'Guerre', western: 'Western' };
function smartSearch(q) {
  let s = noAcc(q).trim();
  const crit = { genres: [], from: 0, to: 9999, people: [], unseen: false, short: false, long: false, words: [] };
  s = s.replace(/annees?\s*(\d{2,4})|(\d{2})s\b|(19|20)(\d)0s?\b/g, (m0, a, b, c, d) => {
    let y = a || b || (c && d ? c + d + '0' : '');
    if (y && y.length === 2) y = (Number(y) > 30 ? '19' : '20') + y;
    if (y) { crit.from = Number(y); crit.to = Number(y) + 9; }
    return ' ';
  });
  s = s.replace(/\b(19|20)\d{2}\b/g, m0 => { crit.from = crit.to = Number(m0); return ' '; });
  s = s.replace(/\b(?:avec|de|par|realise par)\s+([a-z' -]+?)(?=\s+(?:avec|de|par)\b|$)/g, (m0, n) => { crit.people.push(n.trim()); return ' '; });
  if (/\bnon vus?\b|\bpas vus?\b/.test(s)) { crit.unseen = true; s = s.replace(/\bnon vus?\b|\bpas vus?\b/g, ' '); }
  if (/\bcourts?\b/.test(s)) { crit.short = true; s = s.replace(/\bcourts?\b/g, ' '); }
  if (/\blongs?\b/.test(s)) { crit.long = true; s = s.replace(/\blongs?\b/g, ' '); }
  for (const w of s.split(/\s+/).filter(Boolean)) {
    const g = GENRE_WORDS[w] || GENRE_WORDS[w.replace(/s$/, '')];
    if (g) crit.genres.push(g); else if (!/^(film|films|serie|series|des|les|un|une|du|le|la|et)$/.test(w)) crit.words.push(w);
  }
  const items = [...movies, ...shows];
  return items.map(x => {
    const isShow = !!x.eps;
    const m = isShow ? showMeta(x.key) || {} : meta(x) || {};
    const title = noAcc([isShow ? showTitle(x) : T(x), m.original, isShow ? x.name : x.ptitle, (!isShow && (sagaIdx.get(x.id) || {}).name) || (m.collection && m.collection.name), ((D.tags || {})[isShow ? 's:' + x.key : 'f:' + x.path] || []).join(' ')].join(' '));
    const year = Number(isShow ? m.year : Y(x)) || 0;
    const ppl = noAcc([...(m.cast || []), ...(m.director || [])].join(' | '));
    if (crit.genres.length && !crit.genres.every(g => (m.genres || []).includes(g))) return null;
    if ((crit.from || crit.to < 9999) && (year < crit.from || year > crit.to)) return null;
    if (crit.people.length && !crit.people.every(p => ppl.includes(p))) return null;
    if (crit.unseen && !isShow && D.watched[x.path]) return null;
    if (crit.short && (m.runtime || 999) > 100) return null;
    if (crit.long && (m.runtime || 0) < 130) return null;
    let score = 1;
    for (const w of crit.words) {
      if (title.includes(w)) score += 3;
      else if (ppl.includes(w)) score += 2;
      else if (noAcc((m.genres || []).join(' ') + ' ' + (m.overview || '')).includes(w)) score += 1;
      else return null;
    }
    return { x, score: score + (m.vote || 0) / 10 };
  }).filter(Boolean).sort((a, b) => b.score - a.score).map(r => r.x);
}

// =====================================================================
// Views
// =====================================================================
function setView(v, arg) {
  view = v; viewArg = arg || '';
  $$('#tabs [data-view]').forEach(b => b.toggleAttribute('aria-current', b.dataset.view === v));
  stopTrailer();
  render();
  window.scrollTo({ top: 0 });
  const el = $('#view'); el.classList.remove('anim'); void el.offsetWidth; el.classList.add('anim');
}
function render() {
  if (!me) return;
  buildIndex();
  const keep = {};
  $$('.row[data-row] .track').forEach(t => { keep[t.closest('.row').dataset.row] = t.scrollLeft; });
  const rows = $('#rows'), hero = $('#hero');
  if (!loaded) {
    hero.hidden = view !== 'home'; hero.innerHTML = '<div class="sk skhero" style="position:absolute;inset:0;border-radius:0"></div>';
    rows.innerHTML = [0, 1, 2].map(() => '<div class="skrow"><div class="sk h"></div><div class="tr">' + '<div class="sk"></div>'.repeat(6) + '</div></div>').join('');
    return;
  }
  hero.hidden = !(view === 'home' && !query);
  if (query) {
    const hits = smartSearch(query);
    rows.innerHTML = '<section class="page"><h1 class="ph">Résultats pour « ' + esc(query) + ' »<span class="n">' + hits.length + '</span></h1>' + (hits.length ? grid(hits) : '<p class="empty">Aucun titre trouvé. Essaie « comédie années 2000 », « avec Brad Pitt », « horreur non vu ».</p>') + (!hits.length && api.requestAdd ? '<div class="acts" style="margin:0 max(3vw,20px) 10px"><button class="btn sec" data-rqfrom>Demander ce film</button></div>' : '') + (api.subSearch && noAcc(query).trim().length >= 3 ? '<div id="subHits"></div>' : '') + '</section>';
    if ($('#subHits')) subSearchRun(query);
  } else if (view === 'home') renderHome();
  else if (view === 'films') renderFilms();
  else if (view === 'series') renderSeries();
  else if (view === 'list') renderList();
  else if (view === 'cinema') renderCinema();
  else if (view === 'mood') renderMood();
  else if (view === 'stats') renderStats();
  else if (view === 'person') renderPerson();
  else if (view === 'saga') renderSaga();
  $$('.row[data-row] .track').forEach(t => { const k = t.closest('.row').dataset.row; if (keep[k]) t.scrollLeft = keep[k]; });
  focusFix();
}
const sessWhen = at => {
  const d = new Date(at), t = new Date(), day0 = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day0(d) - day0(t)) / 864e5), hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return (diff === 0 ? 'Ce soir' : diff === 1 ? 'Demain' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })) + ' à ' + hm;
};
function sessPreset(w) {
  const d = new Date(), at = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 21, 0);
  if (w === 'tomorrow') at.setDate(at.getDate() + 1);
  else if (w === 'sat') { at.setHours(20, 30); at.setDate(at.getDate() + ((6 - at.getDay() + 7) % 7 || (at < d ? 7 : 0))); }
  else if (at < d) at.setDate(at.getDate() + 1);
  const z = n => String(n).padStart(2, '0');
  $('#sessAt').value = at.getFullYear() + '-' + z(at.getMonth() + 1) + '-' + z(at.getDate()) + 'T' + z(at.getHours()) + ':' + z(at.getMinutes());
}
function sessBlock() {
  const list = (D.sessions || []).filter(x => x.at > Date.now() - 3 * 3600e3).sort((a, b) => a.at - b.at).filter(x => keyItem(x.key));
  if (!list.length) return '';
  return '<section class="row sess"><div class="rh"><h2>Prochaines séances<span class="n">' + list.length + '</span></h2></div><div class="sesslist">' + list.map(x => { const it = keyItem(x.key); return '<div class="sessone"><button class="sessgo" data-sessopen="' + esc(x.key) + '"><b>' + esc(sessWhen(x.at)) + '</b><span>' + esc(it.eps ? showTitle(it) : T(it)) + '</span></button><button class="sessx" data-sessdel="' + esc(x.id) + '" aria-label="Annuler cette séance">×</button></div>'; }).join('') + '</div></section>';
}
function checkSessions() {
  if (!me || !D.sessions) return;
  const now = Date.now(); let ch = false;
  for (const x of D.sessions) {
    if (!x.fired && x.at <= now && now - x.at < 6 * 3600e3) {
      x.fired = true; ch = true; const it = keyItem(x.key), name = it ? (it.eps ? showTitle(it) : T(it)) : 'ton film';
      toast('C’est l’heure de votre séance : ' + name);
      try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') { const n = new Notification('Séance Blush', { body: name }); n.onclick = () => { window.focus(); if (it) { if (it.eps) openShow(it.key); else openDetail(it); } }; } } catch (e) {}
    }
  }
  const keep = D.sessions.filter(x => now - x.at < 12 * 3600e3); if (keep.length !== D.sessions.length) { D.sessions = keep; ch = true; }
  if (ch) { saveP('sessions'); scheduleRender(); }
}
setInterval(checkSessions, 30000);
document.addEventListener('keydown', e => {
  const t = e.target.closest && e.target.closest('[data-tagadd]'); if (!t || e.key !== 'Enter') return;
  e.preventDefault(); const k = t.dataset.tagadd, v = t.value.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 24); if (!v) return;
  D.tags = D.tags || {}; const l = D.tags[k] || []; if (!l.includes(v) && l.length < 12) l.push(v); D.tags[k] = l; saveP('tags');
  const b = t.closest('[data-pblock]'), note = b.querySelector('textarea').value; b.outerHTML = privBlock(k); const nb = $('[data-pblock="' + k.replace(/"/g, '\\"') + '"]'); if (nb) { nb.querySelector('textarea').value = note; nb.querySelector('.tagin').focus(); }
});
let pnT = 0;
document.addEventListener('input', e => {
  const n = e.target.closest && e.target.closest('[data-pnote]'); if (!n) return;
  clearTimeout(pnT); pnT = setTimeout(() => { const k = n.dataset.pnote, v = n.value.trim(); D.pnotes = D.pnotes || {}; if (v) D.pnotes[k] = v.slice(0, 1000); else delete D.pnotes[k]; saveP('pnotes'); }, 500);
});
function renderHome() {
  const all = [...movies, ...shows.flatMap(s => s.eps)];
  const resume = all.filter(f => progress[f.id]).sort((a, b) => progress[b.id].at - progress[a.id].at);
  const byAdded = movies.slice().sort((a, b) => b.added - a.added);
  renderHero(resume[0] || byAdded[0] || (shows[0] && showResume(shows[0])));
  const genreCount = new Map();
  for (const f of movies) for (const g of ((meta(f) || {}).genres || [])) genreCount.set(g, (genreCount.get(g) || 0) + 1);
  const genres = [...genreCount.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([g]) => g);
  const recentSeen = movies.filter(f => D.seen[f.path] && !progress[f.id]).sort((a, b) => D.seen[b.path] - D.seen[a.path]);
  const newEps = shows.flatMap(s => s.eps).filter(e => !D.watched[e.path] && Date.now() - e.added < 14 * 864e5).sort((a, b) => b.added - a.added);
  const folders = [...new Set(movies.map(f => f.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  checkBadges();
  loadSuggest(); followCheck();
  const parts = [
    ['resume', row('resume', 'Continuer à regarder', resume)],
    ['queue', row('queue', 'File d’attente', queueItems())],
    ['mylist', row('mylist', 'Ma liste', listItems())],
    ['ann', row('ann', 'Anniversaires de sortie cette semaine', annRow())],
    ['new', row('new', 'Ajoutés récemment', collapseSagas(byAdded).slice(0, 16))],
    ...recommendations().map((r, i) => ['rec' + i, row('rec' + i, 'Parce que tu as regardé ' + T(r.src), r.list)]),
    ['newep', row('newep', 'Nouveaux épisodes', newEps.slice(0, 16))],
    ['shows', row('shows', 'Séries', shows.slice().sort((a, b) => b.added - a.added))],
    ['sagas', row('sagas', 'Sagas', sagas)],
    ['dirs', row('dirs', 'Réalisateurs que tu regardes le plus', directorsRow())],
    ['fol', row('fol', 'Nouveautés de ceux que tu suis', followRow())],
    ['sug', row('sug', 'À ajouter à ta bibliothèque', sugRow())],
    ...(D.smart || []).map(x => ['sm' + x.id, row('sm' + x.id, x.name, collapseSagas(movies.filter(f => filmMatch(f, x.f)).sort(SORTS[x.f.sort] || SORTS.added)).slice(0, 16), '<button class="btn sec sm" data-smapply="' + esc(x.id) + '">Tout voir</button>')]),
    ...D.cols.map(c => ['c' + c.id, row('c' + c.id, c.name, colItems(c))]),
    ...genres.map(g => ['g' + g, row('g' + g, g, collapseSagas(movies.filter(f => ((meta(f) || {}).genres || []).includes(g))))]),
    ['seen', row('seen', 'Regardés récemment', recentSeen.slice(0, 16))],
    ...folders.map(n => ['f' + n, row('f' + n, n, collapseSagas(movies.filter(f => f.folder === n)))])
  ];
  homeAll = parts.filter(x => x[1]).map(([k, h]) => [k, (/<h2>([\s\S]*?)<span class="n">/.exec(h) || [])[1] || k]);
  $('#rows').innerHTML = sessBlock() + wrapPromo() + homeSorted(parts).filter(([k, h]) => h && !((D.home || {}).hide || {})[k]).map(x => x[1]).join('') +
    (!movies.length && !shows.length ? '' : '<section class="row more"><button class="btn sec" data-goto="films">Tous les films (' + movies.length + ')</button>' + (shows.length ? '<button class="btn sec" data-goto="series">Toutes les séries (' + shows.length + ')</button>' : '') + '<button class="btn sec" data-hc="open">Personnaliser l’accueil</button></section>');
}
let homeAll = [];
function homeSorted(list) {
  const ord = (D.home || {}).order || [], rank = k => { const i = ord.indexOf(k); return i < 0 ? 1e6 : i; };
  return list.map((x, i) => [x, i]).sort((a, b) => rank(a[0][0]) - rank(b[0][0]) || a[1] - b[1]).map(x => x[0]);
}
let trailerT = 0;
function stopTrailer() { clearTimeout(trailerT); const f = $('#hero .trailer'); if (f) f.remove(); }
function renderHero(hero) {
  const heroEl = $('#hero');
  stopTrailer();
  if (!hero) {
    heroEl.innerHTML = '<div class="tx"><p class="tag">Bibliothèque vide</p><h1>Ajoute ton premier film</h1><p class="meta">Glisse un fichier vidéo dans ' + esc(dirs[0] || 'ton dossier Films') + '. Il apparaît ici tout seul, en quelques secondes.</p><div class="acts desk-only"><button class="btn pri" data-act="opendir">Ouvrir le dossier</button><button class="btn sec" data-act="settings">Choisir un autre dossier</button></div></div>';
    heroEl.style.background = 'radial-gradient(circle at 82% 8%,color-mix(in srgb,var(--pink) 33%,transparent),transparent 55%),linear-gradient(160deg,#3b0d2a,#0e0a0d)';
    return;
  }
  const isEp = !!hero.ep;
  const m = isEp ? showMeta(hero.ep.key) : meta(hero);
  const isResume = !!progress[hero.id], p = pct(hero);
  heroEl.style.background = '';
  const line = [isEp ? epCode(hero) + ' · ' + epTitle(hero) : Y(hero), m && m.cert && m.cert !== 'U' ? '<span class="pill">' + esc(m.cert) + '</span>' : '', !isEp && m && m.runtime ? fmtRun(m.runtime) : '', m && m.vote ? ICON.star + ' ' + m.vote.toFixed(1).replace('.', ',') : '', m ? m.genres.slice(0, 2).join(', ') : '',
    isResume ? 'reste ' + fmtTime(progress[hero.id].d - progress[hero.id].t) : ''].filter(Boolean);
  const k = keyOf(hero);
  heroEl.innerHTML = '<div class="bd">' + art(hero, '', heroImg(hero)) + '</div><div class="tx"><p class="tag">' + (isResume ? 'Reprendre' : 'Dernier ajout') + '</p>' +
    (m && m.logo ? '<img class="logo-img" alt="' + esc(T(hero)) + '" src="' + esc(URLS.file(m.logo)) + '">' : '<h1>' + esc(T(hero)) + '</h1>') +
    '<p class="meta">' + line.map(x => String(x).startsWith('<') ? x : esc(x)).join(' · ') + '</p>' +
    (m && m.overview ? '<p class="ov-txt' + (!isResume && !isEp && !D.watched[hero.path] ? ' sp' : '') + '">' + esc(m.overview) + '</p>' : '') +
    (isResume ? '<div class="bar"><i style="width:' + p.toFixed(1) + '%"></i></div>' : '') +
    '<div class="acts"><button class="btn pri" data-play="' + esc(hero.id) + '">' + ICON.play + (isResume ? 'Reprendre' : 'Lecture') + '</button>' +
    (isEp ? '<button class="btn sec" data-show="' + esc(hero.ep.key) + '">' + ICON.info + 'La série</button>' : '<button class="btn sec" data-id="' + esc(hero.id) + '">' + ICON.info + 'Plus d’infos</button>') +
    '<button class="btn sec round" data-mylist="' + esc(k) + '" aria-label="Ma liste" title="Ma liste">' + (D.list[k] ? ICON.check : ICON.plus) + '</button></div></div>';
  if (m && m.trailer && store.get('trailer', true) && navigator.onLine !== false) {
    trailerT = setTimeout(() => {
      if (view !== 'home' || query || !$('#player').hidden || window.scrollY > 200) return;
      const f = document.createElement('iframe');
      f.className = 'trailer'; f.allow = 'autoplay; encrypted-media'; f.tabIndex = -1; f.title = 'Bande-annonce';
      f.src = 'https://www.youtube-nocookie.com/embed/' + enc(m.trailer) + '?autoplay=1&mute=1&controls=0&loop=1&playlist=' + enc(m.trailer) + '&modestbranding=1&rel=0&playsinline=1&iv_load_policy=3';
      f.onload = () => setTimeout(() => f.classList.add('on'), 1500);
      heroEl.querySelector('.bd').appendChild(f);
    }, 4000);
  }
}
window.addEventListener('scroll', () => { const f = $('#hero .trailer'); if (f && window.scrollY > 450) stopTrailer(); }, { passive: true });

// --- Films page with filters (15, 16)
const FIL = { genre: '', decade: '', len: '', status: '', note: '', sort: 'added' };
const FMODE = () => store.get('filmsMode', 'grid');
const SORTS = { added: (a, b) => b.added - a.added, az: (a, b) => T(a).localeCompare(T(b), 'fr'), year: (a, b) => (Number(Y(b)) || 0) - (Number(Y(a)) || 0), note: (a, b) => ((meta(b) || {}).vote || 0) - ((meta(a) || {}).vote || 0), len: (a, b) => ((meta(a) || {}).runtime || 0) - ((meta(b) || {}).runtime || 0) };
function filmMatch(f, F) {
  const m = meta(f) || {}, y = Number(Y(f)) || 0, r = m.runtime || 0;
  if (F.genre && !(m.genres || []).includes(F.genre)) return false;
  if (F.decade && Math.floor(y / 10) * 10 !== Number(F.decade)) return false;
  if (F.len === 's' && !(r && r < 90)) return false;
  if (F.len === 'm' && !(r >= 90 && r <= 120)) return false;
  if (F.len === 'l' && !(r > 120)) return false;
  if (F.status === 'unseen' && D.watched[f.path]) return false;
  if (F.status === 'seen' && !D.watched[f.path]) return false;
  if (F.status === 'progress' && !progress[f.id]) return false;
  if (F.note && !((m.vote || 0) >= Number(F.note))) return false;
  return true;
}
const filActive = F => !!(F.genre || F.decade || F.len || F.status || F.note);
const azLetter = t => { const c = noAcc(t).replace(/^[^a-z0-9]+/, '')[0] || '#'; return /[a-z]/.test(c) ? c.toUpperCase() : '#'; };
const filRun = f => { const m = meta(f); return (m && m.runtime) || (f.probe && f.probe.duration ? Math.round(f.probe.duration / 60) : 0); };
const TCOLS = [['title', 'Titre'], ['year', 'Année'], ['len', 'Durée'], ['note', 'Note'], ['size', 'Taille'], ['status', 'Statut']];
const TVAL = {
  title: f => noAcc(T(f)), year: f => Number(Y(f)) || 0, len: f => filRun(f), note: f => (meta(f) || {}).vote || 0, size: f => f.size || 0,
  status: f => D.watched[f.path] ? 2 : progress[f.id] ? 1 : 0
};
function filmsTable(list) {
  const col = FIL.tcol || 'title', dir = FIL.tdir === 'desc' ? -1 : 1, v = TVAL[col];
  const rows = list.slice().sort((a, b) => { const x = v(a), y = v(b); return (typeof x === 'string' ? x.localeCompare(y, 'fr', { numeric: true }) : x - y) * dir || noAcc(T(a)).localeCompare(noAcc(T(b)), 'fr'); });
  return '<div class="tblwrap"><table class="ftable"><thead><tr>' + TCOLS.map(([c, n]) => '<th scope="col" data-tsort="' + c + '" aria-sort="' + (col === c ? (dir > 0 ? 'ascending' : 'descending') : 'none') + '" tabindex="0">' + n + (col === c ? '<i>' + (dir > 0 ? '▲' : '▼') + '</i>' : '') + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(f => {
      const m = meta(f) || {}, p = progress[f.id], r = filRun(f);
      return '<tr data-id="' + esc(f.id) + '" data-az="' + azLetter(T(f)) + '" tabindex="0"><td class="tt">' + esc(T(f)) + '</td><td>' + esc(Y(f) || '') + '</td><td>' + (r ? fmtRun(r) : '') + '</td><td>' + (m.vote ? m.vote.toFixed(1).replace('.', ',') : '') + '</td><td>' + esc(fmtSize(f.size)) + '</td><td>' + (D.watched[f.path] ? 'Vu' : p && p.d ? 'En cours · ' + Math.round(p.t / p.d * 100) + ' %' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}
function renderFilms() {
  const gen = [...new Set(movies.flatMap(f => (meta(f) || {}).genres || []))].sort((a, b) => a.localeCompare(b, 'fr'));
  const decs = [...new Set(movies.map(f => Math.floor((Number(Y(f)) || 0) / 10) * 10).filter(Boolean))].sort((a, b) => b - a);
  const list = movies.filter(f => filmMatch(f, FIL));
  const table = FMODE() === 'table';
  list.sort(SORTS[FIL.sort] || SORTS.added);
  const items = table ? list : collapseSagas(list);
  const sel = (id, label, opts) => '<label class="fsel"><span>' + label + '</span><select data-fil="' + id + '">' + opts.map(([v, t]) => '<option value="' + esc(v) + '"' + (String(FIL[id]) === String(v) ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + '</select></label>';
  const smart = (D.smart || []).map(x => '<span class="tagchip"><button data-smapply="' + esc(x.id) + '">' + esc(x.name) + '</button><button class="tx" data-smdel="' + esc(x.id) + '" aria-label="Supprimer la liste ' + esc(x.name) + '">×</button></span>').join('');
  const present = new Set(items.map(x => azLetter(x.films ? x.name : T(x))));
  const az = '<nav class="azbar" aria-label="Aller à la lettre">' + [...'#ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => '<button data-azgo="' + c + '"' + (present.has(c) ? '' : ' disabled') + '>' + c + '</button>').join('') + '</nav>';
  $('#rows').innerHTML = '<section class="page"><h1 class="ph">Films<span class="n">' + list.length + '</span></h1><div class="filters">' +
    sel('genre', 'Genre', [['', 'Tous'], ...gen.map(g => [g, g])]) +
    sel('decade', 'Époque', [['', 'Toutes'], ...decs.map(d => [d, 'Années ' + String(d).slice(2) + (d >= 2000 ? ' (' + d + ')' : '')])]) +
    sel('len', 'Durée', [['', 'Toutes'], ['s', 'Moins d’1 h 30'], ['m', '1 h 30 à 2 h'], ['l', 'Plus de 2 h']]) +
    sel('status', 'Statut', [['', 'Tous'], ['unseen', 'Pas vus'], ['progress', 'En cours'], ['seen', 'Vus']]) +
    sel('note', 'Note', [['', 'Toutes'], ['6', '6+'], ['7', '7+'], ['8', '8+']]) +
    (table ? '' : sel('sort', 'Trier par', [['added', 'Ajout récent'], ['az', 'A à Z'], ['year', 'Année'], ['note', 'Note'], ['len', 'Durée']])) +
    '<div class="seg viewseg" role="group" aria-label="Affichage"><button data-fmode="grid" aria-pressed="' + !table + '">Grille</button><button data-fmode="table" aria-pressed="' + table + '">Tableau</button></div>' +
    '</div><div class="smartbar">' + smart + (filActive(FIL) && (D.smart || []).length < 12 ? '<span class="smsave"><input class="field" id="smName" maxlength="30" placeholder="Nom de la liste"><button class="btn sec sm" data-smsave>Enregistrer ce filtre</button></span>' : (smart ? '' : '<span class="smhint">Choisis des filtres, puis enregistre-les en liste intelligente : elle apparaît sur l’accueil.</span>')) + '</div>' +
    az + (items.length ? (table ? filmsTable(list) : grid(items)) : '<p class="empty">Aucun film avec ces filtres.</p>') + '</section>';
  if (!table) { const g = $('#rows .grid'); if (g) [...g.children].forEach((el, i) => { const x = items[i]; if (x) el.dataset.az = azLetter(x.films ? x.name : T(x)); }); }
}
document.addEventListener('change', e => { const s = e.target.closest('[data-fil]'); if (s) { FIL[s.dataset.fil] = s.value; render(); } });

function renderSeries() {
  const list = shows.slice().sort((a, b) => b.added - a.added);
  $('#rows').innerHTML = '<section class="page"><h1 class="ph">Séries<span class="n">' + list.length + '</span></h1>' +
    (list.length ? grid(list) : '<p class="empty">Aucune série. Nomme tes fichiers avec la saison et l’épisode (ex. « Breaking Bad S01E01.mkv »), Blush les regroupe tout seul.</p>') + '</section>';
}
function renderList() {
  const items = listItems();
  $('#rows').innerHTML = '<section class="page"><h1 class="ph">Ma liste<span class="n">' + items.length + '</span></h1>' +
    (items.length ? grid(items) : '<p class="empty">Ajoute des films ou des séries avec le bouton + de leur fiche.</p>') +
    '<div class="rh flat"><h2>Mes collections</h2><button class="btn sec" data-act="newcol">' + ICON.plus + 'Nouvelle collection</button></div>' +
    (D.cols.length ? D.cols.map(c => '<div class="colblock"><div class="rh flat"><h3>' + esc(c.name) + '<span class="n">' + colItems(c).length + '</span></h3><button class="btn sec sm" data-renamecol="' + esc(c.id) + '">Renommer</button><button class="btn sec sm" data-delcol="' + esc(c.id) + '">Supprimer</button></div>' + (colItems(c).length ? grid(colItems(c)) : '<p class="empty">Vide. Ajoute des films depuis leur fiche.</p>') + '</div>').join('') : '<p class="empty">Crée des collections comme « Soirée horreur » ou « Classiques ».</p>') + '</section>';
}
let cinema = null;
function renderCinema() {
  const box = $('#rows');
  if (!api.nowPlaying) { box.innerHTML = '<section class="page"><p class="empty">Indisponible.</p></section>'; return; }
  if (!cinema) {
    box.innerHTML = '<section class="page"><h1 class="ph">Au cinéma</h1><p class="empty">Chargement…</p></section>';
    api.nowPlaying().then(r => { cinema = r; if (view === 'cinema') render(); }).catch(() => { box.innerHTML = '<section class="page"><h1 class="ph">Au cinéma</h1><p class="empty">Impossible de charger les sorties (connexion ou clé TMDB).</p></section>'; });
    return;
  }
  const own = new Set(movies.map(f => (meta(f) || {}).tmdbId).filter(Boolean));
  const tile = x => '<button class="ctile" data-cine="' + x.id + '">' + (x.poster ? '<img alt="" loading="lazy" src="' + esc(x.poster) + '">' : '<div class="ph"></div>') + (own.has(x.id) ? '<span class="seen">Dans ta bibliothèque</span>' : '') + '<p class="nm">' + esc(x.title) + '</p><p class="sm">' + esc(x.date ? new Date(x.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '') + (x.vote ? ' · ★ ' + x.vote.toFixed(1).replace('.', ',') : '') + '</p></button>';
  box.innerHTML = '<section class="page"><h1 class="ph">Au cinéma</h1><h2 class="sh">À l’affiche</h2><div class="cgrid">' + cinema.now.map(tile).join('') + '</div><h2 class="sh">Prochainement</h2><div class="cgrid">' + cinema.soon.map(tile).join('') + '</div><p class="src">Sorties en France, données TMDB.</p></section>';
}
function renderStats() {
  checkBadges();
  const st = D.stats;
  const seenFilms = movies.filter(f => D.watched[f.path]).length;
  const seenEps = shows.flatMap(s => s.eps).filter(e => D.watched[e.path]).length;
  const genres = Object.entries(st.genres || {}).sort((a, b) => b[1] - a[1]);
  const gmax = genres.length ? genres[0][1] : 1;
  const plays = Object.entries(st.plays || {}).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p, n]) => ({ f: films.find(x => x.path === p), n })).filter(x => x.f);
  const days = []; for (let i = 29; i >= 0; i--) { const d = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10); days.push([d, (st.days || {})[d] || 0]); }
  const dmax = Math.max(1, ...days.map(d => d[1]));
  const dhm = sec => sec < 3600 ? Math.round(sec / 60) + ' min' : String(Math.round(sec / 360) / 10).replace('.', ',') + ' h';
  $('#rows').innerHTML = '<section class="page"><h1 class="ph">Mes stats</h1><div class="kpis">' +
    '<div><b>' + dhm(st.time || 0) + '</b><span>regardées</span></div><div><b>' + seenFilms + '</b><span>films vus</span></div><div><b>' + seenEps + '</b><span>épisodes vus</span></div><div><b>' + esc(genres[0] ? genres[0][0] : '–') + '</b><span>genre préféré</span></div></div>' +
    '<div class="acts statacts"><button class="btn pri" data-wrap="' + new Date().getFullYear() + '">Ma rétrospective ' + new Date().getFullYear() + '</button></div>' + challengeHtml() +
    '<h2 class="sh">Calendrier</h2>' + calHtml() +
    '<h2 class="sh">Badges</h2>' + badgesHtml() +
    '<div class="statgrid"><div><h2 class="sh">30 derniers jours</h2><div class="days">' + days.map(([d, s]) => '<i title="' + esc(new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' : ' + Math.round(s / 60) + ' min') + '" style="height:' + Math.max(2, s / dmax * 100) + '%"></i>').join('') + '</div><p class="src">Minutes regardées par jour.</p></div>' +
    '<div><h2 class="sh">Genres</h2>' + (genres.length ? genres.slice(0, 8).map(([g, s]) => '<div class="hbar"><span>' + esc(g) + '</span><i style="width:' + (s / gmax * 100) + '%"></i><b>' + dhm(s) + '</b></div>').join('') : '<p class="empty">Regarde quelques films pour voir tes genres.</p>') + '</div></div>' +
    (plays.length ? '<h2 class="sh">Les plus revus</h2>' + plays.map(x => '<p class="cred"><b>' + esc(x.f.ep ? T(x.f) + ' ' + epCode(x.f) : T(x.f)) + '</b> · ' + x.n + ' fois</p>').join('') : '') + gamesHtml() + '</section>';
}
function renderSaga() {
  const sg = sagas.find(x => x.key === viewArg);
  const back = '<button class="btn sec sm" data-goto="' + (['home', 'films', 'list'].includes(sagaBack) ? sagaBack : 'films') + '">' + ICON.left + 'Retour</button>';
  if (!sg) { $('#rows').innerHTML = '<section class="page">' + back + '<p class="empty">Cette saga n’existe plus.</p></section>'; return; }
  const fs = sg.films, seen = fs.filter(f => D.watched[f.path]).length;
  const tot = sgRun(fs);
  const next = fs.find(f => progress[f.id]) || fs.find(f => !D.watched[f.path]) || fs[0];
  const label = progress[next.id] ? 'Reprendre' : seen === fs.length ? 'Revoir la saga' : seen ? 'Continuer' : 'Lancer la saga';
  $('#rows').innerHTML = '<section class="page sagapage">' + back + '<h1 class="ph">' + esc(sg.name) + '<span class="n">' + fs.length + ' films</span></h1>' +
    '<p class="psub">' + [tot ? fmtRun(tot) + ' au total' : '', seen + ' sur ' + fs.length + ' vus'].filter(Boolean).join(' · ') + '</p>' +
    '<div class="acts" style="margin:16px 0 22px"><button class="btn pri" data-play="' + esc(next.id) + '">' + ICON.play + label + ' : ' + esc(T(next)) + '</button><button class="btn sec" data-sgren="' + esc(sg.key) + '">Renommer</button><button class="btn sec" data-sgdis="' + esc(sg.key) + '">Dissoudre la saga</button></div>' +
    '<div class="sgrename" id="sgRen" hidden><input class="field" id="sgRenIn" maxlength="60" value="' + esc(sg.name) + '" aria-label="Nom de la saga"><button class="btn pri sm" data-sgrenok="' + esc(sg.key) + '">Enregistrer</button></div>' +
    '<div class="grid sagagrid">' + fs.map(card).join('') + '</div></section>';
}
let pfSeq = 0, PERSON = null;
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'moodQ') moodRun(e.target.value); });
function renderPerson() {
  const n = noAcc(viewArg);
  const has = m => m && ([...(m.cast || []), ...(m.director || [])].some(x => noAcc(x) === n));
  const list = [...movies.filter(f => has(meta(f))), ...shows.filter(s => has(showMeta(s.key)))];
  const web = api.tmdbPerson && me && !me.kid;
  $('#rows').innerHTML = '<section class="page"><button class="btn sec sm" data-goto="home">' + ICON.left + 'Retour</button><h1 class="ph">' + esc(viewArg) + '<span class="n">' + list.length + '</span></h1><div id="pHead"></div><div id="pOwn">' + (list.length && web ? '<h2 class="sh">Dans ta bibliothèque</h2>' : '') + grid(list) + '</div><div id="pFil"></div></section>';
  if (web) loadPersonFil(viewArg, list);
}
const followOf = id => ((D.follow || {}).people || []).find(x => x.id === id);
async function loadPersonFil(name, list) {
  const seq = ++pfSeq; let p;
  try { p = await api.tmdbPerson(name, 0); } catch (e) { return; }
  if (seq !== pfSeq || view !== 'person' || viewArg !== name || !p || !$('#pFil')) return;
  PERSON = p;
  const f = followOf(p.id);
  $('#pHead').innerHTML = '<div class="phead">' + (p.photo ? '<img class="pphoto" alt="" src="' + esc(p.photo) + '">' : '') + '<div><p class="meta">' + esc(p.dept === 'Directing' ? 'Réalisation' : p.dept === 'Acting' ? 'Acteur / actrice' : p.dept) + ' · ' + p.directed.length + ' film' + (p.directed.length > 1 ? 's réalisés' : ' réalisé') + ', ' + p.acted.length + ' rôle' + (p.acted.length > 1 ? 's' : '') + '</p><button class="btn ' + (f ? 'sec' : 'pri') + '" data-follow="' + p.id + '">' + (f ? 'Tu suis · ne plus suivre' : 'Suivre pour être prévenu des sorties') + '</button></div></div>';
  const ids = new Set([...p.directed, ...p.acted].map(x => x.id));
  const rest = list.filter(x => x.eps || !ids.has((meta(x) || {}).tmdbId));
  $('#pOwn').innerHTML = rest.length ? '<h2 class="sh">Autres titres de ta bibliothèque</h2>' + grid(rest) : '';
  const sec = (title, l) => l.length ? '<h2 class="sh">' + title + '<span class="n">' + l.filter(x => x.owned).length + ' sur ' + l.length + ' dans ta bibliothèque</span></h2><div class="grid">' + l.map(x => tfAny(Object.assign({ tf: 1 }, x))).join('') + '</div>' : '';
  $('#pFil').innerHTML = sec('Filmographie : réalisation', p.directed) + sec('Filmographie : rôles', p.acted) + '<p class="src">Données TMDB.</p>';
}
let renderT = 0;
function scheduleRender() { clearTimeout(renderT); renderT = setTimeout(() => { if (!hovering && $('#player').hidden) render(); else scheduleRender(); }, 300); }

// =====================================================================
// Detail sheets
// =====================================================================
function stars(k) { const r = D.ratings[k] || 0; return '<div class="stars" role="radiogroup" aria-label="Ma note">' + [1, 2, 3, 4, 5].map(i => '<button data-rate="' + i + '" data-k="' + esc(k) + '" aria-label="' + i + ' étoile' + (i > 1 ? 's' : '') + '" aria-pressed="' + (i <= r) + '">★</button>').join('') + '</div>'; }
function reviewBlock(k, what) {
  setTimeout(() => loadReviews(k), 0);
  return '<div class="mine" data-rblock="' + esc(k) + '"><div class="rtop"><h4>Les avis</h4><div class="ravg" id="ravg"></div></div>' +
    '<div class="myrev">' + avatarHtml(me, 'sm') + '<div><p class="rlbl">Ma note</p>' + stars(k) + '<textarea class="field" id="revTx" data-review="' + esc(k) + '" rows="2" maxlength="2000" placeholder="Ton avis sur ' + what + '…">' + esc(D.reviews[k] || '') + '</textarea><div class="acts"><button class="btn pri sm" data-pubrev="' + esc(k) + '">Publier mon avis</button>' + (D.reviews[k] || D.ratings[k] ? '<button class="btn sec sm" data-delrev="' + esc(k) + '">Supprimer</button>' : '') + '</div></div></div>' +
    '<div class="revlist" id="revList"><p class="psub">Chargement des avis…</p></div></div>';
}
async function loadReviews(k) {
  const box = $('#revList'); if (!box || !api.reviews) return;
  let list = [];
  try { list = await api.reviews(k); } catch (e) { box.innerHTML = ''; return; }
  if (!$('#revList')) return;
  const rated = list.filter(r => r.rating);
  const avg = rated.length ? rated.reduce((s, r) => s + r.rating, 0) / rated.length : 0;
  $('#ravg').innerHTML = rated.length ? '<b>' + avg.toFixed(1).replace('.', ',') + '</b><span class="sv">' + [1, 2, 3, 4, 5].map(i => '<i class="' + (i <= Math.round(avg) ? 'on' : '') + '">★</i>').join('') + '</span><small>' + rated.length + ' note' + (rated.length > 1 ? 's' : '') + '</small>' : '<small>Pas encore noté</small>';
  const others = list.filter(r => !me || r.pid !== me.id);
  $('#revList').innerHTML = others.length ? others.map(r => '<div class="rev">' + avatarHtml({ name: r.name, color: r.color, avatar: r.avatar }, 'sm') + '<div><p><b>' + esc(r.name) + '</b>' + (r.rating ? ' <span class="sv">' + [1, 2, 3, 4, 5].map(i => '<i class="' + (i <= r.rating ? 'on' : '') + '">★</i>').join('') + '</span>' : '') + (r.at ? ' <small>' + esc(new Date(r.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })) + '</small>' : '') + '</p>' + (r.text ? '<p class="rtx">' + esc(r.text) + '</p>' : '') + '</div></div>').join('') : '<p class="psub">Personne d’autre n’a encore donné son avis.</p>';
}
let RS = {};
async function loadRatingStats() { if (!api || !api.ratingStats) return; try { const n = await api.ratingStats(); if (JSON.stringify(n) !== JSON.stringify(RS)) { RS = n; scheduleRender(); } } catch (e) {} }
function saveReview(k, silent) {
  const tx = $('#revTx');
  if (tx) { if (tx.value.trim()) D.reviews[k] = tx.value.trim().slice(0, 2000); else delete D.reviews[k]; }
  D.reviewAt[k] = Date.now();
  saveP('reviews'); saveP('ratings'); saveP('reviewAt');
  if (!silent) toast('Avis publié');
  setTimeout(() => { loadReviews(k); loadRatingStats(); }, 600);
}
function people(list) { return list.map(n => '<button class="plink" data-person="' + esc(n) + '">' + esc(n) + '</button>').join(', '); }
function colPicker(k) {
  return '<details class="colpick"><summary class="btn sec">Collections</summary><div class="colmenu">' +
    D.cols.map(c => '<button data-togcol="' + esc(c.id) + '" data-k="' + esc(k) + '" aria-pressed="' + c.items.includes(k) + '">' + (c.items.includes(k) ? ICON.check : '') + esc(c.name) + '</button>').join('') +
    '<div class="pickrow mini"><input class="field" id="newColName" placeholder="Nouvelle collection" maxlength="30"><button class="btn sec" data-addcol="' + esc(k) + '">Créer</button></div></div></details>';
}
function openDetail(f) {
  f = f.rep || f;
  current = f;
  const m = meta(f), p = progress[f.id], saga = sagaOf(f), k = keyOf(f);
  const line = [Y(f), m && m.cert && m.cert !== 'U' ? '<span class="pill">' + esc(m.cert) + '</span>' : '', m && m.runtime ? fmtRun(m.runtime) : '', m && m.vote ? ICON.star + ' ' + m.vote.toFixed(1).replace('.', ',') + '/10' : '', fmtSize(f.size), f.name.split('.').pop().toUpperCase()].filter(Boolean);
  const pr = f.probe;
  const langs = pr ? [...new Set(pr.audios.map(a => langName(a.lang)).filter(Boolean))].join(', ') : '';
  const bd = badges(f);
  tint($('#sheet'), f);
  const runMin = p && p.d ? (p.d - p.t) / 60 : (m && m.runtime) || (pr && pr.duration ? pr.duration / 60 : 0);
  const endTxt = runMin ? '<p class="endat">Si tu lances maintenant, fini à ' + new Date(Date.now() + runMin * 60000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '</p>' : '';
  $('#sheet').innerHTML = '<button class="icon x" data-close aria-label="Fermer">' + ICON.close + '</button>' + art(f, '', heroImg(f)) +
    '<div class="in">' + (m && m.logo ? '<img class="logo-img" alt="' + esc(T(f)) + '" src="' + esc(URLS.file(m.logo)) + '">' : '<h3>' + esc(T(f)) + '</h3>') +
    '<p class="meta">' + line.map(x => String(x).startsWith('<') ? x : esc(x)).join(' · ') + (bd.length ? ' ' + bd.map(b => '<span class="badge">' + b + '</span>').join('') : '') + '</p>' +
    (m && m.genres.length ? '<div class="tags">' + m.genres.map(g => '<span>' + esc(g) + '</span>').join('') + '</div>' : '') +
    '<div class="acts" style="margin-top:18px"><button class="btn pri" data-play="' + esc(f.id) + '">' + ICON.play + (p ? 'Reprendre' : 'Lecture') + '</button>' +
    (p ? '<button class="btn sec" data-act="restart">Depuis le début</button>' : '') +
    '<button class="btn sec round" data-mylist="' + esc(k) + '" title="Ma liste" aria-label="Ma liste">' + (D.list[k] ? ICON.check : ICON.plus) + '</button>' + privBtn(k) +
    queueBtn(queueKeyOf(f)) + sessBtn(k) +
    (m && m.trailer ? (desk ? '<button class="btn sec" data-act="trailer">Bande-annonce</button>' : '<a class="btn sec" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v=' + esc(m.trailer) + '">Bande-annonce</a>') : '') +
    '<button class="btn sec" data-act="watched">' + (D.watched[f.path] ? 'Marquer non vu' : 'Marquer comme vu') + '</button>' + colPicker(k) + '</div>' + sessForm(k) + endTxt +
    (f.versions ? '<div class="langs"><span>Version</span>' + f.versions.map(v => '<button data-version="' + esc(v.id) + '" aria-pressed="' + (v === f) + '">' + esc([(v.probe && v.probe.height ? v.probe.height + 'p' : ''), v.name.split('.').pop().toUpperCase(), fmtSize(v.size)].filter(Boolean).join(' · ')) + '</button>').join('') + '</div>' : '') +
    (pr && pr.audios.length > 1 ? '<div class="langs"><span>Langue</span>' + pr.audios.map(a => '<button data-alang="' + a.i + '" aria-pressed="' + (a.i === pickAudio(pr, f)) + '">' + esc(langName(a.lang) || 'Piste ' + (a.i + 1)) + (a.title ? ' (' + esc(a.title) + ')' : '') + '</button>').join('') + '</div>' : '') +
    (m && m.overview ? '<p class="over' + spoilCls(f) + '">' + esc(m.overview) + '</p>' : '<p class="over">' + (desk && !m ? 'Pas encore d’infos pour ce film. Si Blush s’est trompé ou n’a rien trouvé, utilise « Corriger le film ».' : '') + '</p>') +
    (m && m.director.length ? '<p class="cred">Réalisation : <b>' + people(m.director) + '</b></p>' : '') +
    (m && m.cast.length ? '<p class="cred">Avec : <b>' + people(m.cast) + '</b></p>' : '') +
    (!(pr && pr.audios.length > 1) && langs ? '<p class="cred">Audio : <b>' + esc(langs) + '</b></p>' : '') +
    (f.extSubs.length || (pr && pr.subs.some(s => s.text)) ? '<p class="cred">Sous-titres disponibles, à choisir pendant la lecture</p>' : '') +
    (m && m.tmdbId && api.tmdbMovie && !(me && me.kid) ? '<div id="xtra" data-xtra="' + m.tmdbId + '"></div>' : '') +
    '<p class="cred">Ajouté le ' + esc(fmtDate(f.added)) + (p ? ' · arrêté à ' + fmtTime(p.t) : '') + '</p>' + filmStat(f) +
    bkSheet(f) +
    privBlock(k) +
    reviewBlock(k, 'ce film') +
    (saga.length >= 2 ? '<div class="saga"><div class="sgh"><h4>' + esc(sagaIdx.get((f.rep || f).id).name) + '</h4><button class="btn sec sm" data-saga="' + esc(sagaIdx.get((f.rep || f).id).key) + '">Voir la saga</button></div><div class="track">' + saga.map(card).join('') + '</div></div>' : '') +
    sagaCtl(f) +
    '<div class="acts tools">' + (desk ? '<button class="btn sec" data-act="external">Mon lecteur</button><button class="btn sec" data-act="reveal">Afficher dans le dossier</button><button class="btn sec" data-act="poster">Changer l’image</button><button class="btn sec" data-act="fix">Corriger le film</button>' : '<a class="btn sec" href="' + esc(URLS.file(f.path, 0, 1)) + '" download>' + ICON.dl + 'Télécharger sur cet appareil</a>') + '<button class="btn sec" data-hide="' + esc(k) + '">Masquer ce titre</button></div>' +
    '<p class="path desk-only">' + esc(f.path) + '</p></div>';
  openSheet();
  if (m && m.tmdbId) loadXtra(m.tmdbId);
}
function openShow(key, season) {
  const s = showOf(key); if (!s) return;
  current = null;
  const m = showMeta(key), next = showResume(s), k = 's:' + key;
  const seasons = [...new Set(s.eps.map(e => e.ep.s))].sort((a, b) => a - b);
  const cs = season != null ? season : next.ep.s;
  const line = [m && m.year, m && m.cert ? '<span class="pill">' + esc(m.cert) + '</span>' : '', seasons.length + (seasons.length > 1 ? ' saisons' : ' saison'), m && m.vote ? ICON.star + ' ' + m.vote.toFixed(1).replace('.', ',') + '/10' : ''].filter(Boolean);
  const img = m && m.backdropHd ? URLS.file(m.backdropHd) : cardImg(s.eps[0]);
  const fake = { ep: s.eps[0].ep, path: s.eps[0].path, extSubs: [], probe: null };
  tint($('#sheet'), s.eps[0]);
  $('#sheet').innerHTML = '<button class="icon x" data-close aria-label="Fermer">' + ICON.close + '</button>' + art(fake, '', img) +
    '<div class="in">' + (m && m.logo ? '<img class="logo-img" alt="' + esc(showTitle(s)) + '" src="' + esc(URLS.file(m.logo)) + '">' : '<h3>' + esc(showTitle(s)) + '</h3>') +
    '<p class="meta">' + line.map(x => String(x).startsWith('<') ? x : esc(x)).join(' · ') + '</p>' +
    (m && m.genres.length ? '<div class="tags">' + m.genres.map(g => '<span>' + esc(g) + '</span>').join('') + '</div>' : '') +
    '<div class="acts" style="margin-top:18px"><button class="btn pri" data-play="' + esc(next.id) + '">' + ICON.play + (progress[next.id] ? 'Reprendre ' : 'Lecture ') + epCode(next) + '</button>' +
    '<button class="btn sec round" data-mylist="' + esc(k) + '" title="Ma liste" aria-label="Ma liste">' + (D.list[k] ? ICON.check : ICON.plus) + '</button>' + privBtn(k) + queueBtn(k) + sessBtn(k) + colPicker(k) +
    (desk ? '<button class="btn sec" data-fixshow="' + esc(key) + '">Corriger la série</button>' : '') + '<button class="btn sec" data-hide="' + esc(k) + '">Masquer cette série</button></div>' +
    (m && m.overview ? '<p class="over">' + esc(m.overview) + '</p>' : '') +
    (m && m.cast.length ? '<p class="cred">Avec : <b>' + people(m.cast) + '</b></p>' : '') +
    privBlock(k) +
    reviewBlock(k, 'cette série') +
    sessForm(k) +
    '<div class="seasons">' + seasons.map(n => '<button data-season="' + n + '" data-skey="' + esc(key) + '" aria-pressed="' + (n === cs) + '">' + esc(seasonName(key, n)) + '</button>').join('') + '</div>' + seenBtns(s, cs) +
    '<div class="eps">' + s.eps.filter(e => e.ep.s === cs).map(e => {
      const em = epMeta(e), pp = pct(e);
      return '<button class="ep' + spoilCls(e) + '" data-play="' + esc(e.id) + '"><span class="en">' + e.ep.e + '</span>' + art(e, (pp ? '<span class="prog"><i style="width:' + pp.toFixed(1) + '%"></i></span>' : '') + (D.watched[e.path] ? '<span class="seen">Vu</span>' : ''), undefined, 'epart') +
        '<span class="et"><b>' + esc(epTitle(e)) + '</b>' + (em && em.runtime ? '<small>' + fmtRun(em.runtime) + '</small>' : '') + '<em>' + esc(em && em.overview ? em.overview : '') + '</em></span></button>';
    }).join('') + '</div></div>';
  openSheet();
}
let ORI = null;
document.addEventListener('click', e => { const c = e.target.closest('.card, .ctile, .plink'); if (c) { const r = c.getBoundingClientRect(); ORI = { x: r.left + r.width / 2, y: r.top + r.height / 2, t: Date.now() }; } }, true);
function openSheet() {
  const was = $('#detail').classList.contains('on'), sh = $('#sheet');
  $('#detail').classList.add('on'); sh.scrollTop = 0; sh.style.setProperty('--py', '0px');
  if (!was && ORI && Date.now() - ORI.t < 900 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const r = sh.getBoundingClientRect();
    sh.style.transformOrigin = Math.round(ORI.x - r.left) + 'px ' + Math.round(ORI.y - r.top) + 'px';
    sh.style.animation = 'none'; void sh.offsetWidth; sh.style.animation = 'zin .34s cubic-bezier(.2,.8,.2,1) both';
  } else if (!was) sh.style.animation = '';
  focusFix();
}
let pxT = 0;
$('#sheet').addEventListener('scroll', () => { if (pxT) return; pxT = requestAnimationFrame(() => { pxT = 0; $('#sheet').style.setProperty('--py', $('#sheet').scrollTop + 'px'); }); }, { passive: true });
let hyT = 0;
window.addEventListener('scroll', () => { if (hyT) return; hyT = requestAnimationFrame(() => { hyT = 0; if (window.scrollY < 900) $('#hero').style.setProperty('--hy', window.scrollY + 'px'); }); }, { passive: true });
function openFix(f, isShow) {
  current = f;
  const q0 = isShow ? f.name : f.ptitle;
  $('#sheet').innerHTML = '<button class="icon x" data-close aria-label="Fermer">' + ICON.close + '</button><div class="fix"><h3>' + (isShow ? 'Corriger la série' : 'Corriger le film') + '</h3><p class="meta">' + esc(isShow ? 'Série : ' + f.name : 'Fichier : ' + f.name) + '</p>' +
    '<div class="pickrow"><input id="fixQ" class="field" type="search" value="' + esc(q0) + '" aria-label="Titre à chercher"><button class="btn pri" id="fixGo">Chercher</button></div><div class="fix-grid" id="fixRes"></div>' +
    (isShow ? '' : '<div class="acts" style="margin-top:18px"><button class="btn sec" data-act="unfix">Ce n’est pas un film connu</button></div>') + '</div>';
  const go = async () => {
    const res = $('#fixRes'); res.innerHTML = '<p class="meta">Recherche…</p>';
    try {
      const list = await (isShow ? desk.tmdbShowSearch : desk.tmdbSearch)($('#fixQ').value.trim());
      res.innerHTML = list.length ? list.map(r => '<button ' + (isShow ? 'data-tmdbshow="' + esc(f.key) + '" data-tid' : 'data-tmdb') + '="' + r.id + '">' + (r.poster ? '<img alt="" src="' + esc(r.poster) + '">' : '<div class="ph"></div>') + '<p>' + esc(r.title) + (r.year ? ' (' + esc(r.year) + ')' : '') + '</p></button>').join('') : '<p class="meta">Aucun résultat.</p>';
    } catch (e) { res.innerHTML = '<p class="meta">Recherche impossible (connexion ou clé TMDB).</p>'; }
  };
  $('#fixGo').onclick = go;
  $('#fixQ').onkeydown = e => { if (e.key === 'Enter') go(); };
  openSheet();
  go();
}
// --- lot E : films TMDB hors bibliothèque, où streamer, notes, suggestions, suivi, ambiances
const TF = {};
const tfx = x => { TF[x.id] = Object.assign(TF[x.id] || {}, x); return TF[x.id]; };
let ownCache = null;
const ownedFilm = id => { if (!ownCache || ownCache.src !== movies) ownCache = { src: movies, map: new Map(movies.map(f => [(meta(f) || {}).tmdbId, f]).filter(([k]) => k)) }; return ownCache.map.get(id) || null; };
function tfCard(x) {
  tfx(x);
  const fdate = x.date && x.date > new Date().toISOString().slice(0, 10) ? 'Sortie le ' + new Date(x.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : (x.year || '');
  const sub = [fdate, x.from ? (() => { const f = ownedFilm(x.from); return f ? 'comme ' + T(f) : ''; })() : '', x.who || ''].filter(Boolean);
  const extra = '<span class="hover-play">' + ICON.info + '</span><span class="ghosttag">Pas dans ta bibliothèque</span>' + (x.vote ? '<span class="rs">★ ' + x.vote.toFixed(1).replace('.', ',') + '</span>' : '') +
    (x.sug ? '<span class="tfask" role="button" data-tfask="' + x.id + '">Demander</span><span class="nosug" role="button" aria-label="Pas intéressé" title="Pas intéressé" data-nosug="' + x.id + '">' + ICON.close + '</span>' : '');
  return '<button class="card tfc" data-tf="' + x.id + '">' + art({ ptitle: x.title, pyear: x.year, path: '' }, extra, x.backdrop || x.poster || '') + '<p class="nm">' + esc(x.title) + '</p><p class="sm">' + sub.map(esc).join(' · ') + '</p></button>';
}
const tfAny = x => { const f = ownedFilm(x.id); return f ? card(f) : tfCard(x); };
function provHtml(d) {
  const pv = d.providers || {}, line = (l, n) => n.length ? '<p class="cred">' + l + ' : <b>' + n.map(esc).join(', ') + '</b></p>' : '';
  const any = (pv.flatrate || []).length || (pv.rent || []).length || (pv.buy || []).length;
  const r = d.ratings, rt = r && !r.error ? [r.imdb ? 'IMDb ' + r.imdb.replace('/10', '').replace('.', ',') + '/10' + (r.votes ? ' (' + r.votes + ' votes)' : '') : '', r.rt ? 'Rotten Tomatoes ' + r.rt : '', r.mc ? 'Metacritic ' + r.mc : ''].filter(Boolean) : [];
  return (rt.length ? '<p class="cred">Notes : <b>' + rt.map(esc).join(' · ') + '</b></p>' : r && r.error ? '<p class="cred">Notes IMDb indisponibles : ' + esc(r.error) + '</p>' : '') +
    (any ? line('En streaming', pv.flatrate || []) + line('À la location', pv.rent || []) + line('À l’achat', pv.buy || []) : '<p class="cred">Aucun service de streaming français connu pour ce film.</p>') +
    '<p class="src">Disponibilité : JustWatch via TMDB' + (rt.length ? ' · notes : OMDb' : '') + '</p>';
}
function loadXtra(id) {
  if (!api.tmdbMovie || !id || (me && me.kid)) return;
  api.tmdbMovie(id).then(d => { const b = $('#xtra'); if (b && Number(b.dataset.xtra) === id) b.innerHTML = provHtml(d); }).catch(() => {});
}
let tfCur = 0;
async function openTfilm(id) {
  const own = ownedFilm(id); if (own) { closeAll(); openDetail(own); return; }
  const h = TF[id] || { id, title: '…' };
  tfCur = id; current = null;
  const head = d => '<button class="icon x" data-close aria-label="Fermer">' + ICON.close + '</button><div class="fix cine"><div class="cinerow">' + (d.poster ? '<img alt="" src="' + esc(d.poster) + '">' : '<div class="ph"></div>') + '<div><h3>' + esc(d.title) + '</h3>';
  $('#sheet').innerHTML = head(h) + '<p class="meta">' + esc(h.date ? 'Sortie le ' + new Date(h.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : h.year || '') + '</p><p class="meta" id="tfw">Chargement…</p></div></div></div>';
  openSheet();
  let d; try { d = await api.tmdbMovie(id); } catch (e) { d = null; }
  if (tfCur !== id || !$('#detail').classList.contains('on')) return;
  if (!d) { $('#tfw').textContent = 'Infos indisponibles (connexion ou clé TMDB).'; return; }
  tfx({ id, title: d.title, year: d.year, date: d.date, poster: d.poster });
  if (d.owned) { const f = ownedFilm(id); if (f) { closeAll(); openDetail(f); return; } }
  const asked = RQ.list.some(r => r.tmdbId === id && r.status === 'pending');
  const line = [d.date ? (d.date > new Date().toISOString().slice(0, 10) ? 'Sortie le ' : '') + new Date(d.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '', d.runtime ? fmtRun(d.runtime) : '', d.vote ? ICON.star + ' ' + d.vote.toFixed(1).replace('.', ',') + '/10' : ''].filter(Boolean);
  const pl = l => l.map(x => '<button class="plink" data-person="' + esc(x.name) + '">' + esc(x.name) + '</button>').join(', ');
  $('#sheet').innerHTML = head(d) + '<p class="meta">' + line.map(x => String(x).startsWith('<') ? x : esc(x)).join(' · ') + '</p>' +
    (d.genres.length ? '<div class="tags">' + d.genres.map(g => '<span>' + esc(g) + '</span>').join('') + '</div>' : '') +
    '<div class="acts" style="margin-top:14px"><button class="btn pri" data-tfask="' + id + '"' + (asked ? ' disabled' : '') + '>' + (asked ? 'Déjà demandé' : 'Demander ce film') + '</button>' + (desk ? '<button class="btn sec" data-tmdbpage="' + id + '">Voir sur TMDB</button>' : '') + '</div>' +
    (d.overview ? '<p class="over">' + esc(d.overview) + '</p>' : '') +
    (d.directors.length ? '<p class="cred">Réalisation : <b>' + pl(d.directors) + '</b></p>' : '') + (d.cast.length ? '<p class="cred">Avec : <b>' + pl(d.cast) + '</b></p>' : '') +
    '<div id="xtra" data-xtra="' + id + '">' + provHtml(d) + '</div></div></div></div>';
}
// --- lot F : anniversaires, quiz, duels, accueil personnalisable, mode soirée
function annRow() {
  const now = new Date(), y = now.getFullYear(), t0 = new Date(y, now.getMonth(), now.getDate()), out = [];
  for (const f of movies) {
    const r = (meta(f) || {}).release || ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(r)) continue;
    const n = y - Number(r.slice(0, 4)); if (n < 1) continue;
    let diff = 1e9; for (const yy of [y - 1, y, y + 1]) { const d = Math.round((new Date(yy, Number(r.slice(5, 7)) - 1, Number(r.slice(8, 10))) - t0) / 864e5); if (Math.abs(d) < Math.abs(diff)) diff = d; }
    if (Math.abs(diff) <= 3) out.push({ ann: 1, f, n, diff, date: r });
  }
  return out.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff) || b.n - a.n).slice(0, 12);
}
function annCard(x) {
  const d = new Date(x.date + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const txt = 'Sorti il y a ' + x.n + (x.n > 1 ? ' ans' : ' an') + (x.diff === 0 ? ', aujourd’hui' : ', le ' + d);
  return card(x.f).replace(/<p class="sm">[\s\S]*?<\/p>/, '<p class="sm">' + esc(txt) + '</p>');
}
const shuf = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
const GM = { q: null, d: null };
function gamesHtml() {
  if (me && me.kid) return '';
  const q = D.quiz || {}, top = duelTop(10);
  return '<h2 class="sh">Jeux</h2><div class="acts"><button class="btn sec" data-game="quiz">Quiz : devine le film</button><button class="btn sec" data-game="duel">Duels : mon top personnel</button></div>' +
    (q.plays ? '<p class="cred">Quiz : meilleur score ' + String(q.best).replace('.', ',') + ' sur ' + (q.of || 10) + ' en ' + q.plays + ' partie' + (q.plays > 1 ? 's' : '') + '</p>' : '') +
    (top.length ? '<h2 class="sh">Mon top par duels</h2><ol class="duelist">' + top.map(x => '<li><b>' + esc(T(x.f)) + '</b> <span>' + x.elo + '</span></li>').join('') + '</ol>' : '');
}
function duelTop(n) {
  const el = (D.duel || {}).elo || {}, cnt = (D.duel || {}).cnt || {};
  return Object.keys(el).filter(k => cnt[k]).map(k => ({ f: keyItem(k), elo: Math.round(el[k]) })).filter(x => x.f).sort((a, b) => b.elo - a.elo).slice(0, n);
}
function gameSheet(html) { $('#sheet').innerHTML = '<button class="icon x" data-close aria-label="Fermer">' + ICON.close + '</button><div class="fix game">' + html + '</div>'; if (!$('#detail').classList.contains('on')) openSheet(); }
function pickLine(vtt) {
  const blocks = String(vtt).replace(/\r/g, '').split(/\n\n+/).map(b => b.split('\n')).filter(l => l.some(x => x.includes('-->')));
  const txt = blocks.map(l => l.slice(l.findIndex(x => x.includes('-->')) + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()), ok = [];
  for (let i = Math.floor(txt.length * .2); i < Math.floor(txt.length * .85); i++) { const w = txt[i].split(' ').length; if (w >= 5 && w <= 16 && !/[♪#]/.test(txt[i])) ok.push(txt[i]); }
  return ok.length ? ok[Math.floor(Math.random() * ok.length)] : '';
}
async function quizStart() {
  const pool = movies.filter(f => cardImg(f) || (f.extSubs || []).some(x => x.fmt === 'srt' || x.fmt === 'vtt'));
  if (movies.length < 4 || pool.length < 4) { toast('Il faut au moins 4 films avec une image pour jouer'); return; }
  GM.q = { list: shuf(pool).slice(0, 10), i: 0, score: 0 };
  quizAsk();
}
async function quizAsk() {
  const Q = GM.q, f = Q.list[Q.i]; Q.hint = 0; Q.picked = -1; Q.line = ''; Q.kind = 'img';
  const subs = (f.extSubs || []).filter(x => x.fmt === 'srt' || x.fmt === 'vtt');
  if (subs.length && (!cardImg(f) || Math.random() < store.get('qzsub', 0.4))) {
    try { Q.line = pickLine(await api.subs(f.path, { type: 'ext', path: subs[0].path })); } catch (e) {}
    if (Q.line) Q.kind = 'sub';
  }
  if (Q.kind === 'img' && !cardImg(f)) { Q.list.splice(Q.i, 1); if (Q.i >= Q.list.length) return quizEnd(); return quizAsk(); }
  Q.opts = shuf([f, ...shuf(movies.filter(m => m.gk !== f.gk)).slice(0, 3)]);
  quizPaint();
}
function quizPaint() {
  const Q = GM.q, f = Q.list[Q.i], done = Q.picked >= 0, blur = done ? 0 : [22, 10, 3][Q.hint];
  gameSheet('<h3>Quiz</h3><p class="meta">Question ' + (Q.i + 1) + ' sur ' + Q.list.length + ' · score ' + String(Q.score).replace('.', ',') + '</p>' +
    (Q.kind === 'img' ? '<div class="qimg"><img alt="" src="' + esc(cardImg(f)) + '" style="filter:blur(' + blur + 'px)"></div>' + (!done && Q.hint < 2 ? '<button class="btn sec sm" data-qz="hint">Indice : moins de flou (−0,5 point)</button>' : '') : '<blockquote class="qline">« ' + esc(Q.line) + ' »</blockquote><p class="meta">Dans quel film entend-on cette réplique ?</p>') +
    '<div class="qopts">' + Q.opts.map((o, i) => '<button class="btn sec qo' + (done ? (o === f ? ' ok' : i === Q.picked ? ' ko' : '') : '') + '" data-qz="pick" data-i="' + i + '"' + (done ? ' disabled' : '') + '>' + esc(T(o)) + '</button>').join('') + '</div>' +
    (done ? '<p class="cred"><b>' + (Q.opts[Q.picked] === f ? 'Bien joué' : 'Raté, c’était ' + esc(T(f))) + '</b></p><button class="btn pri" data-qz="next">' + (Q.i + 1 >= Q.list.length ? 'Voir mon score' : 'Question suivante') + '</button>' : ''));
}
function quizEnd() {
  const Q = GM.q; D.quiz = D.quiz || { best: 0, plays: 0 }; D.quiz.plays++; if (Q.score >= (D.quiz.best || 0)) { D.quiz.best = Q.score; D.quiz.of = Q.list.length; } saveP('quiz');
  gameSheet('<h3>Quiz terminé</h3><p class="over"><b>' + String(Q.score).replace('.', ',') + ' sur ' + Q.list.length + '</b> · meilleur score ' + String(D.quiz.best).replace('.', ',') + ' sur ' + (D.quiz.of || Q.list.length) + '</p><div class="acts"><button class="btn pri" data-game="quiz">Rejouer</button><button class="btn sec" data-close>Fermer</button></div>');
  GM.q = null;
}
function duelPair() {
  const pool = movies.filter(f => D.watched[f.path]); if (pool.length < 2) return null;
  const el = f => { const v = D.duel.elo[keyOf(f)]; return v == null ? 1000 : v; }, cnt = f => D.duel.cnt[keyOf(f)] || 0;
  const minC = Math.min(...pool.map(cnt)), A = shuf(pool.filter(f => cnt(f) === minC))[0];
  const B = pool.filter(f => f !== A).map(f => [Math.abs(el(f) - el(A)) + Math.random() * 150, f]).sort((p, q) => p[0] - q[0])[0][1];
  return shuf([A, B]);
}
function duelPaint() {
  const pair = GM.d = duelPair();
  if (!pair) { gameSheet('<h3>Duels</h3><p class="over">Marque au moins 2 films comme vus pour lancer des duels.</p>'); return; }
  const top = duelTop(10);
  gameSheet('<h3>Lequel est le meilleur ?</h3><p class="meta">Choisis ton préféré. ' + (D.duel.n ? D.duel.n + ' duel' + (D.duel.n > 1 ? 's' : '') + ' joué' + (D.duel.n > 1 ? 's' : '') + '.' : '') + '</p><div class="duel">' + pair.map((f, i) => '<button class="duelc" data-duel="' + i + '">' + art(f, '', cardImg(f)) + '<p class="nm">' + esc(T(f)) + '</p><p class="sm">' + esc([Y(f), (meta(f) || {}).genres && meta(f).genres[0]].filter(Boolean).join(' · ')) + '</p></button>').join('') + '</div><div class="acts"><button class="btn sec sm" data-duel="skip">Passer</button></div>' +
    (top.length ? '<h4>Mon top</h4><ol class="duelist">' + top.map(x => '<li><b>' + esc(T(x.f)) + '</b> <span>' + x.elo + '</span></li>').join('') + '</ol>' : ''));
}
function duelPick(i) {
  const pair = GM.d; if (!pair) return;
  const w = pair[i], l = pair[1 - i], kw = keyOf(w), kl = keyOf(l), d = D.duel;
  const rw = d.elo[kw] == null ? 1000 : d.elo[kw], rl = d.elo[kl] == null ? 1000 : d.elo[kl], ex = 1 / (1 + Math.pow(10, (rl - rw) / 400));
  d.elo[kw] = rw + 32 * (1 - ex); d.elo[kl] = rl - 32 * (1 - ex);
  d.cnt[kw] = (d.cnt[kw] || 0) + 1; d.cnt[kl] = (d.cnt[kl] || 0) + 1; d.n++;
  saveP('duel'); duelPaint();
}
function homeCustPaint() {
  const h = D.home = D.home || { order: [], hide: {} }, list = homeSorted(homeAll), box = $('#hcl'); if (!box) return;
  box.innerHTML = list.map(([k, t], i) => '<div class="hcrow' + (h.hide[k] ? ' off' : '') + '"><span>' + t + '</span><button class="btn sec sm" data-hc="up" data-k="' + esc(k) + '" aria-label="Monter"' + (i ? '' : ' disabled') + '>↑</button><button class="btn sec sm" data-hc="down" data-k="' + esc(k) + '" aria-label="Descendre"' + (i < list.length - 1 ? '' : ' disabled') + '>↓</button><button class="btn sec sm" data-hc="tog" data-k="' + esc(k) + '">' + (h.hide[k] ? 'Afficher' : 'Masquer') + '</button></div>').join('');
}
function homeCust(a, k) {
  const h = D.home = D.home || { order: [], hide: {} }, keys = homeSorted(homeAll).map(x => x[0]);
  if (a === 'open') { gameSheet('<h3>Personnaliser l’accueil</h3><p class="meta">Monte, descends ou masque des rangées. Ça ne change que ton profil.</p><div class="hcl" id="hcl"></div><div class="acts"><button class="btn sec" data-hc="reset">Tout remettre par défaut</button></div>'); homeCustPaint(); return; }
  if (a === 'reset') { D.home = { order: [], hide: {} }; }
  else if (a === 'tog') { if (h.hide[k]) delete h.hide[k]; else h.hide[k] = 1; }
  else { const i = keys.indexOf(k), j = a === 'up' ? i - 1 : i + 1; if (i < 0 || j < 0 || j >= keys.length) return; [keys[i], keys[j]] = [keys[j], keys[i]]; h.order = keys; }
  saveP('home'); homeCustPaint(); scheduleRender();
}
// mode soirée : écran d'attente avant une séance programmée
const EV = { off: new Set(), id: '' };
function tickEvening() {
  const el = $('#evening'); if (!el || !me) return;
  const now = Date.now(), ok = store.get('evening', true) && $('#who').hidden && $('#player').hidden;
  const x = ok ? (D.sessions || []).filter(q => !EV.off.has(q.id) && q.at - now <= 10 * 60e3 && q.at - now > -60e3 && keyItem(q.key)).sort((a, b) => a.at - b.at)[0] : null;
  if (!x) { if (!el.hidden) { el.hidden = true; EV.id = ''; } return; }
  const it = keyItem(x.key);
  if (el.hidden || EV.id !== x.id) {
    EV.id = x.id; el.hidden = false;
    const img = it.eps ? cardImg(it.eps[0]) : heroImg(it);
    el.innerHTML = '<div class="evbg"' + (img ? ' style="background-image:url(\'' + esc(img) + '\')"' : '') + '></div><div class="evin"><p class="evk">La séance commence bientôt</p><h2>' + esc(it.eps ? showTitle(it) : T(it)) + '</h2><p class="evc" id="evC"></p><p class="meta">Prévue à ' + esc(new Date(x.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })) + '. Installe-toi, ça démarre tout seul.</p><div class="acts"><button class="btn pri" data-ev="go">Lancer maintenant</button><button class="btn sec" data-ev="later">Plus tard</button></div></div>';
  }
  const left = Math.max(0, Math.ceil((x.at - now) / 1000));
  $('#evC').textContent = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
  if (x.at <= now) evGo(x);
}
function evGo(x) {
  const it = keyItem(x.key); EV.off.add(x.id); $('#evening').hidden = true; EV.id = '';
  x.fired = true; saveP('sessions');
  if (it) openPlayer(it.eps ? showResume(it) : it);
}
setInterval(tickEvening, 1000);
function applyUi() {
  const z = Number(store.get('ui', 1)) || 1;
  document.documentElement.style.zoom = z === 1 ? '' : String(z);
  document.documentElement.classList.toggle('hc', !!store.get('hc', false));
}
function jingle() {
  if (!store.get('jingle', true) || document.visibilityState !== 'visible') return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const ac = new AC(), t0 = ac.currentTime + 0.05, master = ac.createGain(); master.gain.value = 0.12; master.connect(ac.destination);
    [523.25, 659.25, 783.99, 1046.5].forEach((fr, i) => { const o = ac.createOscillator(), g = ac.createGain(), st = t0 + i * 0.16; o.type = 'sine'; o.frequency.value = fr; g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(1, st + 0.03); g.gain.exponentialRampToValueAtTime(0.001, st + 0.7); o.connect(g); g.connect(master); o.start(st); o.stop(st + 0.75); });
    setTimeout(() => { try { ac.close(); } catch (e) {} }, 1800);
  } catch (e) {}
}

function openCine(id) {
  const x = cinema && [...cinema.now, ...cinema.soon].find(c => c.id === id); if (!x) return;
  tfx({ id: x.id, title: x.title, date: x.date, year: (x.date || '').slice(0, 4), poster: x.poster, vote: x.vote });
  openTfilm(id);
}
async function askFilm(id, btn) {
  const x = TF[id]; if (!x || !me) return;
  try {
    const r = await api.requestAdd(me.id, token, { tmdbId: id, title: x.title, year: x.year, poster: x.poster });
    toast(r.have ? 'Déjà dans la bibliothèque' : r.dup ? 'Déjà demandé' : 'Demande envoyée : ' + x.title);
    await loadRequests();
    if (btn && btn.matches('button')) { btn.disabled = true; btn.textContent = 'Déjà demandé'; }
  } catch (e) { toast(e.message || 'Demande impossible'); }
}
// suggestions d'acquisition
const SUG = { list: [], key: '', at: 0, busy: false };
function sugSeeds() {
  const score = f => (D.ratings[keyOf(f.rep || f)] || 0) * 1e13 + (D.seen[f.path] || 0);
  return movies.filter(f => meta(f) && ((D.ratings[keyOf(f.rep || f)] || 0) >= 4 || (D.watched[f.path] && Date.now() - (D.seen[f.path] || 0) < 120 * 864e5))).sort((a, b) => score(b) - score(a)).slice(0, 6).map(f => meta(f).tmdbId);
}
async function loadSuggest() {
  if (!me || me.kid || !api.tmdbSuggest || SUG.busy) return;
  const ids = sugSeeds(), key = ids.join(',');
  if (!ids.length || (key === SUG.key && Date.now() - SUG.at < 6 * 3600e3)) return;
  SUG.busy = true; SUG.key = key; SUG.at = Date.now();
  try { SUG.list = await api.tmdbSuggest(ids); } catch (e) { SUG.list = []; }
  SUG.busy = false;
  if (view === 'home' && !query) scheduleRender();
}
const sugRow = () => me && me.kid ? [] : SUG.list.filter(x => !(D.follow.noSug || {})[x.id] && !ownedFilm(x.id)).slice(0, 16).map(x => Object.assign({ tf: 1, sug: 1 }, x));
// suivre un réalisateur ou un acteur
const FOL = { news: [], at: 0, busy: false };
const followRow = () => me && me.kid ? [] : FOL.news.filter(x => !ownedFilm(x.id)).map(x => Object.assign({ tf: 1 }, x));
async function followCheck(force) {
  if (!me || me.kid || !api.tmdbPerson || FOL.busy) return;
  const fp = (D.follow || {}).people || [];
  if (!fp.length) { FOL.news = []; return; }
  if (!force && Date.now() - FOL.at < 6 * 3600e3) return;
  FOL.busy = true; FOL.at = Date.now();
  const iso = t => new Date(t).toISOString().slice(0, 10), today = iso(Date.now()), since = iso(Date.now() - 30 * 864e5), lim = iso(Date.now() + 120 * 864e5);
  const out = new Map();
  for (const pp of fp) {
    let p; try { p = await api.tmdbPerson(pp.name, pp.id); } catch (e) { continue; }
    if (!p) continue;
    const l = pp.dept === 'Directing' ? p.directed : pp.dept === 'Acting' ? p.acted : [...p.directed, ...p.acted];
    for (const x of l) if (x.date && x.date >= since && x.date <= lim && !x.owned && !out.has(x.id)) out.set(x.id, Object.assign({}, x, { who: pp.name }));
  }
  FOL.busy = false;
  FOL.news = [...out.values()].sort((a, b) => b.date.localeCompare(a.date));
  const fresh = FOL.news.filter(x => x.date <= today && !D.follow.seen[x.id]);
  if (fresh.length) {
    for (const x of fresh) D.follow.seen[x.id] = Date.now();
    saveP('follow');
    const msg = fresh.length === 1 ? 'Nouveau film de ' + fresh[0].who + ' : ' + fresh[0].title : fresh.length + ' nouveautés de ceux que tu suis (' + fresh[0].title + '…)';
    toast(msg);
    if (desk && desk.notifyDesktop && !document.hasFocus()) desk.notifyDesktop('Sortie à ne pas rater', msg, fresh[0].id);
  }
  if (view === 'home' && !query) scheduleRender();
}
setInterval(() => followCheck(), 30 * 60e3);
// ambiances
const AMBIS = [['Feel good', 'feel good'], ['Braquage', 'heist'], ['Road trip', 'road trip'], ['Voyage dans le temps', 'time travel'], ['Retournement final', 'twist ending'], ['Passage à l’âge adulte', 'coming of age'], ['Dystopie', 'dystopia'], ['Survie', 'survival'], ['Vengeance', 'revenge'], ['Enquête', 'murder mystery'], ['Inspiré de faits réels', 'based on true story'], ['Huis clos', 'claustrophobia'], ['Amitié', 'friendship'], ['Années 80', '1980s'], ['Found footage', 'found footage'], ['Espace', 'space']];
const AMB = { q: '', res: null, busy: false, err: '' };
function renderMood() {
  const box = $('#rows');
  if (!api.tmdbMood || (me && me.kid)) { box.innerHTML = '<section class="page"><h1 class="ph">Ambiances</h1><p class="empty">Indisponible.</p></section>'; return; }
  const r = AMB.res;
  const own = r ? r.list.filter(x => ownedFilm(x.id)) : [], other = r ? r.list.filter(x => !ownedFilm(x.id)) : [];
  box.innerHTML = '<section class="page"><h1 class="ph">Ambiances</h1><p class="meta">Cherche un film par ambiance ou par thème. Les mots-clés TMDB sont surtout en anglais.</p>' +
    '<div class="moodbar">' + AMBIS.map(m => '<button class="chip" data-mood="' + esc(m[1]) + '" aria-pressed="' + (AMB.q === m[1]) + '">' + esc(m[0]) + '</button>').join('') + '</div>' +
    '<div class="moodq"><input class="field" id="moodQ" maxlength="60" placeholder="Un mot-clé : time loop, small town, cult film…" value="' + esc(AMB.q) + '"><button class="btn pri" id="moodGo">Chercher</button></div>' +
    (AMB.busy ? '<p class="empty">Recherche…</p>' : AMB.err ? '<p class="empty">' + esc(AMB.err) + '</p>' : r ? (r.list.length ? (own.length ? '<h2 class="sh">Dans ta bibliothèque<span class="n">' + own.length + '</span></h2><div class="grid">' + own.map(x => card(ownedFilm(x.id))).join('') + '</div>' : '') + (other.length ? '<h2 class="sh">À découvrir<span class="n">' + other.length + '</span></h2><div class="grid">' + other.map(x => tfCard(Object.assign({ tf: 1 }, x))).join('') + '</div>' : '') + (r.keywords.length ? '<p class="src">Mots-clés TMDB : ' + esc(r.keywords.join(', ')) + '</p>' : '') : '<p class="empty">Aucun film pour cette recherche. Essaie le mot en anglais.</p>') : '') + '</section>';
}
async function moodRun(q) {
  q = String(q || '').trim(); if (!q) return;
  AMB.q = q; AMB.busy = true; AMB.err = ''; AMB.res = null; if (view === 'mood') renderMood();
  try { AMB.res = await api.tmdbMood(q); } catch (e) { AMB.err = /no key/.test(e.message) ? 'Ajoute une clé TMDB dans les réglages.' : 'Recherche impossible (connexion ou clé TMDB).'; }
  AMB.busy = false; if (view === 'mood') renderMood();
}

// =====================================================================
// Toast, banner, overlays
// =====================================================================
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }
let updBanner = null, partyBanner = null;
function banner(text, label, fn) {
  const b = $('#banner'), btn = $('#bannerBtn');
  if (!text && partyBanner) [text, label, fn] = partyBanner;
  if (!text && updBanner) [text, label, fn] = updBanner;
  if (!text) { b.classList.remove('on'); return; }
  $('#bannerTx').textContent = text; b.classList.add('on');
  btn.hidden = !label; if (label) { btn.textContent = label; btn.onclick = fn; }
}
function closeAll() { $$('.ov').forEach(o => { if (o.id !== 'profEdit' && o.id !== 'lock') o.classList.remove('on'); }); current = null; }

// =====================================================================
const privBtn = k => { const on = k.startsWith('s:') ? films.some(x => x.ep && x.ep.key === k.slice(2) && x.priv) : films.some(x => x.path === k.slice(2) && x.priv); return '<button class="btn sec round' + (on ? ' on' : '') + '" data-priv="' + esc(k) + '" title="' + (on ? 'Privé : visible seulement par ton profil' : 'Rendre privé (visible seulement par ton profil)') + '" aria-label="Privé" aria-pressed="' + on + '">' + ICON.lock + '</button>'; };
// Library scan
// =====================================================================
let scanning = false, loaded = false, rescan = false;
async function scan() {
  if (!api) return;
  if (scanning) { rescan = true; return; } // un scan lancé avant le choix du profil ne contient pas ses titres privés
  scanning = true;
  try {
    const r = await api.scan(me ? me.id : '', token);
    if (!r.ok) { banner('Impossible de lire ta bibliothèque (' + r.error + ').', desk ? 'Réglages' : '', openSettings); if (!loaded) { loaded = true; render(); } return; }
    if (r.errors && r.errors.length && desk) banner('Dossier introuvable : ' + r.errors.join(', ') + '. Disque débranché ?', 'Réglages', openSettings); else banner('');
    dirs = r.dirs || dirs;
    Object.assign(metas, r.metas || {});
    Object.assign(showMetas, r.shows || {});
    const firstLoad = !loaded; loaded = true;
    const nsig = (me ? me.id : '') + '#' + r.films.map(f => f.path + f.poster + f.thumb + !!f.probe + (f.priv ? 'P' : '')).sort().join('|');
    loadRatingStats(); ackRequests();
    if (nsig === sig) { if (firstLoad) render(); return; }
    const before = new Set(films.map(f => f.path));
    const firstScan = sig === null;
    films = r.films.map(f => Object.assign(f, parse(f.name)));
    sig = nsig;
    if ($('#player').hidden) render(); else scheduleRender();
    const fresh = firstScan ? [] : films.filter(f => !before.has(f.path));
    if (fresh.length === 1) toast((fresh[0].ep ? 'Nouvel épisode : ' : 'Nouveau film : ') + T(fresh[0]));
    else if (fresh.length > 1) toast(fresh.length + ' nouveautés ajoutées');
  } catch (e) { /* server busy */ } finally { scanning = false; if (rescan) { rescan = false; scan(); } }
}

// =====================================================================
// Hover preview
// =====================================================================
let hovering = false, hoverT = 0;
document.addEventListener('mouseover', e => {
  const c = e.target.closest('.card[data-hover]');
  if (!c || c.contains(e.relatedTarget) || document.body.classList.contains('tv') || TOUCH) return;
  hovering = true;
  clearTimeout(hoverT);
  hoverT = setTimeout(() => {
    const f = films.find(x => x.id === c.dataset.hover);
    if (!f || !f.probe || !f.probe.vplay || !$('#player').hidden) return;
    const box = c.querySelector('.art');
    if (!box || box.querySelector('.pv')) return;
    const v = document.createElement('video');
    v.className = 'pv'; v.muted = true; v.playsInline = true; v.loop = true;
    v.src = URLS.file(f.path) + '#t=' + Math.round((f.probe.duration || 600) * 0.25);
    v.oncanplay = () => { v.classList.add('on'); v.play().catch(() => {}); };
    v.onerror = () => v.remove();
    box.appendChild(v);
  }, 900);
});
document.addEventListener('mouseout', e => {
  const c = e.target.closest('.card[data-hover]');
  if (!c || c.contains(e.relatedTarget)) return;
  hovering = false;
  clearTimeout(hoverT);
  const v = c.querySelector('.pv');
  if (v) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }
});

// =====================================================================
// Player
// =====================================================================
const P = { cast: null, el: $('#player'), v: $('#vid'), film: null, pr: null, mode: 'direct', offset: 0, dur: 0, audio: 0, enc: false, forceStream: false, cues: [], subKey: 'off', saveT: 0, idleT: 0, checkT: 0, nextT: 0, raf: 0, dragging: false, loadId: 0, q: 0, sprite: null, sleepT: 0, sleepEnd: 0, tick: 0 };
P.v.volume = store.get('volume', 1);
P.v.muted = store.get('muted', false);
const cur = () => P.cast ? P.cast.offset + (P.cast.time || 0) : P.mode !== 'stream' ? P.v.currentTime : P.offset + P.v.currentTime;
const dur = () => P.dur || (isFinite(P.v.duration) ? P.v.duration : 0);
const playing = () => P.cast ? P.cast.state === 'PLAYING' : !P.v.paused;

function saveProgress(final) {
  const f = P.film; if (!f || !me) return;
  const t = cur(), d = dur();
  if (!d) return;
  if (t > d * 0.93) {
    if (progress[f.id]) delete progress[f.id];
    if (!D.watched[f.path]) { D.watched[f.path] = Date.now(); saveP('watched'); }
  } else if (t > 20) progress[f.id] = { t, d, at: Date.now() };
  saveP('progress');
  if (final) scheduleRender();
}
function trackStats() {
  const now = performance.now(), dt = (now - (P.tick || now)) / 1000; P.tick = now;
  if (!P.film || !playing() || dt <= 0 || dt > 3) return;
  const st = D.stats; st.time = (st.time || 0) + dt;
  st.byFilm = st.byFilm || {}; st.byFilm[P.film.path] = (st.byFilm[P.film.path] || 0) + dt;
  const day = new Date().toISOString().slice(0, 10); st.days = st.days || {}; st.days[day] = (st.days[day] || 0) + dt;
  const gs = (P.film.ep ? (showMeta(P.film.ep.key) || {}).genres : (meta(P.film) || {}).genres) || [];
  st.genres = st.genres || {}; for (const g of gs) st.genres[g] = (st.genres[g] || 0) + dt;
  const nw = new Date(); st.months = st.months || {}; st.months[day.slice(0, 7)] = (st.months[day.slice(0, 7)] || 0) + dt;
  st.hours = st.hours || {}; st.hours[nw.getHours()] = (st.hours[nw.getHours()] || 0) + dt; st.wd = st.wd || {}; st.wd[nw.getDay()] = (st.wd[nw.getDay()] || 0) + dt;
  for (const d of Object.keys(st.days)) if (Date.now() - new Date(d).getTime() > 400 * 864e5) delete st.days[d];
}
setInterval(() => { if (me && P.film) saveP('stats'); }, 30000);
setInterval(() => { if (party.on && party.host && playing()) partyPush(true); }, 8000);
function pickAudio(pr, f) {
  if (!pr.audios.length) return 0;
  const fp = f && D.filmPrefs[f.path];
  if (fp && fp.a != null && pr.audios.some(a => a.i === fp.a)) return fp.a;
  const sal = showPrefGet(f, 'al');
  if (sal) { const a = pr.audios.find(x => (x.lang || '').toLowerCase() === sal || x.title.toLowerCase() === sal); if (a) return a.i; }
  const want = D.prefs.audioLang;
  if (want) { const a = pr.audios.find(x => (x.lang || '').toLowerCase() === want || x.title.toLowerCase() === want); if (a) return a.i; }
  const fr = pr.audios.find(x => isFr(x.lang) || /\bvf/i.test(x.title));
  if (fr) return fr.i;
  const d = pr.audios.find(x => x.def);
  return d ? d.i : 0;
}
const showKeyOf = f => f && f.ep ? 'show:' + f.ep.key : '';
const showPrefGet = (f, k) => { const key = showKeyOf(f), sp = key && D.filmPrefs[key]; return sp ? sp[k] : undefined; };
const showPrefSet = (f, k, v) => { const key = showKeyOf(f); if (key) filmPref({ path: key }, k, v); };
const adOf = f => (f && (D.filmPrefs[f.path] || {}).ad) || 0;
const filmPref = (f, k, v) => { D.filmPrefs[f.path] = Object.assign(D.filmPrefs[f.path] || {}, { [k]: v }); saveP('filmPrefs'); };
const toMin = h => { const [a, b] = String(h).split(':').map(Number); return a * 60 + b; };
function kidGate() {
  if (!me || !me.kid) return '';
  const h = me.kidHours;
  if (h) { const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), a = toMin(h.from), b = toMin(h.to); const ok = a <= b ? m >= a && m < b : m >= a || m < b; if (!ok) return 'Blush est ouvert de ' + h.from.replace(':', ' h ') + ' à ' + h.to.replace(':', ' h ') + '. À tout à l’heure !'; }
  if (me.kidLimit && kidUsed() >= me.kidLimit) return 'Tu as utilisé ton temps d’écran du jour. À demain !';
  return '';
}
const kidUsed = () => ((D.stats.days || {})[dayKey(Date.now())] || 0) / 60;
function kidStop(msg) { closePlayer(); closeAll(); $('#kidMsg').textContent = msg; $('#kidstop').classList.add('on'); }
setInterval(() => { if (me && me.kid && P.film && !$('#player').hidden) { const g = kidGate(); if (g) kidStop(g); } }, 15000);
async function openPlayer(f, fromStart, opts = {}) {
  if (!api) return;
  { const kg = kidGate(); if (kg) { kidStop(kg); return; } }
  if (isWeb) await measureBw();
  if (me && me.kid && me.kidLimit) { const left = Math.round(me.kidLimit - kidUsed()); if (left > 0 && left < me.kidLimit) toast('Il te reste ' + left + ' min aujourd’hui'); }
  if (me && api.journalPlay) api.journalPlay(me.id, token, T(f) + (f.ep ? ' ' + epCode(f) : '')).catch(() => {});
  const keepCast = P.cast && P.cast.device;
  if (keepCast) P.cast = null;
  closeAll();
  stopTrailer();
  miniOff(); endBreak(false); queueDrop(f); warmStop();
  P.film = f; P.forceStream = false; P.enc = false; P.hlsRetry = false; P.cues = []; P.subKey = 'off'; P.cues2 = []; P.subKey2 = 'off'; P.sprite = null; P.skipped = {}; P.ab = { a: null, b: null }; P.pre = null;
  P.v.style.transform = ''; P.norm = null; P.crop = null;
  tint(P.el, f); applyAmb();
  D.seen[f.path] = Date.now(); saveP('seen');
  D.stats.plays = D.stats.plays || {}; D.stats.plays[f.path] = (D.stats.plays[f.path] || 0) + 1;
  $('#pTitle').textContent = f.ep ? T(f) : T(f);
  $('#pSub').textContent = f.ep ? epCode(f) + ' · ' + epTitle(f) : [Y(f), meta(f) && meta(f).runtime ? fmtRun(meta(f).runtime) : ''].filter(Boolean).join(' · ');
  $('#pMsg').hidden = true; $('#pMenu').hidden = true; $('#pOpts').hidden = true; $('#pNext').hidden = true; $('#subs').innerHTML = ''; $('#pSkip').hidden = true; $('#marks').innerHTML = ''; $('#tipImg').style.backgroundImage = '';
  $('#pNextEp').hidden = !nextPlay(f);
  P.el.hidden = false; $('#spin').hidden = false;
  document.body.classList.add('playing');
  wake();
  try { P.pr = f.probe || (f.probe = await api.probe(f.path)); }
  catch (e) { $('#spin').hidden = true; return showMsg('Blush n’arrive pas à lire ce fichier.'); }
  if (P.film !== f) return;
  P.dur = P.pr.duration || 0;
  P.audio = pickAudio(P.pr, f);
  P.enc = !P.pr.vcopy;
  const p = progress[f.id];
  let start = opts.at != null ? opts.at : p && !fromStart && p.t < P.dur - 5 ? p.t : 0;
  if (!keepCast && opts.at == null) {
    if (start > 60 && p && p.at && Date.now() - p.at > 14 * 864e5 && store.get('recap', true)) {
      const r = await recapStage(f, p, start); if (P.film !== f) return;
      if (r === 'begin') start = 0; else if (r === 'back') start = Math.max(0, start - 120);
    } else if (start === 0 && store.get('preroll', false) && navigator.onLine !== false) {
      const n = prerollPick(f);
      if (n) { await prerollStage(f, n); if (P.film !== f) return; }
    }
  }
  if (start && opts.at == null) toast('Reprise à ' + fmtTime(start));
  drawMarks();
  autoSubs();
  applyLook(); ensureCrop(); normLoad(); mediaSess(); if (store.get('sink', '')) applySink();
  if (keepCast) startCast(keepCast, start); else load(start);
  loop();
  if (api.sprite) api.sprite(f.path).then(s => { if (P.film === f) P.sprite = s; }).catch(() => {});
  sendStatus();
}
const LAN_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const BW = { mbps: 0, at: 0, step: 0, stalls: [], drop: 0 };
const QS = [0, 1080, 720, 480, 360];
const bwTier = m => m >= 25 ? 0 : m >= 10 ? 1080 : m >= 5 ? 720 : m >= 2.5 ? 480 : 360;
function quality() {
  if (!isWeb) return 0;
  const q = store.get('quality', 'auto');
  if (q !== 'auto') return Number(q) || 0;
  if (LAN_HOST.test(location.hostname)) return 0;
  if (!BW.at) return 720;
  return QS[Math.min(QS.length - 1, QS.indexOf(bwTier(BW.mbps)) + BW.step)];
}
function qualInfo() {
  const el = $('#oQualInfo'); if (!el) return;
  el.textContent = isWeb && store.get('quality', 'auto') === 'auto' && !LAN_HOST.test(location.hostname) && BW.at ? '≈ ' + BW.mbps.toFixed(1).replace('.', ',') + ' Mb/s, ' + (quality() ? quality() + 'p' : 'originale') : '';
}
async function measureBw(force) {
  if (!isWeb || store.get('quality', 'auto') !== 'auto' || LAN_HOST.test(location.hostname)) return;
  if (!force && Date.now() - BW.at < 5 * 60e3) return;
  const ac = new AbortController(), kill = setTimeout(() => ac.abort(), 7000);
  let got = 0, t0 = 0;
  try {
    const r = await fetch('/media/speed?bytes=500000&n=' + Date.now(), { cache: 'no-store', signal: ac.signal });
    t0 = performance.now();
    const rd = r.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; }
  } catch (e) { /* aborted: use what arrived */ }
  clearTimeout(kill);
  const dt = (performance.now() - t0) / 1000;
  if (t0 && got > 20000 && dt > 0) { BW.mbps = Math.min(500, got * 8 / dt / 1e6); BW.at = Date.now(); BW.step = 0; qualInfo(); }
}
async function load(t) {
  const f = P.film, pr = P.pr, id = ++P.loadId;
  P.q = quality();
  const ad = adOf(f);
  const direct = pr.direct && P.audio === (pr.audios[0] ? pr.audios[0].i : 0) && !P.forceStream && !P.q && !ad && (!APPLE || /\.(mp4|m4v|mov)$/i.test(f.name));
  $('#spin').hidden = false;
  clearTimeout(P.checkT);
  if (direct) {
    P.mode = 'direct'; P.offset = 0;
    const u = URLS.file(f.path);
    if (P.v.getAttribute('src') !== u) P.v.src = u;
    const go = () => { P.v.currentTime = t; P.v.play().catch(() => {}); };
    if (P.v.readyState >= 1) go(); else P.v.onloadedmetadata = () => { P.v.onloadedmetadata = null; go(); };
    P.checkT = setTimeout(() => {
      if (P.film === f && P.mode === 'direct' && !P.v.paused && pr.audios.length && P.v.webkitAudioDecodedByteCount === 0 && P.v.webkitVideoDecodedByteCount > 0) { P.forceStream = true; load(cur()); }
    }, 4000);
  } else if (APPLE) {
    P.mode = 'hls'; P.offset = 0;
    P.v.onloadedmetadata = () => { P.v.onloadedmetadata = null; if (id !== P.loadId) return; if (t > 0.5) P.v.currentTime = t; P.v.playbackRate = store.get('speed', 1); P.v.play().catch(() => {}); };
    P.v.src = URLS.hls(f.path, { a: P.audio, ad, q: P.q });
    P.v.load();
  } else {
    P.mode = 'stream';
    const encode = P.enc || !!P.q;
    // ss = requested time (ffmpeg lands on its own keyframe), offset = where ffmpeg really lands (measured with the same ss)
    const ss = t <= 0.5 ? 0 : t;
    const k = encode ? t : await api.keyframe(f.path, ss).catch(() => ss);
    if (id !== P.loadId) return;
    P.offset = k;
    P.v.src = URLS.stream(f.path, { t: encode ? t : ss, a: P.audio, ad, enc: encode, vc: pr.vcodec === 'hevc' ? 'hevc' : '', q: P.q });
    P.v.playbackRate = store.get('speed', 1);
    P.v.play().catch(() => {});
  }
}
function closePlayer() {
  if (!P.film && P.el.hidden) return;
  msClear(); if (P.preRes) P.preRes(); clipStop();
  saveProgress(true);
  if (me) saveP('stats');
  if (P.cast) { desk.cast('stop'); P.cast = null; $('#castOv').hidden = true; P.el.classList.remove('casting'); $('#pCast').classList.remove('on'); }
  $$('.pmenu').forEach(m => { m.hidden = true; });
  clearTimeout(P.checkT); clearInterval(P.nextT); cancelAnimationFrame(P.raf); clearTimeout(P.sleepT); P.sleepEnd = 0;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
  P.v.pause(); P.v.removeAttribute('src'); P.v.load();
  api && api.stopStreams && api.stopStreams();
  P.el.hidden = true; P.film = null; P.loadId++;
  miniOff(true); endBreak(false); warmStop();
  document.body.classList.remove('playing', 'pip');
  if (party.on) leaveParty(true);
  sendStatus();
}
function showMsg(text) { $('#pMsgTx').textContent = text; $('#pMsg').hidden = false; P.el.classList.remove('idle'); $('#spin').hidden = true; }
function wake() {
  P.el.classList.remove('idle');
  clearTimeout(P.idleT);
  P.idleT = setTimeout(() => { if (playing() && $('#pMsg').hidden && $$('.pmenu').every(m => m.hidden) && $('#pNext').hidden && $('#keys').hidden) P.el.classList.add('idle'); }, store.get('cine', false) ? 1400 : 2800);
}
function paintPlayer() {
  const d = dur(), t = Math.min(P.dragging !== false ? P.dragging : cur(), d || Infinity);
  const done = d ? Math.min(100, t / d * 100) : 0;
  $('#done').style.width = done + '%'; $('#knob').style.left = done + '%';
  let b = 0; const v = P.v; for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 1) b = v.buffered.end(i);
  b += P.mode === 'stream' ? P.offset : 0;
  $('#buf').style.width = (d ? Math.min(100, b / d * 100) : 0) + '%';
  const endAt = d && playing() ? ' · fini à ' + new Date(Date.now() + Math.max(0, d - t) / (P.v.playbackRate || 1) * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
  $('#pTime').textContent = fmtTime(t) + ' / ' + fmtTime(d) + endAt + (P.sleepEnd ? ' · veille ' + (P.sleepEnd === -1 ? 'à la fin' : Math.max(0, Math.ceil((P.sleepEnd - Date.now()) / 60000)) + ' min') : '');
  skipButton(t, d);
}
function paintButtons() {
  $('#mPlayBig').innerHTML = (P.cast ? (P.cast.state === 'PLAYING' || P.cast.state === 'BUFFERING') : !P.v.paused) ? ICON.pause : ICON.play;
  $('#mPlay').innerHTML = P.cast ? (P.cast.state === 'PLAYING' ? ICON.pause : ICON.play) : (P.v.paused ? ICON.play : ICON.pause);
  if (P.cast) {
    $('#pPlay').innerHTML = P.cast.state === 'PLAYING' || P.cast.state === 'BUFFERING' ? ICON.pause : ICON.play;
    $('#pMute').innerHTML = P.cast.muted ? ICON.mute : ICON.vol;
    if (P.cast.volume != null) $('#pVol').value = P.cast.muted ? 0 : P.cast.volume;
    P.el.classList.remove('paused');
    return;
  }
  $('#pPlay').innerHTML = P.v.paused ? ICON.play : ICON.pause;
  $('#pMute').innerHTML = P.v.muted || P.v.volume === 0 ? ICON.mute : ICON.vol;
  $('#pVol').value = P.v.muted ? 0 : P.v.volume;
  P.el.classList.toggle('paused', P.v.paused);
}
function seekTo(t, fromParty) {
  if (!fromParty) userAct();
  const d = dur();
  t = Math.max(0, Math.min(d ? d - 1 : t, t));
  if (P.cast) { if (P.cast.direct) { P.cast.time = t; desk.cast('seek', t); } else castLoadAt(t); paintPlayer(); }
  else if (P.mode !== 'stream') P.v.currentTime = t; else load(t);
  wake();
  if (!fromParty) partyPush();
}
const toggle = () => { userAct(); if (P.cast) { desk.cast(P.cast.state === 'PLAYING' || P.cast.state === 'BUFFERING' ? 'pause' : 'play'); return; } if (P.v.paused) P.v.play().catch(() => {}); else P.v.pause(); };
const fullscreen = () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else if (P.el.requestFullscreen) P.el.requestFullscreen().catch(() => {});
  else if (P.v.webkitEnterFullscreen) { try { P.v.webkitEnterFullscreen(); } catch (e) {} } // iPhone : seul le lecteur natif peut passer en plein écran
};

// --- chapters: intro / credits skip (1)
const INTRO = /intro|opening|ouverture|g[ée]n[ée]rique(?! de fin)|op$/i, CREDITS = /credits|cr[ée]dits|g[ée]n[ée]rique de fin|ending|end$|ed$/i;
const bkOf = f => (f && D.bookmarks && D.bookmarks[f.path]) || [];
function bkAdd(note, quiet) {
  const f = P.film; if (!f) return; const t = Math.round(cur() * 10) / 10;
  const list = D.bookmarks[f.path] = bkOf(f).filter(b => Math.abs(b.t - t) > 1).concat({ t, note: (note || '').trim().slice(0, 120), at: Date.now() }).sort((a, b) => a.t - b.t).slice(0, 60);
  saveP('bookmarks'); drawMarks(); if (!quiet) toast('Signet posé à ' + fmtTime(t)); return list;
}
function bkBuild() {
  const l = bkOf(P.film);
  $('#bkList').innerHTML = l.length ? l.map(b => '<div class="bkrow"><button data-bkgo="' + b.t + '"><b>' + fmtTime(b.t) + '</b>' + esc(b.note || 'Signet') + '</button><button class="bkx" data-bkdel="' + b.t + '" aria-label="Supprimer ce signet">×</button></div>').join('') : '<p class="psub">Aucun signet sur ce film. Appuie sur B pour en poser un.</p>';
}
$('#pMark').onclick = () => { bkBuild(); togglePanel('#pMarks'); };
$('#bkAdd').onclick = () => { bkAdd($('#bkNote').value); $('#bkNote').value = ''; bkBuild(); };
$('#bkNote').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#bkAdd').click(); } });
$('#bkList').addEventListener('click', e => {
  const g = e.target.closest('[data-bkgo]'), x = e.target.closest('[data-bkdel]');
  if (g) { seekTo(Number(g.dataset.bkgo)); $('#pMarks').hidden = true; }
  else if (x && P.film) { const t = Number(x.dataset.bkdel); D.bookmarks[P.film.path] = bkOf(P.film).filter(b => b.t !== t); saveP('bookmarks'); drawMarks(); bkBuild(); }
});
function drawMarks() {
  const d = P.dur, ch = (P.pr && P.pr.chapters) || [];
  const ab = P.ab || {};
  const bks = bkOf(P.film).map(b => d ? '<b class="bk" title="' + esc(b.note || 'Signet') + '" style="left:' + (b.t / d * 100) + '%"></b>' : '').join('');
  $('#marks').innerHTML = bks + (d && ch.length > 1 ? ch.slice(1).map(c => '<i style="left:' + (c.start / d * 100) + '%"></i>').join('') : '') +
    (d && ab.a != null ? '<b class="ab" style="left:' + (ab.a / d * 100) + '%;width:' + (ab.b != null ? (ab.b - ab.a) / d * 100 : 0) + '%"></b>' : '');
}
function skipTarget(t, d) {
  const ch = (P.pr && P.pr.chapters) || [];
  const c = ch.find(x => t >= x.start && t < x.end - 2);
  if (c && INTRO.test(c.title) && !P.skipped[c.start]) return { label: 'Passer l’intro', to: c.end, id: c.start };
  if (c && CREDITS.test(c.title)) return { label: nextPlay(P.film) ? 'Épisode suivant' : 'Passer le générique', credits: true };
  if (P.film && P.film.ep && !ch.length && t > 15 && t < 150 && !P.skipped.auto) return { label: 'Passer l’intro (+85 s)', to: t + 85, id: 'auto' };
  if (d && t > d - Math.min(240, d * 0.04) && t < d - 2 && !P.cast) return { label: nextPlay(P.film) ? (P.film.ep ? 'Épisode suivant' : 'Film suivant') : 'Passer le générique', credits: true };
  return null;
}
function skipButton(t, d) {
  const s = skipTarget(t, d), b = $('#pSkip');
  if (!s) { b.hidden = true; return; }
  b.textContent = s.label; b.hidden = false; b._s = s;
}
function doSkip() {
  const s = $('#pSkip')._s; if (!s || $('#pSkip').hidden) return;
  if (s.credits) { finishFilm(); return; }
  P.skipped[s.id] = true; seekTo(s.to); $('#pSkip').hidden = true;
}
$('#pSkip').onclick = doSkip;
function finishFilm() {
  const f = P.film; if (!f) return;
  setTimeout(checkBadges, 600);
  if (P.dur) progress[f.id] = { t: P.dur, d: P.dur, at: Date.now() };
  saveProgress(true);
  const n = nextPlay(f), fromQ = nextPlay.q;
  if (n) showNext(n, fromQ); else { closePlayer(); toast(f.ep ? 'Épisode terminé' : 'Film terminé'); }
}

// --- subtitles
function parseVtt(txt) {
  const cues = [];
  const ts = s => { const p = s.trim().replace(',', '.').split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
  for (const block of txt.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const i = lines.findIndex(l => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i].split('-->');
    const text = lines.slice(i + 1).join('\n').trim();
    if (!text) continue;
    cues.push({ s: ts(a), e: ts(b.trim().split(/\s+/)[0]), text });
  }
  return cues.sort((x, y) => x.s - y.s);
}
function cueHtml(text) {
  return esc(text.replace(/\{\\[^}]*\}/g, '').replace(/<(?!\/?[ib]>)[^>]*>/g, ''))
    .replace(/&lt;(\/?)([ib])&gt;/g, '<$1$2>').split('\n').map(l => '<span>' + l + '</span>').join('<br>');
}
let lastCue = null, lastCue2 = null;
const subOff = () => (P.film && (D.filmPrefs[P.film.path] || {}).off) || 0;
function loop() {
  cancelAnimationFrame(P.raf);
  const tick = () => {
    if (!P.film) return;
    if (P.cues.length || P.cues2.length) {
      const t = cur() - subOff();
      const c = P.cues.length ? P.cues.find(x => x.s <= t && x.e >= t) || null : null, c2 = P.cues2.length ? P.cues2.find(x => x.s <= t && x.e >= t) || null : null;
      if (c !== lastCue || c2 !== lastCue2) { lastCue = c; lastCue2 = c2; $('#subs').innerHTML = (c2 ? '<div class="s2">' + cueHtml(c2.text) + '</div>' : '') + (c ? cueHtml(c.text) : ''); }
    } else if (lastCue || lastCue2) { lastCue = null; lastCue2 = null; $('#subs').innerHTML = ''; }
    if (P.ab && P.ab.a != null && P.ab.b != null && P.dragging === false && playing() && cur() >= P.ab.b) seekTo(P.ab.a);
    trackStats();
    P.raf = requestAnimationFrame(tick);
  };
  P.raf = requestAnimationFrame(tick);
}
function subOptions() {
  const f = P.film, pr = P.pr, out = [];
  for (const s of f.extSubs || []) out.push({ key: 'x:' + s.path, label: (langName(s.label.replace(/\.\d+$/, '')) || s.label || 'Fichier') + ' (fichier ' + s.fmt + ')', spec: { type: 'ext', path: s.path }, lang: s.label.replace(/\.\d+$/, '') });
  for (const s of (pr && pr.subs) || []) if (s.text) out.push({ key: 'e:' + s.i, label: (langName(s.lang) || 'Piste ' + (s.i + 1)) + (s.title ? ' (' + s.title + ')' : '') + (s.forced ? ' · forcés' : ''), spec: { type: 'emb', i: s.i }, lang: s.lang, forced: s.forced });
  return out;
}
function autoSubs() { autoSubs1(); autoSubs2(); }
function autoSubs1() {
  const fp = D.filmPrefs[P.film.path];
  if (fp && fp.s) { if (fp.s !== 'off' && subOptions().some(x => x.key === fp.s)) setSub(fp.s, true); return; }
  const ssl = showPrefGet(P.film, 'sl');
  if (ssl != null) {
    if (ssl === 'off') return;
    const o2 = subOptions().find(x => (x.lang || '').toLowerCase() === ssl && !x.forced);
    if (o2) { setSub(o2.key, true); return; }
  }
  const want = D.prefs.subLang;
  if (!want || want === 'off') return;
  const o = subOptions().find(x => (x.lang || '').toLowerCase() === want && !x.forced);
  if (o) setSub(o.key, true);
}
function autoSubs2() {
  const fp = D.filmPrefs[P.film.path]; let o = null;
  if (fp && fp.s2) { if (fp.s2 !== 'off') o = subOptions().find(x => x.key === fp.s2); }
  else if (D.prefs.subLang2 && D.prefs.subLang2 !== 'off') o = subOptions().find(x => (x.lang || '').toLowerCase() === D.prefs.subLang2 && !x.forced);
  if (o && o.key !== P.subKey) setSub2(o.key, true);
}
async function setSub2(key, silent) {
  P.subKey2 = key; P.cues2 = []; lastCue2 = null;
  if (!silent) { const o = subOptions().find(x => x.key === key); D.prefs.subLang2 = key === 'off' ? 'off' : ((o && o.lang) || '').toLowerCase(); saveP('prefs'); filmPref(P.film, 's2', key); }
  buildMenu();
  if (key === 'off') return;
  const o = subOptions().find(x => x.key === key); if (!o) return;
  if (!silent) toast('Chargement de la seconde ligne…');
  try {
    const vtt = await api.subs(P.film.path, o.spec);
    if (P.subKey2 === key) { P.cues2 = parseVtt(vtt); if (!silent) toast(P.cues2.length ? 'Seconde ligne activée' : 'Sous-titres vides'); }
  } catch (e) { toast('Sous-titres illisibles'); }
}
async function setSub(key, silent) {
  if (key !== 'off' && key === P.subKey2) setSub2('off', silent);
  P.subKey = key; P.cues = []; lastCue = null; $('#subs').innerHTML = '';
  if (!silent) { D.prefs.subLang = key === 'off' ? 'off' : ((subOptions().find(x => x.key === key) || {}).lang || '').toLowerCase(); saveP('prefs'); filmPref(P.film, 's', key); showPrefSet(P.film, 'sl', key === 'off' ? 'off' : ((subOptions().find(x => x.key === key) || {}).lang || '').toLowerCase()); }
  buildMenu();
  if (P.cast) { castLoadAt(cur()); if (key === 'off') return; }
  if (key === 'off') return;
  const o = subOptions().find(x => x.key === key);
  if (!o) return;
  if (!silent) toast('Chargement des sous-titres…');
  try {
    const vtt = await api.subs(P.film.path, o.spec);
    if (P.subKey === key) { P.cues = parseVtt(vtt); if (!silent) toast(P.cues.length ? 'Sous-titres activés' : 'Sous-titres vides'); }
  } catch (e) { toast('Sous-titres illisibles'); }
}
function buildMenu() {
  const pr = P.pr; if (!pr) return;
  const chan = n => n >= 6 ? ' 5.1' : n === 1 ? ' mono' : '';
  $('#mAudio').innerHTML = pr.audios.length ? pr.audios.map(a => '<button data-audio="' + a.i + '" role="menuitemradio" aria-checked="' + (a.i === P.audio) + '">' + esc(langName(a.lang) || 'Piste ' + (a.i + 1)) + (a.title ? ' <small>' + esc(a.title) + '</small>' : '') + ' <small>' + esc((a.codec || '').toUpperCase() + chan(a.ch)) + '</small></button>').join('') : '<p class="psub">Aucune piste audio</p>';
  const subs = subOptions();
  $('#mSubs').innerHTML = '<button data-sub="off" role="menuitemradio" aria-checked="' + (P.subKey === 'off') + '">Désactivés</button>' +
    subs.map(s => '<button data-sub="' + esc(s.key) + '" role="menuitemradio" aria-checked="' + (P.subKey === s.key) + '">' + esc(s.label) + '</button>').join('') +
    (subs.length ? '' : '<p class="psub">Aucun sous-titre texte dans ce fichier.</p>');
  $('#mOs').innerHTML = desk ? '<button class="osbtn" data-os="fr">Chercher des sous-titres FR en ligne</button>' : '';
  $('#mSubs2').innerHTML = subs.length > 1 ? '<button data-sub2="off" role="menuitemradio" aria-checked="' + (P.subKey2 === 'off') + '">Aucune</button>' + subs.filter(x => x.key !== P.subKey).map(x => '<button data-sub2="' + esc(x.key) + '" role="menuitemradio" aria-checked="' + (P.subKey2 === x.key) + '">' + esc(x.label) + '</button>').join('') : '<p class="psub">Il faut au moins deux sous-titres texte pour en afficher deux à la fois.</p>';
}
async function osFind(lang) {
  const box = $('#mOs');
  const s = await desk.settings();
  if (!s.osKey) { box.innerHTML = '<p class="psub">Ajoute ta clé OpenSubtitles dans les réglages de Blush pour chercher en ligne.</p>'; return; }
  box.innerHTML = '<p class="psub">Recherche…</p>';
  try {
    const list = await desk.osSearch(P.film.path, lang);
    box.innerHTML = list.length ? list.map(r => '<button data-osdl="' + r.id + '"><small>' + esc(r.downloads + ' téléch.') + '</small> ' + esc(r.name.slice(0, 60)) + '</button>').join('') : '<p class="psub">Rien trouvé en ligne.</p>';
  } catch (e) { box.innerHTML = '<p class="psub">Recherche impossible : ' + esc(e.message) + '</p>'; }
}
async function osGet(id) {
  const box = $('#mOs'); box.innerHTML = '<p class="psub">Téléchargement…</p>';
  try {
    const p = await desk.osDownload(P.film.path, Number(id), 'fr');
    sig = null; await scan();
    const f = films.find(x => x.path === P.film.path); if (f) { P.film.extSubs = f.extSubs; }
    setSub('x:' + p);
    box.innerHTML = '';
  } catch (e) { box.innerHTML = '<p class="psub">Échec : ' + esc(e.message) + '</p>'; }
}
function showNext(n, fromQ) {
  const lbl = fromQ ? 'Dans ta file d’attente' : n.ep ? 'Épisode suivant' : 'Film suivant';
  const box = $('#pNext');
  let left = 10;
  box.innerHTML = art(n, '', n.ep ? cardImg(n) : heroImg(n)) + '<div class="in"><p>' + lbl + ' · <span id="nCount">10</span> s</p><h4>' + esc(n.ep ? epCode(n) + ' · ' + epTitle(n) : T(n)) + '</h4><div class="acts"><button class="btn pri" id="nGo">' + ICON.play + 'Lancer</button><button class="btn sec" id="nNo">Annuler</button></div></div>';
  box.hidden = false; P.el.classList.remove('idle');
  clearInterval(P.nextT);
  P.nextT = setInterval(() => { left--; const c = $('#nCount'); if (c) c.textContent = left; if (left <= 0) { clearInterval(P.nextT); openPlayer(n, true); } }, 1000);
  $('#nGo').onclick = () => { clearInterval(P.nextT); openPlayer(n, true); };
  $('#nNo').onclick = () => { clearInterval(P.nextT); box.hidden = true; };
}

// --- look: speed, brightness, subtitle style (3, 6, 12)
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const SIZES = [['S', 0.8], ['M', 1], ['L', 1.25], ['XL', 1.55]];
const BGS = [['Aucun', 'transparent'], ['Léger', '#0008'], ['Opaque', '#000e']];
const FONTS = [['Standard', 'Inter,sans-serif'], ['Moderne', 'Sora,Inter,sans-serif'], ['Classique', 'Georgia,serif'], ['Machine', 'Consolas,monospace']];
const POS = [['Bas', 'Bas'], ['Remonté', 'Remonté'], ['Haut', 'Haut']];
const COLS = [['Blanc', '#fff'], ['Jaune', '#ffe14d'], ['Rose', 'var(--soft)']];
function applyLook() {
  const sp = store.get('speed', 1);
  P.v.playbackRate = sp; P.v.style.filter = 'brightness(' + store.get('bright', 1) + ') contrast(' + fpv(P.film, 'con', 1) + ') saturate(' + fpv(P.film, 'sat', 1) + ')'; applyZoom();
  const s = $('#subs');
  s.style.setProperty('--ss', (SIZES.find(x => x[0] === store.get('subSize', 'M')) || SIZES[1])[1]);
  s.style.setProperty('--sbg', (BGS.find(x => x[0] === store.get('subBg', 'Léger')) || BGS[1])[1]);
  s.style.setProperty('--sc', (COLS.find(x => x[0] === store.get('subCol', 'Blanc')) || COLS[0])[1]);
  s.style.setProperty('--sf', (FONTS.find(x => x[0] === store.get('subFont', 'Standard')) || FONTS[0])[1]);
  s.classList.toggle('sp-up', store.get('subPos', 'Bas') === 'Remonté');
  s.classList.toggle('sp-top', store.get('subPos', 'Bas') === 'Haut');
}
function buildOpts() {
  const seg = (id, items, curv, attr) => { $(id).innerHTML = items.map(([v, t]) => '<button data-' + attr + '="' + esc(v) + '" aria-pressed="' + (String(curv) === String(v)) + '">' + esc(t) + '</button>').join(''); };
  seg('#oSpeed', SPEEDS.map(s => [s, String(s).replace('.', ',') + 'x']), store.get('speed', 1), 'speed');
  seg('#oSleep', [['0', 'Non'], ['15', '15 min'], ['30', '30 min'], ['60', '1 h'], ['end', 'Fin']], P.sleepEnd === -1 ? 'end' : P.sleepEnd ? String(P.sleepMin) : '0', 'sleep');
  seg('#oQual', [['auto', 'Auto'], ['0', 'Originale'], ['1080', '1080p'], ['720', '720p'], ['480', '480p'], ['360', '360p']], store.get('quality', 'auto'), 'qual'); qualInfo();
  seg('#oSize', SIZES.map(s => [s[0], s[0]]), store.get('subSize', 'M'), 'ssize');
  seg('#oBg', BGS.map(s => [s[0], s[0]]), store.get('subBg', 'Léger'), 'sbg');
  seg('#oCol', COLS.map(s => [s[0], s[0]]), store.get('subCol', 'Blanc'), 'scol');
  seg('#oFont', FONTS.map(s => [s[0], s[0]]), store.get('subFont', 'Standard'), 'sfont');
  seg('#oPos', POS.map(s => [s[0], s[0]]), store.get('subPos', 'Bas'), 'spos');
  $('#oAmb').setAttribute('aria-checked', String(!!store.get('amb', false)));
  $('#oCine').setAttribute('aria-checked', String(!!store.get('cine', false)));
  const ab = P.ab || {}; $('#oLoopTx').textContent = ab.a == null ? '' : fmtTime(ab.a) + (ab.b != null ? ' → ' + fmtTime(ab.b) : ' → …');
  $('#oAdTx').textContent = (adOf(P.film) / 1000).toFixed(1).replace('.', ',') + ' s';
  $('#oBright').value = store.get('bright', 1);
  $('#oDialog').setAttribute('aria-checked', String(!!store.get('dialog', false)));
  $('#oNight').setAttribute('aria-checked', String(!!store.get('night', false)));
  $('#oOffTx').textContent = subOff().toFixed(1).replace('.', ',') + ' s';
  $('#partyBtn').textContent = party.on ? 'Quitter la watch party' : 'Lancer une watch party';
}
$('#pOpts').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.speed) { store.set('speed', Number(b.dataset.speed)); applyLook(); }
  else if (b.dataset.sleep) setSleep(b.dataset.sleep);
  else if (b.dataset.qual) { store.set('quality', b.dataset.qual); if (P.film && !P.cast) load(cur()); }
  else if (b.dataset.ssize) { store.set('subSize', b.dataset.ssize); applyLook(); }
  else if (b.dataset.sbg) { store.set('subBg', b.dataset.sbg); applyLook(); }
  else if (b.dataset.scol) { store.set('subCol', b.dataset.scol); applyLook(); }
  else if (b.dataset.sfont) { store.set('subFont', b.dataset.sfont); applyLook(); }
  else if (b.dataset.spos) { store.set('subPos', b.dataset.spos); applyLook(); }
  else if (b.id === 'oAmb') { store.set('amb', !store.get('amb', false)); applyAmb(); }
  else if (b.id === 'oCine') { store.set('cine', !store.get('cine', false)); applyAmb(); }
  else if (b.id === 'oLoopA') { P.ab = { a: cur(), b: null }; drawMarks(); toast('Début de la boucle posé'); }
  else if (b.id === 'oLoopB') { if (!P.ab || P.ab.a == null) toast('Pose d’abord le début'); else if (cur() <= P.ab.a + 1) toast('Avance un peu avant de poser la fin'); else { P.ab.b = cur(); drawMarks(); toast('Boucle active'); } }
  else if (b.id === 'oLoopX') { P.ab = { a: null, b: null }; drawMarks(); }
  else if (/^oAd/.test(b.id || '')) {
    const st = { oAdM5: -500, oAdM1: -100, oAdP1: 100, oAdP5: 500 }[b.id];
    const nv = b.id === 'oAd0' ? 0 : Math.max(-5000, Math.min(5000, adOf(P.film) + st));
    filmPref(P.film, 'ad', nv); clearTimeout(P.adT); P.adT = setTimeout(() => { if (P.film) reload(cur()); }, 700);
  }
  else if (b.id === 'oDialog') { store.set('dialog', !store.get('dialog', false)); dialogBoost(); }
  else if (b.id === 'oNight') { store.set('night', !store.get('night', false)); dialogBoost(); }
  else if (b.dataset.brk) startBreak(Number(b.dataset.brk));
  else if (b.id === 'oSnap') snap(false);
  else if (b.id === 'oQuote') snap(true);
  else if (b.id === 'oClip') clip10();
  else if (/^oOff/.test(b.id || '')) { const st = { oOffM: -0.5, oOffM1: -0.1, oOffP1: 0.1, oOffP: 0.5 }[b.id]; filmPref(P.film, 'off', b.id === 'oOff0' ? 0 : Math.round((subOff() + st) * 10) / 10); }
  else if (b.id === 'partyBtn') { if (party.on) leaveParty(); else startParty(); }
  buildOpts();
});
$('#oBright').oninput = e => { store.set('bright', Number(e.target.value)); applyLook(); };
// --- image et son : égaliseur, volume constant, sortie audio, zoom, contraste, saturation
const fpv = (f, k, d) => { const v = f && (D.filmPrefs[f.path] || {})[k]; return v == null ? d : v; };
const setFp = (f, k, v) => { D.filmPrefs[f.path] = Object.assign(D.filmPrefs[f.path] || {}, { [k]: v }); };
const eqVals = () => { const a = store.get('eq', [0, 0, 0]); return Array.isArray(a) && a.length === 3 ? a.map(Number) : [0, 0, 0]; };
const eqOn = () => eqVals().some(x => x !== 0);
const audioWanted = () => !!(store.get('dialog', false) || store.get('night', false) || eqOn() || store.get('norm', false));
const normGain = () => { const nm = P.norm; if (!store.get('norm', false) || !nm || !P.film || nm.path !== P.film.path || nm.lufs < -90) return 1; return Math.max(0.3, Math.min(4, Math.pow(10, (-20 - nm.lufs) / 20))); };
async function normLoad() {
  const f = P.film;
  if (!store.get('norm', false) || !f || P.cast || !api.loudness || (P.norm && P.norm.path === f.path)) return;
  for (let i = 0; i < 80 && P.film === f && store.get('norm', false); i++) {
    let r; try { r = await api.loudness(f.path); } catch (e) { return; }
    if (r && typeof r.lufs === 'number') { P.norm = { path: f.path, lufs: r.lufs }; dialogBoost(); if (!$('#pTune').hidden) buildTune(); return; }
    await new Promise(res => setTimeout(res, 3000));
  }
}
async function applySink() {
  const id = store.get('sink', '');
  try { if (AC && AC.setSinkId) await AC.setSinkId(id); else if (P.v.setSinkId) await P.v.setSinkId(id); }
  catch (e) { store.set('sink', ''); toast('Cette sortie audio n’est pas disponible'); }
}
async function refreshSinks() {
  const ok = 'setSinkId' in HTMLMediaElement.prototype && navigator.mediaDevices && navigator.mediaDevices.enumerateDevices;
  $('#sinkLbl').hidden = $('#oSink').hidden = !ok;
  if (!ok) return;
  let outs = []; try { outs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications'); } catch (e) {}
  const cur = store.get('sink', '');
  $('#oSink').innerHTML = '<option value="">Par défaut</option>' + outs.map((d, i) => '<option value="' + esc(d.deviceId) + '"' + (d.deviceId === cur ? ' selected' : '') + '>' + esc(d.label || 'Sortie ' + (i + 1)) + '</option>').join('');
}
function applyZoom() {
  const v = P.v, f = P.film, mode = fpv(f, 'zoom', 'n');
  if (!f || mode === 'n' || !v.videoWidth || !v.clientWidth) { v.style.transform = ''; return; }
  const W = v.clientWidth, H = v.clientHeight, Vw = v.videoWidth, Vh = v.videoHeight, sc = Math.min(W / Vw, H / Vh), vw = Vw * sc, vh = Vh * sc;
  const c = P.crop && P.crop.path === f.path ? P.crop.crop : null;
  let cw = vw, ch = vh, ox = 0, oy = 0;
  if (c) { cw = vw * c.w / c.W; ch = vh * c.h / c.H; ox = vw * ((c.x + c.w / 2) / c.W - 0.5); oy = vh * ((c.y + c.h / 2) / c.H - 0.5); }
  const zf = Math.max(W / cw, H / ch), z = Math.max(1, Math.min(3, mode === 'f' ? zf : 1 + (zf - 1) / 2));
  v.style.transform = 'translate(' + (-ox * z).toFixed(1) + 'px,' + (-oy * z).toFixed(1) + 'px) scale(' + z.toFixed(4) + ')';
}
function ensureCrop() {
  const f = P.film;
  if (!f || P.cast || !api.cropInfo || fpv(f, 'zoom', 'n') === 'n' || (P.crop && P.crop.path === f.path)) return;
  P.crop = { path: f.path, crop: null };
  api.cropInfo(f.path).then(r => { if (P.film === f) { P.crop = { path: f.path, crop: (r && r.crop) || null }; applyZoom(); if (!$('#pTune').hidden) buildTune(); } }).catch(() => {});
}
P.v.addEventListener('loadedmetadata', applyZoom); P.v.addEventListener('resize', applyZoom); window.addEventListener('resize', applyZoom);
function buildTune() {
  const eq = eqVals(), f = P.film;
  $('#eqL').value = eq[0]; $('#eqM').value = eq[1]; $('#eqH').value = eq[2];
  $('#eqTx').textContent = eqOn() ? eq.map(x => (x > 0 ? '+' : '') + x).join(' / ') + ' dB' : 'à plat';
  $('#oNorm').setAttribute('aria-checked', String(!!store.get('norm', false)));
  const nm = P.norm && f && P.norm.path === f.path ? P.norm : null, g = normGain();
  $('#normTx').textContent = !store.get('norm', false) ? '' : nm ? (nm.lufs < -90 ? '(analyse impossible)' : '(' + (g >= 1 ? '+' : '') + (20 * Math.log10(g)).toFixed(1).replace('.', ',') + ' dB)') : '(analyse en cours…)';
  const z = fpv(f, 'zoom', 'n');
  $('#oZoom').innerHTML = [['n', 'Normal'], ['h', 'Demi'], ['f', 'Remplir']].map(([v, t]) => '<button data-zoom="' + v + '" aria-pressed="' + (z === v) + '">' + t + '</button>').join('');
  $('#zoomTx').textContent = z !== 'n' && P.crop && P.crop.crop ? '(bandes noires détectées)' : '';
  $('#oCon').value = fpv(f, 'con', 1); $('#oSat').value = fpv(f, 'sat', 1);
  refreshSinks();
}
$('#pTuneBtn').onclick = () => { buildTune(); togglePanel('#pTune'); };
['eqL', 'eqM', 'eqH'].forEach((id, i) => { $('#' + id).oninput = e => { const a = eqVals().slice(); a[i] = Number(e.target.value); store.set('eq', a); dialogBoost(); const q = eqVals(); $('#eqTx').textContent = eqOn() ? q.map(x => (x > 0 ? '+' : '') + x).join(' / ') + ' dB' : 'à plat'; }; });
$('#pTune').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !P.film) return;
  if (b.id === 'eqReset') { store.set('eq', [0, 0, 0]); dialogBoost(); }
  else if (b.id === 'oNorm') { store.set('norm', !store.get('norm', false)); dialogBoost(); normLoad(); }
  else if (b.dataset.zoom) { filmPref(P.film, 'zoom', b.dataset.zoom); ensureCrop(); applyZoom(); }
  else if (b.id === 'imgReset') { setFp(P.film, 'con', 1); setFp(P.film, 'sat', 1); saveP('filmPrefs'); applyLook(); }
  buildTune();
});
$('#oCon').oninput = e => { if (!P.film) return; setFp(P.film, 'con', Number(e.target.value)); applyLook(); };
$('#oSat').oninput = e => { if (!P.film) return; setFp(P.film, 'sat', Number(e.target.value)); applyLook(); };
$('#oCon').onchange = $('#oSat').onchange = () => saveP('filmPrefs');
$('#oSink').onchange = e => { store.set('sink', e.target.value); applySink(); };
if (navigator.mediaDevices) navigator.mediaDevices.addEventListener('devicechange', () => { if (!$('#pTune').hidden) refreshSinks(); });
// --- touches média et overlay du système (Media Session)
const msH = (a, fn) => { try { navigator.mediaSession.setActionHandler(a, fn); } catch (e) {} };
function mediaSess() {
  if (!('mediaSession' in navigator) || !P.film) return;
  const f = P.film, img = cardImg(f);
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: T(f) + (f.ep ? ' ' + epCode(f) : ''), artist: f.ep ? epTitle(f) : [Y(f)].filter(Boolean).join(' · '), album: 'Blush', artwork: img ? [{ src: new URL(img, location.href).href, sizes: '640x360' }] : [] });
  } catch (e) {}
  msH('nexttrack', nextPlay(f) ? () => { if (P.film && nextPlay(P.film)) $('#pNextEp').click(); } : null);
}
function msClear() { if (!('mediaSession' in navigator)) return; try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch (e) {} }
if ('mediaSession' in navigator) {
  msH('play', () => { if (P.film && !playing()) toggle(); });
  msH('pause', () => { if (P.film && playing()) toggle(); });
  msH('stop', () => { if (P.film) closePlayer(); });
  msH('seekbackward', () => { if (P.film) $('#pBk').click(); });
  msH('seekforward', () => { if (P.film) $('#pFw').click(); });
  msH('seekto', d => { if (P.film && d && d.seekTime != null) seekTo(d.seekTime); });
  msH('previoustrack', () => { if (P.film) seekTo(0); });
  let msT = 0;
  const msState = () => { try { navigator.mediaSession.playbackState = P.film ? (playing() ? 'playing' : 'paused') : 'none'; } catch (e) {} };
  P.v.addEventListener('play', msState); P.v.addEventListener('pause', msState);
  P.v.addEventListener('timeupdate', () => {
    if (!P.film || P.cast || !P.dur || Date.now() - msT < 1000) return; msT = Date.now();
    try { navigator.mediaSession.setPositionState({ duration: P.dur, position: Math.max(0, Math.min(cur(), P.dur)), playbackRate: P.v.playbackRate || 1 }); } catch (e) {}
  });
}
// --- sleep timer (10)
function setSleep(v) {
  clearTimeout(P.sleepT); P.sleepEnd = 0;
  if (v === 'end') { P.sleepEnd = -1; toast('Mise en veille à la fin'); return; }
  const m = Number(v); if (!m) { toast('Minuterie désactivée'); return; }
  P.sleepMin = m; P.sleepEnd = Date.now() + m * 60000;
  P.sleepT = setTimeout(() => { if (P.film) { if (P.cast) desk.cast('pause'); else P.v.pause(); toast('Bonne nuit, lecture mise en pause'); } P.sleepEnd = 0; }, m * 60000);
  toast('Pause dans ' + m + ' min');
}
// --- dialogue boost and night mode through Web Audio (9)
let AC = null, nodes = null;
function dialogBoost() {
  const dia = !!store.get('dialog', false), night = !!store.get('night', false), on = audioWanted();
  try {
    if (!AC) {
      if (!on) return;
      AC = new AudioContext();
      const src = AC.createMediaElementSource(P.v);
      const flt = (type, f, q) => { const b = AC.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; };
      const low = flt('lowshelf', 160), mid = flt('peaking', 2600, 0.9);
      const eqL = flt('lowshelf', 120), eqM = flt('peaking', 2400, 1), eqH = flt('highshelf', 8000);
      const comp = AC.createDynamicsCompressor(); comp.attack.value = 0.01; comp.release.value = 0.25;
      const gain = AC.createGain();
      const lim = AC.createDynamicsCompressor(); lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
      const tap = AC.createMediaStreamDestination();
      nodes = { src, low, mid, eqL, eqM, eqH, comp, gain, lim, tap };
      applySink();
    }
    const n = nodes, eq = eqVals();
    n.eqL.gain.value = eq[0]; n.eqM.gain.value = eq[1]; n.eqH.gain.value = eq[2];
    n.low.gain.value = night ? -8 : dia ? -5 : 0;
    n.mid.gain.value = dia ? 6 : 0;
    n.comp.threshold.value = night ? -34 : -26; n.comp.ratio.value = 4; n.comp.knee.value = night ? 20 : 30;
    n.gain.gain.value = (night ? 2.6 : 1) * (dia ? 1.35 : 1) * normGain();
    Object.values(n).forEach(x => { try { x.disconnect(); } catch (e) {} });
    if (on) {
      let c = n.src; const link = x => { c.connect(x); c = x; };
      [n.eqL, n.eqM, n.eqH].forEach(link);
      if (dia || night) [n.low, n.mid, n.comp].forEach(link);
      link(n.gain); link(n.lim); c.connect(AC.destination); c.connect(n.tap);
    } else { n.src.connect(AC.destination); n.src.connect(n.tap); }
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { toast('Réglage du son indisponible ici'); }
}

P.v.addEventListener('timeupdate', () => { if (P.dragging === false) paintPlayer(); preloadNext(); if (Date.now() - P.saveT > 5000) { P.saveT = Date.now(); saveProgress(false); sendStatus(); } });
P.v.addEventListener('progress', paintPlayer);
P.v.addEventListener('playing', () => { $('#spin').hidden = true; });
P.v.addEventListener('waiting', () => {
  $('#spin').hidden = false;
  if (!isWeb || store.get('quality', 'auto') !== 'auto' || LAN_HOST.test(location.hostname) || P.v.seeking || P.v.paused || !P.film) return;
  const now = Date.now(); BW.stalls = BW.stalls.filter(t => now - t < 25000); BW.stalls.push(now);
  if (BW.stalls.length >= 3 && now - BW.drop > 30000 && quality() > 360) {
    BW.drop = now; BW.stalls = []; BW.step++; qualInfo(); toast('Connexion lente : qualité réduite à ' + quality() + 'p');
    load(cur());
  }
});
P.v.addEventListener('canplay', () => { $('#spin').hidden = true; });
P.v.addEventListener('play', () => { if (P.brkEnd) endBreak(false); if (audioWanted()) dialogBoost(); partyPush(); sendStatus(); });
P.v.addEventListener('pause', () => { partyPush(); sendStatus(); });
['play', 'pause', 'volumechange'].forEach(ev => P.v.addEventListener(ev, () => { paintButtons(); wake(); }));
P.v.addEventListener('volumechange', () => { store.set('volume', P.v.volume); store.set('muted', P.v.muted); });
P.v.addEventListener('ended', () => {
  const f = P.film; if (!f) return;
  if (P.mode === 'stream' && dur() && cur() < dur() - 30) { load(cur()); return; }
  if (P.sleepEnd === -1) { saveProgress(true); P.sleepEnd = 0; toast('Bonne nuit'); closePlayer(); return; }
  finishFilm();
});
P.v.addEventListener('error', () => {
  if (!P.film || !P.v.getAttribute('src')) return;
  const t = cur();
  if (P.mode === 'direct') { P.forceStream = true; load(t); }
  else if (P.mode === 'hls' && !P.hlsRetry) { P.hlsRetry = true; load(t); }
  else if (P.mode !== 'hls' && !P.enc) { P.enc = true; load(t); }
  else showMsg('Ce fichier ne peut pas être lu dans Blush.' + (desk ? ' Ouvre-le avec ton lecteur (VLC).' : ''));
});
// tactile : un appui affiche ou masque les commandes, deux appuis à gauche ou à droite reculent ou avancent de 10 s
let tapAt = 0, tapSide = '', wasIdle = false;
P.el.addEventListener('touchstart', () => { wasIdle = P.el.classList.contains('idle'); }, { passive: true, capture: true });
function touchTap(e) {
  if ($$('.pmenu').some(m => !m.hidden)) { $$('.pmenu').forEach(m => { m.hidden = true; }); return; }
  const r = P.el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
  const side = x < 0.38 ? 'l' : x > 0.62 ? 'r' : '';
  const now = Date.now();
  if (side && side === tapSide && now - tapAt < 320) {
    tapAt = 0; seekTo(cur() + (side === 'l' ? -10 : 10));
    const d = $('#ptap'); d.className = 'ptap ' + side; void d.offsetWidth; d.classList.add('go');
    wake(); return;
  }
  tapAt = now; tapSide = side;
  if (wasIdle) wake(); else if (playing()) { clearTimeout(P.idleT); P.el.classList.add('idle'); }
}
$('#mBk').onclick = () => seekTo(cur() - 10);
$('#mFw').onclick = () => seekTo(cur() + 10);
$('#mPlayBig').onclick = () => { toggle(); wake(); };
P.v.addEventListener('click', e => { if (Date.now() - (P.dragEnd || 0) < 350) return; if (TOUCH && !P.el.classList.contains('mini')) return touchTap(e); if ($$('.pmenu').some(m => !m.hidden)) { $$('.pmenu').forEach(m => { m.hidden = true; }); return; } toggle(); });
P.v.addEventListener('dblclick', () => { if (TOUCH) return; if (P.el.classList.contains('mini')) miniOff(); else fullscreen(); });
P.v.addEventListener('enterpictureinpicture', () => { document.body.classList.add('pip'); P.el.hidden = true; });
P.v.addEventListener('leavepictureinpicture', () => { document.body.classList.remove('pip'); if (P.film) { P.el.hidden = false; wake(); } });
P.el.addEventListener('mousemove', wake);
P.el.addEventListener('touchstart', wake, { passive: true });
$('#pPlay').onclick = toggle;
$('#pBk').onclick = () => seekTo(cur() - 10);
$('#pFw').onclick = () => seekTo(cur() + 10);
$('#pMute').onclick = () => { if (P.cast) { P.cast.muted = !P.cast.muted; desk.cast('mute', P.cast.muted); paintButtons(); return; } P.v.muted = !P.v.muted; if (!P.v.muted && P.v.volume === 0) P.v.volume = 0.5; };
$('#pVol').oninput = e => { if (P.cast) { P.cast.volume = Number(e.target.value); desk.cast('volume', P.cast.volume); return; } P.v.volume = Number(e.target.value); P.v.muted = P.v.volume === 0; };
$('#pFull').onclick = fullscreen;
$('#pBack').onclick = closePlayer;
$('#pPip').onclick = () => { if (P.cast) return; if (document.pictureInPictureElement) document.exitPictureInPicture(); else P.v.requestPictureInPicture().catch(() => toast('Image dans l’image indisponible')); };
$('#pNextEp').onclick = () => { const n = nextPlay(P.film); if (n) { saveProgress(true); openPlayer(n, true); } };
const togglePanel = id => { const el = $(id), was = el.hidden; $$('.pmenu').forEach(m => { m.hidden = true; }); el.hidden = !was; wake(); };
$('#pLang').onclick = () => { buildMenu(); togglePanel('#pMenu'); };
$('#pGear').onclick = () => { buildOpts(); togglePanel('#pOpts'); };
$('#keysClose').onclick = () => { $('#keys').hidden = true; };
$('#pMenu').addEventListener('click', e => {
  const a = e.target.closest('[data-audio]'), s = e.target.closest('[data-sub]'), s2 = e.target.closest('[data-sub2]'), o = e.target.closest('[data-os]'), od = e.target.closest('[data-osdl]');
  if (a) {
    const i = Number(a.dataset.audio);
    if (i !== P.audio) { const tr = P.pr.audios.find(x => x.i === i); D.prefs.audioLang = (tr.lang || tr.title || '').toLowerCase(); saveP('prefs'); filmPref(P.film, 'a', i); showPrefSet(P.film, 'al', (tr.lang || tr.title || '').toLowerCase()); P.audio = i; reload(cur()); toast('Langue : ' + (langName(tr.lang) || 'piste ' + (i + 1))); }
    buildMenu();
  } else if (s) setSub(s.dataset.sub);
  else if (s2) setSub2(s2.dataset.sub2);
  else if (o) osFind(o.dataset.os);
  else if (od) osGet(od.dataset.osdl);
});
const external = () => { const f = P.film; if (!f || !desk) return; P.v.pause(); desk.openExternal(f.path).then(err => { if (err) toast(err); }); };
$('#pExt').onclick = external;
$('#pMsgClose').onclick = () => { $('#pMsg').hidden = true; };
// seek bar with thumbnails (11)
const seekEl = $('#seek');
const seekAt = e => { const r = seekEl.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
seekEl.addEventListener('pointerdown', e => { seekEl.setPointerCapture(e.pointerId); P.dragging = seekAt(e) * dur(); paintPlayer(); });
seekEl.addEventListener('pointermove', e => {
  const x = seekAt(e), t = x * dur(), tip = $('#tip');
  tip.style.left = x * 100 + '%'; $('#tipTx').textContent = fmtTime(t);
  const s = P.sprite, im = $('#tipImg');
  if (s) {
    const i = Math.min(Math.floor(t / s.every), 9999), col = i % s.cols, rowN = Math.floor(i / s.cols);
    im.style.backgroundImage = 'url("' + URLS.file(s.path).replace(/"/g, '%22') + '")';
    im.style.backgroundPosition = (-col * s.w) + 'px ' + (-rowN * s.h) + 'px';
    im.hidden = false;
  } else im.hidden = true;
  if (P.dragging !== false) { P.dragging = t; paintPlayer(); }
});
const endDrag = () => { if (P.dragging === false) return; const t = P.dragging; P.dragging = false; seekTo(t); };
seekEl.addEventListener('pointerup', endDrag);
seekEl.addEventListener('pointercancel', () => { P.dragging = false; });

// =====================================================================
// Chromecast & DLNA (36, 37)
// =====================================================================
function reload(t) { if (P.cast) castLoadAt(t); else load(t); }
async function openCastMenu() {
  if (!desk) { if (P.v.webkitShowPlaybackTargetPicker) { try { P.v.webkitShowPlaybackTargetPicker(); } catch (e) {} } return; } // iPhone : AirPlay
  const box = $('#pCastMenu'), list = $('#mCast');
  if (!box.hidden) { box.hidden = true; return; }
  togglePanel('#pCastMenu');
  list.innerHTML = '<p class="psub">Recherche des Chromecast et des télés sur ton réseau…</p>';
  const devs = await desk.cast('discover').catch(() => []);
  P.devs = devs;
  list.innerHTML = (P.cast ? '<button data-caststop="1">Arrêter la diffusion</button>' : '') +
    (devs.length ? devs.map((d, i) => '<button data-dev="' + i + '" role="menuitemradio" aria-checked="' + !!(P.cast && P.cast.device.ip === d.ip) + '">' + esc(d.name) + ' <small>' + esc(d.type === 'dlna' ? 'Télé (DLNA)' : 'Chromecast') + (d.model ? ' · ' + esc(d.model) : '') + '</small></button>').join('')
      : '<p class="psub">Rien trouvé. Vérifie : télé allumée et sur le même Wi-Fi, VPN coupé, réseau Windows en « Privé ». Tu peux aussi ajouter un Chromecast par son adresse IP.</p>');
}
$('#pCast').onclick = openCastMenu;
$('#castAdd').onclick = async () => {
  const ip = $('#castIp').value.trim();
  try { await desk.cast('addIp', ip); toast('Chromecast ajouté'); $('#pCastMenu').hidden = true; openCastMenu(); } catch (e) { toast(e.message.replace(/^.*Error: /, '')); }
};
$('#pCastMenu').addEventListener('click', e => {
  const d = e.target.closest('[data-dev]'), s = e.target.closest('[data-caststop]');
  if (d) { $('#pCastMenu').hidden = true; startCast(P.devs[Number(d.dataset.dev)], cur()); }
  if (s) { $('#pCastMenu').hidden = true; stopCast(true); }
});
$('#castStop').onclick = () => stopCast(true);
function startCast(dev, t) {
  const f = P.film;
  P.v.pause(); P.v.removeAttribute('src'); P.v.load(); clearTimeout(P.checkT);
  P.cast = { device: dev, offset: 0, time: t, state: 'BUFFERING', direct: false, volume: null, muted: false };
  P.el.classList.add('casting'); $('#pCast').classList.add('on');
  $('#castName').textContent = dev.name;
  const img = heroImg(f);
  $('#castBg').style.backgroundImage = img ? 'url("' + img.replace(/"/g, '%22') + '")' : '';
  $('#castOv').hidden = false;
  castLoadAt(t);
}
async function castLoadAt(t) {
  const c = P.cast, f = P.film, pr = P.pr;
  if (!c || !f || !pr) return;
  const id = ++P.loadId;
  $('#spin').hidden = false;
  const ext = f.name.split('.').pop().toLowerCase();
  const first = pr.audios[0] ? pr.audios[0].i : 0;
  const ad = adOf(f);
  const direct = pr.direct && ['mp4', 'm4v', 'webm'].includes(ext) && P.audio === first && pr.vcodec !== 'hevc' && !ad;
  const encode = !pr.vcopy || pr.vcodec === 'hevc' || c.device.type === 'dlna';
  const ss = t <= 0.5 ? 0 : t;
  const k = direct || encode ? t : await api.keyframe(f.path, ss).catch(() => ss);
  if (id !== P.loadId || P.cast !== c) return;
  c.direct = direct; c.offset = direct ? 0 : k; c.time = direct ? t : 0;
  const so = P.subKey !== 'off' ? subOptions().find(x => x.key === P.subKey) : null;
  const m = f.ep ? showMeta(f.ep.key) : meta(f);
  try {
    await desk.cast('load', { device: c.device, path: f.path, t: direct || encode ? t : ss, off: direct ? 0 : k, ad, a: P.audio, enc: encode, direct, title: f.ep ? T(f) + ' ' + epCode(f) : T(f), image: m && (m.backdropHd || m.backdrop) || f.thumb || '', sub: so ? so.spec : null, subName: so ? so.label : '', subLang: so ? (so.lang || 'fr').slice(0, 2) : '' });
  } catch (e) {
    if (P.cast !== c) return;
    toast('Diffusion impossible sur ' + c.device.name + '. Lecture reprise ici.');
    stopCast(true, t);
  }
}
function stopCast(resume, at) {
  if (!P.cast) return;
  const t = at != null ? at : cur();
  desk.cast('stop');
  P.cast = null;
  $('#castOv').hidden = true; P.el.classList.remove('casting'); $('#pCast').classList.remove('on');
  paintButtons();
  if (resume && P.film) load(t);
}
if (desk) desk.on('cast-status', s => {
  const c = P.cast; if (!c) return;
  if (s.state === 'CLOSED' || s.state === 'ERROR') { if (c.state !== 'IDLE') toast('Diffusion interrompue'); stopCast(true); return; }
  if (s.volume != null) { c.volume = s.volume; c.muted = !!s.muted; }
  if (s.state) c.state = s.state;
  if (s.time != null && s.state !== 'IDLE') c.time = s.time;
  if (s.state === 'PLAYING' || s.state === 'PAUSED') $('#spin').hidden = true;
  paintButtons(); paintPlayer();
  if (Date.now() - P.saveT > 5000) { P.saveT = Date.now(); saveProgress(false); }
  if (s.state === 'IDLE' && s.idle === 'FINISHED') {
    const f = P.film; if (!f) return;
    if (!c.direct && dur() && cur() < dur() - 30) { castLoadAt(cur()); return; }
    finishFilm();
  } else if (s.state === 'IDLE' && s.idle === 'ERROR') { toast('La télé n’a pas pu lire ce film'); stopCast(true); }
});

// =====================================================================
// Hub: watch party (40), remote control (39)
// =====================================================================
const party = { on: false, host: false, applying: false, lastPush: 0, userAt: 0, lastIn: 0 };
const userAct = () => { party.userAt = Date.now(); };
const myName = () => (me && me.name) || 'Quelqu’un';
function hubSend(type, data) { try { if (desk) desk.hubSend(type, data); else if (api && api.hubSend) api.hubSend(type, data).catch(() => {}); } catch (e) {} }
function partyState() { return { path: P.film ? P.film.path : '', t: cur(), playing: playing(), at: Date.now(), name: myName() }; }
function startParty() {
  if (!P.film) return;
  party.on = true; party.host = true;
  $('#partyBadge').hidden = false;
  hubSend('party', { kind: 'start', ...partyState() });
  toast('Watch party lancée : les autres appareils Blush peuvent te rejoindre');
}
function leaveParty(silent) {
  if (!party.on) return;
  party.on = false; party.host = false; $('#partyBadge').hidden = true;
  if (!silent) toast('Tu as quitté la watch party');
}
function partyPush(force) {
  if (!party.on || party.applying || !P.film) return;
  if (!force && Date.now() - party.userAt > 1500) return; // only real user actions are shared
  hubSend('party', { kind: 'state', ...partyState() });
}
async function partyApply(s) {
  const f = films.find(x => x.path === s.path); if (!f) return;
  party.applying = true;
  try {
    const t = s.t + (s.playing ? (Date.now() - s.at) / 1000 : 0);
    if (!P.film || P.film.path !== s.path) { await openPlayer(f, false, { at: t }); }
    else if (Math.abs(cur() - t) > 2.5) seekTo(t, true);
    setTimeout(() => {
      if (P.cast) { desk.cast(s.playing ? 'play' : 'pause'); }
      else if (s.playing && P.v.paused) P.v.play().catch(() => {});
      else if (!s.playing && !P.v.paused) P.v.pause();
      party.applying = false;
    }, 600);
  } catch (e) { party.applying = false; }
}
function handleHub(type, d) {
  if (type === 'party') {
    if (d.kind === 'start' && !party.on) {
      const f = films.find(x => x.path === d.path);
      if (!f) return;
      partyBanner = [d.name + ' lance une watch party : ' + T(f), 'Rejoindre', () => { partyBanner = null; banner(''); party.on = true; $('#partyBadge').hidden = false; partyApply(d).then(() => setTimeout(() => hubSend('party', { kind: 'ask' }), 1500)); }];
      banner('');
      setTimeout(() => { if (partyBanner && partyBanner[0].startsWith(d.name)) { partyBanner = null; banner(''); } }, 120000);
    } else if (d.kind === 'state' && party.on && d.at > party.lastIn) { party.lastIn = d.at; partyApply(d); }
    else if (d.kind === 'ask' && party.on && party.host) partyPush(true);
  } else if (type === 'remote' && desk) {
    if (d.cmd === 'toggle') { if (P.film) toggle(); }
    else if (d.cmd === 'seek' && P.film) seekTo(cur() + Number(d.by || 0));
    else if (d.cmd === 'vol' && P.film) { P.v.volume = Math.max(0, Math.min(1, P.v.volume + Number(d.by || 0))); }
    else if (d.cmd === 'stop') closePlayer();
    else if (d.cmd === 'open') { const f = films.find(x => x.path === d.path); if (f) openPlayer(f, false); }
    sendStatus();
  } else if (type === 'status' && !desk) paintRemote(d);
  else if (type === 'hello' && desk) sendStatus();
}
function sendStatus() {
  if (!desk) return;
  const f = P.film;
  hubSend('status', f ? { title: f.ep ? T(f) + ' ' + epCode(f) : T(f), t: cur(), d: dur(), playing: playing(), path: f.path } : { title: '', t: 0, d: 0, playing: false });
}
if (desk) desk.on('hub', m => handleHub(m.type, m.data));
else if (isWeb && window.EventSource) {
  const es = new EventSource('/api/events?cid=' + CID);
  ['party', 'remote', 'status', 'hello'].forEach(t => es.addEventListener(t, e => { try { handleHub(t, JSON.parse(e.data)); } catch (x) {} }));
}
// remote control screen for phones
let remoteSt = null;
function openRemote() {
  closeAll();
  $('#remote').hidden = false;
  hubSend('hello', {});
  paintRemote(remoteSt || { title: '' });
}
function paintRemote(s) {
  remoteSt = s;
  const r = $('#remote'); if (r.hidden) return;
  const q = (r.querySelector('#rq') || {}).value || '';
  const list = (q ? smartSearch(q) : movies.slice().sort((a, b) => b.added - a.added)).slice(0, 30);
  r.innerHTML = '<div class="rin"><div class="rh flat"><h2>Télécommande du PC</h2><button class="icon" id="rClose" aria-label="Fermer">' + ICON.close + '</button></div>' +
    '<div class="rnow">' + (s.title ? '<p class="psub">En cours sur le PC</p><h3>' + esc(s.title) + '</h3><p class="psub">' + fmtTime(s.t) + ' / ' + fmtTime(s.d) + '</p>' : '<p class="psub">Rien en lecture sur le PC.</p>') + '</div>' +
    '<div class="rbtns"><button data-rc="seek" data-by="-30">−30 s</button><button data-rc="seek" data-by="-10">−10 s</button><button class="big" data-rc="toggle">' + (s.playing ? ICON.pause : ICON.play) + '</button><button data-rc="seek" data-by="10">+10 s</button><button data-rc="seek" data-by="30">+30 s</button></div>' +
    '<div class="rbtns"><button data-rc="vol" data-by="-0.1">Volume −</button><button data-rc="stop">Arrêter</button><button data-rc="vol" data-by="0.1">Volume +</button></div>' +
    '<input id="rq" class="field" type="search" placeholder="Lancer un film sur le PC…" value="' + esc(q) + '"><div class="rlist">' + list.map(x => x.eps ? '' : '<button data-ropen="' + esc(x.path) + '">' + esc(T(x)) + ' <small>' + esc(Y(x) || '') + '</small></button>').join('') + '</div></div>';
  const rq = r.querySelector('#rq'); rq.oninput = () => { paintRemote(remoteSt); const n = $('#rq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
  r.querySelector('#rClose').onclick = () => { r.hidden = true; };
}
$('#remote').addEventListener('click', e => {
  const b = e.target.closest('[data-rc]'), o = e.target.closest('[data-ropen]');
  if (b) hubSend('remote', { cmd: b.dataset.rc, by: b.dataset.by });
  if (o) { hubSend('remote', { cmd: 'open', path: o.dataset.ropen }); toast('Lancé sur le PC'); }
});

// =====================================================================
// Profiles with password (31, 32, 33)
// =====================================================================
function avatarHtml(p, cls) {
  const s = SWATCH[(p.color || 0) % SWATCH.length];
  return '<span class="avatar ' + (cls || '') + '" style="--c1:' + s[0] + ';--c2:' + s[1] + (p.avatar ? ';background-image:url(' + esc(p.avatar) + ')' : '') + '">' + (p.avatar ? '' : esc((p.name || '?').charAt(0).toUpperCase())) + (p.locked ? '<span class="lk">' + ICON.lock + '</span>' : '') + (p.kid ? '<span class="kd">Enfant</span>' : '') + '</span>';
}
let manage = false, editing = null, edit = {}, groups = [], adminTok = '', whoQ = '';
async function refreshProfiles() { try { const r = await api.stateGet(); profiles = r.profiles || []; groups = r.groups || []; } catch (e) {} }
const adminP = () => profiles.find(p => p.admin);
const isAdmin = () => !!(me && me.admin);
function tile(p) { return '<button data-prof="' + esc(p.id) + '"' + (manage ? ' draggable="true"' : '') + '>' + avatarHtml(p) + '<span class="pn">' + esc(p.name) + (p.admin ? ' <i class="adm">Admin</i>' : '') + '</span></button>'; }
function showWho() {
  closePlayer(); closeAll();
  // leaving a locked profile locks it again
  for (const p of profiles) if (p.locked) delete tokens[p.id];
  if (!desk) store.set('tokens', tokens);
  if (!manage) adminTok = '';
  if (!profiles.length) return editProfile(null);
  const who = $('#who');
  who.classList.toggle('manage', manage);
  $('#whoTitle').textContent = manage ? 'Ranger les profils' : 'Qui regarde ?';
  $('#whoManage').textContent = manage ? 'Terminé' : 'Gérer les profils';
  const q = noAcc(whoQ);
  const list = profiles.filter(p => !q || noAcc(p.name).includes(q));
  $('#whoTools').innerHTML = (profiles.length > 10 || whoQ ? '<input class="field who-q" id="whoQ" type="search" placeholder="Chercher un profil" value="' + esc(whoQ) + '">' : '') +
    (manage ? '<div class="pickrow mini who-new"><input class="field" id="newGroup" placeholder="Nouveau groupe (Famille, Amis…)" maxlength="30"><button class="btn pri" id="addGroup">Créer le groupe</button></div><p class="psub">Glisse un profil sur un groupe pour le ranger. Clique sur un profil pour le modifier.</p>' : '');
  const sections = [...groups.map(g => ({ id: g.id, name: g.name })), { id: '', name: groups.length ? 'Sans groupe' : '' }];
  $('#whoGrid').innerHTML = sections.map(sec => {
    const ps = list.filter(p => (p.group || '') === sec.id && (sec.id === '' || groups.some(g => g.id === sec.id)) || (sec.id === '' && p.group && !groups.some(g => g.id === p.group)));
    if (!ps.length && !manage && !(sec.id === '' && !q)) return '';
    return '<section class="wgroup" data-gid="' + esc(sec.id) + '">' + (sec.name ? '<h3>' + esc(sec.name) + (manage && sec.id ? ' <button class="gbtn" data-grename="' + esc(sec.id) + '">Renommer</button><button class="gbtn" data-gdel="' + esc(sec.id) + '">Supprimer</button>' : '') + '</h3>' : '') +
      '<div class="who-grid">' + ps.map(tile).join('') + (sec.id === '' && !q && profiles.length < 60 ? '<button data-prof="new"><span class="avatar add">' + ICON.plus + '</span><span class="pn">Ajouter</span></button>' : '') + (manage && !ps.length && sec.id ? '<p class="psub drop">Glisse des profils ici</p>' : '') + '</div></section>';
  }).join('');
  who.hidden = false;
  const wq = $('#whoQ'); if (wq) { wq.oninput = () => { whoQ = wq.value; showWho(); const n = $('#whoQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }; }
  if ($('#addGroup')) $('#addGroup').onclick = async () => { const n = $('#newGroup').value.trim(); if (!n) return; try { groups = await api.groupSave(adminTok, { name: n }); showWho(); } catch (e) { toast(cleanErr(e)); } };
  if (!wq) setTimeout(() => { const b = $('#whoGrid [data-prof]'); if (b) b.focus(); }, 50);
}
const cleanErr = e => String(e && e.message || e).replace(/^.*Error: /, '');
// drag and drop profiles between groups (admin)
$('#whoGrid').addEventListener('dragstart', e => { const b = e.target.closest('[data-prof]'); if (b && manage) { e.dataTransfer.setData('text/plain', b.dataset.prof); e.dataTransfer.effectAllowed = 'move'; } });
$('#whoGrid').addEventListener('dragover', e => { const s = e.target.closest('.wgroup'); if (s && manage) { e.preventDefault(); $$('.wgroup.over').forEach(x => x.classList.remove('over')); s.classList.add('over'); } });
$('#whoGrid').addEventListener('dragleave', e => { const s = e.target.closest('.wgroup'); if (s && !s.contains(e.relatedTarget)) s.classList.remove('over'); });
$('#whoGrid').addEventListener('drop', async e => {
  const s = e.target.closest('.wgroup'); if (!s || !manage) return;
  e.preventDefault(); s.classList.remove('over');
  const pid = e.dataTransfer.getData('text/plain');
  try { await api.profileMove(adminTok, pid, s.dataset.gid); await refreshProfiles(); showWho(); } catch (err) { toast(cleanErr(err)); }
});
function editProfile(p) {
  editing = p;
  const asAdmin = manage && !!adminTok && p && tokens[p.id] !== adminTok;
  edit = { color: p ? p.color : profiles.length % SWATCH.length, theme: p ? p.theme : 0, avatar: p ? p.avatar : '', kid: p ? p.kid : false, pwOff: false, group: p ? p.group || '' : '', asAdmin, kidFrom: p && p.kidHours ? p.kidHours.from : '', kidTo: p && p.kidHours ? p.kidHours.to : '', kidLim: p ? p.kidLimit || 0 : 0 };
  $('#profTitle').textContent = p ? 'Modifier le profil' : (profiles.length ? 'Nouveau profil' : 'Bienvenue sur Blush, crée ton profil');
  $('#profName').value = p ? p.name : '';
  $('#profPw').value = '';
  const otherLocked = asAdmin && p.locked && !p.admin;
  $('#profPw').hidden = otherLocked; $('label[for="profPw"]').hidden = otherLocked;
  $('#profPw').placeholder = p && p.locked ? 'Nouveau mot de passe (vide = inchangé)' : (p && p.admin ? 'Conseillé : protège ton compte admin' : 'Optionnel : protège ce profil');
  $('#pwOffRow').hidden = !(p && p.locked) || otherLocked || (p && p.admin);
  $('#profDel').hidden = !p || profiles.length < 2 || p.admin;
  $('#profClose').hidden = !profiles.length;
  $('#profErr').hidden = true;
  $('#profAdmin').hidden = !(manage && adminTok && p);
  if (!$('#profAdmin').hidden) {
    $('#profGroup').innerHTML = '<option value="">Sans groupe</option>' + groups.map(g => '<option value="' + esc(g.id) + '"' + (g.id === edit.group ? ' selected' : '') + '>' + esc(g.name) + '</option>').join('');
    $('#admPw').hidden = !p.locked || p.admin; $('#admMake').hidden = p.admin;
  }
  paintEdit();
  $('#profEdit').classList.add('on');
  setTimeout(() => $('#profName').focus(), 50);
}
function paintEdit() {
  $('#swatches').innerHTML = SWATCH.map((s, i) => '<button data-sw="' + i + '" aria-label="Couleur ' + (i + 1) + '" aria-pressed="' + (i === edit.color) + '" style="background:linear-gradient(150deg,' + s[0] + ',' + s[1] + ')"></button>').join('');
  $('#themes').innerHTML = THEMES.map((t, i) => '<button data-th="' + i + '" title="' + t.name + '" aria-label="Thème ' + t.name + '" aria-pressed="' + (i === edit.theme) + '" style="background:linear-gradient(150deg,' + t.soft + ',' + t.pink + ')"></button>').join('');
  $('#profAv').outerHTML = '<button class="avatar big" id="profAv" aria-label="Changer la photo" style="--c1:' + SWATCH[edit.color][0] + ';--c2:' + SWATCH[edit.color][1] + (edit.avatar ? ';background-image:url(' + esc(edit.avatar) + ')' : '') + '">' + (edit.avatar ? '' : esc(($('#profName').value || '?').charAt(0).toUpperCase())) + '</button>';
  $('#profAv').onclick = () => $('#profFile').click();
  $('#profPhotoDel').hidden = !edit.avatar;
  $('#profKid').setAttribute('aria-checked', String(!!edit.kid));
  $('#kidRules').hidden = !(edit.kid && edit.asAdmin); $('#kidFrom').value = edit.kidFrom; $('#kidTo').value = edit.kidTo; $('#kidLim').value = String(edit.kidLim || 0);
  $('#pwOff').setAttribute('aria-checked', String(!!edit.pwOff));
}
$('#swatches').addEventListener('click', e => { const b = e.target.closest('[data-sw]'); if (b) { edit.color = Number(b.dataset.sw); paintEdit(); } });
$('#themes').addEventListener('click', e => { const b = e.target.closest('[data-th]'); if (b) { edit.theme = Number(b.dataset.th); applyTheme(edit.theme); paintEdit(); } });
$('#profKid').onclick = () => { edit.kid = !edit.kid; paintEdit(); };
$('#kidFrom').oninput = e => { edit.kidFrom = e.target.value; };
$('#kidTo').oninput = e => { edit.kidTo = e.target.value; };
$('#kidLim').onchange = e => { edit.kidLim = Number(e.target.value) || 0; };
$('#pwOff').onclick = () => { edit.pwOff = !edit.pwOff; paintEdit(); };
$('#profName').oninput = () => { if (!edit.avatar) paintEdit(); };
$('#profPhoto').onclick = () => $('#profFile').click();
$('#profPhotoDel').onclick = () => { edit.avatar = ''; paintEdit(); };
$('#profFile').onchange = e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const s = Math.min(img.width, img.height);
    c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
    edit.avatar = c.toDataURL('image/jpeg', 0.85); URL.revokeObjectURL(img.src); paintEdit();
  };
  img.onerror = () => toast('Image illisible');
  img.src = URL.createObjectURL(file);
};
const editTok = () => editing ? (manage && adminTok ? adminTok : tokens[editing.id] || (me && me.id === editing.id ? token : '')) : '';
$('#profSave').onclick = async () => {
  const name = $('#profName').value.trim();
  if (!name) { $('#profName').focus(); return; }
  const pw = edit.pwOff ? '' : ($('#profPw').hidden ? null : ($('#profPw').value || null));
  try {
    const first = !profiles.length;
    const body = { id: editing ? editing.id : undefined, name, color: edit.color, theme: edit.theme, avatar: edit.avatar, kid: edit.kid };
    if (!$('#profAdmin').hidden) body.group = $('#profGroup').value;
    if (edit.asAdmin && edit.kid) { body.kidHours = edit.kidFrom && edit.kidTo ? { from: edit.kidFrom, to: edit.kidTo } : null; body.kidLimit = Number(edit.kidLim) || 0; }
    const r = await api.profileSave(body, editTok(), pw);
    if (!(manage && adminTok && editing && editing.id !== adminP().id)) { tokens[r.profile.id] = r.token; if (!desk) store.set('tokens', tokens); }
    if (editing && editing.admin && r.token) adminTok = adminTok || '';
    await refreshProfiles();
    $('#profEdit').classList.remove('on');
    if (first) { await migrateV2(r.profile.id, r.token); return selectProfile(r.profile.id, r.token); }
    if (me && me.id === r.profile.id) { me = profiles.find(p => p.id === me.id); paintMe(); applyTheme(me.theme); }
    else if (me) applyTheme(me.theme);
    if (!$('#who').hidden || manage) showWho();
  } catch (e) { $('#profErr').textContent = cleanErr(e); $('#profErr').hidden = false; }
};
$('#profDel').onclick = async () => {
  if (!editing || profiles.length < 2) return;
  if ($('#profDel').dataset.sure !== '1') { $('#profDel').dataset.sure = '1'; $('#profDel').textContent = 'Confirmer la suppression'; setTimeout(() => { $('#profDel').dataset.sure = ''; $('#profDel').textContent = 'Supprimer'; }, 4000); return; }
  try {
    await api.profileDelete(editing.id, editTok());
    if (me && me.id === editing.id) me = null;
    await refreshProfiles();
    $('#profEdit').classList.remove('on');
    showWho();
  } catch (e) { $('#profErr').textContent = cleanErr(e); $('#profErr').hidden = false; }
};
$('#admPw').onclick = async () => { try { await api.adminClearPassword(adminTok, editing.id); toast('Mot de passe retiré'); await refreshProfiles(); $('#profEdit').classList.remove('on'); showWho(); } catch (e) { $('#profErr').textContent = cleanErr(e); $('#profErr').hidden = false; } };
$('#admMake').onclick = async () => {
  if ($('#admMake').dataset.sure !== '1') { $('#admMake').dataset.sure = '1'; $('#admMake').textContent = 'Confirmer : tu ne seras plus admin'; return; }
  try { await api.adminTransfer(adminTok, editing.id); adminTok = ''; manage = false; toast(editing.name + ' est maintenant admin'); await refreshProfiles(); $('#profEdit').classList.remove('on'); showWho(); } catch (e) { $('#profErr').textContent = cleanErr(e); $('#profErr').hidden = false; }
};
$('#profClose').onclick = () => { $('#profEdit').classList.remove('on'); if (me) applyTheme(me.theme); };
$('#profName').onkeydown = e => { if (e.key === 'Enter') $('#profSave').click(); };
$('#whoManage').onclick = async () => {
  if (manage) { manage = false; adminTok = ''; return showWho(); }
  await refreshProfiles();
  const a = adminP();
  if (!a) return;
  if (!a.locked) {
    // the admin needs a password before managing everyone
    toast('Ajoute d’abord un mot de passe à ton profil admin');
    const t = await api.unlockProfile(a.id, '').catch(() => '');
    tokens[a.id] = t; manage = false; editProfile(a);
    $('#profPw').focus();
    return;
  }
  askPassword(a, t => { adminTok = t; manage = true; showWho(); });
};
$('#whoGrid').addEventListener('click', async e => {
  const gr = e.target.closest('[data-grename]'), gd = e.target.closest('[data-gdel]');
  if (gr) { const g = groups.find(x => x.id === gr.dataset.grename); const h = gr.closest('h3'); h.innerHTML = '<input class="field gname" value="' + esc(g.name) + '" maxlength="30"><button class="gbtn" id="gok">OK</button>'; h.querySelector('input').focus(); $('#gok').onclick = async () => { try { groups = await api.groupSave(adminTok, { id: g.id, name: h.querySelector('input').value }); showWho(); } catch (err) { toast(cleanErr(err)); } }; return; }
  if (gd) { if (gd.dataset.sure !== '1') { gd.dataset.sure = '1'; gd.textContent = 'Confirmer'; return; } try { groups = await api.groupDelete(adminTok, gd.dataset.gdel); await refreshProfiles(); showWho(); } catch (err) { toast(cleanErr(err)); } return; }
  const b = e.target.closest('[data-prof]'); if (!b) return;
  if (b.dataset.prof === 'new') return editProfile(null);
  const p = profiles.find(x => x.id === b.dataset.prof);
  if (manage) return editProfile(p);
  const go = t => selectProfile(p.id, t);
  if (p.locked && !tokens[p.id]) askPassword(p, go);
  else if (p.locked) api.profileData(p.id, tokens[p.id]).then(() => go(tokens[p.id])).catch(() => { delete tokens[p.id]; askPassword(p, go); });
  else api.unlockProfile(p.id, '').then(t => { tokens[p.id] = t; go(t); });
});
let lockFor = null, lockThen = null;
function askPassword(p, then) {
  lockFor = p; lockThen = then;
  $('#lockAv').innerHTML = avatarHtml(p, 'big');
  $('#lockTitle').textContent = p.name;
  $('#lockPw').value = ''; $('#lockErr').hidden = true;
  pinBuf = ''; $('#lock .set').classList.toggle('pinmode', !!p.pin); $('#lockPad').hidden = !p.pin; if (p.pin) pinPaint();
  $('#lock').classList.add('on');
  if (!p.pin) setTimeout(() => $('#lockPw').focus(), 50);
}
let pinBuf = '';
const pinPaint = () => { $('#lockDots').innerHTML = [0, 1, 2, 3].map(i => '<i class="' + (i < pinBuf.length ? 'on' : '') + '"></i>').join(''); };
$('#lockKeys').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, 'del'].map(k => k === '' ? '<span></span>' : '<button data-pin="' + k + '" aria-label="' + (k === 'del' ? 'Effacer' : k) + '">' + (k === 'del' ? '⌫' : k) + '</button>').join('');
function pinKey(k) {
  if (!lockFor || !lockFor.pin) return;
  if (k === 'del') pinBuf = pinBuf.slice(0, -1); else if (pinBuf.length < 4) pinBuf += k;
  pinPaint();
  if (pinBuf.length === 4) { $('#lockPw').value = pinBuf; $('#lockGo').click(); }
}
$('#lockKeys').addEventListener('click', e => { const b = e.target.closest('[data-pin]'); if (b) pinKey(b.dataset.pin); });
document.addEventListener('keydown', e => {
  if (!$('#lock').classList.contains('on') || !lockFor || !lockFor.pin || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^\d$/.test(e.key)) { pinKey(e.key); e.preventDefault(); e.stopImmediatePropagation(); } else if (e.key === 'Backspace') { pinKey('del'); e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
$('#lockGo').onclick = async () => {
  try {
    const t = await api.unlockProfile(lockFor.id, $('#lockPw').value);
    tokens[lockFor.id] = t; if (!desk) store.set('tokens', tokens);
    $('#lock').classList.remove('on');
    lockThen(t);
  } catch (e) { $('#lockErr').textContent = cleanErr(e); $('#lockErr').hidden = false; $('#lockPw').select(); if (lockFor && lockFor.pin) { pinBuf = ''; pinPaint(); const d = $('#lockDots'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); } }
};
$('#lockPw').onkeydown = e => { if (e.key === 'Enter') $('#lockGo').click(); };
$('#lockClose').onclick = () => $('#lock').classList.remove('on');
function applyTheme(i) {
  const t = THEMES[i || 0] || THEMES[0];
  document.documentElement.style.setProperty('--pink', t.pink);
  document.documentElement.style.setProperty('--soft', t.soft);
}
function paintMe() {
  const b = $('#meBtn'); const s = SWATCH[(me.color || 0) % SWATCH.length];
  b.style.setProperty('--c1', s[0]); b.style.setProperty('--c2', s[1]);
  b.style.backgroundImage = me.avatar ? 'url(' + me.avatar + ')' : '';
  b.textContent = me.avatar ? '' : me.name.charAt(0).toUpperCase(); b.title = me.name;
}
async function selectProfile(id, tok) {
  const p = profiles.find(x => x.id === id);
  if (!p) return showWho();
  let data;
  try { data = await api.profileData(id, tok || tokens[id] || ''); } catch (e) { if (p.locked) return askPassword(p, t => selectProfile(id, t)); data = {}; }
  me = p; token = tok || tokens[id] || ''; manage = false;
  scan();
  for (const k of Object.keys(DEF)) D[k] = data[k] != null ? data[k] : JSON.parse(JSON.stringify(DEF[k]));
  D.stats = Object.assign({ time: 0, genres: {}, plays: {}, days: {} }, D.stats);
  store.set('lastProfile', id);
  paintMe(); applyTheme(p.theme);
  $('#who').hidden = true;
  setView('home');
  showNotes();
  loadRequests(); ackRequests();
  if (isWeb) setTimeout(measureBw, 1500);
}
async function migrateV2(pid, tok) {
  // history saved by Blush 2.x lived in this window's storage
  const old = store.get('profiles', null);
  if (!desk || !old || !old.length) return;
  const src = old[0];
  for (const k of ['progress', 'seen', 'watched', 'prefs']) { const v = store.get('pr.' + src.id + '.' + k, null); if (v) await api.statePatch(pid, tok, k, v).catch(() => {}); }
  for (const o of old.slice(1)) {
    try {
      const r = await api.profileSave({ name: o.name, color: o.color }, '', null);
      for (const k of ['progress', 'seen', 'watched', 'prefs']) { const v = store.get('pr.' + o.id + '.' + k, null); if (v) await api.statePatch(r.profile.id, r.token, k, v).catch(() => {}); }
    } catch (e) {}
  }
  store.del('profiles');
  await refreshProfiles();
}
$('#meBtn').onclick = () => { refreshProfiles().then(showWho); };
$('#switchProfile').onclick = () => { refreshProfiles().then(showWho); };
$('#editMe').onclick = () => { if (me) { closeAll(); editProfile(me); } };

// =====================================================================
// Settings
// =====================================================================
async function openSettings() {
  $('#settings').classList.add('on');
  $$('[data-local]').forEach(b => b.setAttribute('aria-checked', String(!!store.get(b.dataset.local, LOCAL_ON.includes(b.dataset.local)))));
  $$('#cardSize [data-cs]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.cs) === store.get('cs', 1))));
  $$('#uiSize [data-ui]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.ui) === (Number(store.get('ui', 1)) || 1))));
  paintHidden();
  if (!desk) {
    if (!$('#remoteBtn')) { const b = document.createElement('button'); b.className = 'btn sec'; b.id = 'remoteBtn'; b.textContent = 'Télécommande du PC'; b.onclick = openRemote; $('#switchProfile').parentNode.prepend(b); }
    return;
  }
  const s = await desk.settings();
  dirs = await desk.dirs();
  $('#dirList').innerHTML = dirs.map(d => '<div class="dirrow"><span>' + esc(d) + '</span><button class="btn sec sm" data-diroff="' + esc(d) + '" aria-pressed="' + !(D.dirsOff && D.dirsOff[d]) + '" title="Visible ou masqué pour le profil actuel">' + (D.dirsOff && D.dirsOff[d] ? 'Masqué pour moi' : 'Visible pour moi') + '</button><button class="btn sec sm" data-opendir="' + esc(d) + '">Ouvrir</button>' + (dirs.length > 1 ? '<button class="btn sec sm" data-rmdir="' + esc(d) + '">Retirer</button>' : '') + '</div>').join('');
  $('#keyIn').placeholder = s.tmdbKey === 'perso' ? 'Ta clé perso est utilisée' : 'Clé intégrée utilisée';
  $('#osIn').placeholder = s.osKey ? 'Clé enregistrée' : 'Aucune clé';
  $('#omdbIn').placeholder = s.omdbKey ? 'Clé enregistrée' : 'Aucune clé';
  $$('[data-opt]').forEach(b => b.setAttribute('aria-checked', String(!!s[b.dataset.opt])));
  $('#adminOpen').hidden = !isAdmin();
  $('#ver').textContent = 'Blush ' + s.version + ' · encodage vidéo : ' + (s.gpu === 'processeur' ? 'processeur' : 'carte graphique (' + s.gpu.replace('h264_', '') + ')');
  paintLan(s.lan, s.lanUrl);
  paintRemoteSet(s);
}
const REM = { on: 'Connecté', connecting: 'Connexion…', error: 'Erreur', off: 'Désactivé' };
function paintRemoteSet(s) {
  const on = !!s.remote;
  $('#remTog').setAttribute('aria-checked', String(on || $('#remBox').dataset.open === '1'));
  $('#remTx').textContent = on ? (REM[s.remoteStatus || s.status] || 'Activé') + (s.remoteError || s.error ? ' : ' + (s.remoteError || s.error) : '') : 'Désactivé';
  $('#remBox').hidden = on || $('#remBox').dataset.open !== '1';
  if (s.remoteUrl != null) $('#remUrl').value = s.remoteUrl;
  const info = $('#remInfo');
  info.hidden = !on;
  info.textContent = on && s.remoteUrl ? 'Accessible sur ' + s.remoteUrl + ' après connexion. Le PC doit rester allumé avec Blush ouvert.' : '';
  $('#remEditRow').hidden = !(on || s.hasToken) || $('#remBox').dataset.open === '1';
}
let remEditing = false;
$('#remEdit').onclick = async () => {
  remEditing = true;
  const s = await desk.settings();
  if (s.remote) await desk.setRemote(false);
  $('#remBox').dataset.open = '1';
  paintRemoteSet(await desk.settings());
  $('#remToken').focus();
};
$('#remTog').onclick = async () => {
  const s = await desk.settings();
  if (s.remote) { $('#remBox').dataset.open = '0'; paintRemoteSet(await desk.setRemote(false).then(() => desk.settings())); return; }
  $('#remBox').dataset.open = $('#remBox').dataset.open === '1' ? '0' : '1';
  if ($('#remBox').dataset.open !== '1') remEditing = false;
  if (!remEditing && s.hasToken && $('#remBox').dataset.open === '1' && s.remoteUrl) { $('#remBox').dataset.open = '0'; await desk.setRemote(true, '', s.remoteUrl); }
  paintRemoteSet(await desk.settings());
};
$('#remSave').onclick = async () => {
  const tok = $('#remToken').value.trim(), url = $('#remUrl').value.trim();
  if (!tok) { $('#remToken').focus(); return; }
  if (!/^https:\/\//.test(url)) { $('#remUrl').focus(); toast('L’adresse doit commencer par https://'); return; }
  $('#remBox').dataset.open = '0'; $('#remToken').value = ''; remEditing = false;
  await desk.setRemote(true, tok, url);
  paintRemoteSet(await desk.settings());
};
$('#histImp').onclick = () => $('#histFile').click();
$('#histFile').onchange = histRead;
$('#histExp').onclick = histExport;
function paintLan(on, url) {
  $('#lanTog').setAttribute('aria-checked', String(!!on));
  $('#lanTx').textContent = on ? 'Activé' : 'Désactivé';
  $('#lanBox').hidden = !on || !url;
  if (on && url) {
    $('#lanUrl').textContent = url;
    const tvu = $('#lanTv'); if (tvu) tvu.textContent = url.replace(/\/+$/, '') + '/tv';
    try { const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make(); $('#qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) { $('#qr').innerHTML = ''; }
  }
}
if (desk) {
  $('#lanTog').onclick = async () => {
    const on = $('#lanTog').getAttribute('aria-checked') !== 'true';
    const r = await desk.setLan(on);
    paintLan(r.lan, r.lanUrl);
    if (on && !r.lan) toast('Le partage n’a pas pu démarrer (port 8686 occupé ?)');
  };
  $('#saveKey').onclick = async () => { await desk.setTmdbKey($('#keyIn').value); $('#keyIn').value = ''; toast('Clé enregistrée, mise à jour des infos…'); openSettings(); };
  $('#saveOmdb').onclick = async () => { await desk.setOmdbKey($('#omdbIn').value); $('#omdbIn').value = ''; toast('Clé OMDb enregistrée'); openSettings(); };
  $('#saveOs').onclick = async () => { await desk.setOsKey($('#osIn').value); $('#osIn').value = ''; toast('Clé OpenSubtitles enregistrée'); openSettings(); };
  $('#addDir').onclick = async () => { const r = await desk.addFolder(); if (r) { dirs = r; sig = null; await scan(); openSettings(); toast('Dossier ajouté'); } };
  $('#backupOut').onclick = async () => { if (await desk.backupExport()) toast('Sauvegarde enregistrée'); };
  $('#backupIn').onclick = async () => { try { if (await desk.backupImport()) { toast('Sauvegarde restaurée'); await refreshProfiles(); showWho(); } } catch (e) { toast('Sauvegarde invalide'); } };
  $('#bugBtn').onclick = () => desk.bugReport();
  $('#backupOpen').onclick = () => desk.openBackups();
}
$('#settings').addEventListener('click', async e => {
  const o = e.target.closest('[data-opt]'), l = e.target.closest('[data-local]'), rm = e.target.closest('[data-rmdir]'), od = e.target.closest('[data-opendir]');
  if (o) { const on = o.getAttribute('aria-checked') !== 'true'; await desk.setOption(o.dataset.opt, on); o.setAttribute('aria-checked', String(on)); }
  if (l) { const on = l.getAttribute('aria-checked') !== 'true'; store.set(l.dataset.local, on); l.setAttribute('aria-checked', String(on)); if (l.dataset.local === 'tv') tvMode(); if (l.dataset.local === 'hc') applyUi(); if (l.dataset.local === 'trailer' && !on) stopTrailer(); if (l.dataset.local === 'spoil') applySpoil(); if (l.dataset.local === 'light') applyLight(); if (l.dataset.local === 'tilt') applyTilt(); if (l.dataset.local === 'saver') saverArm(); if (l.dataset.local === 'fx') fxStart(); if (l.dataset.local === 'sagas') render(); }
  const ui = e.target.closest('[data-ui]'); if (ui) { store.set('ui', Number(ui.dataset.ui)); applyUi(); $$('#uiSize [data-ui]').forEach(b => b.setAttribute('aria-pressed', String(b === ui))); }
  const cz = e.target.closest('[data-cs]'); if (cz) { store.set('cs', Number(cz.dataset.cs)); applyCardSize(); $$('#cardSize [data-cs]').forEach(b => b.setAttribute('aria-pressed', String(b === cz))); }
  if (rm) { dirs = await desk.removeDir(rm.dataset.rmdir); sig = null; await scan(); openSettings(); }
  if (od) desk.openFolder(od.dataset.opendir);
});
$('#resetProgress').addEventListener('click', () => { D.progress = {}; D.seen = {}; D.watched = {}; saveP('progress'); saveP('seen'); saveP('watched'); render(); toast('Historique effacé'); });
async function showNotes() {
  if (!desk || showNotes.done) return; showNotes.done = true;
  const n = await desk.releaseNotes().catch(() => null);
  if (!n || !n.notes) { desk.notesSeen(); return; }
  $('#notesTitle').textContent = 'Nouveautés de Blush ' + n.version;
  $('#notesBody').innerHTML = n.notes.split(/\n+/).filter(Boolean).map(l => '<p>' + esc(l.replace(/^[-*]\s*/, '')) + '</p>').join('');
  $('#notes').classList.add('on');
  desk.notesSeen();
}

// =====================================================================
// TV mode: big UI and arrow-key navigation (27)
// =====================================================================
function tvMode() {
  const auto = /BlushTV|SmartTV|SMART-TV|Tizen|Web0S|webOS|AFT[A-Z]|CrKey|BRAVIA|Android TV|GoogleTV|HbbTV/i.test(navigator.userAgent);
  document.body.classList.toggle('tv', store.get('tv', auto));
}
// Appli télé : la touche Retour de la télécommande. Renvoie true si quelque chose a été fermé, false si on est déjà à l'accueil (l'appli propose alors de quitter).
const IN_TV_APP = /BlushTV/.test(navigator.userAgent);
// la télé affiche 960 points de large par défaut : on dessine l'interface sur 1280 pour qu'elle respire
if (IN_TV_APP) { const mv = document.querySelector('meta[name=viewport]'); if (mv) mv.setAttribute('content', 'width=1280'); }
window.__blushBack = () => {
  if (!P.el.hidden && !P.el.classList.contains('mini')) { if ($$('.pmenu').some(m => !m.hidden)) $$('.pmenu').forEach(m => { m.hidden = true; }); else closePlayer(); return true; }
  if ($$('.ov').some(o => o.classList.contains('on') && o.id !== 'lock' && o.id !== 'profEdit')) { closeAll(); return true; }
  if (!$('#remote').hidden) { $('#remote').hidden = true; return true; }
  if (document.activeElement && document.activeElement.id === 'q' && $('#q').value) { $('#q').value = ''; query = ''; render(); return true; }
  if (!$('#who').hidden) return false;
  if (view !== 'home') { setView('home'); return true; }
  if (window.scrollY > 40) { window.scrollTo({ top: 0, behavior: 'smooth' }); focusFix(); return true; }
  return false;
};
function focusables() { return $$('button, a[href], input, select, textarea, [tabindex="0"]').filter(el => el.offsetParent !== null && !el.disabled && !el.closest('[hidden]') && el.getBoundingClientRect().width > 0); }
function scopeEls() {
  const modal = $$('.ov.on').pop() || (!$('#who').hidden && $('#who')) || (!$('#player').hidden && $('#player')) || (!$('#remote').hidden && $('#remote'));
  return focusables().filter(el => modal ? modal.contains(el) : !el.closest('.ov, #who, #player, #remote'));
}
function moveFocus(dir) {
  const els = scopeEls(); if (!els.length) return false;
  const a = document.activeElement;
  if (!a || !els.includes(a)) { els[0].focus(); return true; }
  const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bd = Infinity;
  for (const el of els) {
    if (el === a) continue;
    const q = el.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, dx = x - cx, dy = y - cy;
    const ok = dir === 'ArrowRight' ? dx > 4 : dir === 'ArrowLeft' ? dx < -4 : dir === 'ArrowDown' ? dy > 4 : dy < -4;
    if (!ok) continue;
    const main = dir === 'ArrowRight' || dir === 'ArrowLeft' ? Math.abs(dx) : Math.abs(dy);
    const cross = dir === 'ArrowRight' || dir === 'ArrowLeft' ? Math.abs(dy) : Math.abs(dx);
    const d = main + cross * 2.5;
    if (d < bd) { bd = d; best = el; }
  }
  if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); return true; }
  return false;
}
function focusFix() { if (document.body.classList.contains('tv') && (!document.activeElement || document.activeElement === document.body)) { const els = scopeEls(); if (els[0]) els[0].focus({ preventScroll: true }); } }


// =====================================================================
// Ambilight, dynamic accent colour
// =====================================================================
const ambCtx = $('#amb').getContext('2d', { alpha: false });
const ambOn = () => !!store.get('amb', false) && !P.cast;
function applyAmb() { P.el.classList.toggle('ambi', ambOn()); P.el.classList.toggle('cine', !!store.get('cine', false)); ambDraw(); }
function ambDraw() { if (!ambOn() || !P.film || P.v.readyState < 2) return; try { ambCtx.drawImage(P.v, 0, 0, 48, 27); } catch (e) {} }
setInterval(() => { if (!P.v.paused) ambDraw(); }, 250);
['seeked', 'loadeddata'].forEach(ev => P.v.addEventListener(ev, ambDraw));
function imgPath(f) {
  const m = f.ep ? showMeta(f.ep.key) : meta(f);
  if (m && (m.backdrop || m.backdropHd)) return m.backdrop || m.backdropHd;
  if (f.poster) return f.poster.split('?v=')[0];
  return f.thumb || '';
}
function tint(el, f) {
  const id = (el._tint = (el._tint || 0) + 1);
  el.style.removeProperty('--pink'); el.style.removeProperty('--soft'); el.style.removeProperty('--tx');
  if (!store.get('dyn', true) || !api || !api.accent || !f) return;
  const p = imgPath(f); if (!p) return;
  api.accent(p).then(c => { if (c && el._tint === id) { el.style.setProperty('--pink', c.pink); el.style.setProperty('--soft', c.soft); const h = /hsl\((\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%/.exec(c.pink); if (h && document.documentElement.classList.contains('light')) el.style.setProperty('--tx', 'hsl(' + h[1] + ' ' + h[2] + '% 38%)'); } }).catch(() => {});
}

// =====================================================================
// What to watch tonight, and evening for two
// =====================================================================
const MOODS = [['peu', 'Peu importe', []], ['rire', 'Rire', ['Comédie']], ['frissons', 'Frissons', ['Horreur', 'Thriller', 'Mystère']], ['emotion', 'Émotion', ['Drame', 'Romance']], ['action', 'Action', ['Action', 'Guerre', 'Western', 'Crime']], ['evasion', 'Évasion', ['Aventure', 'Science-Fiction', 'Fantastique', 'Animation']], ['famille', 'En famille', ['Familial', 'Animation']]];
const TIMES = [[0, 'Peu importe'], [60, '1 h'], [90, '1 h 30'], [120, '2 h'], [150, '2 h 30']];
const PK = { time: 0, mood: 'peu', unseen: true, shown: new Set() };
function runtimeOf(f) { const m = f.ep ? epMeta(f) : meta(f); return (m && m.runtime) || (f.probe && f.probe.duration ? f.probe.duration / 60 : 0); }
function pickPool(withShows) {
  const gs = (MOODS.find(x => x[0] === PK.mood) || MOODS[0])[2], out = [];
  const okGenre = m => !gs.length || ((m && m.genres) || []).some(g => gs.includes(g));
  for (const f of movies) {
    const m = meta(f), rt = runtimeOf(f);
    if (PK.unseen && D.watched[f.path]) continue;
    if (PK.time && (!rt || rt > PK.time)) continue;
    if (!okGenre(m)) continue;
    out.push({ x: f, score: ((m && m.vote) || 5) / 10 + (progress[f.id] ? 0.5 : 0), why: [m && m.genres && m.genres[0], rt ? fmtRun(rt) : ''].filter(Boolean).join(' · ') });
  }
  if (withShows) for (const sh of shows) {
    const next = showResume(sh), rt = runtimeOf(next) || 45, m = showMeta(sh.key);
    if (PK.unseen && D.watched[next.path]) continue;
    if (PK.time && rt > PK.time) continue;
    if (!okGenre(m)) continue;
    out.push({ x: sh, score: ((m && m.vote) || 5) / 10 + (progress[next.id] ? 0.5 : 0), why: 'Épisode suivant : ' + epCode(next) + ' · ' + fmtRun(rt) });
  }
  return out;
}
function weightedPick(pool, n) {
  const res = [], left = pool.slice();
  while (res.length < n && left.length) {
    const w = left.map(c => Math.max(0.05, c.score + Math.random() * 0.9));
    const sum = w.reduce((a, b) => a + b, 0); let r = Math.random() * sum, i = 0;
    while (i < left.length - 1 && (r -= w[i]) > 0) i++;
    res.push(left.splice(i, 1)[0]);
  }
  return res;
}
function paintPick() {
  const seg = (id, items, curv, attr) => { $(id).innerHTML = items.map(([v, t]) => '<button data-' + attr + '="' + esc(v) + '" aria-pressed="' + (String(curv) === String(v)) + '">' + esc(t) + '</button>').join(''); };
  seg('#pkTime', TIMES, PK.time, 'pktime'); seg('#pkMood', MOODS.map(x => [x[0], x[1]]), PK.mood, 'pkmood');
  $('#pkUnseen').setAttribute('aria-checked', String(PK.unseen));
}
function pickRoll() {
  let pool = pickPool(true).filter(c => !PK.shown.has(c.x.id || 's:' + c.x.key));
  if (pool.length < 3) { PK.shown.clear(); pool = pickPool(true); }
  const picks = weightedPick(pool, 3);
  for (const c of picks) PK.shown.add(c.x.id || 's:' + c.x.key);
  $('#pkRes').innerHTML = picks.length ? '<div class="pkgrid">' + picks.map(c => '<div class="pkone">' + (c.x.eps ? showCard(c.x) : card(c.x)) + '<p class="pkwhy">' + esc(c.why) + '</p></div>').join('') + '</div>' : '<p class="empty">Rien ne correspond. Essaie avec plus de temps ou une autre envie.</p>';
  $('#pkGo').textContent = picks.length ? 'Autres idées' : 'Me proposer 3 idées';
}
function pickSurprise() {
  let pool = pickPool(false); if (!pool.length) { const keep = PK.unseen; PK.unseen = false; pool = pickPool(false); PK.unseen = keep; }
  if (!pool.length) { $('#pkRes').innerHTML = '<p class="empty">Aucun film à tirer au sort pour l’instant.</p>'; return; }
  const final = weightedPick(pool, 1)[0], box = $('#pkRes'); let i = 0; const steps = 14;
  const tick = () => {
    const c = i++ >= steps ? final : pool[Math.floor(Math.random() * pool.length)];
    box.innerHTML = '<div class="pkgrid one"><div class="pkone ' + (c === final && i > steps ? 'big done' : 'big') + '">' + card(c.x) + (c === final && i > steps ? '<p class="pkwhy">Ce soir : ' + esc(c.why || '') + '</p>' : '') + '</div></div>';
    if (i <= steps) setTimeout(tick, 50 + i * i * 1.7);
  };
  tick();
}
function openPick() { closeAll(); paintPick(); $('#pkRes').innerHTML = ''; $('#pkGo').textContent = 'Me proposer 3 idées'; PK.shown.clear(); $('#pick').classList.add('on'); focusFix(); }
$('#pickBtn').onclick = openPick;
$('#pick').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.pktime != null) { PK.time = Number(b.dataset.pktime); PK.shown.clear(); paintPick(); }
  else if (b.dataset.pkmood) { PK.mood = b.dataset.pkmood; PK.shown.clear(); paintPick(); }
  else if (b.id === 'pkUnseen') { PK.unseen = !PK.unseen; PK.shown.clear(); paintPick(); }
  else if (b.id === 'pkGo') pickRoll();
  else if (b.id === 'pkSurp') pickSurprise();
  else if (b.id === 'duoOpen') openDuo();
  else if (b.dataset.id || b.dataset.show) $('#pick').classList.remove('on');
});

const DU = { deck: [], i: 0, turn: 0, names: ['', 'Invité'], likes: [new Set(), new Set()], step: 'setup' };
function openDuo() {
  closeAll(); DU.step = 'setup'; DU.names = [(me && me.name) || 'Moi', DU.names[1] || 'Invité'];
  $('#duo').classList.add('on'); duoRender(); focusFix();
}
function duoStart() {
  DU.names = [($('#duoN0').value.trim() || 'Moi').slice(0, 20), ($('#duoN1').value.trim() || 'Invité').slice(0, 20)];
  const pool = pickPool(false);
  if (pool.length < 2) { $('#duoErr').textContent = 'Il faut au moins 2 films pour ces critères. Élargis le temps ou l’envie dans « Que regarder ce soir ».'; return; }
  DU.deck = weightedPick(pool, 12).map(c => c.x); DU.i = 0; DU.turn = 0; DU.likes = [new Set(), new Set()]; DU.step = 'swipe'; duoRender();
}
function duoVote(yes) {
  const f = DU.deck[DU.i]; if (!f) return;
  if (yes) DU.likes[DU.turn].add(f.id);
  DU.i++;
  if (DU.i >= DU.deck.length) { if (DU.turn === 0) { DU.turn = 1; DU.i = 0; DU.step = 'pass'; } else DU.step = 'result'; }
  duoRender();
}
function duoRender() {
  const box = $('#duoBody'), N = DU.names;
  if (DU.step === 'setup') {
    box.innerHTML = '<p class="psub">Chacun son tour, vous swipez la même sélection de films (12 au maximum). À la fin, Blush garde ceux que vous avez aimés tous les deux. Les critères (temps, envie) se règlent dans « Que regarder ce soir ».</p>' +
      '<label for="duoN0">Premier prénom</label><input class="field" id="duoN0" maxlength="20" value="' + esc(N[0]) + '"><label for="duoN1">Deuxième prénom</label><input class="field" id="duoN1" maxlength="20" value="' + esc(N[1]) + '"><p class="err" id="duoErr"></p><div class="acts"><button class="btn pri" id="duoStart">Commencer</button></div>';
  } else if (DU.step === 'swipe') {
    const f = DU.deck[DU.i], m = meta(f) || {};
    box.innerHTML = '<p class="duoturn"><b>' + esc(N[DU.turn]) + '</b>, à toi · ' + (DU.i + 1) + ' sur ' + DU.deck.length + '</p><div class="duocard">' + art(f, '', heroImg(f)) + '<div class="in"><h4>' + esc(T(f)) + '</h4><p class="sm">' + esc([Y(f), runtimeOf(f) ? fmtRun(runtimeOf(f)) : '', (m.genres || []).slice(0, 2).join(', ')].filter(Boolean).join(' · ')) + '</p>' + (m.overview ? '<p class="over">' + esc(m.overview.length > 230 ? m.overview.slice(0, 227) + '…' : m.overview) + '</p>' : '') + '</div></div><div class="acts duoacts"><button class="btn sec" id="duoNo">Pas ce soir</button><button class="btn pri" id="duoYes">Pourquoi pas</button></div><p class="psub" style="text-align:center">Flèches : ← non, → oui</p>';
  } else if (DU.step === 'pass') {
    box.innerHTML = '<p class="duoturn" style="text-align:center;font-size:20px">Passe l’appareil à <b>' + esc(N[1]) + '</b></p><div class="acts duoacts"><button class="btn pri" id="duoGo2">C’est moi</button></div>';
  } else {
    const both = DU.deck.filter(f => DU.likes[0].has(f.id) && DU.likes[1].has(f.id));
    const any = DU.deck.filter(f => DU.likes[0].has(f.id) || DU.likes[1].has(f.id));
    box.innerHTML = both.length
      ? '<p class="duoturn"><b>' + both.length + '</b> film' + (both.length > 1 ? 's' : '') + ' que vous avez aimé' + (both.length > 1 ? 's' : '') + ' tous les deux</p>' + grid(both) + '<div class="acts duoacts">' + (both.length > 1 ? '<button class="btn pri" id="duoRand">Départager au hasard</button>' : '') + '<button class="btn sec" id="duoAgain">Rejouer</button></div><div id="duoWin"></div>'
      : '<p class="duoturn">Aucun film en commun cette fois.</p>' + (any.length ? '<p class="psub">Ceux qu’au moins un de vous a aimés :</p>' + grid(any) : '') + '<div class="acts duoacts"><button class="btn pri" id="duoAgain">Rejouer</button></div>';
  }
}
$('#duo').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'duoStart') duoStart();
  else if (b.id === 'duoYes') duoVote(true);
  else if (b.id === 'duoNo') duoVote(false);
  else if (b.id === 'duoGo2') { DU.step = 'swipe'; duoRender(); }
  else if (b.id === 'duoAgain') { DU.step = 'setup'; duoRender(); }
  else if (b.id === 'duoRand') {
    const both = DU.deck.filter(f => DU.likes[0].has(f.id) && DU.likes[1].has(f.id)), f = both[Math.floor(Math.random() * both.length)];
    $('#duoWin').innerHTML = '<p class="duoturn" style="text-align:center;margin-top:16px">Ce soir, ce sera :</p><div class="pkone" style="max-width:240px;margin:0 auto">' + card(f) + '</div>';
  } else if (b.dataset.id || b.dataset.show) $('#duo').classList.remove('on');
});


// =====================================================================
// Look and feel: light theme, poster size, tilt, screensaver, seasonal decor, launch animation
// =====================================================================
const LOCAL_ON = ['trailer', 'dyn', 'tilt', 'saver', 'fx', 'intro', 'sagas', 'recap', 'jingle', 'evening'];
function applyLight() { const on = !!store.get('light', false); document.documentElement.classList.toggle('light', on); try { if (desk && desk.setLight) desk.setLight(on); } catch (e) {} const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = on ? '#fbf4f7' : '#0e0a0d'; }
function applyCardSize() { document.documentElement.style.setProperty('--cs', String(store.get('cs', 1))); }
function applyTilt() { document.body.classList.toggle('tilt', store.get('tilt', true) && !matchMedia('(prefers-reduced-motion: reduce)').matches); }
document.addEventListener('mousemove', e => {
  if (!document.body.classList.contains('tilt')) return;
  const a = e.target.closest && e.target.closest('.card .art'); if (!a) return;
  const r = a.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
  a.style.setProperty('--ry', (x * 9).toFixed(2) + 'deg'); a.style.setProperty('--rx', (-y * 9).toFixed(2) + 'deg');
});
document.addEventListener('mouseout', e => { const a = e.target.closest && e.target.closest('.card .art'); if (a && !a.contains(e.relatedTarget)) { a.style.removeProperty('--rx'); a.style.removeProperty('--ry'); } });

// --- screensaver with the backdrops of the library
const SAVER = { t: 0, on: false, at: 0, armedAt: 0, i: 0, loop: 0, list: [] };
function saverArm() {
  clearTimeout(SAVER.t); SAVER.armedAt = Date.now();
  if (SAVER.on || !store.get('saver', true)) return;
  SAVER.t = setTimeout(saverStart, store.get('saverMin', 5) * 60000);
}
function saverStart() {
  if (!me || P.film || !$('#player').hidden || document.hidden || !$('#who').hidden || $$('.ov.on').length) { saverArm(); return; }
  const items = [...movies, ...shows.map(sh => sh.eps[0])].map(f => { const m = f.ep ? showMeta(f.ep.key) : meta(f); return m && (m.backdropHd || m.backdrop) ? { src: URLS.file(m.backdropHd || m.backdrop), title: f.ep ? showTitle(showOf(f.ep.key)) : T(f), sub: f.ep ? 'Série' : [Y(f), m.genres && m.genres[0]].filter(Boolean).join(' · ') } : null; }).filter(Boolean);
  if (!items.length) { SAVER.t = setTimeout(saverStart, 10 * 60000); return; }
  for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
  SAVER.list = items; SAVER.i = 0; SAVER.on = true; SAVER.at = Date.now();
  let el = $('#saver');
  if (!el) { el = document.createElement('div'); el.id = 'saver'; el.innerHTML = '<div class="sv"></div><div class="sv"></div><div class="svc"></div><div class="svt"><h2></h2><p></p></div>'; document.body.appendChild(el); }
  el.classList.add('on'); saverShow();
  SAVER.loop = setInterval(saverShow, 9000);
}
function saverShow() {
  const el = $('#saver'); if (!el || !SAVER.on) return;
  const it = SAVER.list[SAVER.i++ % SAVER.list.length], layers = el.querySelectorAll('.sv'), next = layers[0].classList.contains('on') ? layers[1] : layers[0], prev = next === layers[0] ? layers[1] : layers[0];
  next.style.backgroundImage = 'url("' + it.src.replace(/"/g, '%22') + '")';
  next.classList.remove('on'); void next.offsetWidth; next.classList.add('on'); prev.classList.remove('on');
  el.querySelector('h2').textContent = it.title; el.querySelector('.svt p').textContent = it.sub;
  el.querySelector('.svc').textContent = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}
function saverStop() {
  if (!SAVER.on) return;
  SAVER.on = false; clearInterval(SAVER.loop); const el = $('#saver'); if (el) el.classList.remove('on');
  saverArm();
}
['mousemove', 'keydown', 'mousedown', 'touchstart', 'wheel'].forEach(ev => window.addEventListener(ev, e => {
  if (SAVER.on) { if (Date.now() - SAVER.at > 800) { saverStop(); e.stopPropagation(); if (ev !== 'mousemove') e.preventDefault(); } return; }
  if (Date.now() - SAVER.armedAt > 1000) saverArm();
}, { capture: true, passive: false }));

// --- seasonal decor (snow in December, hearts around 14 February, embers at Halloween)
function season() {
  const o = store.get('fxForce', ''); if (o) return o;
  const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
  if (m === 12 || (m === 1 && day <= 3)) return 'snow';
  if (m === 2 && day >= 10 && day <= 15) return 'hearts';
  if ((m === 10 && day >= 24) || (m === 11 && day === 1)) return 'embers';
  return '';
}
const FX = { c: null, ctx: null, ps: [], kind: '', raf: 0, last: 0 };
function fxStart() {
  const kind = store.get('fx', true) ? season() : '';
  FX.kind = kind; cancelAnimationFrame(FX.raf);
  if (!kind || matchMedia('(prefers-reduced-motion: reduce)').matches) { if (FX.c) FX.c.remove(); FX.c = null; return; }
  if (!FX.c) { FX.c = document.createElement('canvas'); FX.c.id = 'fx'; FX.c.setAttribute('aria-hidden', 'true'); document.body.appendChild(FX.c); FX.ctx = FX.c.getContext('2d'); }
  const size = () => { FX.c.width = innerWidth; FX.c.height = innerHeight; };
  size(); window.addEventListener('resize', size);
  FX.ps = Array.from({ length: kind === 'hearts' ? 26 : 46 }, () => fxMake(true));
  const tick = t => {
    FX.raf = requestAnimationFrame(tick);
    if (t - FX.last < 33) return; FX.last = t;
    const ctx = FX.ctx; ctx.clearRect(0, 0, FX.c.width, FX.c.height);
    if (document.hidden || !$('#player').hidden || SAVER.on) return;
    for (const p of FX.ps) {
      p.ph += 0.02; p.x += Math.sin(p.ph) * p.sw + p.vx; p.y += p.vy;
      if (p.y > FX.c.height + 20 || p.y < -30) Object.assign(p, fxMake(false, p.vy < 0));
      ctx.globalAlpha = p.a; ctx.fillStyle = p.col;
      if (kind === 'hearts') { const s = p.r; ctx.save(); ctx.translate(p.x, p.y); ctx.beginPath(); ctx.moveTo(0, s * .35); ctx.bezierCurveTo(-s, -s * .5, -s * .45, -s * 1.1, 0, -s * .45); ctx.bezierCurveTo(s * .45, -s * 1.1, s, -s * .5, 0, s * .35); ctx.fill(); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  };
  FX.raf = requestAnimationFrame(tick);
}
function fxMake(anywhere, up) {
  const k = FX.kind, w = innerWidth, h = innerHeight, rise = k === 'embers';
  return { x: Math.random() * w, y: anywhere ? Math.random() * h : (rise ? h + 10 : -10), ph: Math.random() * 6.28, sw: k === 'snow' ? 0.5 : 0.35, vx: (Math.random() - .5) * .3,
    vy: rise ? -(0.5 + Math.random() * 1.1) : (k === 'hearts' ? 0.5 + Math.random() * 0.9 : 0.7 + Math.random() * 1.4),
    r: k === 'hearts' ? 7 + Math.random() * 9 : k === 'embers' ? 1.5 + Math.random() * 2.5 : 1.2 + Math.random() * 2.8,
    a: k === 'snow' ? 0.35 + Math.random() * .5 : 0.3 + Math.random() * .45,
    col: k === 'snow' ? '#ffffff' : k === 'hearts' ? (Math.random() < .5 ? '#ff5fa2' : '#ffc2dc') : (Math.random() < .5 ? '#ff8a3d' : '#a77bff') };
}

// --- launch animation (once per start of the app)
(function intro() {
  if (desk) jingle();
  if (!store.get('intro', true) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('div'); el.id = 'intro'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<div class="in"><svg viewBox="0 0 28 28"><defs><linearGradient id="lgi" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc2dc"/><stop offset="1" stop-color="#ff5fa2"/></linearGradient></defs><path d="M8 6.2c0-1.4 1.5-2.2 2.7-1.5l12.1 7.8c1.1.7 1.1 2.3 0 3L10.7 23.3C9.5 24 8 23.2 8 21.8z" fill="url(#lgi)"/></svg><span>blush</span></div>';
  document.body.appendChild(el); setTimeout(() => el.remove(), 1900);
})();
applyLight(); applyCardSize(); applyTilt(); applyUi(); fxStart(); saverArm();

// =====================================================================
// Player extras: screenshot and quote card, mini player, break, preloading, spoilers
// =====================================================================
// --- clip vidéo de 10 s
let clipRec = null;
function clipStop() { if (clipRec && clipRec.rec.state !== 'inactive') { try { clipRec.rec.stop(); } catch (e) {} } }
function clip10() {
  const v = P.v, f = P.film;
  if (!f || P.cast || !v.videoWidth) { toast(P.cast ? 'Clip impossible pendant la diffusion' : 'Clip indisponible pour le moment'); return; }
  if (v.paused) { toast('Lance la lecture pour enregistrer un clip'); return; }
  if (clipRec) { toast('Un clip est déjà en cours'); return; }
  if (!v.captureStream || typeof MediaRecorder === 'undefined') { toast('Clip indisponible sur cet appareil'); return; }
  const vs = v.captureStream(), at = AC && nodes && nodes.tap ? nodes.tap.stream.getAudioTracks() : vs.getAudioTracks();
  const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  let rec; try { rec = new MediaRecorder(new MediaStream([...vs.getVideoTracks(), ...at]), mime ? { mimeType: mime, videoBitsPerSecond: 4e6 } : {}); } catch (e) { toast('Clip indisponible sur cet appareil'); return; }
  const chunks = [], name = snapName('clip'), dot = $('#recDot'); let left = 10;
  clipRec = { rec };
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const tick = setInterval(() => { left--; dot.textContent = 'Clip ' + Math.max(left, 0) + ' s'; if (left <= 0) clipStop(); }, 1000);
  rec.onstop = async () => {
    clearInterval(tick); dot.hidden = true; clipRec = null;
    const blob = new Blob(chunks, { type: 'video/webm' });
    if (!blob.size) { toast('Clip vide'); return; }
    if (desk && desk.saveClip) desk.saveClip(name, await blob.arrayBuffer()).then(() => toast('Clip enregistré dans Vidéos > Blush')).catch(e => toast('Enregistrement impossible : ' + e.message));
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.webm'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Clip téléchargé'); }
  };
  dot.textContent = 'Clip 10 s'; dot.hidden = false;
  rec.start(1000);
}
// --- avant-séance et rappel avant reprise
function preStage(html, secs, onReady) {
  return new Promise(res => {
    const ov = $('#preov'), box = ov.firstElementChild; let done = false, left = secs, tm = null;
    const end = r => { if (done) return; done = true; clearInterval(tm); P.preRes = null; ov.hidden = true; box.innerHTML = ''; res(r); };
    P.preRes = () => end('close');
    box.innerHTML = html; ov.hidden = false; $('#spin').hidden = true;
    ov.onclick = e => { const b = e.target.closest('[data-pre]'); if (b) end(b.dataset.pre); };
    if (secs) tm = setInterval(() => { left--; const c = $('#preCount'); if (c) c.textContent = left; if (left <= 0) end('timeout'); }, 1000);
    const first = box.querySelector('button'); if (first) first.focus();
    if (onReady) onReady(box, end);
  });
}
const agoTxt = ms => { const d = Math.round(ms / 864e5); return d < 60 ? Math.round(d / 7) + ' semaines' : Math.round(d / 30) + ' mois'; };
function recapStage(f, p, start) {
  const m = f.ep ? epMeta(f) : meta(f), sm = f.ep ? showMeta(f.ep.key) : null;
  let ov = (m && m.overview) || (sm && sm.overview) || '';
  if (ov.length > 340) ov = ov.slice(0, 340).replace(/\s+\S*$/, '') + '…';
  const bk = bkOf(f).filter(b => b.t <= start + 5).pop();
  const html = '<span class="tag">Tu en étais là</span><h3>' + esc(T(f) + (f.ep ? ' ' + epCode(f) : '')) + '</h3>' + (ov ? '<p>' + esc(ov) + '</p>' : '') +
    '<p class="meta2">' + esc('Dernier visionnage il y a ' + agoTxt(Date.now() - p.at) + ' · arrêt à ' + fmtTime(start) + (P.dur ? ' sur ' + fmtTime(P.dur) : '') + (bk ? ' · dernier signet à ' + fmtTime(bk.t) + (bk.note ? ' : « ' + bk.note + ' »' : '') : '')) + '</p>' +
    '<div class="acts"><button class="btn pri" data-pre="resume">' + ICON.play + '<span>Reprendre à ' + fmtTime(start) + ' (<span id="preCount">20</span>)</span></button><button class="btn sec" data-pre="back">Reculer de 2 min</button><button class="btn sec" data-pre="begin">Depuis le début</button></div>';
  return preStage(html, 20);
}
function prerollPick(f) {
  const cand = movies.filter(x => x.id !== f.id && !D.watched[x.path] && !progress[x.id] && (meta(x) || {}).trailer);
  if (!cand.length) return null;
  const g = new Set((meta(f) || {}).genres || []), same = cand.filter(x => ((meta(x) || {}).genres || []).some(y => g.has(y)));
  const pool = same.length ? same : cand;
  return pool[Math.floor(Math.random() * pool.length)];
}
async function prerollStage(f, n) {
  const m = meta(n);
  const html = '<span class="tag">Avant la séance</span><h3>' + esc(T(n)) + (Y(n) ? ' <small>(' + esc(Y(n)) + ')</small>' : '') + '</h3><div class="frame"><iframe title="Bande-annonce" allow="autoplay; encrypted-media" src="https://www.youtube-nocookie.com/embed/' + enc(m.trailer) + '?autoplay=1&controls=0&rel=0&modestbranding=1&playsinline=1&enablejsapi=1"></iframe></div>' +
    '<div class="acts"><button class="btn pri" data-pre="go">' + ICON.play + '<span>Lancer ' + esc(T(f)) + ' (<span id="preCount">60</span>)</span></button><button class="btn sec" data-pre="list">Ajouter à Ma liste</button></div>';
  let off = null;
  const r = await preStage(html, 60, (box, end) => {
    const fr = box.querySelector('iframe');
    if (fr) fr.addEventListener('load', () => { try { fr.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); } catch (e) {} });
    const h = e => { if (e.origin !== 'https://www.youtube-nocookie.com') return; try { const d = JSON.parse(e.data); if (d.event === 'onStateChange' && d.info === 0) end('timeout'); } catch (err) {} };
    window.addEventListener('message', h); off = () => window.removeEventListener('message', h);
  });
  if (off) off();
  if (r === 'list' && me) { D.list[keyOf(n)] = Date.now(); saveP('list'); toast('Ajouté à Ma liste : ' + T(n)); }
}
function snapName(tag) {
  const f = P.film, t = Math.floor(cur()), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), sec = t % 60;
  return (T(f) + (f.ep ? ' ' + epCode(f) : '') + ' ' + tag + ' ' + (h ? h + 'h' : '') + String(m).padStart(h ? 2 : 1, '0') + 'm' + String(sec).padStart(2, '0') + 's').replace(/[\\/:*?"<>|]+/g, ' ');
}
function wrapText(x, text, maxW) {
  const words = text.replace(/\s+/g, ' ').trim().split(' '), lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
  if (line) lines.push(line); return lines;
}
function snap(quote) {
  const v = P.v, f = P.film;
  if (!f || P.cast || !v.videoWidth) { toast(P.cast ? 'Capture impossible pendant la diffusion' : 'Capture indisponible pour le moment'); return; }
  let text = '';
  if (quote) {
    const t = cur() - subOff(), c = P.cues.find(x => x.s <= t && x.e >= t) || P.cues.filter(x => x.e < t && t - x.e < 5).pop();
    text = c ? c.text.replace(/\{\\[^}]*\}/g, '').replace(/<[^>]*>/g, '').replace(/\s*\n\s*/g, ' ').trim() : '';
    if (!text) { toast('Active les sous-titres et vise une réplique : aucun texte à cet instant'); return; }
  }
  const w = v.videoWidth, h = v.videoHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  try { x.filter = 'brightness(' + store.get('bright', 1) + ')'; } catch (e) {}
  x.drawImage(v, 0, 0, w, h); x.filter = 'none';
  if (quote) {
    const g = x.createLinearGradient(0, h * 0.25, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.88)');
    x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, 0, w, h); x.fillStyle = g; x.fillRect(0, 0, w, h);
    let size = Math.round(h * 0.075), lines;
    for (; size > h * 0.032; size -= 2) { x.font = '700 ' + size + 'px Sora, Inter, sans-serif'; lines = wrapText(x, '“' + text + '”', w * 0.8); if (lines.length <= 4) break; }
    const lh = size * 1.22, left = w * 0.08, base = h * 0.84 - (lines.length - 1) * lh;
    x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = size * 0.25;
    lines.forEach((l, i) => x.fillText(l, left, base + i * lh));
    x.shadowBlur = 0;
    const small = Math.round(h * 0.034); x.font = '600 ' + small + 'px Inter, sans-serif'; x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--soft').trim() || '#ffc2dc';
    x.fillText('— ' + T(f) + (f.ep ? ' · ' + epCode(f) : Y(f) ? ' (' + Y(f) + ')' : ''), left, h * 0.84 + lh * 0.75);
    x.textAlign = 'right'; x.font = '700 ' + small + 'px Sora, sans-serif'; x.fillStyle = 'rgba(255,255,255,.75)'; x.fillText('blush', w * 0.94, h * 0.94); x.textAlign = 'left';
  }
  let url; try { url = c.toDataURL('image/png'); } catch (e) { toast('Capture impossible avec cette source vidéo'); return; }
  const fl = document.createElement('div'); fl.className = 'snapflash'; P.el.appendChild(fl); setTimeout(() => fl.remove(), 400);
  const name = snapName(quote ? 'citation' : 'capture');
  if (desk && desk.saveImage) desk.saveImage(name, url).then(() => toast(quote ? 'Carte de citation enregistrée dans Images > Blush' : 'Capture enregistrée dans Images > Blush')).catch(e => toast('Enregistrement impossible : ' + e.message));
  else { const a = document.createElement('a'); a.href = url; a.download = name + '.png'; document.body.appendChild(a); a.click(); a.remove(); toast(quote ? 'Carte de citation téléchargée' : 'Capture téléchargée'); }
}

// --- floating mini player (keeps playing while you browse the library)
function miniOn() {
  if (!P.film || P.el.hidden) return;
  if (P.cast) { toast('Indisponible pendant la diffusion'); return; }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $$('.pmenu').forEach(m => { m.hidden = true; });
  P.el.classList.remove('idle'); P.el.classList.add('mini'); document.body.classList.add('miniplay');
  closeAll();
}
function miniOff(reset) {
  if (!P.el.classList.contains('mini')) return;
  P.el.classList.remove('mini'); document.body.classList.remove('miniplay');
  P.el.style.left = P.el.style.top = P.el.style.right = P.el.style.bottom = '';
  if (!reset) wake();
}
$('#pMini').onclick = miniOn;
$('#mExp').onclick = () => miniOff();
$('#mClose').onclick = () => { miniOff(true); closePlayer(); };
$('#mPlay').onclick = toggle;
let miniDrag = null;
P.el.addEventListener('pointerdown', e => {
  if (!P.el.classList.contains('mini') || e.target.closest('button')) return;
  const r = P.el.getBoundingClientRect(); miniDrag = { dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, moved: false };
  try { P.el.setPointerCapture(e.pointerId); } catch (er) {}
});
P.el.addEventListener('pointermove', e => {
  if (!miniDrag) return;
  if (!miniDrag.moved && Math.abs(e.clientX - miniDrag.x) + Math.abs(e.clientY - miniDrag.y) < 6) return;
  miniDrag.moved = true;
  const w = P.el.offsetWidth, h = P.el.offsetHeight;
  P.el.style.right = P.el.style.bottom = 'auto';
  P.el.style.left = Math.max(0, Math.min(innerWidth - w, e.clientX - miniDrag.dx)) + 'px';
  P.el.style.top = Math.max(0, Math.min(innerHeight - h, e.clientY - miniDrag.dy)) + 'px';
});
P.el.addEventListener('pointerup', () => { if (miniDrag && miniDrag.moved) P.dragEnd = Date.now(); miniDrag = null; });

// --- break with countdown
function startBreak(min) {
  if (!P.film || !min) return;
  clearInterval(P.brkT);
  if (P.cast) desk.cast('pause'); else P.v.pause();
  P.brkEnd = Date.now() + min * 60000;
  $$('.pmenu').forEach(m => { m.hidden = true; });
  $('#brkAt').textContent = 'Reprise à ' + new Date(P.brkEnd).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  $('#pBreak').hidden = false; P.el.classList.add('brk'); paintBreak(); P.brkT = setInterval(paintBreak, 500);
}
function paintBreak() {
  const left = Math.max(0, P.brkEnd - Date.now());
  $('#brkTx').textContent = fmtTime(Math.ceil(left / 1000));
  if (!left) endBreak(true);
}
function endBreak(resume) {
  clearInterval(P.brkT); const was = P.brkEnd; P.brkEnd = 0;
  const b = $('#pBreak'); if (b) b.hidden = true; P.el.classList.remove('brk');
  if (resume && was && P.film) { if (P.cast) desk.cast('play'); else P.v.play().catch(() => {}); toast('Fin de l’entracte, bon film'); }
}
$('#brkGo').onclick = () => endBreak(true);

// --- warm up the next episode / film shortly before the end
function warmStop() { if (P.warm) { try { P.warm.removeAttribute('src'); P.warm.load(); } catch (e) {} P.warm = null; } }
function preloadNext() {
  const f = P.film; if (!f || P.cast || P.pre) return;
  const d = dur(); if (!d || d < 300) return;
  const t = cur(); if (d - t > 150) return;
  const n = nextPlay(f); if (!n) return;
  P.pre = n.id;
  if (!n.probe && api && api.probe) api.probe(n.path).then(pr => { n.probe = pr; }).catch(() => {});
  if (api && api.sprite) api.sprite(n.path).catch(() => {});
  if (!(isWeb && quality())) { warmStop(); const w = document.createElement('video'); w.preload = 'auto'; w.muted = true; w.src = URLS.file(n.path); P.warm = w; }
}

// --- spoilers
function applySpoil() { document.body.classList.toggle('nospoil', !!store.get('spoil', false)); }
applySpoil();


// =====================================================================
// Calendar, badges, monthly challenge, yearly retrospective
// =====================================================================
const dayKey = ts => new Date(ts).toISOString().slice(0, 10);
const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function watchedOn() {
  const m = {};
  for (const [p, ts] of Object.entries(D.watched || {})) if (typeof ts === 'number') (m[dayKey(ts)] = m[dayKey(ts)] || []).push(p);
  return m;
}
function calHtml() {
  const st = D.stats, wk = 26, end = new Date(); end.setHours(0, 0, 0, 0);
  const dow = (end.getDay() + 6) % 7, start = new Date(end.getTime() - ((wk - 1) * 7 + dow) * 864e5), wd = watchedOn();
  let cells = '', labels = '', lastM = -1;
  for (let c = 0; c < wk; c++) {
    const d0 = new Date(start.getTime() + c * 7 * 864e5);
    labels += '<span style="grid-column:' + (c + 1) + '">' + (d0.getMonth() !== lastM ? ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'][d0.getMonth()] : '') + '</span>'; lastM = d0.getMonth();
    for (let r = 0; r < 7; r++) {
      const d = new Date(start.getTime() + (c * 7 + r) * 864e5); if (d > end) { cells += '<i class="x"></i>'; continue; }
      const k = dayKey(d.getTime() + 12 * 3600e3), n = (wd[k] || []).length, sec = Math.max((st.days || {})[k] || 0, n * 3600);
      const l = !sec ? 0 : sec < 1800 ? 1 : sec < 5400 ? 2 : sec < 10800 ? 3 : 4;
      cells += '<button class="cd" data-l="' + l + '" data-cal="' + k + '" aria-label="' + esc(d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + ' : ' + (n ? n + ' titre' + (n > 1 ? 's' : '') + ' vu' + (n > 1 ? 's' : '') : l ? 'séance' : 'rien')) + '" title="' + esc(d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + (sec ? ' : ' + Math.round(sec / 60) + ' min' : '')) + '"></button>';
    }
  }
  return '<div class="cal"><div class="calm" style="grid-template-columns:repeat(' + wk + ',var(--c))">' + labels + '</div><div class="calg" style="grid-template-columns:repeat(' + wk + ',var(--c))">' + cells + '</div></div><p class="src" id="calDay">Touche un jour pour voir ce que tu as regardé.</p>';
}
function calShow(k) {
  const l = (watchedOn()[k] || []).map(p => films.find(f => f.path === p)).filter(Boolean);
  const seen = Object.entries(D.seen || {}).filter(([, ts]) => dayKey(ts) === k).map(([p]) => films.find(f => f.path === p)).filter(f => f && !l.includes(f));
  const nm = f => f.ep ? T(f) + ' ' + epCode(f) : T(f);
  $('#calDay').innerHTML = '<b>' + esc(new Date(k + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })) + '</b> : ' + (l.length ? 'vu : ' + l.map(f => '<button class="plink" data-id="' + esc(f.id) + '">' + esc(nm(f)) + '</button>').join(', ') : 'rien de terminé') + (seen.length ? ' · ouvert : ' + seen.slice(0, 6).map(f => esc(nm(f))).join(', ') : '');
}
const BIC = {
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flame: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4v1a3 3 0 0 0 4 3M16 6h4v1a3 3 0 0 1-4 3M12 13v4M8 20h8M10 17h4"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  pen: '<path d="M4 20l1-4 11-11 3 3L8 19zM14 7l3 3"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>',
  star: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1"/>'
};
function badgeDefs() {
  const wf = movies.filter(f => D.watched[f.path]), epsSeen = shows.flatMap(s => s.eps).filter(e => D.watched[e.path]).length;
  const hours = (D.stats.time || 0) / 3600;
  const showsDone = shows.filter(s => s.eps.length >= 3 && s.eps.every(e => D.watched[e.path])).length;
  const sagasDone = sagas.filter(sg => sg.films.every(f => D.watched[f.path])).length;
  const gset = new Set(); for (const f of wf) for (const g of ((meta(f) || {}).genres || [])) gset.add(g);
  const night = Object.values(D.watched).filter(ts => typeof ts === 'number' && new Date(ts).getHours() < 5).length;
  const ds = Object.entries(D.stats.days || {}).filter(([, v]) => v >= 600).map(([d]) => d).sort(); let best = 0, run = 0, prev = 0;
  for (const d of ds) { const t = new Date(d).getTime(); run = prev && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
  const ratings = Object.keys(D.ratings || {}).length;
  const L = (id, ic, title, desc, cur, goal) => ({ id, ic, title, desc, cur, goal });
  return [
    L('f1', 'film', 'Première séance', 'Terminer un film', wf.length, 1),
    L('f10', 'film', 'Cinéphile', 'Terminer 10 films', wf.length, 10),
    L('f50', 'trophy', 'Grand écran', 'Terminer 50 films', wf.length, 50),
    L('f100', 'trophy', 'Légende du canapé', 'Terminer 100 films', wf.length, 100),
    L('h24', 'clock', 'Marathonien', 'Regarder 24 h dans Blush', hours, 24),
    L('h100', 'clock', 'Accro', 'Regarder 100 h dans Blush', hours, 100),
    L('serie', 'layers', 'Série bouclée', 'Voir tous les épisodes d’une série', showsDone, 1),
    L('saga', 'layers', 'Saga complète', 'Voir tous les films d’une saga', sagasDone, 1),
    L('genres', 'compass', 'Curieux', 'Voir des films de 8 genres différents', gset.size, 8),
    L('night', 'moon', 'Oiseau de nuit', 'Terminer 3 films après minuit', night, 3),
    L('streak', 'flame', 'Régulier', 'Regarder 7 jours de suite', best, 7),
    L('critic', 'pen', 'Critique', 'Noter 10 films ou séries', ratings, 10),
    L('tags', 'tag', 'Organisé', 'Poser des tags sur 5 titres', Object.keys(D.tags || {}).length, 5),
    L('eps50', 'star', 'Binge-watcher', 'Terminer 50 épisodes', epsSeen, 50)
  ];
}
function checkBadges(silent) {
  if (!me || !loaded || !D.badges || (!movies.length && !shows.length)) return;
  const first = !D.badges._init; let ch = false;
  for (const b of badgeDefs()) if (b.cur >= b.goal && !D.badges[b.id]) { D.badges[b.id] = Date.now(); ch = true; if (!first && !silent) toast('Badge débloqué : ' + b.title); }
  if (first) { D.badges._init = 1; ch = true; }
  if (ch) saveP('badges');
}
function badgesHtml() {
  const defs = badgeDefs();
  return '<div class="badges">' + defs.map(b => { const ok = b.cur >= b.goal || !!D.badges[b.id], pc = Math.min(100, b.cur / b.goal * 100), fmt = v => Math.floor(v * 10) / 10; return '<div class="bdg' + (ok ? ' on' : '') + '" title="' + esc(b.desc) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + BIC[b.ic] + '</svg><b>' + esc(b.title) + '</b><span>' + esc(b.desc) + '</span><i><u style="width:' + pc + '%"></u></i><small>' + (ok ? 'Débloqué' + (D.badges[b.id] > 1e12 ? ' le ' + new Date(D.badges[b.id]).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '') : String(fmt(b.cur)).replace('.', ',') + ' / ' + b.goal) + '</small></div>'; }).join('') + '</div>';
}
function challengeHtml() {
  const now = new Date(), mk = now.toISOString().slice(0, 7), goal = 4;
  const n = movies.filter(f => D.watched[f.path] && dayKey(D.watched[f.path]).slice(0, 7) === mk).length;
  return '<div class="chal"><div><h2 class="sh" style="margin:0">Défi de ' + MONTHS_FR[now.getMonth()] + '</h2><p class="src" style="margin:4px 0 0">Terminer ' + goal + ' films ce mois-ci</p></div><div class="chbar"><i style="width:' + Math.min(100, n / goal * 100) + '%"></i></div><b>' + Math.min(n, goal) + ' / ' + goal + (n >= goal ? ' · réussi' : '') + '</b></div>';
}
$('#rows').addEventListener('click', e => { const c = e.target.closest('[data-cal]'); if (c) calShow(c.dataset.cal); });

// --- retrospective, shown as a short story
const WR = { y: 0, i: 0, slides: [], t: 0 };
function wrapData(y) {
  const items = []; for (const [p, ts] of Object.entries(D.watched || {})) if (typeof ts === 'number' && new Date(ts).getFullYear() === y) { const f = films.find(x => x.path === p); if (f) items.push({ f, ts }); }
  const fl = items.filter(x => !x.f.ep), ep = items.filter(x => x.f.ep);
  const mins = items.reduce((s, x) => s + (runtimeOf(x.f) || (x.f.ep ? 42 : 100)), 0);
  const tracked = Object.entries(D.stats.months || {}).filter(([m]) => m.startsWith(String(y))).reduce((s, [, v]) => s + v, 0) / 60;
  const gc = {}; for (const x of fl) for (const g of ((meta(x.f) || {}).genres || [])) gc[g] = (gc[g] || 0) + 1;
  const genres = Object.entries(gc).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const fav = fl.slice().sort((a, b) => ((D.ratings['f:' + b.f.path] || 0) * 10 + ((D.stats.plays || {})[b.f.path] || 0)) - ((D.ratings['f:' + a.f.path] || 0) * 10 + ((D.stats.plays || {})[a.f.path] || 0)))[0];
  const mc = Array(12).fill(0); for (const x of items) mc[new Date(x.ts).getMonth()]++;
  const bm = mc.indexOf(Math.max(...mc)), dc = {}; for (const x of items) { const k = dayKey(x.ts); dc[k] = (dc[k] || 0) + 1; }
  const bd = Object.entries(dc).sort((a, b) => b[1] - a[1])[0];
  const hrs = D.stats.hours || {}, hk = Object.keys(hrs).sort((a, b) => hrs[b] - hrs[a])[0];
  const badgesY = Object.entries(D.badges || {}).filter(([k, ts]) => k !== '_init' && ts > 1e12 && new Date(ts).getFullYear() === y).length;
  return { y, n: items.length, films: fl.length, eps: ep.length, hours: Math.max(mins, tracked) / 60, genres, fav, bm: mc[bm] ? MONTHS_FR[bm] : '', bmN: mc[bm], bd, hk: hk != null ? Number(hk) : null, badgesY };
}
function wrapSlides(d) {
  const big = (v, u) => '<p class="wbig"><span data-count="' + v + '">0</span>' + (u ? '<small>' + esc(u) + '</small>' : '') + '</p>';
  if (!d.n) return ['<p class="wk">' + d.y + '</p><h2>Pas encore assez de séances</h2><p class="wt">Termine quelques films et reviens voir ton année.</p>'];
  const s = [];
  s.push('<p class="wk">Ton année Blush</p><h2 class="wbigy">' + d.y + '</h2><p class="wt">' + esc((me && me.name) || '') + ', voici ce que tu as regardé.</p>');
  s.push('<p class="wk">Tu as passé</p>' + big(Math.round(d.hours), 'heures devant ton écran') + '<p class="wt">' + d.films + ' film' + (d.films > 1 ? 's' : '') + (d.eps ? ' et ' + d.eps + ' épisode' + (d.eps > 1 ? 's' : '') : '') + ' terminé' + (d.n > 1 ? 's' : '') + '.</p>');
  if (d.genres.length) s.push('<p class="wk">Tes genres</p><h2>' + esc(d.genres[0][0]) + ' en tête</h2><div class="wgen">' + d.genres.map(([g, n]) => '<div><span>' + esc(g) + '</span><i style="width:' + (n / d.genres[0][1] * 100) + '%"></i><b>' + n + '</b></div>').join('') + '</div>');
  if (d.fav) { const im = cardImg(d.fav.f); s.push('<p class="wk">Ton film de l’année</p>' + (im ? '<img class="wposter" alt="" src="' + esc(im) + '">' : '') + '<h2>' + esc(T(d.fav.f)) + '</h2>' + (D.ratings['f:' + d.fav.f.path] ? '<p class="wt">Tu lui as mis ' + D.ratings['f:' + d.fav.f.path] + ' / 5.</p>' : '')); }
  s.push('<p class="wk">Ton rythme</p><h2>' + (d.bm ? 'Un gros ' + esc(d.bm) + ' : ' + d.bmN + ' titre' + (d.bmN > 1 ? 's' : '') : 'Régulier') + '</h2>' + (d.bd && d.bd[1] > 1 ? '<p class="wt">Ta plus grosse journée : ' + d.bd[1] + ' titres le ' + esc(new Date(d.bd[0] + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })) + '.</p>' : '') + (d.hk != null ? '<p class="wt">Tu lances le plus souvent ton film vers ' + d.hk + ' h.</p>' : ''));
  if (d.badgesY) s.push('<p class="wk">Tes trophées</p>' + big(d.badgesY, 'badge' + (d.badgesY > 1 ? 's' : '') + ' débloqué' + (d.badgesY > 1 ? 's' : '')));
  s.push('<p class="wk">Merci</p><h2>À l’année prochaine</h2><p class="wt">Bon visionnage.</p><div class="acts" style="justify-content:center"><button class="btn pri" data-close>Fermer</button></div>');
  return s;
}
function wrapShow(i) {
  WR.i = Math.max(0, Math.min(WR.slides.length - 1, i));
  const el = $('#wSlide'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; el.className = 'wslide w' + (WR.i % 5); el.innerHTML = WR.slides[WR.i];
  $('#wBars').innerHTML = WR.slides.map((_, k) => '<i class="' + (k < WR.i ? 'done' : k === WR.i ? 'on' : '') + '"></i>').join('');
  el.querySelectorAll('[data-count]').forEach(c => { const to = Number(c.dataset.count), t0 = performance.now(); const f = t => { const p = Math.min(1, (t - t0) / 1000); c.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  clearTimeout(WR.t); if (WR.i < WR.slides.length - 1) WR.t = setTimeout(() => wrapShow(WR.i + 1), 7000);
}
function openWrap(y) { closeAll(); WR.y = y; WR.slides = wrapSlides(wrapData(y)); $('#wrap').classList.add('on'); wrapShow(0); }
$('#wPrev').onclick = () => wrapShow(WR.i - 1);
$('#wNext').onclick = () => wrapShow(WR.i + 1);
document.addEventListener('keydown', e => { if (!$('#wrap').classList.contains('on')) return; if (e.key === 'ArrowRight') wrapShow(WR.i + 1); else if (e.key === 'ArrowLeft') wrapShow(WR.i - 1); });
new MutationObserver(() => { if (!$('#wrap').classList.contains('on')) clearTimeout(WR.t); }).observe($('#wrap'), { attributes: true, attributeFilter: ['class'] });
function wrapPromo() {
  const now = new Date(), y = now.getMonth() === 11 ? now.getFullYear() : now.getMonth() === 0 ? now.getFullYear() - 1 : 0; if (!y) return '';
  return wrapData(y).n ? '<section class="row"><div class="rh"><button class="btn pri" data-wrap="' + y + '">Ta rétrospective ' + y + ' est prête</button></div></section>' : '';
}


// =====================================================================
// Library care (desktop), film requests, subtitle search
// =====================================================================
const rel = (f, d) => f.path.slice(d.length).replace(/^[\\/]+/, '');
const nameOf = f => f.ep ? T(f) + ' ' + epCode(f) : T(f);
function careHtml(disks) {
  const gb = n => fmtSize(n), total = films.reduce((s, f) => s + (f.size || 0), 0);
  const seen = new Set(), dk = disks.filter(d => d.total && !seen.has(d.total + ':' + d.free) && seen.add(d.total + ':' + d.free));
  const gauges = dk.map(d => {
    const mine = films.filter(f => f.path.toLowerCase().startsWith(d.dir.toLowerCase())).reduce((s, f) => s + (f.size || 0), 0), other = Math.max(0, d.total - d.free - mine);
    return '<div class="gauge"><div class="gbar"><i style="width:' + (mine / d.total * 100) + '%"></i><u style="width:' + (other / d.total * 100) + '%"></u></div><p class="gtx"><b>' + gb(d.free) + '</b> libres sur ' + gb(d.total) + ' · films : ' + gb(mine) + ' <span>(' + esc(d.dir) + ')</span></p></div>';
  }).join('') || '<p class="meta">Espace disque indisponible.</p>';
  const big = films.slice().sort((a, b) => b.size - a.size).slice(0, 8);
  const rev = f => '<button class="btn sec sm" data-carerev="' + esc(f.path) + '">Afficher</button>';
  const folders = {};
  for (const f of films) { const d = dirs.find(x => f.path.toLowerCase().startsWith(x.toLowerCase())) || ''; const parts = rel(f, d).split(/[\\/]/); const k = parts.length > 1 ? parts[0] : '(à la racine)'; const o = folders[k] || (folders[k] = { n: 0, size: 0 }); o.n++; o.size += f.size || 0; }
  const fl = Object.entries(folders).sort((a, b) => b[1].size - a[1].size).slice(0, 8), fmax = fl.length ? fl[0][1].size : 1;
  // duplicates
  const dupM = movies.filter(m => m.versions), eg = {};
  for (const f of films) if (f.ep) (eg[f.ep.key + '|' + f.ep.s + '|' + f.ep.e] = eg[f.ep.key + '|' + f.ep.s + '|' + f.ep.e] || []).push(f);
  const dupE = Object.values(eg).filter(l => l.length > 1);
  const ver = f => '<li><span>' + esc([f.probe && f.probe.height ? f.probe.height + 'p' : '', f.name.split('.').pop().toUpperCase(), gb(f.size)].filter(Boolean).join(' · ')) + '</span>' + rev(f) + '</li>';
  const saving = dupM.reduce((s, m) => s + m.versions.reduce((a, v) => a + v.size, 0) - Math.max(...m.versions.map(v => v.size)), 0) + dupE.reduce((s, l) => s + l.reduce((a, v) => a + v.size, 0) - Math.max(...l.map(v => v.size)), 0);
  // health
  const mv = movies, noMeta = mv.filter(f => !meta(f)), noPoster = mv.filter(f => !f.poster && !(meta(f) || {}).poster), noSubs = mv.filter(f => f.probe && !(f.extSubs || []).length && !((f.probe.subs || []).length)), conv = films.filter(f => f.probe && !f.probe.direct), unprobed = films.filter(f => !f.probe);
  const bad = new Set([...noMeta, ...noPoster, ...unprobed.filter(f => !f.ep)].map(f => f.path)), score = mv.length ? Math.round((mv.length - [...bad].filter(p => mv.some(m => m.path === p)).length) / mv.length * 100) : 100;
  const det = (title, list, hint) => list.length ? '<details><summary>' + title + ' <b>' + list.length + '</b></summary>' + (hint ? '<p class="meta">' + hint + '</p>' : '') + '<ul class="carelist">' + list.slice(0, 30).map(f => '<li><button class="plink" data-careopen="' + esc(f.id) + '">' + esc(nameOf(f)) + '</button>' + rev(f) + '</li>').join('') + (list.length > 30 ? '<li class="meta">… et ' + (list.length - 30) + ' autres</li>' : '') + '</ul></details>' : '<p class="carok">' + title + ' : rien à signaler</p>';
  return '<h4>Espace disque</h4>' + gauges + '<p class="meta">' + films.length + ' fichiers, ' + gb(total) + ' au total.</p>' +
    '<h4>Les plus gros fichiers</h4><ul class="carelist">' + big.map(f => '<li><button class="plink" data-careopen="' + esc(f.id) + '">' + esc(nameOf(f)) + '</button><span>' + gb(f.size) + '</span>' + rev(f) + '</li>').join('') + '</ul>' +
    '<h4>Par dossier</h4>' + fl.map(([k, o]) => '<div class="foldrow"><span>' + esc(k) + ' <em>' + o.n + '</em></span><div><i style="width:' + (o.size / fmax * 100) + '%"></i></div><b>' + gb(o.size) + '</b></div>').join('') +
    '<h4>Doublons et versions</h4>' + ((dupM.length || dupE.length) ? '<p class="meta">Garder la meilleure version libérerait environ <b>' + gb(saving) + '</b>. Blush ne supprime jamais rien : tu choisis dans le dossier.</p>' + dupM.map(m => '<div class="dupg"><b>' + esc(T(m)) + '</b><ul class="carelist">' + m.versions.map(ver).join('') + '</ul></div>').join('') + dupE.map(l => '<div class="dupg"><b>' + esc(nameOf(l[0])) + '</b><ul class="carelist">' + l.map(ver).join('') + '</ul></div>').join('') : '<p class="carok">Aucun doublon détecté</p>') +
    '<h4>Santé de la bibliothèque</h4><div class="scorerow"><p class="score">' + score + ' %</p><p class="meta">des films sont complets (fiche, affiche, analyse).</p></div>' +
    libTools() + det('Sans fiche TMDB', noMeta, 'Ouvre le film puis « Corriger le film » pour choisir la bonne fiche.') + det('Sans affiche', noPoster) + det('Sans sous-titres', noSubs, 'Ni fichier .srt à côté, ni piste intégrée.') + det('Lecture avec conversion', conv, 'Audio (AC3, DTS…) ou vidéo convertis à la volée : ça marche, mais consomme du processeur.') + det('Pas encore analysés', unprobed);
}
async function openCare() {
  closeAll(); $('#care').classList.add('on'); $('#careBody').innerHTML = '<p class="meta">Analyse…</p>';
  let disks = []; try { disks = await desk.diskInfo(); } catch (e) {}
  $('#careBody').innerHTML = careHtml(disks);
  desk.renameLast().then(l => { const b = $('[data-lib="undoren"]'); if (b && l) { b.hidden = false; b.textContent = 'Annuler le dernier rangement ou renommage (' + l.n + ' fichier' + (l.n > 1 ? 's' : '') + ')'; } }).catch(() => {});
}
$('#careOpen').onclick = () => { if (desk) openCare(); };
$('#care').addEventListener('click', e => {
  const lib = e.target.closest('[data-lib]'); if (lib) { libAction(lib); return; }
  const rv = e.target.closest('[data-carerev]'); if (rv) { desk.reveal(rv.dataset.carerev); return; }
  const op = e.target.closest('[data-careopen]'); if (op) { const f = films.find(x => x.id === op.dataset.careopen); if (f) { closeAll(); if (f.ep) openShow(f.ep.key); else openDetail(f); } }
});

// --- film requests
const RQ = { list: [], admin: false, found: [] };
const RQ_ST = { pending: 'En attente', added: 'Ajouté', declined: 'Refusé' };
async function loadRequests() {
  if (!me || !api.requestList) return;
  try { const r = await api.requestList(me.id, token); RQ.list = r.list; RQ.admin = r.admin; if ($('#reqs').classList.contains('on')) paintRequests(); } catch (e) {}
}
async function ackRequests() {
  if (!me || !api.requestAck || !loaded) return;
  try { const l = await api.requestAck(me.id, token); if (l && l.length) toast(l.length === 1 ? 'Ta demande est arrivée : ' + l[0].title : l.length + ' de tes demandes sont arrivées'); } catch (e) {}
}
function paintRequests() {
  const tm = ts => new Date(ts).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  $('#rqList').innerHTML = RQ.list.length ? RQ.list.map(r => '<div class="rqrow ' + r.status + '">' + (r.poster ? '<img alt="" src="' + esc(r.poster) + '">' : '<div class="ph"></div>') + '<div class="rqi"><b>' + esc(r.title) + (r.year ? ' (' + esc(r.year) + ')' : '') + '</b><span>' + esc(r.name) + ' · ' + tm(r.at) + '</span></div><span class="rqst">' + RQ_ST[r.status] + '</span><div class="rqact">' +
    (r.status === 'added' && r.filmId && films.some(f => f.id === r.filmId) ? '<button class="btn sec sm" data-rqopen="' + esc(r.filmId) + '">Ouvrir</button>' : '') +
    (RQ.admin && r.status === 'pending' ? '<button class="btn sec sm" data-rqset="added" data-rid="' + r.id + '">Ajouté</button><button class="btn sec sm" data-rqset="declined" data-rid="' + r.id + '">Refuser</button>' : '') +
    (RQ.admin && r.status !== 'pending' ? '<button class="btn sec sm" data-rqset="pending" data-rid="' + r.id + '">Rouvrir</button>' : '') +
    (r.mine || RQ.admin ? '<button class="btn sec sm" data-rqdel data-rid="' + r.id + '">Retirer</button>' : '') + '</div></div>').join('') : '<p class="meta">Aucune demande pour l’instant.</p>';
}
function paintFound() {
  const have = new Set(Object.values(metas).filter(m => m && !m.episode && m.tmdbId).map(m => m.tmdbId)), pend = new Set(RQ.list.filter(r => r.status === 'pending').map(r => r.tmdbId));
  $('#rqRes').innerHTML = RQ.found.length ? RQ.found.map((r, i) => { const tag = have.has(r.id) ? 'déjà dans Blush' : pend.has(r.id) ? 'déjà demandé' : ''; return '<button data-rqadd="' + i + '"' + (tag ? ' disabled style="opacity:.5"' : '') + '>' + (r.poster ? '<img alt="" src="' + esc(r.poster) + '">' : '<div class="ph"></div>') + '<p>' + esc(r.title) + (r.year ? ' (' + esc(r.year) + ')' : '') + (tag ? '<br><em>' + tag + '</em>' : '') + '</p></button>'; }).join('') : '<p class="meta">Aucun résultat.</p>';
}
async function rqSearch() {
  const q = $('#rqQ').value.trim(); if (q.length < 2) return;
  $('#rqRes').innerHTML = '<p class="meta">Recherche…</p>';
  try { RQ.found = await api.tmdbSearch(q); } catch (e) { $('#rqRes').innerHTML = '<p class="meta">Recherche impossible (connexion ou clé TMDB).</p>'; return; }
  paintFound();
}
async function openRequests(q) {
  closeAll(); $('#reqs').classList.add('on'); $('#rqRes').innerHTML = ''; RQ.found = []; $('#rqQ').value = q || '';
  await loadRequests(); paintRequests(); if (q) rqSearch();
}
$('#reqOpen').onclick = () => openRequests();
$('#rqGo').onclick = rqSearch;
$('#rqQ').addEventListener('keydown', e => { if (e.key === 'Enter') rqSearch(); });
$('#reqs').addEventListener('click', async e => {
  const add = e.target.closest('[data-rqadd]'), st = e.target.closest('[data-rqset]'), del = e.target.closest('[data-rqdel]'), op = e.target.closest('[data-rqopen]');
  try {
    if (add && !add.disabled) { const it = RQ.found[Number(add.dataset.rqadd)]; const r = await api.requestAdd(me.id, token, { tmdbId: it.id, title: it.title, year: it.year, poster: it.poster }); toast(r.have ? 'Déjà dans la bibliothèque' : r.dup ? 'Déjà demandé' : 'Demande envoyée'); await loadRequests(); paintRequests(); paintFound(); }
    else if (st) { await api.requestSet(me.id, token, st.dataset.rid, st.dataset.rqset); await loadRequests(); paintRequests(); }
    else if (del) { await api.requestDelete(me.id, token, del.dataset.rid); await loadRequests(); paintRequests(); paintFound(); }
    else if (op) { const f = films.find(x => x.id === op.dataset.rqopen); if (f) { closeAll(); openDetail(f); } }
  } catch (err) { toast(err.message || 'Action impossible'); }
});
if (desk) {
  desk.on('requests-changed', () => { loadRequests(); ackRequests(); });
  desk.on('open-requests', () => openRequests());
  desk.on('open-tfilm', id => { closeAll(); openTfilm(id); });
  desk.on('open-film', id => { const f = films.find(x => x.id === id); if (f) { closeAll(); if (f.ep) openShow(f.ep.key); else openDetail(f); } });
}

// --- subtitle search
let subSeq = 0;
async function subSearchRun(q) {
  const seq = ++subSeq; let l;
  try { l = await api.subSearch(q); } catch (e) { return; }
  if (seq !== subSeq || query !== q) return;
  const box = $('#subHits'); if (!box) return;
  const vis = f => f.ep ? !!showOf(f.ep.key) : movies.includes(f.rep || f), nq = noAcc(q).trim();
  const rows = l.map(h => ({ h, f: films.find(x => x.id === h.id) })).filter(x => x.f && vis(x.f));
  if (!rows.length) return;
  box.innerHTML = '<h2 class="sh" style="margin:26px max(3vw,20px) 10px">Dans les sous-titres</h2><div class="subhits">' + rows.map(({ h, f }) => {
    const i = noAcc(h.text).indexOf(nq), tx = i < 0 ? esc(h.text) : esc(h.text.slice(0, i)) + '<mark>' + esc(h.text.slice(i, i + nq.length)) + '</mark>' + esc(h.text.slice(i + nq.length));
    return '<button data-bkopen="' + esc(f.id) + '" data-t="' + h.t.toFixed(1) + '"><b>' + esc(nameOf(f)) + '</b><i>' + fmtTime(h.t) + '</i><span>« ' + tx + ' »</span></button>';
  }).join('') + '</div>';
}
$('#rows').addEventListener('click', e => { if (e.target.closest('[data-rqfrom]')) openRequests(query); });


// =====================================================================
// Admin: guest links, activity journal, remote usage
// =====================================================================
const ADM = { qr: '' };
const JK = { login: 's’est connecté', loginfail: 'mot de passe incorrect', play: 'a lancé', profile: 'a modifié son profil', profilenew: 'nouveau profil', guest: 'a ouvert un lien invité', guestnew: 'lien invité créé', guestdel: 'lien invité révoqué' };
const VIA = { app: 'App', lan: 'Wi-Fi', remote: 'Distant' };
const left = exp => { const m = Math.max(0, Math.round((exp - Date.now()) / 60000)); return m >= 120 ? Math.round(m / 60) + ' h' : m + ' min'; };
function paintGuests(list) {
  $('#gList').innerHTML = list.length ? list.map(g => '<div class="gst"><div><b>' + esc(g.name) + '</b><span>expire dans ' + left(g.exp) + '</span></div>' + (g.url ? '<code>' + esc(g.url) + '</code><div class="rqact"><button class="btn sec sm" data-gcopy="' + esc(g.url) + '">Copier</button><button class="btn sec sm" data-gqr="' + esc(g.url) + '">QR code</button><button class="btn sec sm" data-grev="' + esc(g.code) + '">Révoquer</button></div>' : '<p class="meta">Active le partage Wi-Fi ou l’accès à distance pour obtenir une adresse.</p>') + '</div>').join('') + (ADM.qr ? '<div class="qr" id="gQr">' + ADM.qr + '</div>' : '') : '<p class="meta">Aucun lien actif.</p>';
}
function paintRemStats(r) {
  const mx = Math.max(1, ...r.days.map(d => d.mb));
  $('#remStats').innerHTML = '<div class="kpis"><div><b>' + r.logins + '</b><span>connexions</span></div><div><b>' + r.plays + '</b><span>lectures</span></div><div><b>' + (r.totalMb >= 1024 ? (r.totalMb / 1024).toFixed(1).replace('.', ',') + ' Go' : r.totalMb + ' Mo') + '</b><span>envoyés</span></div><div><b>' + (r.countries.map(c => c[0]).join(' ') || '–') + '</b><span>pays</span></div></div>' +
    '<div class="mbars" role="img" aria-label="Données envoyées par jour sur 14 jours">' + r.days.map(d => '<i title="' + esc(d.d + ' : ' + d.mb + ' Mo, ' + d.visitors + ' visiteur(s)') + '" style="height:' + Math.max(3, d.mb / mx * 100) + '%"></i>').join('') + '</div><p class="meta">14 derniers jours, en Mo envoyés. Visiteurs distincts par jour : ' + r.days.map(d => d.visitors).join(' · ') + '</p>' +
    (r.last.length ? '<ul class="carelist">' + r.last.map(e => '<li><span>' + esc(new Date(e.t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</span><span style="flex:1;color:var(--ink)">' + esc(e.name) + '</span><span>' + esc(e.cc || '?') + '</span></li>').join('') + '</ul>' : '<p class="meta">Aucune connexion à distance enregistrée.</p>');
}
function paintJournal(list) {
  $('#jList').innerHTML = list.length ? '<ul class="jlist">' + list.slice(0, 120).map(e => '<li class="' + (e.k === 'loginfail' ? 'bad' : '') + '"><time>' + esc(new Date(e.t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + '</time><span><b>' + esc(e.name || '–') + '</b> ' + esc(JK[e.k] || e.k) + (e.d && e.k === 'play' ? ' « ' + esc(e.d) + ' »' : e.d && e.k === 'loginfail' ? ' (' + esc(e.d) + ')' : '') + '</span><em>' + esc(VIA[e.via] || e.via) + (e.via !== 'app' && e.ip ? ' · ' + esc(e.ip) : '') + (e.cc ? ' · ' + esc(e.cc) : '') + '</em></li>').join('') + '</ul>' : '<p class="meta">Rien pour l’instant.</p>';
}
async function openAdmin() {
  if (!token) { toast('Mets d’abord un mot de passe sur ton profil admin'); return; }
  closeAll(); $('#admin').classList.add('on'); ADM.qr = '';
  const run = async (fn, ok, box) => { try { ok(await fn(token)); } catch (e) { $(box).innerHTML = '<p class="meta">' + esc(cleanErr(e)) + '</p>'; } };
  await Promise.all([run(desk.guestList, paintGuests, '#gList'), run(desk.remoteStats, paintRemStats, '#remStats'), run(desk.journal, paintJournal, '#jList')]);
}
$('#adminOpen').onclick = () => { if (desk) openAdmin(); };
$('#gNew').onclick = async () => {
  try { const r = await desk.guestCreate(token, Number($('#gHours').value), 'Invité'); ADM.qr = ''; if (r.url) { try { const qr = window.qrcode(0, 'M'); qr.addData(r.url); qr.make(); ADM.qr = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) {} } paintGuests(await desk.guestList(token)); toast(r.url ? 'Lien créé' : 'Lien créé, mais aucune adresse : active le partage'); } catch (e) { toast(cleanErr(e)); }
};
$('#admin').addEventListener('click', async e => {
  const cp = e.target.closest('[data-gcopy]'), qr = e.target.closest('[data-gqr]'), rv = e.target.closest('[data-grev]');
  try {
    if (cp) { await navigator.clipboard.writeText(cp.dataset.gcopy); toast('Lien copié'); }
    else if (qr) { const q = window.qrcode(0, 'M'); q.addData(qr.dataset.gqr); q.make(); ADM.qr = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); paintGuests(await desk.guestList(token)); }
    else if (rv) { await desk.guestRevoke(token, rv.dataset.grev); ADM.qr = ''; paintGuests(await desk.guestList(token)); toast('Lien révoqué'); }
  } catch (err) { toast(cleanErr(err)); }
});


// =====================================================================
// Gamepad (Xbox and other standard controllers)
// =====================================================================
const GP = { prev: {}, rep: {}, raf: 0 };
const GP_DIR = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' };
function gpKey(k) { document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }
function gpPress(k) {
  document.body.classList.add('gp');
  const ovOn = $$('.ov').some(o => o.classList.contains('on')), menu = $$('.pmenu').some(m => !m.hidden);
  const inPlayer = !P.el.hidden && !P.el.classList.contains('mini') && !ovOn;
  if (inPlayer && !menu) {
    wake();
    const m = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight', a: ' ', b: 'Escape', y: 's', x: 'n', lb: 'ArrowLeft', rb: 'ArrowRight', start: 'f', back: '?' }[k];
    if (m) gpKey(m);
    return;
  }
  if (inPlayer && menu) wake();
  if (GP_DIR[k]) { moveFocus(GP_DIR[k]); return; }
  if (k === 'a') { const a = document.activeElement; if (a && a !== document.body) a.click(); else moveFocus('ArrowDown'); return; }
  if (k === 'b') { if (menu) $$('.pmenu').forEach(m => { m.hidden = true; }); else gpKey('Escape'); return; }
  if (inPlayer) return;
  if (k === 'y') { $('#pickBtn').click(); return; }
  if (k === 'x') { openSettings(); return; }
  if (k === 'start') { closeAll(); setView('home'); return; }
  if (k === 'lb' || k === 'rb') {
    const tabs = $$('#tabs [data-view]'), i = tabs.findIndex(b => b.hasAttribute('aria-current')), n = tabs[(i + (k === 'rb' ? 1 : tabs.length - 1)) % tabs.length];
    if (n && !ovOn) { $('#q').value = ''; query = ''; setView(n.dataset.view); }
  }
}
function gpPoll(ts) {
  const pads = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(Boolean);
  if (!pads.length) { GP.raf = 0; return; }
  const g = pads[0], b = i => !!(g.buttons[i] && g.buttons[i].pressed), ax = g.axes || [];
  const st = { u: b(12) || ax[1] < -0.6, d: b(13) || ax[1] > 0.6, l: b(14) || ax[0] < -0.6, r: b(15) || ax[0] > 0.6, a: b(0), b: b(1), x: b(2), y: b(3), lb: b(4), rb: b(5), back: b(8), start: b(9) };
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') && !['range', 'checkbox'].includes(document.activeElement.type);
  for (const k of Object.keys(st)) {
    const on = st[k], was = GP.prev[k];
    if (on && !was) { if (!typing || k === 'b') gpPress(k); GP.rep[k] = ts + 450; }
    else if (on && was && GP_DIR[k] && ts >= GP.rep[k]) { if (!typing) gpPress(k); GP.rep[k] = ts + 110; }
    GP.prev[k] = on;
  }
  GP.raf = requestAnimationFrame(gpPoll);
}
window.addEventListener('gamepadconnected', () => { toast('Manette connectée : A valider, B retour, Y « que regarder »'); if (!GP.raf) GP.raf = requestAnimationFrame(gpPoll); });
document.addEventListener('mousemove', () => document.body.classList.remove('gp'));

// =====================================================================
// Global events
// =====================================================================
document.addEventListener('click', async e => {
  const tab = e.target.closest('[data-view]');
  if (tab) { $('#q').value = ''; query = ''; setView(tab.dataset.view); return; }
  const go = e.target.closest('[data-goto]');
  if (go) { setView(go.dataset.goto); return; }
  const sgc = e.target.closest('[data-saga]');
  if (sgc) { if (view !== 'saga') sagaBack = view; closeAll(); setView('saga', sgc.dataset.saga); return; }
  const pe = e.target.closest('[data-person]');
  if (pe) { closeAll(); setView('person', pe.dataset.person); return; }
  const pv = e.target.closest('[data-priv]');
  if (pv && me) {
    const k = pv.dataset.priv, on = pv.getAttribute('aria-pressed') !== 'true';
    const isShow = k.startsWith('s:');
    const one = isShow ? null : films.find(x => x.path === k.slice(2));
    const grp = isShow ? films.filter(x => x.ep && x.ep.key === k.slice(2)) : films.filter(x => x === one || (one && !x.ep && one.gk && x.gk === one.gk));
    api.privSet(me.id, token, k, on, isShow ? [] : grp.map(x => x.path)).then(() => {
      grp.forEach(x => { if (on) x.priv = true; else delete x.priv; });
      pv.classList.toggle('on', on); pv.setAttribute('aria-pressed', String(on));
      pv.title = on ? 'Privé : visible seulement par ton profil' : 'Rendre privé (visible seulement par ton profil)';
      toast(on ? (me.locked ? 'Privé : visible seulement par ton profil' : 'Privé. Mets un mot de passe sur ton profil, sinon n’importe qui peut l’ouvrir.') : 'De nouveau visible par tout le monde');
      scheduleRender();
    }).catch(err => toast(/autre profil/.test(err.message) ? 'Ce titre est privé pour un autre profil' : 'Impossible de changer la visibilité'));
    return;
  }
  const ml = e.target.closest('[data-mylist]');
  if (ml) {
    const k = ml.dataset.mylist;
    if (D.list[k]) { delete D.list[k]; toast('Retiré de Ma liste'); } else { D.list[k] = Date.now(); toast('Ajouté à Ma liste'); }
    saveP('list'); ml.innerHTML = D.list[k] ? ICON.check : ICON.plus; scheduleRender(); return;
  }
  const wb = e.target.closest('[data-wrap]'); if (wb) { openWrap(Number(wb.dataset.wrap)); return; }
  const tq = e.target.closest('[data-tagq]');
  if (tq) { const t = tq.dataset.tagq; closeAll(); $('#q').value = t; query = t; setView('home'); render(); return; }
  const td = e.target.closest('[data-tagdel]');
  if (td) { const k = td.dataset.k; D.tags[k] = (D.tags[k] || []).filter(x => x !== td.dataset.tagdel); if (!D.tags[k].length) delete D.tags[k]; saveP('tags'); const b = td.closest('[data-pblock]'); if (b) b.outerHTML = privBlock(k); return; }
  const sn = e.target.closest('[data-seen]');
  if (sn) {
    const sh = showOf(sn.dataset.skey), cs = Number(sn.dataset.s); if (!sh) return;
    const list = sn.dataset.seen === 'season' ? sh.eps.filter(x => x.ep.s === cs) : sh.eps, done = list.every(x => D.watched[x.path]), now = Date.now();
    list.forEach((x, i) => { if (done) delete D.watched[x.path]; else { D.watched[x.path] = now - (list.length - i); delete progress[x.id]; } });
    saveP('watched'); saveP('progress'); scheduleRender(); checkBadges();
    const st = $('#sheet').scrollTop; openShow(sn.dataset.skey, cs); $('#sheet').scrollTop = st;
    toast(done ? 'Marqué comme non vu' : (sn.dataset.seen === 'season' ? 'Saison ' + cs + ' marquée comme vue' : 'Série marquée comme vue')); return;
  }
  const sf = e.target.closest('[data-sessform]');
  if (sf) { const f = $('#sessForm'); if (f) { f.hidden = !f.hidden; if (!f.hidden && !$('#sessAt').value) sessPreset('tonight'); } return; }
  const sq = e.target.closest('[data-sessq]'); if (sq) { sessPreset(sq.dataset.sessq); return; }
  const sg = e.target.closest('[data-sessgo]');
  if (sg) {
    const at = new Date($('#sessAt').value).getTime();
    if (!at || at < Date.now() - 60000) { toast('Choisis une date dans le futur'); return; }
    D.sessions = (D.sessions || []).concat({ id: 'x' + Date.now().toString(36), key: sg.dataset.sessgo, at }); saveP('sessions');
    $('#sessForm').hidden = true; toast('Séance programmée : ' + sessWhen(at)); scheduleRender(); return;
  }
  const sc = e.target.closest('[data-sesscal]');
  if (sc) {
    const at = new Date($('#sessAt').value).getTime(); if (!at) { toast('Choisis d’abord une date'); return; }
    const it = keyItem(sc.dataset.sesscal), rt = it && !it.eps ? runtimeOf(it) : 0, end = at + (rt || 120) * 60000, fmt = t => { const d = new Date(t), z = n => String(n).padStart(2, '0'); return d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + 'T' + z(d.getHours()) + z(d.getMinutes()) + '00'; };
    const url = 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + enc('Séance Blush : ' + (it ? (it.eps ? showTitle(it) : T(it)) : 'film')) + '&dates=' + fmt(at) + '/' + fmt(end) + '&details=' + enc('Lancer Blush et profiter de la séance.');
    if (desk) desk.openUrl(url); else window.open(url, '_blank', 'noopener'); return;
  }
  const sd = e.target.closest('[data-sessdel]');
  if (sd) { D.sessions = (D.sessions || []).filter(x => x.id !== sd.dataset.sessdel); saveP('sessions'); scheduleRender(); return; }
  const so = e.target.closest('[data-sessopen]');
  if (so) { const it = keyItem(so.dataset.sessopen); if (it) { if (it.eps) openShow(it.key); else openDetail(it); } return; }
  const qb = e.target.closest('[data-queue]');
  if (qb) {
    const k = qb.dataset.queue; D.queue = D.queue || [];
    if (D.queue.includes(k)) { D.queue = D.queue.filter(x => x !== k); toast('Retiré de la file d’attente'); } else { D.queue.push(k); toast('Ajouté à la file : lancé à la fin de ce film'); }
    saveP('queue'); qb.outerHTML = queueBtn(k); scheduleRender(); return;
  }
  const bko = e.target.closest('[data-bkopen]');
  if (bko) { const f = films.find(x => x.id === bko.dataset.bkopen); if (f) openPlayer(f, false, { at: Number(bko.dataset.t) }); return; }
  const spv = e.target.closest('.over.sp'); if (spv && document.body.classList.contains('nospoil')) spv.classList.toggle('rv');
  const rt = e.target.closest('[data-rate]');
  if (rt) { const k = rt.dataset.k, v = Number(rt.dataset.rate); if (D.ratings[k] === v) delete D.ratings[k]; else D.ratings[k] = v; rt.parentNode.outerHTML = stars(k); saveReview(k, true); toast(D.ratings[k] ? 'Note : ' + v + ' / 5' : 'Note retirée'); return; }
  const pr2 = e.target.closest('[data-pubrev]');
  if (pr2) { saveReview(pr2.dataset.pubrev); return; }
  const dr = e.target.closest('[data-delrev]');
  if (dr) { const k = dr.dataset.delrev; delete D.ratings[k]; delete D.reviews[k]; delete D.reviewAt[k]; saveP('ratings'); saveP('reviews'); saveP('reviewAt'); const b = dr.closest('[data-rblock]'); if (b) b.outerHTML = reviewBlock(k, k.startsWith('s:') ? 'cette série' : 'ce film'); toast('Avis supprimé'); setTimeout(loadRatingStats, 600); return; }
  const tc = e.target.closest('[data-togcol]');
  if (tc) { const c = D.cols.find(x => x.id === tc.dataset.togcol), k = tc.dataset.k; if (c) { c.items = c.items.includes(k) ? c.items.filter(x => x !== k) : c.items.concat(k); saveP('cols'); tc.setAttribute('aria-pressed', String(c.items.includes(k))); tc.innerHTML = (c.items.includes(k) ? ICON.check : '') + esc(c.name); scheduleRender(); } return; }
  const ac = e.target.closest('[data-addcol]');
  if (ac) { const n = ($('#newColName') || {}).value || ''; if (!n.trim()) return; D.cols.push({ id: 'c' + Date.now().toString(36), name: n.trim().slice(0, 30), items: [ac.dataset.addcol] }); saveP('cols'); toast('Collection créée'); const d = ac.closest('details'); if (d) d.outerHTML = colPicker(ac.dataset.addcol); scheduleRender(); return; }
  const rc = e.target.closest('[data-renamecol]');
  if (rc) { const c = D.cols.find(x => x.id === rc.dataset.renamecol); const box = rc.closest('.rh'); box.innerHTML = '<input class="field" id="rnc" value="' + esc(c.name) + '" maxlength="30"><button class="btn pri sm" id="rncok">OK</button>'; $('#rnc').focus(); $('#rncok').onclick = () => { c.name = $('#rnc').value.trim() || c.name; saveP('cols'); render(); }; return; }
  const dc = e.target.closest('[data-delcol]');
  if (dc) { D.cols = D.cols.filter(x => x.id !== dc.dataset.delcol); saveP('cols'); render(); toast('Collection supprimée'); return; }
  if (e.target.closest('[data-act="newcol"]')) { D.cols.push({ id: 'c' + Date.now().toString(36), name: 'Nouvelle collection', items: [] }); saveP('cols'); render(); return; }
  const ver = e.target.closest('[data-version]');
  if (ver && current) { const v = films.find(x => x.id === ver.dataset.version); if (v) { openPlayer(v, false); } return; }
  const al = e.target.closest('[data-alang]');
  if (al && current && current.probe) {
    const tr = current.probe.audios.find(x => x.i === Number(al.dataset.alang));
    D.prefs.audioLang = (tr.lang || tr.title || '').toLowerCase(); saveP('prefs'); filmPref(current, 'a', tr.i);
    openDetail(current); toast('Langue : ' + (langName(tr.lang) || tr.title || 'piste ' + (tr.i + 1)));
    return;
  }
  const se = e.target.closest('[data-season]');
  if (se) { openShow(se.dataset.skey, Number(se.dataset.season)); return; }
  const sh = e.target.closest('[data-show]');
  if (sh) { openShow(sh.dataset.show); return; }
  const fs = e.target.closest('[data-fixshow]');
  if (fs) { const s = showOf(fs.dataset.fixshow); if (s) openFix({ key: s.key, name: s.name }, true); return; }
  const ts = e.target.closest('[data-tmdbshow]');
  if (ts) { ts.disabled = true; await desk.tmdbShowSet(ts.dataset.tmdbshow, Number(ts.dataset.tid)); toast('Série corrigée, mise à jour en cours…'); closeAll(); return; }
  const gm = e.target.closest('[data-game]'); if (gm) { if (gm.dataset.game === 'quiz') quizStart(); else duelPaint(); return; }
  const qz = e.target.closest('[data-qz]');
  if (qz && GM.q) {
    const Q = GM.q;
    if (qz.dataset.qz === 'hint') { Q.hint++; quizPaint(); }
    else if (qz.dataset.qz === 'pick' && Q.picked < 0) { Q.picked = Number(qz.dataset.i); if (Q.opts[Q.picked] === Q.list[Q.i]) Q.score += Q.hint ? 0.5 : 1; quizPaint(); }
    else if (qz.dataset.qz === 'next') { Q.i++; if (Q.i >= Q.list.length) quizEnd(); else quizAsk(); }
    return;
  }
  const dl = e.target.closest('[data-duel]'); if (dl) { if (dl.dataset.duel === 'skip') duelPaint(); else duelPick(Number(dl.dataset.duel)); return; }
  const hc = e.target.closest('[data-hc]'); if (hc) { homeCust(hc.dataset.hc, hc.dataset.k); return; }
  const ev = e.target.closest('[data-ev]'); if (ev) { const x = (D.sessions || []).find(q => q.id === EV.id); if (ev.dataset.ev === 'go' && x) evGo(x); else { EV.off.add(EV.id); $('#evening').hidden = true; EV.id = ''; } return; }
  const ta = e.target.closest('[data-tfask]'); if (ta) { e.stopPropagation(); askFilm(Number(ta.dataset.tfask), ta); return; }
  const ns = e.target.closest('[data-nosug]'); if (ns) { e.stopPropagation(); D.follow.noSug[ns.dataset.nosug] = 1; saveP('follow'); render(); return; }
  const tf = e.target.closest('[data-tf]'); if (tf) { openTfilm(Number(tf.dataset.tf)); return; }
  const fo = e.target.closest('[data-follow]');
  if (fo && PERSON) {
    const i = D.follow.people.findIndex(x => x.id === PERSON.id);
    if (i >= 0) { D.follow.people.splice(i, 1); toast('Tu ne suis plus ' + PERSON.name); } else { D.follow.people.push({ id: PERSON.id, name: PERSON.name, dept: PERSON.dept }); toast('Tu suis ' + PERSON.name + ', je te prévins des sorties'); }
    saveP('follow'); fo.className = 'btn ' + (i >= 0 ? 'pri' : 'sec'); fo.textContent = i >= 0 ? 'Suivre pour être prévenu des sorties' : 'Tu suis · ne plus suivre'; followCheck(true); return;
  }
  const md = e.target.closest('[data-mood]'); if (md) { moodRun(md.dataset.mood); return; }
  if (e.target.closest('#moodGo')) { moodRun($('#moodQ').value); return; }
  const ci = e.target.closest('[data-cine]');
  if (ci) { openCine(Number(ci.dataset.cine)); return; }
  const tp = e.target.closest('[data-tmdbpage]');
  if (tp) { desk.openUrl('https://www.themoviedb.org/movie/' + tp.dataset.tmdbpage); return; }
  const tm = e.target.closest('[data-tmdb]');
  if (tm && current) {
    const f = current; tm.disabled = true;
    try { metas[f.path] = await desk.tmdbSet(f.path, Number(tm.dataset.tmdb)); render(); openDetail(f); toast('Film corrigé'); } catch (err) { toast('Impossible de récupérer ce film'); }
    return;
  }
  const t = e.target.closest('[data-play],[data-id],[data-scroll],[data-close],[data-act]');
  if (!t) { if (e.target.classList.contains('ov') && !['profEdit', 'lock'].includes(e.target.id)) closeAll(); return; }
  const find = id => films.find(f => f.id === id);
  if (t.dataset.play) { const f = find(t.dataset.play); if (f) openPlayer(f, false); }
  else if (t.dataset.id) { const f = find(t.dataset.id); if (f) openDetail(f); }
  else if (t.dataset.scroll) { const tr = t.closest('.row').querySelector('.track'); tr.scrollBy({ left: Number(t.dataset.scroll) * tr.clientWidth * 0.85, behavior: 'smooth' }); }
  else if ('close' in t.dataset) closeAll();
  else if (t.dataset.act === 'settings') openSettings();
  else if (t.dataset.act === 'opendir') { if (desk) desk.openFolder(dirs[0]); }
  else if (!current) return;
  else if (t.dataset.act === 'restart') openPlayer(current, true);
  else if (t.dataset.act === 'trailer') { const m = meta(current); if (m && m.trailer) desk.openUrl('https://www.youtube.com/watch?v=' + m.trailer); }
  else if (t.dataset.act === 'external') { const err = await desk.openExternal(current.path); D.seen[current.path] = Date.now(); saveP('seen'); if (err) toast(err); }
  else if (t.dataset.act === 'reveal') desk.reveal(current.path);
  else if (t.dataset.act === 'fix') openFix(current);
  else if (t.dataset.act === 'unfix') { const f = current; metas[f.path] = await desk.tmdbSet(f.path, 0); render(); openDetail(f); }
  else if (t.dataset.act === 'poster') {
    const f = current;
    const r = await desk.pickPoster(f.path, f.poster).catch(err => { toast('Image non enregistrée : ' + err.message); return null; });
    if (r) { closeAll(); sig = null; await scan(); toast('Image mise à jour'); }
  }
  else if (t.dataset.act === 'watched') {
    if (D.watched[current.path]) delete D.watched[current.path]; else { D.watched[current.path] = Date.now(); delete progress[current.id]; saveP('progress'); }
    saveP('watched'); const f = current; render(); openDetail(f);
  }
});

document.addEventListener('keydown', e => {
  const typing = e.target.tagName === 'TEXTAREA' || (e.target.tagName === 'INPUT' && !['range', 'checkbox'].includes(e.target.type)) || e.target.tagName === 'SELECT';
  if (!P.el.hidden && !P.el.classList.contains('mini') && !typing && !$$('.ov').some(o => o.classList.contains('on'))) {
    const k = e.key;
    const tv = document.body.classList.contains('tv');
    if (!$('#keys').hidden && (k === 'Escape' || k === '?')) { $('#keys').hidden = true; return; }
    // télé : tant que les commandes sont affichées et qu'un bouton est sélectionné, les flèches passent d'un bouton à l'autre ; flèche haut tout en haut rend la main à l'avance et au recul
    if (tv && P.el.classList.contains('idle') === false && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k) && document.activeElement && P.el.contains(document.activeElement) && document.activeElement !== P.v) {
      e.preventDefault(); wake();
      if (!moveFocus(k) && k === 'ArrowUp') document.activeElement.blur();
      return;
    }
    if (k === ' ' || k === 'k' || k === 'MediaPlayPause' || (tv && k === 'Enter' && (!document.activeElement || document.activeElement === document.body || document.activeElement === P.v || !P.el.contains(document.activeElement) || P.el.classList.contains('idle')))) { e.preventDefault(); toggle(); wake(); }
    else if (k === 'ArrowLeft' || k === 'MediaRewind') { e.preventDefault(); seekTo(cur() - 10); }
    else if (k === 'ArrowRight' || k === 'MediaFastForward') { e.preventDefault(); seekTo(cur() + 10); }
    else if (k === 'ArrowUp') { e.preventDefault(); if (tv) { wake(); $('#pPlay').focus(); return; } P.v.muted = false; P.v.volume = Math.min(1, P.v.volume + 0.1); }
    else if (k === 'ArrowDown') { e.preventDefault(); if (tv) { wake(); $('#pPlay').focus(); return; } P.v.volume = Math.max(0, P.v.volume - 0.1); }
    else if (k === 'f') fullscreen();
    else if (k === 'm') P.v.muted = !P.v.muted;
    else if (k === 's' || k === 'l') $('#pLang').click();
    else if (k === 'p') $('#pPip').click();
    else if (k === 'n') doSkip();
    else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (k === 'b') bkAdd('');
    else if (k === 'c') snap(false);
    else if (k === 'i') miniOn();
    else if (k === '>' || k === '<') { const i = SPEEDS.indexOf(store.get('speed', 1)); const ni = Math.max(0, Math.min(SPEEDS.length - 1, (i < 0 ? 1 : i) + (k === '>' ? 1 : -1))); store.set('speed', SPEEDS[ni]); applyLook(); toast('Vitesse ' + String(SPEEDS[ni]).replace('.', ',') + 'x'); }
    else if (k === '?') { $('#keys').hidden = false; wake(); }
    else if ((k === 'Escape' || k === 'Backspace' || k === 'GoBack') && !document.fullscreenElement) { if ($$('.pmenu').some(m => !m.hidden)) $$('.pmenu').forEach(m => { m.hidden = true; }); else closePlayer(); }
    return;
  }
  if ($('#duo').classList.contains('on') && DU.step === 'swipe' && !typing && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); duoVote(e.key === 'ArrowRight'); return; }
  if (typing) { if (e.key === 'Escape') e.target.blur(); return; }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && document.body.classList.contains('tv')) { if (moveFocus(e.key)) e.preventDefault(); return; }
  if (e.key === 'Escape' || e.key === 'GoBack' || (e.key === 'Backspace' && document.body.classList.contains('tv'))) { if ($$('.ov').some(o => o.classList.contains('on'))) closeAll(); else if (!$('#remote').hidden) $('#remote').hidden = true; else if (view !== 'home') setView('home'); }
  if ((e.ctrlKey && e.key === 'f') || (e.key === '/')) { e.preventDefault(); $('#q').focus(); }
});
window.addEventListener('beforeunload', () => { saveProgress(false); if (me) { for (const k of Object.keys(saveTimers)) { clearTimeout(saveTimers[k]); api.statePatch(me.id, token, k, D[k]).catch(() => {}); } } });
let qT = 0;
$('#q').addEventListener('input', e => { clearTimeout(qT); qT = setTimeout(() => { query = e.target.value.trim(); render(); }, 180); });
$('#home').addEventListener('click', e => { e.preventDefault(); $('#q').value = ''; query = ''; setView('home'); });
$('#openSet').addEventListener('click', openSettings);

// =====================================================================
// Boot
// =====================================================================
async function boot() {
  paintButtons();
  tvMode();
  if (IN_TV_APP && window.BlushTV) {
    const h = document.createElement('div');
    h.innerHTML = '<h4>Appli télé</h4><p class="meta">Blush pour télé ' + esc(String(window.BlushTV.version ? window.BlushTV.version() : '')) + ', connecté à ' + esc(location.host) + '.</p><div class="acts"><button class="btn sec" id="tvReset">Changer de PC</button><button class="btn sec" id="tvQuit">Quitter Blush</button></div>';
    const set = $('#settings .set') || $('.set');
    if (set) { set.appendChild(h); $('#tvReset').onclick = () => window.BlushTV.reset(); $('#tvQuit').onclick = () => window.BlushTV.quit(); }
  }
  if (!api) { banner('Ouvre Blush depuis l’application.'); return; }
  if (desk) {
    desk.on('library-changed', () => scan());
    desk.on('film-updated', u => { const f = films.find(x => x.id === u.id); if (!f) return; if (u.probe) f.probe = u.probe; if (u.thumb) { f.thumb = u.thumb; f.thumbV = Date.now(); scheduleRender(); } });
    desk.on('meta-updated', u => { metas[u.path] = u.meta; scheduleRender(); if (current && current.path === u.path && $('#detail').classList.contains('on')) openDetail(current); });
    desk.on('show-updated', u => { showMetas[u.key] = u.show; scheduleRender(); });
    desk.on('tmdb-error', msg => toast(msg + ' : vérifie la clé dans les réglages'));
    const showUpdate = u => { if (u) { updBanner = ['Blush ' + u.version + ' est prête à être installée.', 'Mettre à jour maintenant', () => desk.installUpdate()]; banner(''); } };
    desk.on('update-ready', showUpdate);
    desk.on('remote-status', () => { if ($('#settings').classList.contains('on')) desk.settings().then(paintRemoteSet); });
    desk.updateStatus().then(showUpdate).catch(() => {});
  }
  dirs = await api.dirs().catch(() => []);
  await refreshProfiles();
  const last = store.get('lastProfile', null);
  const lastP = profiles.find(p => p.id === last);
  let joined = false;
  const inv = isWeb ? (new URLSearchParams(location.search).get('invite') || (store.get('guest', null) || {}).code) : '';
  if (inv && api.guestJoin) {
    try { const g = await api.guestJoin(inv); store.set('guest', { code: inv }); profiles.push(g.profile); tokens[g.profile.id] = g.token; joined = true; try { history.replaceState(null, '', location.pathname); } catch (e) {} await selectProfile(g.profile.id, g.token); }
    catch (e) { store.del('guest'); setTimeout(() => toast('Ce lien invité a expiré'), 800); }
  }
  if (joined) { /* guest session */ }
  else if (profiles.length === 1 && !profiles[0].locked) await selectProfile(profiles[0].id);
  else if (lastP && !lastP.locked && isWeb) await selectProfile(lastP.id);
  else if (!profiles.length && desk && store.get('profiles', null)) {
    // first launch after the update from 2.x: recreate the first profile, history follows
    const old = store.get('profiles', [])[0];
    try { const r = await api.profileSave({ name: old.name, color: old.color }, '', null); await migrateV2(r.profile.id, r.token); await refreshProfiles(); await selectProfile(r.profile.id, r.token); } catch (e) { showWho(); }
  }
  else showWho();
  await scan();
  setInterval(scan, desk ? 30000 : 20000);
  if (desk) window.addEventListener('focus', scan);
}
// --- sagas personnalisées (11)
const sagaEd = () => { D.sagaEdit = D.sagaEdit || { out: {}, custom: [] }; D.sagaEdit.out = D.sagaEdit.out || {}; D.sagaEdit.custom = D.sagaEdit.custom || []; return D.sagaEdit; };
function sagaCtl(f) {
  const rep = f.rep || f, sg = sagaIdx.get(rep.id);
  const opts = sagas.filter(x => !sg || x.key !== sg.key).map(x => '<option value="' + esc(x.key) + '">' + esc(x.name) + '</option>').join('');
  return '<div class="sgctl"><div class="acts">' + (sg ? '<button class="btn sec sm" data-sgout="' + esc(rep.gk) + '">Retirer de la saga « ' + esc(sg.name) + ' »</button>' : '') +
    '<button class="btn sec sm" data-sgform="1">' + (sg ? 'Mettre dans une autre saga' : 'Mettre dans une saga') + '</button></div>' +
    '<div class="sgform" id="sgForm" hidden><select class="field" id="sgPick" aria-label="Saga"><option value="">Nouvelle saga…</option>' + opts + '</select><input class="field" id="sgName" maxlength="60" placeholder="Nom de la nouvelle saga" aria-label="Nom de la nouvelle saga"><button class="btn pri sm" data-sgok="' + esc(rep.gk) + '">Valider</button></div></div>';
}
function sgDetach(se, gk) { delete se.out[gk]; for (const c of se.custom) c.ids = c.ids.filter(g => g !== gk); se.custom = se.custom.filter(c => c.ids.length); }
function sgFreeze(se, sg, name) {
  // fige une saga automatique en saga personnalisée pour pouvoir la modifier
  const ids = sg.films.map(f => f.gk); for (const g of ids) sgDetach(se, g);
  const c = { id: Date.now().toString(36) + Math.floor(Math.random() * 99), name, ids }; se.custom.push(c); return c;
}
function sgRefresh(msg) { saveP('sagaEdit'); render(); if (current && $('#detail').classList.contains('on')) openDetail(current); if (msg) toast(msg); }
document.addEventListener('click', e => {
  const out = e.target.closest('[data-sgout]'), fm = e.target.closest('[data-sgform]'), ok = e.target.closest('[data-sgok]'), ren = e.target.closest('[data-sgren]'), rok = e.target.closest('[data-sgrenok]'), dis = e.target.closest('[data-sgdis]');
  if (!out && !fm && !ok && !ren && !rok && !dis) return;
  const se = sagaEd();
  if (fm) { const b = $('#sgForm'); b.hidden = !b.hidden; if (!b.hidden) $('#sgName').focus(); return; }
  if (out) { const gk = out.dataset.sgout; sgDetach(se, gk); se.out[gk] = 1; sgRefresh('Film retiré de la saga'); return; }
  if (ok) {
    const gk = ok.dataset.sgok, key = $('#sgPick').value, name = $('#sgName').value.trim();
    if (!key) {
      if (!name) { toast('Donne un nom à la saga'); $('#sgName').focus(); return; }
      sgDetach(se, gk); se.custom.push({ id: Date.now().toString(36) + Math.floor(Math.random() * 99), name: name.slice(0, 60), ids: [gk] }); sgRefresh('Saga « ' + name + ' » créée : ajoute-y d’autres films depuis leur fiche');
      return;
    }
    const target = sagas.find(x => x.key === key); if (!target) return;
    sgDetach(se, gk);
    const cust = key[0] === 'u' ? se.custom.find(c => 'u' + c.id === key) : null;
    if (cust) cust.ids.push(gk); else { const c = sgFreeze(se, target, target.name); c.ids.push(gk); }
    sgRefresh('Ajouté à la saga « ' + target.name + ' »'); return;
  }
  if (ren) { const b = $('#sgRen'); b.hidden = !b.hidden; if (!b.hidden) { const i = $('#sgRenIn'); i.focus(); i.select(); } return; }
  if (rok) {
    const sg = sagas.find(x => x.key === rok.dataset.sgrenok), name = $('#sgRenIn').value.trim().slice(0, 60); if (!sg || !name) return;
    const cust = sg.key[0] === 'u' ? se.custom.find(c => 'u' + c.id === sg.key) : null;
    let key = sg.key; if (cust) cust.name = name; else key = 'u' + sgFreeze(se, sg, name).id;
    saveP('sagaEdit'); setView('saga', key); toast('Saga renommée'); return;
  }
  if (dis) {
    const sg = sagas.find(x => x.key === dis.dataset.sgdis); if (!sg) return;
    for (const f of sg.films) { sgDetach(se, f.gk); se.out[f.gk] = 1; }
    saveP('sagaEdit'); setView(sagaBack === 'home' || sagaBack === 'list' ? sagaBack : 'films'); toast('Saga dissoute'); return;
  }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'sgName') { e.preventDefault(); const b = $('[data-sgok]'); if (b) b.click(); }
  else if (e.target.id === 'sgRenIn') { e.preventDefault(); const b = $('[data-sgrenok]'); if (b) b.click(); }
  else if (e.target.id === 'smName') { e.preventDefault(); const b = $('[data-smsave]'); if (b) b.click(); }
  else if (e.target.matches && e.target.matches('.ftable tr[data-id], .ftable th[data-tsort]')) { e.preventDefault(); e.target.click(); }
});
// --- masquer un titre (15)
function hideTitle(k) {
  const keys = new Set([k]), label = (() => {
    if (k[0] === 's') { const key = k.slice(2), m = showMeta(key), s = showOf(key); return (m && m.title) || (s && s.name) || key; }
    const f = films.find(x => 'f:' + x.path === k); if (!f) return k;
    const rep = f.rep || f; for (const v of rep.versions || []) keys.add('f:' + v.path);
    return T(f) + (Y(f) ? ' (' + Y(f) + ')' : '');
  })();
  D.hidden = D.hidden || {}; for (const x of keys) D.hidden[x] = { t: label, at: Date.now() };
  saveP('hidden'); closeAll(); render(); toast('Titre masqué. Retrouve-le dans Réglages > Titres masqués');
}
function paintHidden() {
  const el = $('#hiddenList'); if (!el) return;
  const g = new Map(); for (const [k, v] of Object.entries(D.hidden || {})) { const t = (v && v.t) || k; if (!g.has(t)) g.set(t, []); g.get(t).push(k); }
  el.innerHTML = g.size ? [...g.entries()].sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([t, ks]) => '<div class="dirrow"><span>' + esc(t) + '</span><button class="btn sec sm" data-unhide="' + esc(ks.join('|')) + '">Afficher</button></div>').join('') : '<p class="hint">Aucun titre masqué.</p>';
}
// --- listes intelligentes, tableau, barre A-Z (12, 13, 14)
document.addEventListener('click', e => {
  const sv = e.target.closest('[data-smsave]'), ap = e.target.closest('[data-smapply]'), dl = e.target.closest('[data-smdel]'), fm = e.target.closest('[data-fmode]'), ts = e.target.closest('[data-tsort]'), az = e.target.closest('[data-azgo]'), uh = e.target.closest('[data-unhide]'), hd = e.target.closest('[data-hide]'), dof = e.target.closest('[data-diroff]');
  if (sv) {
    const name = ($('#smName').value || '').trim().slice(0, 30); if (!name) { toast('Donne un nom à la liste'); $('#smName').focus(); return; }
    D.smart = D.smart || []; D.smart.push({ id: Date.now().toString(36), name, f: { genre: FIL.genre, decade: FIL.decade, len: FIL.len, status: FIL.status, note: FIL.note, sort: FIL.sort } }); saveP('smart'); render(); toast('Liste « ' + name + ' » ajoutée à l’accueil');
  } else if (ap) {
    const x = (D.smart || []).find(y => y.id === ap.dataset.smapply); if (!x) return;
    Object.assign(FIL, { genre: '', decade: '', len: '', status: '', note: '', sort: 'added' }, x.f); store.set('filmsMode', 'grid'); closeAll(); setView('films');
  } else if (dl) {
    D.smart = (D.smart || []).filter(y => y.id !== dl.dataset.smdel); saveP('smart'); render(); toast('Liste supprimée');
  } else if (fm) {
    store.set('filmsMode', fm.dataset.fmode); render();
  } else if (ts) {
    const c = ts.dataset.tsort; if ((FIL.tcol || 'title') === c) FIL.tdir = FIL.tdir === 'desc' ? 'asc' : 'desc'; else { FIL.tcol = c; FIL.tdir = c === 'title' ? 'asc' : (c === 'status' ? 'desc' : 'desc'); } render();
  } else if (az) {
    if (FMODE() === 'table') { FIL.tcol = 'title'; FIL.tdir = 'asc'; } else if (FIL.sort !== 'az') FIL.sort = 'az';
    render(); const t = $('#rows [data-az="' + az.dataset.azgo + '"]'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (uh) {
    for (const k of uh.dataset.unhide.split('|')) delete D.hidden[k]; saveP('hidden'); paintHidden(); render(); toast('Titre de nouveau visible');
  } else if (hd) {
    hideTitle(hd.dataset.hide);
  } else if (dof) {
    const d = dof.dataset.diroff; D.dirsOff = D.dirsOff || {}; if (D.dirsOff[d]) delete D.dirsOff[d]; else D.dirsOff[d] = true; saveP('dirsOff');
    dof.setAttribute('aria-pressed', String(!D.dirsOff[d])); dof.textContent = D.dirsOff[d] ? 'Masqué pour moi' : 'Visible pour moi'; render();
  }
});
// --- lot D : renommage propre, correction en lot, historique CSV, réalisateurs, stats par film
const libTools = () => '<h4>Noms et fiches</h4><p class="meta">Blush peut renommer tes films d’après leur fiche TMDB (« Titre (Année).ext », sous-titres et affiche du même nom compris) et proposer une fiche aux films qu’il n’a pas reconnus. Rien ne change sur ton disque avant ta validation, et le renommage s’annule.</p>' +
  '<div class="acts"><button class="btn sec" data-lib="sort">Ranger en dossiers Films, Séries, Sagas</button><button class="btn sec" data-lib="rename">Renommer proprement mes fichiers</button><button class="btn sec" data-lib="batchfix">Corriger les films sans fiche</button><button class="btn sec" data-lib="undoren" hidden>Annuler le dernier renommage</button></div>';
function remapDeep(v, map) {
  if (typeof v === 'string') return map.has(v) ? map.get(v) : v;
  if (Array.isArray(v)) return v.map(x => remapDeep(x, map));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[map.has(k) ? map.get(k) : k] = remapDeep(x, map); return o; }
  return v;
}
function remapD(pairs) {
  if (!pairs || !pairs.length) return;
  const map = new Map(pairs);
  for (const k of Object.keys(D)) { D[k] = remapDeep(D[k], map); saveP(k); }
}
// saga de chaque film (détectée ou créée à la main), pour ranger les fichiers dans Sagas/<Nom>
function sortSagaMap() { const o = {}; for (const f of films) { if (f.ep) continue; const sg = sagaIdx.get(f.id) || sagaIdx.get(((movies.find(m => m.gk === f.gk)) || f).id); if (sg && sg.films.length >= 2) o[f.path] = sg.name; } return o; }
const careBack = '<button class="btn sec sm" data-lib="care">' + ICON.left + 'Retour</button>';
async function libAction(el) {
  const a = el.dataset.lib, body = $('#careBody');
  if (a === 'care') return openCare();
  if (a === 'rename') {
    body.innerHTML = careBack + '<p class="meta">Analyse des noms…</p>';
    let plan = []; try { plan = await desk.renamePlan(); } catch (e) { body.innerHTML = careBack + '<p class="meta">Analyse impossible : ' + esc(e.message) + '</p>'; return; }
    body.innerHTML = careBack + '<h4>Renommer d’après les fiches TMDB</h4>' + (plan.length
      ? '<p class="meta">' + plan.length + ' fichier' + (plan.length > 1 ? 's' : '') + ' à renommer. Décoche ceux que tu veux laisser tels quels. Ton historique, tes notes et tes listes suivent les films.</p>' +
        '<div class="acts"><button class="btn pri" data-lib="renapply">Renommer <span id="renN">' + plan.length + '</span> fichier' + (plan.length > 1 ? 's' : '') + '</button></div>' +
        '<ul class="carelist renlist">' + plan.map(x => '<li><label><input type="checkbox" data-renid="' + esc(x.id) + '" checked><span><s>' + esc(x.name) + '</s><b>' + esc(x.newName) + '</b>' + (x.subs ? '<em>+ ' + x.subs + ' fichier' + (x.subs > 1 ? 's' : '') + ' associé' + (x.subs > 1 ? 's' : '') + '</em>' : '') + '</span></label></li>').join('') + '</ul>'
      : '<p class="meta">Tous les noms sont déjà propres, ou les films n’ont pas encore de fiche.</p>');
    return;
  }
  if (a === 'sort') {
    body.innerHTML = careBack + '<p class="meta">Analyse des dossiers…</p>';
    const so = sortSagaMap();
    let plan = []; try { plan = await desk.sortPlan(so); } catch (e) { body.innerHTML = careBack + '<p class="meta">Analyse impossible : ' + esc(e.message) + '</p>'; return; }
    const cnt = k => plan.filter(x => x.kind === k).length;
    body.innerHTML = careBack + '<h4>Ranger en dossiers Films, Séries, Sagas</h4>' + (plan.length
      ? '<p class="meta">' + plan.length + ' fichier' + (plan.length > 1 ? 's' : '') + ' à déplacer : ' + cnt('film') + ' vers Films, ' + cnt('serie') + ' vers Séries, ' + cnt('saga') + ' vers Sagas. Sous-titres et affiches suivent, tout comme ton historique. Décoche ce que tu veux laisser en place. Annulable ensuite.</p>' +
        '<div class="acts"><button class="btn pri" data-lib="sortapply">Ranger <span id="renN">' + plan.length + '</span> fichier' + (plan.length > 1 ? 's' : '') + '</button></div>' +
        '<ul class="carelist renlist">' + plan.map(x => '<li><label><input type="checkbox" data-renid="' + esc(x.id) + '" checked><span>' + esc(x.name) + '<b>' + esc(x.label) + '</b>' + (x.subs ? '<em>+ ' + x.subs + ' fichier' + (x.subs > 1 ? 's' : '') + ' associé' + (x.subs > 1 ? 's' : '') + '</em>' : '') + '</span></label></li>').join('') + '</ul>'
      : '<p class="meta">Tout est déjà rangé. Ce qui est dans « Films » s’affiche comme un film, dans « Séries » comme une série, dans « Sagas / Nom » comme une saga.</p>');
    return;
  }
  if (a === 'sortapply') {
    const ids = $$('#careBody [data-renid]').filter(c => c.checked).map(c => c.dataset.renid);
    if (!ids.length) { toast('Aucun fichier coché'); return; }
    el.disabled = true; el.textContent = 'Rangement en cours…';
    try { const r = await desk.sortApply(ids, sortSagaMap()); remapD(r.map); sig = null; await scan(); toast(r.n + ' fichier' + (r.n > 1 ? 's' : '') + ' rangé' + (r.n > 1 ? 's' : '')); } catch (e) { toast('Rangement impossible : ' + e.message); }
    return openCare();
  }
  if (a === 'renapply') {
    const ids = $$('#careBody [data-renid]').filter(c => c.checked).map(c => c.dataset.renid);
    if (!ids.length) { toast('Aucun fichier coché'); return; }
    el.disabled = true; el.textContent = 'Renommage en cours…';
    try { const r = await desk.renameApply(ids); remapD(r.map); sig = null; await scan(); toast(r.n + ' fichier' + (r.n > 1 ? 's' : '') + ' renommé' + (r.n > 1 ? 's' : '')); } catch (e) { toast('Renommage impossible : ' + e.message); }
    return openCare();
  }
  if (a === 'undoren') {
    el.disabled = true;
    try { const r = await desk.renameUndo(); remapD(r.map); sig = null; await scan(); toast(r.n ? r.n + ' fichier' + (r.n > 1 ? 's' : '') + ' remis à leur place d’origine' : 'Rien à annuler'); } catch (e) { toast('Annulation impossible : ' + e.message); }
    return openCare();
  }
  if (a === 'batchfix') return careBatch();
  if (a === 'batchapply') {
    const rows = $$('#careBody [data-bfid]').filter(c => c.checked); if (!rows.length) { toast('Aucune proposition cochée'); return; }
    el.disabled = true; let ok = 0;
    for (let i = 0; i < rows.length; i++) {
      el.textContent = 'Application ' + (i + 1) + ' / ' + rows.length + '…';
      const f = films.find(x => x.id === rows[i].dataset.bfid); if (!f) continue;
      const grp = films.filter(x => !x.ep && f.gk && x.gk === f.gk); if (!grp.some(x => x.id === f.id)) grp.push(f);
      let got = false;
      for (const g of grp) { try { metas[g.path] = await desk.tmdbSet(g.path, Number(rows[i].dataset.bftid)); got = true; } catch (e) {} }
      if (got) ok++;
    }
    render(); toast(ok + ' fiche' + (ok > 1 ? 's' : '') + ' appliquée' + (ok > 1 ? 's' : ''));
    return openCare();
  }
}
document.addEventListener('change', e => { if (e.target.matches && e.target.matches('[data-renid]')) { const n = $$('#careBody [data-renid]').filter(c => c.checked).length, b = $('#renN'); if (b) b.textContent = n; } });
async function careBatch() {
  const body = $('#careBody'), list = movies.filter(f => !meta(f)).slice(0, 40);
  if (!list.length) { body.innerHTML = careBack + '<h4>Corriger les films sans fiche</h4><p class="meta">Tous tes films ont une fiche.</p>'; return; }
  body.innerHTML = careBack + '<h4>Corriger les films sans fiche</h4><p class="meta" id="bfProg">Recherche de ' + list.length + ' film' + (list.length > 1 ? 's' : '') + '…</p>';
  const props = []; let fail = '', done = 0, next = 0;
  const work = async () => {
    while (next < list.length && !fail) {
      const f = list[next++];
      try {
        const res = await desk.tmdbSearch(f.ptitle || nameOf(f));
        const yr = String(f.pyear || '');
        const hit = (yr && res.find(r => String(r.year) === yr)) || res[0];
        if (hit) props.push({ f, hit, sure: !!(yr && String(hit.year) === yr) });
      } catch (e) { fail = /no key/.test(e.message) ? 'Aucune clé TMDB n’est configurée.' : 'Recherche impossible (connexion ou clé TMDB).'; }
      done++; const pg = $('#bfProg'); if (pg) pg.textContent = 'Recherche… ' + done + ' / ' + list.length;
    }
  };
  await Promise.all([work(), work(), work()]);
  if (!$('#bfProg')) return;
  if (fail && !props.length) { body.innerHTML = careBack + '<h4>Corriger les films sans fiche</h4><p class="meta">' + esc(fail) + '</p>'; return; }
  body.innerHTML = careBack + '<h4>Corriger les films sans fiche</h4>' + (props.length
    ? '<p class="meta">Blush propose une fiche pour ' + props.length + ' film' + (props.length > 1 ? 's' : '') + ' sur ' + list.length + '. Les propositions dont l’année correspond sont cochées : vérifie, puis applique.</p><div class="acts"><button class="btn pri" data-lib="batchapply">Appliquer la sélection</button></div>' +
      '<ul class="carelist renlist">' + props.map(x => '<li><label><input type="checkbox" data-bfid="' + esc(x.f.id) + '" data-bftid="' + x.hit.id + '"' + (x.sure ? ' checked' : '') + '><span>' + (x.hit.poster ? '<img class="bfimg" alt="" src="' + esc(x.hit.poster) + '">' : '') + '<s>' + esc(x.f.name) + '</s><b>' + esc(x.hit.title) + (x.hit.year ? ' (' + esc(x.hit.year) + ')' : '') + '</b><em>' + (x.sure ? 'année identique' : 'année différente ou inconnue : à vérifier') + '</em></span></label></li>').join('') + '</ul>'
    : '<p class="meta">Aucune proposition trouvée pour ces films. Ouvre-les un par un et utilise « Corriger le film ».</p>') + (fail ? '<p class="meta">' + esc(fail) + '</p>' : '');
}
// historique : import et export CSV
function parseCsv(txt) {
  txt = String(txt || '').replace(/^﻿/, '');
  const head = txt.split(/\r?\n/, 1)[0] || '', sep = head.includes(';') && !head.includes(',') ? ';' : ',';
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
const csvCell = v => { const x = String(v == null ? '' : v); return /[",;\r\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
let HIST = null;
async function histRead() {
  const inp = $('#histFile'), file = inp.files && inp.files[0]; inp.value = ''; if (!file) return;
  const out = $('#histOut');
  let rows; try { rows = parseCsv(await file.text()); } catch (e) { out.innerHTML = '<p class="meta">Fichier illisible.</p>'; return; }
  if (rows.length < 2) { out.innerHTML = '<p class="meta">Ce fichier est vide.</p>'; return; }
  const h = rows[0].map(x => noAcc(x).trim()), col = (...names) => h.findIndex(x => names.includes(x));
  const iName = col('name', 'title', 'titre', 'nom'), iYear = col('year', 'annee', 'release year'), iDate = col('watched date', 'date'), iRate = col('rating', 'note', 'rating10');
  if (iName < 0) { out.innerHTML = '<p class="meta">Colonne « Name » ou « Title » introuvable. Utilise watched.csv, ratings.csv ou diary.csv de Letterboxd.</p>'; return; }
  const cand = films.filter(f => !f.ep).map(f => { const m = meta(f) || {}; return { f, names: [...new Set([T(f), m.original, f.ptitle].filter(Boolean).map(noAcc))], year: Number(Y(f)) || 0 }; });
  const found = [], miss = [];
  for (const r of rows.slice(1)) {
    const name = (r[iName] || '').trim(); if (!name) continue;
    const yr = iYear >= 0 ? Number(r[iYear]) || 0 : 0, nn = noAcc(name);
    const hit = cand.find(c => c.names.includes(nn) && (!yr || !c.year || Math.abs(c.year - yr) <= 1));
    const d = iDate >= 0 ? Date.parse((r[iDate] || '').trim() + 'T12:00:00') : NaN, rt = iRate >= 0 ? parseFloat(String(r[iRate] || '').replace(',', '.')) : NaN;
    if (hit) found.push({ f: hit.f, at: isNaN(d) ? Date.now() : d, rating: rt > 0 ? Math.min(5, Math.max(1, Math.round(rt))) : 0 }); else miss.push(name + (yr ? ' (' + yr + ')' : ''));
  }
  HIST = found;
  const newly = found.filter(x => !D.watched[x.f.path]).length, rated = found.filter(x => x.rating && !D.ratings['f:' + x.f.path]).length;
  out.innerHTML = '<p class="meta">' + (rows.length - 1) + ' ligne' + (rows.length > 2 ? 's' : '') + ' lues : <b>' + found.length + '</b> film' + (found.length > 1 ? 's' : '') + ' reconnu' + (found.length > 1 ? 's' : '') + ' dans ta bibliothèque (' + newly + ' à marquer comme vu' + (newly > 1 ? 's' : '') + ', ' + rated + ' note' + (rated > 1 ? 's' : '') + ' à ajouter), ' + miss.length + ' absent' + (miss.length > 1 ? 's' : '') + '.</p>' +
    (found.length ? '<div class="acts"><button class="btn pri" id="histGo">Importer ' + found.length + ' film' + (found.length > 1 ? 's' : '') + '</button></div>' : '') +
    (miss.length ? '<details><summary>Films absents de ta bibliothèque</summary><p class="meta">' + miss.slice(0, 40).map(esc).join(' · ') + (miss.length > 40 ? ' …' : '') + '</p></details>' : '');
  const go = $('#histGo'); if (go) go.onclick = histApply;
}
function histApply() {
  if (!HIST) return; let w = 0, r = 0;
  for (const x of HIST) {
    if (!D.watched[x.f.path]) { D.watched[x.f.path] = x.at; delete progress[x.f.id]; w++; }
    if (x.rating && !D.ratings['f:' + x.f.path]) { D.ratings['f:' + x.f.path] = x.rating; r++; }
  }
  HIST = null; saveP('watched'); saveP('progress'); saveP('ratings'); render();
  $('#histOut').innerHTML = '<p class="meta">Importé : ' + w + ' film' + (w > 1 ? 's' : '') + ' marqué' + (w > 1 ? 's' : '') + ' comme vu' + (w > 1 ? 's' : '') + ', ' + r + ' note' + (r > 1 ? 's' : '') + '.</p>';
  toast('Historique importé');
}
async function histExport() {
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  const list = films.filter(f => !f.ep && (D.watched[f.path] || D.ratings['f:' + f.path] || ((D.stats.plays || {})[f.path])));
  if (!list.length) { toast('Rien à exporter pour l’instant'); return; }
  list.sort((a, b) => (D.watched[b.path] || D.seen[b.path] || 0) - (D.watched[a.path] || D.seen[a.path] || 0));
  const lines = [['Date', 'Name', 'Year', 'Rating', 'Tags', 'Plays', 'Minutes watched'].join(',')].concat(list.map(f => [
    D.watched[f.path] || D.seen[f.path] ? iso(D.watched[f.path] || D.seen[f.path]) : '', T(f), Y(f) || '', D.ratings['f:' + f.path] || '', ((D.tags || {})['f:' + f.path] || []).join(';'), (D.stats.plays || {})[f.path] || '', Math.round((((D.stats || {}).byFilm || {})[f.path] || 0) / 60) || ''
  ].map(csvCell).join(',')));
  const text = lines.join('\r\n') + '\r\n', name = 'Blush historique ' + (me ? me.name + ' ' : '') + iso(Date.now());
  if (desk && desk.saveText) { try { await desk.saveText(name, text); toast('Export enregistré dans Documents > Blush'); } catch (e) { toast('Export impossible : ' + e.message); } }
  else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' })); a.download = name + '.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Export téléchargé'); }
}
function directorsRow() {
  const cnt = new Map();
  for (const f of movies) {
    if (!D.watched[f.path]) continue;
    for (const n of ((meta(f) || {}).director || [])) { const o = cnt.get(n) || { n: 0, best: null }; o.n++; if (!o.best || ((meta(f) || {}).vote || 0) > ((meta(o.best) || {}).vote || 0)) o.best = f; cnt.set(n, o); }
  }
  return [...cnt.entries()].filter(([, o]) => o.n >= 2).sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0], 'fr')).slice(0, 12)
    .map(([name, o]) => ({ dirName: name, seen: o.n, total: movies.filter(f => ((meta(f) || {}).director || []).includes(name)).length, film: o.best }));
}
function dirCard(x) {
  return '<button class="card dirc" data-person="' + esc(x.dirName) + '">' + art(x.film) + '<p class="nm">' + esc(x.dirName) + '</p><p class="sm">' + x.seen + ' film' + (x.seen > 1 ? 's' : '') + ' vu' + (x.seen > 1 ? 's' : '') + ' sur ' + x.total + '</p></button>';
}
function filmStat(f) {
  const pl = (D.stats.plays || {})[f.path] || 0, last = D.seen[f.path], t = ((D.stats.byFilm || {})[f.path] || 0);
  if (!pl && !last) return '';
  return '<p class="cred">' + [pl ? 'Lancé ' + pl + ' fois' : '', last ? 'dernière fois le ' + fmtDate(last) : '', t >= 60 ? fmtRun(Math.round(t / 60)) + ' réellement regardées' : ''].filter(Boolean).map(esc).join(' · ') + '</p>';
}
boot();
})();
