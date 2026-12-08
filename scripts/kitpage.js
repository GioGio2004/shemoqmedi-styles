// A kit page wears its own kit: colours, fonts, type scale, radius and motion all come from kit.json.
// Our own chrome is only the frosted corner pills, so every page reads as one catalogue.
const seo = require('./seo');

module.exports = function kitPage(x, next, h) {
  const { kit: k, site: s } = x;
  const { esc, day, color, fontOf, typeCss, fontLinks, kitFonts, zipName, BASE, REPO, CONTACT, DL } = h;

  const bg = color(k, 'bg'), fg = color(k, 'fg'), ac = color(k, 'accent');
  const T = tok => k.type.find(t => t.token === tok);
  const display = k.type[0], title = T('title') || display, lead = T('lead') || T('body') || k.type[1], body = T('body') || lead;
  const lab = T('label');
  const labelCss = lab ? typeCss(k, lab) + 'font-size:12px;line-height:1.3;'
    : `font-family:${fontOf(k, body).stack};font-size:12px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;line-height:1.3;`;
  const ease = (k.motion.find(m => m.token === 'ease-out') || k.motion.find(m => !m.token.startsWith('dur')) || { value: 'ease' }).value;
  const dur = (k.motion.find(m => m.token === 'dur') || { value: '400ms' }).value;
  const slow = (k.motion.find(m => m.token === 'dur-slow') || { value: '900ms' }).value;
  const rads = k.radius.map(r => r.value);
  const btnRad = rads.find(v => /99/.test(v)) || rads[rads.length - 1] || '0';
  const cardRad = (k.radius.find(r => /card|lg|md/.test(r.token)) || k.radius[0] || { value: '0' }).value;
  const text = (t, size) => typeCss(k, t) + (size ? `font-size:${size};` : '');
  const googleUrl = f => /Google/.test(f.source) ? `https://fonts.google.com/specimen/${f.family.replace(/ /g, '+')}` : null;
  const credit = s.creator !== s.title ? ` by ${s.creatorUrl ? `<a href="${esc(s.creatorUrl)}">${esc(s.creator)}</a>` : esc(s.creator)}` : '';

  const style = `
body.kit{--bg:${bg};--fg:${fg};--ac:${ac};--muted:color-mix(in srgb,var(--fg) 64%,var(--bg));--line:color-mix(in srgb,var(--fg) 16%,var(--bg));--soft:color-mix(in srgb,var(--fg) 6%,var(--bg));
 --ease:${ease};--dur:${dur};--slow:${slow};--btn-r:${btnRad};--card-r:${cardRad};background:var(--bg);color:var(--fg);${text(body)}font-size:17px}
.t-display{${text(display)}}
.kget{--muted:color-mix(in srgb,var(--bg) 64%,var(--fg));--line:color-mix(in srgb,var(--bg) 18%,var(--fg))}.t-title{${text(title, 'clamp(2.1rem,4.6vw,4.4rem)')}}.t-lead{${text(lead, 'clamp(1.25rem,2.1vw,1.75rem)')}}.t-body{${text(body, '17px')}line-height:1.55}.t-label{${labelCss}}`;

  const swatches = k.colors.map(c => `<button class="sw" data-copy="${esc(c.hex)}" data-done="${esc(c.name)} ${esc(c.hex)} copied" style="--c:${esc(c.hex)}">
<span class="sw-in"><span class="t-label">${esc(c.name)}</span><span class="hex">${esc(c.hex)}</span><span class="role t-body">${esc(c.role)}</span></span></button>`).join('');

  const typeRows = k.type.map(t => {
    const f = fontOf(k, t);
    return `<div class="trow" data-r><div class="tspec t-label"><b>${esc(t.token)}</b><span>${esc(f.family)} ${t.weight}${t.style ? ' ' + t.style : ''}</span><span>${esc(t.size)}</span><span>lh ${t.lineHeight} · ls ${t.tracking || 0}</span>${t.measured ? `<span>measured ${esc(t.measured)}</span>` : ''}</div>
<div class="tsample" style="${esc(text(t, `min(${t.size},13vw)`))}" data-sample data-use="${esc(t.use)}">${esc(t.use)}</div></div>`;
  }).join('');

  const fontCards = k.fonts.map(f => {
    const g = googleUrl(f);
    return `<div class="fcard" data-r><div class="aa" style="font-family:${esc(f.stack)};${f.stretch ? `font-stretch:${f.stretch};` : ''}${f.italic ? 'font-style:italic;' : ''}font-weight:${(k.type.find(t => fontOf(k, t) === f) || {}).weight || 400}">Aa</div>
<div><span class="t-label">${esc(f.role)}</span><p class="fname">${esc(f.family)}</p><p class="t-body muted">${esc(f.source)} · ${esc(f.license)}</p>${g ? `<a class="t-label link" href="${g}">Get the font ↗</a>` : ''}</div></div>`;
  }).join('');

  const motionRows = k.motion.filter(m => !m.token.startsWith('dur')).map(m => `<div class="mrow" data-r><div class="t-label"><b>${esc(m.token)}</b><span>${esc(m.value)}</span>${m.use ? `<span>${esc(m.use)}</span>` : ''}</div>
<div class="mtrack"><i style="animation-timing-function:${esc(m.value)}"></i></div></div>`).join('');
  const durs = k.motion.filter(m => m.token.startsWith('dur'));

  const maxSpace = Math.max(...k.space.scale);
  const spaceBars = k.space.scale.map(v => `<div class="sp"><i style="width:${(v / maxSpace * 100).toFixed(1)}%"></i><span class="t-label">${v}px</span></div>`).join('');
  const radiusBoxes = k.radius.map(r => `<div class="rbox"><i style="border-radius:${esc(r.value)}"></i><span class="t-label">${esc(r.token)} · ${esc(r.value)}</span><span class="t-body muted">${esc(r.use)}</span></div>`).join('');

  const rights = k.right.map(r => `<article class="right" data-r><i></i><h3 class="t-title">${esc(r.title)}</h3><p class="t-body">${esc(r.body)}</p></article>`).join('');

  const nb = color(next.kit, 'bg'), nf = color(next.kit, 'fg');
  const nd = next.kit.type[0];

  // titles aim at what people search: "<site> fonts", "<site> colours", "<site> design"
  const title_ = `${s.title} design system: fonts, colours and tokens`;
  const fams = [...new Set(k.fonts.map(f => f.family.replace(/\s*\(.*\)$/, '').replace(/ Italic$/, '')))].join(', ');
  // unique per page: site + fonts first, the style's own name last when it fits
  const base = `${s.title} fonts (${fams}), ${k.colors.length} colours, type scale and motion as a free kit for Claude, Tailwind and CSS.`;
  const more = ` ${k.style[0].toUpperCase() + k.style.slice(1)}.`;
  const desc = base.length + more.length <= 158 ? base + more : base;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
${seo.head({ title: title_, desc, path: `/${s.slug}/`, image: `/og/${s.slug}.png`, imageAlt: `${s.title} style kit: ${k.style}, shown in its own colours and type`, type: 'article', theme: bg, ld: seo.kitLd(x, { title: title_, desc, zip: zipName(s) }) })}
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
${fontLinks([...kitFonts(k), ...kitFonts(next.kit)])}
<link rel="stylesheet" href="/styles.css"><style>${style}</style>
<script>document.documentElement.classList.add('js')</script></head>
<body class="kit">
<a class="pill tl" href="/">← The wall</a>
<a class="pill tr" href="/kits/${zipName(s)}" download>${DL}Download kit</a>
<button class="pill bl" data-copy="/${s.slug}/DESIGN.md" data-done="DESIGN.md copied · paste it into Claude">Copy for Claude</button>
<a class="pill br" href="/#kits">All kits</a>

<header class="khero">
  <div class="kmeta t-label" data-r><h1>${esc(s.title)} style kit</h1><span>${esc(k.style)}</span><span>Learned from <a href="${esc(s.url)}" rel="noopener">${esc(s.title)}</a>${credit} · <a href="${esc(s.listingUrl)}">on Shemoqmedi</a></span><span>${esc(s.award)} · ${day(s.awardDate)}</span></div>
  <p class="kspec t-display" data-r style="--len:${Math.round(Math.max((k.specimen + (k.specimen2 || "")).length, 2.4 * Math.max(...(k.specimen + " " + (k.specimen2 || "")).split(/\s+/).map(w => w.length))))}">${esc(k.specimen2 ? k.specimen : k.specimen.replace(/[.!]$/, ''))}${k.specimen2 ? `<br><span style="${esc(typeCss(k, { ...display, font: k.specimen2Font, weight: 400, tracking: '-0.02em', style: 'italic' }))}font-size:1em">${esc(k.specimen2)}</span>` : ''}<span class="dot"></span></p>
  <div class="kbar">${k.colors.filter(c => c.hex !== bg && /^#/.test(c.hex)).map(c => `<i style="background:${c.hex}"></i>`).join('')}</div>
</header>

<main>
<section class="ksec intro"><span class="t-label" data-r>The idea</span><p class="t-lead" data-r>${esc(k.summary)}</p></section>

<section class="ksec"><div class="khead"><span class="t-label" data-r>What it does right</span><h2 class="t-title" data-r>Why it works</h2></div><div class="rights">${rights}</div></section>

<section class="ksec full"><div class="khead wrapk"><span class="t-label" data-r>Colour</span><h2 class="t-title" data-r>${k.colors.length} colours, each with a job</h2><p class="t-body muted" data-r>Click a colour to copy it.</p></div><div class="swatches">${swatches}</div></section>

<section class="ksec"><div class="khead"><span class="t-label" data-r>Typefaces</span><h2 class="t-title" data-r>${esc(k.fonts.map(f => f.family).join(' + '))}</h2></div><div class="fcards">${fontCards}</div></section>

<section class="ksec"><div class="khead"><span class="t-label" data-r>Type scale</span><h2 class="t-title" data-r>Try your own words</h2>
<label class="tester" data-r><span class="t-label">Type here</span><input class="t-lead" id="tester" value="" placeholder="${esc(k.specimen.replace(/[.,]$/, ''))}" autocomplete="off" spellcheck="false"></label></div><div class="trows">${typeRows}</div></section>

<section class="ksec"><div class="khead"><span class="t-label" data-r>Motion</span><h2 class="t-title" data-r>How it moves</h2><p class="t-body muted" data-r>${durs.map(d => `${esc(d.token)} ${esc(d.value)}${d.use ? ' (' + esc(d.use.toLowerCase()) + ')' : ''}`).join(' · ')}</p></div><div class="mrows">${motionRows}</div></section>

<section class="ksec"><div class="khead"><span class="t-label" data-r>Space and shape</span><h2 class="t-title" data-r>The quiet rules</h2></div>
<div class="shape"><div data-r><span class="t-label">Spacing scale · base ${esc(k.space.unit)}</span><div class="spbars">${spaceBars}</div>
<p class="t-body muted">Container ${esc(k.space.container)} · gutter ${esc(k.space.gutter)} · sections about ${esc(k.space.section)}</p></div>
<div data-r><span class="t-label">Corners, lines and depth</span><div class="rboxes">${radiusBoxes}<div class="rbox"><i style="border:${esc(k.line)};background:none;box-shadow:${esc(k.shadow)}"></i><span class="t-label">line + shadow</span><span class="t-body muted">${esc(k.line)} · ${esc(k.shadow)}</span></div></div></div></div></section>

<section class="ksec"><div class="khead"><span class="t-label" data-r>Layout</span><h2 class="t-title" data-r>How the page is built</h2></div><ul class="klist">${k.layout.map(l => `<li class="t-body" data-r>${esc(l)}</li>`).join('')}</ul></section>

<section class="ksec two"><div><div class="khead"><span class="t-label" data-r>Apply it</span><h2 class="t-title" data-r>Bring the feel home</h2></div><ol class="klist">${k.apply.map(l => `<li class="t-body" data-r>${esc(l)}</li>`).join('')}</ol></div>
<div><div class="khead"><span class="t-label" data-r>Be careful with</span><h2 class="t-title" data-r>Limits</h2></div><ul class="klist">${k.careful.map(l => `<li class="t-body" data-r>${esc(l)}</li>`).join('')}</ul></div></section>

<section class="kget"><div class="kget-in">
<span class="t-label" data-r>The kit</span><h2 class="t-display" data-r>Take the system.</h2>
<div class="kget-row" data-r><div class="files t-label">${s.slug}-style/<br>├ DESIGN.md<br>├ tokens.css<br>├ tailwind.css<br>├ tokens.json<br>└ skill/style-${s.slug}/SKILL.md</div>
<div><p class="t-body">Claude Code: copy <code>skill/style-${s.slug}</code> into your project's <code>.claude/skills/</code> and ask "apply the ${s.slug} style". Anywhere else: paste DESIGN.md into the chat.</p>
<div class="kbtns"><a class="kbtn" href="/kits/${zipName(s)}" download>${DL}Download kit</a><button class="kbtn ghost" data-copy="/${s.slug}/DESIGN.md" data-done="DESIGN.md copied · paste it into Claude">Copy for Claude</button></div></div></div>
<p class="t-body credit" data-r>${esc(s.title)} and its design belong to ${esc(s.creator)}. This kit teaches the system: never copy the logo, name, images or text. <a href="${esc(s.listingUrl)}">See it on Shemoqmedi</a> · <a href="${REPO}">Source</a> · Not happy to be here? <a href="mailto:${CONTACT}">Email us</a> and we will remove it.</p>
</div></section>

<a class="knext" href="/${next.site.slug}/" style="background:${nb};color:${nf}">
<span class="t-label" style="${esc(typeCss(next.kit, next.kit.type.find(t => t.token === 'label') || next.kit.type.find(t => t.token === 'body') || next.kit.type[1]))};font-size:12px">Next style · ${esc(next.kit.style)}</span>
<span class="nspec" style="${esc(typeCss(next.kit, nd))}font-size:clamp(3rem,9vw,8.5rem)">${esc(next.kit.specimen)}<b>→</b></span></a>
</main>
<div class="toast" id="toast"></div>
<script src="/kit.js" defer></script>
</body></html>`;
};
