/* Feedback layer: click the comment button, click anywhere, leave a note.
   Comments are stored in a Google Sheet through an Apps Script web app (see apps-script/Code.gs).
   Endpoint is set in assets/config.js as window.COMMENTS_ENDPOINT. */
(function () {
  const EP = window.COMMENTS_ENDPOINT || '';
  const LS_NAME = 'fb_name';
  let all = [], mode = false, listOpen = false;

  const css = `
  #fb-btn{position:fixed;right:22px;bottom:22px;z-index:9000;display:flex;align-items:center;gap:8px;height:46px;padding:0 18px 0 14px;border:0;border-radius:23px;background:#1a1a1a;color:#f8f8f1;font:600 13.5px "DM Sans",system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.22);cursor:pointer}
  #fb-btn svg{width:20px;height:20px}
  #fb-btn.on{background:#2f9463}
  #fb-list-btn{position:fixed;right:22px;bottom:78px;z-index:9000;height:34px;padding:0 13px;border:1px solid #e1e1d7;border-radius:17px;background:#fff;color:#1a1a1a;font:600 12px "DM Sans",system-ui,sans-serif;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.08)}
  body.fb-mode, body.fb-mode *{cursor:crosshair!important}
  #fb-hint{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:9001;padding:9px 16px;border-radius:20px;background:#1a1a1a;color:#fff;font:600 12.5px "DM Sans",system-ui,sans-serif;display:none}
  body.fb-mode #fb-hint{display:block}
  .fb-pin{position:absolute;z-index:8999;width:28px;height:28px;margin:-28px 0 0 0;border-radius:14px 14px 14px 2px;background:#dd9a3a;color:#fff;border:2px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,.25);font:700 12px/24px "DM Sans",system-ui,sans-serif;text-align:center;cursor:pointer}
  .fb-pin.new{background:#2f9463}
  .fb-pop{position:absolute;z-index:9002;width:290px;padding:14px;background:#fff;border:1px solid #e1e1d7;border-radius:8px;box-shadow:0 14px 40px rgba(20,20,15,.16);font:13px "DM Sans",system-ui,sans-serif;color:#1a1a1a;cursor:auto}
  .fb-pop *{cursor:auto!important}
  .fb-pop input,.fb-pop textarea{width:100%;box-sizing:border-box;margin:0 0 8px;padding:8px 9px;border:1px solid #d2d2c7;border-radius:4px;font:13px "DM Sans",system-ui,sans-serif}
  .fb-pop textarea{height:84px;resize:vertical}
  .fb-pop .row2{display:flex;gap:8px;justify-content:flex-end}
  .fb-pop button{height:32px;padding:0 14px;border-radius:4px;border:1px solid #d2d2c7;background:#fff;font:600 12.5px "DM Sans",system-ui,sans-serif;cursor:pointer!important}
  .fb-pop button.p{background:#1a1a1a;color:#fff;border-color:#1a1a1a}
  .fb-pop .meta{color:#5f5f57;font-size:11.5px;margin-bottom:6px}
  .fb-pop .txt{white-space:pre-wrap;line-height:1.5}
  .fb-pop .err{color:#b43d3d;font-size:12px;margin-bottom:6px}
  #fb-panel{position:fixed;top:0;right:0;bottom:0;width:340px;z-index:9003;background:#fff;border-left:1px solid #e1e1d7;box-shadow:-10px 0 30px rgba(0,0,0,.08);font:13px "DM Sans",system-ui,sans-serif;display:none;flex-direction:column}
  #fb-panel.open{display:flex}
  #fb-panel header{display:flex;justify-content:space-between;align-items:center;padding:16px 18px;border-bottom:1px solid #e1e1d7;font-weight:700;font-size:14px}
  #fb-panel header button{border:0;background:none;font-size:20px;cursor:pointer}
  #fb-panel .items{overflow:auto;padding:6px 18px 18px}
  #fb-panel .it{padding:12px 0;border-bottom:1px solid #f1f1ea;cursor:pointer}
  #fb-panel .it .meta{color:#5f5f57;font-size:11.5px;margin-bottom:4px}
  #fb-panel .it .txt{white-space:pre-wrap;line-height:1.5}
  #fb-panel .empty{color:#5f5f57;padding:18px 0}
  `;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const cloud = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
  const btn = el('button', { id: 'fb-btn', title: 'Leave a comment' }, cloud + '<span>Comment</span>');
  const listBtn = el('button', { id: 'fb-list-btn' }, 'Comments (0)');
  const hint = el('div', { id: 'fb-hint' }, 'Click anywhere on the page to comment. Press Esc to cancel.');
  const panel = el('div', { id: 'fb-panel' }, '<header><span>Comments on this page</span><button aria-label="Close">×</button></header><div class="items"></div>');
  document.body.append(btn, listBtn, hint, panel);

  btn.onclick = e => { e.stopPropagation(); setMode(!mode); };
  listBtn.onclick = e => { e.stopPropagation(); listOpen = !listOpen; panel.classList.toggle('open', listOpen); renderList(); };
  panel.querySelector('header button').onclick = () => { listOpen = false; panel.classList.remove('open'); };
  addEventListener('keydown', e => { if (e.key === 'Escape') { setMode(false); closePop(); } });

  function setMode(on) { mode = on; document.body.classList.toggle('fb-mode', on); btn.classList.toggle('on', on); btn.querySelector('span').textContent = on ? 'Click to place' : 'Comment'; }

  // Capture-phase click so the dashboard's own links don't fire while placing a comment.
  document.addEventListener('click', e => {
    if (!mode) return;
    if (e.target.closest('#fb-btn,#fb-list-btn,.fb-pop,#fb-panel,.fb-pin')) return;
    e.preventDefault(); e.stopPropagation();
    setMode(false);
    const target = e.target;
    const r = target.getBoundingClientRect();
    const anchor = {
      sel: path(target),
      rx: r.width ? +((e.clientX - r.left) / r.width).toFixed(4) : 0,
      ry: r.height ? +((e.clientY - r.top) / r.height).toFixed(4) : 0,
      px: e.pageX, py: e.pageY, vw: innerWidth,
      text: (target.innerText || target.alt || '').replace(/\s+/g, ' ').trim().slice(0, 120)
    };
    openNew(anchor);
  }, true);

  function view() { return (location.hash || '#week').split('~')[0]; }
  function scope() { const s = document.getElementById('scn'); return s ? s.textContent.trim() : ''; }

  function path(node) {
    const parts = [];
    while (node && node.nodeType === 1 && node !== document.body) {
      if (node.id) { parts.unshift('#' + CSS.escape(node.id)); break; }
      let i = 1, s = node; while ((s = s.previousElementSibling)) i++;
      parts.unshift(node.tagName.toLowerCase() + ':nth-child(' + i + ')');
      node = node.parentElement;
    }
    return (node === document.body ? 'body>' : '') + parts.join('>');
  }

  function pos(a) {
    let n = null; try { n = a.sel && document.querySelector(a.sel); } catch (e) {}
    if (n && n.getClientRects().length) {
      const r = n.getBoundingClientRect();
      return { x: r.left + scrollX + r.width * a.rx, y: r.top + scrollY + r.height * a.ry };
    }
    if (a.px != null) return { x: a.px * (a.vw ? innerWidth / a.vw : 1), y: a.py };
    return null;
  }

  let pop = null;
  function closePop() { if (pop) { pop.remove(); pop = null; } document.querySelectorAll('.fb-pin.new').forEach(p => p.remove()); }
  function placePop(x, y) {
    const w = 290; let left = Math.min(x + 14, scrollX + innerWidth - w - 16); left = Math.max(left, scrollX + 8);
    pop.style.left = left + 'px'; pop.style.top = (y + 6) + 'px';
  }

  function openNew(anchor) {
    closePop();
    const p = pos(anchor) || { x: anchor.px, y: anchor.py };
    const pin = el('div', { className: 'fb-pin new' }, '+'); pin.style.left = p.x + 'px'; pin.style.top = p.y + 'px'; document.body.appendChild(pin);
    pop = el('div', { className: 'fb-pop' },
      '<input class="nm" placeholder="Your name" maxlength="60">' +
      '<textarea class="tx" placeholder="What do you think? e.g. I like this / this should be something else" maxlength="2000"></textarea>' +
      '<div class="err" hidden></div><div class="row2"><button class="c">Cancel</button><button class="p">Post comment</button></div>');
    document.body.appendChild(pop); placePop(p.x, p.y);
    const nm = pop.querySelector('.nm'), tx = pop.querySelector('.tx'), err = pop.querySelector('.err');
    nm.value = localStorage.getItem(LS_NAME) || '';
    (nm.value ? tx : nm).focus();
    pop.querySelector('.c').onclick = closePop;
    pop.querySelector('.p').onclick = async () => {
      const name = nm.value.trim(), text = tx.value.trim();
      if (!name || !text) { err.hidden = false; err.textContent = 'Please add your name and a comment.'; return; }
      localStorage.setItem(LS_NAME, name);
      const b = pop.querySelector('.p'); b.disabled = true; b.textContent = 'Posting...';
      const c = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), ts: new Date().toISOString(), name, text, view: view(), scope: scope(), anchor };
      try {
        await send(c);
        all.push(c); closePop(); renderPins(); renderList();
      } catch (e) {
        b.disabled = false; b.textContent = 'Post comment'; err.hidden = false; err.textContent = 'Could not save. Please try again.';
      }
    };
  }

  async function send(c) {
    if (!EP) throw new Error('no endpoint');
    // text/plain keeps this a "simple" request, so Apps Script needs no CORS preflight.
    const r = await fetch(EP, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(c) });
    const j = await r.json(); if (!j.ok) throw new Error(j.error || 'failed');
  }

  async function load() {
    if (!EP) return;
    try { const r = await fetch(EP + (EP.includes('?') ? '&' : '?') + 'action=list'); const j = await r.json(); if (j.ok) { all = j.comments || []; renderPins(); renderList(); } } catch (e) {}
  }

  function mine() { const v = view(), s = scope(); return all.filter(c => c.view === v && (!c.scope || c.scope === s)); }

  function renderPins() {
    document.querySelectorAll('.fb-pin:not(.new)').forEach(p => p.remove());
    const list = mine();
    list.forEach((c, i) => {
      const p = pos(c.anchor || {}); if (!p) return;
      const pin = el('div', { className: 'fb-pin', title: c.name }, String(i + 1));
      pin.style.left = p.x + 'px'; pin.style.top = p.y + 'px';
      pin.onclick = e => { e.stopPropagation(); showOne(c, p); };
      document.body.appendChild(pin);
    });
    listBtn.textContent = 'Comments (' + list.length + ')';
  }

  function showOne(c, p) {
    closePop();
    pop = el('div', { className: 'fb-pop' }, '<div class="meta"></div><div class="txt"></div><div class="row2" style="margin-top:10px"><button class="c">Close</button></div>');
    pop.querySelector('.meta').textContent = c.name + ' · ' + new Date(c.ts).toLocaleString();
    pop.querySelector('.txt').textContent = c.text;
    pop.querySelector('.c').onclick = closePop;
    document.body.appendChild(pop); placePop(p.x, p.y);
  }

  function renderList() {
    const box = panel.querySelector('.items'); const list = mine();
    if (!list.length) { box.innerHTML = '<div class="empty">No comments on this page yet. Click "Comment", then click anywhere to add one.</div>'; return; }
    box.innerHTML = '';
    list.forEach((c, i) => {
      const it = el('div', { className: 'it' }, '<div class="meta"></div><div class="txt"></div>');
      it.querySelector('.meta').textContent = (i + 1) + '. ' + c.name + ' · ' + new Date(c.ts).toLocaleString();
      it.querySelector('.txt').textContent = c.text;
      it.onclick = () => { const p = pos(c.anchor || {}); if (p) { scrollTo({ top: Math.max(p.y - 200, 0), behavior: 'smooth' }); setTimeout(() => showOne(c, pos(c.anchor)), 350); } };
      box.appendChild(it);
    });
  }

  function el(tag, props, html) { const n = document.createElement(tag); Object.assign(n, props || {}); if (html) n.innerHTML = html; return n; }

  // The dashboard re-renders on navigation and filter changes; keep pins in step.
  let t = null; const refresh = () => { clearTimeout(t); t = setTimeout(() => { renderPins(); if (listOpen) renderList(); }, 120); };
  addEventListener('hashchange', () => { closePop(); refresh(); });
  addEventListener('resize', refresh);
  const main = document.getElementById('main');
  if (main) new MutationObserver(refresh).observe(main, { childList: true, subtree: true });
  const scn = document.getElementById('scn');
  if (scn) new MutationObserver(refresh).observe(scn, { childList: true, characterData: true, subtree: true });

  load(); setInterval(load, 60000);
})();
