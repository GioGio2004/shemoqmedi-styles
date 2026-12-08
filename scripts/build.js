// Build the catalogue: one zip per kit + static pages in dist/.
//   node scripts/build.js
// Inputs: sites.json (who made what, where it is listed) and kits/<slug>/kit.json (the measured system + our notes).
// No screenshots, logos or favicons of the listed sites are used anywhere: previews are drawn from the tokens.
const fs = require('fs'); const path = require('path');
const { zipSync, strToU8 } = require('fflate');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const BASE = 'https://styles.shemoqmedi.space';
const REPO = 'https://github.com/GioGio2004/shemoqmedi-styles';
const CONTACT = 'shemoqmedi.voloostudion@gmail.com';
const CDN = 'https://cdn.jsdelivr.net/npm/';
const UI_FONTS = ['@fontsource-variable/archivo@5/wdth.css', '@fontsource-variable/inter@5/index.css'];

const sites = JSON.parse(fs.readFileSync(path.join(ROOT, 'sites.json'), 'utf8'));
const kits = sites.filter(s => fs.existsSync(path.join(ROOT, 'kits', s.slug, 'kit.json')))
  .map(s => ({ site: s, kit: JSON.parse(fs.readFileSync(path.join(ROOT, 'kits', s.slug, 'kit.json'), 'utf8')) }));

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const color = (k, t) => (k.colors.find(c => c.token === t) || {}).hex;
const fontOf = (k, t) => k.fonts[t.font] || k.fonts[0];
const typeCss = (k, t) => {
  const f = fontOf(k, t);
  return `font-family:${f.stack};font-size:${t.size};font-weight:${t.weight};line-height:${t.lineHeight};letter-spacing:${t.tracking || 0};`
    + (t.transform ? `text-transform:${t.transform};` : '') + (t.style || f.italic ? `font-style:${t.style || 'italic'};` : '')
    + (t.stretch || f.stretch ? `font-stretch:${t.stretch || f.stretch};` : '');
};
const kebab = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---------- kit files ----------
function tokensCss({ kit: k, site: s }) {
  const L = [`/* ${k.style}: design tokens learned from ${s.title} (${s.url}) by ${s.creator}.`, ` * Shemoqmedi Styles, ${BASE}/${s.slug}/ . Use the system, not the site's brand. */`, ':root {'];
  for (const c of k.colors) L.push(`  --color-${c.token}: ${c.hex}; /* ${c.name}: ${c.role} */`);
  L.push('');
  k.fonts.forEach(f => L.push(`  --font-${kebab(f.role)}: ${f.stack};`));
  L.push('');
  for (const t of k.type) {
    const f = fontOf(k, t);
    L.push(`  --text-${t.token}: ${t.size};`, `  --text-${t.token}-font: ${f.stack};`, `  --text-${t.token}-weight: ${t.weight};`,
      `  --text-${t.token}-leading: ${t.lineHeight};`, `  --text-${t.token}-tracking: ${t.tracking || 0};`);
  }
  L.push('');
  k.space.scale.forEach((v, i) => L.push(`  --space-${i + 1}: ${v}px;`));
  L.push(`  --container: ${k.space.container};`, `  --gutter: ${k.space.gutter};`, `  --section: ${k.space.section};`, '');
  for (const r of k.radius) L.push(`  --${r.token}: ${r.value};`);
  L.push(`  --line: ${k.line};`, `  --shadow: ${k.shadow};`, '');
  for (const m of k.motion) L.push(`  --${m.token}: ${m.value};`);
  L.push('}', '');
  // ready-made type classes
  for (const t of k.type) L.push(`.text-${t.token} { ${typeCss(k, t).replace(/;/g, '; ').trim()} }`);
  return L.join('\n') + '\n';
}

function tailwindCss({ kit: k, site: s }) {
  const L = [`/* Tailwind CSS v4 theme: ${k.style} (learned from ${s.title}). Import after "tailwindcss". */`, '@theme {'];
  for (const c of k.colors) if (c.hex.startsWith('#')) L.push(`  --color-${c.token}: ${c.hex};`); else L.push(`  --color-${c.token}: ${c.hex};`);
  k.fonts.forEach(f => L.push(`  --font-${kebab(f.role)}: ${f.stack};`));
  for (const t of k.type) {
    L.push(`  --text-${t.token}: ${t.size};`, `  --text-${t.token}--line-height: ${t.lineHeight};`,
      `  --text-${t.token}--letter-spacing: ${t.tracking || 0};`, `  --text-${t.token}--font-weight: ${t.weight};`);
  }
  for (const r of k.radius) L.push(`  --${r.token}: ${r.value};`);
  for (const m of k.motion) if (m.token.startsWith('ease')) L.push(`  --${m.token === 'ease' ? 'ease-standard' : m.token}: ${m.value};`);
  L.push('}', '', ':root {');
  for (const m of k.motion) if (m.token.startsWith('dur')) L.push(`  --${m.token}: ${m.value};`);
  L.push(`  --line: ${k.line};`, `  --shadow: ${k.shadow};`, '}');
  return L.join('\n') + '\n';
}

function tokensJson({ kit: k }) {
  const o = { color: {}, font: {}, typography: {}, space: {}, radius: {}, motion: {} };
  for (const c of k.colors) o.color[c.token] = { $type: 'color', $value: c.hex, $description: `${c.name}: ${c.role}` };
  k.fonts.forEach(f => (o.font[kebab(f.role)] = { $type: 'fontFamily', $value: f.stack, $description: `${f.family}, ${f.source}, ${f.license}` }));
  for (const t of k.type) o.typography[t.token] = { $type: 'typography', $value: { fontFamily: fontOf(k, t).stack, fontSize: t.size, fontWeight: t.weight, lineHeight: t.lineHeight, letterSpacing: t.tracking || '0' }, $description: t.use };
  k.space.scale.forEach((v, i) => (o.space[i + 1] = { $type: 'dimension', $value: `${v}px` }));
  for (const r of k.radius) o.radius[r.token] = { $type: 'dimension', $value: r.value };
  for (const m of k.motion) o.motion[m.token] = { $type: m.token.startsWith('dur') ? 'duration' : 'cubicBezier', $value: m.value };
  return JSON.stringify(o, null, 2) + '\n';
}

function designMd({ kit: k, site: s }) {
  const L = [];
  L.push(`# ${k.style}`, '', `Design system learned from **[${s.title}](${s.url})** by ${s.creator}, Shemoqmedi ${s.award}, ${day(s.awardDate)}.`,
    `Listing: ${s.listingUrl}`, '', k.summary, '',
    '> Learn from the system, do not clone the site. Never copy its logo, name, illustrations, photos, 3D models or text. Use your own content and make it yours.', '');
  L.push('## Colour', '', '| Token | Name | Hex | Role |', '|---|---|---|---|');
  for (const c of k.colors) L.push(`| \`--color-${c.token}\` | ${c.name} | \`${c.hex}\` | ${c.role} |`);
  L.push('', '## Typefaces', '');
  for (const f of k.fonts) L.push(`- **${f.role}: ${f.family}** (${f.source}; ${f.license})${f.note ? '. ' + f.note : ''}`, `  \`font-family: ${f.stack};\``);
  L.push('', '## Type scale', '', '| Token | Use | Font | Size | Weight | Line height | Tracking | Notes |', '|---|---|---|---|---|---|---|---|');
  for (const t of k.type) {
    const f = fontOf(k, t); const extra = [t.transform, t.style, t.stretch && `width ${t.stretch}`].filter(Boolean).join(', ');
    L.push(`| \`${t.token}\` | ${t.use} | ${f.family} | \`${t.size}\` | ${t.weight} | ${t.lineHeight} | ${t.tracking || 0} | ${[extra, t.measured && 'measured: ' + t.measured].filter(Boolean).join('; ')} |`);
  }
  L.push('', '## Space, shape and depth', '', `- Base unit ${k.space.unit}; scale: ${k.space.scale.map(v => v + 'px').join(', ')}`,
    `- Container ${k.space.container}, side gutter ${k.space.gutter}, section padding about ${k.space.section}`);
  for (const r of k.radius) L.push(`- Radius \`${r.value}\`: ${r.use}`);
  L.push(`- Lines: \`${k.line}\``, `- Shadow: \`${k.shadow}\``, '', '## Motion', '');
  for (const m of k.motion) L.push(`- \`--${m.token}: ${m.value}\`${m.use ? ': ' + m.use : ''}`);
  L.push('', '## Layout', '', ...k.layout.map(x => '- ' + x), '', '## What this site does right', '');
  for (const r of k.right) L.push(`### ${r.title}`, '', r.body, '');
  L.push('## Be careful with', '', ...k.careful.map(x => '- ' + x), '', '## How to apply it to your app', '', ...k.apply.map((x, i) => `${i + 1}. ${x}`), '',
    '## Files', '', '- `tokens.css`: CSS custom properties plus `.text-*` classes', '- `tailwind.css`: Tailwind CSS v4 `@theme` block', '- `tokens.json`: design tokens (W3C format)',
    `- \`skill/style-${s.slug}/SKILL.md\`: a Claude skill that applies this style`, '',
    '---', `Measured from the live site's computed styles by Shemoqmedi Styles (${BASE}). Notes written by the Shemoqmedi team. The site, its name and its design belong to ${s.creator}.`, '');
  return L.join('\n');
}

function skillMd(x) {
  const { kit: k, site: s } = x;
  const fm = ['---', `name: style-${s.slug}`,
    `description: Apply the "${k.style}" design style, learned from ${s.title} (Shemoqmedi Site of the Day), to this project's UI. Use when the user asks to restyle the app, make it look like the ${s.title} kit, or apply the ${s.slug} style kit.`, '---', ''];
  const body = [`# Apply the "${k.style}" style`, '',
    'You restyle the user\'s existing interface with the design system below. Work like a careful designer:', '',
    '1. Look at how the project styles things first (CSS files, Tailwind config, CSS-in-JS, component library) and put the tokens where they belong. With Tailwind v4, add the `@theme` block from the kit\'s `tailwind.css`; otherwise add the custom properties from `tokens.css`.',
    '2. Load the fonts listed below from Google Fonts or Fontsource (or `next/font`). If a font needs a paid licence, use the free stand-in named in the table and tell the user.',
    '3. Apply the system to the existing components: colours by role, the type scale, spacing, radius, lines, shadows and motion. Keep the user\'s content, structure and features.',
    '4. Follow "What this site does right" as principles and "Be careful with" as limits.',
    '5. Never copy the original site\'s logo, name, illustrations, images, 3D models or text. The goal is the feel, not a clone.',
    '6. Keep contrast accessible (WCAG AA for text) and respect `prefers-reduced-motion`.',
    '7. When done, summarise what changed and what the user might want to adjust.', '', '---', ''];
  return fm.join('\n') + body.join('\n') + designMd(x);
}

function readmeTxt({ kit: k, site: s }) {
  return [`# ${k.style}: style kit`, '', `Learned from ${s.title} (${s.url}) by ${s.creator}. Shemoqmedi ${s.award}, ${day(s.awardDate)}.`, '',
    '## Use it with Claude Code', '', `Copy the folder \`skill/style-${s.slug}\` into your project's \`.claude/skills/\` folder, then ask Claude: "apply the ${s.slug} style".`, '',
    '## Use it with any AI chat', '', 'Paste DESIGN.md into the chat and ask it to restyle your interface with it.', '',
    '## Use it by hand', '', 'Import tokens.css (or tailwind.css for Tailwind CSS v4) and follow DESIGN.md.', '',
    '## Credit', '', `The site and its design belong to ${s.creator}. This kit describes its system so you can learn from it; do not clone the site or use its brand.`,
    `Kit text: CC BY 4.0, Shemoqmedi (${BASE}/${s.slug}/).`, ''].join('\n');
}

function makeZip(x) {
  const dir = `${x.site.slug}-style`;
  const files = {
    [`${dir}/README.md`]: readmeTxt(x), [`${dir}/DESIGN.md`]: designMd(x), [`${dir}/tokens.css`]: tokensCss(x),
    [`${dir}/tailwind.css`]: tailwindCss(x), [`${dir}/tokens.json`]: tokensJson(x), [`${dir}/skill/style-${x.site.slug}/SKILL.md`]: skillMd(x),
  };
  const mtime = new Date(x.site.awardDate + 'T12:00:00Z');
  return zipSync(Object.fromEntries(Object.entries(files).map(([n, c]) => [n, [strToU8(c), { mtime }]])), { level: 9 });
}

// ---------- pages ----------
const CSS = `
:root{--bg:#fff;--fg:#0a0a0a;--muted:#6b6b6b;--line:#e6e6e6;--accent:#ff4d00;--ui:"Inter Variable",Inter,system-ui,sans-serif;--head:"Archivo Variable",Archivo,system-ui,sans-serif}
*{box-sizing:border-box;margin:0}html{scrollbar-width:none;-webkit-text-size-adjust:100%}::-webkit-scrollbar{display:none}
body{background:var(--bg);color:var(--fg);font:400 15px/1.55 var(--ui);-webkit-font-smoothing:antialiased}
a{color:inherit}img{display:block;max-width:100%}
.wrap{max-width:1360px;margin:0 auto;padding:0 clamp(20px,4vw,48px)}
.bar{display:flex;justify-content:space-between;align-items:center;height:64px;border-bottom:1px solid var(--line);font-size:14px}
.bar b{font:700 15px/1 var(--head);letter-spacing:-.01em}.bar b i{font-style:normal;color:var(--accent)}
.bar nav{display:flex;gap:24px}.bar nav a{text-decoration:none;color:var(--muted)}.bar nav a:hover{color:var(--fg)}
.hero{padding:clamp(56px,9vw,120px) 0 clamp(40px,6vw,72px);display:grid;grid-template-columns:1.4fr 1fr;gap:40px;align-items:end}
h1{font:800 clamp(44px,7.4vw,112px)/.9 var(--head);font-stretch:85%;letter-spacing:-.035em}
h1 em{font-style:normal;color:var(--accent)}
.hero p{color:var(--muted);font-size:17px;max-width:44ch}.hero p strong{color:var(--fg);font-weight:600}
.meta{display:flex;gap:20px;font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);padding:14px 0;border-top:1px solid var(--fg)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(400px,1fr));gap:48px 32px;padding:32px 0 96px}
.card{display:flex;flex-direction:column;gap:16px}
.spec{position:relative;container-type:inline-size;aspect-ratio:16/11;display:flex;flex-direction:column;justify-content:space-between;padding:28px;overflow:hidden;text-decoration:none;transition:transform .5s cubic-bezier(.16,1,.3,1)}
.card:hover .spec{transform:translateY(-4px)}
.spec .sample{display:block;max-width:100%;margin:auto 0 24px;padding-top:24px}
.spec .aa{font-size:12px;gap:16px;opacity:.7;display:flex;justify-content:space-between}
.sw{display:flex;height:22px}.sw span{flex:1}
.info{display:grid;grid-template-columns:1fr auto;gap:4px 16px;align-items:start}
.info h2{font:700 22px/1.15 var(--head);letter-spacing:-.02em}.info h2 a{text-decoration:none}
.info .by,.info .fonts{color:var(--muted);font-size:14px}.info .fonts{grid-column:1/-1}
.btn{display:inline-flex;align-items:center;gap:10px;height:44px;padding:0 20px;border-radius:999px;background:var(--fg);color:#fff;text-decoration:none;font-weight:600;font-size:14px;border:0;cursor:pointer;font-family:var(--ui);white-space:nowrap;transition:background .2s}
.btn:hover{background:var(--accent)}.btn.ghost{background:transparent;color:var(--fg);box-shadow:inset 0 0 0 1px var(--fg)}.btn.ghost:hover{background:var(--fg);color:#fff}
.btn svg{width:14px;height:14px}
footer{border-top:1px solid var(--line);padding:40px 0 56px;color:var(--muted);font-size:13px;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px}
footer a{color:var(--fg)}
/* kit page */
.back{display:inline-block;margin:28px 0 0;font-size:14px;color:var(--muted);text-decoration:none}.back:hover{color:var(--fg)}
.khead{padding:28px 0 32px;display:grid;grid-template-columns:1fr auto;gap:24px;align-items:end}
.khead h1{font-size:clamp(40px,6vw,84px)}
.khead .src{margin-top:16px;color:var(--muted);font-size:15px}.khead .src a{color:var(--fg)}
.actions{display:flex;gap:10px;flex-wrap:wrap}
.big{aspect-ratio:auto;min-height:min(62vh,560px);padding:clamp(24px,4vw,56px)}
.sec{display:grid;grid-template-columns:220px 1fr;gap:32px;padding:48px 0;border-top:1px solid var(--line)}
.sec>h3{font:700 13px/1.4 var(--ui);text-transform:uppercase;letter-spacing:.08em}
.lead{font-size:20px;line-height:1.45;max-width:60ch}
.colors{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:16px}
.chip{border:1px solid var(--line);background:none;text-align:left;padding:0;cursor:pointer;font:inherit;color:inherit}
.chip i{display:block;height:88px}.chip div{padding:12px}.chip b{display:block;font-weight:600}.chip code{font-size:12px;color:var(--muted)}.chip small{display:block;color:var(--muted);font-size:12px;margin-top:6px;line-height:1.4}
.types{display:flex;flex-direction:column}.trow{padding:20px 0;border-bottom:1px solid var(--line);overflow:hidden}.trow:first-child{padding-top:0}
.trow .s{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.trow .d{font-size:12px;color:var(--muted);margin-top:10px;font-family:ui-monospace,monospace}
.fontlist{display:grid;gap:12px}.fontlist div{display:grid;grid-template-columns:160px 1fr;gap:16px}.fontlist span{color:var(--muted)}
table{border-collapse:collapse;width:100%;font-size:14px}td{padding:10px 12px 10px 0;border-bottom:1px solid var(--line);vertical-align:top}td:first-child{white-space:nowrap;font-family:ui-monospace,monospace;font-size:13px}
.motion{display:grid;gap:14px}.mv{display:grid;grid-template-columns:200px 1fr;gap:16px;align-items:center;font-size:13px}.track{height:28px;border-bottom:1px solid var(--line);position:relative}
.track i{position:absolute;left:0;bottom:0;width:28px;height:28px;background:var(--fg)}.motion:hover .track i,.motion.play .track i{left:calc(100% - 28px)}
.right{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:28px}.right h4{font:700 18px/1.25 var(--head);margin-bottom:8px}.right p{color:#3a3a3a}
ul.plain,ol.plain{padding-left:20px;display:grid;gap:10px;max-width:72ch}
.files{font-family:ui-monospace,monospace;font-size:13px;line-height:1.9}
.toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,80px);background:var(--fg);color:#fff;padding:10px 18px;border-radius:999px;font-size:14px;transition:transform .35s cubic-bezier(.16,1,.3,1)}.toast.on{transform:translate(-50%,0)}
@media (max-width:820px){.hero,.khead{grid-template-columns:1fr}.sec{grid-template-columns:1fr;gap:16px}.grid{grid-template-columns:1fr}.mv{grid-template-columns:1fr}.fontlist div{grid-template-columns:1fr;gap:2px}.bar nav{gap:16px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
/* the wall */
body.wall{overflow:hidden;background:#f6f6f4;height:100vh;height:100dvh;overscroll-behavior:none}
#wall{position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab;opacity:0;transition:opacity .8s}
.ready #wall{opacity:1}.dragging #wall{cursor:grabbing}
.pill{position:fixed;z-index:5;display:inline-flex;align-items:center;gap:10px;height:46px;padding:0 20px;border-radius:999px;font:500 16px/1 var(--head);letter-spacing:-.01em;color:#0a0a0a;text-decoration:none;border:0;cursor:pointer;
 background:rgba(255,255,255,.58);-webkit-backdrop-filter:blur(18px) saturate(1.8);backdrop-filter:blur(18px) saturate(1.8);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),inset 0 0 0 1px rgba(255,255,255,.5),0 8px 28px rgba(0,0,0,.1);transition:transform .4s cubic-bezier(.16,1,.3,1),background .3s}
.pill:hover{transform:scale(1.04);background:rgba(255,255,255,.78)}
.pill i{width:9px;height:9px;background:var(--accent);display:block}
.tl{top:22px;left:22px}.tr{top:22px;right:22px}.bl{bottom:22px;left:22px;font-variant-numeric:tabular-nums;cursor:default}.bl:hover{transform:none}.br{bottom:22px;right:22px}
#tip{position:fixed;left:0;top:0;z-index:6;pointer-events:none;padding:10px 14px;border-radius:14px;background:rgba(10,10,10,.82);color:#fff;font:500 13px/1.35 var(--ui);opacity:0;transition:opacity .2s;max-width:260px;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
#tip.on{opacity:1}#tip b{display:block;font:600 14px/1.3 var(--head)}#tip span{opacity:.7}
#hint{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:4;pointer-events:none;font:500 13px/1 var(--ui);color:#0a0a0a;background:rgba(255,255,255,.58);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);padding:12px 16px;border-radius:999px;transition:opacity .6s .2s}
#hint.gone{opacity:0}
#panel{position:fixed;inset:0;z-index:10;overflow:auto;background:rgba(246,246,244,.86);-webkit-backdrop-filter:blur(28px) saturate(1.4);backdrop-filter:blur(28px) saturate(1.4);opacity:0;visibility:hidden;transform:scale(1.02);transition:opacity .45s cubic-bezier(.16,1,.3,1),transform .45s cubic-bezier(.16,1,.3,1),visibility 0s .45s;outline:0}
.open #panel{opacity:1;visibility:visible;transform:none;transition-delay:0s}
#panel .close{position:sticky;top:22px;float:right;margin:22px 22px 0 0}
#panel .pill.close{position:sticky}
.nogl #wall,.nogl #hint,.nogl #tip,.nogl .br,.nogl #panel .close{display:none}
.nogl body.wall,body.wall.nogl{overflow:auto}
.nogl #panel{position:static;opacity:1;visibility:visible;transform:none;background:none;-webkit-backdrop-filter:none;backdrop-filter:none}
.nogl .pill{position:absolute}
@media (max-width:640px){.pill{height:40px;padding:0 15px;font-size:14px}.tl{top:14px;left:14px}.tr{top:14px;right:14px}.bl{bottom:14px;left:14px}.br{bottom:14px;right:14px}#hint{display:none}}
`;

const DL = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 2v9m0 0L4 7m4 4l4-4M2 14h12"/></svg>';
const fontLinks = list => [...new Set([...UI_FONTS, ...list])].map(u => `<link rel="stylesheet" href="${CDN}${u}">`).join('\n');
const kitFonts = k => k.fonts.map(f => f.cdn).filter(Boolean);
const zipName = s => `${s.slug}-style-kit.zip`;

function page({ title, desc, url, fonts, body }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta name="twitter:card" content="summary">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%230a0a0a'/%3E%3Crect x='19' y='19' width='7' height='7' fill='%23ff4d00'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
${fontLinks(fonts)}
<link rel="stylesheet" href="/styles.css"></head><body>
<header class="wrap bar"><a href="/" style="text-decoration:none"><b>Shemoqmedi <i>Styles</i></b></a><nav><a href="${REPO}">GitHub</a><a href="https://shemoqmedi.space">shemoqmedi.space</a></nav></header>
${body}
<footer class="wrap">
<div><b style="color:var(--fg)">Learn the system, not the site.</b><br>Every kit describes a site its creator made and Shemoqmedi awarded. Use the colours, type and motion as a starting point and make it your own. Never copy a logo, name, image or text.</div>
<div>Free and open source. Code MIT, kit text CC BY 4.0.<br><a href="${REPO}">Source on GitHub</a> · <a href="https://shemoqmedi.space">Shemoqmedi awards</a></div>
<div>Is your site here and you would rather it was not, or something is wrong? Email <a href="mailto:${CONTACT}">${CONTACT}</a> and we will fix or remove it.</div>
</footer>
<div class="toast" id="toast"></div>
<script>
function toast(t){var e=document.getElementById('toast');e.textContent=t;e.classList.add('on');clearTimeout(e._t);e._t=setTimeout(function(){e.classList.remove('on')},1600)}
document.addEventListener('click',function(e){var c=e.target.closest('[data-copy]');if(!c)return;var v=c.getAttribute('data-copy');
 var go=function(t){navigator.clipboard.writeText(t).then(function(){toast(c.getAttribute('data-done')||'Copied')})};
 if(v.charAt(0)==='/')fetch(v).then(function(r){return r.text()}).then(go);else go(v)});
</script></body></html>`;
}

function specimen({ kit: k, site: s }, big) {
  const bg = color(k, 'bg'), fg = color(k, 'fg'), d = k.type[0];
  const text = k.specimen + (k.specimen2 ? ' ' + k.specimen2 : ''), n = Math.max(text.length, 6), size = big ? `${Math.min(14, 520 / n).toFixed(2)}cqi` : `${Math.min(18, 360 / n).toFixed(2)}cqi`;
  const sw = k.colors.filter(c => c.hex.startsWith('#') && c.hex !== bg).slice(0, 7).map(c => `<span style="background:${c.hex}"></span>`).join('');
  const tag = big ? 'div' : `a href="/${s.slug}/"`;
  return `<${tag} class="spec${big ? ' big' : ''}" style="background:${bg};color:${fg}" aria-label="${esc(k.style)} specimen">
<span class="aa" style="font-family:${esc(fontOf(k, k.type.find(t => t.token === 'label' || t.token === 'body') || d).stack)}"><span>${esc(k.fonts.map(f => f.family).join(' + '))}</span><span>${esc({ both: 'light + dark', color: 'colour' }[k.scheme] || k.scheme)}</span></span>
<span class="sample" style="${esc(typeCss(k, d))}font-size:${size};color:${fg}">${esc(k.specimen)}${k.specimen2 ? `<br><span style="${esc(typeCss(k, { ...d, font: k.specimen2Font, tracking: '-0.02em', weight: 400 }))}font-size:1em">${esc(k.specimen2)}</span>` : ''}<span style="color:${color(k, 'accent')}">${/[.!]$/.test(text) ? '' : '.'}</span></span>
<span class="sw">${sw}</span></${big ? 'div' : 'a'}>`;
}

function indexPage() {
  const cards = kits.map(x => {
    const { kit: k, site: s } = x;
    return `<article class="card">${specimen(x)}
<div class="info"><h2><a href="/${s.slug}/">${esc(k.style)}</a></h2><a class="btn" href="/kits/${zipName(s)}" download>${DL}Download</a>
<span class="by">From ${esc(s.title)}${s.creator !== s.title ? ' by ' + esc(s.creator) : ''} · ${esc(s.award)}, ${day(s.awardDate)}</span></div></article>`;
  }).join('\n');
  const data = kits.map(({ kit: k, site: s }) => ({ slug: s.slug, title: s.title, style: k.style, specimen: k.specimen, specimen2: k.specimen2, specimen2Font: k.specimen2Font,
    colors: k.colors, fonts: k.fonts.map(f => ({ family: f.family, stack: f.stack, italic: !!f.italic, stretch: f.stretch })), type: k.type, motion: k.motion, radius: k.radius }));
  const title = 'Shemoqmedi Styles: design systems from award-winning sites, ready for Claude';
  const desc = 'Free style kits learned from Shemoqmedi Site of the Day winners: colours, type, spacing, motion and what each site does right, packed as tokens and a Claude skill.';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${BASE}/">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${BASE}/"><meta property="og:type" content="website"><meta name="twitter:card" content="summary">
<meta name="theme-color" content="#f6f6f4">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%230a0a0a'/%3E%3Crect x='19' y='19' width='7' height='7' fill='%23ff4d00'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
${fontLinks(kits.flatMap(x => kitFonts(x.kit)))}
<link rel="stylesheet" href="/styles.css"></head><body class="wall">
<canvas id="wall" aria-hidden="true"></canvas>
<a class="pill tl" href="/" aria-label="Shemoqmedi Styles home"><i></i>Shemoqmedi Styles</a>
<a class="pill tr" href="https://shemoqmedi.space/submit?utm_source=styles">Submit your site</a>
<span class="pill bl" id="clock" aria-hidden="true">Tbilisi</span>
<button class="pill br" data-open>All kits</button>
<div id="tip" aria-hidden="true"></div><div id="hint" aria-hidden="true">Drag to explore · click a tile</div>
<div id="panel" tabindex="-1" role="dialog" aria-label="All style kits"><button class="pill close" data-close>Close</button>
<main class="wrap"><section class="hero"><h1>Style kits from award&#8209;winning sites<em>.</em></h1>
<p>Each kit reads a Shemoqmedi Site of the Day: its <strong>colours, type, spacing and motion</strong>, plus what it does right. Download it, drop the skill into Claude Code (or paste it into any AI chat) and bring the feel into your own app. Free, open source, one click.</p></section>
<div class="meta"><span>${kits.length} kits</span><span>Free</span><span>Tokens + Tailwind + Claude skill</span></div>
<section class="grid">${cards}</section></main>
<footer class="wrap">
<div><b style="color:var(--fg)">Learn the system, not the site.</b><br>Every kit describes a site its creator made and Shemoqmedi awarded. Use the colours, type and motion as a starting point and make it your own. Never copy a logo, name, image or text.</div>
<div>Free and open source. Code MIT, kit text CC BY 4.0.<br><a href="${REPO}">Source on GitHub</a> · <a href="https://shemoqmedi.space">Shemoqmedi awards</a></div>
<div>Is your site here and you would rather it was not, or something is wrong? Email <a href="mailto:${CONTACT}">${CONTACT}</a> and we will fix or remove it.</div>
</footer></div>
<script>window.STYLE_KITS=${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script src="/canvas.js" defer></script>
</body></html>`;
}

function kitPage(x) {
  const { kit: k, site: s } = x;
  const colors = k.colors.map(c => `<button class="chip" data-copy="${esc(c.hex)}" data-done="${esc(c.hex)} copied"><i style="background:${c.hex}"></i><div><b>${esc(c.name)}</b><code>${esc(c.hex)}</code><small>${esc(c.role)}</small></div></button>`).join('');
  const fonts = k.fonts.map(f => `<div><b>${esc(f.role)}</b><p>${esc(f.family)} <span>· ${esc(f.source)} · ${esc(f.license)}</span></p></div>`).join('');
  const types = k.type.map(t => {
    const f = fontOf(k, t);
    return `<div class="trow"><span class="s" style="${esc(typeCss(k, t))}font-size:min(${t.size},11vw)">${esc(t.use)}</span>
<div class="d">${t.token} · ${esc(f.family)} ${t.weight}${t.style ? ' ' + t.style : ''} · ${esc(t.size)} / ${t.lineHeight} · tracking ${t.tracking || 0}${t.transform ? ' · ' + t.transform : ''}${t.measured ? ' · measured ' + esc(t.measured) : ''}</div></div>`;
  }).join('');
  const eases = k.motion.filter(m => !m.token.startsWith('dur'));
  const slow = (k.motion.find(m => m.token === 'dur-slow') || k.motion.find(m => m.token === 'dur') || { value: '600ms' }).value;
  const motion = eases.map(m => `<div class="mv"><div><code>${esc(m.value)}</code><br><span style="color:var(--muted)">${esc(m.use || '')}</span></div><div class="track"><i style="transition:left ${parseInt(slow) < 500 ? '900ms' : slow} ${esc(m.value)}"></i></div></div>`).join('');
  const durs = k.motion.filter(m => m.token.startsWith('dur')).map(m => `${m.token} ${m.value}${m.use ? ' (' + m.use.toLowerCase() + ')' : ''}`).join(' · ');
  const space = `<table><tr><td>scale</td><td>${k.space.scale.map(v => v + 'px').join(' · ')}</td></tr><tr><td>container</td><td>${esc(k.space.container)}</td></tr><tr><td>gutter</td><td>${esc(k.space.gutter)}</td></tr><tr><td>section</td><td>${esc(k.space.section)}</td></tr>
${k.radius.map(r => `<tr><td>${esc(r.token)}</td><td>${esc(r.value)} · ${esc(r.use)}</td></tr>`).join('')}<tr><td>line</td><td>${esc(k.line)}</td></tr><tr><td>shadow</td><td>${esc(k.shadow)}</td></tr></table>`;
  return page({
    title: `${k.style}: style kit from ${s.title} · Shemoqmedi Styles`,
    desc: `${k.summary.split('. ')[0]}. Free kit with tokens, Tailwind theme and a Claude skill.`,
    url: `${BASE}/${s.slug}/`, fonts: kitFonts(k),
    body: `<main class="wrap"><a class="back" href="/">← All kits</a>
<section class="khead"><div><h1>${esc(k.style)}</h1><p class="src">Learned from <a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a>${s.creator !== s.title ? ` by ${s.creatorUrl ? `<a href="${esc(s.creatorUrl)}">${esc(s.creator)}</a>` : esc(s.creator)}` : ''} · ${esc(s.award)}, ${day(s.awardDate)} · <a href="${esc(s.listingUrl)}">See it on Shemoqmedi</a></p></div>
<div class="actions"><a class="btn" href="/kits/${zipName(s)}" download>${DL}Download kit</a><button class="btn ghost" data-copy="/${s.slug}/DESIGN.md" data-done="DESIGN.md copied: paste it into Claude">Copy for Claude</button></div></section>
${specimen(x, true)}
<section class="sec"><h3>The idea</h3><p class="lead">${esc(k.summary)}</p></section>
<section class="sec"><h3>What it does right</h3><div class="right">${k.right.map(r => `<div><h4>${esc(r.title)}</h4><p>${esc(r.body)}</p></div>`).join('')}</div></section>
<section class="sec"><h3>Colour</h3><div class="colors">${colors}</div></section>
<section class="sec"><h3>Typefaces</h3><div class="fontlist">${fonts}</div></section>
<section class="sec"><h3>Type scale</h3><div class="types">${types}</div></section>
<section class="sec"><h3>Motion</h3><div><div class="motion" tabindex="0">${motion}</div><p style="color:var(--muted);font-size:13px;margin-top:14px">Hover to play. ${esc(durs)}</p></div></section>
<section class="sec"><h3>Space and shape</h3>${space}</section>
<section class="sec"><h3>Layout</h3><ul class="plain">${k.layout.map(l => `<li>${esc(l)}</li>`).join('')}</ul></section>
<section class="sec"><h3>Be careful with</h3><ul class="plain">${k.careful.map(l => `<li>${esc(l)}</li>`).join('')}</ul></section>
<section class="sec"><h3>Apply it</h3><ol class="plain">${k.apply.map(l => `<li>${esc(l)}</li>`).join('')}</ol></section>
<section class="sec"><h3>In the kit</h3><div><div class="files">${s.slug}-style/<br>├ DESIGN.md<br>├ tokens.css<br>├ tailwind.css<br>├ tokens.json<br>└ skill/style-${s.slug}/SKILL.md</div>
<p style="color:var(--muted);margin-top:16px;max-width:60ch">Claude Code: copy <code>skill/style-${s.slug}</code> into your project's <code>.claude/skills/</code> and ask "apply the ${s.slug} style". Anywhere else: paste DESIGN.md into the chat.</p>
<p style="margin-top:20px"><a class="btn" href="/kits/${zipName(s)}" download>${DL}Download kit</a></p></div></section>
</main>`,
  });
}

// ---------- write ----------
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'kits'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'styles.css'), CSS.trim() + '\n');
fs.writeFileSync(path.join(DIST, 'index.html'), indexPage());
fs.copyFileSync(path.join(ROOT, 'site', 'canvas.js'), path.join(DIST, 'canvas.js'));
for (const x of kits) {
  const d = path.join(DIST, x.site.slug); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'index.html'), kitPage(x));
  fs.writeFileSync(path.join(d, 'DESIGN.md'), designMd(x));
  const z = makeZip(x); fs.writeFileSync(path.join(DIST, 'kits', zipName(x.site)), z);
  console.log(`${x.site.slug}: ${(z.length / 1024).toFixed(1)} KB zip`);
}
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
  + ['/', ...kits.map(x => `/${x.site.slug}/`)].map(u => `  <url><loc>${BASE}${u}</loc></url>`).join('\n') + '\n</urlset>\n');
console.log(`built ${kits.length} kits into dist/`);
