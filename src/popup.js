/* Sarvam Indus Enhancer — popup */
(() => {
  'use strict';

  const DEFAULTS = { theme: 'auto', codeFontSize: 13, wrap: false, showFab: true, snow: 'light' };
  const SNOW_MODES = ['off', 'frost', 'light', 'heavy'];
  const normSnow = v => (v === true ? 'light' : v === false ? 'off' : SNOW_MODES.includes(v) ? v : 'light');
  const seasonal = () => [11, 0, 1].includes(new Date().getMonth());

  const themes = window.SVE_THEMES || [];
  const byId = window.SVE_THEME_BY_ID || {};
  const swatch = window.SVE_swatch || (() => ['#999', '#777', '#555', '#333']);

  const $ = id => document.getElementById(id);
  const grid = $('themes');
  const size = $('size');
  const sizeOut = $('sizeOut');
  const wrap = $('wrap');
  const fab = $('fab');
  const snowModes = $('snowModes');
  const themeName = $('themeName');
  const seasonHint = $('seasonHint');

  let settings = { ...DEFAULTS };

  function tint(theme) {
    const light = theme.kind === 'light' || (theme.kind === 'system' && !window.matchMedia('(prefers-color-scheme: dark)').matches);
    const base = theme.kind === 'system'
      ? (light ? window.SVE_THEME_BY_ID['indus-light'] : window.SVE_THEME_BY_ID['indus-dark'])
      : theme;
    const ui = base.ui;
    const v = window.SVE_vars ? window.SVE_vars(base) : null;
    const pick = (name, fallback) => (v && v[name]) || fallback;
    const r = document.documentElement.style;
    r.setProperty('--p-bg', pick('--sve-bg', ui.bg));
    r.setProperty('--p-card', pick('--sve-card', ui.card));
    r.setProperty('--p-text', pick('--sve-text', ui.text));
    r.setProperty('--p-muted', pick('--sve-muted', ui.muted));
    r.setProperty('--p-border', pick('--sve-border', ui.border));
    /* SVE_vars returns the fitted accent, which is what the page uses. The
     * authored ui.accent can sit below 4.5:1 against ui.accentText (Solarized
     * Light and GitHub Dark both do), and this popup now puts text on it. */
    r.setProperty('--p-accent', pick('--sve-accent', ui.accent));
    r.setProperty('--p-accent-text', pick('--sve-accent-text', ui.accentText || '#ffffff'));
  }

  function renderThemes() {
    grid.innerHTML = themes.map(t => {
      const dots = swatch(t).map(c => '<span style="background:' + c + '"></span>').join('');
      const active = t.id === settings.theme;
      return '<button type="button" class="theme" role="radio" aria-checked="' + active + '" data-theme="' + t.id + '">' +
        '<span class="swatch">' + dots + '</span>' +
        '<span class="name"><span>' + t.name + '</span>' + (active ? '<span class="tick">✓</span>' : '') + '</span>' +
        '</button>';
    }).join('');
    const active = byId[settings.theme];
    themeName.textContent = active ? active.name : '';
    /* The theme name already carries a snowflake, so a card badge only
     * duplicated it (and wrapped the label). A one-line suggestion below the
     * grid says the same thing without damaging the card layout. */
    seasonHint.hidden = !(seasonal() && settings.theme !== 'winter-special');
  }

  function save(patch) {
    settings = { ...settings, ...patch };
    try { chrome.storage.sync.set(patch); } catch (_) {}
  }

  function applyPreview() {
    const t = byId[settings.theme] || byId.auto;
    if (t) tint(t);
  }

  function renderControls() {
    size.value = settings.codeFontSize;
    sizeOut.textContent = settings.codeFontSize + 'px';
    wrap.checked = !!settings.wrap;
    fab.checked = !!settings.showFab;
    const mode = normSnow(settings.snow);
    for (const btn of snowModes.querySelectorAll('button')) {
      btn.setAttribute('aria-checked', String(btn.dataset.snow === mode));
    }
    /* snow only exists on the winter theme; grey the control out elsewhere so
     * it can never look like it is silently broken */
    const winter = settings.theme === 'winter-special';
    for (const btn of snowModes.querySelectorAll('button')) btn.disabled = !winter;
    snowModes.style.opacity = winter ? '1' : '.45';
  }

  grid.addEventListener('click', e => {
    const btn = e.target.closest('.theme');
    if (!btn) return;
    settings.theme = btn.dataset.theme;
    save({ theme: settings.theme });
    renderThemes();
    renderControls();
    applyPreview();
  });

  size.addEventListener('input', () => {
    sizeOut.textContent = size.value + 'px';
  });
  size.addEventListener('change', () => save({ codeFontSize: Number(size.value) }));

  wrap.addEventListener('change', () => save({ wrap: wrap.checked }));
  fab.addEventListener('change', () => save({ showFab: fab.checked }));
  snowModes.addEventListener('click', e => {
    const btn = e.target.closest('button[data-snow]');
    if (!btn || btn.disabled) return;
    settings.snow = btn.dataset.snow;
    save({ snow: settings.snow });
    renderControls();
  });

  $('open').addEventListener('click', () => {
    try { chrome.tabs.create({ url: 'https://indus.sarvam.ai/indus' }); } catch (_) {}
  });

  try {
    chrome.storage.sync.get(DEFAULTS, value => {
      settings = { ...DEFAULTS, ...(value || {}) };
      settings.snow = normSnow(settings.snow);
      renderThemes();
      renderControls();
      applyPreview();
    });
  } catch (_) {
    renderThemes();
    renderControls();
    applyPreview();
  }

  /* keep the popup in step if the floating picker changes things */
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync') return;
      let touched = false;
      for (const key of Object.keys(changes)) {
        if (!(key in settings)) continue;
        settings[key] = changes[key].newValue;
        touched = true;
      }
      if (!touched) return;
      settings.snow = normSnow(settings.snow);
      renderThemes();
      renderControls();
      applyPreview();
    });
  } catch (_) {}
})();
