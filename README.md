# Shemoqmedi Styles

Free style kits learned from standout sites: colours, type, spacing, motion and what each site does right, packed as design tokens and a Claude skill.

**[styles.shemoqmedi.space](https://styles.shemoqmedi.space)**

Every kit comes from a site submitted to [Shemoqmedi](https://shemoqmedi.space) under its Terms: Sites of the Day, Honourable Mentions, First 100 and listed sites. We read the live site's computed styles, then write down the system and the decisions that make it work.

## What's in a kit

```
<site>-style/
├ DESIGN.md       colours with roles, type scale, space, motion, layout, what it does right, how to apply it
├ tokens.css      CSS custom properties + ready .text-* classes
├ tailwind.css    Tailwind CSS v4 @theme block
├ tokens.json     design tokens (W3C format)
└ skill/style-<site>/SKILL.md   a Claude skill that applies the style to your project
```

**Claude Code:** copy `skill/style-<site>` into your project's `.claude/skills/` and ask Claude to "apply the <site> style".
**Any AI chat:** paste `DESIGN.md` and ask it to restyle your interface.
**By hand:** import `tokens.css` or `tailwind.css` and follow `DESIGN.md`.

## Learn the system, not the site

Kits describe sites their creators made. Use the system as a starting point and make it yours. Never copy a site's logo, name, illustrations, images, 3D models or text. This repo contains no screenshots, logos, favicons or font files of the listed sites; previews are drawn from the tokens with open-licence fonts.

Is your site here and you would rather it was not, or did we get something wrong? Email shemoqmedi.voloostudion@gmail.com and we will fix or remove it.

## Build it yourself

```bash
npm install
npm run build        # writes dist/: pages + one zip per kit
npm run dev          # build and serve on http://localhost:4321
```

Add a kit: put the site in `sites.json`, run `npm run extract -- <slug>` (needs Playwright; set `STYLES_CHANNEL=msedge` or `chrome` to use an installed browser) and write `kits/<slug>/kit.json` from the measured `out/<slug>/style.json`.

## Licence

Code: MIT. Kit text: CC BY 4.0, Shemoqmedi. The sites, their names and their designs belong to their creators.
