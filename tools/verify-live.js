/* Verification harness: emulate chrome.storage.sync so src/content.js can boot
 * on the live Indus page exactly as it would inside the extension. */
(() => {
  if (window.__sveShimInstalled) return 'already';
  window.__sveShimInstalled = true;

  const data = { theme: window.__SVE_TEST_THEME__ || 'indus-dark', codeFontSize: 13, wrap: false, showFab: true };
  window.__SVE_TEST_SETTINGS__ = data;

  const listeners = [];
  window.chrome = window.chrome || {};
  const storage = {
    sync: {
      get(defaults, cb) {
        const out = { ...(defaults || {}) };
        for (const k of Object.keys(out)) if (k in data) out[k] = data[k];
        setTimeout(() => cb(out), 0);
      },
      set(patch, cb) { Object.assign(data, patch); if (cb) setTimeout(cb, 0); },
    },
    onChanged: { addListener: fn => listeners.push(fn), removeListener: () => {} },
  };
  window.chrome.storage = storage;
  window.chrome.runtime = window.chrome.runtime || { id: 'sve-verify' };

  window.__sveSetTheme = id => {
    const changes = { theme: { oldValue: data.theme, newValue: id } };
    data.theme = id;
    listeners.forEach(fn => fn(changes, 'sync'));
    return data.theme;
  };
  window.__sveSet = patch => {
    const changes = {};
    for (const k of Object.keys(patch)) changes[k] = { oldValue: data[k], newValue: patch[k] };
    Object.assign(data, patch);
    listeners.forEach(fn => fn(changes, 'sync'));
    return data;
  };
  return 'shim ready';
})();
