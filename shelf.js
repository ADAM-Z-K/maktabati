'use strict';
/* ====== رف الكتب: كعوب تُسحب وتُرمى وتُرتَّب، بفيزياء نوابض خفيفة بدون مكتبات ====== */
const SHELF = (() => {
  const ROW_H = 224, PLANK = 14, GAP = 3, PAD = 6;
  const G = 3200;                       // الجاذبية (بكسل/ث²)
  const K = 210, C = 2 * Math.sqrt(210) * .62;  // نابض الموضع: مرن مع ارتداد خفيف
  const KA = 260, CA = 2 * Math.sqrt(260) * .5; // نابض الميلان
  let host = null, items = [], order = [], B = new Map(), raf = 0, last = 0, W = 0, drag = null, ro = null, opts = {}, entered = false, saveT = 0, kbFocus = null;
  const mem = new Map(); // المواضع تبقى بين إعادة الرسم حتى لا تقفز الكتب

  const dims = it => { const h = hash(it.id + '|' + it.name), n = it.folder ? (it.count || 3) : 1; return { w: Math.round(it.folder ? 30 + Math.min(n, 12) * 2.4 : 28 + (h % 3) * 3), h: 150 + (h % 6) * 8 }; };
  const rootId = () => rootKey();
  function savedOrder() { const o = data.order && data.order[rootId()]; return o && !o.del ? o.ids || [] : []; }
  function persistOrder() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { const id = rootId(); data.order[id] = { id, ids: order.slice(), u: Date.now() }; scheduleSync(4000); }, 400);
  }

  /* توزيع الكتب على الرفوف من اليمين لليسار (اتجاه القراءة العربية) */
  function layout() {
    let row = 0, cur = 0; const rows = [[]];
    for (const id of order) {
      const b = B.get(id); if (!b) continue;
      if (cur && cur + b.w > W - PAD * 2) { row++; cur = 0; rows.push([]); }
      b.row = row; b.tx = W - PAD - cur - b.w; b.ty = row * ROW_H + (ROW_H - PLANK - b.h); b.ta = 0;
      rows[row].push(b); cur += b.w + GAP;
    }
    // آخر كتاب في الرف يميل على جاره إذا بقي مكان
    rows.forEach(r => {
      if (!r.length) return; const lastB = r[r.length - 1], used = W - PAD - lastB.tx;
      if (r.length > 1 && W - PAD * 2 - used > 40 && lastB !== (drag && drag.b)) { lastB.ta = 9; lastB.tx -= Math.round(lastB.h * .156) - 3; }
    });
    const n = rows.length;
    host.style.height = n * ROW_H + 'px';
    const planks = host.querySelector('.planks');
    if (planks && planks.childElementCount !== n) planks.innerHTML = Array.from({ length: n }, (_, i) => `<i style="top:${(i + 1) * ROW_H - PLANK}px"></i>`).join('');
    order.forEach((id, i) => { const b = B.get(id); if (b) { b.el.setAttribute('aria-posinset', i + 1); b.el.setAttribute('aria-setsize', order.length); } });
  }

  function spineHTML(it, d) {
    const st = statusOf(it), isCur = cur && (cur.id === it.id || (it.folder && cur.parent === it.id));
    return `<button class="spine${isCur ? ' cur' : ''}" data-id="${esc(it.id)}" style="width:${d.w}px;height:${d.h}px;--sh:${hue(it.name)}" aria-roledescription="كتاب على الرف" aria-label="${esc(base(it.name))}${it.folder ? '، سلسلة' : ''}، ${ST[st]}">
      <span class="sp" data-sp="${esc(it.id)}"><b>${esc(base(it.name))}</b>
      ${st === 'prog' ? '<i class="ribbon" aria-hidden="true"></i>' : ''}${st === 'done' ? `<i class="sdone" aria-hidden="true">${I.check}</i>` : ''}
      ${isCur ? `<span class="live">${bookWave(14)}</span>` : '<i class="stamp" aria-hidden="true"></i>'}</span></button>`;
  }

  function mount(el, list, o = {}) {
    opts = o; const fresh = el !== host; host = el; items = list;
    const ids = new Set(list.map(x => x.id));
    const saved = savedOrder().filter(id => ids.has(id));
    order = saved.concat(list.map(x => x.id).filter(id => !saved.includes(id)));
    host.innerHTML = '<div class="planks" aria-hidden="true"></div>' + order.map(id => { const it = list.find(x => x.id === id); return spineHTML(it, dims(it)); }).join('');
    B = new Map();
    W = host.clientWidth;
    host.querySelectorAll('.spine').forEach(s => {
      const it = list.find(x => x.id === s.dataset.id), d = dims(it), m = mem.get(it.id);
      const b = { id: it.id, it, el: s, w: d.w, h: d.h, x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0, tx: 0, ty: 0, ta: 0, mode: 'spring', row: 0 };
      if (m) Object.assign(b, { x: m.x, y: m.y, a: m.a });
      B.set(it.id, b); bind(b);
    });
    layout();
    const anim = !FX.reduce();
    let i = 0;
    for (const id of order) {
      const b = B.get(id);
      if (!mem.has(id)) {
        if (anim && !entered) { b.x = b.tx; b.y = b.ty - 260 - (i % 7) * 30; b.a = (hash(id) % 20) - 10; b.vy = 0; b.mode = 'fall'; b.delay = i * 45; }
        else { b.x = b.tx; b.y = b.ty; b.a = b.ta; }
      }
      i++; paint(b);
    }
    entered = true;
    // لون الكعب من اللون الغالب في غلاف الكتاب، مثل الكتب الحقيقية
    for (const b of B.values()) {
      const it = Object.assign({}, b.it, b.it.folder ? { folder: true, thumb: folderCover(b.it) } : {});
      ART.forItem(it).then(u => u && FX.tone(u)).then(t => { if (t && t.s > 14 && b.el.isConnected) { b.el.style.setProperty('--sh', t.h); b.el.style.setProperty('--ss', Math.min(70, Math.max(34, t.s)) + '%'); } });
    }
    if (fresh) { if (ro) ro.disconnect(); ro = new ResizeObserver(() => { const w = host.clientWidth; if (w && Math.abs(w - W) > 1) { W = w; layout(); wake(); } }); ro.observe(host); }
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
        // الكتاب المسحوب يتبع الإصبع ويتأرجح مع السرعة مثل البندول
        const nx = drag.px - drag.ox, ny = drag.py - drag.oy;
        b.vx = (nx - b.x) / Math.max(dt, .001); b.vy = (ny - b.y) / Math.max(dt, .001); b.x = nx; b.y = ny;
        const want = Math.max(-28, Math.min(28, -b.vx * .018));
        b.va += ((want - b.a) * KA - b.va * CA) * dt; b.a += b.va * dt;
        paint(b); busy = true; continue;
      }
      if (b.delay > 0) { b.delay -= dt * 1000; busy = true; continue; }
      if (b.mode === 'fall' || b.mode === 'fly') {
        // سقوط حر مع انجذاب أفقي خفيف نحو مكانه، ثم ارتداد على الرف
        b.vy += G * dt;
        b.vx += ((b.tx - b.x) * (b.mode === 'fly' ? 14 : 30) - b.vx * 2.4) * dt;
        b.va += ((b.ta - b.a) * 40 - b.va * 3) * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
        if (b.y >= b.ty && b.vy > 0) {
          b.y = b.ty; const imp = b.vy; b.vy = -b.vy * .22; b.va += (b.tx < b.x ? 1 : -1) * Math.min(40, imp * .03);
          knock(b, imp);
          if (Math.abs(b.vy) < 140) { b.vy = 0; b.mode = 'spring'; }
        }
        busy = true;
      } else {
        const ax = (b.tx - b.x) * K - b.vx * C, ay = (b.ty - b.y) * K - b.vy * C, aa = (b.ta - b.a) * KA - b.va * CA;
        b.vx += ax * dt; b.vy += ay * dt; b.va += aa * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
        if (Math.abs(b.tx - b.x) + Math.abs(b.ty - b.y) + Math.abs(b.ta - b.a) > .15 || Math.abs(b.vx) + Math.abs(b.vy) + Math.abs(b.va) > 2) busy = true;
        else { b.x = b.tx; b.y = b.ty; b.a = b.ta; b.vx = b.vy = b.va = 0; }
      }
      paint(b);
    }
    if (busy) raf = requestAnimationFrame(step);
  }
  /* هزّة خفيفة للكتب المجاورة عند الارتطام أو الإزاحة */
  function knock(src, force) {
    const f = Math.min(1, force / 1800);
    for (const b of B.values()) {
      if (b === src || b.row !== src.row || (drag && drag.b === b)) continue;
      const d = (b.x + b.w / 2) - (src.x + src.w / 2), ad = Math.abs(d);
      if (ad < 140) b.va += Math.sign(d) * (1 - ad / 140) * 60 * f;
    }
  }

  /* أين يقع الإصبع بين الكتب؟ */
  function slotAt(px, py) {
    const rows = Math.max(1, Math.ceil(host.clientHeight / ROW_H));
    const r = Math.max(0, Math.min(rows - 1, Math.floor(py / ROW_H)));
    const inRow = order.map(id => B.get(id)).filter(b => b && b !== drag.b && b.row === r);
    if (!inRow.length) { const prev = order.map(id => B.get(id)).filter(b => b && b !== drag.b && b.row < r); return prev.length ? order.indexOf(prev[prev.length - 1].id) + 1 : 0; }
    for (const b of inRow) if (px > b.tx + b.w / 2) return order.indexOf(b.id);
    return order.indexOf(inRow[inRow.length - 1].id) + 1;
  }
  function moveTo(b, idx) {
    const from = order.indexOf(b.id); if (from < 0) return false;
    order.splice(from, 1); if (idx > from) idx--;
    idx = Math.max(0, Math.min(order.length, idx));
    order.splice(idx, 0, b.id);
    if (idx === from) return false;
    layout(); return true;
  }

  function bind(b) {
    const el = b.el;
    el.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      const r = host.getBoundingClientRect();
      drag = { b, id: e.pointerId, sx: e.clientX, sy: e.clientY, t: performance.now(), px: e.clientX - r.left, py: e.clientY - r.top, ox: e.clientX - r.left - b.x, oy: e.clientY - r.top - b.y, live: false, touch: e.pointerType === 'touch', hold: 0 };
      // على اللمس: ضغطة مطوّلة قصيرة ترفع الكتاب، والسحب السريع يبقى تمرير للصفحة
      if (drag.touch) drag.hold = setTimeout(() => { if (drag && drag.b === b && !drag.moved) lift(); }, 230);
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (!drag || drag.b !== b || drag.id !== e.pointerId) return;
      const r = host.getBoundingClientRect(); drag.px = e.clientX - r.left; drag.py = e.clientY - r.top;
      const dist = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
      if (!drag.live) {
        if (drag.touch) { if (dist > 10) { drag.moved = true; clearTimeout(drag.hold); } return; }
        if (dist > 5) lift(); else return;
      }
      const idx = slotAt(drag.px, drag.py);
      if (moveTo(b, idx)) knock(b, 900);
      wake();
    });
    const end = e => {
      if (!drag || drag.b !== b) return;
      clearTimeout(drag.hold);
      const wasLive = drag.live, quick = performance.now() - drag.t < 350 && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8;
      if (!wasLive) { drag = null; if (quick && e.type === 'pointerup') open(b); return; }
      el.classList.remove('lift'); host.classList.remove('dragging');
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 1100 && !FX.reduce()) {
        // رمية: يطير الكتاب ثم يسقط في المكان الأقرب لمسار الرمية
        const px = Math.max(0, Math.min(W, b.x + b.w / 2 + b.vx * .18)), py = Math.max(0, Math.min(host.clientHeight - 1, b.y + b.h / 2 + b.vy * .12));
        moveTo(b, slotAt(px, py));
        b.vx = Math.max(-2600, Math.min(2600, b.vx)); b.vy = Math.max(-2200, Math.min(1400, b.vy)); b.va = b.vx * .25;
        b.mode = 'fly';
      } else b.mode = b.y < b.ty - 6 ? 'fall' : 'spring';
      drag = null; layout(); persistOrder(); wake();
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', e => { if (drag && drag.b === b) { clearTimeout(drag.hold); el.classList.remove('lift'); host.classList.remove('dragging'); b.mode = 'fall'; drag = null; layout(); wake(); } });
    el.addEventListener('click', e => { e.preventDefault(); if (e.detail === 0) open(b); }); // تفعيل بالكيبورد
    el.addEventListener('keydown', e => {
      const dir = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
      if (dir && (e.shiftKey || e.altKey)) {
        e.preventDefault(); e.stopPropagation();
        const i = order.indexOf(b.id); if (moveTo(b, i + (dir > 0 ? 2 : -1))) { knock(b, 700); persistOrder(); wake(); toast(`نُقل «${base(b.it.name)}» إلى المكان ${order.indexOf(b.id) + 1}`); }
        el.focus();
      } else if (dir) {
        e.preventDefault(); e.stopPropagation();
        const j = order.indexOf(b.id) + dir, nb = B.get(order[j]); if (nb) nb.el.focus();
      }
    });
  }
  function lift() {
    if (!drag) return; drag.live = true; host.classList.add('dragging'); drag.b.el.classList.add('lift'); drag.b.mode = 'drag';
    if (navigator.vibrate && drag.touch) try { navigator.vibrate(8); } catch {}
    wake();
  }
  function open(b) {
    if (opts.onOpen) opts.onOpen(b.it, b.el);
  }
  /* منع تمرير الصفحة أثناء حمل كتاب باللمس */
  document.addEventListener('touchmove', e => { if (drag && drag.live) e.preventDefault(); }, { passive: false });

  return { mount };
})();
