// Search and sharing for every page, in one place: title, description, canonical, share picture,
// icons and schema.org structured data. Pages pass what is theirs; the rest is the same everywhere.
const BASE = 'https://styles.shemoqmedi.space';
const MAIN = 'https://www.shemoqmedi.space';
const ORG = { '@id': `${MAIN}/#organization` }; // the Organization on shemoqmedi.space's home page
const WEBSITE = { '@id': `${BASE}/#website` };

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// cut at a word boundary so search results never end mid-word
const clip = (s, n) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[\s,;:.\-–]+$/, '') + '…';
const json = o => JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c');

function head({ title, desc, path, image, imageAlt, type = 'website', theme, ld }) {
  const url = BASE + path, d = clip(desc, 158), img = BASE + image;
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(d)}"><link rel="canonical" href="${url}">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<meta property="og:site_name" content="Shemoqmedi Styles"><meta property="og:locale" content="en_US"><meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(d)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${img}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(imageAlt)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(d)}"><meta name="twitter:image" content="${img}"><meta name="twitter:image:alt" content="${esc(imageAlt)}">
<meta name="theme-color" content="${theme}">
<link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
<script type="application/ld+json">${json(ld)}</script>`;
}

// Home: the site, its publisher and the list of kits
function homeLd({ title, desc, kits }) {
  return { '@graph': [
    { '@type': 'WebSite', ...WEBSITE, url: `${BASE}/`, name: 'Shemoqmedi Styles', alternateName: 'Shemoqmedi style kits', description: desc, inLanguage: 'en', publisher: ORG },
    { '@type': 'Organization', ...ORG, name: 'Shemoqmedi', url: `${MAIN}/` },
    { '@type': 'CollectionPage', '@id': `${BASE}/#page`, url: `${BASE}/`, name: title, description: desc, inLanguage: 'en', isPartOf: WEBSITE,
      primaryImageOfPage: { '@type': 'ImageObject', url: `${BASE}/og/home.png`, width: 1200, height: 630 },
      mainEntity: { '@type': 'ItemList', numberOfItems: kits.length, itemListOrder: 'https://schema.org/ItemListUnordered',
        itemListElement: kits.map(({ kit: k, site: s }, i) => ({ '@type': 'ListItem', position: i + 1, url: `${BASE}/${s.slug}/`, name: `${s.title} style kit: ${k.style}` })) } },
  ] };
}

// Kit page: the kit as a free creative work based on the credited site, its download and the breadcrumb
function kitLd({ kit: k, site: s }, { title, desc, zip }) {
  const url = `${BASE}/${s.slug}/`;
  return { '@graph': [
    { '@type': ['CreativeWork', 'LearningResource'], '@id': `${url}#kit`, url, name: `${s.title} style kit: ${k.style}`, headline: title, description: desc,
      abstract: k.summary, inLanguage: 'en', learningResourceType: 'Design system', isAccessibleForFree: true,
      license: 'https://creativecommons.org/licenses/by/4.0/', publisher: ORG, isPartOf: WEBSITE,
      image: { '@type': 'ImageObject', url: `${BASE}/og/${s.slug}.png`, width: 1200, height: 630 },
      keywords: [...new Set([...k.fonts.map(f => f.family), 'design system', 'design tokens', 'Tailwind theme', 'Claude skill', `${s.title} fonts`, `${s.title} colours`])].join(', '),
      isBasedOn: [{ '@type': 'WebSite', name: s.title, url: s.url }, { '@type': 'WebPage', url: s.listingUrl, name: `${s.title} on Shemoqmedi` }],
      associatedMedia: [
        { '@type': 'MediaObject', name: `${s.title} style kit (zip)`, contentUrl: `${BASE}/kits/${zip}`, encodingFormat: 'application/zip' },
        { '@type': 'MediaObject', name: 'DESIGN.md', contentUrl: `${url}DESIGN.md`, encodingFormat: 'text/markdown' }] },
    { '@type': 'WebPage', '@id': url, url, name: title, description: desc, inLanguage: 'en', isPartOf: WEBSITE, mainEntity: { '@id': `${url}#kit` },
      breadcrumb: { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Styles', item: `${BASE}/` },
        { '@type': 'ListItem', position: 2, name: `${s.title} style kit`, item: url }] } },
  ] };
}

module.exports = { BASE, MAIN, head, homeLd, kitLd, clip };
