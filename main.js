const { app, BrowserWindow, protocol, ipcMain, shell, dialog, nativeTheme, Tray, Menu, nativeImage, session, Notification } = require('electron');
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
const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', mkv: 'video/x-matroska', webm: 'video/webm', mov: 'video/quicktime', avi: 'video/x-msvideo', wmv: 'video/x-ms-wmv', flv: 'video/x-flv', ts: 'video/mp2t', mpg: 'video/mpeg', mpeg: 'video/mpeg', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', woff2: 'font/woff2', svg: 'image/svg+xml', webmanifest: 'application/manifest+json' };
const DIRECT_CONTAINERS = ['mp4', 'm4v', 'mov', 'webm', 'mkv'];
const DIRECT_VIDEO = ['h264', 'vp8', 'vp9', 'av1', 'hevc'];
const DIRECT_AUDIO = ['aac', 'mp3', 'opus', 'vorbis', 'flac'];
const COPY_VIDEO = ['h264', 'hevc', 'vp9', 'av1'];
const TEXT_SUBS = ['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'mov_text', 'text'];
const LAN_PORT = 8686;

const isWin = process.platform === 'win32';
const TV_APK = 'https://github.com/StarsBrand/blush/releases/download/tv/Blush-TV.apk';
const BIN = app.isPackaged ? path.join(process.resourcesPath, 'bin') : null;
const FFMPEG = BIN ? path.join(BIN, isWin ? 'ffmpeg.exe' : 'ffmpeg') : 'ffmpeg';
const FFPROBE = BIN ? path.join(BIN, isWin ? 'ffprobe.exe' : 'ffprobe') : 'ffprobe';
const CLOUDFLARED = BIN ? path.join(BIN, isWin ? 'cloudflared.exe' : 'cloudflared') : 'cloudflared';

protocol.registerSchemesAsPrivileged([
  { scheme: 'media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, bypassCSP: true } }
]);
if (!app.requestSingleInstanceLock()) app.quit();

let win = null, watcher = null, watchTimer = null, lanServer = null;
let currentDirs = [];
let watchers = [];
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
let levels = {}; // analyses : volume (LUFS) et bandes noires, par fichier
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
  const roots = [...currentDirs, ud()].filter(Boolean).map(x => path.resolve(x).toLowerCase() + path.sep);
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
const runErr = (bin, args, timeout) => new Promise(resolve => execFile(bin, args, { maxBuffer: 128 * 1024 * 1024, windowsHide: true, timeout: timeout || 0 }, (err, so, se) => resolve(String(se || ''))));
const levelJobs = new Map();
async function levelKey(file) { const st = await fsp.stat(file); return { k: keyOf(file), sig: st.size + ':' + Math.round(st.mtimeMs) }; }
// volume moyen du film (EBU R128) : analyse limitée à 40 min au milieu du film pour rester rapide
async function loudness(file) {
  const { k, sig } = await levelKey(file);
  const c = levels[k];
  if (c && c.sig === sig && typeof c.lufs === 'number') return { lufs: c.lufs };
  if (levelJobs.has(k)) return { pending: true };
  levelJobs.set(k, (async () => {
    try {
      const pr = await probe(file), dur = pr.duration || 0;
      const args = ['-hide_banner', '-nostdin'];
      if (dur > 2700) args.push('-ss', String(Math.round(dur * 0.1)), '-t', '2400');
      args.push('-i', file, '-map', '0:a:0', '-vn', '-sn', '-af', 'ebur128', '-f', 'null', '-');
      const err = await runErr(FFMPEG, args, 600000);
      const m = [...err.matchAll(/I:\s+(-?\d+(?:\.\d+)?)\s+LUFS/g)].pop();
      const lufs = m ? Number(m[1]) : null;
      levels[k] = Object.assign(levels[k] && levels[k].sig === sig ? levels[k] : { sig }, { sig, lufs: typeof lufs === 'number' && isFinite(lufs) && lufs > -70 ? lufs : -99 });
      saveJson('levels.json', levels);
    } catch (e) { levels[k] = Object.assign({ sig }, levels[k], { sig, lufs: -99 }); }
    levelJobs.delete(k);
  })());
  return { pending: true };
}
// zone utile de l'image quand le film a des bandes noires incrustées
async function cropInfo(file) {
  const { k, sig } = await levelKey(file);
  const c = levels[k];
  if (c && c.sig === sig && c.crop !== undefined) return { crop: c.crop };
  const pr = await probe(file), dur = pr.duration || 0, W = pr.width, H = pr.height;
  let box = null;
  if (W && H && dur > 60) {
    for (const f of [0.15, 0.4, 0.65]) {
      const err = await runErr(FFMPEG, ['-hide_banner', '-nostdin', '-ss', String(Math.round(dur * f)), '-i', file, '-t', '3', '-map', '0:v:0', '-vf', 'cropdetect=limit=24:round=2:reset=0', '-an', '-sn', '-f', 'null', '-'], 60000);
      const m = [...err.matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)].pop();
      if (!m) continue;
      const [w, h, x, y] = m.slice(1).map(Number);
      box = box ? { x1: Math.min(box.x1, x), y1: Math.min(box.y1, y), x2: Math.max(box.x2, x + w), y2: Math.max(box.y2, y + h) } : { x1: x, y1: y, x2: x + w, y2: y + h };
    }
  }
  let crop = null;
  if (box && W && H) {
    const w = box.x2 - box.x1, h = box.y2 - box.y1;
    if (w > 0 && h > 0 && (W - w > 16 || H - h > 16)) crop = { W, H, w, h, x: box.x1, y: box.y1 };
  }
  levels[k] = Object.assign({ sig }, levels[k] && levels[k].sig === sig ? levels[k] : {}, { sig, crop });
  saveJson('levels.json', levels);
  return { crop };
}
async function probe(file) {
  const st = await fsp.stat(file);
  const k = keyOf(file), sig = st.size + ':' + Math.round(st.mtimeMs);
  if (probes[k] && probes[k].sig === sig && probes[k].ver === 3) return probes[k];
  const out = JSON.parse(await run(FFPROBE, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', '-show_chapters', file], { timeout: 60000 }));
  const streams = out.streams || [];
  const v = streams.find(s => s.codec_type === 'video' && !(s.disposition && s.disposition.attached_pic));
  const auds = streams.filter(s => s.codec_type === 'audio');
  const subs = streams.filter(s => s.codec_type === 'subtitle');
  const ext = path.extname(file).slice(1).toLowerCase();
  const tag = s => (s.tags || {});
  const info = {
    sig, ver: 3,
    chapters: (out.chapters || []).map(c => ({ start: parseFloat(c.start_time) || 0, end: parseFloat(c.end_time) || 0, title: (c.tags || {}).title || '' })),
    duration: parseFloat((out.format || {}).duration) || parseFloat(v && v.duration) || 0,
    vcodec: v ? v.codec_name : '',
    width: v ? v.width : 0, height: v ? v.height : 0, hdr: !!(v && /smpte2084|arib-std-b67/.test(v.color_transfer || '')),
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
// Where will `ffmpeg -ss t -i file -c:v copy` really start? (it lands on a keyframe that depends on the container index,
// not always the nearest one before t). We ask ffmpeg itself with the exact same -ss so the player clock matches the stream.
// On mesure aussi de quoi garder le son calé sur l'image après un saut (voir seekPlan).
const seekMemo = new Map(); // fichier|t -> { k, d, ss, ok }
async function firstPacket(file, ss) {
  const args = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
  if (ss > 0) args.push('-ss', ss.toFixed(3));
  args.push('-i', file, '-map', '0:v:0', '-c:v', 'copy', '-an', '-frames:v', '1', '-copyts', '-f', 'framecrc', '-');
  const out = await run(FFMPEG, args, { timeout: 20000 });
  const tb = /#tb 0:\s*(\d+)\/(\d+)/.exec(out);
  const line = out.split(/\r?\n/).find(l => /^0,\s*-?\d+,\s*-?\d+,/.test(l));
  if (!tb || !line) return null;
  const c = line.split(','), f = parseInt(tb[1], 10) / parseInt(tb[2], 10);
  const dts = parseInt(c[1], 10) * f, pts = parseInt(c[2], 10) * f;
  return isFinite(pts) ? { pts, dts: isFinite(dts) ? dts : pts } : null;
}
// Plan de saut pour le flux « copie » : l'image repart forcément d'une image clé (k), donc le son doit repartir du même instant.
// Sans ça, le son partait de l'instant demandé (t) et se retrouvait en avance de t - k, soit plusieurs secondes sur certains films.
//  - k  : image clé où ffmpeg atterrit vraiment pour ce saut (l'horloge du lecteur part de là)
//  - d  : retard d'affichage de cette image (images B), que le son doit attendre aussi
//  - ss : position à demander pour que l'image ET le son repartent de k ; ok = atterrissage vérifié
async function seekPlan(file, t) {
  const key = keyOf(file) + '|' + t.toFixed(3);
  if (seekMemo.has(key)) return seekMemo.get(key);
  let plan = { k: t <= 0.5 ? 0 : t, d: 0, ss: t <= 0.5 ? 0 : t, ok: false };
  try {
    if (t <= 0.5) {
      const p0 = await firstPacket(file, 0);
      plan = { k: 0, d: p0 ? Math.max(0, Math.min(0.5, p0.pts - p0.dts)) : 0, ss: 0, ok: true };
    } else {
      const p1 = await firstPacket(file, t);
      if (p1 && p1.pts >= 0 && p1.pts <= t + 1) {
        const k = p1.pts, d = Math.max(0, Math.min(0.5, p1.pts - p1.dts));
        plan = { k, d, ss: t, ok: false };
        if (k <= 0.01) plan = { k: 0, d, ss: 0, ok: true };
        else for (const eps of [0.002, 0.14, 0.3]) { // selon le format, ffmpeg recule un peu avant de chercher l'image clé
          const p2 = await firstPacket(file, k + eps);
          if (p2 && Math.abs(p2.pts - k) < 0.0015) { plan = { k, d, ss: k + eps, ok: true }; break; }
        }
      }
    }
  } catch (e) {}
  if (seekMemo.size > 400) seekMemo.delete(seekMemo.keys().next().value);
  seekMemo.set(key, plan);
  return plan;
}
async function keyframeBefore(file, t) { return (await seekPlan(file, t)).k; }

// ---------- media serving (shared by the app protocol and the LAN server) ----------
const liveProcs = new Set();
function killStreams() { for (const p of liveProcs) { try { p.kill('SIGKILL'); } catch (e) {} } liveProcs.clear(); }
function killAll() { killStreams(); try { hlsCleanAll(); } catch (e) {} }

function serveFile(file, range, dl) {
  const st = fs.statSync(file);
  const ext = path.extname(file).slice(1).toLowerCase();
  const base = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache', 'transferMode.dlna.org': 'Streaming', 'contentFeatures.dlna.org': 'DLNA.ORG_OP=01;DLNA.ORG_CI=0;DLNA.ORG_FLAGS=01700000000000000000000000000000' };
  if (dl) base['Content-Disposition'] = "attachment; filename*=UTF-8''" + encodeURIComponent(path.basename(file));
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
  let t = Math.max(0, parseFloat(q.get('t')) || 0);
  const a = Math.max(0, parseInt(q.get('a'), 10) || 0);
  const qh = parseInt(q.get('q'), 10) || 0; // 720 / 480 : reduced quality for slow connections
  let enc = q.get('enc') === '1' || qh > 0;
  const hevc = q.get('vc') === 'hevc';
  const ad = Math.max(-5000, Math.min(5000, parseInt(q.get('ad'), 10) || 0)); // audio delay in ms (+ = later)
  // synchro son/image : en copie, on repart de l'image clé mesurée et on comble le début du son pour qu'il démarre exactement avec l'image
  let pad = 0;
  if (!enc) {
    const plan = seekMemo.get(keyOf(file) + '|' + t.toFixed(3));
    if (plan && plan.ok) { pad = Math.max(0, Math.round((plan.d + (plan.ss - plan.k)) * 1000) - 20); t = plan.ss; }
    else if (plan && t > 0.5 && !hevc) { enc = true; t = plan.k; } // atterrissage non vérifiable : on réencode depuis l'image clé, précis à l'image près
  }
  const args = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
  if (enc && gpuEncoder) args.push('-hwaccel', 'auto');
  if (t > 0) args.push('-ss', t.toFixed(3));
  args.push('-i', file, '-map', '0:v:0', '-map', `0:a:${a}?`);
  if (enc) {
    if (qh) { const rate = qh >= 1080 ? ['6M', '12M'] : qh >= 720 ? ['3M', '6M'] : qh >= 480 ? ['1.5M', '3M'] : ['0.8M', '1.6M']; args.push('-vf', `scale=-2:'min(${qh},ih)'`, '-maxrate', rate[0], '-bufsize', rate[1]); }
    args.push(...encoderArgs(), '-bf', '0', '-pix_fmt', 'yuv420p', '-g', '48');
  } else { args.push('-c:v', 'copy'); if (hevc) args.push('-tag:v', 'hvc1'); }
  const af = [];
  if (ad > 0) af.push(`adelay=${ad}:all=1`);
  else if (ad < 0) af.push(`atrim=start=${(-ad / 1000).toFixed(3)}`, 'asetpts=PTS-STARTPTS');
  if (pad > 0) af.push(`adelay=${pad}:all=1`, `asetpts=PTS-${(pad / 1000).toFixed(3)}/TB`); // silence de calage, placé avant le premier échantillon
  af.push(enc && !ad ? 'aresample=async=1000:first_pts=0' : 'aresample=async=1000'); // comble les trous d'horodatage du son (et un début tardif) au lieu de le laisser glisser
  args.push('-af', af.join(','));
  args.push('-c:a', 'aac', '-b:a', qh && qh < 720 ? '128k' : '192k', '-ac', '2', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
    '-avoid_negative_ts', 'make_zero', '-f', 'mp4', '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-frag_duration', '2000000', 'pipe:1');
  const proc = spawn(FFMPEG, args, { windowsHide: true });
  liveProcs.add(proc);
  proc.on('exit', () => liveProcs.delete(proc));
  proc.on('error', () => liveProcs.delete(proc));
  proc.stderr.on('data', () => {});
  proc.stdout.on('error', () => {});
  proc.stdout.on('close', () => { try { proc.kill('SIGKILL'); } catch (e) {} });
  return { status: 200, headers: { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'none', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'transferMode.dlna.org': 'Streaming', 'contentFeatures.dlna.org': 'DLNA.ORG_OP=00;DLNA.ORG_CI=1;DLNA.ORG_FLAGS=01700000000000000000000000000000' }, body: proc.stdout, proc };
}

// ---------- HLS (iPhone, iPad, Safari) : découpe à la demande en segments de 6 s ----------
// Safari refuse le MP4 fragmenté envoyé en continu : on lui sert une liste de lecture complète et on encode les segments autour de la position demandée.
const HLS_SEG = 6, HLS_AHEAD = 20, HLS_KEEP = 20;
const HLS_ROOT = path.join(os.tmpdir(), 'blush-hls');
const hlsSessions = new Map();
function hlsRm(dir) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
function hlsStop(se) { if (se.proc) { try { se.proc.kill('SIGKILL'); } catch (e) {} se.proc = null; } }
function hlsDrop(key) { const se = hlsSessions.get(key); if (!se) return; hlsStop(se); hlsSessions.delete(key); hlsRm(se.dir); }
function hlsCleanAll() { for (const k of [...hlsSessions.keys()]) hlsDrop(k); hlsRm(HLS_ROOT); }
setInterval(() => { const now = Date.now(); for (const [k, se] of hlsSessions) { if (now - se.used > 90000) hlsStop(se); if (now - se.used > 600000) hlsDrop(k); } }, 30000).unref();
function hlsParams(q) {
  const a = Math.max(0, parseInt(q.get('a'), 10) || 0);
  const qh = [1080, 720, 480, 360].includes(parseInt(q.get('q'), 10)) ? parseInt(q.get('q'), 10) : 0;
  const ad = Math.max(-5000, Math.min(5000, parseInt(q.get('ad'), 10) || 0));
  const sid = String(q.get('s') || 'x').replace(/[^a-zA-Z0-9]/g, '').slice(0, 24) || 'x';
  return { a, qh, ad, sid };
}
async function hlsPlaylist(file, q) {
  const { a, qh, ad, sid } = hlsParams(q);
  const pr = await probe(file), dur = pr.duration || 0;
  if (!dur) return { status: 404, headers: {}, body: null };
  const n = Math.max(1, Math.ceil(dur / HLS_SEG - 0.001));
  const qs = `p=${encodeURIComponent(file)}&a=${a}${qh ? '&q=' + qh : ''}${ad ? '&ad=' + ad : ''}&s=${sid}`;
  const L = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:' + HLS_SEG, '#EXT-X-MEDIA-SEQUENCE:0', '#EXT-X-PLAYLIST-TYPE:VOD', '#EXT-X-INDEPENDENT-SEGMENTS'];
  for (let i = 0; i < n; i++) { L.push('#EXTINF:' + Math.max(0.1, Math.min(HLS_SEG, dur - i * HLS_SEG)).toFixed(3) + ',', `seg.ts?${qs}&n=${i}`); }
  L.push('#EXT-X-ENDLIST', '');
  return { status: 200, headers: { 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-store' }, text: L.join('\n') };
}
function hlsStart(se, n) {
  hlsStop(se);
  const t = n * HLS_SEG;
  const args = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
  if (gpuEncoder) args.push('-hwaccel', 'auto');
  if (t > 0) args.push('-ss', String(t));
  args.push('-copyts', '-i', se.file, '-map', '0:v:0', '-map', `0:a:${se.a}?`);
  const h = se.qh || 1080;
  const rate = h >= 1080 ? ['6M', '12M'] : h >= 720 ? ['3M', '6M'] : h >= 480 ? ['1.5M', '3M'] : ['0.8M', '1.6M'];
  args.push('-vf', `scale=-2:'min(${h},ih)'`, '-maxrate', rate[0], '-bufsize', rate[1], ...encoderArgs(), '-bf', '0', '-pix_fmt', 'yuv420p', '-force_key_frames', `expr:gte(t,n_forced*${HLS_SEG})`);
  if (gpuEncoder === 'h264_nvenc') args.push('-forced-idr', '1');
  if (se.ad > 0) args.push('-af', `adelay=${se.ad}:all=1,aresample=async=1000`);
  else if (se.ad < 0) args.push('-af', `atrim=start=${(-se.ad / 1000).toFixed(3)},asetpts=PTS-STARTPTS,aresample=async=1000`);
  else args.push('-af', 'aresample=async=1000'); // le son reste calé sur ses horodatages, sans glisser
  args.push('-c:a', 'aac', '-b:a', h < 720 ? '128k' : '160k', '-ac', '2', '-sn', '-dn', '-map_metadata', '-1', '-map_chapters', '-1',
    '-f', 'hls', '-hls_time', String(HLS_SEG), '-hls_list_size', '0', '-hls_segment_type', 'mpegts', '-hls_flags', 'temp_file+independent_segments', '-start_number', String(n),
    '-hls_segment_filename', path.join(se.dir, '%d.ts'), path.join(se.dir, 'live.m3u8'));
  const proc = spawn(FFMPEG, args, { windowsHide: true });
  se.proc = proc; se.start = n; se.done = false;
  proc.stderr.on('data', () => {});
  proc.on('error', () => { if (se.proc === proc) se.proc = null; });
  proc.on('exit', code => { if (se.proc === proc) { se.proc = null; se.done = code === 0; } });
}
const hlsHas = (se, n) => fs.existsSync(path.join(se.dir, n + '.ts'));
function hlsHead(se) { let h = se.start; while (hlsHas(se, h)) h++; return h; } // premier segment pas encore prêt depuis le départ de l'encodeur
async function hlsSegment(file, q) {
  const { a, qh, ad, sid } = hlsParams(q);
  const n = Math.max(0, parseInt(q.get('n'), 10) || 0);
  const key = sid + '-' + crypto.createHash('sha1').update([keyOf(file), a, qh, ad].join('|')).digest('hex').slice(0, 12);
  let se = hlsSessions.get(key);
  if (!se) {
    for (const [k, o] of hlsSessions) if (k.startsWith(sid + '-')) hlsDrop(k); // un seul flux par appareil : changer de film, de piste ou de qualité libère l'ancien
    if (hlsSessions.size >= 6) hlsDrop([...hlsSessions.entries()].sort((x, y) => x[1].used - y[1].used)[0][0]);
    se = { file, a, qh, ad, dir: path.join(HLS_ROOT, key), proc: null, start: 0, done: false, used: 0 };
    fs.mkdirSync(se.dir, { recursive: true });
    hlsSessions.set(key, se);
  }
  se.used = Date.now(); se.last = n;
  const out = path.join(se.dir, n + '.ts');
  if (!hlsHas(se, n)) {
    const head = hlsHead(se);
    if (!se.proc || n < se.start || n > head + 3) hlsStart(se, n);
    for (let i = 0; i < 300 && !hlsHas(se, n); i++) {
      if (!se.proc && !hlsHas(se, n)) { if (se.done) break; return { status: 500, headers: {}, body: null }; }
      await new Promise(r => setTimeout(r, 100));
    }
    if (!hlsHas(se, n)) return { status: se.done ? 404 : 504, headers: {}, body: null };
  }
  // ne pas encoder tout le film d'avance, ni garder ce qui est loin derrière
  if (se.proc && hlsHead(se) > n + HLS_AHEAD) hlsStop(se);
  fs.readdir(se.dir, (e, names) => { if (!e) for (const f of names) { const i = parseInt(f, 10); if (f.endsWith('.ts') && (i < n - HLS_KEEP)) fs.unlink(path.join(se.dir, f), () => {}); } });
  const st = fs.statSync(out);
  return { status: 200, headers: { 'Content-Type': 'video/mp2t', 'Content-Length': String(st.size), 'Cache-Control': 'no-store' }, body: fs.createReadStream(out) };
}

function handleMedia(kind, file, q, range) {
  if (!allowed(file) || !fs.existsSync(file)) return { status: 404, headers: {}, body: null };
  if (kind === 'stream') return serveStream(file, q);
  return serveFile(file, range, q.get('dl') === '1');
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


// ---------- GPU encoding (NVIDIA / Intel / AMD), falls back to the CPU ----------
let gpuEncoder = null;
const ENC = {
  h264_nvenc: ['-c:v', 'h264_nvenc', '-preset', 'p4', '-cq', '23'],
  h264_qsv: ['-c:v', 'h264_qsv', '-global_quality', '23'],
  h264_amf: ['-c:v', 'h264_amf', '-quality', 'balanced', '-rc', 'cqp', '-qp_i', '22', '-qp_p', '24'],
  libx264: ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21']
};
function encoderArgs() { return ENC[gpuEncoder || 'libx264']; }
async function detectGpu() {
  for (const name of ['h264_nvenc', 'h264_qsv', 'h264_amf']) {
    try {
      await run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25', '-t', '0.4', ...ENC[name], '-f', 'null', '-'], { timeout: 15000 });
      gpuEncoder = name; return;
    } catch (e) {}
  }
}


// ---------- dominant accent colour of an image (for the dynamic UI tint) ----------
let accents = {};
function accentOf(file) {
  if (accents[file]) return Promise.resolve(accents[file]);
  return new Promise(resolve => {
    execFile(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-i', file, '-vf', 'scale=16:16:flags=area', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { encoding: 'buffer', maxBuffer: 1 << 20, timeout: 15000, windowsHide: true }, (err, out) => {
      if (err || !out || out.length < 768) return resolve(null);
      let best = null, bs = -1;
      for (let i = 0; i + 2 < out.length; i += 3) {
        const r = out[i] / 255, g = out[i + 1] / 255, b = out[i + 2] / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
        const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
        const score = sat * Math.min(1, mx * 1.6) * (l > 0.92 ? 0.2 : 1);
        if (score > bs) {
          bs = score;
          let h = 0;
          if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
          best = { h: Math.round(((h * 60) + 360) % 360), s: sat };
        }
      }
      if (!best || bs < 0.08) return resolve(null);
      const s = Math.round(Math.max(55, Math.min(95, best.s * 100 + 15)));
      const res = { pink: `hsl(${best.h} ${s}% 64%)`, soft: `hsl(${best.h} ${Math.max(45, s - 15)}% 84%)` };
      accents[file] = res; saveJson('accents.json', accents);
      resolve(res);
    });
  });
}

// ---------- seek-bar thumbnails ----------
const spriteJobs = new Map();
const SPRITE = { every: 20, cols: 10, w: 160, h: 90 };
function sprite(file) {
  if (!allowed(file)) return Promise.reject(new Error('forbidden'));
  const out = ud('sprites', idOf(file) + '.jpg');
  if (fs.existsSync(out)) return Promise.resolve({ path: out, ...SPRITE });
  if (spriteJobs.has(out)) return spriteJobs.get(out);
  const job = (async () => {
    const info = await probe(file);
    const n = Math.max(1, Math.ceil((info.duration || 60) / SPRITE.every));
    const rows = Math.ceil(n / SPRITE.cols);
    await fsp.mkdir(ud('sprites'), { recursive: true });
    const tmp = out + '.tmp.jpg';
    await run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-skip_frame', 'nokey', '-i', file, '-an', '-sn',
      '-vf', `fps=1/${SPRITE.every},scale=${SPRITE.w}:${SPRITE.h}:force_original_aspect_ratio=decrease,pad=${SPRITE.w}:${SPRITE.h}:(ow-iw)/2:(oh-ih)/2,tile=${SPRITE.cols}x${rows}`,
      '-frames:v', '1', '-q:v', '5', '-y', tmp], { timeout: 15 * 60e3 });
    await fsp.rename(tmp, out);
    return { path: out, ...SPRITE };
  })().finally(() => spriteJobs.delete(out));
  spriteJobs.set(out, job);
  return job;
}

// ---------- OpenSubtitles ----------
async function osFetch(p, opts = {}) {
  const r = await fetch('https://api.opensubtitles.com/api/v1' + p, { ...opts, headers: { 'Api-Key': config.osKey || '', 'User-Agent': 'Blush v' + app.getVersion(), 'Content-Type': 'application/json', Accept: 'application/json', ...(opts.headers || {}) }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('OpenSubtitles ' + r.status);
  return r.json();
}
async function osSearch(file, lang) {
  if (!config.osKey) throw new Error('clé OpenSubtitles manquante');
  const m = metas[keyOf(file)] || {};
  const params = new URLSearchParams({ languages: lang || 'fr' });
  if (m.episode) { const sh = shows[m.showKey] || {}; if (sh.tmdbId) params.set('parent_tmdb_id', sh.tmdbId); params.set('season_number', m.s); params.set('episode_number', m.e); }
  else if (m.tmdbId) params.set('tmdb_id', m.tmdbId);
  else params.set('query', parseName(path.basename(file)).title);
  const r = await osFetch('/subtitles?' + params);
  return (r.data || []).slice(0, 15).map(x => ({ id: (x.attributes.files[0] || {}).file_id, name: x.attributes.release || (x.attributes.files[0] || {}).file_name || 'Sous-titres', downloads: x.attributes.download_count || 0, lang: x.attributes.language })).filter(x => x.id);
}
async function osDownload(file, fileId, lang) {
  if (!allowed(file)) throw new Error('forbidden');
  const d = await osFetch('/download', { method: 'POST', body: JSON.stringify({ file_id: fileId, sub_format: 'srt' }) });
  if (!d.link) throw new Error(d.message || 'quota atteint');
  const r = await fetch(d.link, { signal: AbortSignal.timeout(30000) });
  const target = file.replace(/\.[^.\\/]+$/, '') + '.' + (lang || 'fr') + (fs.existsSync(file.replace(/\.[^.\\/]+$/, '') + '.' + (lang || 'fr') + '.srt') ? '.' + Date.now() % 1000 : '') + '.srt';
  await fsp.writeFile(target, Buffer.from(await r.arrayBuffer()));
  return target;
}

// ---------- library scan ----------
const stemOf = p => p.replace(/\.[^.\\/]+$/, '').toLowerCase();
async function walk(dir, depth, folder, out) {
  let entries;
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch (e) { if (depth === 0) throw e; return; }
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name.startsWith('$')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory() && depth < 5) await walk(full, depth + 1, folder || e.name, out);
    else if (e.isFile() && VIDEO.test(e.name)) out.vids.push({ path: full, name: e.name, folder });
    else if (e.isFile() && IMG.test(e.name)) out.imgs.set(FOLDER_ART.test(e.name) ? path.dirname(full).toLowerCase() + '#folder' : stemOf(full), full);
    else if (e.isFile() && SUB.test(e.name)) out.subs.push(full);
  }
}
function subLang(subPath, filmStem) {
  const rest = stemOf(subPath).slice(filmStem.length).replace(/^[._\s-]+/, '');
  return rest || '';
}
const EP_RE = [/^(.*?)[\s._-]*s(\d{1,2})[\s._-]*e(\d{1,3})/i, /^(.*?)[\s._-]+(\d{1,2})x(\d{2})(?!\d)/i];
function parseEpisode(name, folder) {
  const base = name.replace(/\.[^.]+$/, '');
  for (const re of EP_RE) {
    const m = base.match(re);
    if (m) {
      let show = m[1].replace(/[._]+/g, ' ').replace(/[\s\-\[(]+$/, '').replace(/\b(19|20)\d{2}\b\s*$/, '').trim();
      if (!show) show = (folder || '').replace(/[._]+/g, ' ').replace(/\b(saison|season)\s*\d+\b/i, '').trim() || 'Série';
      return { name: show.charAt(0).toUpperCase() + show.slice(1), key: show.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), s: parseInt(m[2], 10), e: parseInt(m[3], 10) };
    }
  }
  return null;
}
// ---------- classement par dossier : Films / Séries / Sagas ----------
// Un dossier nommé « Films », « Séries » ou « Sagas » impose le type de tout ce qu'il contient, quel que soit le nom des fichiers.
const CAT_RE = { film: /^(films?|movies?)$/, serie: /^(series?( tv)?|tv|shows?|animes?)$/, saga: /^(sagas?|collections?)$/ };
const CAT_DIR = { film: 'Films', serie: 'Séries', saga: 'Sagas' };
function rootOf(file) { const k = file.toLowerCase(); return getDirs().filter(d => k.startsWith(d.toLowerCase().replace(/[\\/]+$/, '') + path.sep)).sort((a, b) => b.length - a.length)[0] || ''; }
// -> { cat, sub } : catégorie imposée et dossiers situés sous le dossier de catégorie
function folderCat(file) {
  const root = rootOf(file); if (!root) return null;
  const segs = path.relative(root, path.dirname(file)).split(/[\\/]+/).filter(Boolean);
  for (let i = 0; i < segs.length; i++) for (const cat of ['serie', 'saga', 'film']) if (CAT_RE[cat].test(noAccent(segs[i]).trim())) return { cat, sub: segs.slice(i + 1) };
  const rb = noAccent(path.basename(root)); // un dossier de bibliothèque lui-même nommé Séries ou Sagas (pas Films : il contient souvent de tout)
  for (const cat of ['serie', 'saga']) if (CAT_RE[cat].test(rb)) return { cat, sub: segs };
  return null;
}
const showKeyOf = n => noAccent(n).replace(/[^a-z0-9]+/g, ' ').trim();
const SEASON_RE = /(?:saison|season|partie|part|chapitre|chapter|module|volume|vol|tome|livre|^s)[\s._-]*0*(\d{1,3})(?!\d)/i;
const cleanTitle = n => String(n).replace(/\.[^.]+$/, '').replace(/[_ ]?(full[- ]?hd|hd|4k|1080p|720p)$/i, '').replace(/^\s*\d{1,3}\s*[.)\-_:]\s*/, '').replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
function applyFolders(list) {
  const groups = new Map(); // série|saison -> épisodes rangés par dossier
  const unnumbered = new Map(); // série -> dossiers de saison sans numéro (placés après les saisons numérotées)
  for (const f of list) {
    const fc = folderCat(f.path); if (!fc) continue;
    if (fc.cat === 'film') { f.ep = null; f.cat = 'film'; continue; }
    if (fc.cat === 'saga') { f.ep = null; f.cat = 'saga'; if (fc.sub[0]) f.saga = fc.sub[0].replace(/[._]+/g, ' ').trim(); continue; }
    f.cat = 'serie';
    const base = f.name.replace(/\.[^.]+$/, '');
    const name = (fc.sub[0] || (f.ep && f.ep.name) || parseName(f.name).title || base).replace(/[._]+/g, ' ').trim();
    const show = { name: name.charAt(0).toUpperCase() + name.slice(1), key: showKeyOf(name) || 'serie' };
    if (f.ep) { f.ep = { ...f.ep, ...show }; continue; } // nom du type S01E02 : on garde ses numéros
    const sdir = fc.sub[1] || '';
    const sm = SEASON_RE.exec(noAccent(sdir));
    const m = /(?:^|[\s._\-\[(])(?:e|ep|episode|épisode)[\s._-]*0*(\d{1,3})(?!\d)/i.exec(base) || /^\s*0*(\d{1,3})(?=[\s._\-)\]]|$)/.exec(base) || /[\s._]-[\s._]*0*(\d{1,3})(?=[\s._\-\[(]|$)/.exec(base);
    f.ep = { ...show, s: sm ? parseInt(sm[1], 10) : sdir ? -1 : 1, e: m ? parseInt(m[1], 10) : 0, title: cleanTitle(f.name) };
    if (sdir) f.ep.sname = sdir.replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
    f.ep.ord = fc.sub.slice(1).join('/') + '/' + f.name;
    if (!sm && sdir) { if (!unnumbered.has(show.key)) unnumbered.set(show.key, new Set()); unnumbered.get(show.key).add(sdir); }
  }
  for (const [key, dirs] of unnumbered) {
    let max = 0; for (const f of list) if (f.ep && f.ep.key === key && f.ep.s > max) max = f.ep.s;
    const order = [...dirs].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    for (const f of list) if (f.ep && f.ep.key === key && f.ep.s === -1) f.ep.s = max + 1 + order.indexOf(folderCat(f.path).sub[1]);
  }
  for (const f of list) if (f.cat === 'serie' && f.ep && f.ep.ord) { const k = f.ep.key + '|' + f.ep.s; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  for (const l of groups.values()) {
    // numéros absents ou en double dans la saison : on renumérote dans l'ordre des dossiers puis des noms
    const nums = l.map(f => f.ep.e), bad = nums.some(n => !n) || new Set(nums).size !== nums.length;
    if (bad) l.sort((a, b) => a.ep.ord.localeCompare(b.ep.ord, 'fr', { numeric: true })).forEach((f, i) => { f.ep.e = i + 1; });
    for (const f of l) delete f.ep.ord;
  }
}
async function scan() {
  const out = { vids: [], imgs: new Map(), subs: [] };
  for (const dir of getDirs()) { try { await walk(dir, 0, '', out); } catch (e) { out.errors = (out.errors || []).concat(dir); } }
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
        id, path: v.path, name: v.name, folder: v.folder, size: st.size, ep: parseEpisode(v.name, v.folder),
        added: st.birthtimeMs || st.mtimeMs,
        poster: poster ? poster + '?v=' + Math.round((await fsp.stat(poster)).mtimeMs) : '',
        thumb: fs.existsSync(thumb) ? thumb : '',
        extSubs: ext,
        probe: p && p.ver === 3 && p.sig === st.size + ':' + Math.round(st.mtimeMs) ? p : null
      });
    } catch (e) { /* vanished */ }
  }
  applyFolders(list);
  films = list;
  list.errors = out.errors || [];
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
          try { if (f.ep) await identifyEpisode(f); else await identify(f); } catch (e) {
            metas[keyOf(f.path)] = { error: String(e.message || e), at: Date.now() };
            if (/401|invalid/i.test(String(e.message))) { notify('tmdb-error', 'Clé TMDB refusée'); break; }
          }
          saveJson('metas.json', metas);
          notify('meta-updated', { path: f.path, meta: metas[keyOf(f.path)] });
          reconcileRequests();
        }
      }
    } while (bgAgain);
  } finally { bgRunning = false; }
}

// ---------- TMDB ----------
async function tmdb(p, params = {}) {
  const u = new URL((process.env.BLUSH_TMDB_BASE || 'https://api.themoviedb.org/3') + p);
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
let shows = {};
async function identifyShow(ep) {
  const key = ep.key;
  const cur = shows[key];
  const overrideId = (config.showOverrides || {})[key];
  if (cur && cur.tmdbId && (!overrideId || overrideId === cur.tmdbId)) return cur;
  if (cur && cur.none && !overrideId && Date.now() - (cur.at || 0) < 7 * 864e5) return cur;
  let id = overrideId;
  if (!id) {
    const r = await tmdb('/search/tv', { query: ep.name });
    id = r.results && r.results[0] && r.results[0].id;
  }
  if (!id) { shows[key] = { none: true, at: Date.now(), name: ep.name }; saveJson('shows.json', shows); return shows[key]; }
  shows[key] = await showDetails(id);
  saveJson('shows.json', shows);
  return shows[key];
}
async function showDetails(id) {
  const d = await tmdb('/tv/' + id, { append_to_response: 'credits,videos,images,content_ratings', include_video_language: 'fr,en', include_image_language: 'fr,en,null' });
  const img = (p, size, kind) => p ? download('https://image.tmdb.org/t/p/' + size + p, ud('img', 'tv' + id + '-' + kind + path.extname(p))).catch(() => '') : Promise.resolve('');
  const logoPath = ((d.images && d.images.logos) || []).sort((a, b) => (a.iso_639_1 === 'fr' ? -1 : 0) - (b.iso_639_1 === 'fr' ? -1 : 0))[0];
  const [poster, backdrop, backdropHd, logo] = await Promise.all([img(d.poster_path, 'w500', 'poster'), img(d.backdrop_path, 'w780', 'bd'), img(d.backdrop_path, 'w1280', 'bdhd'), img(logoPath && logoPath.file_path, 'w500', 'logo')]);
  const vids = ((d.videos && d.videos.results) || []).filter(v => v.site === 'YouTube' && /Trailer|Teaser/.test(v.type));
  const fr = ((d.content_ratings && d.content_ratings.results) || []).find(r => r.iso_3166_1 === 'FR');
  return {
    tmdbId: d.id, tv: true, title: d.name, original: d.original_name, year: (d.first_air_date || '').slice(0, 4), release: d.first_air_date || '',
    overview: d.overview || '', genres: (d.genres || []).map(g => g.name), runtime: (d.episode_run_time || [])[0] || 0, vote: d.vote_average || 0,
    director: (d.created_by || []).map(c => c.name).slice(0, 2), cast: ((d.credits && d.credits.cast) || []).slice(0, 6).map(c => c.name),
    seasonsCount: d.number_of_seasons || 0, trailer: (vids.find(v => v.iso_639_1 === 'fr') || vids[0] || {}).key || '', cert: fr ? fr.rating : '',
    poster, backdrop, backdropHd, logo, seasons: {}, at: Date.now()
  };
}
async function identifyEpisode(f) {
  const show = await identifyShow(f.ep);
  if (!show || !show.tmdbId) { metas[keyOf(f.path)] = { none: true, at: Date.now() }; return; }
  if (!show.seasons[f.ep.s]) {
    try {
      const sd = await tmdb('/tv/' + show.tmdbId + '/season/' + f.ep.s);
      show.seasons[f.ep.s] = (sd.episodes || []).map(e => ({ e: e.episode_number, name: e.name, overview: e.overview, still: e.still_path || '', runtime: e.runtime || 0, air: e.air_date || '' }));
    } catch (e) { show.seasons[f.ep.s] = []; }
    saveJson('shows.json', shows);
  }
  const e = (show.seasons[f.ep.s] || []).find(x => x.e === f.ep.e);
  let still = '';
  if (e && e.still) still = await download('https://image.tmdb.org/t/p/w500' + e.still, ud('img', 'tv' + show.tmdbId + '-s' + f.ep.s + 'e' + f.ep.e + path.extname(e.still))).catch(() => '');
  metas[keyOf(f.path)] = { episode: true, showKey: f.ep.key, tmdbId: show.tmdbId, s: f.ep.s, e: f.ep.e, name: e ? e.name : '', overview: e ? e.overview : '', runtime: e ? e.runtime : show.runtime, still, at: Date.now() };
  notify('show-updated', { key: f.ep.key, show });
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

// ---------- lot E: TMDB extras (providers, people, suggestions, moods, OMDb) ----------
const TIMG = (p, size) => p ? 'https://image.tmdb.org/t/p/' + size + p : '';
const lite = r => ({ id: r.id, title: r.title || '', year: (r.release_date || '').slice(0, 4), date: r.release_date || '', poster: TIMG(r.poster_path, 'w342'), backdrop: TIMG(r.backdrop_path, 'w300'), vote: r.vote_average || 0 });
const memo = new Map();
async function cached(key, ttl, fn) {
  const c = memo.get(key); if (c && Date.now() - c.at < ttl) return c.v;
  const v = await fn(); memo.set(key, { at: Date.now(), v });
  if (memo.size > 400) memo.delete(memo.keys().next().value);
  return v;
}
const omdbKey = () => String(config.omdbKey || '').trim();
let ratingsDb = null;
async function omdbRatings(imdb) {
  if (!omdbKey() || !imdb) return null;
  ratingsDb = ratingsDb || loadJson('ratings.json', {});
  const c = ratingsDb[imdb]; if (c && Date.now() - c.at < 7 * 864e5) return c.v;
  const u = new URL(process.env.BLUSH_OMDB_BASE || 'https://www.omdbapi.com/'); u.searchParams.set('apikey', omdbKey()); u.searchParams.set('i', imdb);
  const r = await fetch(u, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('OMDb ' + r.status);
  const j = await r.json(); if (j.Response === 'False') { if (/invalid api key/i.test(j.Error || '')) throw new Error('clé OMDb refusée'); return null; }
  const by = n => ((j.Ratings || []).find(x => x.Source === n) || {}).Value || '';
  const v = { imdb: by('Internet Movie Database') || (j.imdbRating && j.imdbRating !== 'N/A' ? j.imdbRating + '/10' : ''), votes: j.imdbVotes && j.imdbVotes !== 'N/A' ? j.imdbVotes : '', rt: by('Rotten Tomatoes'), mc: by('Metacritic') };
  ratingsDb[imdb] = { at: Date.now(), v }; saveJson('ratings.json', ratingsDb);
  return v;
}
async function movieCard(id) {
  return cached('mv' + id, 3600e3, async () => {
    const d = await tmdb('/movie/' + id, { append_to_response: 'credits,watch/providers,external_ids' });
    const wp = ((d['watch/providers'] || {}).results || {}).FR || {};
    const names = l => (l || []).map(x => x.provider_name).filter(Boolean);
    const crew = ((d.credits || {}).crew || []).filter(c => c.job === 'Director').slice(0, 2).map(c => ({ id: c.id, name: c.name }));
    const cast = ((d.credits || {}).cast || []).slice(0, 6).map(c => ({ id: c.id, name: c.name }));
    const imdb = d.imdb_id || ((d.external_ids || {}).imdb_id) || '';
    let ratings = null; try { ratings = await omdbRatings(imdb); } catch (e) { ratings = { error: String(e.message || e) }; }
    return { id: d.id, title: d.title || '', year: (d.release_date || '').slice(0, 4), date: d.release_date || '', overview: d.overview || '', vote: d.vote_average || 0, runtime: d.runtime || 0, genres: (d.genres || []).map(g => g.name), poster: TIMG(d.poster_path, 'w500'), directors: crew, cast, imdb,
      providers: { link: wp.link || '', flatrate: names(wp.flatrate), rent: names(wp.rent), buy: names(wp.buy) }, ratings };
  });
}
async function personCard(name, id) {
  if (!id) {
    const r = await cached('ps' + noAccent(name), 24 * 3600e3, () => tmdb('/search/person', { query: name, include_adult: 'false' }));
    const res = r.results || []; const hit = res.find(x => noAccent(x.name) === noAccent(name)) || res[0];
    if (!hit) return null; id = hit.id;
  }
  return cached('pe' + id, 12 * 3600e3, async () => {
    const d = await tmdb('/person/' + id, { append_to_response: 'movie_credits' });
    const mc = d.movie_credits || {};
    const dedupe = l => { const m = new Map(); for (const x of l) if (x.id && !m.has(x.id)) m.set(x.id, x); return [...m.values()]; };
    const directed = dedupe((mc.crew || []).filter(c => c.job === 'Director')).map(lite).sort((a, b) => (b.date || '9').localeCompare(a.date || '9'));
    const todayIso = new Date().toISOString().slice(0, 10), future = c => (c.release_date || '') >= todayIso;
    const actAll = dedupe((mc.cast || []).filter(c => !/\b(self|himself|herself|narrator)\b/i.test(c.character || '') && ((c.vote_count || 0) >= 20 || future(c))));
    const acted = [...actAll.filter(future), ...actAll.filter(c => !future(c)).sort((a, b) => (b.popularity || 0) - (a.popularity || 0)).slice(0, 80)].map(lite).sort((a, b) => (b.date || '9').localeCompare(a.date || '9'));
    return { id: d.id, name: d.name, dept: d.known_for_department || '', photo: TIMG(d.profile_path, 'w185'), directed, acted };
  });
}
async function suggestFrom(seeds) {
  const ids = [...new Set((seeds || []).map(Number).filter(Boolean))].slice(0, 8);
  const score = new Map();
  for (const sid of ids) {
    let r; try { r = await cached('rc' + sid, 3 * 864e5, () => tmdb('/movie/' + sid + '/recommendations')); } catch (e) { continue; }
    for (const x of (r.results || []).slice(0, 15)) {
      if (!x.id || ids.includes(x.id) || haveTmdb(x.id) || !x.poster_path) continue;
      const c = score.get(x.id) || { x, n: 0, from: sid }; c.n++; score.set(x.id, c);
    }
  }
  return [...score.values()].sort((a, b) => (b.n - a.n) || ((b.x.vote_average || 0) - (a.x.vote_average || 0))).slice(0, 24).map(c => ({ ...lite(c.x), from: c.from }));
}
async function moodSearch(q) {
  const terms = String(q || '').split(/[|,]/).map(t => t.trim()).filter(Boolean).slice(0, 4);
  if (!terms.length) return { list: [], keywords: [] };
  return cached('md' + terms.join('|').toLowerCase(), 6 * 3600e3, async () => {
    const kws = [];
    for (const t of terms) { const r = await tmdb('/search/keyword', { query: t }); for (const k of (r.results || []).slice(0, 2)) if (!kws.some(x => x.id === k.id)) kws.push({ id: k.id, name: k.name }); }
    if (!kws.length) return { list: [], keywords: [] };
    const out = new Map();
    for (const page of [1, 2]) {
      const r = await tmdb('/discover/movie', { with_keywords: kws.map(k => k.id).join('|'), sort_by: 'popularity.desc', 'vote_count.gte': 150, include_adult: 'false', page });
      for (const x of (r.results || [])) if (x.id && !out.has(x.id)) out.set(x.id, lite(x));
    }
    return { list: [...out.values()].slice(0, 40), keywords: kws.map(k => k.name) };
  });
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
function watchAll(dirs) {
  for (const w of watchers) { try { w.close(); } catch (e) {} }
  watchers = [];
  for (const dir of dirs) {
    try {
      const w = fs.watch(dir, { recursive: true }, () => {
        clearTimeout(watchTimer);
        watchTimer = setTimeout(() => notify('library-changed'), 1200);
      });
      w.on('error', () => {});
      watchers.push(w);
    } catch (e) {}
  }
}
function getDirs() {
  if (!Array.isArray(config.dirs) || !config.dirs.length) config.dirs = [config.dir || defaultDir()];
  return config.dirs;
}

// ---------- API used by both the app (IPC) and the LAN page (HTTP) ----------
let state = { profiles: [], data: {} };
// ---------- profiles with optional password ----------
const tokens = new Map(); // token -> profile id
const attempts = {};
function publicProfile(p) { return { id: p.id, name: p.name, color: p.color || 0, theme: p.theme || 0, kid: !!p.kid, avatar: p.avatar || '', locked: !!p.pwHash, group: p.group || '', admin: p.id === adminId(), pin: !!p.pin, kidHours: p.kid ? p.kidHours || null : null, kidLimit: p.kid ? p.kidLimit || 0 : 0 }; }
function adminId() { if (!state.adminId || !state.profiles.some(p => p.id === state.adminId)) state.adminId = state.profiles[0] ? state.profiles[0].id : ''; return state.adminId; }
const isAdminTok = tok => !!tok && tokens.get(tok) === adminId();
function needAdmin(tok) {
  const a = state.profiles.find(p => p.id === adminId());
  if (!a || !isAdminTok(tok)) throw new Error('réservé au compte admin');
  if (!a.pwHash) throw new Error('mets d\u2019abord un mot de passe sur le profil admin');
}
function setPw(p, pw) { p.pin = /^\d{4}$/.test(pw); p.pwSalt = crypto.randomBytes(16).toString('hex'); p.pwHash = crypto.scryptSync(pw, p.pwSalt, 32).toString('hex'); }
function checkPw(p, pw) { const h = crypto.scryptSync(pw, p.pwSalt, 32); return crypto.timingSafeEqual(h, Buffer.from(p.pwHash, 'hex')); }
function grantToken(pid) { const t = crypto.randomBytes(24).toString('hex'); tokens.set(t, pid); return t; }
function needToken(pid, token) {
  const p = state.profiles.find(x => x.id === pid);
  if (!p) throw new Error('profil inconnu');
  if (p.pwHash && tokens.get(token) !== pid && !(isAdminTok(token) && state.profiles.find(x => x.id === adminId()).pwHash)) throw new Error('profil verrouillé');
}

// ---------- lot 4: disks, new-film alerts, film requests, subtitle search ----------
function diskInfos() {
  return getDirs().map(d => {
    try { const s = fs.statfsSync(d); return { dir: d, total: s.bsize * s.blocks, free: s.bsize * s.bavail }; } catch (e) { return { dir: d, total: 0, free: 0 }; }
  });
}
let known;
const niceName = n => String(n || '').replace(/\.[^.\\/]+$/, '').replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
function checkNew(list) {
  if (known === undefined) { const k = loadJson('known.json', null); known = Array.isArray(k) ? new Set(k) : null; }
  const paths = list.map(f => f.path);
  if (known === null) { if (!paths.length) return; known = new Set(paths); saveJson('known.json', paths); return; }
  const fresh = list.filter(f => !known.has(f.path));
  if (!fresh.length) return;
  for (const q of paths) known.add(q);
  saveJson('known.json', [...known]);
  const movs = fresh.filter(f => !f.ep), eps = fresh.length - movs.length;
  const body = movs.length === 1 && !eps ? niceName(movs[0].name)
    : (movs.length ? movs.length + ' films' + (eps ? ' et ' + eps + ' épisode' + (eps > 1 ? 's' : '') : '') : eps + ' épisode' + (eps > 1 ? 's' : ''));
  notify('films-added', { id: fresh[0].id, body });
  const seen = win && !win.isDestroyed() && win.isVisible() && win.isFocused();
  if (config.notifyAdded !== false && !seen && Notification.isSupported()) {
    try { const n = new Notification({ title: 'Nouveau dans Blush', body }); n.on('click', () => { showWin(); notify('open-film', fresh[0].id); }); n.show(); } catch (e) {}
  }
}
const reqList = () => (state.requests = state.requests || []);
const haveTmdb = id => films.some(f => { const m = metas[keyOf(f.path)]; return m && !m.episode && !m.tv && m.tmdbId === id; });
function reconcileRequests() {
  const rq = reqList(); if (!rq.some(r => r.status === 'pending')) return;
  let ch = false;
  for (const r of rq) if (r.status === 'pending') {
    const hit = films.find(f => { const m = metas[keyOf(f.path)]; return m && !m.episode && !m.tv && m.tmdbId === r.tmdbId; });
    if (hit) { r.status = 'added'; r.filmId = hit.id; r.doneAt = Date.now(); r.seen = false; ch = true; }
  }
  if (ch) { saveJson('state.json', state); notify('requests-changed'); }
}
const noAccent = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const subCache = new Map();
async function subCues(file) {
  let st; try { st = await fsp.stat(file); } catch (e) { return []; }
  const sig = st.size + ':' + Math.round(st.mtimeMs), c = subCache.get(file);
  if (c && c.sig === sig) return c.cues;
  let txt; try { txt = decodeText(await fsp.readFile(file)).replace(/\r/g, ''); } catch (e) { return []; }
  const cues = [], re = /(?:(\d+):)?(\d{2}):(\d{2})[.,](\d{3})[ \t]*-->[^\n]*\n([\s\S]*?)(?=\n[ \t]*\n|$)/g;
  let m;
  while ((m = re.exec(txt))) {
    const text = m[5].replace(/<[^>]+>|\{[^}]*\}/g, '').replace(/\n+/g, ' ').trim();
    if (text) cues.push({ t: (+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000, text, n: noAccent(text) });
  }
  if (subCache.size > 400) subCache.delete(subCache.keys().next().value);
  subCache.set(file, { sig, cues });
  return cues;
}
async function subSearch(q) {
  const s = noAccent(String(q || '')).trim().replace(/\s+/g, ' ');
  if (s.length < 3 || s.length > 80) return [];
  const out = [];
  for (const f of films.slice()) {
    const subs = (f.extSubs || []).filter(x => x.fmt === 'srt' || x.fmt === 'vtt').slice(0, 2);
    for (const sub of subs) {
      const cues = await subCues(sub.path); let n = 0;
      for (const c of cues) if (c.n.includes(s)) { out.push({ id: f.id, t: c.t, text: c.text.slice(0, 200), label: sub.label || '' }); if (++n >= 3) break; }
      if (n) break;
    }
    if (out.length >= 60) break;
  }
  return out;
}

// ---------- lot 5: activity journal, remote stats, guest links ----------
let journal = [], remoteDays = {}, ctx = null, statsDirty = false;
function logEvent(kind, pid, detail) {
  const p = state.profiles.find(x => x.id === pid);
  journal.push({ t: Date.now(), k: kind, pid: pid || '', name: p ? p.name : '', d: String(detail || '').slice(0, 140), via: ctx ? ctx.via : 'app', ip: ctx ? ctx.ip : '', cc: ctx ? ctx.cc : '' });
  if (journal.length > 600) journal.splice(0, journal.length - 600);
  saveJson('journal.json', journal);
  if (ctx && ctx.via === 'remote') { const d = dayStat(); if (kind === 'login') d.logins++; if (kind === 'play') d.plays++; statsDirty = true; }
}
const dayKeyNow = () => new Date().toISOString().slice(0, 10);
function dayStat() { const k = dayKeyNow(); return remoteDays[k] || (remoteDays[k] = { req: 0, bytes: 0, logins: 0, plays: 0, v: [], cc: {} }); }
function noteRemote(req, res) {
  const ip = String(req.headers['cf-connecting-ip'] || ''), cc = String(req.headers['cf-ipcountry'] || '').slice(0, 2).toUpperCase();
  const d = dayStat(), h = crypto.createHash('sha1').update(ip || 'x').digest('hex').slice(0, 8);
  d.req++; if (!d.v.includes(h) && d.v.length < 500) { d.v.push(h); if (cc) d.cc[cc] = (d.cc[cc] || 0) + 1; }
  const b0 = req.socket.bytesWritten;
  res.on('close', () => { d.bytes += Math.max(0, req.socket.bytesWritten - b0); statsDirty = true; });
  statsDirty = true;
}
setInterval(() => {
  if (statsDirty) { statsDirty = false; for (const k of Object.keys(remoteDays)) if (Date.now() - new Date(k).getTime() > 120 * 864e5) delete remoteDays[k]; saveJson('remote-stats.json', remoteDays); }
}, 30000).unref();
const hoursOk = h => h && /^\d{2}:\d{2}$/.test(h.from) && /^\d{2}:\d{2}$/.test(h.to) ? { from: h.from, to: h.to } : null;
function purgeGuests() {
  const now = Date.now(), gs = (state.guests = state.guests || []), dead = gs.filter(g => g.exp <= now);
  if (!dead.length) return;
  for (const g of dead) { state.profiles = state.profiles.filter(p => p.id !== g.pid); delete state.data[g.pid]; for (const [t, pid] of tokens) if (pid === g.pid) tokens.delete(t); }
  state.guests = gs.filter(g => g.exp > now);
  saveJson('state.json', state);
}
setInterval(purgeGuests, 10 * 60e3).unref();
const guestBase = () => (config.remote && config.remoteUrl ? config.remoteUrl : lanServer ? lanUrl() : '');
const humanProfiles = () => state.profiles.filter(p => !p.guest);

let nowCache = null;
const API = {
  async defaultDir() { return getDirs()[0]; },
  async dirs() { return getDirs(); },
  async addDir(p) { if (p && !getDirs().some(d => d.toLowerCase() === p.toLowerCase())) { config.dirs.push(p); saveJson('config.json', config); } return getDirs(); },
  async removeDir(p) { config.dirs = getDirs().filter(d => d !== p); if (!config.dirs.length) config.dirs = [defaultDir()]; saveJson('config.json', config); return getDirs(); },
  // Titres privés (non répertoriés) : seul le profil qui les a marqués les reçoit dans sa bibliothèque.
  async privSet(pid, token, key, on, paths) {
    needToken(pid, token);
    const pr = state.priv || (state.priv = { f: {}, s: {} });
    const set = (map, k) => { const owner = map[k]; if (owner && owner !== pid && state.profiles.some(x => x.id === owner)) throw new Error('privé pour un autre profil'); if (on) map[k] = pid; else delete map[k]; };
    if (String(key).startsWith('s:')) set(pr.s, String(key).slice(2));
    else for (const fp of (Array.isArray(paths) && paths.length ? paths : [String(key).slice(2)]).slice(0, 50)) set(pr.f, keyOf(String(fp)));
    saveJson('state.json', state);
    notify('library-changed');
    return true;
  },
  async scan(pid, token) {
    try {
      const dirs = getDirs();
      currentDirs = dirs.slice();
      await fsp.mkdir(dirs[0], { recursive: true }).catch(() => {});
      const full = await scan();
      let viewer = null;
      try { if (pid) { needToken(pid, token); viewer = pid; } } catch (e) {}
      const pr = state.priv || { f: {}, s: {} };
      const alive = id => id && state.profiles.some(x => x.id === id) ? id : null; // profil supprimé : le titre redevient visible
      const ownerOf = f => alive(pr.f[keyOf(f.path)]) || (f.ep ? alive(pr.s[f.ep.key]) : null);
      const list = full.filter(f => { const o = ownerOf(f); return !o || o === viewer; }).map(f => ownerOf(f) ? { ...f, priv: true } : f);
      list.errors = full.errors;
      watchAll(dirs);
      checkNew(full);
      reconcileRequests();
      background();
      const showKeys = [...new Set(list.filter(f => f.ep).map(f => f.ep.key))];
      return { ok: true, films: list, dirs, errors: list.errors, metas: Object.fromEntries(list.map(f => [f.path, metas[keyOf(f.path)] || null])), shows: Object.fromEntries(showKeys.map(k => [k, shows[k] || null])) };
    } catch (e) { return { ok: false, error: e.code || e.message }; }
  },
  async diskInfo() { return diskInfos(); },
  async subSearch(q) { return subSearch(q); },
  async requestList(pid, token) {
    needToken(pid, token);
    return { admin: pid === adminId(), list: reqList().map(r => ({ ...r, mine: r.pid === pid })).sort((a, b) => b.at - a.at) };
  },
  async requestAdd(pid, token, it) {
    needToken(pid, token);
    const id = Number(it && it.tmdbId); if (!id) throw new Error('film invalide');
    const rq = reqList();
    if (rq.some(r => r.tmdbId === id && r.status === 'pending')) return { dup: true };
    if (haveTmdb(id)) return { have: true };
    const p = state.profiles.find(x => x.id === pid), title = String(it.title || '').slice(0, 120);
    rq.push({ id: crypto.randomBytes(5).toString('hex'), pid, name: p.name, tmdbId: id, title, year: String(it.year || '').slice(0, 4), poster: /^https:\/\/image\.tmdb\.org\//.test(it.poster || '') ? it.poster : '', at: Date.now(), status: 'pending' });
    if (rq.length > 300) rq.splice(0, rq.length - 300);
    saveJson('state.json', state);
    notify('requests-changed');
    if (pid !== adminId() && Notification.isSupported()) { try { const n = new Notification({ title: 'Demande de film', body: p.name + ' voudrait voir « ' + title + ' »' }); n.on('click', () => { showWin(); notify('open-requests'); }); n.show(); } catch (e) {} }
    return { ok: true };
  },
  async requestSet(pid, token, id, status) {
    needToken(pid, token);
    if (pid !== adminId()) throw new Error('réservé au compte admin');
    if (!['pending', 'added', 'declined'].includes(status)) throw new Error('bad');
    const r = reqList().find(x => x.id === id); if (!r) throw new Error('introuvable');
    r.status = status; r.doneAt = status === 'pending' ? 0 : Date.now(); r.seen = status !== 'added';
    saveJson('state.json', state); notify('requests-changed'); return true;
  },
  async requestDelete(pid, token, id) {
    needToken(pid, token);
    const rq = reqList(), i = rq.findIndex(x => x.id === id); if (i < 0) return true;
    if (rq[i].pid !== pid && pid !== adminId()) throw new Error('pas ta demande');
    rq.splice(i, 1); saveJson('state.json', state); notify('requests-changed'); return true;
  },
  async requestAck(pid, token) {
    needToken(pid, token);
    const mine = reqList().filter(r => r.pid === pid && r.status === 'added' && !r.seen);
    for (const r of mine) r.seen = true;
    if (mine.length) saveJson('state.json', state);
    return mine.map(r => ({ title: r.title, filmId: r.filmId }));
  },
  async journalPlay(pid, token, title) { needToken(pid, token); logEvent('play', pid, title); return true; },
  async journal(token) { needAdmin(token); return journal.slice(-250).reverse(); },
  async remoteStats(token) {
    needAdmin(token);
    const days = []; for (let i = 13; i >= 0; i--) { const k = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10), d = remoteDays[k]; days.push({ d: k, req: d ? d.req : 0, mb: d ? Math.round(d.bytes / 1048576) : 0, visitors: d ? d.v.length : 0, logins: d ? d.logins : 0, plays: d ? d.plays : 0 }); }
    const cc = {}; for (const d of Object.values(remoteDays)) for (const [c, n] of Object.entries(d.cc || {})) cc[c] = (cc[c] || 0) + n;
    const tot = Object.values(remoteDays).reduce((a, d) => ({ bytes: a.bytes + d.bytes, logins: a.logins + d.logins, plays: a.plays + d.plays }), { bytes: 0, logins: 0, plays: 0 });
    return { days, countries: Object.entries(cc).sort((a, b) => b[1] - a[1]).slice(0, 8), totalMb: Math.round(tot.bytes / 1048576), logins: tot.logins, plays: tot.plays, last: journal.filter(e => e.via === 'remote' && e.k === 'login').slice(-8).reverse() };
  },
  async guestCreate(token, hours, label) {
    needAdmin(token); purgeGuests();
    const gs = (state.guests = state.guests || []); if (gs.length >= 10) throw new Error('10 liens invités maximum');
    const h = Math.max(1, Math.min(72, Math.round(Number(hours) || 24)));
    const code = crypto.randomBytes(9).toString('hex'), pid = 'g' + crypto.randomBytes(5).toString('hex');
    state.profiles.push({ id: pid, name: String(label || 'Invité').trim().slice(0, 20) || 'Invité', color: 6, theme: 0, guest: true });
    gs.push({ code, pid, exp: Date.now() + h * 3600e3, at: Date.now() });
    saveJson('state.json', state); logEvent('guestnew', adminId(), 'lien ' + h + ' h');
    return { code, url: guestBase() ? guestBase() + '/?invite=' + code : '', exp: gs[gs.length - 1].exp };
  },
  async guestList(token) { needAdmin(token); purgeGuests(); return (state.guests || []).map(g => ({ code: g.code, exp: g.exp, name: (state.profiles.find(p => p.id === g.pid) || {}).name || 'Invité', url: guestBase() ? guestBase() + '/?invite=' + g.code : '' })); },
  async guestRevoke(token, code) {
    needAdmin(token); const g = (state.guests || []).find(x => x.code === code); if (!g) return true;
    g.exp = 0; purgeGuests(); logEvent('guestdel', adminId(), 'lien révoqué'); return true;
  },
  async guestJoin(code) {
    purgeGuests();
    const g = (state.guests || []).find(x => x.code === String(code || ''));
    if (!g) throw new Error('lien expiré ou invalide');
    const gp = state.profiles.find(p => p.id === g.pid); if (!gp) throw new Error('lien expiré ou invalide');
    logEvent('guest', gp.id, 'a ouvert le lien invité');
    return { profile: publicProfile(gp), token: grantToken(gp.id), exp: g.exp };
  },
  async stateGet() { purgeGuests(); adminId(); return { profiles: humanProfiles().map(publicProfile), groups: state.groups || [] }; },
  async groupSave(tok, g) {
    needAdmin(tok);
    state.groups = state.groups || [];
    const name = String((g && g.name) || '').trim().slice(0, 30) || 'Groupe';
    let x = g && g.id && state.groups.find(y => y.id === g.id);
    if (x) x.name = name; else { if (state.groups.length >= 30) throw new Error('30 groupes maximum'); x = { id: 'g' + crypto.randomBytes(5).toString('hex'), name }; state.groups.push(x); }
    saveJson('state.json', state); return state.groups;
  },
  async groupDelete(tok, id) {
    needAdmin(tok);
    state.groups = (state.groups || []).filter(g => g.id !== id);
    for (const p of state.profiles) if (p.group === id) p.group = '';
    saveJson('state.json', state); return state.groups;
  },
  async groupOrder(tok, ids) {
    needAdmin(tok);
    const by = Object.fromEntries((state.groups || []).map(g => [g.id, g]));
    state.groups = ids.map(i => by[i]).filter(Boolean).concat((state.groups || []).filter(g => !ids.includes(g.id)));
    saveJson('state.json', state); return state.groups;
  },
  async profileMove(tok, pid, gid) {
    needAdmin(tok);
    const p = state.profiles.find(x => x.id === pid); if (!p) throw new Error('profil inconnu');
    p.group = (state.groups || []).some(g => g.id === gid) ? gid : '';
    saveJson('state.json', state); return true;
  },
  async adminClearPassword(tok, pid) {
    needAdmin(tok);
    const p = state.profiles.find(x => x.id === pid); if (!p) throw new Error('profil inconnu');
    if (p.id === adminId()) throw new Error('impossible sur le profil admin');
    delete p.pwHash; delete p.pwSalt; saveJson('state.json', state); return true;
  },
  async adminTransfer(tok, pid) {
    needAdmin(tok);
    if (!state.profiles.some(x => x.id === pid)) throw new Error('profil inconnu');
    state.adminId = pid; saveJson('state.json', state); return true;
  },
  async unlockProfile(pid, pw) {
    const p = state.profiles.find(x => x.id === pid);
    if (!p) throw new Error('profil inconnu');
    if (!p.pwHash) { logEvent('login', pid, p.guest ? 'invité' : ''); return grantToken(pid); }
    const a = attempts[pid] || (attempts[pid] = { n: 0, at: 0 });
    if (a.n >= 5 && Date.now() - a.at < 60e3) throw new Error('trop d’essais, attends une minute');
    if (Date.now() - a.at > 60e3) a.n = 0;
    if (!checkPw(p, String(pw || ''))) { a.n++; a.at = Date.now(); logEvent('loginfail', pid, 'essai ' + a.n); throw new Error('mot de passe incorrect'); }
    a.n = 0;
    logEvent('login', pid, '');
    return grantToken(pid);
  },
  async profileData(pid, token) { needToken(pid, token); return state.data[pid] || {}; },
  async profileSave(profile, token, password) {
    if (!profile || typeof profile !== 'object') throw new Error('bad');
    let p = state.profiles.find(x => x.id === profile.id);
    const existed = !!p;
    if (p) needToken(p.id, token);
    else {
      if (state.profiles.length >= 60) throw new Error('60 profils maximum');
      p = { id: 'p' + crypto.randomBytes(6).toString('hex') }; state.profiles.push(p);
    }
    p.name = String(profile.name || '').trim().slice(0, 20) || 'Profil';
    p.color = Number(profile.color) || 0;
    p.theme = Number(profile.theme) || 0;
    const adm = isAdminTok(token) && !!(state.profiles.find(x => x.id === adminId()) || {}).pwHash;
    const kidLocked = existed && (p.kid || p.kidHours || p.kidLimit);
    if (!kidLocked || adm) p.kid = !!profile.kid;
    if (adm && p.kid) { p.kidHours = hoursOk(profile.kidHours); p.kidLimit = Math.max(0, Math.min(600, Math.round(Number(profile.kidLimit) || 0))); }
    if (!p.kid) { delete p.kidHours; delete p.kidLimit; }
    if (profile.group !== undefined && isAdminTok(token)) p.group = (state.groups || []).some(g => g.id === profile.group) ? profile.group : '';
    if (typeof profile.avatar === 'string') p.avatar = profile.avatar.startsWith('data:image/') && profile.avatar.length < 300000 ? profile.avatar : '';
    if (password !== undefined && password !== null && !(isAdminTok(token) && tokens.get(token) !== p.id && p.pwHash)) {
      if (password === '') { delete p.pwHash; delete p.pwSalt; delete p.pin; }
      else { if (String(password).length < 4) throw new Error('4 caractères minimum'); setPw(p, String(password)); }
    }
    saveJson('state.json', state);
    logEvent(existed ? 'profile' : 'profilenew', p.id, existed ? 'modifié' : 'créé');
    return { profile: publicProfile(p), token: tokens.get(token) === p.id || !isAdminTok(token) ? grantToken(p.id) : token };
  },
  async profileDelete(pid, token) {
    needToken(pid, token);
    if (state.profiles.length < 2) throw new Error('il faut garder un profil');
    if (pid === adminId()) throw new Error('le profil admin ne peut pas être supprimé (transfère d\u2019abord l\u2019admin)');
    state.profiles = state.profiles.filter(p => p.id !== pid); delete state.data[pid];
    saveJson('state.json', state); return true;
  },
  async statePatch(pid, token, key, value) {
    needToken(pid, token);
    if (!/^[a-zA-Z]{1,20}$/.test(key)) throw new Error('bad key');
    const json = JSON.stringify(value);
    if (json && json.length > 2e6) throw new Error('trop gros');
    state.data[pid] = state.data[pid] || {};
    state.data[pid][key] = value;
    saveJson('state.json', state);
    return true;
  },
  async reviews(key) {
    const out = [];
    for (const p of humanProfiles()) {
      const d = state.data[p.id] || {};
      const r = (d.ratings || {})[key], t = (d.reviews || {})[key];
      if (r || t) out.push({ pid: p.id, name: p.name, color: p.color || 0, avatar: p.avatar || '', rating: r || 0, text: t || '', at: (d.reviewAt || {})[key] || 0 });
    }
    return out.sort((x, y) => y.at - x.at);
  },
  async ratingStats() {
    const acc = {};
    for (const p of humanProfiles()) for (const [k, v] of Object.entries((state.data[p.id] || {}).ratings || {})) { if (!v) continue; const a = acc[k] || (acc[k] = { sum: 0, n: 0 }); a.sum += v; a.n++; }
    return Object.fromEntries(Object.entries(acc).map(([k, a]) => [k, { avg: Math.round(a.sum / a.n * 10) / 10, n: a.n }]));
  },
  async nowPlaying() {
    if (nowCache && Date.now() - nowCache.at < 6 * 3600e3) return nowCache.list;
    const map = r => ({ id: r.id, title: r.title, date: r.release_date || '', overview: r.overview || '', vote: r.vote_average || 0, poster: r.poster_path ? 'https://image.tmdb.org/t/p/w342' + r.poster_path : '' });
    const [now, up] = await Promise.all([tmdb('/movie/now_playing', { region: 'FR' }), tmdb('/movie/upcoming', { region: 'FR' })]);
    const list = { now: (now.results || []).map(map), soon: (up.results || []).map(map).filter(x => x.date >= new Date().toISOString().slice(0, 10)) };
    nowCache = { at: Date.now(), list };
    return list;
  },
  async tmdbShowSearch(q) {
    const r = await tmdb('/search/tv', { query: q });
    return (r.results || []).slice(0, 12).map(x => ({ id: x.id, title: x.name, year: (x.first_air_date || '').slice(0, 4), poster: x.poster_path ? 'https://image.tmdb.org/t/p/w185' + x.poster_path : '' }));
  },
  async tmdbMovie(id) {
    if (!tmdbToken()) throw new Error('no key');
    id = Number(id); if (!id) throw new Error('film invalide');
    return { ...(await movieCard(id)), owned: haveTmdb(id) };
  },
  async tmdbPerson(name, id) {
    if (!tmdbToken()) throw new Error('no key');
    const p = await personCard(String(name || '').slice(0, 100), Number(id) || 0); if (!p) return null;
    const own = new Set(films.map(f => (metas[keyOf(f.path)] || {}).tmdbId).filter(Boolean));
    const mark = l => l.map(x => ({ ...x, owned: own.has(x.id) }));
    return { ...p, directed: mark(p.directed), acted: mark(p.acted) };
  },
  async tmdbSuggest(seeds) { if (!tmdbToken()) throw new Error('no key'); return suggestFrom(seeds); },
  async tmdbMood(q) {
    if (!tmdbToken()) throw new Error('no key');
    const r = await moodSearch(q);
    const own = new Set(films.map(f => (metas[keyOf(f.path)] || {}).tmdbId).filter(Boolean));
    return { keywords: r.keywords, list: r.list.map(x => ({ ...x, owned: own.has(x.id) })) };
  },
  async setOmdbKey(k) { config.omdbKey = String(k || '').trim(); saveJson('config.json', config); ratingsDb = null; for (const k2 of [...memo.keys()]) if (k2.startsWith('mv')) memo.delete(k2); return true; },
  async tmdbShowSet(key, id) {
    config.showOverrides = config.showOverrides || {};
    config.showOverrides[key] = id; saveJson('config.json', config);
    delete shows[key];
    for (const f of films) if (f.ep && f.ep.key === key) delete metas[keyOf(f.path)];
    background();
    return true;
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
  async settings() { return { gpu: gpuEncoder || 'processeur', osKey: !!config.osKey, omdbKey: !!config.omdbKey, autostart: !!config.autostart, notifyAdded: config.notifyAdded !== false, tray: !!config.tray, fullscreen: !!config.fullscreen, version: app.getVersion(), tmdbKey: config.tmdbToken ? 'perso' : (secrets.tmdbToken ? 'intégrée' : 'aucune'), lan: !!config.lan, lanUrl: lanServer ? lanUrl() : '', remote: !!config.remote, remoteUrl: config.remoteUrl || '', hasToken: !!config.remoteToken, remoteStatus: remote.status, remoteError: remote.error }; },
  async setRemote(on, token, url) {
    if (token) config.remoteToken = String(token).trim().replace(/^.*--token\s+/, '').replace(/^.*\s/, '');
    if (url != null) config.remoteUrl = String(url).trim().replace(/\/+$/, '');
    config.remote = !!on && !!config.remoteToken;
    saveJson('config.json', config);
    stopRemote();
    if (config.remote) await startRemote();
    return { remote: config.remote, status: remote.status, error: remote.error };
  },
  async setOption(k, v) {
    if (!['autostart', 'tray', 'fullscreen', 'notifyAdded'].includes(k)) throw new Error('bad');
    config[k] = !!v; saveJson('config.json', config);
    if (k === 'autostart' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!v, args: ['--hidden'] });
    if (k === 'tray') { if (v) makeTray(); else if (tray) { tray.destroy(); tray = null; } }
    return true;
  },
  async setOsKey(k) { config.osKey = String(k || '').trim(); saveJson('config.json', config); return true; },
  async osSearch(p, lang) { return osSearch(p, lang); },
  async osDownload(p, id, lang) { return osDownload(p, id, lang); },
  async sprite(p) { return sprite(p); },
  async loudness(p) { if (!allowed(p)) throw new Error('forbidden'); return loudness(p); },
  async cropInfo(p) { if (!allowed(p)) throw new Error('forbidden'); return cropInfo(p); },
  async accent(p) { if (!allowed(p)) throw new Error('forbidden'); return accentOf(p); },
  async hubSend(type, data, cid) { if (!['party', 'remote', 'status', 'hello'].includes(type)) throw new Error('bad'); hubBroadcast(type, data || {}, cid || 'web'); return true; },
  async releaseNotes() {
    const v = app.getVersion();
    if (config.seenVersion === v) return null;
    try {
      const r = await fetch('https://api.github.com/repos/' + UPDATE_REPO + '/releases/tags/v' + v, { headers: { 'User-Agent': 'Blush' }, signal: AbortSignal.timeout(10000) });
      if (!r.ok) return null;
      const rel = await r.json();
      return { version: v, notes: String(rel.body || '').replace(/sha256:.*$/im, '').trim() };
    } catch (e) { return null; }
  },
  async notesSeen() { config.seenVersion = app.getVersion(); saveJson('config.json', config); return true; },
  async setTmdbKey(k) { config.tmdbToken = (k || '').trim(); saveJson('config.json', config); for (const key of Object.keys(metas)) if (metas[key] && (metas[key].error || metas[key].none)) delete metas[key]; background(); return true; },
  async setLan(on) { config.lan = !!on; saveJson('config.json', config); if (on) await startLan(); else if (!castState.player && !config.remote) stopLan(); return { lan: !!lanServer, lanUrl: lanServer ? lanUrl() : '' }; },
  async stopStreams() { killStreams(); return true; }
};

ipcMain.handle('api', async (_e, name, ...args) => {
  if (!API[name]) throw new Error('unknown');
  return API[name](...args);
});
ipcMain.handle('open-external', (_e, p) => allowed(p) ? shell.openPath(p) : 'forbidden');
ipcMain.handle('open-url', (_e, u) => { if (/^https:\/\/((www\.)?(youtube\.com|themoviedb\.org|opensubtitles\.com)\/|github\.com\/StarsBrand\/blush\/)/.test(u)) shell.openExternal(u); });
const errLog = [];
function logError(where, e) { errLog.push(new Date().toISOString().slice(11, 19) + ' ' + where + ' : ' + String(e && (e.stack || e.message) || e).slice(0, 300)); if (errLog.length > 15) errLog.shift(); }
process.on('uncaughtException', e => logError('main', e));
ipcMain.handle('log-error', (_e, msg) => { logError('page', msg); });
ipcMain.handle('bug-report', () => {
  const body = ['**Ce qui s\u2019est passé :**', '', '', '---', 'Blush ' + app.getVersion() + ' · Windows ' + os.release() + ' · encodeur ' + (gpuEncoder || 'processeur'), '', '```', ...errLog, '```'].join('\n');
  shell.openExternal('https://github.com/StarsBrand/blush/issues/new?title=' + encodeURIComponent('Bug : ') + '&body=' + encodeURIComponent(body.slice(0, 6000)));
});
ipcMain.handle('hub-send', (_e, type, data) => { if (['party', 'remote', 'status', 'hello'].includes(type)) hubBroadcast(type, data || {}, 'desk'); });
// ---------- renommage propre des fichiers (à la demande, annulable) ----------
const SAFE_NAME = s => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').replace(/[. ]+$/, '').trim().slice(0, 150);
function renamePlan() {
  const taken = new Set(films.map(f => f.path.toLowerCase())), plan = [];
  for (const f of films) {
    if (f.ep) continue;
    const m = metas[keyOf(f.path)];
    if (!m || m.episode || !m.tmdbId || !SAFE_NAME(m.title)) continue;
    const dir = path.dirname(f.path), ext = path.extname(f.path), stem = path.basename(f.path, ext);
    let base = SAFE_NAME(m.title) + (m.year ? ' (' + m.year + ')' : '');
    if (stem === base) continue;
    let target = path.join(dir, base + ext);
    if (target.toLowerCase() === f.path.toLowerCase()) continue;
    if (taken.has(target.toLowerCase())) {
      const h = f.probe && f.probe.height ? f.probe.height + 'p' : '';
      let n = 0, cand = '';
      while (n < 20) { cand = path.join(dir, base + ' - ' + (h ? h + (n ? ' ' + (n + 1) : '') : String(n + 2)) + ext); if (!taken.has(cand.toLowerCase())) break; n++; cand = ''; }
      if (!cand) continue;
      base = path.basename(cand, ext); target = cand;
    }
    taken.add(target.toLowerCase());
    const side = (f.extSubs || []).map(x => x.path), pf = f.poster ? f.poster.replace(/\?v=\d+$/, '') : '';
    if (pf && path.basename(pf, path.extname(pf)) === stem) side.push(pf);
    const subs = [];
    for (const sp of side) {
      const b = path.basename(sp);
      if (path.dirname(sp).toLowerCase() !== dir.toLowerCase() || !b.startsWith(stem + '.')) continue;
      const to = path.join(dir, base + b.slice(stem.length));
      if (!fs.existsSync(to)) subs.push({ from: sp, to });
    }
    plan.push({ id: f.id, from: f.path, to: target, name: f.name, newName: path.basename(target), folder: f.folder || '', subs });
  }
  return plan;
}
function remapDeep(v, map) {
  if (typeof v === 'string') return map.has(v) ? map.get(v) : v;
  if (Array.isArray(v)) return v.map(x => remapDeep(x, map));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[map.has(k) ? map.get(k) : k] = remapDeep(x, map); return o; }
  return v;
}
// réécrit tout ce qui référence un chemin ou un identifiant de film : historique, notes, caches, fiches
function migratePaths(pairs) {
  const map = new Map();
  for (const x of pairs) { map.set(x.from, x.to); map.set('f:' + x.from, 'f:' + x.to); map.set(idOf(x.from), idOf(x.to)); }
  state = remapDeep(state, map); saveJson('state.json', state);
  for (const x of pairs) {
    const ok = keyOf(x.from), nk = keyOf(x.to);
    for (const st of [metas, probes, levels]) if (st[ok]) { st[nk] = st[ok]; delete st[ok]; }
    if (config.overrides && config.overrides[ok]) { config.overrides[nk] = config.overrides[ok]; delete config.overrides[ok]; }
    for (const dir of ['thumbs', 'sprites']) { try { fs.renameSync(ud(dir, idOf(x.from) + '.jpg'), ud(dir, idOf(x.to) + '.jpg')); } catch (e) {} }
  }
  saveJson('metas.json', metas); saveJson('probes.json', probes); saveJson('levels.json', levels); saveJson('config.json', config);
  if (known === undefined) { const k = loadJson('known.json', null); known = Array.isArray(k) ? new Set(k) : null; }
  if (known instanceof Set) { for (const x of pairs) { if (known.has(x.from)) { known.delete(x.from); known.add(x.to); } } saveJson('known.json', [...known]); }
  return [...map.entries()];
}
let renameMem = null;
const renameStack = () => { if (!renameMem) { const l = loadJson('renames.json', []); renameMem = Array.isArray(l) ? l : []; } return renameMem.slice(); };
const renameSave = st => { renameMem = st.slice(-5); saveJson('renames.json', renameMem); };
// Rangement : déplace chaque fichier dans Films, Séries/<Série>/Saison N ou Sagas/<Saga>, à la racine de son dossier de bibliothèque.
function sortPlan(sagaOf) {
  const plan = [], taken = new Set(films.map(f => f.path.toLowerCase()));
  for (const f of films) {
    const root = rootOf(f.path); if (!root) continue;
    const fc = folderCat(f.path);
    const sagaName = !f.ep ? SAFE_NAME(f.saga || (sagaOf && typeof sagaOf[f.path] === 'string' ? sagaOf[f.path] : '')) : '';
    let dir, label;
    if (f.ep) {
      if (fc && fc.cat === 'serie') continue;
      const show = SAFE_NAME(f.ep.name); if (!show) continue;
      dir = path.join(root, CAT_DIR.serie, show, 'Saison ' + (f.ep.s || 1)); label = CAT_DIR.serie + ' / ' + show + ' / Saison ' + (f.ep.s || 1);
    } else if (sagaName) {
      if (fc && fc.cat === 'saga' && noAccent(fc.sub[0]) === noAccent(sagaName)) continue;
      dir = path.join(root, CAT_DIR.saga, sagaName); label = CAT_DIR.saga + ' / ' + sagaName;
    } else {
      if (fc && (fc.cat === 'film' || fc.cat === 'saga')) continue;
      dir = path.join(root, CAT_DIR.film); label = CAT_DIR.film;
    }
    const from = f.path, srcDir = path.dirname(from), ext = path.extname(from), stem = path.basename(from, ext);
    if (srcDir.toLowerCase() === dir.toLowerCase()) continue;
    const to = path.join(dir, path.basename(from));
    if (taken.has(to.toLowerCase()) || fs.existsSync(to)) continue; // un fichier du même nom est déjà là : on ne touche à rien
    taken.add(to.toLowerCase());
    const side = (f.extSubs || []).map(x => x.path), pf = f.poster ? f.poster.replace(/\?v=\d+$/, '') : '';
    if (pf && path.basename(pf, path.extname(pf)) === stem) side.push(pf);
    const subs = [];
    for (const sp of side) { if (path.dirname(sp).toLowerCase() !== srcDir.toLowerCase()) continue; const t2 = path.join(dir, path.basename(sp)); if (!fs.existsSync(t2)) subs.push({ from: sp, to: t2 }); }
    plan.push({ id: f.id, from, to, name: f.name, label, kind: f.ep ? 'serie' : sagaName ? 'saga' : 'film', subs });
  }
  return plan;
}
// supprime les dossiers laissés vides par un rangement (jamais un dossier de bibliothèque, jamais un dossier non vide)
async function pruneEmpty(dirs) {
  const roots = new Set(getDirs().map(d => d.toLowerCase().replace(/[\\/]+$/, '')));
  for (let dir of [...new Set(dirs)].sort((a, b) => b.length - a.length)) {
    for (let i = 0; i < 4; i++) {
      if (roots.has(dir.toLowerCase()) || !rootOf(path.join(dir, 'x'))) break;
      try { if ((await fsp.readdir(dir)).length) break; await fsp.rmdir(dir); } catch (e) { break; }
      dir = path.dirname(dir);
    }
  }
}
async function renameDo(pairs) {
  const done = [];
  for (const x of pairs) {
    try {
      if (!fs.existsSync(x.from) || fs.existsSync(x.to)) continue;
      await fsp.mkdir(path.dirname(x.to), { recursive: true });
      await fsp.rename(x.from, x.to);
      const subs = [];
      for (const s of x.subs || []) { try { if (fs.existsSync(s.from) && !fs.existsSync(s.to)) { await fsp.rename(s.from, s.to); subs.push(s); } } catch (e) {} }
      done.push({ from: x.from, to: x.to, subs });
    } catch (e) { /* fichier verrouillé ou disparu : on passe */ }
  }
  return done;
}

ipcMain.handle('rename-plan', async () => { await scan(); return renamePlan().map(x => ({ id: x.id, name: x.name, newName: x.newName, folder: x.folder, subs: x.subs.length })); });
ipcMain.handle('rename-apply', async (_e, ids) => {
  const want = new Set(Array.isArray(ids) ? ids : []);
  const done = await renameDo(renamePlan().filter(x => want.has(x.id)));
  if (!done.length) return { n: 0, map: [] };
  const map = migratePaths(done);
  const st = renameStack(); st.push({ at: Date.now(), pairs: done }); renameSave(st);
  await scan();
  return { n: done.length, map };
});
ipcMain.handle('sort-plan', async (_e, sagaOf) => { await scan(); return sortPlan(sagaOf || {}).map(x => ({ id: x.id, name: x.name, label: x.label, kind: x.kind, subs: x.subs.length })); });
ipcMain.handle('sort-apply', async (_e, ids, sagaOf) => {
  const want = new Set(Array.isArray(ids) ? ids : []);
  const done = await renameDo(sortPlan(sagaOf || {}).filter(x => want.has(x.id)));
  if (!done.length) return { n: 0, map: [] };
  const map = migratePaths(done);
  const st = renameStack(); st.push({ at: Date.now(), pairs: done, sort: true }); renameSave(st);
  await pruneEmpty(done.map(x => path.dirname(x.from)));
  await scan();
  return { n: done.length, map };
});
ipcMain.handle('rename-last', () => { const l = renameStack().slice(-1)[0]; return l ? { at: l.at, n: l.pairs.length } : null; });
ipcMain.handle('rename-undo', async () => {
  const st = renameStack(), last = st.pop(); if (!last) return { n: 0, map: [] };
  const back = last.pairs.map(x => ({ from: x.to, to: x.from, subs: (x.subs || []).map(s => ({ from: s.to, to: s.from })) }));
  const done = await renameDo(back);
  const map = done.length ? migratePaths(done) : [];
  if (last.sort) await pruneEmpty(done.map(x => path.dirname(x.from)));
  renameSave(st); await scan();
  return { n: done.length, map };
});
ipcMain.handle('save-text', (_e, name, text) => {
  const dir = path.join(app.getPath('documents'), 'Blush'); fs.mkdirSync(dir, { recursive: true });
  const safe = String(name || 'Export').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Export';
  let p = path.join(dir, safe + '.csv'), i = 1; while (fs.existsSync(p)) p = path.join(dir, safe + ' (' + (++i) + ').csv');
  fs.writeFileSync(p, '﻿' + String(text || '')); return p;
});
ipcMain.handle('notify-desktop', (_e, title, body, filmId) => {
  if (!Notification.isSupported()) return false;
  try { const n = new Notification({ title: String(title || 'Blush').slice(0, 80), body: String(body || '').slice(0, 200) }); n.on('click', () => { showWin(); if (filmId) notify('open-tfilm', Number(filmId)); }); n.show(); return true; } catch (e) { return false; }
});
ipcMain.handle('save-image', (_e, name, dataUrl) => {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new Error('image invalide');
  const dir = path.join(app.getPath('pictures'), 'Blush'); fs.mkdirSync(dir, { recursive: true });
  const safe = String(name || 'Capture').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Capture';
  let p = path.join(dir, safe + '.png'), i = 1; while (fs.existsSync(p)) p = path.join(dir, safe + ' (' + (++i) + ').png');
  fs.writeFileSync(p, Buffer.from(m[1], 'base64')); return p;
});
ipcMain.handle('save-clip', (_e, name, data) => {
  const buf = Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data);
  if (!buf.length || buf.length > 300 * 1024 * 1024) throw new Error('clip invalide');
  const dir = path.join(app.getPath('videos'), 'Blush'); fs.mkdirSync(dir, { recursive: true });
  const safe = String(name || 'Clip').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Clip';
  let p = path.join(dir, safe + '.webm'), i = 1; while (fs.existsSync(p)) p = path.join(dir, safe + ' (' + (++i) + ').webm');
  fs.writeFileSync(p, buf); return p;
});
ipcMain.handle('reveal', (_e, p) => { if (allowed(p)) shell.showItemInFolder(p); return true; });
ipcMain.handle('open-folder', (_e, p) => shell.openPath(p));
ipcMain.handle('pick-folder', async (_e, current) => {
  const r = await dialog.showOpenDialog(win, { title: 'Choisir le dossier des films', defaultPath: current, properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('add-folder', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Ajouter un dossier de films', properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled) return null;
  return API.addDir(r.filePaths[0]);
});
ipcMain.handle('backup-export', async () => {
  const r = await dialog.showSaveDialog(win, { title: 'Sauvegarder Blush', defaultPath: 'blush-sauvegarde-' + new Date().toISOString().slice(0, 10) + '.json', filters: [{ name: 'Sauvegarde Blush', extensions: ['json'] }] });
  if (r.canceled) return false;
  await fsp.writeFile(r.filePath, JSON.stringify({ blush: 1, at: Date.now(), state, config: { dirs: config.dirs, overrides: config.overrides, showOverrides: config.showOverrides } }, null, 1));
  return true;
});
ipcMain.handle('set-light', (_e, on) => { try { win.setTitleBarOverlay(on ? { color: '#fbf4f7', symbolColor: '#2b1620', height: 40 } : { color: '#0e0a0d', symbolColor: '#f6eef2', height: 40 }); } catch (e) {} return true; });
ipcMain.handle('open-backups', async () => { const d = ud('backups'); fs.mkdirSync(d, { recursive: true }); await shell.openPath(d); return true; });
ipcMain.handle('backup-import', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Restaurer une sauvegarde', filters: [{ name: 'Sauvegarde Blush', extensions: ['json'] }], properties: ['openFile'] });
  if (r.canceled) return false;
  const b = JSON.parse(await fsp.readFile(r.filePaths[0], 'utf8'));
  if (!b || b.blush !== 1 || !b.state) throw new Error('fichier invalide');
  state = { profiles: (b.state.profiles || []).filter(p => p && p.id && !p.guest), data: b.state.data || {}, groups: b.state.groups || [], adminId: b.state.adminId || '', requests: b.state.requests || [] };
  if (b.config) { for (const k of ['dirs', 'overrides', 'showOverrides']) if (b.config[k]) config[k] = b.config[k]; saveJson('config.json', config); }
  saveJson('state.json', state);
  return true;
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
function ipv4s() { return Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n.address); }
// Chromecast discovery: mDNS query sent on every network card (VPN or virtual cards can hide the right one)
function mdnsDiscover(timeout) {
  return new Promise(resolve => {
    let mdnsLib; try { mdnsLib = require('multicast-dns'); } catch (e) { return resolve([]); }
    const found = new Map(), socks = [];
    const ask = m => { try { m.query({ questions: [{ name: '_googlecast._tcp.local', type: 'PTR' }] }); } catch (e) {} };
    for (const ip of ipv4s()) {
      let m; try { m = mdnsLib({ interface: ip, reuseAddr: true }); } catch (e) { continue; }
      m.on('error', () => {});
      m.on('response', (res, rinfo) => {
        const recs = [...(res.answers || []), ...(res.additionals || [])];
        const srv = {}, txt = {}, aRec = {};
        for (const r of recs) { if (r.type === 'SRV') srv[r.name] = r.data; if (r.type === 'TXT') txt[r.name] = r.data; if (r.type === 'A') aRec[r.name] = r.data; }
        for (const r of recs.filter(x => x.type === 'PTR' && /_googlecast/i.test(x.name))) {
          const inst = r.data, sv = srv[inst];
          const ipA = (sv && aRec[sv.target]) || (rinfo && rinfo.address);
          const t = {};
          for (const buf of [].concat(txt[inst] || [])) { const str = buf.toString(); const i = str.indexOf('='); if (i > 0) t[str.slice(0, i)] = str.slice(i + 1); }
          if (ipA && /^\d+\.\d+\.\d+\.\d+$/.test(ipA)) found.set(ipA, { type: 'cast', ip: ipA, port: sv ? sv.port : 8009, name: t.fn || String(inst).split('._')[0], model: t.md || '' });
        }
      });
      ask(m); setTimeout(() => ask(m), 1200);
      socks.push(m);
    }
    setTimeout(() => { socks.forEach(m => { try { m.destroy(); } catch (e) {} }); resolve([...found.values()]); }, timeout);
  });
}
// DLNA / UPnP TVs (Samsung, LG, Sony…)
const dgram = require('dgram');
const xmlEsc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const xmlDec = s => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
async function dlnaDescribe(loc) {
  const r = await fetch(loc, { signal: AbortSignal.timeout(4000) });
  const x = await r.text();
  const base = (/<URLBase>([^<]*)<\/URLBase>/i.exec(x) || [])[1] || loc;
  const svc = type => {
    for (const block of x.split(/<service>/i).slice(1)) {
      if (block.includes(type)) { const c = (/<controlURL>([^<]*)<\/controlURL>/i.exec(block) || [])[1]; return c ? new URL(xmlDec(c), base).toString() : ''; }
    }
    return '';
  };
  const av = svc('urn:schemas-upnp-org:service:AVTransport:1');
  if (!av) return null;
  return { type: 'dlna', name: xmlDec((/<friendlyName>([^<]*)<\/friendlyName>/i.exec(x) || [])[1] || 'Télé'), model: xmlDec((/<modelName>([^<]*)<\/modelName>/i.exec(x) || [])[1] || ''), av, rc: svc('urn:schemas-upnp-org:service:RenderingControl:1'), id: loc };
}
function ssdpDiscover(timeout) {
  return new Promise(resolve => {
    const found = new Map(), socks = [];
    const msg = Buffer.from('M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: urn:schemas-upnp-org:service:AVTransport:1\r\n\r\n');
    for (const ip of ipv4s()) {
      const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
      sock.on('error', () => {});
      sock.on('message', (m, r) => { const loc = /^location:\s*(.+)$/im.exec(m.toString()); if (loc) found.set(loc[1].trim(), r.address); });
      sock.bind(0, ip, () => { const send = () => { try { sock.send(msg, 0, msg.length, 1900, '239.255.255.250'); } catch (e) {} }; send(); setTimeout(send, 900); });
      socks.push(sock);
    }
    setTimeout(async () => {
      socks.forEach(x => { try { x.close(); } catch (e) {} });
      const out = [];
      for (const [loc, ip] of found) { try { const d = await dlnaDescribe(loc); if (d) out.push({ ...d, ip }); } catch (e) {} }
      resolve(out);
    }, timeout);
  });
}
async function soap(url, service, action, args = {}) {
  const body = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${service}">${Object.entries(args).map(([k, v]) => `<${k}>${xmlEsc(v)}</${k}>`).join('')}</u:${action}></s:Body></s:Envelope>`;
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/xml; charset="utf-8"', SOAPACTION: `"${service}#${action}"` }, body, signal: AbortSignal.timeout(8000) });
  const t = await r.text();
  if (!r.ok) throw new Error('DLNA ' + r.status);
  return t;
}
const AVT = 'urn:schemas-upnp-org:service:AVTransport:1', RC = 'urn:schemas-upnp-org:service:RenderingControl:1';
const dlna = { dev: null, poll: null, playing: false };
const hms = t => { t = Math.max(0, Math.floor(t)); return Math.floor(t / 3600) + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
const unhms = s => { const p = String(s || '0').split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : 0; };
function dlnaStop() { clearInterval(dlna.poll); dlna.poll = null; const d = dlna.dev; dlna.dev = null; if (d) soap(d.av, AVT, 'Stop', { InstanceID: 0 }).catch(() => {}); }
async function dlnaLoad(dev, url, title) {
  if (dlna.dev && dlna.dev.av !== dev.av) dlnaStop();
  dlna.dev = dev;
  const didl = `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/"><item id="0" parentID="-1" restricted="1"><dc:title>${xmlEsc(title || 'Blush')}</dc:title><upnp:class>object.item.videoItem.movie</upnp:class><res protocolInfo="http-get:*:video/mp4:DLNA.ORG_OP=01;DLNA.ORG_FLAGS=01700000000000000000000000000000">${xmlEsc(url)}</res></item></DIDL-Lite>`;
  await soap(dev.av, AVT, 'Stop', { InstanceID: 0 }).catch(() => {});
  await soap(dev.av, AVT, 'SetAVTransportURI', { InstanceID: 0, CurrentURI: url, CurrentURIMetaData: didl });
  await soap(dev.av, AVT, 'Play', { InstanceID: 0, Speed: 1 });
  dlna.playing = false;
  clearInterval(dlna.poll);
  dlna.poll = setInterval(async () => {
    const d = dlna.dev; if (!d) return;
    try {
      const ti = await soap(d.av, AVT, 'GetTransportInfo', { InstanceID: 0 });
      const st = (/<CurrentTransportState>([^<]*)</.exec(ti) || [])[1] || '';
      const pi = await soap(d.av, AVT, 'GetPositionInfo', { InstanceID: 0 });
      const t = unhms((/<RelTime>([^<]*)</.exec(pi) || [])[1]);
      const map = { PLAYING: 'PLAYING', PAUSED_PLAYBACK: 'PAUSED', TRANSITIONING: 'BUFFERING' };
      if (st === 'PLAYING') dlna.playing = true;
      if ((st === 'STOPPED' || st === 'NO_MEDIA_PRESENT') && dlna.playing) { dlna.playing = false; notify('cast-status', { state: 'IDLE', idle: 'FINISHED' }); return; }
      notify('cast-status', { state: map[st] || 'BUFFERING', time: t });
    } catch (e) {}
  }, 1000);
}
async function discoverDevices() {
  const [casts, tvs] = await Promise.all([mdnsDiscover(4000), ssdpDiscover(4000)]);
  const manual = (config.castManual || []).filter(m => !casts.some(c => c.ip === m.ip)).map(m => ({ type: 'cast', ip: m.ip, port: 8009, name: m.name || 'Chromecast ' + m.ip, model: 'ajouté par IP' }));
  return [...casts, ...manual, ...tvs.filter(t => !casts.some(c => c.ip === t.ip))];
}
function castProbeIp(ip) {
  return new Promise(resolve => {
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return resolve(false);
    const sock = require('tls').connect({ host: ip, port: 8009, rejectUnauthorized: false, timeout: 4000 }, () => { sock.destroy(); resolve(true); });
    sock.on('error', () => resolve(false)); sock.on('timeout', () => { sock.destroy(); resolve(false); });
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
    : `${base}/media/stream?p=${encodeURIComponent(o.path)}&t=${o.t.toFixed(3)}&a=${o.a}${o.enc ? '&enc=1' : ''}${o.ad ? '&ad=' + o.ad : ''}&n=${Date.now()}`;
  const media = {
    contentId: url, contentType: 'video/mp4', streamType: 'BUFFERED',
    metadata: { type: 0, metadataType: 1, title: o.title || 'Blush', images: o.image ? [{ url: `${base}/media/file?p=${encodeURIComponent(o.image)}` }] : [] }
  };
  if (o.sub) {
    media.tracks = [{ trackId: 1, type: 'TEXT', trackContentId: `${base}/media/subs?p=${encodeURIComponent(o.path)}&spec=${encodeURIComponent(JSON.stringify(o.sub))}&off=${o.direct ? 0 : (o.off != null ? o.off : o.t)}`, trackContentType: 'text/vtt', name: o.subName || 'Sous-titres', language: o.subLang || 'fr', subtype: 'SUBTITLES' }];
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
// faux Chromecast pour les tests automatiques (BLUSH_FAKE_CAST=1) : même délais et statuts périmés qu'un vrai
const fakeCast = { m: null, next: null, poll: null, gen: 0 };
function fakeCastLog(o) { try { if (process.env.BLUSH_FAKE_CAST_LOG) fs.appendFileSync(process.env.BLUSH_FAKE_CAST_LOG, JSON.stringify(o) + '\n'); } catch (e) {} }
const fakeNow = m => m.paused ? m.base : m.base + (Date.now() - m.at) / 1000;
async function fakeCastDo(action, arg) {
  const f = fakeCast;
  if (action === 'discover') return [{ type: 'cast', ip: '10.9.9.9', port: 8009, name: 'Faux Chromecast', model: 'test' }];
  if (action === 'load') {
    fakeCastLog({ load: { direct: !!arg.direct, t: arg.t, off: arg.off } });
    const g = ++f.gen;
    if (!f.poll) f.poll = setInterval(() => { if (f.m) notify('cast-status', { state: f.m.paused ? 'PAUSED' : 'PLAYING', time: fakeNow(f.m), idle: '', tracks: [] }); }, 1000);
    await new Promise(r => setTimeout(r, 1500));
    if (g !== f.gen) return null;
    f.m = { base: arg.direct ? arg.t : 0, at: Date.now(), paused: false };
    const st = { state: 'PLAYING', time: f.m.base, idle: '', tracks: [] };
    notify('cast-status', st); return st;
  }
  if (!f.m) return false;
  fakeCastLog({ [action]: arg == null ? true : arg });
  if (action === 'seek') { await new Promise(r => setTimeout(r, 400)); f.m.base = Number(arg) || 0; f.m.at = Date.now(); }
  else if (action === 'pause') { f.m.base = fakeNow(f.m); f.m.paused = true; }
  else if (action === 'play') { f.m.at = Date.now(); f.m.paused = false; }
  else if (action === 'stop') { clearInterval(f.poll); f.poll = null; f.m = null; f.gen++; }
  return true;
}
ipcMain.handle('cast', async (_e, action, arg) => {
  if (process.env.BLUSH_FAKE_CAST) return fakeCastDo(action, arg);
  if (action === 'discover') return discoverDevices();
  if (action === 'addIp') {
    if (!(await castProbeIp(arg))) throw new Error('aucun Chromecast à cette adresse');
    config.castManual = (config.castManual || []).filter(m => m.ip !== arg).concat({ ip: arg, name: 'Chromecast ' + arg });
    saveJson('config.json', config); return true;
  }
  if (action === 'load') {
    if (arg.device.type === 'dlna') {
      await startLan(); if (!lanServer) throw new Error('port');
      castState.allowed.add(arg.device.ip);
      const base = `http://${ipFor(arg.device.ip)}:${LAN_PORT}`;
      const url = arg.direct ? `${base}/media/file?p=${encodeURIComponent(arg.path)}` : `${base}/media/stream?p=${encodeURIComponent(arg.path)}&t=${arg.t.toFixed(3)}&a=${arg.a}&enc=1&n=${Date.now()}`;
      await dlnaLoad(arg.device, url, arg.title);
      if (arg.direct && arg.t > 1) setTimeout(() => soap(arg.device.av, AVT, 'Seek', { InstanceID: 0, Unit: 'REL_TIME', Target: hms(arg.t) }).catch(() => {}), 2500);
      return true;
    }
    return castLoad(arg);
  }
  if (dlna.dev) {
    const d = dlna.dev;
    if (action === 'stop') { dlnaStop(); return true; }
    if (action === 'play') return soap(d.av, AVT, 'Play', { InstanceID: 0, Speed: 1 }).then(() => true);
    if (action === 'pause') return soap(d.av, AVT, 'Pause', { InstanceID: 0 }).then(() => true);
    if (action === 'seek') return soap(d.av, AVT, 'Seek', { InstanceID: 0, Unit: 'REL_TIME', Target: hms(arg) }).then(() => true);
    if (action === 'volume' && d.rc) return soap(d.rc, RC, 'SetVolume', { InstanceID: 0, Channel: 'Master', DesiredVolume: Math.round(arg * 100) }).then(() => true);
    if (action === 'mute' && d.rc) return soap(d.rc, RC, 'SetMute', { InstanceID: 0, Channel: 'Master', DesiredMute: arg ? 1 : 0 }).then(() => true);
    return false;
  }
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
const hubClients = new Set();
function hubBroadcast(type, data, from) {
  const payload = { ...data, from };
  const msg = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const c of hubClients) if (c.cid !== from) { try { c.res.write(msg); } catch (e) {} }
  if (from !== 'desk') notify('hub', { type, data: payload });
}
setInterval(() => { for (const c of hubClients) { try { c.res.write(': ping\n\n'); } catch (e) {} } }, 25000);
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
  // Appli télé : elle cherche le PC sur le réseau avec /blush-ping, et /tv mène au fichier d'installation
  if (!local && config.lan && u.pathname === '/blush-ping') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); return res.end(JSON.stringify({ app: 'blush', name: String(os.hostname() || 'PC').replace(/["\\]/g, '').slice(0, 40), version: app.getVersion() })); }
  if (!local && config.lan && (u.pathname === '/tv' || u.pathname === '/tv.apk')) { res.writeHead(302, { Location: TV_APK, 'Cache-Control': 'no-store' }); return res.end(); }
  // Requests arriving through the tunnel come from localhost and carry the Cloudflare Access token: anything else from localhost is refused
  const ok = local ? (config.remote && !!req.headers['cf-access-jwt-assertion']) : (config.lan || (castState.allowed.has(from) && u.pathname.startsWith('/media/')));
  if (!ok) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(local ? 'Accès refusé : configure Cloudflare Access sur ce domaine.' : 'Accès refusé'); }
  const viaRemote = local && config.remote;
  const cctx = { via: viaRemote ? 'remote' : 'lan', ip: viaRemote ? String(req.headers['cf-connecting-ip'] || '') : from, cc: viaRemote ? String(req.headers['cf-ipcountry'] || '').slice(0, 2).toUpperCase() : '' };
  if (viaRemote && !String(u.pathname).startsWith('/api/events')) noteRemote(req, res);
  (async () => {
    if (u.pathname === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 3000\n\n');
      const c = { cid: String(q.get('cid') || 'web').slice(0, 40), res };
      hubClients.add(c);
      req.on('close', () => hubClients.delete(c));
      return;
    }
    if (u.pathname === '/media/speed') {
      const n = Math.max(1000, Math.min(2e6, parseInt(q.get('bytes'), 10) || 4e5));
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': n, 'Cache-Control': 'no-store' });
      return res.end(crypto.randomBytes(n));
    }
    if (u.pathname === '/media/subs') {
      if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }); return res.end(); }
      const vtt = shiftVtt(await getSubs(p, JSON.parse(q.get('spec') || '{}')), parseFloat(q.get('off')) || 0);
      res.writeHead(200, { 'Content-Type': 'text/vtt; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
      return res.end(vtt);
    }
    if (u.pathname.startsWith('/media/hls/')) {
      if (!allowed(p) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
      if (u.pathname.endsWith('/index.m3u8')) { const r = await hlsPlaylist(p, q); res.writeHead(r.status, r.headers); return res.end(r.text || ''); }
      if (u.pathname.endsWith('/seg.ts')) return done(await hlsSegment(p, q));
      res.writeHead(404); return res.end();
    }
    if (u.pathname.startsWith('/media/')) return done(handleMedia(u.pathname.slice(7), p, q, req.headers.range));
    if (u.pathname.startsWith('/api/')) {
      const name = u.pathname.slice(5);
      const args = q.get('args') ? JSON.parse(q.get('args')) : [];
      const open = ['defaultDir', 'dirs', 'scan', 'privSet', 'probe', 'keyframe', 'subs', 'stopStreams', 'stateGet', 'unlockProfile', 'profileData', 'profileSave', 'profileDelete', 'statePatch', 'nowPlaying', 'sprite', 'loudness', 'cropInfo', 'accent', 'hubSend', 'reviews', 'ratingStats', 'groupSave', 'groupDelete', 'groupOrder', 'profileMove', 'adminClearPassword', 'adminTransfer', 'requestList', 'requestAdd', 'requestSet', 'requestDelete', 'requestAck', 'tmdbSearch', 'tmdbMovie', 'tmdbPerson', 'tmdbSuggest', 'tmdbMood', 'subSearch', 'journalPlay', 'guestJoin'];
      if (!open.includes(name)) return sendJson(res, 403, { error: 'forbidden' });
      if (name === 'stopStreams') return sendJson(res, 200, true);
      try { ctx = cctx; const pr = API[name](...args); ctx = null; sendJson(res, 200, await pr); } catch (e) { ctx = null; sendJson(res, 500, { error: e.message }); }
      return;
    }
    let rel = u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname.slice(1));
    const file = path.join(__dirname, 'renderer', rel);
    if (!file.startsWith(path.join(__dirname, 'renderer')) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    // Pas de cache : sinon Cloudflare et le navigateur gardent l'ancienne interface plusieurs heures après une mise à jour
    const head = { 'Content-Type': MIME[path.extname(file).slice(1)] || 'application/octet-stream', 'Cache-Control': 'no-cache, no-store, must-revalidate' };
    if (rel === 'index.html') {
      const v = encodeURIComponent(app.getVersion());
      const html = fs.readFileSync(file, 'utf8').replace(/(href|src)="(style\.css|app\.js|vendor\/[^"]+\.js)"/g, (m, k, f) => `${k}="${f}?v=${v}"`);
      res.writeHead(200, head); return res.end(html);
    }
    res.writeHead(200, head);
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

// ---------- tray ----------
let tray = null;
app.isQuitting = false;
function showWin() { if (!win) return createWindow(); win.show(); if (win.isMinimized()) win.restore(); win.focus(); }
function makeTray() {
  if (tray) return;
  try {
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')).resize({ width: 16, height: 16 }));
    tray.setToolTip('Blush');
    const menu = () => Menu.buildFromTemplate([
      { label: 'Ouvrir Blush', click: showWin },
      { label: config.lan ? 'Partage Wi-Fi actif' : 'Partage Wi-Fi désactivé', enabled: false },
      { label: config.remote ? 'Accès à distance : ' + (remote.status === 'on' ? 'connecté' : remote.status) : 'Accès à distance désactivé', enabled: false },
      { type: 'separator' },
      { label: 'Quitter Blush', click: () => { app.isQuitting = true; app.quit(); } }
    ]);
    tray.setContextMenu(menu());
    tray.on('click', showWin);
    tray.on('right-click', () => tray.setContextMenu(menu()));
  } catch (e) { tray = null; }
}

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
  const hidden = process.argv.includes('--hidden') && config.tray;
  win.once('ready-to-show', () => { if (!hidden) { win.show(); if (config.fullscreen) win.setFullScreen(true); } });
  win.on('close', e => { if (config.tray && !app.isQuitting) { e.preventDefault(); win.hide(); } });
  win.on('closed', () => { win = null; });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
}

// ---------- automatic daily backup of profiles and settings (keeps the last 7) ----------
function autoBackup() {
  try {
    const dir = ud('backups'); fs.mkdirSync(dir, { recursive: true });
    const day = new Date().toISOString().slice(0, 10), file = path.join(dir, 'blush-auto-' + day + '.json');
    if (!fs.existsSync(file) && state && state.profiles && state.profiles.length) {
      fs.writeFileSync(file, JSON.stringify({ blush: 1, at: Date.now(), state, config: { dirs: config.dirs, overrides: config.overrides, showOverrides: config.showOverrides } }));
    }
    const all = fs.readdirSync(dir).filter(f => /^blush-auto-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    for (const f of all.slice(0, Math.max(0, all.length - 7))) { try { fs.unlinkSync(path.join(dir, f)); } catch (e) {} }
    config.lastAutoBackup = Date.now();
  } catch (e) {}
}
app.on('second-instance', showWin);
app.on('before-quit', () => { app.isQuitting = true; try { hlsCleanAll(); } catch (e) {} });

app.whenReady().then(async () => {
  hlsRm(HLS_ROOT);
  config = loadJson('config.json', {});
  probes = loadJson('probes.json', {});
  levels = loadJson('levels.json', {});
  metas = loadJson('metas.json', {});
  accents = loadJson('accents.json', {});
  currentDirs = getDirs().slice();
  shows = loadJson('shows.json', {});
  state = loadJson('state.json', { profiles: [], data: {} });
  journal = loadJson('journal.json', []);
  remoteDays = loadJson('remote-stats.json', {});
  purgeGuests();
  protocol.handle('media', protocolHandler);
  // YouTube embeds (trailers) need a web referrer
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://www.youtube-nocookie.com/*', 'https://www.youtube.com/*'] }, (d, cb) => { d.requestHeaders.Referer = 'https://blush.app/'; cb({ requestHeaders: d.requestHeaders }); });
  detectGpu();
  if (config.tray) makeTray();
  if (config.lan) await startLan();
  if (config.remote) startRemote();
  createWindow();
  setTimeout(checkUpdate, 8000);
  setTimeout(autoBackup, 15000);
  setInterval(autoBackup, 30 * 60e3);
  setInterval(checkUpdate, 6 * 3600e3);
});
app.on('window-all-closed', () => { if (config.tray && !app.isQuitting) return; dlnaStop(); try { if (castState.player) castState.client.stop(castState.player, () => {}); } catch (e) {} killAll(); stopRemote(); app.quit(); });
