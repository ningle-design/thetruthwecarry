/* The Truth We Carry: citations.
   1. Source popovers. Any element <button class="cite" data-cite="id@where;id@where">Source</button>
      opens a small card with each reference from window.REFS. "where" is the page or thesis section.
      Hover (mouse), tap (touch), or focus + Enter (keyboard). Escape or a tap outside closes it.
   2. The References & Research panel. Any element with [data-refs-open] opens it; data-refs-open="id"
      opens it at that entry and highlights it. The scroll position of the page is restored on close.
   Static: no build step, no network requests. */
(function () {
  'use strict';
  const DB = window.REFS; if (!DB) return;
  /* Editorial notes ("Note for review") are shown in the panel while the references are checked.
     Set to false before publishing. */
  const SHOW_REVIEW_NOTES = false;   // editorial notes hidden at the author's request

  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const linkify = h => h.replace(/(https?:\/\/[^\s<]+[^\s<.,;)])/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
  const parse = v => (v || '').split(';').map(x => x.trim()).filter(Boolean).map(x => { const [id, ...w] = x.split('@'); return { id: id.trim(), where: w.join('@').trim() }; });
  const fmtDate = d => { if (!d || !/^\d{4}-\d{2}(-\d{2})?$/.test(d)) return d || ''; const [y, m, dd] = d.split('-'); const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+m - 1]; return (dd ? +dd + ' ' : '') + M + ' ' + y; };

  /* ---------------- 1. popover ---------------- */
  const pop = document.createElement('div');
  pop.id = 'citePop'; pop.className = 'cpop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Sources'); pop.hidden = true;
  document.body.appendChild(pop);
  let cur = null, closeT = 0, openT = 0, lastPointer = 'mouse';

  function card(c) {
    const r = DB.byId[c.id];
    if (!r) return `<div class="cpop__ref"><p class="cpop__title">Reference “${esc(c.id)}” is missing from the database.</p></div>`;
    const date = r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? fmtDate(r.date) : r.year;
    return `<div class="cpop__ref">
      <p class="cpop__by">${r.author} <span class="cpop__yr">(${esc(date)})</span></p>
      <p class="cpop__title">${r.title}</p>
      ${r.container ? `<p class="cpop__in">${r.container}</p>` : ''}
      ${r.pages && r.showPages ? `<p class="cpop__in">${esc(r.pages)}</p>` : ''}
      ${r.role ? `<p class="cpop__role">${r.role}</p>` : ''}
      ${r.url ? `<p class="cpop__links"><a href="${esc(r.url)}" target="_blank" rel="noopener">View original source&nbsp;↗</a></p>` : ''}
    </div>`;
  }
  function place() {
    if (!cur) return;
    const b = cur.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, m = 12;
    if (b.bottom < 0 || b.top > vh || b.right < 0 || b.left > vw) { close(false); return; }
    const w = pop.offsetWidth, h = pop.offsetHeight;
    let x = Math.min(Math.max(m, b.left - 4), vw - w - m), y = b.bottom + 8;
    if (y + h > vh - m && b.top - 8 - h >= m) y = b.top - 8 - h;
    y = Math.min(Math.max(m, y), Math.max(m, vh - h - m));
    pop.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  }
  function open(btn, focusIn) {
    clearTimeout(closeT);
    if (cur === btn && !pop.hidden) { if (focusIn) ($('a,button', pop) || pop).focus(); return; }
    if (cur) cur.setAttribute('aria-expanded', 'false');
    cur = btn;
    const cs = parse(btn.dataset.cite);
    pop.setAttribute('aria-label', cs.length > 1 ? 'Sources' : 'Source');
    const about = btn.dataset.citeAbout && document.getElementById(btn.dataset.citeAbout);
    pop.classList.toggle('cpop--wide', !!about);
    pop.innerHTML = (about ? about.innerHTML : '') + cs.map(card).join('<hr class="cpop__hr">');
    pop.hidden = false; pop.classList.remove('on');
    btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-controls', 'citePop');
    place();
    requestAnimationFrame(() => pop.classList.add('on'));
    if (focusIn) ($('a,button', pop) || pop).focus({ preventScroll: true });
  }
  function close(refocus) {
    clearTimeout(closeT); clearTimeout(openT);
    if (!cur) return;
    const b = cur; cur = null;
    b.setAttribute('aria-expanded', 'false');
    pop.classList.remove('on'); pop.hidden = true;
    if (refocus) b.focus({ preventScroll: true });
  }
  const later = () => { clearTimeout(closeT); closeT = setTimeout(() => { if (!pop.contains(document.activeElement)) close(false); }, 260); };

  document.addEventListener('pointerover', e => {
    lastPointer = e.pointerType || 'mouse';
    if (lastPointer !== 'mouse') return;
    const b = e.target.closest('.cite[data-cite]');
    if (b) { clearTimeout(closeT); clearTimeout(openT); openT = setTimeout(() => open(b, false), cur ? 0 : 90); }
    else if (pop.contains(e.target)) clearTimeout(closeT);
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType !== 'mouse' || !cur) { if (e.pointerType === 'mouse') clearTimeout(openT); return; }
    const to = e.relatedTarget;
    if ((e.target.closest('.cite[data-cite]') || pop.contains(e.target)) && !(to && (to === cur || cur.contains(to) || pop.contains(to)))) later();
    if (e.target.closest('.cite[data-cite]') && !cur) clearTimeout(openT);
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('.cite[data-cite]');
    if (b) {
      e.preventDefault();
      const kb = e.detail === 0;                      // Enter or Space on a focused button
      if (cur === b && !pop.hidden && !kb && lastPointer !== 'mouse') close(false);
      else open(b, kb);
      return;
    }
    if (cur && !pop.contains(e.target)) close(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && cur && !panel.classList.contains('open')) { e.stopPropagation(); close(true); }
  }, true);
  pop.addEventListener('focusout', e => { if (cur && !pop.contains(e.relatedTarget) && e.relatedTarget !== cur) close(false); });
  let rafP = 0;
  const follow = () => { if (cur && !rafP) rafP = requestAnimationFrame(() => { rafP = 0; place(); }); };
  addEventListener('scroll', follow, { passive: true }); addEventListener('resize', follow);

  /* ---------------- 2. References & Research panel ---------------- */
  const SECTIONS = [
    ['academic', '02', 'Academic References', ''],
    ['primary', '03', 'Documentary &amp; Primary Materials', '']
    // sections 04 (historical records) and 05 (since 2023) were removed from the panel; their Source popovers on the page still work
  ];
  const sortKey = r => r.apa.replace(/<[^>]+>/g, '').replace(/^(The|A|An) /, '').toLowerCase();
  function entry(r) {
    const meta = [];
    if (r.cat === 'beyond' && r.date) meta.push('Published ' + esc(fmtDate(r.date)));
    if (r.refers) meta.push(esc(r.refers.charAt(0).toUpperCase() + r.refers.slice(1)));
    if (r.url && r.apa.indexOf(r.url) < 0) meta.push(`<a href="${esc(r.url)}" target="_blank" rel="noopener">View original source&nbsp;↗</a>`);
    return `<li class="rp__ref" id="ref-${esc(r.id)}" tabindex="-1">
      <p class="rp__apa">${linkify(r.apa)}</p>
      ${meta.length ? `<p class="rp__meta">${meta.join('<span aria-hidden="true"> · </span>')}</p>` : ''}
      ${SHOW_REVIEW_NOTES && r.status === 'review' && r.note ? `<p class="rp__note"><b>Note for review.</b> ${esc(r.note)}</p>` : ''}
    </li>`;
  }
  const w = DB.byId.wang2023;
  const panel = document.createElement('div');
  panel.id = 'refPanel'; panel.className = 'rp'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-modal', 'true'); panel.setAttribute('aria-labelledby', 'rpTitle');
  panel.innerHTML = `<div class="rp__scroll" tabindex="-1">
    <div class="rp__in">
      <header class="rp__head"><p class="rp__kick">Academic transparency</p><h2 id="rpTitle">Research &amp; References</h2>
        <button type="button" class="rp__close" aria-label="Close References and Research"><span aria-hidden="true">×</span> Close</button></header>
      <section class="rp__sec" aria-labelledby="rp01"><h3 id="rp01"><span>01</span> About the Research</h3>
        <dl class="rp__about">
          <dt>Title</dt><dd><i>${w.title}</i></dd>
          <dt>Author</dt><dd>Jenny Wang</dd>
          <dt>Year</dt><dd>2023</dd>
          <dt>Programme</dt><dd>Master’s thesis in Communication for Development (One-year Master, 15 credits), supervised by Josepha Wessels</dd>
          <dt>Institution</dt><dd>Malmö University</dd>
          <dt>Full text</dt><dd><a href="${w.url}" target="_blank" rel="noopener">Read the thesis in DiVA&nbsp;↗</a></dd>
        </dl>
        ${SHOW_REVIEW_NOTES && w.note ? `<p class="rp__note"><b>Note for review.</b> ${esc(w.note)}</p>` : ''}
        <h4>Research questions</h4>
        <ol class="rp__rq"><li>How can documentary film as a medium contribute to the work of transitional justice for women and girls abused by the Japanese Imperial Army between the years 1930–1945?</li>
          <li>How do the protagonists of the documentary film <i>The Apology</i> and its director understand and define justice?</li></ol>
        <h4>Approach</h4>
        <p>The research connects theories of cultural trauma and transitional justice. It combines a thematic narrative analysis of everything said in <i>The Apology</i> with a semi-structured interview with its director, Tiffany Hsiung, on 31 March 2023. It uses testimony already given in the film, rather than interviewing survivors, to avoid the risk of re-traumatising them. The analysis covers what is spoken in the film, not its images, and one interview.</p>
      </section>
      ${SECTIONS.map(([cat, n, h, intro]) => `<section class="rp__sec" aria-labelledby="rp${n}"><h3 id="rp${n}"><span>${n}</span> ${h}</h3>${intro ? `<p class="rp__intro">${intro}</p>` : ''}
        <ol class="rp__list">${DB.list.filter(r => r.cat === cat).sort((a, b) => cat === 'academic' ? sortKey(a).localeCompare(sortKey(b)) : 0).map(entry).join('')}</ol></section>`).join('')}
      <p class="rp__closing">This project is grounded in academic research, historical documentation and survivors’ testimonies. It remains committed to the responsible representation of their experiences, the preservation of historical truth, and the continued pursuit of justice.</p>
    </div></div>`;
  document.body.appendChild(panel);
  const scroller = $('.rp__scroll', panel);
  let savedY = 0, opener = null, hlT = 0;

  function openPanel(id, from) {
    close(false);
    opener = from || document.activeElement;
    if (!panel.classList.contains('open')) {
      savedY = scrollY;
      document.documentElement.classList.add('rp-lock');
      panel.hidden = false;
      requestAnimationFrame(() => panel.classList.add('open'));
    }
    const target = id && $('#ref-' + CSS.escape(id), panel);
    if (target) {
      $$('.rp__ref.hl', panel).forEach(x => x.classList.remove('hl'));
      requestAnimationFrame(() => {
        scroller.scrollTop += target.getBoundingClientRect().top - innerHeight * 0.3;
        target.classList.add('hl'); target.focus({ preventScroll: true });
        clearTimeout(hlT); hlT = setTimeout(() => target.classList.remove('hl'), 3200);
      });
    } else { scroller.scrollTop = 0; requestAnimationFrame(() => $('.rp__close', panel).focus({ preventScroll: true })); }
  }
  function closePanel() {
    if (!panel.classList.contains('open')) return;
    panel.classList.remove('open');
    document.documentElement.classList.remove('rp-lock');
    scrollTo(0, savedY);
    setTimeout(() => { if (!panel.classList.contains('open')) panel.hidden = true; }, reduce ? 0 : 220);
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    scrollTo(0, savedY);
  }
  $('.rp__close', panel).addEventListener('click', closePanel);
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-refs-open]');
    if (!t) return;
    e.preventDefault();
    openPanel(t.dataset.refsOpen || '', pop.contains(t) ? cur || t : t);
  });
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closePanel(); return; }
    if (e.key !== 'Tab') return;
    const f = $$('a[href],button,[tabindex="0"]', panel).filter(x => x.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement) || document.activeElement === scroller)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  window.Cite = { open, close, openPanel, closePanel };
})();
