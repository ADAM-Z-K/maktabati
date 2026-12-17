'use strict';
/* ====== مجلدات وملفات زجاجية: تنفتح عند الاقتراب، وتُسحب وتُرمى وتُرتَّب بفيزياء نوابض خفيفة ====== */
const SHELF = (() => {
  const GX = 14, GY = 18;
  const K = 230, C = 2 * Math.sqrt(230) * .58;  // نابض الموضع: مرن مع ارتداد خفيف
  const KA = 260, CA = 2 * Math.sqrt(260) * .45; // نابض الميلان
  let host = null, items = [], order = [], B = new Map(), raf = 0, last = 0, W = 0, cols = 2, cw = 160, chh = 130, drag = null, ro = null, opts = {}, entered = false, saveT = 0;
  const mem = new Map(); // المواضع تبقى بين إعادة الرسم حتى لا تقفز العناصر

  const rootId = () => opts.key || rootKey();
  function savedOrder() { const o = data.order && data.order[rootId()]; return o && !o.del ? o.ids || [] : []; }
  function persistOrder() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { const id = rootId(); data.order[id] = { id, ids: order.slice(), u: Date.now() }; scheduleSync(4000); }, 400);
  }

  /* الشبكة من اليمين لليسار (اتجاه القراءة العربية) */
  function metrics() {
    W = host.clientWidth || W;
    cols = W < 520 ? 2 : W < 700 ? 3 : W < 900 ? 4 : 5;
    cw = Math.floor((W - GX * (cols - 1)) / cols); chh = Math.round(cw * .8);
    host.style.setProperty('--cw', cw + 'px'); host.style.setProperty('--ch', chh + 'px');
  }
  const cellX = c => W - (c + 1) * cw - c * GX;
  const cellY = r => r * (chh + GY);
  function layout() {
    order.forEach((id, i) => {
      const b = B.get(id); if (!b) return;
      b.tx = cellX(i % cols); b.ty = cellY(Math.floor(i / cols)); b.ta = 0;
      b.el.setAttribute('aria-posinset', i + 1); b.el.setAttribute('aria-setsize', order.length);
    });
    const rows = Math.ceil(order.length / cols);
    host.style.height = (rows ? rows * chh + (rows - 1) * GY : 0) + 'px';
  }

  /* ظهر المجلد بلسان منحني، مرسوم كـ SVG حتى تمشي لمعة الحافة مع الانحناء */
  const BACK = 'M0,17 Q0,11 6,11 L50,11 C55,11 56,2 62,2 L94,2 Q100,2 100,8 L100,74 Q100,80 94,80 L6,80 Q0,80 0,74 Z';
  let uid = 0;
  function backSVG() {
    const n = ++uid;
    return `<svg class="back" viewBox="0 0 100 80" preserveAspectRatio="none" aria-hidden="true"><defs>
      <linearGradient id="fg${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s1"/><stop offset="1" class="s2"/></linearGradient>
      <linearGradient id="fr${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" class="r1"/><stop offset=".38" class="r0"/><stop offset=".72" class="r0"/><stop offset="1" class="r2"/></linearGradient></defs>
      <path d="${BACK}" fill="url(#fg${n})"/><path d="${BACK}" class="rim" stroke="url(#fr${n})"/></svg>`;
  }
  const smp = (it, name) => `<button class="smp" data-a="sample" data-id="${esc(it.id)}" data-parent="${esc(it.parent || '')}"${it.folder ? ' data-folder="1"' : ''} aria-pressed="false" aria-label="استمع لعيّنة من «${name}»" title="عيّنة 20 ثانية">${I.sample}</button>`;
  function cardHTML(it) {
    const st = statusOf(it), isCur = !!(cur && (cur.id === it.id || (it.folder && cur.parent === it.id)));
    const name = esc(base(it.name)), h = hue(it.name);
    const live = isCur ? `<span class="live">${liveBars(14)}</span>` : '';
    const badge = st === 'done' ? `<i class="okb" aria-hidden="true">${I.check}</i>` : '';
    const label = `${name}، ${it.folder ? 'سلسلة' : 'كتاب'}، ${ST[st]}${isCur ? '، يُشغَّل الآن' : ''}`;
    if (it.folder) {
      const sub = it.count ? plr(it.count, 'item') : 'مجلد';
      return `<div class="dk fo${isCur ? ' cur' : ''}" data-id="${esc(it.id)}" style="--fh:${h}" role="listitem"><button class="dkmain" aria-roledescription="مجلد" aria-label="${label}">
        <span class="dkin">${backSVG()}
          <span class="papers" aria-hidden="true"><i></i><i></i><i class="art"></i></span>
          <span class="front"><span class="ttl"><b>${name}</b>${live}</span><small>${sub}${st === 'prog' ? ' · ' + ST.prog : ''}</small>${badge}</span>
        </span></button>${smp(it, name)}</div>`;
    }
    const p = prog(it.id), dur = (p && p.dur) || it.dur, pct = st === 'prog' && dur && p ? Math.min(100, p.pos / dur * 100) : 0;
    return `<div class="dk fi${isCur ? ' cur' : ''}" data-id="${esc(it.id)}" style="--fh:${h}" role="listitem"><button class="dkmain" aria-roledescription="ملف" aria-label="${label}">
      <span class="dkin"><span class="doc"><i class="art"></i><span class="dname"><b>${name}</b></span>${pct ? `<span class="pbar"><i style="width:${pct}%"></i></span>` : ''}${badge}</span>
        <span class="meta"><span class="ttl"><b>${name}</b>${live}</span><small>${[dur ? fmtLong(dur) : 'ملف صوتي', st === 'done' ? 'مكتمل' : ''].filter(Boolean).join(' · ')}</small></span>
      </span></button>${smp(it, name)}</div>`;
  }

  function mount(el, list, o = {}) {
    opts = o; const fresh = el !== host; host = el; items = list;
    const ids = new Set(list.map(x => x.id));
    const saved = opts.sortable === false ? [] : savedOrder().filter(id => ids.has(id));
    order = saved.concat(list.map(x => x.id).filter(id => !saved.includes(id)));
    host.classList.toggle('fixed', opts.sortable === false);
    host.innerHTML = order.map(id => cardHTML(list.find(x => x.id === id))).join('');
    B = new Map();
    metrics();
    host.querySelectorAll('.dk').forEach(s => {
      const it = list.find(x => x.id === s.dataset.id), m = mem.get(it.id);
      const b = { id: it.id, it, el: s, x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0, tx: 0, ty: 0, ta: 0, delay: 0 };
      if (m) Object.assign(b, { x: m.x, y: m.y, a: m.a });
      B.set(it.id, b); bind(b);
    });
    layout();
    const anim = !FX.reduce();
    let i = 0;
    for (const id of order) {
      const b = B.get(id);
      if (!mem.has(id)) {
        if (anim && (!entered || fresh)) { b.x = b.tx; b.y = b.ty + 46; b.a = (hash(id) % 9) - 4; b.delay = i * 55; b.el.classList.add('pre'); }
        else { b.x = b.tx; b.y = b.ty; b.a = b.ta; }
      }
      i++; paint(b);
    }
    entered = true;
    // الغلاف داخل المجلد/الملف، ولون الزجاج من اللون الغالب في الغلاف
    // الوضع التجريبي ما فيه أغلفة حقيقية: نكتفي بالاسم على الملف بدل كتل لونية مولَّدة
    if (!cfg.demo) for (const b of B.values()) {
      const it = Object.assign({}, b.it, b.it.folder ? { folder: true, thumb: folderCover(b.it) } : {});
      ART.forItem(it).then(u => {
        if (!u || !b.el.isConnected) return null;
        const a = b.el.querySelector('.art'); if (a) { a.style.backgroundImage = `url("${u}")`; a.classList.add('on'); b.el.classList.add('has-art'); }
        return FX.tone(u);
      }).then(t => { if (t && t.s > 14 && b.el.isConnected) { b.el.style.setProperty('--fh', t.h); b.el.style.setProperty('--fs', Math.min(72, Math.max(34, t.s)) + '%'); } }).catch(() => {});
    }
    if (typeof SAMPLE !== 'undefined') SAMPLE.sync();
    if (fresh) { if (ro) ro.disconnect(); ro = new ResizeObserver(() => { const w = host.clientWidth; if (w && Math.abs(w - W) > 1) { metrics(); layout(); wake(); } }); ro.observe(host); }
    wake();
  }

  function paint(b) {
    b.el.style.transform = `translate3d(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px,0) rotate(${b.a.toFixed(2)}deg)`;
    mem.set(b.id, { x: b.x, y: b.y, a: b.a });
  }
  function wake() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } }

  function step(now) {
    raf = 0;
    const dt = Math.min(.033, (now - last) / 1000); last = now;
    let busy = false;
    for (const b of B.values()) {
      if (!b.el.isConnected) continue;
      if (b === (drag && drag.b) && drag.live) {
        // العنصر المسحوب يتبع الإصبع ويتمايل مع السرعة
        const nx = drag.px - drag.ox, ny = drag.py - drag.oy;
        b.vx = (nx - b.x) / Math.max(dt, .001); b.vy = (ny - b.y) / Math.max(dt, .001); b.x = nx; b.y = ny;
        const want = Math.max(-16, Math.min(16, -b.vx * .012));
        b.va += ((want - b.a) * KA - b.va * CA) * dt; b.a += b.va * dt;
        paint(b); busy = true; continue;
      }
      if (b.delay > 0) { b.delay -= dt * 1000; busy = true; if (b.delay <= 0) b.el.classList.remove('pre'); continue; }
      if (b.el.classList.contains('pre')) b.el.classList.remove('pre');
      const ax = (b.tx - b.x) * K - b.vx * C, ay = (b.ty - b.y) * K - b.vy * C, aa = (b.ta - b.a) * KA - b.va * CA;
      b.vx += ax * dt; b.vy += ay * dt; b.va += aa * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
      if (Math.abs(b.tx - b.x) + Math.abs(b.ty - b.y) + Math.abs(b.ta - b.a) > .15 || Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.va) > 2) busy = true;
      else { b.x = b.tx; b.y = b.ty; b.a = b.ta; b.vx = b.vy = b.va = 0; }
      paint(b);
    }
    if (busy) raf = requestAnimationFrame(step);
  }
  /* هزّة خفيفة للعناصر المجاورة عند الإزاحة أو الارتطام */
  function knock(src, force) {
    const f = Math.min(1, force / 1800), sx = src.x + cw / 2, sy = src.y + chh / 2;
    for (const b of B.values()) {
      if (b === src || (drag && drag.b === b)) continue;
      const dx = (b.tx + cw / 2) - sx, dy = (b.ty + chh / 2) - sy, d = Math.hypot(dx, dy), R = cw * 1.6;
      if (d < R) { const k = (1 - d / R) * f; b.va += Math.sign(dx || 1) * 50 * k; b.vx += dx / (d || 1) * 260 * k; b.vy += dy / (d || 1) * 260 * k; }
    }
  }

  /* أي خانة تحت الإصبع؟ */
  function slotAt(px, py) {
    const c = Math.max(0, Math.min(cols - 1, Math.floor((W - px) / (cw + GX))));
    const r = Math.max(0, Math.floor(py / (chh + GY)));
    return Math.max(0, Math.min(order.length - 1, r * cols + c));
  }
  function moveTo(b, idx) {
    const from = order.indexOf(b.id); if (from < 0) return false;
    idx = Math.max(0, Math.min(order.length - 1, idx));
    if (idx === from) return false;
    order.splice(from, 1); order.splice(idx, 0, b.id);
    layout(); return true;
  }

  function bind(b) {
    const el = b.el, btn = el.querySelector('.dkmain');
    el.addEventListener('pointerdown', e => {
      if (e.button > 0 || e.target.closest('.smp')) return;
      const r = host.getBoundingClientRect();
      drag = { b, id: e.pointerId, sx: e.clientX, sy: e.clientY, t: performance.now(), px: e.clientX - r.left, py: e.clientY - r.top, ox: e.clientX - r.left - b.x, oy: e.clientY - r.top - b.y, live: false, touch: e.pointerType === 'touch', hold: 0 };
      // على اللمس: المجلد ينفتح فوراً، والضغطة المطوّلة ترفعه للسحب، والسحب السريع يبقى تمرير للصفحة
      if (drag.touch) { el.classList.add('peek'); if (opts.sortable !== false) drag.hold = setTimeout(() => { if (drag && drag.b === b && !drag.moved) lift(); }, 260); }
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (!drag || drag.b !== b || drag.id !== e.pointerId) return;
      const r = host.getBoundingClientRect(); drag.px = e.clientX - r.left; drag.py = e.clientY - r.top;
      const dist = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
      if (!drag.live) {
        if (drag.touch) { if (dist > 10) { drag.moved = true; clearTimeout(drag.hold); unpeek(el); } return; }
        if (dist > 6 && opts.sortable !== false) lift(); else return;
      }
      if (moveTo(b, slotAt(drag.px, drag.py))) knock(b, 800);
      wake();
    });
    const end = e => {
      if (!drag || drag.b !== b) return;
      clearTimeout(drag.hold);
      const wasLive = drag.live, quick = performance.now() - drag.t < 400 && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8;
      if (!wasLive) { drag = null; unpeek(el); if (quick && e.type === 'pointerup') b.tap = performance.now(); return; }
      el.classList.remove('lift', 'peek'); host.classList.remove('dragging');
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 1100 && !FX.reduce()) {
        // رمية: يكمل بزخمه ثم يستقر في أقرب خانة لمسار الرمية
        const px = Math.max(0, Math.min(W - 1, b.x + cw / 2 + b.vx * .16)), py = Math.max(0, Math.min(host.clientHeight - 1, b.y + chh / 2 + b.vy * .12));
        moveTo(b, slotAt(px, py));
        b.vx = Math.max(-2400, Math.min(2400, b.vx)); b.vy = Math.max(-2000, Math.min(2000, b.vy)); b.va += b.vx * .02;
      }
      knock(b, Math.min(1800, 400 + sp * .6));
      drag = null; layout(); persistOrder(); wake();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', () => { if (drag && drag.b === b) { clearTimeout(drag.hold); el.classList.remove('lift', 'peek'); host.classList.remove('dragging'); drag = null; layout(); wake(); } });
    // نفتح عند «click» لا عند رفع الإصبع: وإلا تقع نقرة اللمس اللاحقة على خلفية النافذة اللي انفتحت فتقفلها
    btn.addEventListener('click', e => { e.preventDefault(); if (e.detail === 0 || (b.tap && performance.now() - b.tap < 700)) { b.tap = 0; open(b); } });
    btn.addEventListener('keydown', e => {
      const map = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: cols, ArrowUp: -cols }, dir = map[e.key];
      if (!dir) return;
      e.preventDefault(); e.stopPropagation();
      const i = order.indexOf(b.id);
      if ((e.shiftKey || e.altKey) && opts.sortable !== false) {
        if (moveTo(b, i + dir)) { knock(b, 700); persistOrder(); wake(); toast(`نُقل «${base(b.it.name)}» إلى المكان ${order.indexOf(b.id) + 1}`); }
        btn.focus();
      } else { const nb = B.get(order[i + dir]); if (nb) nb.el.querySelector('.dkmain').focus(); }
    });
  }
  function unpeek(el) { setTimeout(() => { if (!(drag && drag.b && drag.b.el === el)) el.classList.remove('peek'); }, 260); }
  function lift() {
    if (!drag) return; drag.live = true; host.classList.add('dragging'); drag.b.el.classList.add('lift');
    if (navigator.vibrate && drag.touch) try { navigator.vibrate(8); } catch {}
    wake();
  }
  function open(b) { if (opts.onOpen) opts.onOpen(b.it, b.el); }
  /* منع تمرير الصفحة أثناء حمل عنصر باللمس */
  document.addEventListener('touchmove', e => { if (drag && drag.live) e.preventDefault(); }, { passive: false });

  return { mount };
})();
