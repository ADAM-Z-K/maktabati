'use strict';
/* ====== إعداد اختياري: ضع معرّف التطبيق هنا لتجاوز شاشة الإعداد ====== */
const CLIENT_ID = '77c5b73c-b1b1-4b0b-9f0b-d19488d481e8';
/* ===================================================================== */

const SCOPES = 'Files.Read Files.ReadWrite.AppFolder User.Read offline_access';
const AUTH = 'https://login.microsoftonline.com/common/oauth2/v2.0';
const GRAPH = 'https://graph.microsoft.com/v1.0';
const DATA_FILE = 'library-data.json';
const AUDIO_EXT = /\.(mp3|m4a|m4b|aac|ogg|oga|opus|flac|wav|wma|webm|mp4a)$/i;
const IMG_EXT = /\.(jpe?g|png|webp)$/i;
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

/* ---------- utils ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const arNum = n => String(Number(n));
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`; };
/* الجمع العربي: صيغة لكل فئة (مفرد، مثنى، 3-10، 11-99، 100+) */
const AR_PL = (() => { try { return new Intl.PluralRules('ar'); } catch { return null; } })();
const PL = {
  min: { zero: '# دقيقة', one: 'دقيقة', two: 'دقيقتان', few: '# دقائق', many: '# دقيقة', other: '# دقيقة' },
  hour: { zero: '# ساعة', one: 'ساعة', two: 'ساعتان', few: '# ساعات', many: '# ساعة', other: '# ساعة' },
  book: { zero: 'ما فيه كتب', one: 'كتاب واحد', two: 'كتابان', few: '# كتب', many: '# كتاباً', other: '# كتاب' },
  tag: { zero: 'ما فيه تصنيفات', one: 'تصنيف واحد', two: 'تصنيفان', few: '# تصنيفات', many: '# تصنيفاً', other: '# تصنيف' },
  file: { zero: '# ملفات', one: 'ملف واحد', two: 'ملفان', few: '# ملفات', many: '# ملفاً', other: '# ملف' },
  folder: { zero: '# مجلدات', one: 'مجلد واحد', two: 'مجلدان', few: '# مجلدات', many: '# مجلداً', other: '# مجلد' },
  item: { zero: '# عناصر', one: 'عنصر واحد', two: 'عنصران', few: '# عناصر', many: '# عنصراً', other: '# عنصر' },
  part: { zero: '# أجزاء', one: 'جزء واحد', two: 'جزءان', few: '# أجزاء', many: '# جزءاً', other: '# جزء' },
  note: { zero: '# ملاحظات', one: 'ملاحظة واحدة', two: 'ملاحظتان', few: '# ملاحظات', many: '# ملاحظةً', other: '# ملاحظة' },
  mark: { zero: '# علامات', one: 'علامة واحدة', two: 'علامتان', few: '# علامات', many: '# علامةً', other: '# علامة' }
};
const plr = (n, k) => { n = Math.round(Number(n) || 0); const f = PL[k], c = AR_PL ? AR_PL.select(n) : (n === 1 ? 'one' : n === 2 ? 'two' : 'other'); return (f[c] || f.other).replace('#', String(n)); };
const fmtLong = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); if (!h) return plr(Math.max(1, m), 'min'); return m ? `${plr(h, 'hour')} و${plr(m, 'min')}` : plr(h, 'hour'); };
const base = n => String(n || '').replace(/\.[^.\/]+$/, '');
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
/* لون الغلاف من الاسم: خلط جيد يوزّع الأسماء العربية المتقاربة على ألوان مختلفة */
const HUES = [4, 22, 38, 142, 158, 216, 228, 328, 345, 12]; /* درجات مختارة تعطي تدرّجات غنية بلا ألوان باهتة */
const hue = n => { let h = 2166136261; for (const c of String(n)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return HUES[(h >>> 0) % HUES.length]; };

const grad = n => { const h = hue(n); return `linear-gradient(155deg, hsl(${h} 62% 44%), hsl(${(h + 28) % 360} 58% 22%) 78%)`; };
const nat = (a, b) => a.name.localeCompare(b.name, 'ar', { numeric: true, sensitivity: 'base' });
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const SS = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch {} },
  del(k) { try { sessionStorage.removeItem(k); } catch {} }
};
function safeUrl(u) { return typeof u === 'string' && /^(https:\/\/|blob:)/.test(u) ? u.replace(/["'()\\\s]/g, c => encodeURIComponent(c)) : ''; }
function coverStyle(name, thumb) { const u = safeUrl(thumb); return `background-image:${u ? `url('${u}'), ` : ''}${grad(name)}`; }
function cover(name, thumb, cls = '', label = true, it = null) {
  const u = thumb || (it && typeof ART !== 'undefined' ? ART.peek(it) : ''), s = safeUrl(u);
  const lazy = !s && it ? ` data-art="${esc(it.id)}" data-an="${esc(name)}"${it.folder ? ' data-af="1"' : ''}` : '';
  return `<div class="cover ${cls}${s ? ' has-art' : ''}" style="${coverStyle(name, u)}"${lazy}>${label && !s ? esc(base(name)) : ''}</div>`;
}

/* ---------- icons ---------- */
const sv = (p, o = {}) => `<svg width="${o.s || 20}" height="${o.s || 20}" viewBox="0 0 24 24" fill="${o.f || 'none'}" stroke="${o.f ? 'none' : 'currentColor'}" stroke-width="${o.w || 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const I = {
  lib: sv('<path d="M5 4v16M10 4v16M15 5l4 15"/>', { s: 22 }),
  mark: sv('<path d="M7 4h10v16l-5-4-5 4z"/>', { s: 22 }),
  markS: sv('<path d="M7 4h10v16l-5-4-5 4z"/>', { s: 16 }),
  markPlus: sv('<path d="M7 4h10v16l-5-4-5 4z"/><path d="M12 8v5M9.5 10.5h5"/>'),
  note: sv('<path d="M5 4h14v12l-4 4H5z"/><path d="M9 9h6M9 13h4"/>', { s: 22 }),
  gear: sv('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>', { s: 22 }),
  search: sv('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', { s: 18, w: 2 }),
  back: sv('<path d="M9 5l7 7-7 7"/>', { w: 2 }),
  down: sv('<path d="M6 9l6 6 6-6"/>', { w: 2 }),
  list: sv('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>'),
  play: s => sv('<path d="M7 4.5v15l12-7.5z"/>', { f: 'currentColor', s }),
  pause: s => sv('<rect x="6" y="5" width="4" height="14" rx="1.3"/><rect x="14" y="5" width="4" height="14" rx="1.3"/>', { f: 'currentColor', s }),
  prev: sv('<path d="M19 5v14L9 12z"/><rect x="5" y="5" width="2.4" height="14" rx="1"/>', { f: 'currentColor', s: 26 }),
  next: sv('<path d="M5 5v14l10-7z"/><rect x="16.6" y="5" width="2.4" height="14" rx="1"/>', { f: 'currentColor', s: 26 }),
  rw: sv('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>', { s: 32, w: 1.6 }),
  fw: sv('<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4h-4"/>', { s: 32, w: 1.6 }),
  plus: sv('<path d="M12 5v14M5 12h14"/>', { s: 15 }),
  moon: sv('<path d="M20 14A8 8 0 1 1 10 4a6.5 6.5 0 0 0 10 10z"/>', { s: 15 }),
  check: sv('<path d="M5 12l5 5 9-10"/>', { s: 16, w: 2.4 }),
  x: sv('<path d="M6 6l12 12M18 6L6 18"/>', { s: 16, w: 2.2 }),
  edit: sv('<path d="M4 20h4L19 9l-4-4L4 16z"/>', { s: 16 }),
  trash: sv('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', { s: 16 }),
  clock: sv('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>', { s: 16, w: 2 }),
  dl: sv('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', { s: 16 }),
  folder: sv('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', { s: 18 }),
  tag: sv('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/>', { s: 22 }),
  tagS: sv('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.4"/>', { s: 18 }),
  up: sv('<path d="M6 15l6-6 6 6"/>', { w: 2.2 }),
  restart: sv('<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>', { s: 18 }),
  open: sv('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', { s: 18 }),
  more: sv('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>', { f: 'currentColor', s: 20 }),
  markChip: sv('<path d="M7 4h10v16l-5-4-5 4z"/>', { s: 15 }),
  sort: sv('<path d="M7 4v16M4 17l3 3 3-3M14 6h7M14 11h5M14 16h3"/>', { s: 18 }),
  listS: sv('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>', { s: 16 }),
  sample: sv('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13" width="4" height="7" rx="1.6"/><rect x="17" y="13" width="4" height="7" rx="1.6"/>', { s: 15, w: 2 }),
  stopS: sv('<rect x="7" y="7" width="10" height="10" rx="2"/>', { f: 'currentColor', s: 13 }),
  shelf: sv('<path d="M3 20h18M5 20V6h3v14M10 20V4h3v16M15.2 7.4l2.9-.8 3 12.6"/>', { s: 16 }),
  grid: sv('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>', { s: 16 }),
  doc: sv('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>', { s: 18 })
};
const eq = '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>';
/* شعار الموقع: إطار أصفر داخله سماعة وموجات صوت تتحرك أثناء التشغيل */
const LOGO_FRAME = 'M0 178V49A49 49 0 0 1 49 0h106v178zM18.3 159.7h118.4V18.3H50A31.7 31.7 0 0 0 18.3 50z';
// مؤشّر «يُشغَّل الآن»: أعمدة صوت بسيطة بلون الواجهة (الشعار الكامل يبقى للشاشات الفارغة فقط)
const liveBars = (s = 14) => `<svg class="bw eq" width="${s}" height="${s}" viewBox="0 0 16 16" aria-hidden="true"><g fill="currentColor"><rect class="w w1" x="1" y="4" width="2.6" height="8" rx="1.3"/><rect class="w w2" x="5" y="2" width="2.6" height="12" rx="1.3"/><rect class="w w3" x="9" y="4" width="2.6" height="8" rx="1.3"/><rect class="w w4" x="13" y="6" width="2.6" height="4" rx="1.3"/></g></svg>`;
const bookWave = (s = 28) => `<svg class="bw" width="${Math.round(s * .87)}" height="${s}" viewBox="0 0 155 178" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${LOGO_FRAME}"/><path d="M40 104a37.5 37.5 0 0 1 75 0" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round"/><rect x="32" y="97" width="19" height="38" rx="8" fill="currentColor"/><rect x="104" y="97" width="19" height="38" rx="8" fill="currentColor"/><g fill="currentColor"><rect class="w w1" x="60" y="104" width="6" height="22" rx="3"/><rect class="w w2" x="70" y="98" width="6" height="34" rx="3"/><rect class="w w3" x="80" y="104" width="6" height="22" rx="3"/><rect class="w w4" x="90" y="109" width="6" height="12" rx="3"/></g></svg>`;

/* ---------- config & state ---------- */
let cfg = Object.assign({ clientId: CLIENT_ID, rootPath: '', rootId: '', rootIdPath: null, demo: false, skip: 30, pauseOnNote: true, lite: false, speed: 1, theme: 'auto', viz: true, homeView: 'shelf', sort: 'manual' }, LS.get('cfg', {}));
if (cfg.homeView !== 'list') cfg.homeView = 'shelf'; // «أغلفة» القديمة صارت «قائمة»
if (CLIENT_ID) cfg.clientId = CLIENT_ID;
const saveCfg = () => LS.set('cfg', cfg);
let tok = LS.get('tok', null);
let data = LS.get('data', null) || {};
const DKEYS = ['progress', 'marks', 'notes', 'recents', 'tags', 'tagged', 'order'];
for (const k of DKEYS) data[k] = data[k] || {};
const known = new Map();
const memKids = new Map();
let covers = LS.get('covers', {});
const remember = it => { known.set(it.id, Object.assign(known.get(it.id) || {}, it)); };

/* ---------- auth (OAuth 2.0 + PKCE, no library) ---------- */
class AuthError extends Error { constructor(m) { super(m || 'auth'); this.name = 'AuthError'; } }
const redirectUri = () => location.origin + location.pathname;
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const randStr = (n = 48) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); };

async function login(silent) {
  if (!cfg.clientId) { location.hash = '#/'; render(); return; }
  const verifier = randStr(48), state = randStr(16);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  SS.set('pkce', JSON.stringify({ verifier, state, silent: !!silent, back: location.hash }));
  const p = new URLSearchParams({ client_id: cfg.clientId, response_type: 'code', redirect_uri: redirectUri(), scope: SCOPES, code_challenge: challenge, code_challenge_method: 'S256', state, response_mode: 'query' });
  if (silent) p.set('prompt', 'none');
  location.assign(AUTH + '/authorize?' + p);
}
async function handleRedirect() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return;
  let saved = null; try { saved = JSON.parse(SS.get('pkce') || 'null'); } catch {}
  SS.del('pkce');
  history.replaceState(null, '', redirectUri() + (saved && saved.back || ''));
  if (q.has('error')) {
    if (!(saved && saved.silent)) toast('تعذّر تسجيل الدخول: ' + (q.get('error_description') || q.get('error')).slice(0, 140));
    return;
  }
  if (!saved || saved.state !== q.get('state')) return;
  await tokenRequest({ grant_type: 'authorization_code', code: q.get('code'), code_verifier: saved.verifier, redirect_uri: redirectUri() });
  SS.del('silentTried');
}
async function tokenRequest(params) {
  const r = await fetch(AUTH + '/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(Object.assign({ client_id: cfg.clientId, scope: SCOPES }, params)) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.error || 'token');
  tok = { access: j.access_token, refresh: j.refresh_token || (tok && tok.refresh), exp: Date.now() + (j.expires_in || 3600) * 1000 };
  LS.set('tok', tok);
  return tok.access;
}
let refreshing = null;
async function getToken() {
  if (tok && tok.access && tok.exp - 60000 > Date.now()) return tok.access;
  if (tok && tok.refresh) {
    try { refreshing = refreshing || tokenRequest({ grant_type: 'refresh_token', refresh_token: tok.refresh }); return await refreshing; }
    catch (e) { console.warn(e); } finally { refreshing = null; }
  }
  // الجلسة انتهت: نحاول دخولاً صامتاً (بدون واجهة) إذا لم يكن هناك صوت يعمل
  if (audio.paused && !SS.get('silentTried') && cfg.clientId) { SS.set('silentTried', '1'); saveProgress(); await login(true); await new Promise(() => {}); }
  throw new AuthError();
}
function signOut() { tok = null; LS.del('tok'); SS.del('silentTried'); audio.pause(); cur = null; LS.del('cur'); render(); }

/* ---------- Microsoft Graph ---------- */
async function g(path, opt = {}) {
  const t = await getToken();
  const r = await fetch(path.startsWith('http') ? path : GRAPH + path, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + t }, opt.headers || {}) }));
  if (r.status === 401 && !opt._retry) { if (tok) tok.exp = 0; return g(path, Object.assign({}, opt, { _retry: 1 })); }
  if (r.status === 404 && opt.allow404) return null;
  if (!r.ok) throw new Error('Graph ' + r.status);
  return opt.raw ? r : r.json();
}
function norm(it) {
  const th = it.thumbnails && it.thumbnails[0];
  const isAudio = !!it.file && ((it.file.mimeType || '').startsWith('audio/') || AUDIO_EXT.test(it.name) || !!it.audio);
  return {
    id: it.id, name: it.name, folder: !!it.folder, count: it.folder ? it.folder.childCount : 0,
    audio: isAudio, img: !!it.file && (IMG_EXT.test(it.name) || (it.file.mimeType || '').startsWith('image/')),
    dur: it.audio && it.audio.duration ? it.audio.duration / 1000 : 0,
    thumb: th ? (th.medium || th.large || th.small || {}).url : '', thumbL: th ? (th.large || th.medium || {}).url : '',
    parent: it.parentReference ? it.parentReference.id : ''
  };
}
const live = {
  async rootId() {
    if (cfg.rootId && cfg.rootIdPath === cfg.rootPath) return cfg.rootId;
    const p = cfg.rootPath.trim().replace(/^\/+|\/+$/g, '');
    const it = await g(p ? '/me/drive/root:/' + p.split('/').map(encodeURIComponent).join('/') : '/me/drive/root', { allow404: true });
    if (!it) throw new Error('NOFOLDER');
    cfg.rootId = it.id; cfg.rootIdPath = cfg.rootPath; saveCfg();
    remember({ id: it.id, name: it.name, folder: true });
    return it.id;
  },
  async children(id) {
    let url = `/me/drive/items/${encodeURIComponent(id)}/children?$top=500&$expand=thumbnails`; const out = [];
    while (url) { const j = await g(url); out.push(...j.value); url = j['@odata.nextLink']; }
    return out.map(norm);
  },
  async item(id) { return norm(await g(`/me/drive/items/${encodeURIComponent(id)}?$expand=thumbnails`)); },
  async stream(id) { const it = await g(`/me/drive/items/${encodeURIComponent(id)}`); const u = it['@microsoft.graph.downloadUrl']; if (!u) throw new Error('nourl'); return u; },
  async search(q) { const id = await this.rootId(); const j = await g(`/me/drive/items/${encodeURIComponent(id)}/search(q='${encodeURIComponent(q.replace(/'/g, "''"))}')?$top=60`); return j.value.map(norm).filter(x => x.folder || x.audio); },
  async load() { const r = await g(`/me/drive/special/approot:/${DATA_FILE}:/content`, { raw: 1, allow404: true }); return r ? r.json() : null; },
  async save(d) { await g(`/me/drive/special/approot:/${DATA_FILE}:/content`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }); },
  async me() { return g('/me?$select=displayName,userPrincipalName'); }
};

/* ---------- demo source ---------- */
function makeWav(sec, tone) {
  const sr = 8000, n = Math.floor(sr * sec), buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  if (!tone) { for (let i = 0; i < n; i++) v.setUint8(44 + i, 128); return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })); }
  /* صوت تجريبي يشبه إيقاع الكلام: مقاطع بنبرة متغيّرة ووقفات بين الجمل (بدون كلمات حقيقية) */
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const segs = []; let at = .4;
  while (at < sec - .5) { const syl = 3 + Math.floor(rnd() * 7); for (let k = 0; k < syl && at < sec - .5; k++) { const d = .11 + rnd() * .2; segs.push([at, d, 105 + rnd() * 80, .45 + rnd() * .55]); at += d + .02 + rnd() * .05; } at += .28 + rnd() * .6; }
  let si = 0, ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr; while (si < segs.length && t > segs[si][0] + segs[si][1]) si++;
    let a = 0; const g = segs[si];
    if (g && t >= g[0]) {
      const u = (t - g[0]) / g[1], env = Math.sin(Math.PI * u) ** .7 * g[3], f0 = g[2] * (1 + .08 * Math.sin(u * 3));
      ph += 2 * Math.PI * f0 / sr;
      a = env * (.5 * Math.sin(ph) + .3 * Math.sin(2 * ph) + .22 * Math.sin(3 * ph) + .14 * Math.sin(5 * ph) + .08 * Math.sin(8 * ph)) * .22;
    }
    v.setUint8(44 + i, 128 + Math.round(127 * Math.max(-1, Math.min(1, a))));
  }
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
let demoT = null, demoAudio = null;
function demoTree() {
  if (demoT) return demoT;
  const T = { root: { id: 'root', name: 'الكتب الصوتية', folder: true, kids: [] } };
  const add = (p, o) => { o.parent = p; o.kids = o.kids || []; T[o.id] = o; T[p].kids.push(o.id); };
  [['مدن الملح', ['التيه', 'الأخدود', 'تقاسيم الليل والنهار', 'المنبت', 'بادية الظلمات']], ['ثلاثية غرناطة', ['غرناطة', 'مريمة', 'الرحيل']], ['العبقريات', ['عبقرية محمد', 'عبقرية الصديق', 'عبقرية عمر', 'عبقرية خالد']]]
    .forEach(([n, parts], i) => { const f = 's' + i; add('root', { id: f, name: n, folder: true, count: parts.length }); parts.forEach((p, j) => add(f, { id: f + 't' + j, name: `${pad(j + 1)} - ${p}.mp3`, audio: true, dur: 120 })); });
  ['الأيام.mp3', 'كليلة ودمنة.m4b', 'المقدمة.mp3'].forEach((n, i) => add('root', { id: 'b' + i, name: n, audio: true, dur: 120 }));
  return (demoT = T);
}
const clean = o => ({ id: o.id, name: o.name, folder: !!o.folder, count: o.count || 0, audio: !!o.audio, img: false, dur: o.dur || 0, thumb: '', thumbL: '', parent: o.parent || '' });
const demo = {
  async rootId() { return 'root'; },
  async children(id) { const T = demoTree(); return (T[id] ? T[id].kids : []).map(k => clean(T[k])); },
  async item(id) { const T = demoTree(); if (!T[id]) throw new Error('404'); return clean(T[id]); },
  async stream() { return demoAudio || (demoAudio = makeWav(120, true)); },
  async search(q) { const T = demoTree(); return Object.values(T).filter(o => o.id !== 'root' && o.name.includes(q)).map(clean); },
  async load() { return null; }, async save() {}, async me() { return { displayName: 'الوضع التجريبي' }; }
};
const src = () => cfg.demo ? demo : live;
const loggedIn = () => cfg.demo || !!tok;

/* ---------- sync (bookmarks, notes, progress → OneDrive app folder) ---------- */
function mergeInto(a, b) {
  for (const k of DKEYS) {
    a[k] = a[k] || {}; const bk = (b && b[k]) || {};
    for (const id in bk) if (!a[k][id] || (bk[id].u || 0) > (a[k][id].u || 0)) a[k][id] = bk[id];
  }
}
function prune() {
  const r = Object.values(data.recents).sort((x, y) => y.u - x.u);
  r.slice(30).forEach(x => delete data.recents[x.id]);
}
const persist = () => LS.set('data', data);
let syncTimer = null, syncDue = 0, syncing = false, lastPull = 0;
function scheduleSync(ms) {
  persist();
  if (cfg.demo || !tok) return;
  const due = Date.now() + ms;
  if (syncTimer && syncDue <= due) return;
  clearTimeout(syncTimer); syncDue = due; syncTimer = setTimeout(doSync, ms);
}
async function doSync() {
  clearTimeout(syncTimer); syncTimer = null;
  if (cfg.demo || !tok) return;
  if (syncing) { scheduleSync(5000); return; }
  syncing = true;
  try {
    const before = JSON.stringify([data.marks, data.notes, data.tags, data.tagged, data.order]);
    const remote = await live.load();
    if (remote) mergeInto(data, remote);
    prune(); persist(); lastPull = Date.now();
    await live.save(data);
    if (JSON.stringify([data.marks, data.notes, data.tags, data.tagged, data.order]) !== before) { renderPanel(); renderMarkers(); const r = route(); if (['home', 'marks', 'notes', 'tags', 'tag', 'settings'].includes(r.name)) render(); }
  } catch (e) { console.warn('sync', e); if (e.name === 'AuthError') authToast(); }
  finally { syncing = false; }
}
