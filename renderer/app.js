(() => {
'use strict';
// ---------- environment ----------
const desk = window.blush || null;
const isWeb = !desk && /^https?:$/.test(location.protocol);
document.documentElement.classList.add(desk ? 'desk' : 'web');
const enc = encodeURIComponent;
async function call(name, ...args) {
  const r = await fetch('/api/' + name + '?args=' + enc(JSON.stringify(args)));
  const j = await r.json();
  if (!r.ok) throw new Error(j && j.error || 'erreur');
  return j;
}
const api = desk || (isWeb ? {
  defaultDir: () => call('defaultDir'), scan: d => call('scan', d), probe: p => call('probe', p),
  keyframe: (p, t) => call('keyframe', p, t), subs: (p, s) => call('subs', p, s), stopStreams: async () => true, on() {}
} : null);
const URLS = {
  file: (p, v) => desk ? 'media://file/' + enc(p) + (v ? '?v=' + v : '') : '/media/file?p=' + enc(p) + (v ? '&v=' + v : ''),
  stream: (p, o) => {
    const qs = 't=' + o.t.toFixed(3) + '&a=' + o.a + (o.enc ? '&enc=1' : '') + (o.vc ? '&vc=' + o.vc : '') + '&n=' + Date.now();
    return desk ? 'media://stream/' + enc(p) + '?' + qs : '/media/stream?p=' + enc(p) + '&' + qs;
  }
};

// ---------- helpers ----------
const $ = s => document.querySelector(s);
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
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="44" height="44"><path d="M12 5v14M5 12h14"/></svg>',
  vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="m17 9 5 6M22 9l-5 6"/></svg>',
  star: '<svg viewBox="0 0 24 24" width="14" height="14" fill="#ff5fa2" style="vertical-align:-2px"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/></svg>'
};
const PAL = [['#ff5fa2', '#5a1035'], ['#ffb3d1', '#3b0d2a'], ['#ff7eb6', '#2a0f3d'], ['#f9a8c9', '#4a1426'], ['#ff4d8d', '#1f0b24'], ['#ffd0e4', '#5b2142'], ['#ff8fb8', '#33102e']];
const SWATCH = [['#ffc2dc', '#ff5fa2'], ['#ffd6a8', '#ff7a59'], ['#c9b8ff', '#7b5cff'], ['#a8ecd8', '#22b38a'], ['#a8d8ff', '#3a8dff'], ['#fff0a8', '#f2b705'], ['#e3e3e3', '#8a7f86']];
const LANG = { fre: 'Français', fra: 'Français', fr: 'Français', eng: 'Anglais', en: 'Anglais', spa: 'Espagnol', es: 'Espagnol', ger: 'Allemand', deu: 'Allemand', de: 'Allemand', ita: 'Italien', it: 'Italien', jpn: 'Japonais', ja: 'Japonais', por: 'Portugais', pt: 'Portugais', kor: 'Coréen', ko: 'Coréen', chi: 'Chinois', zho: 'Chinois', rus: 'Russe', ara: 'Arabe', dut: 'Néerlandais', nld: 'Néerlandais', und: '' };
const langName = l => LANG[(l || '').toLowerCase()] ?? (l || '');
const isFr = l => /^(fre|fra|fr|french|vf|vff)/i.test(l || '');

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
const fmtRun = m => m ? (m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min') : '';
function fmtTime(s) {
  if (!isFinite(s) || s < 0) s = 0;
  s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
}

// ---------- state ----------
let dir = '';
let films = [], metas = {}, sig = null, query = '', current = null;
let profiles = store.get('profiles', []);
let me = null;
let progress = {}, seen = {}, watched = {}, prefs = {};
const pk = k => 'pr.' + me.id + '.' + k;
function loadProfileData() {
  progress = store.get(pk('progress'), {}); seen = store.get(pk('seen'), {}); watched = store.get(pk('watched'), {}); prefs = store.get(pk('prefs'), {});
}
const saveP = k => store.set(pk(k), { progress, seen, watched, prefs }[k]);

const meta = f => metas[f.path] && metas[f.path].tmdbId ? metas[f.path] : null;
const T = f => { const m = meta(f); return m ? m.title : f.ptitle; };
const Y = f => { const m = meta(f); return (m && m.year) || f.pyear; };
function cardImg(f) {
  const m = meta(f);
  if (f.poster) { const [p, v] = f.poster.split('?v='); return URLS.file(p, v); }
  if (m && m.backdrop) return URLS.file(m.backdrop);
  if (f.thumb) return URLS.file(f.thumb, f.thumbV || 1);
  return '';
}
function heroImg(f) {
  const m = meta(f);
  if (m && m.backdropHd) return URLS.file(m.backdropHd);
  return cardImg(f);
}
function pct(f) { const p = progress[f.id]; return p && p.d ? Math.min(100, p.t / p.d * 100) : 0; }

// ---------- cards & rows ----------
function art(f, extra, src) {
  src = src === undefined ? cardImg(f) : src;
  if (src) return '<div class="art"><img alt="" loading="lazy" src="' + esc(src) + '">' + (extra || '') + '</div>';
  const h = hash(T(f)), p = PAL[h % PAL.length];
  return '<div class="art gen" style="--a:' + p[0] + ';--b:' + p[1] + ';--r:' + (h % 360) + 'deg"><span class="ring"></span><span class="ring"></span><span class="t">' + esc(T(f)) + '</span>' + (Y(f) ? '<span class="y">' + esc(Y(f)) + '</span>' : '') + (extra || '') + '</div>';
}
function card(f) {
  const p = pct(f), m = meta(f);
  const extra = '<span class="hover-play">' + ICON.play + '</span>' + (watched[f.path] ? '<span class="seen">Vu</span>' : '') + (p > 0 ? '<span class="prog"><i style="width:' + p.toFixed(1) + '%"></i></span>' : '');
  const sub = [Y(f), m && m.runtime ? fmtRun(m.runtime) : fmtSize(f.size), m && m.genres[0]].filter(Boolean);
  return '<button class="card" data-id="' + esc(f.id) + '">' + art(f, extra) +
    '<p class="nm">' + esc(T(f)) + '</p><p class="sm">' + sub.map(esc).join(' · ') + '</p></button>';
}
function row(key, title, list) {
  if (!list.length) return '';
  return '<section class="row" data-row="' + esc(key) + '"><div class="rh"><h2>' + esc(title) + '<span class="n">' + list.length + '</span></h2><div class="nav"><button data-scroll="-1" aria-label="Précédent">' + ICON.left + '</button><button data-scroll="1" aria-label="Suivant">' + ICON.right + '</button></div></div><div class="track">' + list.map(card).join('') + '</div></section>';
}
function sagaOf(f) {
  const m = meta(f);
  if (!m || !m.collection) return [];
  return films.filter(x => { const mx = meta(x); return mx && mx.collection && mx.collection.id === m.collection.id; })
    .sort((a, b) => (meta(a).release || '').localeCompare(meta(b).release || ''));
}
function nextOf(f) { const s = sagaOf(f); const i = s.findIndex(x => x.id === f.id); return i >= 0 && i < s.length - 1 ? s[i + 1] : null; }

function render() {
  if (!me) return;
  const keep = {};
  document.querySelectorAll('.row[data-row] .track').forEach(t => { keep[t.closest('.row').dataset.row] = t.scrollLeft; });
  const byAdded = films.slice().sort((a, b) => b.added - a.added);
  const resume = films.filter(f => progress[f.id]).sort((a, b) => progress[b.id].at - progress[a.id].at);
  renderHero(resume[0] || byAdded[0]);
  const rows = $('#rows');
  if (query) {
    const q = query.toLowerCase();
    const hits = films.filter(f => { const m = meta(f) || {}; return [T(f), f.ptitle, Y(f), f.folder, m.original, (m.genres || []).join(' '), (m.cast || []).join(' '), (m.director || []).join(' '), m.collection && m.collection.name].join(' ').toLowerCase().includes(q); })
      .sort((a, b) => T(a).localeCompare(T(b), 'fr'));
    rows.innerHTML = '<section class="row"><div class="rh"><h2>Résultats<span class="n">' + hits.length + '</span></h2></div>' +
      (hits.length ? '<div class="grid">' + hits.map(card).join('') + '</div>' : '<p class="empty">Aucun film ne correspond à « ' + esc(query) + ' ».</p>') + '</section>';
    return;
  }
  const recent = films.filter(f => seen[f.path] && !progress[f.id]).sort((a, b) => seen[b.path] - seen[a.path]);
  const sagas = new Map();
  for (const f of films) { const m = meta(f); if (m && m.collection) { if (!sagas.has(m.collection.id)) sagas.set(m.collection.id, m.collection.name); } }
  const sagaRows = [...sagas.entries()].map(([id, name]) => { const list = sagaOf(films.find(f => { const m = meta(f); return m && m.collection && m.collection.id === id; })); return list.length >= 2 ? row('s' + id, name, list) : ''; }).join('');
  const genreCount = new Map();
  for (const f of films) for (const g of ((meta(f) || {}).genres || [])) genreCount.set(g, (genreCount.get(g) || 0) + 1);
  const genres = [...genreCount.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([g]) => g);
  const folders = [...new Set(films.map(f => f.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const all = films.slice().sort((a, b) => T(a).localeCompare(T(b), 'fr'));
  rows.innerHTML =
    row('resume', 'Continuer à regarder', resume) +
    row('new', 'Ajoutés récemment', byAdded.slice(0, 16)) +
    sagaRows +
    genres.map(g => row('g' + g, g, films.filter(f => ((meta(f) || {}).genres || []).includes(g)))).join('') +
    row('seen', 'Regardés récemment', recent.slice(0, 16)) +
    folders.map(n => row('f' + n, n, films.filter(f => f.folder === n))).join('') +
    (all.length ? '<section class="row"><div class="rh"><h2>Tous les films<span class="n">' + all.length + '</span></h2></div><div class="grid">' + all.map(card).join('') + '</div></section>' : '');
  document.querySelectorAll('.row[data-row] .track').forEach(t => { const k = t.closest('.row').dataset.row; if (keep[k]) t.scrollLeft = keep[k]; });
}
function renderHero(hero) {
  const heroEl = $('#hero');
  if (!hero) {
    heroEl.innerHTML = '<div class="tx"><p class="tag">Bibliothèque vide</p><h1>Ajoute ton premier film</h1><p class="meta">Glisse un fichier vidéo dans ' + esc(dir || 'ton dossier Films') + '. Il apparaît ici tout seul, en quelques secondes.</p><div class="acts desk-only"><button class="btn pri" data-act="opendir">Ouvrir le dossier</button><button class="btn sec" data-act="settings">Choisir un autre dossier</button></div></div>';
    heroEl.style.background = 'radial-gradient(circle at 82% 8%,#ff5fa255,transparent 55%),linear-gradient(160deg,#3b0d2a,#0e0a0d)';
    return;
  }
  const m = meta(hero), isResume = !!progress[hero.id], p = pct(hero);
  heroEl.style.background = '';
  const line = [Y(hero), m && m.cert && m.cert !== 'U' ? '<span class="pill">' + esc(m.cert) + '</span>' : '', m && m.runtime ? fmtRun(m.runtime) : fmtSize(hero.size), m && m.vote ? ICON.star + ' ' + m.vote.toFixed(1).replace('.', ',') : '', m ? m.genres.slice(0, 2).join(', ') : hero.name.split('.').pop().toUpperCase(),
    isResume ? 'reste ' + fmtTime(progress[hero.id].d - progress[hero.id].t) : ''].filter(Boolean);
  heroEl.innerHTML = '<div class="bd">' + art(hero, '', heroImg(hero)) + '</div><div class="tx"><p class="tag">' + (isResume ? 'Reprendre' : 'Dernier ajout') + '</p>' +
    (m && m.logo ? '<img class="logo-img" alt="' + esc(T(hero)) + '" src="' + esc(URLS.file(m.logo)) + '">' : '<h1>' + esc(T(hero)) + '</h1>') +
    '<p class="meta">' + line.map(x => x.startsWith('<') ? x : esc(x)).join(' · ') + '</p>' +
    (m && m.overview ? '<p class="ov-txt">' + esc(m.overview) + '</p>' : '') +
    (isResume ? '<div class="bar"><i style="width:' + p.toFixed(1) + '%"></i></div>' : '') +
    '<div class="acts"><button class="btn pri" data-play="' + esc(hero.id) + '">' + ICON.play + (isResume ? 'Reprendre' : 'Lecture') + '</button><button class="btn sec" data-id="' + esc(hero.id) + '">' + ICON.info + 'Plus d’infos</button></div></div>';
}
let renderT = 0;
function scheduleRender() { clearTimeout(renderT); renderT = setTimeout(() => { if (!hovering) render(); else scheduleRender(); }, 250); }

// ---------- detail ----------
function openDetail(f) {
  current = f;
  const m = meta(f), p = progress[f.id], saga = sagaOf(f);
  const line = [Y(f), m && m.cert && m.cert !== 'U' ? '<span class="pill">' + esc(m.cert) + '</span>' : '', m && m.runtime ? fmtRun(m.runtime) : '', m && m.vote ? ICON.star + ' ' + m.vote.toFixed(1).replace('.', ',') + '/10' : '', fmtSize(f.size), f.name.split('.').pop().toUpperCase()].filter(Boolean);
  const pr = f.probe;
  const langs = pr ? [...new Set(pr.audios.map(a => langName(a.lang)).filter(Boolean))].join(', ') : '';
  $('#sheet').innerHTML = '<button class="icon x" data-close aria-label="Fermer">' + ICON.close + '</button>' + art(f, '', heroImg(f)) +
    '<div class="in">' + (m && m.logo ? '<img class="logo-img" alt="' + esc(T(f)) + '" src="' + esc(URLS.file(m.logo)) + '">' : '<h3>' + esc(T(f)) + '</h3>') +
    '<p class="meta">' + line.map(x => x.startsWith('<') ? x : esc(x)).join(' · ') + '</p>' +
    (m && m.genres.length ? '<div class="tags">' + m.genres.map(g => '<span>' + esc(g) + '</span>').join('') + '</div>' : '') +
    (m && m.overview ? '<p class="over">' + esc(m.overview) + '</p>' : '<p class="over">' + (desk && !m ? 'Pas encore d’infos pour ce film. Si Blush s’est trompé ou n’a rien trouvé, utilise « Corriger le film ».' : '') + '</p>') +
    (m && m.director.length ? '<p class="cred">Réalisation : <b>' + esc(m.director.join(', ')) + '</b></p>' : '') +
    (m && m.cast.length ? '<p class="cred">Avec : <b>' + esc(m.cast.join(', ')) + '</b></p>' : '') +
    (pr && pr.audios.length > 1 ? '<div class="langs"><span>Langue</span>' + pr.audios.map(a => '<button data-alang="' + a.i + '" aria-pressed="' + (a.i === pickAudio(pr)) + '">' + esc(langName(a.lang) || 'Piste ' + (a.i + 1)) + (a.title ? ' (' + esc(a.title) + ')' : '') + '</button>').join('') + '</div>' : (langs ? '<p class="cred">Audio : <b>' + esc(langs) + '</b></p>' : '')) +
    (f.extSubs.length || (pr && pr.subs.some(s => s.text)) ? '<p class="cred">Sous-titres disponibles, à choisir pendant la lecture</p>' : '') +
    '<p class="cred">Ajouté le ' + esc(fmtDate(f.added)) + (p ? ' · arrêté à ' + fmtTime(p.t) : '') + '</p>' +
    '<div class="acts" style="margin-top:20px"><button class="btn pri" data-play="' + esc(f.id) + '">' + ICON.play + (p ? 'Reprendre' : 'Lecture') + '</button>' +
    (p ? '<button class="btn sec" data-act="restart">Depuis le début</button>' : '') +
    (desk && m && m.trailer ? '<button class="btn sec" data-act="trailer">Bande-annonce</button>' : '') +
    '<button class="btn sec" data-act="watched">' + (watched[f.path] ? 'Marquer non vu' : 'Marquer comme vu') + '</button>' +
    (desk ? '<button class="btn sec" data-act="external">Mon lecteur</button><button class="btn sec" data-act="reveal">Afficher dans le dossier</button><button class="btn sec" data-act="poster">Changer l’image</button><button class="btn sec" data-act="fix">Corriger le film</button>' : '') +
    '</div>' +
    (saga.length >= 2 ? '<div class="saga"><h4>' + esc(meta(f).collection.name) + '</h4><div class="track">' + saga.map(card).join('') + '</div></div>' : '') +
    '<p class="path desk-only">' + esc(f.path) + '</p></div>';
  $('#detail').classList.add('on');
  $('#sheet').scrollTop = 0;
}
function openFix(f) {
  current = f;
  $('#sheet').innerHTML = '<button class="icon x" data-close aria-label="Fermer">' + ICON.close + '</button><div class="fix"><h3>Corriger le film</h3><p class="meta">Fichier : ' + esc(f.name) + '</p>' +
    '<div class="pickrow"><input id="fixQ" class="field" type="search" value="' + esc(f.ptitle) + '" aria-label="Titre à chercher"><button class="btn pri" id="fixGo">Chercher</button></div><div class="fix-grid" id="fixRes"></div>' +
    '<div class="acts" style="margin-top:18px"><button class="btn sec" data-act="unfix">Ce n’est pas un film connu</button></div></div>';
  const go = async () => {
    const res = $('#fixRes'); res.innerHTML = '<p class="meta">Recherche…</p>';
    try {
      const list = await api.tmdbSearch($('#fixQ').value.trim());
      res.innerHTML = list.length ? list.map(r => '<button data-tmdb="' + r.id + '">' + (r.poster ? '<img alt="" src="' + esc(r.poster) + '">' : '<div class="ph"></div>') + '<p>' + esc(r.title) + (r.year ? ' (' + esc(r.year) + ')' : '') + '</p></button>').join('') : '<p class="meta">Aucun résultat.</p>';
    } catch (e) { res.innerHTML = '<p class="meta">Recherche impossible (connexion ou clé TMDB).</p>'; }
  };
  $('#fixGo').onclick = go;
  $('#fixQ').onkeydown = e => { if (e.key === 'Enter') go(); };
  go();
}

// ---------- toast / banner ----------
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }
let updBanner = null;
function banner(text, label, fn) {
  const b = $('#banner'), btn = $('#bannerBtn');
  if (!text && updBanner) [text, label, fn] = updBanner;
  if (!text) { b.classList.remove('on'); return; }
  $('#bannerTx').textContent = text; b.classList.add('on');
  btn.hidden = !label; if (label) { btn.textContent = label; btn.onclick = fn; }
}
function closeAll() { document.querySelectorAll('.ov').forEach(o => o.classList.remove('on')); current = null; }

// ---------- library ----------
let scanning = false;
async function scan() {
  if (!api || scanning) return;
  scanning = true;
  try {
    const r = await api.scan(desk ? dir : undefined);
    if (!r.ok) { banner('Impossible de lire le dossier ' + dir + ' (' + r.error + ').', desk ? 'Choisir un dossier' : '', pickDir); return; }
    banner('');
    Object.assign(metas, r.metas || {});
    const nsig = r.films.map(f => f.path + f.poster + f.thumb + !!f.probe).sort().join('|');
    if (nsig === sig) return;
    const before = new Set(films.map(f => f.path));
    const firstScan = sig === null;
    films = r.films.map(f => Object.assign(f, parse(f.name)));
    sig = nsig;
    render();
    const fresh = firstScan ? [] : films.filter(f => !before.has(f.path));
    if (fresh.length === 1) toast('Nouveau film : ' + T(fresh[0]));
    else if (fresh.length > 1) toast(fresh.length + ' nouveaux films ajoutés');
  } finally { scanning = false; }
}

// ---------- hover preview ----------
let hovering = false, hoverT = 0;
document.addEventListener('mouseover', e => {
  const c = e.target.closest('.card');
  if (!c || c.contains(e.relatedTarget)) return;
  hovering = true;
  clearTimeout(hoverT);
  hoverT = setTimeout(() => {
    const f = films.find(x => x.id === c.dataset.id);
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
  const c = e.target.closest('.card');
  if (!c || c.contains(e.relatedTarget)) return;
  hovering = false;
  clearTimeout(hoverT);
  const v = c.querySelector('.pv');
  if (v) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }
});

// ---------- player ----------
const P = { cast: null, el: $('#player'), v: $('#vid'), film: null, pr: null, mode: 'direct', offset: 0, dur: 0, audio: 0, enc: false, forceStream: false, cues: [], subKey: 'off', saveT: 0, idleT: 0, checkT: 0, nextT: 0, raf: 0, dragging: false, loadId: 0 };
P.v.volume = store.get('volume', 1);
P.v.muted = store.get('muted', false);
const cur = () => P.cast ? P.cast.offset + (P.cast.time || 0) : P.mode === 'direct' ? P.v.currentTime : P.offset + P.v.currentTime;
const dur = () => P.dur || (isFinite(P.v.duration) ? P.v.duration : 0);

function saveProgress(final) {
  const f = P.film; if (!f) return;
  const t = cur(), d = dur();
  if (!d) return;
  if (t > d * 0.93) {
    delete progress[f.id];
    if (!watched[f.path]) { watched[f.path] = Date.now(); saveP('watched'); }
  } else if (t > 20) progress[f.id] = { t, d, at: Date.now() };
  saveP('progress');
  if (final) render();
}
function pickAudio(pr) {
  if (!pr.audios.length) return 0;
  const want = prefs.audioLang;
  if (want) { const a = pr.audios.find(x => (x.lang || '').toLowerCase() === want || x.title.toLowerCase() === want); if (a) return a.i; }
  const fr = pr.audios.find(x => isFr(x.lang) || /\bvf/i.test(x.title));
  if (fr) return fr.i;
  const d = pr.audios.find(x => x.def);
  return d ? d.i : 0;
}
async function openPlayer(f, fromStart) {
  if (!api) return;
  const keepCast = P.cast && P.cast.device;
  if (keepCast) { P.cast = null; }
  closeAll();
  P.film = f; P.forceStream = false; P.enc = false; P.cues = []; P.subKey = 'off';
  seen[f.path] = Date.now(); saveP('seen');
  $('#pTitle').textContent = T(f);
  $('#pSub').textContent = [Y(f), meta(f) && meta(f).runtime ? fmtRun(meta(f).runtime) : ''].filter(Boolean).join(' · ');
  $('#pMsg').hidden = true; $('#pMenu').hidden = true; $('#pNext').hidden = true; $('#subs').innerHTML = '';
  P.el.hidden = false; $('#spin').hidden = false;
  wake();
  try { P.pr = f.probe || (f.probe = await api.probe(f.path)); }
  catch (e) { $('#spin').hidden = true; return showMsg('Blush n’arrive pas à lire ce fichier.'); }
  if (P.film !== f) return;
  P.dur = P.pr.duration || 0;
  P.audio = pickAudio(P.pr);
  P.enc = !P.pr.vcopy;
  const p = progress[f.id];
  const start = p && !fromStart && p.t < P.dur - 5 ? p.t : 0;
  if (start) toast('Reprise à ' + fmtTime(start));
  autoSubs();
  if (keepCast) startCast(keepCast, start); else load(start);
  loop();
}
async function load(t) {
  const f = P.film, pr = P.pr, id = ++P.loadId;
  const direct = pr.direct && P.audio === (pr.audios[0] ? pr.audios[0].i : 0) && !P.forceStream;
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
  } else {
    P.mode = 'stream';
    const k = P.enc ? t : await api.keyframe(f.path, t).catch(() => Math.max(0, t - 5));
    if (id !== P.loadId) return;
    P.offset = k;
    P.v.src = URLS.stream(f.path, { t: k, a: P.audio, enc: P.enc, vc: pr.vcodec === 'hevc' ? 'hevc' : '' });
    P.v.play().catch(() => {});
  }
}
function closePlayer() {
  saveProgress(true);
  if (P.cast) { desk.cast('stop'); P.cast = null; $('#castOv').hidden = true; P.el.classList.remove('casting'); $('#pCast').classList.remove('on'); }
  $('#pCastMenu').hidden = true;
  clearTimeout(P.checkT); clearInterval(P.nextT); cancelAnimationFrame(P.raf);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  P.v.pause(); P.v.removeAttribute('src'); P.v.load();
  api && api.stopStreams && api.stopStreams();
  P.el.hidden = true; P.film = null; P.loadId++;
}
function showMsg(text) { $('#pMsgTx').textContent = text; $('#pMsg').hidden = false; P.el.classList.remove('idle'); $('#spin').hidden = true; }
function wake() {
  P.el.classList.remove('idle');
  clearTimeout(P.idleT);
  P.idleT = setTimeout(() => { if (!P.v.paused && $('#pMsg').hidden && $('#pMenu').hidden && $('#pCastMenu').hidden && $('#pNext').hidden) P.el.classList.add('idle'); }, 2800);
}
function paintPlayer() {
  const d = dur(), t = Math.min(P.dragging !== false ? P.dragging : cur(), d || Infinity);
  const done = d ? Math.min(100, t / d * 100) : 0;
  $('#done').style.width = done + '%'; $('#knob').style.left = done + '%';
  let b = 0; const v = P.v; for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 1) b = v.buffered.end(i);
  b += P.mode === 'stream' ? P.offset : 0;
  $('#buf').style.width = (d ? Math.min(100, b / d * 100) : 0) + '%';
  $('#pTime').textContent = fmtTime(t) + ' / ' + fmtTime(d);
}
function paintButtons() {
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
function seekTo(t) {
  const d = dur();
  t = Math.max(0, Math.min(d ? d - 1 : t, t));
  if (P.cast) { if (P.cast.direct) { P.cast.time = t; desk.cast('seek', t); } else castLoadAt(t); paintPlayer(); }
  else if (P.mode === 'direct') P.v.currentTime = t; else load(t);
  wake();
}
const toggle = () => { if (P.cast) { desk.cast(P.cast.state === 'PLAYING' || P.cast.state === 'BUFFERING' ? 'pause' : 'play'); return; } if (P.v.paused) P.v.play().catch(() => {}); else P.v.pause(); };
const fullscreen = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else P.el.requestFullscreen().catch(() => {}); };

// subtitles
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
let lastCue = null;
function loop() {
  cancelAnimationFrame(P.raf);
  const tick = () => {
    if (!P.film) return;
    if (P.cues.length) {
      const t = cur();
      const c = P.cues.find(x => x.s <= t && x.e >= t) || null;
      if (c !== lastCue) { lastCue = c; $('#subs').innerHTML = c ? cueHtml(c.text) : ''; }
    } else if (lastCue) { lastCue = null; $('#subs').innerHTML = ''; }
    P.raf = requestAnimationFrame(tick);
  };
  P.raf = requestAnimationFrame(tick);
}
function subOptions() {
  const f = P.film, pr = P.pr, out = [];
  for (const s of f.extSubs || []) out.push({ key: 'x:' + s.path, label: (langName(s.label) || s.label || 'Fichier') + ' (fichier ' + s.fmt + ')', spec: { type: 'ext', path: s.path }, lang: s.label });
  for (const s of (pr && pr.subs) || []) if (s.text) out.push({ key: 'e:' + s.i, label: (langName(s.lang) || 'Piste ' + (s.i + 1)) + (s.title ? ' (' + s.title + ')' : '') + (s.forced ? ' · forcés' : ''), spec: { type: 'emb', i: s.i }, lang: s.lang, forced: s.forced });
  return out;
}
function autoSubs() {
  const want = prefs.subLang;
  if (!want || want === 'off') return;
  const o = subOptions().find(x => (x.lang || '').toLowerCase() === want && !x.forced);
  if (o) setSub(o.key, true);
}
async function setSub(key, silent) {
  P.subKey = key; P.cues = []; $('#subs').innerHTML = '';
  if (!silent) { prefs.subLang = key === 'off' ? 'off' : ((subOptions().find(x => x.key === key) || {}).lang || '').toLowerCase(); saveP('prefs'); }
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
    (subs.length ? '' : '<p class="psub">Aucun sous-titre texte. Ajoute un .srt au même nom que le film.</p>');
}
function showNext(n) {
  const box = $('#pNext');
  let left = 10;
  box.innerHTML = art(n, '', heroImg(n)) + '<div class="in"><p>Film suivant · <span id="nCount">10</span> s</p><h4>' + esc(T(n)) + '</h4><div class="acts"><button class="btn pri" id="nGo">' + ICON.play + 'Lancer</button><button class="btn sec" id="nNo">Annuler</button></div></div>';
  box.hidden = false; P.el.classList.remove('idle');
  clearInterval(P.nextT);
  P.nextT = setInterval(() => { left--; const c = $('#nCount'); if (c) c.textContent = left; if (left <= 0) { clearInterval(P.nextT); openPlayer(n, true); } }, 1000);
  $('#nGo').onclick = () => { clearInterval(P.nextT); openPlayer(n, true); };
  $('#nNo').onclick = () => { clearInterval(P.nextT); box.hidden = true; };
}

P.v.addEventListener('timeupdate', () => { if (P.dragging === false) paintPlayer(); if (Date.now() - P.saveT > 5000) { P.saveT = Date.now(); saveProgress(false); } });
P.v.addEventListener('progress', paintPlayer);
P.v.addEventListener('playing', () => { $('#spin').hidden = true; });
P.v.addEventListener('waiting', () => { $('#spin').hidden = false; });
P.v.addEventListener('canplay', () => { $('#spin').hidden = true; });
['play', 'pause', 'volumechange'].forEach(ev => P.v.addEventListener(ev, () => { paintButtons(); wake(); }));
P.v.addEventListener('volumechange', () => { store.set('volume', P.v.volume); store.set('muted', P.v.muted); });
P.v.addEventListener('ended', () => {
  const f = P.film; if (!f) return;
  if (P.mode === 'stream' && dur() && cur() < dur() - 30) { load(cur()); return; }
  saveProgress(true);
  const n = nextOf(f);
  if (n) showNext(n); else { closePlayer(); toast('Film terminé'); }
});
P.v.addEventListener('error', () => {
  if (!P.film || !P.v.getAttribute('src')) return;
  const t = cur();
  if (P.mode === 'direct') { P.forceStream = true; load(t); }
  else if (!P.enc) { P.enc = true; load(t); }
  else showMsg('Ce fichier ne peut pas être lu dans Blush.' + (desk ? ' Ouvre-le avec ton lecteur (VLC).' : ''));
});
P.v.addEventListener('click', () => { if (!$('#pMenu').hidden) { $('#pMenu').hidden = true; return; } toggle(); });
P.v.addEventListener('dblclick', fullscreen);
P.el.addEventListener('mousemove', wake);
P.el.addEventListener('touchstart', wake, { passive: true });
$('#pPlay').onclick = toggle;
$('#pBk').onclick = () => seekTo(cur() - 10);
$('#pFw').onclick = () => seekTo(cur() + 10);
$('#pMute').onclick = () => { if (P.cast) { P.cast.muted = !P.cast.muted; desk.cast('mute', P.cast.muted); paintButtons(); return; } P.v.muted = !P.v.muted; if (!P.v.muted && P.v.volume === 0) P.v.volume = 0.5; };
$('#pVol').oninput = e => { if (P.cast) { P.cast.volume = Number(e.target.value); desk.cast('volume', P.cast.volume); return; } P.v.volume = Number(e.target.value); P.v.muted = P.v.volume === 0; };
$('#pFull').onclick = fullscreen;
$('#pBack').onclick = closePlayer;
$('#pLang').onclick = () => { buildMenu(); $('#pMenu').hidden = !$('#pMenu').hidden; wake(); };
$('#pMenu').addEventListener('click', e => {
  const a = e.target.closest('[data-audio]'), s = e.target.closest('[data-sub]');
  if (a) {
    const i = Number(a.dataset.audio);
    if (i !== P.audio) { const tr = P.pr.audios.find(x => x.i === i); prefs.audioLang = (tr.lang || tr.title || '').toLowerCase(); saveP('prefs'); P.audio = i; reload(cur()); toast('Audio : ' + (langName(tr.lang) || 'piste ' + (i + 1))); }
    buildMenu();
  } else if (s) setSub(s.dataset.sub);
});
const external = () => { const f = P.film; if (!f || !desk) return; P.v.pause(); desk.openExternal(f.path).then(err => { if (err) toast(err); }); };
$('#pOut').onclick = external;
$('#pExt').onclick = external;
$('#pMsgClose').onclick = () => { $('#pMsg').hidden = true; };
const seekEl = $('#seek');
const seekAt = e => { const r = seekEl.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
seekEl.addEventListener('pointerdown', e => { seekEl.setPointerCapture(e.pointerId); P.dragging = seekAt(e) * dur(); paintPlayer(); });
seekEl.addEventListener('pointermove', e => {
  const x = seekAt(e), tip = $('#tip'); tip.style.left = x * 100 + '%'; tip.textContent = fmtTime(x * dur());
  if (P.dragging !== false) { P.dragging = x * dur(); paintPlayer(); }
});
const endDrag = () => { if (P.dragging === false) return; const t = P.dragging; P.dragging = false; seekTo(t); };
seekEl.addEventListener('pointerup', endDrag);
seekEl.addEventListener('pointercancel', () => { P.dragging = false; });


// ---------- Chromecast ----------
function reload(t) { if (P.cast) castLoadAt(t); else load(t); }
async function openCastMenu() {
  const box = $('#pCastMenu'), list = $('#mCast');
  $('#pMenu').hidden = true;
  if (!box.hidden) { box.hidden = true; return; }
  box.hidden = false; wake();
  list.innerHTML = '<p class="psub">Recherche des appareils sur ton Wi-Fi…</p>';
  const devs = await desk.cast('discover').catch(() => []);
  P.devs = devs;
  list.innerHTML = (P.cast ? '<button data-caststop="1">Arrêter la diffusion</button>' : '') +
    (devs.length ? devs.map((d, i) => '<button data-dev="' + i + '" role="menuitemradio" aria-checked="' + !!(P.cast && P.cast.device.ip === d.ip) + '">' + esc(d.name) + (d.model ? ' <small>' + esc(d.model) + '</small>' : '') + '</button>').join('')
      : '<p class="psub">Aucun Chromecast trouvé. Vérifie que la télé est allumée et sur le même Wi-Fi que le PC, et que Windows autorise Blush sur le réseau privé.</p>');
}
$('#pCast').onclick = openCastMenu;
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
  const direct = pr.direct && ['mp4', 'm4v', 'webm'].includes(ext) && P.audio === first && pr.vcodec !== 'hevc';
  const enc = !pr.vcopy || pr.vcodec === 'hevc';
  const k = direct || enc ? t : await api.keyframe(f.path, t).catch(() => Math.max(0, t - 5));
  if (id !== P.loadId || P.cast !== c) return;
  c.direct = direct; c.offset = direct ? 0 : k; c.time = direct ? t : 0;
  const so = P.subKey !== 'off' ? subOptions().find(x => x.key === P.subKey) : null;
  const m = meta(f);
  try {
    await desk.cast('load', { device: c.device, path: f.path, t: direct ? t : k, a: P.audio, enc, direct, title: T(f), image: m && (m.backdropHd || m.backdrop) || f.thumb || '', sub: so ? so.spec : null, subName: so ? so.label : '', subLang: so ? (so.lang || 'fr').slice(0, 2) : '' });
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
    saveProgress(true);
    const n = nextOf(f);
    if (n) showNext(n); else { closePlayer(); toast('Film terminé'); }
  } else if (s.state === 'IDLE' && s.idle === 'ERROR') { toast('La télé n’a pas pu lire ce film'); stopCast(true); }
});

// ---------- profiles ----------
function avatarHtml(p, cls) {
  const s = SWATCH[p.color % SWATCH.length];
  return '<span class="avatar ' + (cls || '') + '" style="--c1:' + s[0] + ';--c2:' + s[1] + '">' + esc((p.name || '?').charAt(0).toUpperCase()) + '</span>';
}
let manage = false, editing = null, editColor = 0;
function showWho() {
  closePlayer(); closeAll();
  if (!profiles.length) return editProfile(null);
  const who = $('#who');
  who.classList.toggle('manage', manage);
  $('#whoTitle').textContent = manage ? 'Gérer les profils' : 'Qui regarde ?';
  $('#whoManage').textContent = manage ? 'Terminé' : 'Gérer les profils';
  $('#whoGrid').innerHTML = profiles.map(p => '<button data-prof="' + esc(p.id) + '">' + avatarHtml(p) + esc(p.name) + '</button>').join('') +
    (profiles.length < 6 ? '<button data-prof="new"><span class="avatar add">' + ICON.plus + '</span>Ajouter</button>' : '');
  who.hidden = false;
}
function editProfile(p) {
  editing = p; editColor = p ? p.color : profiles.length % SWATCH.length;
  $('#profTitle').textContent = p ? 'Modifier le profil' : (profiles.length ? 'Nouveau profil' : 'Bienvenue sur Blush, crée ton profil');
  $('#profName').value = p ? p.name : '';
  $('#profDel').hidden = !p || profiles.length < 2;
  $('#profClose').hidden = !profiles.length;
  paintSwatches();
  $('#profEdit').classList.add('on');
  setTimeout(() => $('#profName').focus(), 50);
}
function paintSwatches() { $('#swatches').innerHTML = SWATCH.map((s, i) => '<button data-sw="' + i + '" aria-label="Couleur ' + (i + 1) + '" aria-pressed="' + (i === editColor) + '" style="background:linear-gradient(150deg,' + s[0] + ',' + s[1] + ')"></button>').join(''); }
$('#swatches').addEventListener('click', e => { const b = e.target.closest('[data-sw]'); if (b) { editColor = Number(b.dataset.sw); paintSwatches(); } });
$('#profSave').onclick = () => {
  const name = $('#profName').value.trim();
  if (!name) { $('#profName').focus(); return; }
  if (editing) { editing.name = name; editing.color = editColor; }
  else {
    const p = { id: 'p' + Date.now().toString(36), name, color: editColor };
    if (!profiles.length) {
      // carry over the v1 history into the first profile
      for (const k of ['progress', 'seen', 'watched']) { const old = store.get(k, null); if (old) { store.set('pr.' + p.id + '.' + k, old); store.del(k); } }
    }
    profiles.push(p);
    if (profiles.length === 1) { store.set('profiles', profiles); $('#profEdit').classList.remove('on'); return selectProfile(p.id); }
  }
  store.set('profiles', profiles);
  $('#profEdit').classList.remove('on');
  if (me) paintMe();
  showWho();
};
$('#profDel').onclick = () => {
  if (!editing || profiles.length < 2) return;
  const id = editing.id;
  profiles = profiles.filter(p => p.id !== id);
  for (const k of ['progress', 'seen', 'watched', 'prefs']) store.del('pr.' + id + '.' + k);
  store.set('profiles', profiles);
  if (me && me.id === id) me = null;
  $('#profEdit').classList.remove('on');
  showWho();
};
$('#profClose').onclick = () => $('#profEdit').classList.remove('on');
$('#profName').onkeydown = e => { if (e.key === 'Enter') $('#profSave').click(); };
$('#whoManage').onclick = () => { manage = !manage; showWho(); };
$('#whoGrid').addEventListener('click', e => {
  const b = e.target.closest('[data-prof]'); if (!b) return;
  if (b.dataset.prof === 'new') return editProfile(null);
  const p = profiles.find(x => x.id === b.dataset.prof);
  if (manage) editProfile(p); else selectProfile(p.id);
});
function paintMe() { const b = $('#meBtn'); const s = SWATCH[me.color % SWATCH.length]; b.style.setProperty('--c1', s[0]); b.style.setProperty('--c2', s[1]); b.textContent = me.name.charAt(0).toUpperCase(); b.title = me.name; }
function selectProfile(id) {
  me = profiles.find(p => p.id === id);
  if (!me) return showWho();
  manage = false;
  store.set('lastProfile', id);
  loadProfileData(); paintMe();
  $('#who').hidden = true;
  render();
  window.scrollTo(0, 0);
}
$('#meBtn').onclick = showWho;
$('#switchProfile').onclick = showWho;

// ---------- settings ----------
async function pickDir() {
  if (!desk) return;
  const p = await desk.pickFolder(dir);
  if (!p) return;
  dir = p; $('#dirIn').value = dir; sig = null; films = []; render(); await scan(); toast('Dossier enregistré');
}
async function openSettings() {
  $('#dirIn').value = dir;
  $('#settings').classList.add('on');
  if (!desk) return;
  const s = await desk.settings();
  $('#keyIn').placeholder = s.tmdbKey === 'perso' ? 'Ta clé perso est utilisée' : 'Clé intégrée utilisée';
  paintLan(s.lan, s.lanUrl);
  paintRemote(s);
}
const REM = { on: 'Connecté', connecting: 'Connexion…', error: 'Erreur', off: 'Désactivé' };
function paintRemote(s) {
  const on = !!s.remote;
  $('#remTog').setAttribute('aria-checked', String(on || $('#remBox').dataset.open === '1'));
  $('#remTx').textContent = on ? (REM[s.remoteStatus || s.status] || 'Activé') + (s.remoteError || s.error ? ' : ' + (s.remoteError || s.error) : '') : 'Désactivé';
  $('#remBox').hidden = on || $('#remBox').dataset.open !== '1';
  if (s.remoteUrl != null) $('#remUrl').value = s.remoteUrl;
  const info = $('#remInfo');
  info.hidden = !on;
  info.textContent = on && s.remoteUrl ? 'Ta copine ouvre ' + s.remoteUrl + ' et se connecte avec son email. Le PC doit rester allumé avec Blush ouvert.' : '';
}
$('#remTog').onclick = async () => {
  const s = await desk.settings();
  if (s.remote) { $('#remBox').dataset.open = '0'; paintRemote(await desk.setRemote(false).then(() => desk.settings())); return; }
  $('#remBox').dataset.open = $('#remBox').dataset.open === '1' ? '0' : '1';
  if (s.hasToken && $('#remBox').dataset.open === '1' && s.remoteUrl) { $('#remBox').dataset.open = '0'; await desk.setRemote(true, '', s.remoteUrl); }
  paintRemote(await desk.settings());
};
$('#remSave').onclick = async () => {
  const tok = $('#remToken').value.trim(), url = $('#remUrl').value.trim();
  if (!tok) { $('#remToken').focus(); return; }
  if (!/^https:\/\//.test(url)) { $('#remUrl').focus(); toast('L\u2019adresse doit commencer par https://'); return; }
  $('#remBox').dataset.open = '0'; $('#remToken').value = '';
  await desk.setRemote(true, tok, url);
  paintRemote(await desk.settings());
};
function paintLan(on, url) {
  $('#lanTog').setAttribute('aria-checked', String(!!on));
  $('#lanTx').textContent = on ? 'Activé' : 'Désactivé';
  $('#lanBox').hidden = !on || !url;
  if (on && url) {
    $('#lanUrl').textContent = url;
    try { const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make(); $('#qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) { $('#qr').innerHTML = ''; }
  }
}
$('#lanTog').onclick = async () => {
  const on = $('#lanTog').getAttribute('aria-checked') !== 'true';
  const r = await desk.setLan(on);
  paintLan(r.lan, r.lanUrl);
  if (on && !r.lan) toast('Le partage n’a pas pu démarrer (port 8686 occupé ?)');
};
$('#saveKey').onclick = async () => { await desk.setTmdbKey($('#keyIn').value); $('#keyIn').value = ''; toast('Clé enregistrée, mise à jour des infos…'); openSettings(); };
$('#pickDir').addEventListener('click', pickDir);
$('#openDir').addEventListener('click', () => { if (desk) desk.openFolder(dir); });
$('#resetProgress').addEventListener('click', () => { progress = {}; seen = {}; watched = {}; saveP('progress'); saveP('seen'); saveP('watched'); render(); toast('Historique effacé'); });

// ---------- global events ----------
document.addEventListener('click', async e => {
  const al = e.target.closest('[data-alang]');
  if (al && current && current.probe) {
    const tr = current.probe.audios.find(x => x.i === Number(al.dataset.alang));
    prefs.audioLang = (tr.lang || tr.title || '').toLowerCase(); saveP('prefs');
    openDetail(current); toast('Langue : ' + (langName(tr.lang) || tr.title || 'piste ' + (tr.i + 1)));
    return;
  }
  const tm = e.target.closest('[data-tmdb]');
  if (tm && current) {
    const f = current;
    tm.disabled = true;
    try { metas[f.path] = await desk.tmdbSet(f.path, Number(tm.dataset.tmdb)); render(); openDetail(f); toast('Film corrigé'); } catch (err) { toast('Impossible de récupérer ce film'); }
    return;
  }
  const t = e.target.closest('[data-play],[data-id],[data-scroll],[data-close],[data-act]');
  if (!t) { if (e.target.classList.contains('ov') && e.target.id !== 'profEdit') closeAll(); return; }
  const find = id => films.find(f => f.id === id);
  if (t.dataset.play) { const f = find(t.dataset.play); if (f) openPlayer(f, false); }
  else if (t.dataset.id) { const f = find(t.dataset.id); if (f) openDetail(f); }
  else if (t.dataset.scroll) { const tr = t.closest('.row').querySelector('.track'); tr.scrollBy({ left: Number(t.dataset.scroll) * tr.clientWidth * 0.85, behavior: 'smooth' }); }
  else if ('close' in t.dataset) closeAll();
  else if (t.dataset.act === 'settings') openSettings();
  else if (t.dataset.act === 'opendir') { if (desk) desk.openFolder(dir); }
  else if (!current) return;
  else if (t.dataset.act === 'restart') openPlayer(current, true);
  else if (t.dataset.act === 'trailer') { const m = meta(current); if (m && m.trailer) desk.openUrl('https://www.youtube.com/watch?v=' + m.trailer); }
  else if (t.dataset.act === 'external') { const err = await desk.openExternal(current.path); seen[current.path] = Date.now(); saveP('seen'); if (err) toast(err); }
  else if (t.dataset.act === 'reveal') desk.reveal(current.path);
  else if (t.dataset.act === 'fix') openFix(current);
  else if (t.dataset.act === 'unfix') { const f = current; metas[f.path] = await desk.tmdbSet(f.path, 0); render(); openDetail(f); }
  else if (t.dataset.act === 'poster') {
    const f = current;
    const r = await desk.pickPoster(f.path, f.poster).catch(err => { toast('Image non enregistrée : ' + err.message); return null; });
    if (r) { closeAll(); sig = null; await scan(); toast('Image mise à jour'); }
  }
  else if (t.dataset.act === 'watched') {
    if (watched[current.path]) delete watched[current.path]; else { watched[current.path] = Date.now(); delete progress[current.id]; saveP('progress'); }
    saveP('watched'); const f = current; render(); openDetail(f);
  }
});
document.addEventListener('keydown', e => {
  if (!P.el.hidden) {
    if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
    const k = e.key;
    if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); }
    else if (k === 'ArrowLeft') { e.preventDefault(); seekTo(cur() - 10); }
    else if (k === 'ArrowRight') { e.preventDefault(); seekTo(cur() + 10); }
    else if (k === 'ArrowUp') { e.preventDefault(); P.v.muted = false; P.v.volume = Math.min(1, P.v.volume + 0.1); }
    else if (k === 'ArrowDown') { e.preventDefault(); P.v.volume = Math.max(0, P.v.volume - 0.1); }
    else if (k === 'f') fullscreen();
    else if (k === 'm') P.v.muted = !P.v.muted;
    else if (k === 's' || k === 'l') { $('#pLang').click(); }
    else if (k === 'Escape' && !document.fullscreenElement) { if (!$('#pMenu').hidden) $('#pMenu').hidden = true; else closePlayer(); }
    return;
  }
  if (e.key === 'Escape') closeAll();
  if ((e.ctrlKey && e.key === 'f') || (e.key === '/' && e.target.tagName !== 'INPUT')) { e.preventDefault(); $('#q').focus(); }
});
window.addEventListener('beforeunload', () => saveProgress(false));
$('#q').addEventListener('input', e => { query = e.target.value.trim(); render(); });
$('#home').addEventListener('click', e => { e.preventDefault(); $('#q').value = ''; query = ''; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
$('#openSet').addEventListener('click', openSettings);

// ---------- boot ----------
async function boot() {
  paintButtons();
  if (!api) { banner('Ouvre Blush depuis l’application.'); return; }
  dir = await api.defaultDir();
  if (desk) {
    desk.on('library-changed', () => scan());
    desk.on('film-updated', u => { const f = films.find(x => x.id === u.id); if (!f) return; if (u.probe) f.probe = u.probe; if (u.thumb) { f.thumb = u.thumb; f.thumbV = Date.now(); scheduleRender(); } });
    desk.on('meta-updated', u => { metas[u.path] = u.meta; scheduleRender(); if (current && current.path === u.path && $('#detail').classList.contains('on')) openDetail(current); });
    desk.on('tmdb-error', msg => toast(msg + ' : vérifie la clé dans les réglages'));
    const showUpdate = u => { if (u) { updBanner = ['Blush ' + u.version + ' est prête à être installée.', 'Mettre à jour maintenant', () => desk.installUpdate()]; banner(''); } };
    desk.on('update-ready', showUpdate);
    desk.on('remote-status', () => { if ($('#settings').classList.contains('on')) desk.settings().then(paintRemote); });
    desk.updateStatus().then(showUpdate).catch(() => {});
    desk.version().then(v => { const el = $('#ver'); if (el) el.textContent = 'Blush ' + v; }).catch(() => {});
  }
  const last = store.get('lastProfile', null);
  if (profiles.length === 1) selectProfile(profiles[0].id);
  else if (profiles.length && isWeb && last && profiles.find(p => p.id === last)) selectProfile(last);
  else showWho();
  await scan();
  if (!desk) setInterval(scan, 20000);
  else { setInterval(scan, 30000); window.addEventListener('focus', scan); }
}
boot();
})();
