const { app, BrowserWindow, protocol, ipcMain, shell, dialog, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const http = require('http');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { Readable } = require('stream');

// ---------- constants ----------
const VIDEO = /\.(mp4|mkv|avi|mov|m4v|webm|wmv|flv|ts|m2ts|mpe?g|divx|ogv)$/i;
const IMG = /\.(jpe?g|png|webp)$/i;
const SUB = /\.(srt|vtt|ass|ssa)$/i;
const FOLDER_ART = /^(poster|folder|cover)\.(jpe?g|png|webp)$/i;
const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', mkv: 'video/x-matroska', webm: 'video/webm', mov: 'video/quicktime', avi: 'video/x-msvideo', wmv: 'video/x-ms-wmv', flv: 'video/x-flv', ts: 'video/mp2t', mpg: 'video/mpeg', mpeg: 'video/mpeg', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml' };
const DIRECT_CONTAINERS = ['mp4', 'm4v', 'mov', 'webm', 'mkv'];
const DIRECT_VIDEO = ['h264', 'vp8', 'vp9', 'av1', 'hevc'];
const DIRECT_AUDIO = ['aac', 'mp3', 'opus', 'vorbis', 'flac'];
const COPY_VIDEO = ['h264', 'hevc', 'vp9', 'av1'];
const TEXT_SUBS = ['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'mov_text', 'text'];
const LAN_PORT = 8686;

const isWin = process.platform === 'win32';
const BIN = app.isPackaged ? path.join(process.resourcesPath, 'bin') : null;
const FFMPEG = BIN ? path.join(BIN, isWin ? 'ffmpeg.exe' : 'ffmpeg') : 'ffmpeg';
const FFPROBE = BIN ? path.join(BIN, isWin ? 'ffprobe.exe' : 'ffprobe') : 'ffprobe';
const CLOUDFLARED = BIN ? path.join(BIN, isWin ? 'cloudflared.exe' : 'cloudflared') : 'cloudflared';

protocol.registerSchemesAsPrivileged([
  { scheme: 'media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, bypassCSP: true } }
]);
if (!app.requestSingleInstanceLock()) app.quit();

let win = null, watcher = null, watchTimer = null, lanServer = null;
let currentDir = '';
let films = [];
const ud = (...p) => path.join(app.getPath('userData'), ...p);

// ---------- small json stores ----------
function loadJson(file, def) { try { return JSON.parse(fs.readFileSync(ud(file), 'utf8')); } catch (e) { return def; } }
const saveTimers = {};
function saveJson(file, data) {
  clearTimeout(saveTimers[file]);
  saveTimers[file] = setTimeout(() => { fsp.mkdir(ud(), { recursive: true }).then(() => fsp.writeFile(ud(file), JSON.stringify(data))).catch(() => {}); }, 400);
}
let secrets = {};
try { secrets = require('./secrets.json'); } catch (e) {}
let config = {};
let probes = {};
let metas = {};

const defaultDir = () => {
  const local = path.join(app.getPath('home'), 'Documents', 'Films');
  return fs.existsSync(local) ? local : path.join(app.getPath('documents'), 'Films');
};
const tmdbToken = () => (config.tmdbToken || secrets.tmdbToken || '').trim();
const keyOf = p => p.toLowerCase();
const idOf = p => crypto.createHash('sha1').update(p.toLowerCase()).digest('hex').slice(0, 16);

// Only files inside the films folder or Blush's own data can be served
function allowed(p) {
  if (!p) return false;
  const r = path.resolve(p).toLowerCase();
  const roots = [currentDir, ud()].filter(Boolean).map(x => path.resolve(x).toLowerCase() + path.sep);
  return roots.some(root => r.startsWith(root));
}

// ---------- title parsing ----------
function parseName(name) {
  const base = name.replace(/\.[^.]+$/, '');
  const m = base.match(/(?:^|[\s._(\[-])((?:19|20)\d{2})(?=[\s._)\]-]|$)/);
  const year = m ? m[1] : '';
  let t = base;
  if (year) { const i = t.lastIndexOf(year); if (i > 0) t = t.slice(0, i); }
  t = t.replace(/\b(2160p|1080p|720p|480p|4k|uhd|imax|x264|x265|h\.?264|h\.?265|hevc|bluray|brrip|web-?dl|webrip|hdrip|dvdrip|multi|vff|vf2|vfq|vf|vostfr|french|truefrench|subfrench|ac3|dts)\b.*$/i, '');
  t = t.replace(/[._]+/g, ' ').replace(/[\s\-\[(]+$/, '').replace(/\s+/g, ' ').trim() || base;
  return { title: t, year };
}

// ---------- ffprobe ----------
function run(bin, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { maxBuffer: 64 * 1024 * 1024, windowsHide: true, encoding: opts.encoding || 'utf8', timeout: opts.timeout || 0 }, (err, stdout, stderr) => {
      if (err) { err.stderr = String(stderr || ''); return reject(err); }
      resolve(stdout);
    });
  });
}
async function probe(file) {
  const st = await fsp.stat(file);
  const k = keyOf(file), sig = st.size + ':' + Math.round(st.mtimeMs);
  if (probes[k] && probes[k].sig === sig) return probes[k];
  const out = JSON.parse(await run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file], { timeout: 60000 }));
  const streams = out.streams || [];
  const v = streams.find(s => s.codec_type === 'video' && !(s.disposition && s.disposition.attached_pic));
  const auds = streams.filter(s => s.codec_type === 'audio');
  const subs = streams.filter(s => s.codec_type === 'subtitle');
  const ext = path.extname(file).slice(1).toLowerCase();
  const tag = s => (s.tags || {});
  const info = {
    sig,
    duration: parseFloat((out.format || {}).duration) || parseFloat(v && v.duration) || 0,
    vcodec: v ? v.codec_name : '',
    width: v ? v.width : 0, height: v ? v.height : 0,
    audios: auds.map((s, i) => ({ i, codec: s.codec_name, ch: s.channels || 2, lang: tag(s).language || '', title: tag(s).title || '', def: !!(s.disposition && s.disposition.default) })),
    subs: subs.map((s, i) => ({ i, codec: s.codec_name, lang: tag(s).language || '', title: tag(s).title || '', text: TEXT_SUBS.includes(s.codec_name), forced: !!(s.disposition && s.disposition.forced) }))
  };
  info.vplay = DIRECT_CONTAINERS.includes(ext) && DIRECT_VIDEO.includes(info.vcodec);
  info.direct = info.vplay && (info.audios.length === 0 || DIRECT_AUDIO.includes(info.audios[0].codec));
  info.vcopy = COPY_VIDEO.includes(info.vcodec);
  probes[k] = info;
  saveJson('probes.json', probes);
  return info;
}
async function keyframeBefore(file, t) {
  if (t <= 0.5) return 0;
  try {
    const out = await run(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-skip_frame', 'nokey', '-show_entries', 'frame=pts_time,best_effort_timestamp_time', '-of', 'csv=p=0', '-read_intervals', Math.max(0, t - 20) + '%' + (t + 0.05), file], { timeout: 20000 });
    let best = 0;
    for (const line of out.split(/\r?\n/)) {
      const n = parseFloat(line.split(',').find(x => x && x !== 'N/A'));
      if (isFinite(n) && n <= t + 0.01 && n > best) best = n;
    }
    return best || Math.max(0, t - 5);
  } catch (e) { return Math.max(0, t - 5); }
}

// ---------- media serving (shared by the app protocol and the LAN server) ----------
const liveProcs = new Set();
function killStreams() { for (const p of liveProcs) { try { p.kill('SIGKILL'); } catch (e) {} } liveProcs.clear(); }

function serveFile(file, range) {
  const st = fs.statSync(file);
  const ext = path.extname(file).slice(1).toLowerCase();
  const base = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' };
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range) || [];
    let start = m[1] ? parseInt(m[1], 10) : 0;
    let end = m[2] ? parseInt(m[2], 10) : st.size - 1;
    if (!m[1] && m[2]) { start = Math.max(0, st.size - parseInt(m[2], 10)); end = st.size - 1; }
    end = Math.min(end, st.size - 1);
    if (start > end || start >= st.size) return { status: 416, headers: { 'Content-Range': `bytes */${st.size}` }, body: null };
    return { status: 206, headers: { ...base, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${st.size}` }, body: fs.createReadStream(file, { start, end }) };
  }
  return { status: 200, headers: { ...base, 'Content-Length': String(st.size) }, body: fs.createReadStream(file) };
}

function serveStream(file, q) {
  const t = Math.max(0, parseFloat(q.get('t')) || 0);
  const a = Math.max(0, parseInt(q.get('a'), 10) || 0);
  const enc = q.get('enc') === '1';
  const hevc = q.get('vc') === 'hevc';
  const args = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
  if (t > 0) args.push('-ss', t.toFixed(3));
  args.push('-i', file, '-map', '0:v:0', '-map', `0:a:${a}?`);
  if (enc) args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-g', '48');
  else { args.push('-c:v', 'copy'); if (hevc) args.push('-tag:v', 'hvc1'); }
  args.push('-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
    '-avoid_negative_ts', 'make_zero', '-f', 'mp4', '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '2000000', 'pipe:1');
  const proc = spawn(FFMPEG, args, { windowsHide: true });
  liveProcs.add(proc);
  proc.on('exit', () => liveProcs.delete(proc));
  proc.on('error', () => liveProcs.delete(proc));
  proc.stderr.on('data', () => {});
  proc.stdout.on('error', () => {});
  proc.stdout.on('close', () => { try { proc.kill('SIGKILL'); } catch (e) {} });
  return { status: 200, headers: { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'none', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }, body: proc.stdout, proc };
}

function handleMedia(kind, file, q, range) {
  if (!allowed(file) || !fs.existsSync(file)) return { status: 404, headers: {}, body: null };
  if (kind === 'stream') return serveStream(file, q);
  return serveFile(file, range);
}

function protocolHandler(request) {
  try {
    const u = new URL(request.url);
    const file = decodeURIComponent(u.pathname.replace(/^\//, ''));
    const r = handleMedia(u.hostname, file, u.searchParams, request.headers.get('range'));
    if (r.body && r.proc) {
      // Stream of a live ffmpeg process: closing the stream ends ffmpeg
      const web = Readable.toWeb(r.body);
      return new Response(web, { status: r.status, headers: r.headers });
    }
    return new Response(r.body ? Readable.toWeb(r.body) : null, { status: r.status, headers: r.headers });
  } catch (e) {
    return new Response('Not found', { status: 404 });
  }
}

// ---------- library scan ----------
const stemOf = p => p.replace(/\.[^.\\/]+$/, '').toLowerCase();
async function walk(dir, depth, folder, out) {
  let entries;
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { if (depth === 0) throw e; return; }
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name.startsWith('$')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory() && depth < 3) await walk(full, depth + 1, folder || e.name, out);
    else if (e.isFile() && VIDEO.test(e.name)) out.vids.push({ path: full, name: e.name, folder });
    else if (e.isFile() && IMG.test(e.name)) out.imgs.set(FOLDER_ART.test(e.name) ? path.dirname(full).toLowerCase() + '#folder' : stemOf(full), full);
    else if (e.isFile() && SUB.test(e.name)) out.subs.push(full);
  }
}
function subLang(subPath, filmStem) {
  const rest = stemOf(subPath).slice(filmStem.length).replace(/^[._\s-]+/, '');
  return rest || '';
}
async function scan(dir) {
  const out = { vids: [], imgs: new Map(), subs: [] };
  await walk(dir, 0, '', out);
  const list = [];
  for (const v of out.vids) {
    try {
      const st = await fsp.stat(v.path);
      const s = stemOf(v.path);
      const poster = out.imgs.get(s) || (v.folder ? out.imgs.get(path.dirname(v.path).toLowerCase() + '#folder') : '') || '';
      const id = idOf(v.path);
      const thumb = ud('thumbs', id + '.jpg');
      const ext = out.subs.filter(x => stemOf(x).startsWith(s) && path.dirname(x).toLowerCase() === path.dirname(v.path).toLowerCase())
        .map(x => ({ path: x, label: subLang(x, s), fmt: path.extname(x).slice(1).toLowerCase() }));
      const p = probes[keyOf(v.path)];
      list.push({
        id, path: v.path, name: v.name, folder: v.folder, size: st.size,
        added: st.birthtimeMs || st.mtimeMs,
        poster: poster ? poster + '?v=' + Math.round((await fsp.stat(poster)).mtimeMs) : '',
        thumb: fs.existsSync(thumb) ? thumb : '',
        extSubs: ext,
        probe: p && p.sig === st.size + ':' + Math.round(st.mtimeMs) ? p : null
      });
    } catch (e) { /* vanished */ }
  }
  films = list;
  return list;
}

// Background work after a scan: probe, thumbnails, TMDB
let bgRunning = false, bgAgain = false;
function notify(ch, payload) { if (win && !win.isDestroyed()) win.webContents.send(ch, payload); }
async function background() {
  if (bgRunning) { bgAgain = true; return; }
  bgRunning = true;
  try {
    do {
      bgAgain = false;
      for (const f of films.slice()) {
        if (!f.probe) {
          try { f.probe = await probe(f.path); notify('film-updated', { id: f.id, probe: f.probe }); } catch (e) {}
        }
        if (!f.thumb && f.probe && f.probe.vcodec) {
          try {
            await fsp.mkdir(ud('thumbs'), { recursive: true });
            const out = ud('thumbs', f.id + '.jpg');
            const at = Math.min(Math.max((f.probe.duration || 60) * 0.12, 1), 900);
            await run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-ss', String(at), '-i', f.path, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', '-y', out], { timeout: 60000 });
            if (fs.existsSync(out)) { f.thumb = out; notify('film-updated', { id: f.id, thumb: out }); }
          } catch (e) {}
        }
      }
      if (tmdbToken()) {
        for (const f of films.slice()) {
          const m = metas[keyOf(f.path)];
          const stale = m && m.none && Date.now() - (m.at || 0) > 7 * 864e5;
          const failed = m && m.error && Date.now() - (m.at || 0) > 10 * 60e3;
          if (m && !stale && !failed) continue;
          try { await identify(f); } catch (e) {
            metas[keyOf(f.path)] = { error: String(e.message || e), at: Date.now() };
            if (/401|invalid/i.test(String(e.message))) { notify('tmdb-error', 'Clé TMDB refusée'); break; }
          }
          saveJson('metas.json', metas);
          notify('meta-updated', { path: f.path, meta: metas[keyOf(f.path)] });
        }
      }
    } while (bgAgain);
  } finally { bgRunning = false; }
}

// ---------- TMDB ----------
async function tmdb(p, params = {}) {
  const u = new URL('https://api.themoviedb.org/3' + p);
  u.searchParams.set('language', 'fr-FR');
  for (const [k, v] of Object.entries(params)) if (v !== '' && v != null) u.searchParams.set(k, v);
  const tok = tmdbToken();
  const headers = { accept: 'application/json' };
  if (tok.length > 40) headers.Authorization = 'Bearer ' + tok; else u.searchParams.set('api_key', tok);
  const r = await fetch(u, { headers, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('TMDB ' + r.status);
  return r.json();
}
async function download(url, file) {
  if (fs.existsSync(file)) return file;
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('img ' + r.status);
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file, Buffer.from(await r.arrayBuffer()));
  return file;
}
async function searchMovie(query, year) {
  const r = await tmdb('/search/movie', { query, year, include_adult: 'false' });
  return r.results || [];
}
async function identify(f) {
  const { title, year } = parseName(f.name);
  let id = (config.overrides || {})[keyOf(f.path)];
  if (!id) {
    const tries = [[title, year], [title.replace(/\s+\d+$/, ''), year], [title.replace(/\s*-.*$/, ''), year], [title, '']];
    for (const [q, y] of tries) {
      if (!q) continue;
      const res = await searchMovie(q, y);
      if (res.length) {
        const exact = res.find(x => year && (x.release_date || '').startsWith(year));
        id = (exact || res[0]).id;
        break;
      }
    }
  }
  if (!id) { metas[keyOf(f.path)] = { none: true, at: Date.now() }; return; }
  metas[keyOf(f.path)] = await details(id);
}
async function details(id) {
  const d = await tmdb('/movie/' + id, { append_to_response: 'credits,videos,release_dates,images', include_video_language: 'fr,en', include_image_language: 'fr,en,null' });
  const img = (p, size, kind) => p ? download('https://image.tmdb.org/t/p/' + size + p, ud('img', id + '-' + kind + path.extname(p))).catch(() => '') : Promise.resolve('');
  const logoPath = ((d.images && d.images.logos) || []).sort((a, b) => (a.iso_639_1 === 'fr' ? -1 : 0) - (b.iso_639_1 === 'fr' ? -1 : 0))[0];
  const [poster, backdrop, backdropHd, logo] = await Promise.all([
    img(d.poster_path, 'w500', 'poster'), img(d.backdrop_path, 'w780', 'bd'), img(d.backdrop_path, 'w1280', 'bdhd'), img(logoPath && logoPath.file_path, 'w500', 'logo')
  ]);
  const vids = ((d.videos && d.videos.results) || []).filter(v => v.site === 'YouTube' && /Trailer|Teaser/.test(v.type));
  const trailer = (vids.find(v => v.iso_639_1 === 'fr') || vids[0] || {}).key || '';
  const fr = ((d.release_dates && d.release_dates.results) || []).find(r => r.iso_3166_1 === 'FR');
  const cert = fr ? ((fr.release_dates || []).map(x => x.certification).find(Boolean) || '') : '';
  return {
    tmdbId: d.id, title: d.title, original: d.original_title, year: (d.release_date || '').slice(0, 4), release: d.release_date || '',
    overview: d.overview || '', tagline: d.tagline || '', genres: (d.genres || []).map(g => g.name), runtime: d.runtime || 0,
    vote: d.vote_average || 0, director: ((d.credits && d.credits.crew) || []).filter(c => c.job === 'Director').map(c => c.name).slice(0, 2),
    cast: ((d.credits && d.credits.cast) || []).slice(0, 6).map(c => c.name),
    collection: d.belongs_to_collection ? { id: d.belongs_to_collection.id, name: d.belongs_to_collection.name } : null,
    trailer, cert, poster, backdrop, backdropHd, logo, at: Date.now()
  };
}

// ---------- subtitles ----------
function srtToVtt(txt) {
  return 'WEBVTT\n\n' + txt.replace(/\r/g, '').replace(/^﻿/, '').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
}
function decodeText(buf) {
  const utf = buf.toString('utf8');
  if (!utf.includes('�')) return utf;
  return new TextDecoder('windows-1252').decode(buf);
}
async function getSubs(file, spec) {
  if (spec.type === 'ext') {
    if (!allowed(spec.path)) throw new Error('forbidden');
    const fmt = path.extname(spec.path).slice(1).toLowerCase();
    if (fmt === 'srt') return srtToVtt(decodeText(await fsp.readFile(spec.path)));
    if (fmt === 'vtt') return decodeText(await fsp.readFile(spec.path));
    return run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', spec.path, '-f', 'webvtt', 'pipe:1'], { timeout: 60000 });
  }
  if (!allowed(file)) throw new Error('forbidden');
  const cache = ud('subs', idOf(file) + '-' + spec.i + '.vtt');
  if (fs.existsSync(cache)) return fsp.readFile(cache, 'utf8');
  const vtt = await run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-map', '0:s:' + spec.i, '-f', 'webvtt', 'pipe:1'], { timeout: 300000 });
  await fsp.mkdir(ud('subs'), { recursive: true });
  await fsp.writeFile(cache, vtt);
  return vtt;
}

// ---------- watcher ----------
function watch(dir) {
  if (watcher) { try { watcher.close(); } catch (e) {} watcher = null; }
  try {
    watcher = fs.watch(dir, { recursive: true }, () => {
      clearTimeout(watchTimer);
      watchTimer = setTimeout(() => notify('library-changed'), 1200);
    });
    watcher.on('error', () => {});
  } catch (e) {}
}

// ---------- API used by both the app (IPC) and the LAN page (HTTP) ----------
const API = {
  async defaultDir() { return config.dir || defaultDir(); },
  async scan(dir) {
    try {
      dir = dir || config.dir || defaultDir();
      if (dir !== config.dir) { config.dir = dir; saveJson('config.json', config); }
      currentDir = dir;
      await fsp.mkdir(dir, { recursive: true }).catch(() => {});
      const list = await scan(dir);
      watch(dir);
      background();
      return { ok: true, films: list, metas: Object.fromEntries(list.map(f => [f.path, metas[keyOf(f.path)] || null])) };
    } catch (e) { return { ok: false, error: e.code || e.message }; }
  },
  async probe(p) { if (!allowed(p)) throw new Error('forbidden'); return probe(p); },
  async keyframe(p, t) { if (!allowed(p)) throw new Error('forbidden'); return keyframeBefore(p, Number(t) || 0); },
  async subs(p, spec) { return getSubs(p, spec); },
  async tmdbSearch(q) {
    if (!tmdbToken()) throw new Error('no key');
    const res = await searchMovie(q, '');
    return res.slice(0, 12).map(r => ({ id: r.id, title: r.title, year: (r.release_date || '').slice(0, 4), poster: r.poster_path ? 'https://image.tmdb.org/t/p/w185' + r.poster_path : '' }));
  },
  async tmdbSet(p, id) {
    config.overrides = config.overrides || {};
    if (id) config.overrides[keyOf(p)] = id; else delete config.overrides[keyOf(p)];
    saveJson('config.json', config);
    metas[keyOf(p)] = id ? await details(id) : { none: true, at: Date.now() };
    saveJson('metas.json', metas);
    return metas[keyOf(p)];
  },
  async settings() { return { tmdbKey: config.tmdbToken ? 'perso' : (secrets.tmdbToken ? 'intégrée' : 'aucune'), lan: !!config.lan, lanUrl: lanServer ? lanUrl() : '', remote: !!config.remote, remoteUrl: config.remoteUrl || '', hasToken: !!config.remoteToken, remoteStatus: remote.status, remoteError: remote.error }; },
  async setRemote(on, token, url) {
    if (token) config.remoteToken = String(token).trim().replace(/^.*--token\s+/, '').replace(/^.*\s/, '');
    if (url != null) config.remoteUrl = String(url).trim().replace(/\/+$/, '');
    config.remote = !!on && !!config.remoteToken;
    saveJson('config.json', config);
    stopRemote();
    if (config.remote) await startRemote();
    return { remote: config.remote, status: remote.status, error: remote.error };
  },
  async setTmdbKey(k) { config.tmdbToken = (k || '').trim(); saveJson('config.json', config); for (const key of Object.keys(metas)) if (metas[key] && (metas[key].error || metas[key].none)) delete metas[key]; background(); return true; },
  async setLan(on) { config.lan = !!on; saveJson('config.json', config); if (on) await startLan(); else if (!castState.player && !config.remote) stopLan(); return { lan: !!lanServer, lanUrl: lanServer ? lanUrl() : '' }; },
  async stopStreams() { killStreams(); return true; }
};

ipcMain.handle('api', async (_e, name, ...args) => {
  if (!API[name]) throw new Error('unknown');
  return API[name](...args);
});
ipcMain.handle('open-external', (_e, p) => allowed(p) ? shell.openPath(p) : 'forbidden');
ipcMain.handle('open-url', (_e, u) => { if (/^https:\/\/(www\.)?(youtube\.com|themoviedb\.org)\//.test(u)) shell.openExternal(u); });
ipcMain.handle('reveal', (_e, p) => { if (allowed(p)) shell.showItemInFolder(p); return true; });
ipcMain.handle('open-folder', (_e, p) => shell.openPath(p));
ipcMain.handle('pick-folder', async (_e, current) => {
  const r = await dialog.showOpenDialog(win, { title: 'Choisir le dossier des films', defaultPath: current, properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('pick-poster', async (_e, filmPath, oldPoster) => {
  if (!allowed(filmPath)) return null;
  const r = await dialog.showOpenDialog(win, { title: 'Choisir une affiche', filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }], properties: ['openFile'] });
  if (r.canceled) return null;
  const src = r.filePaths[0];
  const target = filmPath.replace(/\.[^.\\/]+$/, '') + path.extname(src).toLowerCase();
  const old = (oldPoster || '').split('?')[0];
  if (old && old.toLowerCase() !== target.toLowerCase() && stemOf(old) === stemOf(filmPath)) await shell.trashItem(old).catch(() => {});
  await fsp.copyFile(src, target);
  return target;
});


// ---------- Chromecast ----------
const castState = { client: null, player: null, device: null, poll: null, allowed: new Set() };
function castDiscover() {
  return new Promise(resolve => {
    let Bonjour;
    try { ({ Bonjour } = require('bonjour-service')); } catch (e) { return resolve([]); }
    const found = new Map();
    let b;
    try { b = new Bonjour(); } catch (e) { return resolve([]); }
    const browser = b.find({ type: 'googlecast' }, s => {
      const ip = (s.addresses || []).find(a => /^\d+\.\d+\.\d+\.\d+$/.test(a)) || (s.referer && s.referer.address);
      if (!ip) return;
      const txt = s.txt || {};
      found.set(ip, { ip, port: s.port || 8009, name: txt.fn || s.name || 'Chromecast', model: txt.md || '' });
    });
    setTimeout(() => { try { browser.stop(); b.destroy(); } catch (e) {} resolve([...found.values()]); }, 4000);
  });
}
function ipFor(deviceIp) {
  const nets = Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal);
  const pre = deviceIp.split('.').slice(0, 3).join('.') + '.';
  const same = nets.find(n => n.address.startsWith(pre));
  return (same || nets[0] || { address: '127.0.0.1' }).address;
}
function castClose() {
  clearInterval(castState.poll); castState.poll = null;
  try { if (castState.client) castState.client.close(); } catch (e) {}
  castState.client = null; castState.player = null; castState.device = null; castState.allowed.clear();
}
function castConnect(device) {
  return new Promise((resolve, reject) => {
    const { Client, DefaultMediaReceiver } = require('castv2-client');
    if (castState.client && castState.device && castState.device.ip === device.ip && castState.player) return resolve(castState.player);
    castClose();
    const client = new Client();
    let done = false;
    const fail = err => { if (!done) { done = true; reject(err); } else { notify('cast-status', { state: 'ERROR', error: String(err && err.message || err) }); castClose(); } };
    client.on('error', fail);
    client.connect({ host: device.ip, port: device.port || 8009 }, () => {
      client.launch(DefaultMediaReceiver, (err, player) => {
        if (err) return fail(err);
        castState.client = client; castState.player = player; castState.device = device;
        castState.allowed.add(device.ip);
        player.on('status', st => notify('cast-status', castStatusOut(st)));
        player.on('close', () => { notify('cast-status', { state: 'CLOSED' }); castClose(); });
        castState.poll = setInterval(() => {
          if (!castState.player) return;
          castState.player.getStatus((e, st) => { if (!e && st) notify('cast-status', castStatusOut(st)); });
          if (castState.client) castState.client.getVolume((e, v) => { if (!e && v) notify('cast-status', { volume: v.level, muted: v.muted }); });
        }, 1000);
        done = true; resolve(player);
      });
    });
    setTimeout(() => fail(new Error('timeout')), 15000);
  });
}
function castStatusOut(st) { return { state: st.playerState, time: st.currentTime, idle: st.idleReason || '', tracks: st.activeTrackIds || [] }; }
async function castLoad(o) {
  const dev = castState.device || o.device;
  await startLan();
  if (!lanServer) throw new Error('port');
  castState.allowed.add(dev.ip);
  const player = await castConnect(dev);
  const base = `http://${ipFor(dev.ip)}:${LAN_PORT}`;
  const url = o.direct
    ? `${base}/media/file?p=${encodeURIComponent(o.path)}`
    : `${base}/media/stream?p=${encodeURIComponent(o.path)}&t=${o.t.toFixed(3)}&a=${o.a}${o.enc ? '&enc=1' : ''}&n=${Date.now()}`;
  const media = {
    contentId: url, contentType: 'video/mp4', streamType: 'BUFFERED',
    metadata: { type: 0, metadataType: 1, title: o.title || 'Blush', images: o.image ? [{ url: `${base}/media/file?p=${encodeURIComponent(o.image)}` }] : [] }
  };
  if (o.sub) {
    media.tracks = [{ trackId: 1, type: 'TEXT', trackContentId: `${base}/media/subs?p=${encodeURIComponent(o.path)}&spec=${encodeURIComponent(JSON.stringify(o.sub))}&off=${o.direct ? 0 : o.t}`, trackContentType: 'text/vtt', name: o.subName || 'Sous-titres', language: o.subLang || 'fr', subtype: 'SUBTITLES' }];
    media.textTrackStyle = { backgroundColor: '#00000099', foregroundColor: '#FFFFFFFF', edgeType: 'DROP_SHADOW', fontScale: 1.1 };
  }
  return new Promise((resolve, reject) => {
    player.load(media, { autoplay: true, currentTime: o.direct ? o.t : 0, activeTrackIds: o.sub ? [1] : [] }, (err, st) => err ? reject(err) : resolve(st ? castStatusOut(st) : null));
  });
}
function castCmd(cmd, v) {
  return new Promise(resolve => {
    const p = castState.player, c = castState.client;
    if (!p) return resolve(false);
    const cb = () => resolve(true);
    if (cmd === 'play') p.play(cb);
    else if (cmd === 'pause') p.pause(cb);
    else if (cmd === 'seek') p.seek(Number(v) || 0, cb);
    else if (cmd === 'volume') c.setVolume({ level: Math.max(0, Math.min(1, Number(v))) }, cb);
    else if (cmd === 'mute') c.setVolume({ muted: !!v }, cb);
    else if (cmd === 'stop') { const pl = p; try { c.stop(pl, () => { castClose(); resolve(true); }); } catch (e) { castClose(); resolve(true); } }
    else resolve(false);
  });
}
function shiftVtt(vtt, off) {
  if (!off) return vtt;
  const ts = s => { const p = s.trim().replace(',', '.').split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
  const fmt = x => { const h = Math.floor(x / 3600), m = Math.floor(x / 60) % 60, s = x % 60; return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + s.toFixed(3).padStart(6, '0'); };
  const out = ['WEBVTT', ''];
  for (const block of vtt.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const i = lines.findIndex(l => l.includes('-->'));
    if (i < 0) continue;
    const [a, rest] = lines[i].split('-->');
    const b = rest.trim().split(/\s+/)[0];
    const s = ts(a) - off, e = ts(b) - off;
    if (e <= 0) continue;
    out.push(fmt(Math.max(0, s)) + ' --> ' + fmt(e), ...lines.slice(i + 1), '');
  }
  return out.join('\n');
}
ipcMain.handle('cast', async (_e, action, arg) => {
  if (action === 'discover') return castDiscover();
  if (action === 'load') return castLoad(arg);
  if (action === 'stop') return castCmd('stop');
  return castCmd(action, arg);
});


// ---------- remote access (Cloudflare Tunnel + Cloudflare Access) ----------
const remote = { proc: null, status: 'off', error: '', retry: null };
function setRemoteStatus(st, err) { remote.status = st; remote.error = err || ''; notify('remote-status', { status: st, error: remote.error }); }
async function startRemote() {
  if (remote.proc || !config.remote || !config.remoteToken) return;
  await startLan();
  if (!lanServer) return setRemoteStatus('error', 'port 8686 occupé');
  setRemoteStatus('connecting');
  let proc;
  try { proc = spawn(CLOUDFLARED, ['tunnel', '--no-autoupdate', 'run', '--token', config.remoteToken], { windowsHide: true }); }
  catch (e) { return setRemoteStatus('error', 'cloudflared introuvable'); }
  remote.proc = proc;
  let log = '';
  const onData = d => {
    log = (log + d.toString()).slice(-4000);
    if (/Registered tunnel connection|Connection [a-f0-9-]+ registered/i.test(log) && remote.status !== 'on') setRemoteStatus('on');
    if (/Unauthorized|invalid token|Provided Tunnel token is not valid/i.test(log)) setRemoteStatus('error', 'jeton du tunnel refusé');
  };
  proc.stdout.on('data', onData); proc.stderr.on('data', onData);
  proc.on('error', () => { remote.proc = null; setRemoteStatus('error', 'cloudflared introuvable'); });
  proc.on('exit', () => {
    remote.proc = null;
    if (config.remote && remote.status !== 'error') { setRemoteStatus('connecting'); clearTimeout(remote.retry); remote.retry = setTimeout(startRemote, 10000); }
    else if (!config.remote) setRemoteStatus('off');
  });
}
function stopRemote() { clearTimeout(remote.retry); if (remote.proc) { try { remote.proc.kill(); } catch (e) {} remote.proc = null; } setRemoteStatus('off'); }

// ---------- LAN server ----------
function lanIp() {
  const nets = Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal);
  const pick = nets.find(n => n.address.startsWith('192.168.')) || nets.find(n => n.address.startsWith('10.')) || nets[0];
  return pick ? pick.address : '127.0.0.1';
}
const lanUrl = () => `http://${lanIp()}:${LAN_PORT}`;
function sendJson(res, code, data) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)); }
function lanHandler(req, res) {
  const u = new URL(req.url, 'http://x');
  const q = u.searchParams;
  const p = q.get('p') || '';
  const done = r => {
    res.writeHead(r.status, r.headers);
    if (!r.body) return res.end();
    r.body.pipe(res);
    res.on('close', () => { if (r.proc) { try { r.proc.kill('SIGKILL'); } catch (e) {} } else r.body.destroy(); });
  };
  const from = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  const local = from === '127.0.0.1' || from === '::1';
  // Requests arriving through the tunnel come from localhost and carry the Cloudflare Access token: anything else from localhost is refused
  const ok = local ? (config.remote && !!req.headers['cf-access-jwt-assertion']) : (config.lan || (castState.allowed.has(from) && u.pathname.startsWith('/media/')));
  if (!ok) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(local ? 'Accès refusé : configure Cloudflare Access sur ce domaine.' : 'Accès refusé'); }
  (async () => {
    if (u.pathname === '/media/subs') {
      if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }); return res.end(); }
      const vtt = shiftVtt(await getSubs(p, JSON.parse(q.get('spec') || '{}')), parseFloat(q.get('off')) || 0);
      res.writeHead(200, { 'Content-Type': 'text/vtt; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
      return res.end(vtt);
    }
    if (u.pathname.startsWith('/media/')) return done(handleMedia(u.pathname.slice(7), p, q, req.headers.range));
    if (u.pathname.startsWith('/api/')) {
      const name = u.pathname.slice(5);
      const args = q.get('args') ? JSON.parse(q.get('args')) : [];
      const open = ['defaultDir', 'scan', 'probe', 'keyframe', 'subs', 'stopStreams'];
      if (!open.includes(name)) return sendJson(res, 403, { error: 'forbidden' });
      if (name === 'scan') args[0] = config.dir || defaultDir();
      if (name === 'stopStreams') return sendJson(res, 200, true);
      try { sendJson(res, 200, await API[name](...args)); } catch (e) { sendJson(res, 500, { error: e.message }); }
      return;
    }
    let rel = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1));
    const file = path.join(__dirname, 'renderer', rel);
    if (!file.startsWith(path.join(__dirname, 'renderer')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).slice(1)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  })().catch(e => { try { sendJson(res, 500, { error: e.message }); } catch (x) {} });
}
function startLan() {
  return new Promise(resolve => {
    if (lanServer) return resolve();
    const s = http.createServer(lanHandler);
    s.on('error', () => { lanServer = null; resolve(); });
    s.listen(LAN_PORT, '0.0.0.0', () => { lanServer = s; resolve(); });
  });
}
function stopLan() { if (lanServer) { lanServer.close(); lanServer = null; } }


// ---------- auto-update (GitHub releases of StarsBrand/blush) ----------
const UPDATE_REPO = 'StarsBrand/blush';
let pendingUpdate = null, checking = false;
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
async function checkUpdate() {
  if (!app.isPackaged || !isWin || checking || pendingUpdate) return;
  checking = true;
  try {
    const r = await fetch('https://api.github.com/repos/' + UPDATE_REPO + '/releases/latest', { headers: { 'User-Agent': 'Blush', Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) return;
    const rel = await r.json();
    const version = String(rel.tag_name || '').replace(/^v/, '');
    if (!/^\d+\.\d+\.\d+$/.test(version) || !newer(version, app.getVersion())) return;
    const asset = (rel.assets || []).find(a => /^Blush-Setup-.*\.exe$/i.test(a.name));
    const sha = ((rel.body || '').match(/sha256:\s*([a-f0-9]{64})/i) || [])[1];
    if (!asset || !sha || !/^https:\/\/github\.com\//.test(asset.browser_download_url)) return;
    const file = path.join(os.tmpdir(), 'Blush-Setup-' + version + '.exe');
    const res = await fetch(asset.browser_download_url, { headers: { 'User-Agent': 'Blush' }, signal: AbortSignal.timeout(30 * 60e3) });
    if (!res.ok) return;
    const hash = crypto.createHash('sha256');
    const out = fs.createWriteStream(file);
    let got = 0;
    for await (const chunk of Readable.fromWeb(res.body)) { hash.update(chunk); got += chunk.length; if (!out.write(chunk)) await new Promise(r2 => out.once('drain', r2)); }
    await new Promise(r2 => out.end(r2));
    if (got !== asset.size || hash.digest('hex') !== sha.toLowerCase()) { fsp.unlink(file).catch(() => {}); return; }
    pendingUpdate = { version, file, notes: (rel.body || '').replace(/sha256:.*$/im, '').trim().slice(0, 600) };
    notify('update-ready', { version, notes: pendingUpdate.notes });
  } catch (e) { /* offline: try again later */ } finally { checking = false; }
}
ipcMain.handle('version', () => app.getVersion());
ipcMain.handle('update-status', () => pendingUpdate ? { version: pendingUpdate.version, notes: pendingUpdate.notes } : null);
ipcMain.handle('install-update', () => {
  if (!pendingUpdate) return false;
  killStreams();
  spawn(pendingUpdate.file, ['/S'], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
  setTimeout(() => app.quit(), 300);
  return true;
});

// ---------- window ----------
function createWindow() {
  nativeTheme.themeSource = 'dark';
  win = new BrowserWindow({
    width: 1320, height: 840, minWidth: 760, minHeight: 540,
    backgroundColor: '#0e0a0d', title: 'Blush',
    icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0e0a0d', symbolColor: '#f6eef2', height: 40 },
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
  });
  win.removeMenu();
  win.once('ready-to-show', () => win.show());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
}
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(async () => {
  config = loadJson('config.json', {});
  probes = loadJson('probes.json', {});
  metas = loadJson('metas.json', {});
  currentDir = config.dir || defaultDir();
  protocol.handle('media', protocolHandler);
  if (config.lan) await startLan();
  if (config.remote) startRemote();
  createWindow();
  setTimeout(checkUpdate, 8000);
  setInterval(checkUpdate, 6 * 3600e3);
});
app.on('window-all-closed', () => { try { if (castState.player) castState.client.stop(castState.player, () => {}); } catch (e) {} killStreams(); stopRemote(); app.quit(); });
