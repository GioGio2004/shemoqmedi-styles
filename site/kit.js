// Kit page: reveals with the kit's own easing, copy buttons, the live type tester, motion that plays only in view.
(() => {
  const toast = t => { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 1800); };
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-copy]'); if (!c) return;
    const v = c.getAttribute('data-copy'), done = () => toast(c.getAttribute('data-done') || 'Copied');
    const write = t => navigator.clipboard.writeText(t).then(done, () => toast('Copy failed, use Download'));
    if (v.charAt(0) === '/') fetch(v).then(r => r.text()).then(write); else write(v);
  });

  // reveal on scroll, staggered inside each section
  const io = new IntersectionObserver(es => es.forEach(en => {
    if (!en.isIntersecting) return; const el = en.target; io.unobserve(el);
    const sibs = [...el.parentElement.querySelectorAll(':scope > [data-r]')]; const i = Math.max(0, sibs.indexOf(el));
    el.style.transitionDelay = Math.min(i * 70, 420) + 'ms'; el.classList.add('in');
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('[data-r]').forEach(el => io.observe(el));

  // motion tracks run only while visible
  const mo = new IntersectionObserver(es => es.forEach(en => en.target.classList.toggle('run', en.isIntersecting)));
  document.querySelectorAll('.mrows').forEach(el => mo.observe(el));

  // type tester: your words in every style
  const input = document.getElementById('tester');
  if (input) input.addEventListener('input', () => {
    const v = input.value.trim();
    document.querySelectorAll('[data-sample]').forEach(el => { el.textContent = v || el.getAttribute('data-use'); });
  });
})();
