'use strict';
/* ====== المؤثرات: ثيم النهار/الليل، لون المحتوى، موجات الصوت، ميلان الأغلفة ====== */
const FX = (() => {
  const root = document.documentElement;
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('lite');
  const vt = fn => { if (document.startViewTransition && !reduce() && !document.hidden) { try { return document.startViewTransition(fn); } catch {} } fn(); return null; };

  /* ---------- نهار / ليل ---------- */
  // تلقائي: النهار من 6 الصبح إلى 6:30 المغرب بالتوقيت المحلي
  function isDay() {
    const m = cfg.theme || 'auto';
    if (m === 'day') return true; if (m === 'night') return false;
    const d = new Date(), h = d.getHours() + d.getMinutes() / 60;
    return h >= 6 && h < 18.5;
  }
  let lastDay = null;
  function applyTheme(force) {
    const day = isDay(); if (day === lastDay && !force) return;
    const first = lastDay === null; lastDay = day;
    const go = () => {
      document.body.classList.toggle('day', day);
      const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = day ? '#F4EFE6' : '#0A0C17';
    };
    first ? go() : vt(go);
  }
  setInterval(() => applyTheme(), 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) applyTheme(); });

  /* ---------- لون المحتوى المعروض ---------- */
  const tones = new Map();
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return { h: Math.round(h), s: Math.round(s * 100) };
  }
  /* اللون الغالب في صورة الغلاف (الألوان المشبعة لها وزن أكبر) */
  function tone(url) {
    if (!url) return Promise.resolve(null);
    if (tones.has(url)) return tones.get(url);
    const p = new Promise(res => {
      const im = new Image(); if (!/^blob:/.test(url)) im.crossOrigin = 'anonymous';
      im.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = c.height = 24;
          const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 24, 24);
          const d = x.getImageData(0, 0, 24, 24).data; let r = 0, g = 0, b = 0, w = 0;
          for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]), s = mx ? (mx - mn) / mx : 0, ww = s * s + .02; r += d[i] * ww; g += d[i + 1] * ww; b += d[i + 2] * ww; w += ww; }
          res(rgbToHsl(r / w, g / w, b / w));
        } catch { res(null); }
      };
      im.onerror = () => res(null); im.src = url;
    });
    tones.set(url, p); return p;
  }
  let playerTone = null, viewTone = null, shown = '';
  async function paintTone(t) {
    if (!t) return;
    const key = t.name + '|' + (t.url || ''); if (key === shown) return; shown = key;
    let h = hue(t.name), s = 70;
    if (t.url) { const c = await tone(t.url); if (shown !== key) return; if (c && c.s > 14) { h = c.h; s = Math.min(78, Math.max(36, c.s)); } }
    root.style.setProperty('--h', h); root.style.setProperty('--sat', s + '%');
  }
  /* المشغّل يحدد اللون، إلا إذا كانت الصفحة تعرض كتاباً بعينه */
  const setPlayerTone = (name, url) => { playerTone = { name, url }; if (!viewTone) paintTone(playerTone); };
  const setViewTone = (name, url) => { viewTone = name ? { name, url } : null; paintTone(viewTone || playerTone); };

  /* ---------- موجات الصوت ---------- */
  // على الآيفون، تمرير الصوت عبر Web Audio قد يوقف الاستماع والشاشة مقفلة، فنكتفي بموجات محاكاة
  const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let ac = null, an = null, node = null, bins = null, noCors = false;
  const realWanted = () => cfg.viz !== false && !iOS && !noCors && !!(window.AudioContext || window.webkitAudioContext);
  function prep() { // داخل ضغطة المستخدم
    if (!realWanted()) return;
    try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch {}
  }
  /* قبل تعيين رابط الصوت: نطلبه بإذن CORS حتى نقدر نقرأ الموجات */
  function beforeSrc(url) {
    if (realWanted() && /^https:/.test(url)) audio.crossOrigin = 'anonymous';
    else if (!node) audio.removeAttribute('crossorigin');
  }
  /* الرابط رفض CORS: نرجع للتشغيل العادي ونكتفي بالمحاكاة */
  function corsFailed() { if (node || !audio.hasAttribute('crossorigin')) return false; noCors = true; audio.removeAttribute('crossorigin'); return true; }
  function attach() {
    if (node || !ac || !realWanted()) return;
    try {
      node = ac.createMediaElementSource(audio); an = ac.createAnalyser(); an.fftSize = 512; an.smoothingTimeConstant = .72;
      node.connect(an); an.connect(ac.destination); bins = new Uint8Array(an.frequencyBinCount);
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { console.warn('viz', e); }
  }
  const N = 36, bands = new Float32Array(N); let lvl = 0, t0 = performance.now(), raf = 0;
  /* محاكاة إيقاع الكلام: مقاطع قصيرة ووقفات */
  const noise = t => Math.sin(t * 1.7) * Math.sin(t * 2.9 + 1.3) * .5 + Math.sin(t * 6.1 + .7) * .25 + Math.sin(t * 11.3) * .12;
  function sample(now) {
    const on = !audio.paused && audio.src && audio.src !== SILENT;
    const t = (now - t0) / 1000;
    if (on && an && bins && (!ac || ac.state === 'running')) {
      an.getByteFrequencyData(bins);
      const top = Math.min(bins.length, Math.round(5000 / (ac.sampleRate / an.fftSize))); let sum = 0;
      for (let i = 0; i < N; i++) {
        const a = Math.floor(Math.pow(i / N, 1.6) * top) + 1, b = Math.max(a + 1, Math.floor(Math.pow((i + 1) / N, 1.6) * top) + 1);
        let v = 0; for (let k = a; k < b; k++) v = Math.max(v, bins[k]);
        v = Math.min(1, Math.pow(v / 255, 1.15) * 1.35); bands[i] += (v - bands[i]) * .45; sum += v;
      }
      lvl += (Math.min(1, sum / N * 1.5) - lvl) * .3;
    } else if (on) {
      const env = Math.max(0, noise(t * 2.2) + .35) * (Math.sin(t * .37) > -.75 ? 1 : .15);
      for (let i = 0; i < N; i++) { const shape = Math.exp(-Math.pow((i - 8) / 9, 2)) * .9 + .15, v = env * shape * (.7 + .3 * Math.sin(t * 9 + i * 1.9)); bands[i] += (Math.max(0, v) - bands[i]) * .35; }
      lvl += (Math.min(1, env * .9) - lvl) * .25;
    } else { for (let i = 0; i < N; i++) bands[i] *= .86; lvl *= .86; }
  }
  function draw() {
    const cv = document.getElementById('viz'); if (!cv || !cv.offsetParent) return;
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
    const day = document.body.classList.contains('day'), hh = getComputedStyle(root).getPropertyValue('--h').trim() || 28;
    const gap = 3, bw = Math.max(2, (w - gap * (N * 2 - 1)) / (N * 2)), mid = h / 2;
    x.fillStyle = day ? `hsl(${hh} 55% 38%)` : `hsl(${hh} 80% 74%)`;
    // موجات متناظرة من المنتصف (مثل الموجات في شعار المكتبة)
    for (let j = 0; j < N * 2; j++) {
      const i = j < N ? N - 1 - j : j - N, v = bands[i], bh = Math.max(bw, v * (h - 4));
      x.globalAlpha = .35 + v * .65;
      const px = j * (bw + gap); x.beginPath(); x.roundRect ? x.roundRect(px, mid - bh / 2, bw, bh, bw / 2) : x.rect(px, mid - bh / 2, bw, bh); x.fill();
    }
    x.globalAlpha = 1;
  }
  function logo() {
    // موجات الشعار الصغيرة في المشغّل المصغّر وقوائم «يُشغّل الآن» تتبع الصوت
    const v = [bands[3], bands[6], bands[10], bands[15]].map(b => (.3 + Math.min(1, b * 1.6) * .7).toFixed(3));
    document.querySelectorAll('.live').forEach(el => { el.style.setProperty('--w1', v[0]); el.style.setProperty('--w2', v[1]); el.style.setProperty('--w3', v[2]); el.style.setProperty('--w4', v[3]); });
    const pc = document.querySelector('.pcover'); if (pc) pc.style.setProperty('--lvl', lvl.toFixed(3));
  }
  function frame(now) {
    raf = 0; sample(now); draw(); logo();
    const busy = !audio.paused || lvl > .01;
    if (busy && !document.hidden && !reduce()) raf = requestAnimationFrame(frame);
    else document.body.classList.toggle('viz', false);
  }
  function kick() {
    if (reduce() || document.hidden || raf) return;
    document.body.classList.add('viz'); raf = requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });

  /* ---------- ميلان الأغلفة مع المؤشر ---------- */
  const hover = matchMedia('(hover:hover) and (pointer:fine)');
  document.addEventListener('pointermove', e => {
    if (!hover.matches || reduce()) return;
    const el = e.target.closest && e.target.closest('.pcover, .fhead .stack, .cont .cover'); if (!el) return;
    const r = el.getBoundingClientRect(), px = (e.clientX - r.left) / r.width - .5, py = (e.clientY - r.top) / r.height - .5;
    el.style.setProperty('--ry', (px * 14).toFixed(2) + 'deg'); el.style.setProperty('--rx', (-py * 12).toFixed(2) + 'deg');
    el.style.setProperty('--gx', ((px + .5) * 100).toFixed(1) + '%'); el.style.setProperty('--gy', ((py + .5) * 100).toFixed(1) + '%');
    el.classList.add('tilt');
  }, { passive: true });
  document.addEventListener('pointerout', e => {
    const el = e.target.closest && e.target.closest('.tilt'); if (!el || (e.relatedTarget && el.contains(e.relatedTarget))) return;
    el.classList.remove('tilt'); el.style.removeProperty('--rx'); el.style.removeProperty('--ry');
  }, { passive: true });

  return { applyTheme, isDay, setPlayerTone, setViewTone, tone, prep, beforeSrc, corsFailed, attach, kick, vt, reduce, iOS, realWanted };
})();
