/* Map tweaks for the v5 mockup, loaded after the page's own script so index.html stays as built.
   1. Sites that overlap on screen merge into one numbered bubble (ring shows good / watch / act).
      Click a bubble to zoom into it. Only single "Act" sites pulse, and more gently.
   2. Zoom: trackpad pinch, Ctrl/Cmd + scroll, double-click, two-finger pinch and pan on touch,
      drag to move. A plain scroll still scrolls the page and shows a hint.
   3. The world view starts fitted to the sites instead of the whole globe. */
(function () {
  if (typeof MV === 'undefined' || typeof mapInit !== 'function') return;

  const st = document.createElement('style');
  st.textContent = `#gm{touch-action:pan-y;cursor:grab}#gm.pt{cursor:pointer}#gm.dragging{cursor:grabbing}
  .mhint{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:4;padding:10px 16px;border-radius:8px;
  background:rgba(26,26,26,.82);color:#fff;font:600 13px "DM Sans",system-ui,sans-serif;pointer-events:none;opacity:0;transition:opacity .25s;white-space:nowrap}
  .mhint.on{opacity:1}`;
  document.head.appendChild(st);

  const KMAX = 60, CLR = 22; // max zoom, cluster distance in px
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  // ---- 3. Global view fitted to where the sites are
  const target0 = mapTarget;
  mapTarget = function () {
    if (SC.t !== 'global') return target0();
    const W = MV.W, H = MV.H, xs = [], ys = [];
    DALL.forEach(d => [[-1, -1], [1, 1], [-1, 1], [1, -1]].forEach(o => {
      const p = MV.proj([d.ll[1] + o[0] * 14, d.ll[0] + o[1] * 9]); xs.push(p[0]); ys.push(p[1]);
    }));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = Math.max(1, Math.min(2.4, .94 * Math.min(W / (x1 - x0), H / (y1 - y0))));
    return [(x0 + x1) / 2, (y0 + y1) / 2, W / k];
  };

  const clampView = v => {
    const W = MV.W, H = MV.H, w = Math.min(W, Math.max(W / KMAX, v[2]));
    return [Math.max(0, Math.min(W, v[0])), Math.max(0, Math.min(H, v[1])), w];
  };
  // Zoom by factor f keeping the map point under screen point m where it is.
  const zoomAt = (m, f, from) => {
    const v = from || MV.cur, W = MV.W, H = MV.H, k0 = W / v[2];
    const k1 = Math.min(KMAX, Math.max(1, k0 * f));
    const px = (m[0] - W / 2) / k0 + v[0], py = (m[1] - H / 2) / k0 + v[1];
    return clampView([px - (m[0] - W / 2) / k1, py - (m[1] - H / 2) / k1, W / k1]);
  };
  window.mapZoom = function (f) {
    const v = MV.cur;
    mapFly(f ? clampView([v[0], v[1], v[2] / f]) : mapTarget(), 500);
  };

  function hint(cv, txt) {
    let h = cv.parentNode.querySelector('.mhint');
    if (!h) { h = document.createElement('div'); h.className = 'mhint'; cv.parentNode.appendChild(h); }
    h.textContent = txt; h.classList.add('on');
    clearTimeout(h._t); h._t = setTimeout(() => h.classList.remove('on'), 1400);
  }

  // ---- 2. Interaction: replace the page's pointer handlers after it sets them up
  const init0 = mapInit;
  mapInit = function () {
    init0();
    const cv = MV.cv; if (!cv || !document.getElementById('gm')) return;
    const tip = document.getElementById('mtip'), W = MV.W, H = MV.H;
    const pos = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };

    const hit = m => {
      const marks = MV.marks || [];
      for (let i = marks.length - 1; i >= 0; i--) {
        const q = marks[i]; if (Math.hypot(q.x - m[0], q.y - m[1]) <= q.r + (q.n > 1 ? 3 : 8)) return q.n > 1 ? { cl: q } : { d: q.d };
      }
      const k = W / MV.cur[2], ll = MV.proj.invert([(m[0] - W / 2) / k + MV.cur[0], (m[1] - H / 2) / k + MV.cur[1]]);
      if (!ll) return null;
      for (const n in MV.cf) if (d3.geoContains(MV.cf[n], ll)) return { c: n };
      return null;
    };
    const line = (a, b) => `<span>${a}<em>${b}</em></span>`;
    const showTip = (h, m) => {
      let t;
      if (h.cl) {
        const c = h.cl.cnt, ctry = [...new Set(h.cl.ds.map(d => DEPC[d.n]))];
        t = `<b>${h.cl.n} sites</b>${line('Where', ctry.length > 2 ? ctry.length + ' countries' : ctry.join(', '))}` +
          (MAPS.by === 'who' ? WHO.map((w, i) => c[i] ? line(w[0], c[i]) : '').join('')
            : (c.g ? line('Good', c.g) : '') + (c.a ? line('Watch', c.a) : '') + (c.r ? line('Act', c.r) : '') + (c.x ? line('Not on this scorecard', c.x) : '')) +
          `<small>Click to zoom in</small>`;
      } else if (h.d) {
        const d = h.d;
        t = `<b>${d.n}</b>${line('Country', DEPC[d.n])}${line(MK[MAPS.k][0], mtxt(d))}${line('Score', d.score + ' of 100')}${line('Orders, 4 weeks', fmt(d.o))}${line('Who drives', WHO[whoOf(d)][0] + ' ' + d.mix[whoOf(d)] + '%')}${line('Service line', d.line)}${line('Site', d.own ? 'Own' : 'Partner')}<small>${d.ex ? 'Example site. ' : ''}Click to open</small>`;
      } else {
        const g = cgrp(h.c);
        t = `<b>${h.c}</b>${line(MK[MAPS.k][0], mtxt(g))}${line('Score', g.score + ' of 100')}${line('Sites', g.k)}${line('Scorecard', SCD[g.card].n)}${line('Contractors', g.mix[1] + '% of drops')}<small>Click to open</small>`;
      }
      tip.innerHTML = t; tip.style.display = 'block';
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.max(6, Math.min(W - tw - 6, m[0] + 16)) + 'px';
      tip.style.top = Math.max(6, Math.min(H - th - 6, m[1] + 16)) + 'px';
    };
    const zoomToCluster = q => {
      const xs = [], ys = [];
      q.ds.forEach(d => { const p = MV.proj([d.ll[1], d.ll[0]]); xs.push(p[0]); ys.push(p[1]); });
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const k0 = W / MV.cur[2], kFit = .6 * Math.min(W / Math.max(1e-3, x1 - x0), H / Math.max(1e-3, y1 - y0));
      const k = Math.min(KMAX, Math.max(k0 * 2.2, Math.min(kFit, 30)));
      mapFly(clampView([(x0 + x1) / 2, (y0 + y1) / 2, W / k]), 650);
    };
    const click = m => {
      const h = hit(m); if (!h) return;
      tip.style.display = 'none';
      if (h.cl) return zoomToCluster(h.cl);
      const n = h.d ? h.d.n : h.c; if (SC.n === n) return;
      drill(n);
    };

    const pts = new Map(); let drag = null, pinch = null, noClick = false;
    const startPinch = () => {
      const [a, b] = [...pts.values()];
      pinch = { d0: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, m0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], v0: MV.cur.slice() };
      drag = null; noClick = true; MV.to = null; tip.style.display = 'none';
    };
    cv.onpointerdown = e => {
      const m = pos(e); pts.set(e.pointerId, m);
      try { cv.setPointerCapture(e.pointerId); } catch (x) {}
      if (pts.size === 2) return startPinch();
      if (pts.size === 1) { drag = { m, v: MV.cur.slice(), moved: 0 }; noClick = false; }
    };
    cv.onpointermove = e => {
      const m = pos(e);
      if (pts.has(e.pointerId)) pts.set(e.pointerId, m);
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const k0 = W / pinch.v0[2], k1 = Math.min(KMAX, Math.max(1, k0 * d / pinch.d0));
        const px = (pinch.m0[0] - W / 2) / k0 + pinch.v0[0], py = (pinch.m0[1] - H / 2) / k0 + pinch.v0[1];
        MV.cur = clampView([px - (mid[0] - W / 2) / k1, py - (mid[1] - H / 2) / k1, W / k1]); MV.cache = null; MV.busy = performance.now();
        return;
      }
      if (drag) {
        const k = W / MV.cur[2], dx = m[0] - drag.m[0], dy = m[1] - drag.m[1];
        if (Math.hypot(dx, dy) > 4) drag.moved = 1;
        if (drag.moved) {
          MV.to = null; MV.cur = clampView([drag.v[0] - dx / k, drag.v[1] - dy / k, drag.v[2]]); MV.cache = null; MV.busy = performance.now();
          tip.style.display = 'none'; cv.classList.add('dragging');
        }
        return;
      }
      if (e.pointerType !== 'mouse') return;
      const h = hit(m); MV.hov = h; cv.classList.toggle('pt', !!h);
      if (!h) { tip.style.display = 'none'; return; }
      showTip(h, m);
    };
    const end = (e, cancelled) => {
      const had = pts.has(e.pointerId); pts.delete(e.pointerId);
      cv.classList.remove('dragging');
      if (pinch) { if (pts.size < 2) { pinch = null; drag = null; } return; }
      const d = drag; drag = null;
      if (cancelled) { if (e.pointerType === 'touch') hint(cv, 'Use two fingers to move and zoom the map'); return; }
      if (!had || noClick || (d && d.moved)) return;
      click(pos(e));
    };
    cv.onpointerup = e => end(e, false);
    cv.onpointercancel = e => end(e, true);
    cv.onpointerleave = e => { if (e.pointerType === 'mouse' && !drag) { MV.hov = null; tip.style.display = 'none'; } };
    cv.ondblclick = e => { e.preventDefault(); const h = hit(pos(e)); if (h && !h.cl) return; MV.to = null; mapFly(zoomAt(pos(e), 2.2), 380); };
    cv.onwheel = e => {
      if (!(e.ctrlKey || e.metaKey)) { hint(cv, isMac ? 'Pinch, or hold ⌘ and scroll, to zoom' : 'Hold Ctrl and scroll to zoom'); return; }
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      MV.to = null; MV.cur = zoomAt(pos(e), Math.max(.6, Math.min(1.6, Math.exp(-dy * 0.006)))); MV.cache = null; MV.busy = performance.now(); tip.style.display = 'none';
    };
    // Safari trackpad pinch arrives as gesture events, not ctrl+wheel.
    let g0 = null;
    cv.ongesturestart = e => { e.preventDefault(); g0 = { v: MV.cur.slice(), m: pos(e) }; };
    cv.ongesturechange = e => { if (!g0) return; e.preventDefault(); MV.to = null; MV.cur = zoomAt(g0.m, e.scale, g0.v); MV.cache = null; MV.busy = performance.now(); };
    cv.ongestureend = e => { g0 = null; };
  };

  // ---- 1. Calmer dots: merge overlapping sites into numbered bubbles
  mapFrame = function () {
    const now = performance.now();
    if (!MV.cv || !document.body.contains(MV.cv)) { MV.raf = 0; return; }
    MV.raf = requestAnimationFrame(mapFrame);
    const ctx = MV.ctx, W = MV.W, H = MV.H, dpr = MV.dpr;
    let moving = false;
    if (MV.to) {
      const t = Math.min(1, (now - MV.t0) / MV.ms);
      MV.cur = MV.ip(d3.easeCubicInOut(t));
      if (t >= 1) { MV.cur = MV.to.slice(); MV.to = null; } else moving = true;
    }
    // While dragging, pinching or wheel-zooming, draw the light outlines; the detailed ones once it stops.
    const busy = now - (MV.busy || 0) < 160;
    if (moving) mapBase(ctx, false);
    else {
      if (!MV.cache || (!MV.cache._fine && !busy)) {
        const oc = document.createElement('canvas'); oc.width = W * dpr; oc.height = H * dpr;
        mapBase(oc.getContext('2d'), !busy); oc._fine = !busy; MV.cache = oc;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(MV.cache, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const k = W / MV.cur[2], hov = MV.hov && MV.hov.c || (CTRY[MV.hi] ? MV.hi : null);
    if (hov && MV.cf[hov]) {
      const tx = W / 2 - MV.cur[0] * k, ty = H / 2 - MV.cur[1] * k;
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx, dpr * ty);
      ctx.beginPath(); d3.geoPath(MV.proj, ctx)(moving ? MV.lo.find(x => CID[+x.id] == hov) : MV.cf[hov]);
      ctx.lineWidth = 1.8 / k; ctx.strokeStyle = '#1a1a1a'; ctx.stroke(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const inS = {}; D.forEach(d => inS[d.n] = 1);
    const intro = (now - MV.intro) / 1000, labels = [], who = MAPS.by === 'who';
    const vis = d => { const s = MV.scr(d); return s[0] >= -30 && s[0] <= W + 30 && s[1] >= -30 && s[1] <= H + 30 ? s : null; };
    const alphaOf = d => { const delay = .25 + ((d.ll[1] + 130) / 250) * .9, a = Math.max(0, Math.min(1, (intro - delay) / .45)); return a; };
    const radius = d => (3 + Math.sqrt(d.o) / 26) * Math.min(1.45, .66 + k / 14);

    // Sites outside the current scope: small grey, never merged.
    DALL.forEach(d => {
      if (inS[d.n]) return; const s = vis(d); if (!s) return; const a = alphaOf(d); if (a <= 0) return;
      const r = Math.max(.1, radius(d) * .62 * (a < 1 ? d3.easeBackOut(a) : 1));
      ctx.globalAlpha = .5; ctx.beginPath();
      if (d.own) ctx.arc(s[0], s[1], r, 0, 6.2832); else ctx.rect(s[0] - r * .9, s[1] - r * .9, r * 1.8, r * 1.8);
      ctx.fillStyle = '#b5b5aa'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.globalAlpha = 1;
    });

    // Greedy merge of in-scope sites, biggest first, by screen distance.
    const items = D.map(d => ({ d, s: vis(d) })).filter(x => x.s).sort((a, b) => b.d.o - a.d.o), groups = [];
    items.forEach(x => {
      const g = groups.find(g => Math.hypot(g.x - x.s[0], g.y - x.s[1]) < CLR);
      if (g) { g.ds.push(x.d); g.pts.push(x.s); g.x = g.pts.reduce((a, p) => a + p[0], 0) / g.pts.length; g.y = g.pts.reduce((a, p) => a + p[1], 0) / g.pts.length; }
      else groups.push({ ds: [x.d], pts: [x.s], x: x.s[0], y: x.s[1] });
    });
    // Keep merging until no two bubbles touch.
    const bR = n => n === 1 ? 7 : 9.5 + Math.sqrt(n) * 2.6;
    for (let again = true; again;) {
      again = false;
      outer: for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
        const A = groups[i], B = groups[j];
        if (Math.hypot(A.x - B.x, A.y - B.y) < bR(A.ds.length) + bR(B.ds.length) + 3) {
          A.ds.push(...B.ds); A.pts.push(...B.pts);
          A.x = A.pts.reduce((a, p) => a + p[0], 0) / A.pts.length; A.y = A.pts.reduce((a, p) => a + p[1], 0) / A.pts.length;
          groups.splice(j, 1); again = true; break outer;
        }
      }
    }

    const marks = [];
    groups.forEach((g, i) => {
      const a = Math.max(...g.ds.map(alphaOf)); if (a <= 0) return;
      const pop = a < 1 ? d3.easeBackOut(a) : 1;
      if (g.ds.length === 1) {
        const d = g.ds[0], s = [g.x, g.y], c = who ? WHO[whoOf(d)][1] : MV.col[mcol(d)], rc = who ? 'x' : mcol(d);
        let r = Math.max(.1, radius(d) * pop);
        const hl = MV.hi == d.n || (MV.hov && MV.hov.d == d) || (CTRY[MV.hi] && DEPC[d.n] == MV.hi); if (hl) r *= 1.35;
        if (rc === 'r' && a >= 1) { // one gentle pulse, only for "Act"
          const per = 2600, ph = ((now + i * 311) % per) / per;
          ctx.beginPath(); ctx.arc(s[0], s[1], r + ph * 10, 0, 6.2832); ctx.strokeStyle = c; ctx.globalAlpha = (1 - ph) * .35; ctx.lineWidth = 1.3; ctx.stroke(); ctx.globalAlpha = 1;
        }
        ctx.beginPath();
        if (d.own) ctx.arc(s[0], s[1], r, 0, 6.2832); else ctx.rect(s[0] - r * .9, s[1] - r * .9, r * 1.8, r * 1.8);
        ctx.fillStyle = c; ctx.fill(); ctx.lineWidth = hl ? 2.2 : 1.4; ctx.strokeStyle = hl ? '#1a1a1a' : '#fff'; ctx.stroke();
        marks.push({ x: s[0], y: s[1], r, n: 1, d });
        if (!moving && (D.length <= 12 || hl)) labels.push([s[0] + r + 5, s[1] + 4, d.n, hl]);
        return;
      }
      // Bubble: white disc, count in the middle, ring split by status.
      const n = g.ds.length, r = Math.max(.1, (9.5 + Math.sqrt(n) * 2.6) * pop), cnt = {};
      const keyOf = d => who ? whoOf(d) : mcol(d);
      g.ds.forEach(d => { const q = keyOf(d); cnt[q] = (cnt[q] || 0) + 1; });
      const order = who ? [0, 1, 2] : ['g', 'a', 'r', 'x'], colOf = q => who ? WHO[q][1] : MV.col[q];
      const hl = MV.hov && MV.hov.cl && Math.hypot(MV.hov.cl.x - g.x, MV.hov.cl.y - g.y) < 1;
      ctx.beginPath(); ctx.arc(g.x, g.y, r + 1.5, 0, 6.2832); ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 6; ctx.fill(); ctx.shadowBlur = 0;
      let ang = -Math.PI / 2;
      order.forEach(q => {
        if (!cnt[q]) return; const sweep = cnt[q] / n * Math.PI * 2;
        ctx.beginPath(); ctx.arc(g.x, g.y, Math.max(.1, r - 1.6), ang, ang + sweep); ctx.strokeStyle = colOf(q); ctx.lineWidth = 3.4; ctx.stroke(); ang += sweep;
      });
      if (hl) { ctx.beginPath(); ctx.arc(g.x, g.y, r + 2.5, 0, 6.2832); ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 1.6; ctx.stroke(); }
      ctx.fillStyle = '#1a1a1a'; ctx.font = '700 ' + (n > 9 ? 11.5 : 12) + 'px "DM Sans",system-ui,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), g.x, g.y + .5); ctx.textAlign = 'left';
      marks.push({ x: g.x, y: g.y, r, n, ds: g.ds, cnt });
    });
    MV.marks = marks;
    if (MV.hov && MV.hov.cl) { const m = marks.find(q => q.n > 1 && Math.hypot(q.x - MV.hov.cl.x, q.y - MV.hov.cl.y) < 1); if (!m) MV.hov = null; }

    ctx.font = '600 11.5px "DM Sans",system-ui,sans-serif'; ctx.textBaseline = 'alphabetic';
    if (!moving && (SC.t === 'global' || SC.t === 'continent')) {
      const seen = [];
      (SC.t === 'global' ? CONTS.map(t => [t, DALL.filter(d => CTRY[DEPC[d.n]].cont == t), tgrp(t)]) : U().map(g => [g.n, D.filter(d => DEPC[d.n] == g.n), g])).forEach(([n, ds, g]) => {
        const names = new Set(ds.map(d => d.n)), mk = marks.filter(q => (q.ds || [q.d]).some(d => names.has(d.n)));
        if (!mk.length) return;
        const x = mk.reduce((a, q) => a + q.x, 0) / mk.length, y = Math.min(...mk.map(q => q.y - q.r)) - 10;
        if (seen.some(q => Math.abs(q[0] - x) < 70 && Math.abs(q[1] - y) < 18)) return;
        seen.push([x, y]); labels.push([x, y, n + '  ' + (mval(g) == null ? '' : MK[MAPS.k][2](mval(g), g)), 1, 1]);
      });
    }
    labels.forEach(([x, y, t, b, mid]) => {
      const w = ctx.measureText(t).width + 12; if (mid) x -= w / 2; x = Math.max(4, Math.min(W - w - 4, x));
      ctx.fillStyle = b ? 'rgba(26,26,26,.92)' : 'rgba(255,255,255,.92)';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y - 13, w, 19, 5) : ctx.rect(x, y - 13, w, 19); ctx.fill();
      if (!b) { ctx.strokeStyle = '#d2d2c7'; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.fillStyle = b ? '#fff' : '#1a1a1a'; ctx.fillText(t, x + 6, y + 1);
    });
  };

  // The page already drew once before this script ran: restart with the new pieces.
  if (location.hash.split('~')[0] === '#map' && document.getElementById('gm')) { mapStop(); MV.cur = null; mapInit(); }
})();
