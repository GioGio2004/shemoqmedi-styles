// Validate kit.json files: node scripts/check-kit.js [slug ...]  (default: every kit)
// Checks the shape the build and the wall rely on, and that every font CSS URL answers on jsDelivr.
const fs = require('fs'); const path = require('path'); const https = require('https');
const ROOT = path.join(__dirname, '..');
const slugs = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(path.join(ROOT, 'kits'));
const head = u => new Promise(r => https.request(u, { method: 'HEAD' }, res => r(res.statusCode)).on('error', () => r(0)).end());
(async () => {
  let failed = 0;
  for (const slug of slugs) {
    const errs = []; let k;
    try { k = JSON.parse(fs.readFileSync(path.join(ROOT, 'kits', slug, 'kit.json'), 'utf8')); } catch (e) { console.log(`✗ ${slug}: ${e.message}`); failed++; continue; }
    for (const f of ['style', 'summary', 'scheme', 'specimen', 'colors', 'fonts', 'type', 'space', 'radius', 'line', 'shadow', 'motion', 'layout', 'right', 'careful', 'apply']) if (k[f] == null) errs.push('missing ' + f);
    const tok = t => (k.colors || []).find(c => c.token === t);
    for (const t of ['bg', 'fg', 'accent']) if (!tok(t) || !/^#[0-9a-f]{6}$/i.test(tok(t).hex)) errs.push(`colour ${t} must be a 6-digit hex`);
    for (const c of k.colors || []) if (!/^#[0-9a-f]{6}$/i.test(c.hex) && !/^rgba?\(/.test(c.hex)) errs.push(`bad colour ${c.token}: ${c.hex}`);
    if (!['dark', 'light', 'color', 'both'].includes(k.scheme)) errs.push('scheme must be dark|light|color|both');
    if ((k.specimen || '').length > 40) errs.push('specimen longer than 40 characters');
    for (const t of k.type || []) { if (!k.fonts[t.font || 0]) errs.push(`type ${t.token}: font index ${t.font} missing`); for (const f of ['token', 'use', 'size', 'weight', 'lineHeight']) if (t[f] == null) errs.push(`type ${t.token}: missing ${f}`); }
    if (!(k.motion || []).some(m => !m.token.startsWith('dur'))) errs.push('motion needs at least one easing');
    if (!(k.motion || []).some(m => m.token === 'dur')) errs.push('motion needs a "dur" token');
    if (!Array.isArray(k.space?.scale) || !k.space.scale.length) errs.push('space.scale must be a list of numbers');
    if ((k.right || []).length < 3) errs.push('right needs 3+ items');
    for (const f of k.fonts || []) {
      if (!f.cdn) { errs.push(`font ${f.family}: no cdn`); continue; }
      const code = await head('https://cdn.jsdelivr.net/npm/' + f.cdn); if (code !== 200) errs.push(`font ${f.family}: cdn ${f.cdn} -> ${code}`);
    }
    const json = JSON.stringify(k); if (/@[a-z0-9-]+\.[a-z]{2,}/i.test(json)) errs.push('looks like it contains an email address');
    if (errs.length) { failed++; console.log(`✗ ${slug}\n  - ` + errs.join('\n  - ')); } else console.log(`✓ ${slug}`);
  }
  process.exit(failed ? 1 : 0);
})();
