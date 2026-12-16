# Our Luna

A quiet, scroll-driven 3D lunar observatory and love letter under one shared sky, built with plain HTML, CSS, and Three.js (`three@0.160.0` ES modules).

## How to Run

Serve the project over HTTP (ES modules and textures require HTTP rather than `file://`):

```bash
python3 -m http.server 8000
```

Then open [http://localhost:8000/index.html](http://localhost:8000/index.html) in a modern browser.

## Personalizing via URL Parameters

You can prefill **The Night That Mattered** (Beat 4) and personalize the dedication and closing signature using query parameters:

- `date=YYYY-MM-DD` — Preselects a specific night (e.g. an anniversary) and lights the 3D moon to that night's real phase.
- `to=Name` — Sets the recipient's name.
- `from=Name` — Sets the sender's name.

Example:

```text
http://localhost:8000/index.html?date=2024-06-21&to=Aria&from=Ren
```

## Regenerating Textures

Derived textures (`textures/moon_color_2k.jpg`, `textures/moon_color_4k.jpg`, and `textures/normal_moon.jpg`) are generated offline from `clean_moon.jpg` using Pillow:

```bash
python3 tools/make_normal.py
```

Note: `textures/normal_moon.jpg` is derived surface relief from luminance gradients in `clean_moon.jpg`, not real LRO elevation/DEM data.

## Files Added or Changed

- `index.html` — Pinned `three@0.160.0` import map, Google Fonts (`Instrument Serif`, `IBM Plex Mono`, `Homemade Apple`), semantic 5-beat 12-column structure, loader, live date picker, accessibility metadata, and inline SVG fallback favicon.
- `style.css` — Color tokens, unified motion spec, 12-column sky-editorial layout, merged vignette/grain overlay, single-glass phase readout, line-reveal masks, desktop cursor ring, mobile-first breakpoints, and reduced-motion rules.
- `script.js` — Main ES module entrypoint tying lunar state, scroll choreography, observers, visibility pausing, and Three.js loop together.
- `js/phase.js` — Pure `getLunarState(date)`, syzygy countdowns, date formatting, and URL query parameter parser.
- `js/stars.js` — Four parallax twinkling star layers, procedural Milky Way band, and rare shooting star.
- `js/moon.js` — Progressive 2K-to-4K cross-faded moon material, derived normal map, near-side orientation, camera dolly scroll path, libration, capped drag inertia, cursor light tilt, and 3D-projected Beat 3 feature annotations.
- `js/ui.js` — Masked line-splitting helper, phase-cycling loader wipe, scroll-linked sky tint, live canvas favicon, tab-visibility title swap, magnetic dots, and desktop cursor ring.
- `tools/make_normal.py` — Offline Pillow script generating compressed 2K/4K color maps and derived normal map.
- `textures/moon_color_2k.jpg`, `textures/moon_color_4k.jpg`, `textures/normal_moon.jpg` — Generated textures.
- `README.md` — Usage, URL personalization guide, and file list.
