# Palette recipes

Seven starting points, each measured against this repo's own `vars()` and
`contrast()` with the audit's extra checks (accent ≥ 3:1 on every surface, no
duplicate code roles). They are deliberately varied in mood rather than all
"cozy": the useful part of a recipe is the *relationship* between surfaces,
accent and code colours, which you then bend toward the user's vibe.

Copy one into `THEMES`, rename `id` and `name`, add its `CODE_EXTRA` row, then:

```powershell
npm run build
node tools/theme-audit.mjs <id> --strict
```

| id | Mood | Kind | Min contrast |
|---|---|---|---|
| `cozy-ember` | low-lit cabin, candle and wool | dark | 5.11 |
| `linen-tea` | warm paper, afternoon light | light | 4.66 |
| `fjord-frost` | cold sea light, no snowfall | dark | 4.97 |
| `rainy-window` | rain on glass, city grey-green | dark | 4.65 |
| `forest-floor` | moss, bark, dappled light | dark | 4.80 |
| `sakura-paper` | blush stationery, plum ink | light | 4.64 |
| `carbon-noir` | high contrast with no mood tax | dark | 4.73 |

If a palette fails after your edits, move the surface or the accent hue. Moving
`text` first is how a theme ends up with washed-out prose that technically passes.

---

## 1. Cozy Ember — the low-lit cabin

Warm near-black surfaces, parchment text, and an amber accent that behaves like
lamplight. The teal variable colour is the single cool signal; without it the
palette leans muddy.

```js
{
  id: 'cozy-ember', name: 'Cozy Ember', kind: 'dark',
  ui: { bg: '#17120f', surface: '#120e0c', card: '#221a15', text: '#f2e6d8', muted: '#c9b8a6', subtle: '#a89785', border: '#3a2c23', accent: '#f0a35e', accentText: '#1a120c', danger: '#e8837a', success: '#a7c08a', warning: '#e8c07a' },
  code: { bg: '#120d0a', card: '#1b1410', border: '#3a2c23', fg: '#f0e6d8', kw: '#e8826a', num: '#e9b46a', str: '#b8c98a', com: '#9a8878', ent: '#c9a3e6' }
}
```

```js
'cozy-ember': { var: '#6fb3b8', add: '#7fc4a0', del: '#d97a86' },
```

**Signature move:** a candle glow — one very soft warm radial behind the composer
or empty state. No embers drifting over the chat; that is the snow mistake in a
different hue.

## 2. Linen & Tea — warm paper, afternoon light

A daylight theme that is warm without becoming sepia. `card` is nearly white so
content still feels clean; `bg` and `surface` carry the tint.

```js
{
  id: 'linen-tea', name: 'Linen & Tea', kind: 'light',
  ui: { bg: '#f7f2e8', surface: '#efe8da', card: '#fffdf8', text: '#2c2721', muted: '#6a6156', subtle: '#7c7266', border: '#ddd3c2', accent: '#b5563a', accentText: '#ffffff', danger: '#a8321f', success: '#4a6b3a', warning: '#8a5a12' },
  code: { bg: '#f2ece0', card: '#fffdf8', border: '#ddd3c2', fg: '#2f2a24', kw: '#a63f2a', num: '#8a5a12', str: '#46663a', com: '#6f6558', ent: '#7a4a8f' }
}
```

```js
'linen-tea': { var: '#9a4a00', add: '#2f6f4f', del: '#8f2438' },
```

**Signature move:** paper grain — an SVG turbulence data URI on the body at 3–4%
opacity. Barely visible as texture, obvious as "not a screen".

## 3. Fjord Frost — cold sea light

A cold theme that is not Winter Special: teal water, slate surfaces, no midnight
navy and no falling snow. Useful when the user wants "winter" but not "holiday".

```js
{
  id: 'fjord-frost', name: 'Fjord Frost', kind: 'dark',
  ui: { bg: '#131c24', surface: '#0f1720', card: '#1b2733', text: '#e4eef4', muted: '#a9bcc8', subtle: '#8fa4b3', border: '#2a3a48', accent: '#5fd0c8', accentText: '#08171a', danger: '#e88a94', success: '#9ccfa8', warning: '#e6c98a' },
  code: { bg: '#0d151d', card: '#141f29', border: '#2a3a48', fg: '#e4eef4', kw: '#7fb6e8', num: '#6fd3c7', str: '#b9dd93', com: '#8ba0ae', ent: '#c3a8e8' }
}
```

```js
'fjord-frost': { var: '#eab57f', add: '#8fd6a8', del: '#ef9aa2' },
```

**Signature move:** a horizon glow — one wide, low-opacity teal gradient at the
top of the page, like light on water. Static; no particles.

## 4. Rainy Window — rain on glass

Blue-green surfaces with a desaturated accent. The palette is quiet on purpose;
the motion, if any, should be the only busy thing.

```js
{
  id: 'rainy-window', name: 'Rainy Window', kind: 'dark',
  ui: { bg: '#161c1e', surface: '#121719', card: '#1e2629', text: '#dbe6e4', muted: '#a3b3b0', subtle: '#8b9b98', border: '#2c383a', accent: '#7fb4c9', accentText: '#0a1416', danger: '#e58f8f', success: '#9cc3a4', warning: '#d9bb84' },
  code: { bg: '#101618', card: '#192022', border: '#2c383a', fg: '#dbe6e4', kw: '#8fbfd1', num: '#d7b98a', str: '#b9d39a', com: '#86999a', ent: '#c2a6cf' }
}
```

```js
'rainy-window': { var: '#e0996a', add: '#93c9ad', del: '#e29a9a' },
```

**Signature move:** rain streaks — two fixed layers of `repeating-linear-gradient`
at a steep angle, 4–6% opacity, animated by `translate3d` only. Never animate
`background-position`; it repaints the viewport every frame.

## 5. Forest Floor — moss and bark

Green-black with moss as the accent. The purple keyword and sky-blue entity keep
the code from turning into a single green wash.

```js
{
  id: 'forest-floor', name: 'Forest Floor', kind: 'dark',
  ui: { bg: '#1b231c', surface: '#161c17', card: '#26302a', text: '#e3e9dd', muted: '#aebaa8', subtle: '#96a390', border: '#37443a', accent: '#a8c98a', accentText: '#10170f', danger: '#e08a86', success: '#b7d29b', warning: '#dcc189' },
  code: { bg: '#131913', card: '#1d251e', border: '#37443a', fg: '#e3e9dd', kw: '#c2a1e0', num: '#dcc189', str: '#a8c98a', com: '#93a08f', ent: '#8fb8c9' }
}
```

```js
'forest-floor': { var: '#cf8f5f', add: '#93d0a5', del: '#e2958f' },
```

**Signature move:** dappled light — two large, soft radial gradients in olive and
amber at 5–8%. Gradients already look blurred; do not add `filter` for this.

## 6. Sakura Paper — blush stationery

A light theme with a coloured paper rather than a white one. Plum ink and rose
accent; the green is deliberately muted so the whole page stays soft.

```js
{
  id: 'sakura-paper', name: 'Sakura Paper', kind: 'light',
  ui: { bg: '#fbf4f4', surface: '#f6eaea', card: '#fffafa', text: '#33272b', muted: '#6f5d63', subtle: '#816e74', border: '#e6d3d6', accent: '#b04a6a', accentText: '#ffffff', danger: '#a32b3c', success: '#4f7048', warning: '#8a5a1a' },
  code: { bg: '#f7edee', card: '#fffafa', border: '#e6d3d6', fg: '#33272b', kw: '#a83a5f', num: '#8a5a1a', str: '#4f7048', com: '#7a666c', ent: '#6a4f9e' }
}
```

```js
'sakura-paper': { var: '#b0562a', add: '#2f7a6a', del: '#a32b3c' },
```

**Signature move:** a single petal wash in one corner, 4% rose, static. On light
themes, restraint reads as quality; a second effect reads as a template.

## 7. Carbon Noir — high contrast, no mood tax

The accessibility option. Near-black, near-white, one electric accent. Every
surface step is small, so the separation comes from borders and weight rather than
big luminance jumps.

```js
{
  id: 'carbon-noir', name: 'Carbon Noir', kind: 'dark',
  ui: { bg: '#0a0b0d', surface: '#070809', card: '#141619', text: '#f5f6f7', muted: '#b9bec4', subtle: '#9aa1a8', border: '#2a2e33', accent: '#7ad3ff', accentText: '#06131a', danger: '#ff6b6b', success: '#86e0a8', warning: '#ffcf7a' },
  code: { bg: '#08090a', card: '#101214', border: '#2a2e33', fg: '#f7f8f9', kw: '#ff8a80', num: '#8ecdf7', str: '#9ee6b8', com: '#a0a8b0', ent: '#c9b8ff' }
}
```

```js
'carbon-noir': { var: '#ffbd7a', add: '#86e0a8', del: '#ff9aa2' },
```

**Signature move:** none. The restraint is the point — mention that when you add
it to the README so nobody "improves" it with an aurora.

---

## Rolling your own

### Assign hues by role

| Token | Typical hue | Job |
|---|---|---|
| `bg` / `surface` / `card` | one family, ±20° | the room |
| `accent` | opposite or adjacent, saturated | the thing you click |
| `accentText` | black-ish or white | text on filled accent |
| `text` | near-neutral, 1–2 steps from paper | prose |
| `muted` / `subtle` | text hue, lighter | secondary prose |
| `border` | surface hue, +8 lightness | edges, not lines |
| `kw` | the palette's loud hue | syntax keywords |
| `num` | amber / sand | literals |
| `str` | green family | strings |
| `com` | neutral, low chroma | comments |
| `ent` | blue / purple | functions, tags, types |
| `var` | warm signal | variables, properties |
| `add` | green, separable from `str` | inserts, YAML keys |
| `del` | red/rose, separable from `kw` | deletions, markup errors |

### Checks that catch the usual mistakes

- **Accent vs surfaces.** `node tools/theme-audit.mjs <id>` reports
  `accent on bg/surface/card`. Below 3 is a fail: the accent will read as a
  slightly different grey.
- **`str` vs `add`, `kw` vs `del`.** These are the pairs that collapse. On a dark
  theme, separate them by 25+ RGB distance or by one step of lightness; on a light
  theme, lightness separation is usually enough.
- **Surface ladder.** Convert the three surfaces to HSL and compare lightness. If
  the gaps are 1–2 points, there is no ladder.
- **Text at 7:1 on `card`** is the target for prose. 4.5 is the floor, and the
  floor looks like a floor.
