/* Sarvam Indus Enhancer — popup */
(() => {
  'use strict';

  const DEFAULTS = { theme: 'auto', codeFontSize: 13, wrap: false, showFab: true, snow: true };
  const themes = window.SVE_THEMES || [];
  const byId = window.SVE_THEME_BY_ID || {};
  const swatch = window.SVE_swatch || (() => ['#999', '#777', '#555', '#333']);

  const $ = id => document.getElementById(id);
  const grid = $('themes');
  const size = $('size');
  const sizeOut = $('sizeOut');
  const wrap = $('wrap');
  const fab = $('fab');
  const snow = $('snow');
  const themeName = $('themeName');

  let settings = { ...DEFAULTS };

  function tint(theme) {
    const light = theme.kind === 'light' || (theme.kind === 'system' && !window.matchMedia('(prefers-color-scheme: dark)').matches);
    const base = theme.kind === 'system'
      ? (light ? window.SVE_THEME_BY_ID['indus-light'] : window.SVE_THEME_BY_ID['indus-dark'])
      : theme;
    const ui = base.ui;
    const r = document.documentElement.style;
    r.setProperty('--p-bg', ui.bg);
    r.setProperty('--p-card', ui.card);
    r.setProperty('--p-text', ui.text);
    r.setProperty('--p-muted', ui.muted);
    r.setProperty('--p-border', ui.border);
    r.setProperty('--p-accent', ui.accent);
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
    snow.checked = !!settings.snow;
    /* snow only exists on the winter theme; grey the row out elsewhere so the
     * control can never look like it is silently broken */
    const winter = settings.theme === 'winter-special';
    snow.disabled = !winter;
    snow.closest('.toggle').style.opacity = winter ? '1' : '.45';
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
  snow.addEventListener('change', () => save({ snow: snow.checked }));

  $('open').addEventListener('click', () => {
    try { chrome.tabs.create({ url: 'https://indus.sarvam.ai/indus' }); } catch (_) {}
  });

  try {
    chrome.storage.sync.get(DEFAULTS, value => {
      settings = { ...DEFAULTS, ...(value || {}) };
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
      renderThemes();
      renderControls();
      applyPreview();
    });
  } catch (_) {}
})();
