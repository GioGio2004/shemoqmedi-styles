// Share pictures and icons, rendered locally with Playwright and committed to site/public/.
// Every kit gets a 1200x630 card in its own colours and type; the home page gets a wall of them.
//   STYLES_CHANNEL=msedge node scripts/og.js            (all)
//   STYLES_CHANNEL=msedge node scripts/og.js tiquo home  (some)
const fs = require('fs'); const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'site', 'public');
const CDN = 'https://cdn.jsdelivr.net/npm/';
const UI = ['@fontsource-variable/archivo@5/wdth.css', '@fontsource-variable/inter@5/index.css'];
const sites = JSON.parse(fs.readFileSync(path.join(ROOT, 'sites.json'), 'utf8'));
const kits = sites.filter(s => fs.existsSync(path.join(ROOT, 'kits', s.slug, 'kit.json')))
  .map(s => ({ site: s, kit: JSON.parse(fs.readFileSync(path.join(ROOT, 'kits', s.slug, 'kit.json'), 'utf8')) }));
const only = process.argv.slice(2);

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const color = (k, t) => (k.colors.find(c => c.token === t) || {}).hex;
const fontOf = (k, t) => k.fonts[t.font] || k.fonts[0];
const typeCss = (k, t) => { const f = fontOf(k, t);
  return `font-family:${f.stack};font-weight:${t.weight};letter-spacing:${t.tracking || 0};` + (t.transform ? `text-transform:${t.transform};` : '')
    + (t.style || f.italic ? `font-style:${t.style || 'italic'};` : '') + (t.stretch || f.stretch ? `font-stretch:${t.stretch || f.stretch};` : ''); };
const links = list => [...new Set([...UI, ...list])].map(u => `<link rel="stylesheet" href="${CDN}${u}">`).join('');
const cdns = k => k.fonts.map(f => f.cdn).filter(Boolean);
const label = k => k.type.find(t => t.token === 'label') || k.type.find(t => t.token === 'body') || k.type[1] || k.type[0];
const glue = t => esc(t).replace(/(\S+)$/,'<span class="nw">$1<i class="dot"></i></span>');
const specHtml = k => k.specimen2
  ? esc(k.specimen.replace(/[.!]$/, '')) + `<br><span style="${esc(typeCss(k, { ...k.type[0], font: k.specimen2Font, weight: 400, style: 'italic', tracking: '-0.02em' }))}">${glue(k.specimen2.replace(/[.!]$/, ''))}</span>`
  : glue(k.specimen.replace(/[.!]$/, ''));
// shrink a line of type until it fits its box
const FIT = `for (const el of document.querySelectorAll('[data-fit]')) { let s = +el.dataset.fit;
  const H = +el.dataset.h; el.style.fontSize = s + 'px'; while (s > 20 && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > H)) el.style.fontSize = (s -= 2) + 'px'; }`;

function kitCard({ kit: k, site: s }) {
  const bg = color(k, 'bg'), fg = color(k, 'fg'), ac = color(k, 'accent'), d = k.type[0], lab = label(k);
  const sw = k.colors.filter(c => /^#/.test(c.hex) && c.hex.toLowerCase() !== bg.toLowerCase()).slice(0, 6);
  return `<!doctype html><html><head><meta charset="utf-8">${links(cdns(k))}<style>
*{box-sizing:border-box;margin:0}html,body{width:1200px;height:630px;overflow:hidden}
body{background:${bg};color:${fg};padding:56px 64px 52px;display:flex;flex-direction:column;font-family:"Inter Variable",sans-serif}
.top,.bot{display:flex;justify-content:space-between;align-items:center;gap:32px}
.top{${typeCss(k, lab)}font-size:20px;line-height:1.2}.mark{display:flex;align-items:center;gap:12px;font-family:"Archivo Variable",sans-serif;font-weight:700;font-stretch:90%;letter-spacing:-.01em;text-transform:none;font-style:normal}
.mark b{width:16px;height:16px;background:${ac}}.fonts{opacity:.6;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:620px}
.spec{flex:1;display:flex;align-items:center;min-height:0;${typeCss(k, d)}line-height:.98}.spec .t{width:100%}
.nw{white-space:nowrap}.spec .dot{display:inline-block;width:.16em;height:.16em;background:${ac};margin-left:.06em;vertical-align:baseline}
.who{display:flex;flex-direction:column;gap:6px;min-width:0}.who b{font:700 30px/1.1 "Archivo Variable",sans-serif;font-stretch:92%;letter-spacing:-.015em}.who span{font:400 20px/1.25 "Inter Variable",sans-serif;opacity:.62;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:720px}
.sw{display:flex;gap:10px}.sw i{width:46px;height:46px;border-radius:10px;box-shadow:inset 0 0 0 1px color-mix(in srgb,${fg} 18%,transparent)}
</style></head><body>
<div class="top"><span class="mark"><b></b>Shemoqmedi Styles</span><span class="fonts">${esc(k.fonts.map(f => f.family).filter((v, i, a) => a.indexOf(v) === i).join(' + '))}</span></div>
<div class="spec"><div class="t" data-fit="150" data-h="330">${specHtml(k)}</div></div>
<div class="bot"><div class="who"><b>${esc(s.title)} style kit</b><span>${esc(k.style)}</span></div><div class="sw">${sw.map(c => `<i style="background:${c.hex}"></i>`).join('')}</div></div>
<script>${FIT}</script></body></html>`;
}

function homeCard() {
  const pick = ['nkvatsabaia', 'tiquo', 'sweettape', 'irakli-inanishvili', 'flyer', 'unblokd', 'sandra-bamboo', 'korab', 'giorgi-shanidze']
    .map(sl => kits.find(x => x.site.slug === sl)).filter(Boolean);
  const card = ({ kit: k }) => { const bg = color(k, 'bg'), fg = color(k, 'fg'), ac = color(k, 'accent');
    return `<div class="c" style="background:${bg};color:${fg}"><div class="s" style="${esc(typeCss(k, k.type[0]))}"><span data-fit="70" data-h="150">${esc(k.specimen.replace(/[.!]$/, '')).replace(/(\S+)$/, `<b class="nw">$1<i style="background:${ac}"></i></b>`)}</span></div>
<div class="p">${k.colors.filter(c => /^#/.test(c.hex) && c.hex !== bg).slice(0, 5).map(c => `<u style="background:${c.hex}"></u>`).join('')}</div></div>`; };
  return `<!doctype html><html><head><meta charset="utf-8">${links(pick.flatMap(x => cdns(x.kit)))}<style>
*{box-sizing:border-box;margin:0}html,body{width:1200px;height:630px;overflow:hidden}
body{background:#f6f6f4;color:#0a0a0a;font-family:"Inter Variable",sans-serif;position:relative}
.l{position:absolute;left:64px;top:56px;bottom:52px;width:520px;display:flex;flex-direction:column;justify-content:space-between}
.mark{display:flex;align-items:center;gap:12px;font:700 22px "Archivo Variable",sans-serif;font-stretch:90%}.mark b{width:16px;height:16px;background:#ff4d00}
h1{font:800 76px/.93 "Archivo Variable",sans-serif;font-stretch:86%;letter-spacing:-.045em}h1 em{font-style:normal;color:#ff4d00}
.sub{font-size:22px;line-height:1.35;color:#55554f}.sub b{color:#0a0a0a;font-weight:600}
.g{position:absolute;left:630px;top:-40px;display:grid;grid-template-columns:repeat(3,250px);gap:16px;transform:rotate(-8deg);transform-origin:0 0}
.c{height:230px;border-radius:20px;padding:20px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;box-shadow:0 1px 0 rgba(0,0,0,.04),0 12px 30px -18px rgba(0,0,0,.35)}
.s{height:150px;line-height:.98;display:flex;align-items:flex-end}.s span{display:block;width:100%}.s .nw{white-space:nowrap;font-weight:inherit}.s i{display:inline-block;width:.16em;height:.16em;margin-left:.06em}
.p{display:flex;gap:6px}.p u{width:24px;height:24px;border-radius:6px}
</style></head><body>
<div class="g">${pick.map(card).join('')}</div>
<div class="l"><span class="mark"><b></b>Shemoqmedi Styles</span><h1>Style kits for Claude, from real websites<em>.</em></h1>
<p class="sub"><b>${kits.length} free design systems</b>: fonts, colours, spacing and motion.<br>styles.shemoqmedi.space</p></div>
<script>${FIT}</script></body></html>`;
}

const iconHtml = (size, round) => `<!doctype html><html><head><style>*{margin:0}html,body{width:${size}px;height:${size}px;background:transparent}
div{width:${size}px;height:${size}px;background:#0a0a0a;border-radius:${round ? size * 7 / 32 : 0}px;position:relative}
b{position:absolute;left:${size * 18 / 32}px;top:${size * 18 / 32}px;width:${size * 7 / 32}px;height:${size * 7 / 32}px;background:#ff4d00}</style></head><body><div><b></b></div></body></html>`;
// .ico holding one PNG (every current browser reads PNG-in-ICO)
const ico = png => { const h = Buffer.alloc(22); h.writeUInt16LE(0, 0); h.writeUInt16LE(1, 2); h.writeUInt16LE(1, 4);
  h.writeUInt8(32, 6); h.writeUInt8(32, 7); h.writeUInt16LE(1, 10); h.writeUInt16LE(32, 12); h.writeUInt32LE(png.length, 14); h.writeUInt32LE(22, 18);
  return Buffer.concat([h, png]); };

(async () => {
  fs.mkdirSync(path.join(OUT, 'og'), { recursive: true });
  const browser = await chromium.launch({ channel: process.env.STYLES_CHANNEL || undefined, headless: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const shot = async (html, file, size) => {
    if (size) await page.setViewportSize({ width: size, height: size });
    await page.setContent(html, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
    await page.evaluate(async () => { await document.fonts.ready; }).catch(() => {});
    await page.evaluate(() => { for (const s of document.scripts) if (!s.src) eval(s.textContent); }).catch(() => {}); // fit again with fonts in
    const buf = await page.screenshot({ type: 'png', omitBackground: !!size });
    if (file) fs.writeFileSync(path.join(OUT, file), buf);
    return buf;
  };
  try {
    for (const x of kits) if (!only.length || only.includes(x.site.slug)) { await shot(kitCard(x), `og/${x.site.slug}.png`); console.log('og', x.site.slug); }
    if (!only.length || only.includes('home')) { await shot(homeCard(), 'og/home.png'); console.log('og home'); }
    if (!only.length || only.includes('icons')) {
      fs.writeFileSync(path.join(OUT, 'favicon.ico'), ico(await shot(iconHtml(32, true), null, 32)));
      await shot(iconHtml(180, false), 'apple-touch-icon.png', 180);
      await shot(iconHtml(192, false), 'icon-192.png', 192);
      await shot(iconHtml(512, false), 'icon-512.png', 512);
      console.log('icons');
    }
  } finally { await browser.close(); }
})();
