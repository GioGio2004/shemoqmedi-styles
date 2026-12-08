// Shemoqmedi Styles: an endless, draggable wall of style tiles seen through a soft lens.
// Every tile is drawn here from a kit's own tokens (colours, fonts, type, motion): no screenshots, no logos.
// WebGL2 renders the wall with a lens warp and edge blur (mipmap LOD); without WebGL2 the plain list shows.
(() => {
  const KITS = window.STYLE_KITS || [];
  const root = document.documentElement;
  const canvas = document.getElementById('wall');
  const gl = canvas && canvas.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false });
  if (!gl || !KITS.length) { root.classList.add('nogl'); return; }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TW = 560, TH = 420;                 // drawing space of a tile
  const SC = Math.min(innerWidth, innerHeight) < 700 ? 0.6 : 0.8, TXW = Math.round(TW * SC), TXH = Math.round(TH * SC); // texture size per tile (a layer of a 2D array texture)
  const VARIANTS = ['hero', 'palette', 'glyph', 'ui', 'motion', 'ladder'];
  // three tiles per kit: its specimen plus two other kinds, rotated so the wall stays varied
  const OTHERS = [1, 2, 3, 4, 5];
  const TILES = []; KITS.forEach((_, k) => { TILES.push({ k, v: 0 }, { k, v: OTHERS[k % 5] }, { k, v: OTHERS[(k + 2) % 5] }); });

  // ---------- colour + type helpers ----------
  const hexRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return [128, 128, 128]; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const lum = h => { const [r, g, b] = hexRgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const on = h => lum(h) > 0.4 ? '#0b0b0b' : '#f7f6f2';
  const col = (k, t) => (k.colors.find(c => c.token === t) || {}).hex;
  const solid = k => k.colors.filter(c => /^#[0-9a-f]{6}$/i.test(c.hex));
  const em = (v, size) => { const n = parseFloat(v); return isNaN(n) ? 0 : String(v).endsWith('em') ? n * size : n; };
  const px = s => { const v = String(s); const m = v.match(/clamp\([^,]+,[^,]+,\s*([\d.]+)(rem|px)\)/); if (m) return m[2] === 'rem' ? +m[1] * 16 : +m[1]; const n = parseFloat(v); return v.endsWith('rem') ? n * 16 : n; };
  const fontOf = (k, t) => k.fonts[t.font] || k.fonts[0];
  const typ = (k, token) => k.type.find(t => t.token === token);
  function setType(ctx, k, t, size, over = {}) {
    const f = fontOf(k, over.font != null ? { font: over.font } : t);
    const style = over.style || t.style || (f.italic ? 'italic' : 'normal');
    const weight = over.weight || t.weight || 400;
    ctx.font = `${style} ${weight} ${size}px ${f.stack}`;
    if ('fontStretch' in ctx) ctx.fontStretch = (t.stretch || f.stretch) ? 'extra-condensed' : 'normal';
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${em(over.tracking != null ? over.tracking : t.tracking, size)}px`;
    return t.transform === 'uppercase';
  }
  function lines(ctx, text, maxW) {
    const out = []; let cur = '';
    for (const w of text.split(' ')) { const next = cur ? cur + ' ' + w : w; if (cur && ctx.measureText(next).width > maxW) { out.push(cur); cur = w; } else cur = next; }
    if (cur) out.push(cur); return out;
  }
  function label(ctx, k, text, x, y, color, size = 15, align = 'left') {
    const t = typ(k, 'label') || typ(k, 'body') || k.type[k.type.length - 1];
    const up = setType(ctx, k, t, size, { weight: 500, tracking: t.transform === 'uppercase' ? t.tracking : '0.02em' });
    ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'; ctx.fillText(up ? text.toUpperCase() : text, x, y); ctx.textAlign = 'left';
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  const radiusOf = (k, small) => { const r = k.radius.map(r => r.value); const pick = small ? r[0] : (r.find(v => v.includes('999') || v.includes('99px')) || r[r.length - 1]); return Math.min(parseFloat(pick) || 0, 999); };

  // ---------- the six tile kinds ----------
  const draw = {
    hero(ctx, k) {
      const bg = col(k, 'bg'), fg = col(k, 'fg'), ac = col(k, 'accent'); const d = k.type[0];
      ctx.fillStyle = bg; ctx.fillRect(0, 0, TW, TH);
      label(ctx, k, k.fonts.map(f => f.family).join(' + '), 36, 52, fg + 'aa', 15);
      const text = k.specimen + (k.specimen2 ? ' ' + k.specimen2 : '');
      let size = 150, ls;
      for (; size > 30; size -= 4) {
        const up = setType(ctx, k, d, size); const t = up ? text.toUpperCase() : text;
        ls = lines(ctx, t, TW - 72); if (ls.length <= 3 && ls.length * size * Math.max(+d.lineHeight, 0.85) < TH - 150 && ls.every(l => ctx.measureText(l).width <= TW - 72)) break;
      }
      const lh = size * Math.max(+d.lineHeight, 0.86); let y = TH - 44 - (ls.length - 1) * lh;
      ls.forEach((l, i) => {
        const serif = k.specimen2 && i === ls.length - 1 && !k.specimen.includes(l);
        setType(ctx, k, d, size, serif ? { font: k.specimen2Font, weight: 400, tracking: '-0.02em' } : {});
        const lastLine = i === ls.length - 1, txt = lastLine ? l.replace(/[.!]$/, '') : l;
        ctx.fillStyle = fg; ctx.fillText(txt, 36, y);
        if (lastLine) { const w = ctx.measureText(txt).width; ctx.fillStyle = ac; ctx.fillRect(36 + w + size * 0.06, y - size * 0.14, size * 0.13, size * 0.13); }
        y += lh;
      });
    },
    palette(ctx, k) {
      const cs = solid(k).slice(0, 6); const w = TW / cs.length;
      cs.forEach((c, i) => {
        ctx.fillStyle = c.hex; ctx.fillRect(Math.floor(i * w), 0, Math.ceil(w) + 1, TH);
        const ink = on(c.hex);
        ctx.save(); ctx.translate(i * w + 30, TH - 30); ctx.rotate(-Math.PI / 2);
        label(ctx, k, c.name, 0, 0, ink, 17); label(ctx, k, c.hex.toUpperCase(), 0, 22, ink + 'b0', 14); ctx.restore();
      });
    },
    glyph(ctx, k) {
      const paper = col(k, 'paper') || col(k, 'fg'), ink = col(k, 'ink') || (lum(paper) > 0.4 ? (lum(col(k, 'bg')) < 0.4 ? col(k, 'bg') : '#111') : col(k, 'bg'));
      ctx.fillStyle = paper; ctx.fillRect(0, 0, TW, TH);
      const d = k.type[0], f = fontOf(k, d);
      setType(ctx, k, d, 250, { tracking: '-0.02em' });
      ctx.fillStyle = ink; ctx.fillText(d.transform === 'uppercase' ? 'AG' : 'Ag', 30, TH - 70);
      ctx.fillStyle = col(k, 'accent'); ctx.beginPath(); ctx.arc(TW - 52, 56, 14, 0, Math.PI * 2); ctx.fill();
      label(ctx, k, f.family, 36, TH - 30, ink, 17);
      label(ctx, k, `${d.weight}${f.stretch ? ' · width ' + f.stretch : ''}${f.italic ? ' · italic' : ''}`, TW - 36, TH - 30, ink + '99', 15, 'right');
    },
    ui(ctx, k) {
      const bg = col(k, 'bg'), fg = col(k, 'fg'), ac = col(k, 'accent'); const r = radiusOf(k);
      const surf = col(k, 'surface') || col(k, 'bg-deep') || col(k, 'paper-deep') || col(k, 'paper') || fg;
      ctx.fillStyle = bg; ctx.fillRect(0, 0, TW, TH);
      ctx.fillStyle = fg + '22'; ctx.fillRect(36, 76, TW - 72, 1);
      label(ctx, k, 'Index', 36, 58, fg, 15); label(ctx, k, 'Work   About', TW - 36, 58, fg + 'aa', 15, 'right');
      const t = typ(k, 'title') || k.type[0]; setType(ctx, k, t, 58);
      ctx.fillStyle = fg; ctx.fillText(t.transform === 'uppercase' ? 'MAKE IT YOURS' : 'Make it yours', 36, 160);
      const b = typ(k, 'body') || typ(k, 'lead') || k.type[k.type.length - 1]; setType(ctx, k, b, 19, { weight: 400 });
      ctx.fillStyle = fg + 'b8'; ctx.fillText('Tokens, type and motion from one system.', 36, 200);
      // primary button: fg on bg keeps contrast for every kit; the accent marks it
      const br = Math.min(r, 26); roundRect(ctx, 36, 236, 190, 52, br); ctx.fillStyle = fg; ctx.fill();
      label(ctx, k, 'Get started', 131, 268, bg, 16, 'center');
      roundRect(ctx, 242, 236, 150, 52, br); ctx.strokeStyle = fg + '66'; ctx.lineWidth = 1.5; ctx.stroke();
      label(ctx, k, 'Learn more', 317, 268, fg, 16, 'center');
      ctx.fillStyle = ac; ctx.beginPath(); ctx.arc(TW - 58, 262, 9, 0, Math.PI * 2); ctx.fill();
      // a card
      const cr = Math.min(radiusOf(k, true) * 1.4, 28); roundRect(ctx, 36, 318, TW - 72, 70, cr); ctx.fillStyle = surf === bg ? fg + '12' : surf; ctx.fill();
      const ink = on(surf === bg ? bg : surf); ctx.fillStyle = ac; ctx.fillRect(58, 346, 14, 14);
      label(ctx, k, 'Card title', 88, 359, ink, 16); label(ctx, k, 'Open →', TW - 58, 359, ink + 'aa', 15, 'right');
    },
    motion(ctx, k) {
      const bg = col(k, 'bg-deep') || col(k, 'bg'), fg = col(k, 'fg'), ac = col(k, 'accent');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, TW, TH);
      const ease = k.motion.find(m => m.value.startsWith('cubic')) || k.motion[0];
      const p = (ease.value.match(/[-\d.]+/g) || [0.25, 0.1, 0.25, 1]).map(Number);
      const x0 = 56, y0 = TH - 96, w = TW - 112, h = TH - 200;
      ctx.strokeStyle = fg + '26'; ctx.lineWidth = 1; ctx.strokeRect(x0, y0 - h, w, h);
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x0 + w * i / 4, y0); ctx.lineTo(x0 + w * i / 4, y0 - h); ctx.stroke(); }
      ctx.strokeStyle = fg; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(x0 + p[0] * w, y0 - p[1] * h, x0 + p[2] * w, y0 - p[3] * h, x0 + w, y0 - h); ctx.stroke();
      ctx.fillStyle = ac; ctx.beginPath(); ctx.arc(x0 + w, y0 - h, 11, 0, Math.PI * 2); ctx.fill();
      label(ctx, k, ease.value === 'ease' ? 'ease' : ease.value.replace('cubic-bezier', 'bezier'), x0, 56, fg, 16);
      const durs = k.motion.filter(m => m.token.startsWith('dur')).map(m => m.value).join(' · ');
      label(ctx, k, durs, x0, TH - 50, fg + 'aa', 15); label(ctx, k, 'motion', TW - 56, TH - 50, fg + 'aa', 15, 'right');
    },
    ladder(ctx, k) {
      const paper = col(k, 'paper') || col(k, 'surface') || col(k, 'fg'); const ink = col(k, 'ink') || (lum(paper) > 0.4 ? '#121212' : '#f5f5f5');
      ctx.fillStyle = paper; ctx.fillRect(0, 0, TW, TH);
      const ts = k.type.slice(0, 5); const max = Math.max(...ts.map(t => px(t.size)));
      const sizes = ts.map(t => Math.max(14, px(t.size) / max * 96));
      const total = sizes.reduce((a, s) => a + s * 1.05, 0); const pad = Math.max(10, (TH - 70 - total) / (ts.length + 1));
      let y = 40 + pad;
      ts.forEach((t, i) => {
        y += sizes[i] * 0.9; const up = setType(ctx, k, t, sizes[i]); const name = t.token.charAt(0).toUpperCase() + t.token.slice(1);
        ctx.fillStyle = ink; ctx.fillText(up ? name.toUpperCase() : name, 36, y);
        label(ctx, k, `${Math.round(px(t.size))} / ${t.weight}`, TW - 36, y, ink + '88', 14, 'right');
        y += sizes[i] * 0.15 + pad;
      });
      ctx.fillStyle = col(k, 'accent'); ctx.fillRect(36, 30, 26, 6);
    },
  };

  // ---------- atlas ----------
  async function loadFonts() {
    // kit stylesheets load without blocking the page: wait for them (or 4s) before asking for the faces
    await Promise.race([Promise.all([...document.querySelectorAll('link[data-kf]')].map(l => l.sheet && l.media === 'all' ? 0 : new Promise(r => { l.addEventListener('load', r); l.addEventListener('error', r); }))), new Promise(r => setTimeout(r, 4000))]);
    const loads = [];
    for (const k of KITS) for (const t of k.type) {
      const f = fontOf(k, t); loads.push(document.fonts.load(`${t.style || (f.italic ? 'italic' : 'normal')} ${t.weight} 40px ${f.stack}`, 'AgSM'));
    }
    for (const k of KITS) if (k.specimen2) loads.push(document.fonts.load(`italic 400 40px ${k.fonts[k.specimen2Font].stack}`));
    let done = 0; loads.forEach(p => p.finally(() => { done++; window.dispatchEvent(new CustomEvent('styles-progress', { detail: done / loads.length })); }));
    await Promise.race([Promise.allSettled(loads), new Promise(r => setTimeout(r, 6000))]);
  }
  function drawTile(ctx, t) {
    const k = KITS[t.k]; ctx.save(); ctx.setTransform(SC, 0, 0, SC, 0, 0); ctx.beginPath(); ctx.rect(0, 0, TW, TH); ctx.clip();
    try { draw[VARIANTS[t.v]](ctx, k); } catch (e) { ctx.fillStyle = col(k, 'bg'); ctx.fillRect(0, 0, TW, TH); }
    ctx.restore();
  }

  // ---------- layout of the endless wall: a 6x5 block that repeats, no neighbours from the same kit ----------
  const BX = Math.min(10, Math.max(5, Math.ceil(Math.sqrt(TILES.length * 1.4)))), BY = Math.max(3, Math.ceil(TILES.length / BX));
  function makeBlock() {
    // depth-first fill, row by row: no two neighbours (the block wraps) share a kit; first try also keeps the kinds apart
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const N = BX * BY, per = Math.ceil(N / TILES.length);
    for (const strict of [true, false]) {
      const g = new Array(N), used = new Array(TILES.length).fill(0); let steps = 0;
      const clash = (a, i) => { const x = i % BX, y = (i / BX) | 0; const nb = [];
        if (x > 0) nb.push(g[i - 1]); if (x === BX - 1) nb.push(g[i - BX + 1]); if (y > 0) nb.push(g[i - BX]); if (y === BY - 1) nb.push(g[x]);
        return nb.some(n => n && (n.k === a.k || (strict && n.v === a.v))); };
      const fill = i => { if (i === N) return true; if (++steps > 150000) return false;
        const order = TILES.map((_, j) => j).sort(() => rnd() - 0.5);
        for (const j of order) { if (used[j] >= per || clash(TILES[j], i)) continue; used[j]++; g[i] = j; if (fill(i + 1)) return true; used[j]--; g[i] = undefined; }
        return false; };
      const gt = g; const ok = (() => { const r = fill(0); return r; })();
      if (ok) return gt.map(j => ({ ...TILES[j], layer: j }));
    }
    return Array.from({ length: N }, (_, i) => ({ ...TILES[i % TILES.length], layer: i % TILES.length }));
  }
  const block = makeBlock();
  const map = new Float32Array(BX * BY); block.forEach((c, i) => (map[i] = c.layer));

  // ---------- GL ----------
  const VS = `#version 300 es
  in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
  const FS = `#version 300 es
  precision highp float;
  uniform vec2 uRes; uniform float uDpr; uniform vec2 uOff; uniform vec2 uVel;
  uniform vec2 uCell; uniform float uGap; uniform float uRad; uniform vec2 uLens;
  uniform highp sampler2DArray uAtlas; uniform vec2 uGrid; uniform vec2 uBlock; uniform float uMap[${BX * BY}];
  uniform vec2 uHover; uniform float uHoverT; uniform float uIntro; uniform vec3 uBg; uniform float uTexW;
  out vec4 o;
  float sdBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  void main(){
    vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;      // css px, top-left origin
    vec2 c = (p - .5 * uRes) / (.5 * uRes);                                    // -1..1
    float sp = length(uVel);
    float ky = uLens.y + min(abs(uVel.y) * .006, .1), kx = uLens.x + min(abs(uVel.x) * .004, .06);
    vec2 w = vec2(c.x * (1. - kx * c.y * c.y) * (1. - .03 * c.x * c.x), c.y * (1. - ky * c.y * c.y) * (1. - .02 * c.x * c.x));
    // the intro: the wall settles out of a deeper lens
    w *= mix(.82, 1., uIntro);
    vec2 world = uOff + w * .5 * uRes + .5 * uRes;
    vec2 cell = floor(world / uCell);
    vec2 size = uCell - uGap;
    vec2 local = world - cell * uCell - .5 * uGap;
    float edge = smoothstep(.62, 1.08, abs(c.y)) + .3 * smoothstep(.82, 1.15, abs(c.x));
    float blur = clamp(edge * (.75 + min(sp * .03, .9)) + min(sp * .006, .18), 0., 1.7);
    float hov = (cell == uHover) ? uHoverT : 0.;
    vec2 lc = (local - .5 * size) / (1. + .035 * hov) + .5 * size;           // hovered tile leans in
    float d = sdBox(local - .5 * size, .5 * size, uRad);
    float aa = .75 / uDpr + blur * 4.;
    float mask = 1. - smoothstep(-aa, aa, d);
    vec2 bc = cell - uBlock * floor(cell / uBlock);
    float idx = uMap[int(bc.y * uBlock.x + bc.x)];
    float lod = blur * 1.5 + log2(max(uTexW / (size.x * uDpr), 1.));
    vec2 uv = clamp(lc / size, 0., 1.);
    vec3 tex = textureLod(uAtlas, vec3(uv, idx), lod).rgb;
    tex = mix(tex, tex * 1.04 + .015, hov);
    vec3 col = mix(uBg, tex, mask);
    col = mix(col, uBg, clamp(edge * .16, 0., .3));                         // milky lens edge
    o = vec4(col, 1.);
  }`;
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  let prog;
  try { prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); } catch (e) { console.warn(e); root.classList.add('nogl'); return; }
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}; for (const n of ['uRes', 'uDpr', 'uOff', 'uVel', 'uCell', 'uGap', 'uRad', 'uLens', 'uAtlas', 'uGrid', 'uBlock', 'uMap', 'uHover', 'uHoverT', 'uIntro', 'uBg', 'uTexW']) U[n] = gl.getUniformLocation(prog, n);
  gl.uniform1fv(U.uMap, map); gl.uniform2f(U.uGrid, 1, 1); gl.uniform2f(U.uBlock, BX, BY); gl.uniform1i(U.uAtlas, 0); gl.uniform1f(U.uTexW, TXW);
  gl.uniform3f(U.uBg, 0.965, 0.965, 0.957);

  // ---------- state ----------
  let W = 0, H = 0, dpr = 1, cellW = 0, cellH = 0, gap = 20, rad = 26;
  const off = { x: 0, y: 0 }, target = { x: 0, y: 0 }, vel = { x: 0, y: 0 };
  let hover = { x: -1e6, y: -1e6 }, hoverT = 0, intro = reduce ? 1 : 0, ready = false, dirty = true;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); gl.viewport(0, 0, canvas.width, canvas.height);
    const cols = W < 640 ? 1.55 : W < 1000 ? 2.6 : 4.05;
    gap = W < 640 ? 12 : 20; rad = W < 640 ? 18 : 26;
    cellW = Math.round(W / cols); cellH = Math.round((cellW - gap) * TH / TW + gap);
    dirty = true;
  }
  resize(); addEventListener('resize', resize);
  // start with the wall centred between tiles, like a table you lean over
  off.x = target.x = cellW * BX * 40 - (W - Math.floor(W / cellW) * cellW) / 2 + cellW * 0.5;
  off.y = target.y = cellH * BY * 40 + cellH * 0.35;

  // the same lens in JS, so a click lands on the tile you see
  function pick(cx, cy) {
    const c = [(cx - W / 2) / (W / 2), (cy - H / 2) / (H / 2)];
    const ky = 0.16 + Math.min(Math.abs(vel.y) * .006, .1), kx = 0.1 + Math.min(Math.abs(vel.x) * .004, .06);
    let w = [c[0] * (1 - kx * c[1] * c[1]) * (1 - .03 * c[0] * c[0]), c[1] * (1 - ky * c[1] * c[1]) * (1 - .02 * c[0] * c[0])];
    const s = 0.82 + 0.18 * intro; w = [w[0] * s, w[1] * s];
    const wx = off.x + w[0] * W / 2 + W / 2, wy = off.y + w[1] * H / 2 + H / 2;
    const cell = { x: Math.floor(wx / cellW), y: Math.floor(wy / cellH) };
    const lx = wx - cell.x * cellW - gap / 2, ly = wy - cell.y * cellH - gap / 2;
    const inside = lx >= 0 && ly >= 0 && lx <= cellW - gap && ly <= cellH - gap;
    const bx = ((cell.x % BX) + BX) % BX, by = ((cell.y % BY) + BY) % BY;
    return { cell, inside, tile: block[by * BX + bx] };
  }

  // ---------- input ----------
  const tip = document.getElementById('tip'), hint = document.getElementById('hint');
  let down = null, moved = 0, last = null, flick = { x: 0, y: 0 };
  canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; last = { x: e.clientX, y: e.clientY, t: performance.now() }; moved = 0; flick = { x: 0, y: 0 }; canvas.setPointerCapture(e.pointerId); root.classList.add('dragging'); });
  canvas.addEventListener('pointermove', e => {
    if (down) {
      const dx = e.clientX - last.x, dy = e.clientY - last.y, now = performance.now(), dt = Math.max(now - last.t, 1);
      target.x -= dx; target.y -= dy; moved += Math.abs(dx) + Math.abs(dy);
      flick = { x: dx / dt * 16, y: dy / dt * 16 }; last = { x: e.clientX, y: e.clientY, t: now };
      if (moved > 14) { hint && hint.classList.add('gone'); tip.classList.remove('on'); }
    } else hoverAt(e.clientX, e.clientY);
    dirty = true;
  });
  const end = e => {
    if (!down) return; root.classList.remove('dragging');
    if (moved < 14 && e.type === 'pointerup') { const h = pick(e.clientX, e.clientY); if (h.inside) location.href = '/' + KITS[h.tile.k].slug + '/'; }
    else if (!reduce) { target.x -= flick.x * 14; target.y -= flick.y * 14; }
    down = null; dirty = true;
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { if (!down) { hover = { x: -1e6, y: -1e6 }; tip.classList.remove('on'); dirty = true; } });
  addEventListener('wheel', e => { if (document.body.classList.contains('open')) return; e.preventDefault(); target.x += e.deltaX; target.y += e.deltaY; hint && hint.classList.add('gone'); dirty = true; }, { passive: false });
  addEventListener('keydown', e => {
    if (document.body.classList.contains('open')) return;
    const step = { ArrowLeft: [-cellW, 0], ArrowRight: [cellW, 0], ArrowUp: [0, -cellH], ArrowDown: [0, cellH] }[e.key];
    if (step) { target.x += step[0]; target.y += step[1]; dirty = true; }
  });
  function hoverAt(x, y) {
    const h = pick(x, y);
    if (!h.inside || !h.tile) { hover = { x: -1e6, y: -1e6 }; tip.classList.remove('on'); canvas.style.cursor = ''; return; }
    if (h.cell.x !== hover.x || h.cell.y !== hover.y) { hover = h.cell; hoverT = 0; const k = KITS[h.tile.k]; tip.innerHTML = `<b>${k.style}</b><span>${k.title} · click to open the kit</span>`; }
    tip.style.transform = `translate(${x + 18}px, ${y + 18}px)`; tip.classList.add('on'); canvas.style.cursor = 'pointer';
  }

  // ---------- loop: draws only while something moves ----------
  let prev = performance.now();
  function frame(now) {
    const dt = Math.min((now - prev) / 16.67, 3); prev = now;
    const ease = reduce ? 1 : 1 - Math.pow(1 - 0.12, dt);
    const nx = off.x + (target.x - off.x) * ease, ny = off.y + (target.y - off.y) * ease;
    vel.x = vel.x * 0.8 + (nx - off.x) / dt * 0.2; vel.y = vel.y * 0.8 + (ny - off.y) / dt * 0.2;
    off.x = nx; off.y = ny;
    if (ready && started && intro < 1) { intro = Math.min(1, intro + 0.018 * dt); dirty = true; }
    const hT = hover.x > -1e5 ? 1 : 0; if (Math.abs(hoverT - hT) > 0.001) { hoverT += (hT - hoverT) * Math.min(0.2 * dt, 1); dirty = true; }
    const moving = Math.abs(target.x - off.x) + Math.abs(target.y - off.y) > 0.05 || Math.abs(vel.x) + Math.abs(vel.y) > 0.02;
    if (ready && (dirty || moving)) {
      const ie = 1 - Math.pow(1 - intro, 3);
      gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uDpr, dpr); gl.uniform2f(U.uOff, off.x, off.y); gl.uniform2f(U.uVel, vel.x, vel.y);
      gl.uniform2f(U.uCell, cellW, cellH); gl.uniform1f(U.uGap, gap); gl.uniform1f(U.uRad, rad); gl.uniform2f(U.uLens, 0.1, 0.16);
      gl.uniform2f(U.uHover, hover.x, hover.y); gl.uniform1f(U.uHoverT, hoverT); gl.uniform1f(U.uIntro, ie);
      gl.drawArrays(gl.TRIANGLES, 0, 3); dirty = false;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // the wall waits for the intro to be closed before it settles in
  let started = !document.body.classList.contains('intro-on');
  addEventListener('styles-start', () => { started = true; if (ready) { intro = reduce ? 1 : 0; dirty = true; } });
  loadFonts().then(() => {
    const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, TXW, TXH, TILES.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const cv = document.createElement('canvas'); cv.width = TXW; cv.height = TXH; const ctx = cv.getContext('2d', { willReadFrequently: false });
    TILES.forEach((t, i) => { ctx.clearRect(0, 0, TXW, TXH); drawTile(ctx, t); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, TXW, TXH, 1, gl.RGBA, gl.UNSIGNED_BYTE, cv); });
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    ready = true; dirty = true; root.classList.add('ready'); window.dispatchEvent(new Event('styles-ready'));
  });
})();

// corner clock + the list panel
(() => {
  const clock = document.getElementById('clock');
  const tick = () => { if (clock) clock.textContent = 'Tbilisi ' + new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Tbilisi', hour12: false }); };
  tick(); setInterval(tick, 1000);
  const body = document.body;
  const open = v => { body.classList.toggle('open', v); if (v) document.getElementById('panel').focus(); };
  document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => open(true)));
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => open(false)));
  addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
  if (location.hash === '#kits') open(true);

  // first visit: one sentence, then the wall
  const intro = document.getElementById('intro'), load = document.getElementById('load');
  const start = () => {
    if (!body.classList.contains('intro-on')) return;
    try { localStorage.setItem('styles-intro', '1'); } catch (e) {}
    intro.classList.add('out'); window.dispatchEvent(new Event('styles-start'));
    setTimeout(() => { body.classList.remove('intro-on'); intro.classList.remove('out'); }, 700);
  };
  document.querySelectorAll('[data-start]').forEach(b => b.addEventListener('click', start));
  addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'Enter') start(); });
  if (body.classList.contains('intro-on')) document.querySelector('[data-start]').focus();
  addEventListener('styles-progress', e => { if (load) load.textContent = 'Loading styles ' + Math.round(e.detail * 100) + '%'; });
  addEventListener('styles-ready', () => { if (load) load.textContent = (window.STYLE_KITS || []).length + ' styles ready'; });
})();
