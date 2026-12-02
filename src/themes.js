/*
 * Sarvam Indus Enhancer — theme catalogue.
 * Each theme re-skins the whole Indus UI (tatva + shadcn tokens) and its Shiki code blocks.
 * Exposed as globals so both the content script and the popup can use it.
 */
(function () {
  'use strict';

  const INDUS_LIGHT = {
    id: 'indus-light', name: 'Indus Light', kind: 'light',
    ui: { bg: '#f7f5f3', surface: '#f5f5f5', card: '#ffffff', text: '#141414', muted: '#525252', subtle: '#6b6b6b', border: '#e6e6e6', accent: '#516cdc', accentText: '#ffffff', danger: '#b81514', success: '#5c8a2a', warning: '#8a6418' },
    code: { bg: '#f5f5f5', card: '#ffffff', border: '#e6e6e6', fg: '#1f2328', kw: '#c9252d', num: '#0550ae', str: '#0a3069', com: '#57606a', ent: '#8250df' }
  };

  const INDUS_DARK = {
    id: 'indus-dark', name: 'Indus Dark', kind: 'dark',
    ui: { bg: '#121212', surface: '#181818', card: '#242424', text: '#e4e4e4', muted: '#a3a3a3', subtle: '#8f8f8f', border: '#343434', accent: '#8b9cf7', accentText: '#121212', danger: '#f85149', success: '#3fb981', warning: '#d29922' },
    code: { bg: '#0d1117', card: '#161b22', border: '#30363d', fg: '#e6edf3', kw: '#ff7b72', num: '#79c0ff', str: '#a5d6ff', com: '#8b949e', ent: '#d2a8ff' }
  };

  const THEMES = [
    { id: 'auto', name: 'Auto (System)', kind: 'system', auto: true },
    INDUS_LIGHT,
    INDUS_DARK,
    {
      id: 'catppuccin-latte', name: 'Catppuccin Latte', kind: 'light',
      ui: { bg: '#eff1f5', surface: '#e6e9ef', card: '#ffffff', text: '#4c4f69', muted: '#5c5f77', subtle: '#6c6f85', border: '#ccd0da', accent: '#8839ef', accentText: '#ffffff', danger: '#d20f39', success: '#40a02b', warning: '#df8e1d' },
      code: { bg: '#e6e9ef', card: '#eff1f5', border: '#ccd0da', fg: '#4c4f69', kw: '#7c2ee0', num: '#a63f00', str: '#2a6b1c', com: '#5c5f77', ent: '#1556d6' }
    },
    {
      id: 'catppuccin-mocha', name: 'Catppuccin Mocha', kind: 'dark',
      ui: { bg: '#1e1e2e', surface: '#181825', card: '#313244', text: '#cdd6f4', muted: '#a6adc8', subtle: '#9399b2', border: '#45475a', accent: '#cba6f7', accentText: '#11111b', danger: '#f38ba8', success: '#a6e3a1', warning: '#f9e2af' },
      code: { bg: '#181825', card: '#1e1e2e', border: '#45475a', fg: '#cdd6f4', kw: '#cba6f7', num: '#fab387', str: '#a6e3a1', com: '#9399b2', ent: '#89b4fa' }
    },
    {
      id: 'tokyo-night', name: 'Tokyo Night', kind: 'dark',
      ui: { bg: '#1a1b26', surface: '#16161e', card: '#24283b', text: '#c0caf5', muted: '#9aa5ce', subtle: '#8b93b8', border: '#2f3549', accent: '#7aa2f7', accentText: '#16161e', danger: '#f7768e', success: '#9ece6a', warning: '#e0af68' },
      code: { bg: '#16161e', card: '#1a1b26', border: '#2f3549', fg: '#c0caf5', kw: '#bb9af7', num: '#ff9e64', str: '#9ece6a', com: '#8b93b8', ent: '#7aa2f7' }
    },
    {
      id: 'nord', name: 'Nord', kind: 'dark',
      ui: { bg: '#2e3440', surface: '#292e39', card: '#3b4252', text: '#eceff4', muted: '#d8dee9', subtle: '#a9b2c3', border: '#434c5e', accent: '#88c0d0', accentText: '#2e3440', danger: '#bf616a', success: '#a3be8c', warning: '#ebcb8b' },
      code: { bg: '#292e39', card: '#2e3440', border: '#434c5e', fg: '#eceff4', kw: '#81a1c1', num: '#b48ead', str: '#a3be8c', com: '#8fa1b3', ent: '#88c0d0' }
    },
    {
      id: 'gruvbox', name: 'Gruvbox Dark', kind: 'dark',
      ui: { bg: '#282828', surface: '#1d2021', card: '#3c3836', text: '#ebdbb2', muted: '#d5c4a1', subtle: '#b8a88f', border: '#504945', accent: '#fabd2f', accentText: '#282828', danger: '#fb4934', success: '#b8bb26', warning: '#fabd2f' },
      code: { bg: '#1d2021', card: '#282828', border: '#504945', fg: '#ebdbb2', kw: '#fb4934', num: '#d3869b', str: '#b8bb26', com: '#a89984', ent: '#83a598' }
    },
    {
      id: 'rose-pine-moon', name: 'Rosé Pine Moon', kind: 'dark',
      ui: { bg: '#232136', surface: '#1f1d2e', card: '#2a273f', text: '#e0def4', muted: '#908caa', subtle: '#9d99b5', border: '#393552', accent: '#c4a7e7', accentText: '#232136', danger: '#eb6f92', success: '#9ccfd8', warning: '#f6c177' },
      code: { bg: '#1f1d2e', card: '#232136', border: '#393552', fg: '#e0def4', kw: '#c4a7e7', num: '#f6c177', str: '#9ccfd8', com: '#8f8aa8', ent: '#ebbcba' }
    },
    {
      id: 'solarized-light', name: 'Solarized Light', kind: 'light',
      ui: { bg: '#fdf6e3', surface: '#eee8d5', card: '#fffcf0', text: '#073642', muted: '#586e75', subtle: '#657b83', border: '#ddd6c1', accent: '#268bd2', accentText: '#ffffff', danger: '#dc322f', success: '#859900', warning: '#b58900' },
      code: { bg: '#eee8d5', card: '#fdf6e3', border: '#ddd6c1', fg: '#073642', kw: '#5d6b00', num: '#b02a6b', str: '#0d6b64', com: '#4f646c', ent: '#16618f' }
    },
    {
      id: 'one-dark', name: 'One Dark', kind: 'dark',
      ui: { bg: '#282c34', surface: '#21252b', card: '#2f343d', text: '#abb2bf', muted: '#9aa2b1', subtle: '#7f8794', border: '#3b4048', accent: '#61afef', accentText: '#1b1f24', danger: '#e06c75', success: '#98c379', warning: '#e5c07b' },
      code: { bg: '#21252b', card: '#282c34', border: '#3b4048', fg: '#abb2bf', kw: '#c678dd', num: '#d19a66', str: '#98c379', com: '#8b93a1', ent: '#61afef' }
    },
    {
      id: 'dracula', name: 'Dracula', kind: 'dark',
      ui: { bg: '#282a36', surface: '#21222c', card: '#343746', text: '#f8f8f2', muted: '#c8c8d2', subtle: '#a3a3b8', border: '#44475a', accent: '#bd93f9', accentText: '#21222c', danger: '#ff5555', success: '#50fa7b', warning: '#f1fa8c' },
      code: { bg: '#21222c', card: '#282a36', border: '#44475a', fg: '#f8f8f2', kw: '#ff79c6', num: '#bd93f9', str: '#50fa7b', com: '#9aa0c0', ent: '#8be9fd' }
    },
    {
      id: 'github-light', name: 'GitHub Light', kind: 'light',
      ui: { bg: '#ffffff', surface: '#f6f8fa', card: '#ffffff', text: '#1f2328', muted: '#57606a', subtle: '#6e7781', border: '#d0d7de', accent: '#0969da', accentText: '#ffffff', danger: '#cf222e', success: '#1a7f37', warning: '#9a6700' },
      code: { bg: '#f6f8fa', card: '#ffffff', border: '#d0d7de', fg: '#1f2328', kw: '#cf222e', num: '#0550ae', str: '#0a3069', com: '#57606a', ent: '#8250df' }
    },
    {
      id: 'github-dark', name: 'GitHub Dark', kind: 'dark',
      ui: { bg: '#0d1117', surface: '#010409', card: '#161b22', text: '#e6edf3', muted: '#8b949e', subtle: '#8b949e', border: '#30363d', accent: '#2f81f7', accentText: '#ffffff', danger: '#f85149', success: '#3fb950', warning: '#d29922' },
      code: { bg: '#0d1117', card: '#161b22', border: '#30363d', fg: '#e6edf3', kw: '#ff7b72', num: '#79c0ff', str: '#a5d6ff', com: '#8b949e', ent: '#d2a8ff' }
    },
    {
      id: 'kanagawa', name: 'Kanagawa', kind: 'dark',
      ui: { bg: '#1f1f28', surface: '#16161d', card: '#2a2a37', text: '#dcd7ba', muted: '#c8c093', subtle: '#a6a48d', border: '#363646', accent: '#7e9cd8', accentText: '#1f1f28', danger: '#e46876', success: '#98bb6c', warning: '#e6c384' },
      code: { bg: '#16161d', card: '#1f1f28', border: '#363646', fg: '#dcd7ba', kw: '#957fb8', num: '#d27e99', str: '#98bb6c', com: '#a6a48d', ent: '#7e9cd8' }
    },
    {
      id: 'everforest', name: 'Everforest', kind: 'dark',
      ui: { bg: '#2d353b', surface: '#232a2e', card: '#343f44', text: '#d3c6aa', muted: '#9da9a0', subtle: '#8b9690', border: '#475258', accent: '#a7c080', accentText: '#232a2e', danger: '#e67e80', success: '#a7c080', warning: '#dbbc7f' },
      code: { bg: '#232a2e', card: '#2d353b', border: '#475258', fg: '#d3c6aa', kw: '#e67e80', num: '#d699b6', str: '#a7c080', com: '#8f9d94', ent: '#7fbbb3' }
    },
    {
      /* Winter Special — a frost-night palette for the season.
       * Deep midnight blues for the surfaces, ice cyan for the accent (frozen
       * water), mint/aurora green for strings, and a warm lantern amber for
       * variables so the cold palette still has one warm signal colour. */
      id: 'winter-special', name: 'Winter Special ❄', kind: 'dark',
      ui: { bg: '#0d1b2a', surface: '#0b1626', card: '#152438', text: '#e8f1fb', muted: '#a7bcd4', subtle: '#8ba3bf', border: '#27374f', accent: '#7dd3fc', accentText: '#081018', danger: '#fb7185', success: '#86efac', warning: '#fcd34d' },
      code: { bg: '#0a1420', card: '#111d2b', border: '#27374f', fg: '#e8f1fb', kw: '#a5b4fc', num: '#7dd3fc', str: '#86efac', com: '#94a8c2', ent: '#c4b5fd' }
    }
  ];

  /*
   * Three extra code roles, keyed by theme id.
   *
   * Indus' Shiki emits nine distinct GitHub-Light colours. Mapping them onto only six
   * roles (measured on the live app) makes JS/TS variable names (#e36209) render in the
   * constant colour, YAML/markup keys (#22863a) in the string colour, and diff deletions
   * (#b31d28) in the keyword colour. These keep the families apart.
   *   var — variable / property (orange family)
   *   add — entity tag, YAML key, inserted diff line (green family)
   *   del — diff deletion, markup error (light red family)
   */
  const CODE_EXTRA = {
    'indus-light': { var: '#b34700', add: '#1f6feb', del: '#b81514' },
    'indus-dark': { var: '#ffa657', add: '#7ee787', del: '#ffa198' },
    'catppuccin-latte': { var: '#b35b00', add: '#1f7a1f', del: '#d11c2a' },
    'catppuccin-mocha': { var: '#f5c2e7', add: '#a6e3a1', del: '#f38ba8' },
    'tokyo-night': { var: '#e0af68', add: '#9ece6a', del: '#f7768e' },
    'nord': { var: '#d08770', add: '#a3be8c', del: '#bf616a' },
    'gruvbox': { var: '#fe8019', add: '#b8bb26', del: '#fb4934' },
    'rose-pine-moon': { var: '#f6c177', add: '#9ccfd8', del: '#eb6f92' },
    'solarized-light': { var: '#a1720a', add: '#2f7d1f', del: '#b02a6b' },
    'one-dark': { var: '#d19a66', add: '#98c379', del: '#e06c75' },
    'dracula': { var: '#ffb86c', add: '#50fa7b', del: '#ff5555' },
    'github-light': { var: '#953800', add: '#116329', del: '#82071e' },
    'github-dark': { var: '#ffa657', add: '#7ee787', del: '#ffa198' },
    'kanagawa': { var: '#dca561', add: '#98bb6c', del: '#e46876' },
    'everforest': { var: '#dbbc7f', add: '#a7c080', del: '#e67e80' },
    'winter-special': { var: '#fbbf24', add: '#a3e635', del: '#fb7185' }
  };

  /* ---------- colour helpers ---------- */

  function rgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  function tri(h) {
    const [r, g, b] = rgb(h);
    return `${r} ${g} ${b}`;
  }

  function hsl(h) {
    let [r, g, b] = rgb(h).map(v => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let hh = 0, s = 0;
    const l = (max + min) / 2;
    const d = max - min;
    if (d) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: hh = (g - b) / d + (g < b ? 6 : 0); break;
        case g: hh = (b - r) / d + 2; break;
        default: hh = (r - g) / d + 4;
      }
      hh *= 60;
    }
    return `${Math.round(hh)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
  }

  function mix(a, b, t) {
    const A = rgb(a), B = rgb(b);
    const out = A.map((v, i) => Math.round(v + (B[i] - v) * t));
    return '#' + out.map(v => v.toString(16).padStart(2, '0')).join('');
  }

  function hexOf(c) {
    return '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  }

  function luminance(hex) {
    const [r, g, b] = rgb(hex).map(v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrast(a, b) {
    const l1 = luminance(a), l2 = luminance(b);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  /**
   * Nudge `fg` away from `bg` until it clears `target` contrast.
   * Used so every palette is WCAG-AA readable on its own surface
   * without hand-tuning 16 sets of hex values.
   */
  function fit(fg, bg, target) {
    const goal = target || 4.6;
    if (contrast(fg, bg) >= goal) return fg;
    const towardsDark = luminance(bg) > 0.45;
    let c = rgb(fg);
    for (let i = 0; i < 48; i++) {
      c = c.map(v => (towardsDark ? v * 0.93 : v + (255 - v) * 0.11));
      const hex = hexOf(c);
      if (contrast(hex, bg) >= goal) return hex;
    }
    return towardsDark ? '#000000' : '#ffffff';
  }

  /* Fit against the darkest *and* lightest surface a token can land on. */
  function fitSurfaces(fg, surfaces, target) {
    let out = fg;
    surfaces.forEach(bg => { out = fit(out, bg, target); });
    return out;
  }

  function vars(t) {
    const u = t.ui, c0 = t.code;
    const surfaces = [u.bg, u.surface, u.card];
    const muted = fitSurfaces(u.muted, surfaces, 4.6);
    const subtle = fitSurfaces(u.subtle, surfaces, 4.6);
    const quaternary = fitSurfaces(mix(subtle, u.bg, 0.2), surfaces, 4.6);
    const positiveBg = mix(u.bg, u.success, 0.16);
    const warningBg = mix(u.bg, u.warning, 0.16);
    const dangerBg = mix(u.bg, u.danger, 0.16);
    const danger = fitSurfaces(u.danger, surfaces.concat(dangerBg), 4.5);
    const success = fitSurfaces(u.success, surfaces.concat(positiveBg), 4.5);
    const warning = fitSurfaces(u.warning, surfaces.concat(warningBg), 4.5);
    /* selected/ring fill must keep its own foreground legible */
    const accent = fit(u.accent, u.accentText, 4.5);
    const codeSurfaces = [c0.bg, c0.card];
    const extra = CODE_EXTRA[t.id] || {};
    const c = {
      bg: c0.bg,
      card: c0.card,
      border: c0.border,
      fg: fitSurfaces(c0.fg, codeSurfaces, 7),
      kw: fitSurfaces(c0.kw, codeSurfaces, 4.5),
      num: fitSurfaces(c0.num, codeSurfaces, 4.5),
      str: fitSurfaces(c0.str, codeSurfaces, 4.5),
      com: fitSurfaces(c0.com, codeSurfaces, 4.5),
      ent: fitSurfaces(c0.ent, codeSurfaces, 4.5),
      var: fitSurfaces(extra.var || c0.num, codeSurfaces, 4.5),
      add: fitSurfaces(extra.add || c0.str, codeSurfaces, 4.5),
      del: fitSurfaces(extra.del || c0.kw, codeSurfaces, 4.5)
    };
    const v = {
      /* enhancer vars */
      '--sve-bg': u.bg,
      '--sve-surface': u.surface,
      '--sve-card': u.card,
      '--sve-border': u.border,
      '--sve-text': u.text,
      '--sve-muted': muted,
      '--sve-accent': accent,
      '--sve-accent-text': u.accentText,

      /* code */
      '--sve-code-bg': c.bg,
      '--sve-code-card': c.card,
      '--sve-code-border': c.border,
      '--sve-tok-fg': c.fg,
      '--sve-tok-kw': c.kw,
      '--sve-tok-num': c.num,
      '--sve-tok-str': c.str,
      '--sve-tok-com': c.com,
      '--sve-tok-ent': c.ent,
      '--sve-tok-var': c.var,
      '--sve-tok-add': c.add,
      '--sve-tok-del': c.del,

      /* shadcn / Tailwind tokens (HSL triplets) */
      '--background': hsl(u.bg),
      '--background-secondary': hsl(u.surface),
      '--foreground': hsl(u.text),
      '--primary': hsl(u.text),
      '--primary-foreground': hsl(u.bg),
      '--secondary': hsl(u.card),
      '--secondary-foreground': hsl(u.text),
      '--hover': hsl(mix(u.card, u.text, 0.10)),
      '--hover-foreground': hsl(u.text),
      '--accent': hsl(u.card),
      '--accent-foreground': hsl(u.text),
      '--destructive': hsl(danger),
      '--destructive-foreground': hsl(u.bg),
      '--muted': hsl(u.card),
      '--muted-foreground': hsl(muted),
      '--card': hsl(u.card),
      '--card-foreground': hsl(u.text),
      '--popover': hsl(u.card),
      '--popover-foreground': hsl(u.text),
      '--border': hsl(u.border),
      '--input': hsl(u.border),
      '--ring': hsl(accent),
      '--selected': hsl(accent),
      '--selected-foreground': hsl(u.accentText),
      '--sidebar-background': hsl(u.surface),
      '--sidebar-foreground': hsl(u.text),
      '--sidebar-primary': hsl(accent),
      '--sidebar-primary-foreground': hsl(u.accentText),
      /* shadcn paints the active sidebar row with sidebar-accent, not
       * aria-current. A neutral card there is why a themed sidebar read as
       * monochrome; a faint accent tint puts the signal colour in the place a
       * user looks at most without turning the whole row into a highlight. */
      '--sidebar-accent': hsl(mix(u.card, accent, 0.14)),
      '--sidebar-accent-foreground': hsl(u.text),
      '--sidebar-border': hsl(u.border),
      '--sidebar-ring': hsl(accent),

      /* tatva design tokens (RGB triplets) */
      '--tatva-background-primary': tri(u.card),
      '--tatva-background-primary-hover': tri(mix(u.card, u.text, 0.07)),
      '--tatva-background-secondary': tri(u.surface),
      '--tatva-background-secondary-hover': tri(mix(u.surface, u.text, 0.07)),
      '--tatva-background-tertiary': tri(u.card),
      '--tatva-background-tertiary-hover': tri(mix(u.card, u.text, 0.12)),
      '--tatva-background-black': tri(u.text),
      '--tatva-content-primary': tri(u.text),
      '--tatva-content-inverse': tri(u.bg),
      '--tatva-content-secondary': tri(muted),
      '--tatva-content-tertiary': tri(subtle),
      '--tatva-content-quaternary': tri(quaternary),
      '--tatva-surface-primary': tri(u.bg),
      '--tatva-surface-secondary': tri(u.card),
      '--tatva-border-primary': tri(u.border),
      '--tatva-border-secondary': tri(mix(u.border, u.text, 0.16)),
      '--tatva-border-tertiary': tri(mix(u.border, u.text, 0.32)),
      '--tatva-divider-primary': tri(u.border),
      '--tatva-divider-secondary': tri(mix(u.border, u.text, 0.08)),
      '--tatva-brand-primary': tri(mix(u.bg, u.text, 0.07)),
      '--tatva-brand-primary-hover': tri(mix(u.bg, u.text, 0.13)),
      '--tatva-brand-secondary': tri(mix(u.bg, u.text, 0.15)),
      '--tatva-brand-secondary-hover': tri(mix(u.bg, u.text, 0.22)),
      '--tatva-brand-content-primary': tri(u.text),
      '--tatva-brand-content-secondary': tri(muted),
      '--tatva-brand-foreground': tri(u.bg),
      '--tatva-positive-background': tri(positiveBg),
      '--tatva-positive-content': tri(success),
      '--tatva-warning-background': tri(warningBg),
      '--tatva-warning-content': tri(warning),
      '--tatva-danger-background': tri(dangerBg),
      '--tatva-danger-background-hover': tri(mix(u.bg, u.danger, 0.26)),
      '--tatva-danger-content': tri(danger)
    };
    v['--sve-border'] = u.border;
    return v;
  }

  function block(selector, t) {
    const v = vars(t);
    return selector + '{' + Object.keys(v).map(k => k + ':' + v[k] + ';').join('') + '}';
  }

  function buildCss() {
    const out = [];
    /* auto: follow the app's own light/dark class */
    out.push(block('html[data-sve-theme="auto"].light', INDUS_LIGHT));
    out.push(block('html[data-sve-theme="auto"].dark', INDUS_DARK));
    /* every explicit theme, regardless of class */
    THEMES.filter(t => t.kind !== 'system').forEach(t => {
      out.push(block(`html[data-sve-theme="${t.id}"]`, t));
    });
    return out.join('\n');
  }

  function swatch(t) {
    if (t.kind === 'system') return [INDUS_LIGHT.ui.bg, INDUS_DARK.ui.bg, INDUS_DARK.code.kw, INDUS_LIGHT.code.ent];
    return [t.ui.bg, t.ui.card, t.code.kw, t.code.ent];
  }

  window.SVE_THEMES = THEMES;
  window.SVE_THEME_BY_ID = Object.fromEntries(THEMES.map(t => [t.id, t]));
  window.SVE_THEME_CSS = buildCss();
  window.SVE_swatch = swatch;
  window.SVE_vars = vars;
  window.SVE_contrast = contrast;
})();
