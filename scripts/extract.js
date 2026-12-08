// Read a site's design system from its live computed styles.
//   node scripts/extract.js [slug ...]      (default: every site in sites.json)
// Writes out/<slug>/style.json plus a few captures (desk-0..2.png, phone-0.png) for the analysis.
// Captures stay in out/ (git-ignored): the kits ship only tokens and words, never screenshots.
// Set STYLES_CHANNEL=msedge (or chrome) to use an installed browser instead of Playwright's Chromium.
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');

const sites = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'sites.json'), 'utf8'));
const only = process.argv.slice(2);
const todo = only.length ? sites.filter(s => only.includes(s.slug)) : sites;
const NO_SCROLLBAR = 'html{scrollbar-width:none} ::-webkit-scrollbar{display:none}';

async function open(page, url) {
  await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(e => console.log('  goto:', e.message.slice(0, 70)));
  await page.waitForTimeout(3000);
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); // sites that redirect after load
  await page.addStyleTag({ content: NO_SCROLLBAR }).catch(() => {});
}

// Runs in the page. Everything is measured, nothing is guessed.
function read() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const hex = c => {
    if (!c || c === 'transparent') return null;
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = cx.getImageData(0, 0, 1, 1).data;
    return a < 200 ? null : '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  };
  const inc = (m, k, w = 1) => { if (k == null || k === '') return; m.set(k, (m.get(k) || 0) + w); };
  const top = (m, n = 12) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);
  const family = f => f.split(',')[0].replace(/["']/g, '').trim();
  const visible = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; };
  const ownText = e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);

  const textColors = new Map(), bgs = new Map(), borders = new Map(), radii = new Map(), shadows = new Map();
  const durations = new Map(), easings = new Map(), gaps = new Map(), pads = new Map(), widths = new Map(), fonts = new Map();
  const gradients = new Set(); let grids = 0, flexes = 0, blurs = 0;
  const all = [...document.querySelectorAll('body *')].filter(visible);
  for (const e of all) {
    const cs = getComputedStyle(e), r = e.getBoundingClientRect(), area = r.width * r.height;
    if (ownText(e)) { inc(textColors, hex(cs.color), 1); inc(fonts, family(cs.fontFamily), 1); }
    inc(bgs, hex(cs.backgroundColor), area);
    if (cs.backgroundImage.includes('gradient')) gradients.add(cs.backgroundImage.slice(0, 160));
    if (parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none') inc(borders, `${cs.borderTopWidth} ${hex(cs.borderTopColor) || cs.borderTopColor}`);
    if (cs.borderTopLeftRadius !== '0px' && area > 400) inc(radii, cs.borderTopLeftRadius);
    if (cs.boxShadow !== 'none') inc(shadows, cs.boxShadow.slice(0, 120));
    if (cs.transitionDuration && cs.transitionDuration !== '0s') { inc(durations, cs.transitionDuration.split(',')[0]); inc(easings, (cs.transitionTimingFunction.match(/^(cubic-bezier\([^)]*\)|steps\([^)]*\)|[a-z-]+)/) || [''])[0]); }
    if (cs.display.includes('grid')) grids++; if (cs.display.includes('flex')) flexes++;
    if (cs.gap && cs.gap !== 'normal' && cs.gap !== '0px') inc(gaps, cs.gap);
    if (cs.backdropFilter && cs.backdropFilter !== 'none') blurs++;
    if (r.width > 600 && cs.maxWidth !== 'none' && cs.maxWidth.endsWith('px')) inc(widths, cs.maxWidth);
    const pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom);
    if (r.width > window.innerWidth * 0.8 && pt + pb >= 48) inc(pads, `${Math.round(pt)}/${Math.round(pb)}`);
  }
  // type: one sample per role, the first visible element that has text
  const role = sel => {
    const e = [...document.querySelectorAll(sel)].find(x => visible(x) && x.innerText && x.innerText.trim().length > 1);
    if (!e) return null; const cs = getComputedStyle(e);
    return { sample: e.innerText.trim().replace(/\s+/g, ' ').slice(0, 60), family: family(cs.fontFamily), size: cs.fontSize, weight: cs.fontWeight,
      lineHeight: cs.lineHeight, letterSpacing: cs.letterSpacing, transform: cs.textTransform, style: cs.fontStyle, color: hex(cs.color) };
  };
  const type = { h1: role('h1'), h2: role('h2'), h3: role('h3'), body: role('main p, section p, p'), link: role('nav a, header a'),
    button: role('button, a[class*="btn" i], a[class*="button" i]'), small: role('small, figcaption, [class*="caption" i], [class*="label" i]'), code: role('code, pre, kbd') };
  // every font size used for text, with how often
  const sizes = new Map();
  for (const e of all) if (ownText(e)) inc(sizes, getComputedStyle(e).fontSize);
  const libs = { gsap: !!window.gsap, lenis: !!(window.lenis || document.documentElement.classList.contains('lenis')), three: !!window.THREE || !!document.querySelector('canvas'),
    framer: !!document.querySelector('[data-framer-name]'), tailwind: !![...document.querySelectorAll('[class]')].slice(0, 400).find(e => /\b(px|py|mt|mb|flex|grid|text)-\S+/.test(e.className)) };
  const meta = n => document.querySelector(`meta[name="${n}"],meta[property="${n}"]`)?.content || '';
  return {
    title: document.title, lang: document.documentElement.lang, themeColor: meta('theme-color'),
    bodyBg: hex(getComputedStyle(document.body).backgroundColor) || hex(getComputedStyle(document.documentElement).backgroundColor),
    loadedFonts: [...new Set([...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/["']/g, '')))],
    fonts: top(fonts, 6), type, fontSizes: top(sizes, 14),
    textColors: top(textColors), backgrounds: top(bgs).map(([h, a]) => [h, Math.round(a)]), gradients: [...gradients].slice(0, 6),
    borders: top(borders, 6), radii: top(radii, 8), shadows: top(shadows, 5), blurs,
    motion: { durations: top(durations, 6), easings: top(easings, 5), libs },
    layout: { grids, flexes, gaps: top(gaps, 8), sectionPadding: top(pads, 6), maxWidths: top(widths, 5), viewport: [innerWidth, innerHeight] },
  };
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.STYLES_CHANNEL || undefined, headless: true });
  try {
    for (const s of todo) {
      console.log('==', s.slug);
      try {
      const dir = path.join(__dirname, '..', 'out', s.slug); fs.mkdirSync(dir, { recursive: true });
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage(); await open(page, s.url);
      const desktop = await page.evaluate(read);
      for (let i = 0; i < 3; i++) { await page.screenshot({ path: path.join(dir, `desk-${i}.png`), timeout: 15000 }).catch(() => console.log('  shot skipped')); await page.evaluate(() => window.scrollBy(0, 900)); await page.waitForTimeout(1500); }
      await ctx.close();
      const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const mp = await mctx.newPage(); await open(mp, s.url);
      const mobile = await mp.evaluate(() => {
        const g = sel => { const e = document.querySelector(sel); if (!e) return null; const cs = getComputedStyle(e); return { size: cs.fontSize, lineHeight: cs.lineHeight }; };
        return { h1: g('h1'), h2: g('h2'), body: g('p') };
      });
      await mp.screenshot({ path: path.join(dir, 'phone-0.png'), timeout: 15000 }).catch(() => console.log('  shot skipped'));
      await mctx.close();
      fs.writeFileSync(path.join(dir, 'style.json'), JSON.stringify({ site: s.url, desktop, mobile }, null, 1));
      console.log('  fonts', desktop.fonts.map(f => f[0]).join(', '), '| bg', desktop.bodyBg);
      } catch (e) { console.log('  FAILED', e.message.split(/\n/)[0]); }
    }
  } finally { await browser.close(); }
})();
