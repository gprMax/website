# gprMax website

Source for [gprmax.org](https://gprmax.org), built with Jekyll and
published to GitHub Pages by `.github/workflows/deploy.yml`.

## Local preview

```bash
bundle install
bundle exec jekyll serve      # http://127.0.0.1:4000
```

Requires Ruby 3.x+ (macOS system Ruby 2.6 is too old).

## Layout

| Path | Purpose |
|---|---|
| `_layouts/default.html` | Page shell — head, header, nav, container, footer, and every stylesheet/script include |
| `_includes/` | `head`, `navbar`, `footer`, `sidebar`, `pubcount` (the "more than 1,700" figure, from `_data/bib.yml`), `social` (Open Graph tags and schema.org data for every page), `thousands` (a number with separators) and `hashcmds` (colours a gprMax input file) |
| `_data/announcements.yml` | Sidebar announcements; the include shows only the last 12 months. Also the source of `feed.xml` |
| `_data/bib.yml` | `scopus.bib` date and entry count, written by the deploy workflow |
| `_data/project.yml` | Latest release and GitHub star count, written daily by `.github/scripts/collect_project.py` |
| `feed.xml` | Atom feed of the announcements, linked from every page's `<head>` |
| `downloads/` | Files a page both shows and offers for download: the quick start's `bscan.py` and `bscan.in` |
| `tools/figures/` | Scripts that make the home page's own pictures. Not published (`tools/` is excluded) |
| `css/` | `main.css` (tokens, layout, typography, sidebar, showcase), `navbar.css`, and the page-specific `usermap.css` and `bib-publication-list.css` |
| `lib/` | Self-hosted Leaflet 1.9.4 and Leaflet.markercluster 1.5.3 |
| `*.shtml` | Pages keep their historic extensions — those URLs are cited in papers |
| `404.html` | Served by GitHub Pages for any missing path |
| `sitemap.xml` | Hand-written template: `jekyll-sitemap` skips `.shtml` pages. Lists every page on the default layout unless it sets `sitemap: false` |
| `.github/workflows/stats.yml` | Daily GitHub traffic collection into `data/*.csv`, and the refresh of `_data/project.yml` |

Page behaviour is set in front matter: `body_id` (drives the active-nav
highlight via `css/navbar.css`: `home`, `about`, `publications`, `news` and
`contact` each light their own tab; any other value, such as the map's
`community-map`, lights none -- it becomes the `<body>` id, so it must not
match an element id on the page), plus the flags `gtm`, `leaflet`, `bib` and
`markercluster`, whose defaults live in `_config.yml`. Every page includes
the sidebar itself, directly after its `<h1>`.

Type sizes below body text come from the `--text-*` tokens at the top of
`css/main.css`, and running text is capped at `--measure`; use those rather
than a new literal size. A page with floated figures wraps its content in
`<div class="main-col">` so they stay in the main column below the sidebar.

Content images are WebP at twice their display size, with `width` and
`height` attributes and `loading="lazy"` unless they are at the top of the
page.

## Home page

The home page is the one page whose top is not an `<h1>` and a lede. It
passes `get=false` to the sidebar include, because its hero already
carries the install command and the links of the "Get gprMax" panel.

- **Hero animation.** gprMax output, not an illustration.
  `tools/figures/hero_wavefield.py --work DIR` runs the model and
  `tools/figures/render_hero.py --work DIR` writes
  `images/hero/wavefield-{light,dark}.{webm,mp4,webp}`; both need gprMax,
  and the second needs `ffmpeg`. `js/hero.js` fetches the video for the
  current theme after the page has loaded, and does not start it for a
  reader who asked for reduced motion or data saving: they get the poster
  and a play button.
- **Quick start.** `downloads/bscan.py` and `downloads/bscan.in` are one
  model written both ways gprMax accepts, the Python API and an input file
  of hash commands. The page includes each from the file itself, so what
  is shown, what is downloaded and what was run cannot drift apart. Both
  were run in gprMax 4.0.2 and gave bit-identical output; the plot beside
  them is that output, drawn by
  `tools/figures/render_bscan.py bscan_merged.h5`. Change either file and
  run both again, then redraw the plot. The toggle sets `data-input` on
  the section and `css/main.css` hides whatever is marked `data-for` the
  other format; without JavaScript both show.
- **Showcase.** Each card has an address (`/#rimfax`), and the filter is
  built from the cards' own category pills, so a new card or category
  needs no other edit (`js/showcase.js`).
- **Examples.** Thumbnails in `images/examples/` are cropped from the
  documentation's own figures (`images_shared/` in the gprMax repository)
  and each card links to that example in the docs.
- **Link preview.** `images/social-card.png` is a screenshot of
  `tools/figures/social-card.html`, which reads the logo, the font and the
  hero poster from the site.

Copy buttons anywhere are a `<button class="copy-btn" data-copy="#id" hidden>`
plus `js/copy.js`, which reveals them when the browser can copy.

## Notes

- `scopus.bib` is a **published runtime asset** — `js/gprMaxBib.js` fetches it
  in the browser. Do not add it to `exclude`.
- `users/pins.geojson` is the minimised, published pin set the maps fetch;
  `tools/minimise_pins.py` regenerates it from the gitignored
  `users/pins.source.geojson`.
- The sidebar's mini map loads Leaflet on demand (`js/usage-map.js`), so
  only `usermap.shtml` sets `leaflet: true`.
- Third-party libraries: Leaflet is self-hosted under `lib/`; jQuery,
  DataTables and Chart.js (publications page only) load from their CDNs,
  version-pinned with integrity hashes in `_layouts/default.html`.
- The traffic collector needs the `GH_TRAFFIC_TOKEN` secret: a fine-grained
  PAT with *Repository metrics: read*. The default `GITHUB_TOKEN` cannot read
  the traffic endpoints.
