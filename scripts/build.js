// Build the catalogue: one zip per kit + static pages in dist/.
//   node scripts/build.js
// Inputs: sites.json (who made what, where it is listed) and kits/<slug>/kit.json (the measured system + our notes).
// No screenshots, logos or favicons of the listed sites are used anywhere: previews are drawn from the tokens.
const fs = require('fs'); const path = require('path');
const { zipSync, strToU8 } = require('fflate');
const kitPage = require('./kitpage');
const seo = require('./seo');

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
  L.push(`# ${k.style}`, '', `Design system learned from **[${s.title}](${s.url})** by ${s.creator}, ${status(s)}, ${day(s.awardDate)}.`,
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
    `description: Apply the "${k.style}" design style, learned from ${s.title} (${status(s)}), to this project's UI. Use when the user asks to restyle the app, make it look like the ${s.title} kit, or apply the ${s.slug} style kit.`, '---', ''];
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
  return [`# ${k.style}: style kit`, '', `Learned from ${s.title} (${s.url}) by ${s.creator}. ${status(s)}, ${day(s.awardDate)}.`, '',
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
.strip{display:flex;height:22px}.strip span{flex:1}
.info{display:grid;grid-template-columns:1fr auto;gap:4px 16px;align-items:start}
.info h2{font:700 22px/1.15 var(--head);letter-spacing:-.02em}.info h2 a{text-decoration:none}
.info .by,.info .fonts{color:var(--muted);font-size:14px}.info .fonts{grid-column:1/-1}
.btn{display:inline-flex;align-items:center;gap:10px;height:44px;padding:0 20px;border-radius:999px;background:var(--fg);color:#fff;text-decoration:none;font-weight:600;font-size:14px;border:0;cursor:pointer;font-family:var(--ui);white-space:nowrap;transition:background .2s}
.btn:hover{background:var(--accent)}.btn.ghost{background:transparent;color:var(--fg);box-shadow:inset 0 0 0 1px var(--fg)}.btn.ghost:hover{background:var(--fg);color:#fff}
.btn svg{width:14px;height:14px}
footer{border-top:1px solid var(--line);padding:40px 0 56px;color:var(--muted);font-size:13px;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:24px}
footer a{color:var(--fg)}
.toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,80px);background:var(--fg);color:#fff;padding:10px 18px;border-radius:999px;font-size:14px;transition:transform .35s cubic-bezier(.16,1,.3,1)}.toast.on{transform:translate(-50%,0)}
@media (max-width:820px){.hero{grid-template-columns:1fr}.grid{grid-template-columns:1fr}.bar nav{gap:16px}}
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
#intro{position:fixed;inset:0;z-index:20;display:none;align-items:center;background:rgba(246,246,244,.9);-webkit-backdrop-filter:blur(24px) saturate(1.3);backdrop-filter:blur(24px) saturate(1.3);transition:opacity .7s cubic-bezier(.16,1,.3,1),transform .7s cubic-bezier(.16,1,.3,1)}
.intro-on #intro{display:flex}#intro.out{opacity:0;transform:scale(1.04);pointer-events:none}
.intro-on #hint,.intro-on .pill{opacity:0}
.intro-in{width:100%;padding:clamp(28px,6vw,96px);display:grid;gap:clamp(28px,4vw,56px)}
.intro-k{display:inline-flex;align-items:center;gap:10px;font:600 15px/1 var(--head)}.intro-k i{width:10px;height:10px;background:var(--accent)}
#intro h2{font:800 clamp(40px,6vw,104px)/.94 var(--head);font-stretch:88%;letter-spacing:-.04em;max-width:17ch;color:#0a0a0a}
#intro h2 em{font-style:normal;color:var(--accent)}
.lost{background:#f6f6f4}.lost main{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:22px;padding:clamp(24px,7vw,112px)}.lost .eyebrow{font-weight:600;color:var(--muted)}.lost h1{font:800 clamp(56px,11vw,168px)/.9 var(--head);font-stretch:88%;letter-spacing:-.045em;margin:0}.lost h1 em{font-style:normal;color:var(--accent)}.lost p{font-size:18px;color:var(--muted);margin:0}
.intro-row{display:flex;flex-wrap:wrap;align-items:center;gap:20px 32px}
.intro-go{height:64px;padding:0 32px;border-radius:999px;border:0;background:#0a0a0a;color:#fff;font:600 18px/1 var(--head);cursor:pointer;display:inline-flex;align-items:center;gap:12px;transition:background .25s,transform .4s cubic-bezier(.16,1,.3,1)}
.intro-go:hover{background:var(--accent);transform:translateY(-2px)}.intro-go span{transition:transform .4s cubic-bezier(.16,1,.3,1)}.intro-go:hover span{transform:translateX(4px)}
.intro-how{color:#555;font-size:16px;max-width:36ch}.intro-load{font:500 13px/1 var(--ui);color:#888;text-transform:uppercase;letter-spacing:.08em;font-variant-numeric:tabular-nums}
.pill{transition:transform .4s cubic-bezier(.16,1,.3,1),background .3s,opacity .6s}
#panel{position:fixed;inset:0;z-index:10;overflow:auto;background:rgba(246,246,244,.86);-webkit-backdrop-filter:blur(28px) saturate(1.4);backdrop-filter:blur(28px) saturate(1.4);opacity:0;visibility:hidden;transform:scale(1.02);transition:opacity .45s cubic-bezier(.16,1,.3,1),transform .45s cubic-bezier(.16,1,.3,1),visibility 0s .45s;outline:0}
.open #panel{opacity:1;visibility:visible;transform:none;transition-delay:0s}
#panel .close{position:sticky;top:22px;float:right;margin:22px 22px 0 0}
#panel .pill.close{position:sticky}
.nogl #wall,.nogl #hint,.nogl #tip,.nogl .br,.nogl #panel .close{display:none}
.nogl body.wall,body.wall.nogl{overflow:auto}
.nogl #panel{position:static;opacity:1;visibility:visible;transform:none;background:none;-webkit-backdrop-filter:none;backdrop-filter:none}
.nogl .pill{position:absolute}
/* kit pages: every value comes from the kit via custom properties */
.kit{overflow-x:clip}.kit a{color:inherit}.kit .pill{color:#0a0a0a}.kit .kbtn{color:var(--fg)}.kit .kbtn.ghost{color:var(--bg)}.kit .pill.bl{cursor:pointer;font-variant-numeric:normal}.kit .pill.bl:hover{transform:scale(1.04)}.kit .pill svg{width:14px;height:14px}
.js .kit [data-r]{opacity:0;transform:translateY(28px);transition:opacity var(--slow) var(--ease),transform var(--slow) var(--ease)}.js .kit [data-r].in{opacity:1;transform:none}
.khero{min-height:100vh;min-height:100svh;display:flex;flex-direction:column;padding:96px clamp(20px,4vw,56px) 0}.khero .kspec{font-size:clamp(3.5rem,calc(200vw / var(--len)),10rem)}
.kmeta{display:flex;flex-wrap:wrap;gap:8px 32px;justify-content:space-between;padding-bottom:18px;border-bottom:1px solid var(--line);margin-bottom:auto}.kmeta h1{font:inherit;letter-spacing:inherit;text-transform:inherit;margin:0}
.kspec{margin:48px 0 clamp(28px,4vw,56px);max-width:15ch}
.kspec .dot{display:inline-block;width:.13em;height:.13em;background:var(--ac);margin-left:.05em}
.kbar{display:flex;height:clamp(14px,2vw,22px);margin:0 calc(-1*clamp(20px,4vw,56px))}.kbar i{flex:1}
.ksec{padding:clamp(80px,11vw,160px) clamp(20px,4vw,56px);border-top:1px solid var(--line)}.ksec.full{padding-left:0;padding-right:0}.wrapk{padding:0 clamp(20px,4vw,56px)}
.khead{display:grid;gap:14px;margin-bottom:clamp(36px,5vw,64px);max-width:960px}
.intro{display:grid;grid-template-columns:minmax(140px,1fr) 3fr;gap:32px;border-top:0}.intro p{max-width:34ch}
.rights{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:clamp(32px,4vw,56px)}
.right i{display:block;width:14px;height:14px;background:var(--ac);margin-bottom:22px}.right .t-title{font-size:clamp(1.55rem,2.3vw,2.2rem);margin-bottom:14px}.right p{color:var(--muted)}
.swatches{display:flex;height:min(72vh,640px)}
.sw{flex:1;min-width:0;background:var(--c);border:0;box-shadow:inset 0 0 0 1px var(--line);padding:0;cursor:pointer;position:relative;text-align:left;color:inherit;font:inherit;transition:flex var(--slow) var(--ease)}
.sw:hover,.sw:focus-visible{flex:2.8;outline:0}
.sw-in{position:absolute;left:14px;right:14px;bottom:14px;display:grid;gap:6px;padding:14px;background:var(--bg);color:var(--fg);border-radius:min(var(--card-r),18px);overflow:hidden}
.sw .t-label{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sw .hex{font:500 13px/1 ui-monospace,monospace}
.sw .role{max-height:0;opacity:0;font-size:14px!important;line-height:1.4;transition:max-height var(--slow) var(--ease),opacity var(--dur) var(--ease)}.sw:hover .role,.sw:focus-visible .role{max-height:140px;opacity:1}
.fcards{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px}
.fcard{background:var(--soft);border-radius:var(--card-r);padding:clamp(22px,3vw,36px);display:grid;gap:28px;align-content:space-between;min-height:340px}
.fcard .aa{font-size:clamp(96px,11vw,168px);line-height:.9}.fname{font-size:26px;margin:8px 0 6px}.muted{color:var(--muted)}
.link{display:inline-block;margin-top:14px;text-decoration:none;border-bottom:2px solid var(--ac);padding-bottom:3px}
.tester{display:grid;gap:8px;margin-top:10px;max-width:680px}.tester input{background:none;border:0;border-bottom:1px solid var(--line);color:var(--fg);padding:10px 0;outline:0;width:100%;border-radius:0}
.tester input:focus{border-color:var(--ac)}.tester input::placeholder{color:var(--muted);opacity:1}
.trow{display:grid;grid-template-columns:250px minmax(0,1fr);gap:32px;align-items:center;padding:30px 0;border-top:1px solid var(--line)}
.tspec{display:grid;gap:5px;color:var(--muted)}.tspec b,.mrow b{color:var(--fg);font-weight:inherit}
.tsample{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:.08em 0}
.mrow{display:grid;grid-template-columns:300px 1fr;gap:32px;align-items:center;padding:26px 0;border-top:1px solid var(--line)}.mrow .t-label{display:grid;gap:5px;color:var(--muted)}
.mtrack{height:2px;background:var(--line);position:relative}
.mtrack i{position:absolute;top:-12px;left:0;width:26px;height:26px;border-radius:var(--btn-r);background:var(--ac);animation:kmove calc(var(--slow) + 700ms) infinite alternate;animation-play-state:paused}
.run .mtrack i{animation-play-state:running}@keyframes kmove{to{left:calc(100% - 26px)}}
.shape{display:grid;grid-template-columns:1fr 1fr;gap:clamp(36px,6vw,96px)}
.spbars{display:grid;gap:10px;margin:22px 0}.sp{display:grid;grid-template-columns:1fr 64px;align-items:center;gap:14px}.sp i{display:block;height:14px;background:var(--fg);min-width:4px}.sp span{color:var(--muted)}
.rboxes{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:22px;margin-top:22px}.rbox{display:grid;gap:6px;align-content:start}
.rbox i{display:block;aspect-ratio:1;background:var(--soft);border:1px solid var(--line);margin-bottom:10px}.rbox .t-body{font-size:14px}
.klist{list-style:none;padding:0;display:grid;max-width:960px;margin:0}.klist li{padding:22px 0;border-top:1px solid var(--line);display:grid;grid-template-columns:34px 1fr;gap:10px}
.klist li::before{content:'';width:10px;height:10px;background:var(--ac);margin-top:.5em}
.two{display:grid;grid-template-columns:1fr 1fr;gap:clamp(36px,6vw,96px)}
.kget{background:var(--fg);color:var(--bg);padding:clamp(90px,12vw,180px) clamp(20px,4vw,56px)}
.kget h2{margin:18px 0 clamp(40px,5vw,72px);max-width:12ch}
.kget-row{display:grid;grid-template-columns:1fr 1.4fr;gap:clamp(32px,5vw,80px);align-items:start}
.kget .files{font:500 14px/2 ui-monospace,monospace;text-transform:none;letter-spacing:0}
.kbtns{display:flex;gap:12px;flex-wrap:wrap;margin-top:30px}
.kbtn{display:inline-flex;align-items:center;gap:10px;height:56px;padding:0 28px;border-radius:min(var(--btn-r),999px);background:var(--bg);color:var(--fg);font:600 16px/1 var(--ui);text-decoration:none;border:0;cursor:pointer;transition:transform var(--dur) var(--ease),background var(--dur) var(--ease)}
.kbtn:hover{transform:translateY(-3px)}.kbtn.ghost{background:none;color:var(--bg);box-shadow:inset 0 0 0 1.5px var(--bg)}.kbtn svg{width:16px;height:16px}
.kget code{font-family:ui-monospace,monospace;font-size:.88em;padding:2px 6px;border-radius:6px;background:color-mix(in srgb,var(--bg) 14%,var(--fg))}
.credit{margin-top:clamp(56px,7vw,96px);max-width:72ch;font-size:14px!important;opacity:.7}
.knext{display:flex;flex-direction:column;justify-content:flex-end;gap:24px;min-height:62vh;padding:clamp(80px,10vw,140px) clamp(20px,4vw,56px) clamp(90px,10vw,120px);text-decoration:none}
.knext .nspec{transition:transform var(--slow) var(--ease)}.knext:hover .nspec{transform:translateX(18px)}.knext b{margin-left:.15em;font-weight:inherit}
@media (max-width:820px){.intro,.two,.shape,.kget-row{grid-template-columns:1fr}.trow,.mrow{grid-template-columns:1fr;gap:14px}.swatches{flex-direction:column;height:auto}.sw{min-height:112px;flex:none}.sw:hover{flex:none}.sw .role{max-height:none;opacity:1}.kmeta{flex-direction:column}.khero .kspec{font-size:clamp(3rem,calc(380vw / var(--len)),7.5rem);margin-bottom:88px;max-width:none}}
@media (prefers-reduced-motion:reduce){.js .kit [data-r]{opacity:1;transform:none}.mtrack i{animation:none}}
@media (max-width:640px){.pill{height:40px;padding:0 15px;font-size:14px}.tl{top:14px;left:14px}.tr{top:14px;right:14px}.bl{bottom:14px;left:14px}.br{bottom:14px;right:14px}#hint{display:none}}
`;

const DL = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 2v9m0 0L4 7m4 4l4-4M2 14h12"/></svg>';
const fontLinks = (list, lazy) => [...new Set([...UI_FONTS, ...list])].map(u => lazy && !UI_FONTS.includes(u)
  ? `<link rel="stylesheet" href="${CDN}${u}" media="print" onload="this.media='all'" data-kf>`
  : `<link rel="stylesheet" href="${CDN}${u}">`).join('\n');
const status = s => s.award === 'Listed' ? 'Listed on Shemoqmedi' : 'Shemoqmedi ' + s.award;
const kitFonts = k => k.fonts.map(f => f.cdn).filter(Boolean);
const zipName = s => `${s.slug}-style-kit.zip`;

function specimen({ kit: k, site: s }, big) {
  const bg = color(k, 'bg'), fg = color(k, 'fg'), d = k.type[0];
  const text = k.specimen + (k.specimen2 ? ' ' + k.specimen2 : ''), n = Math.max(text.length, 6), size = big ? `${Math.min(14, 520 / n).toFixed(2)}cqi` : `${Math.min(18, 360 / n).toFixed(2)}cqi`;
  const sw = k.colors.filter(c => c.hex.startsWith('#') && c.hex !== bg).slice(0, 7).map(c => `<span style="background:${c.hex}"></span>`).join('');
  const tag = big ? 'div' : `a href="/${s.slug}/"`;
  return `<${tag} class="spec${big ? ' big' : ''}" style="background:${bg};color:${fg}" aria-label="${esc(k.style)} specimen">
<span class="aa" style="font-family:${esc(fontOf(k, k.type.find(t => t.token === 'label' || t.token === 'body') || d).stack)}"><span>${esc(k.fonts.map(f => f.family).join(' + '))}</span><span>${esc({ both: 'light + dark', color: 'colour' }[k.scheme] || k.scheme)}</span></span>
<span class="sample" style="${esc(typeCss(k, d))}font-size:${size};color:${fg}">${esc(k.specimen)}${k.specimen2 ? `<br><span style="${esc(typeCss(k, { ...d, font: k.specimen2Font, tracking: '-0.02em', weight: 400 }))}font-size:1em">${esc(k.specimen2)}</span>` : ''}<span style="color:${color(k, 'accent')}">${/[.!]$/.test(text) ? '' : '.'}</span></span>
<span class="strip">${sw}</span></${big ? 'div' : 'a'}>`;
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
  const title = 'Shemoqmedi Styles: free style kits for Claude, from real websites';
  const desc = `${kits.length} design systems learned from sites on Shemoqmedi: fonts, colours, spacing, motion and what each site does right. Free tokens, Tailwind theme, Claude skill.`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
${seo.head({ title, desc, path: '/', image: '/og/home.png', imageAlt: 'Shemoqmedi Styles: a wall of style kits, each drawn in its own colours and type', theme: '#f6f6f4', ld: seo.homeLd({ title, desc, kits }) })}
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
${fontLinks(kits.flatMap(x => kitFonts(x.kit)), true)}
<link rel="stylesheet" href="/styles.css"></head><body class="wall">
<script>try{if(!localStorage.getItem('styles-intro'))document.body.classList.add('intro-on')}catch(e){}</script>
<canvas id="wall" aria-hidden="true"></canvas>
<div id="intro" role="dialog" aria-modal="true" aria-labelledby="intro-h"><div class="intro-in">
<span class="intro-k"><i></i>Shemoqmedi Styles</span>
<h2 id="intro-h">Download the design system of a standout site and let Claude bring it into your app<em>.</em></h2>
<div class="intro-row"><button class="intro-go" data-start>Start exploring <span>→</span></button>
<p class="intro-how">Drag the wall to look around. Click any tile to open its kit. One download, free.</p>
<span class="intro-load" id="load">Loading ${kits.length} styles</span></div></div></div>
<a class="pill tl" href="/" aria-label="Shemoqmedi Styles home"><i></i>Shemoqmedi Styles</a>
<a class="pill tr" href="https://shemoqmedi.space/submit?utm_source=styles">Submit your site</a>
<span class="pill bl" id="clock" aria-hidden="true">Tbilisi</span>
<button class="pill br" data-open>All kits</button>
<div id="tip" aria-hidden="true"></div><div id="hint" aria-hidden="true">Drag to explore · click a tile</div>
<div id="panel" tabindex="-1" role="dialog" aria-label="All style kits"><button class="pill close" data-close>Close</button>
<main class="wrap"><section class="hero"><h1>Style kits from standout sites<em>.</em></h1>
<p>Each kit reads a site from the Shemoqmedi gallery: its <strong>colours, type, spacing and motion</strong>, plus what it does right. Download it, drop the skill into Claude Code (or paste it into any AI chat) and bring the feel into your own app. Free, open source, one click.</p></section>
<div class="meta"><span>${kits.length} kits</span><span>Free</span><span>Tokens + Tailwind + Claude skill</span></div>
<section class="grid">${cards}</section></main>
<footer class="wrap">
<div><b style="color:var(--fg)">Learn the system, not the site.</b><br>Every kit describes a site its creator made and submitted to Shemoqmedi. Use the colours, type and motion as a starting point and make it your own. Never copy a logo, name, image or text.</div>
<div>Free and open source. Code MIT, kit text CC BY 4.0.<br><a href="${REPO}">Source on GitHub</a> · <a href="https://shemoqmedi.space">Shemoqmedi awards</a></div>
<div>Is your site here and you would rather it was not, or something is wrong? Email <a href="mailto:${CONTACT}">${CONTACT}</a> and we will fix or remove it.</div>
</footer></div>
<script>window.STYLE_KITS=${JSON.stringify(data).replace(/</g, '\\u003c')}</script>
<script src="/canvas.js" defer></script>
</body></html>`;
}

// ---------- write ----------
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'kits'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'styles.css'), CSS.trim() + '\n');
fs.writeFileSync(path.join(DIST, 'index.html'), indexPage());
for (const js of ['canvas.js', 'kit.js']) fs.copyFileSync(path.join(ROOT, 'site', js), path.join(DIST, js));
fs.cpSync(path.join(ROOT, 'site', 'public'), DIST, { recursive: true }); // icons + share pictures (made by scripts/og.js)
for (const x of kits) {
  const d = path.join(DIST, x.site.slug); fs.mkdirSync(d, { recursive: true });
  const next = kits[(kits.indexOf(x) + 1) % kits.length];
  fs.writeFileSync(path.join(d, 'index.html'), kitPage(x, next, { esc, day, color, fontOf, typeCss, fontLinks, kitFonts, zipName, BASE, REPO, CONTACT, DL }));
  fs.writeFileSync(path.join(d, 'DESIGN.md'), designMd(x));
  const z = makeZip(x); fs.writeFileSync(path.join(DIST, 'kits', zipName(x.site)), z);
  console.log(`${x.site.slug}: ${(z.length / 1024).toFixed(1)} KB zip`);
}
// llms.txt: a plain map for AI assistants, pointing at each kit's DESIGN.md
fs.writeFileSync(path.join(DIST, 'llms.txt'), [
  '# Shemoqmedi Styles', '',
  `> ${kits.length} free style kits learned from websites listed on Shemoqmedi (shemoqmedi.space). Each kit is a design system (colours, fonts, type scale, spacing, radius, motion) with notes on what the site does right. Point an AI coding assistant at a DESIGN.md and ask it to restyle a project in that style. Teach the system, never copy the site's logo, name, images or text.`, '',
  '## Kits', '',
  ...kits.map(({ kit: k, site: s }) => `- [${s.title} style kit: ${k.style}](${BASE}/${s.slug}/DESIGN.md): ${k.summary.split('. ')[0]}.`), '',
  '## More', '',
  `- [All kits](${BASE}/): the catalogue`, `- [Source code](${REPO}): MIT code, CC BY 4.0 kit text`, '- [Shemoqmedi](https://www.shemoqmedi.space): website awards and web design inspiration; submit a site at https://www.shemoqmedi.space/submit', '',
].join('\n'));
fs.writeFileSync(path.join(DIST, 'site.webmanifest'), JSON.stringify({ name: 'Shemoqmedi Styles', short_name: 'Styles', start_url: '/', display: 'standalone', background_color: '#f6f6f4', theme_color: '#f6f6f4',
  icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' }] }, null, 2));
fs.writeFileSync(path.join(DIST, '404.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>No kit here · Shemoqmedi Styles</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="icon" href="/icon.svg" type="image/svg+xml">
${fontLinks([])}<link rel="stylesheet" href="/styles.css"></head><body class="lost">
<main><p class="eyebrow">404</p><h1>No kit here<em>.</em></h1><p>The page moved or never existed. There are ${kits.length} kits on the wall.</p><a class="btn" href="/">Back to the wall</a></main></body></html>`);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`
  + ['/', ...kits.map(x => `/${x.site.slug}/`)].map(u => `  <url><loc>${BASE}${u}</loc></url>`).join('\n') + '\n</urlset>\n');
console.log(`built ${kits.length} kits into dist/`);
