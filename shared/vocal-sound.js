/* Coffeebreak Vocal sound.
   Honky tonk is the default sung voice: warm country twang, a little nasal
   brightness, gentle vibrato on held notes, and a short slapback.
   Natural, Bright, and Warm stay available. Original demo sound is the first
   in-browser voice (commit 369f1ac3), removed from its own file in fd959847.
   The choice is remembered on this device. The clean vocal chain stays on
   unless the listener turns that control off. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CBVocalSound = api;
  if (typeof document !== 'undefined' && document.currentScript && document.currentScript.hasAttribute('data-install')) {
    api.mount();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const KEY = 'cb-vocal-sound';
  const ORDER = ['honky', 'natural', 'bright', 'warm', 'original'];
  const SOUNDS = {
    honky: { id: 'honky', label: 'Honky tonk', engine: 'honky', formant: 1.06, vibrato: 0.82, breath: 0.85, scoop: 1.18, rd: 0.02, oq: 0.01, presenceDb: 2.2, lowDb: 1.4 },
    natural: { id: 'natural', label: 'Natural', engine: 'natural', formant: 1, vibrato: 0.92, breath: 1.05, scoop: 1, rd: 0, oq: 0, presenceDb: 0, lowDb: 0 },
    bright: { id: 'bright', label: 'Bright', engine: 'bright', formant: 1.06, vibrato: 0.82, breath: 0.78, scoop: 0.82, rd: 0.05, oq: 0, presenceDb: 3.1, lowDb: -1.7 },
    warm: { id: 'warm', label: 'Warm', engine: 'warm', formant: 0.96, vibrato: 1.05, breath: 1.22, scoop: 1.08, rd: -0.05, oq: 0.02, presenceDb: 0.6, lowDb: 2.3 },
    original: { id: 'original', label: 'Original demo sound', engine: 'original', formant: 1, vibrato: 1, breath: 1, scoop: 1, rd: 0, oq: 0, presenceDb: 0, lowDb: 0 }
  };

  function storage() {
    try {
      if (typeof localStorage === 'undefined') return null;
      return localStorage;
    } catch (e) {
      return null;
    }
  }

  function get() {
    const store = storage();
    if (!store) return 'honky';
    try {
      const v = store.getItem(KEY);
      if (v && SOUNDS[v]) return v;
    } catch (e) {}
    return 'honky';
  }

  function tone() {
    return SOUNDS[get()];
  }

  function applyLive(sound) {
    const g = typeof globalThis !== 'undefined' ? globalThis : null;
    if (g && g.CBCleanVocal && typeof g.CBCleanVocal.applySound === 'function') {
      try { g.CBCleanVocal.applySound(sound); } catch (e) {}
    }
  }

  function emit() {
    const g = typeof globalThis !== 'undefined' ? globalThis : null;
    if (!g || typeof g.dispatchEvent !== 'function' || typeof g.Event !== 'function') return;
    try { g.dispatchEvent(new g.Event('cb-vocal-sound')); } catch (e) {}
  }

  function set(id) {
    if (!SOUNDS[id]) id = 'honky';
    const store = storage();
    if (store) {
      try { store.setItem(KEY, id); } catch (e) {}
    }
    applyLive(SOUNDS[id]);
    syncSelects(id);
    emit();
    return id;
  }

  function style(base) {
    const s = SOUNDS[get()];
    const b = base || {};
    const out = {};
    Object.keys(b).forEach(function (k) { out[k] = b[k]; });
    out.id = s.id;
    out.engine = s.engine || s.id;
    out.formant = (b.formant > 0 ? +b.formant : 1) * s.formant;
    out.vibrato = (b.vibrato != null ? +b.vibrato : 1) * s.vibrato;
    out.breath = (b.breath != null ? +b.breath : 1) * s.breath;
    out.scoop = (b.scoop != null ? +b.scoop : 1) * s.scoop;
    out.rd = (b.rd != null ? +b.rd : 0) + s.rd;
    out.oq = (b.oq != null ? +b.oq : 0) + s.oq;
    return out;
  }

  function fillSelect(select) {
    const current = select.value;
    select.replaceChildren();
    ORDER.forEach(function (id) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = SOUNDS[id].label;
      select.appendChild(opt);
    });
    select.value = SOUNDS[current] ? current : get();
  }

  function ensureOptions(select) {
    if (!select || !select.options) return;
    const honky = select.querySelector('option[value="honky"]');
    const original = select.querySelector('option[value="original"]');
    if (!honky || !original || select.options.length !== ORDER.length) fillSelect(select);
  }

  function syncSelects(id) {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-cb-vocal-sound]').forEach(function (el) {
      ensureOptions(el);
      if (el.value !== id) el.value = id;
    });
  }

  function loadOriginal() {
    if (typeof document === 'undefined') return;
    if (document.querySelector('script[src*="original-demo-voice.js"]')) return;
    const g = typeof globalThis !== 'undefined' ? globalThis : null;
    if (g && g.CBOriginalDemo) return;
    const cur = document.currentScript;
    let src = '';
    if (cur && cur.src && /vocal-sound\.js/.test(cur.src)) src = cur.src.replace(/vocal-sound\.js(\?.*)?$/, 'original-demo-voice.js$1');
    if (!src) {
      const found = document.querySelector('script[src*="clean-vocal.js"],script[src*="vocal-sound.js"]');
      if (found && found.src) src = found.src.replace(/[^/]+\.js(\?.*)?$/, 'original-demo-voice.js$1');
    }
    if (!src) return;
    const s = document.createElement('script');
    s.src = src;
    s.async = false;
    (document.head || document.documentElement).appendChild(s);
  }

  function mount() {
    if (typeof document === 'undefined') return null;
    const existing = document.getElementById('cb-vocal-sound');
    if (existing) {
      syncSelects(get());
      return existing;
    }
    const box = document.createElement('label');
    box.id = 'cb-vocal-sound';
    box.style.cssText = 'position:fixed;top:max(8px,env(safe-area-inset-top));left:max(10px,env(safe-area-inset-left));z-index:2147481900;display:flex;align-items:center;gap:8px;background:#fff5fa;color:#4a1030;border:2px solid #ffb3d1;border-radius:999px;padding:6px 10px 6px 12px;font:700 14px/1.2 system-ui,-apple-system,sans-serif;box-shadow:0 6px 16px rgba(74,16,48,.22);max-width:calc(100vw - 24px);';
    const text = document.createElement('span');
    text.textContent = 'Vocal sound';
    const select = document.createElement('select');
    select.setAttribute('aria-label', 'Vocal sound');
    select.setAttribute('data-cb-vocal-sound', '');
    select.style.cssText = 'font:700 14px/1.2 system-ui,-apple-system,sans-serif;color:#4a1030;background:#fff;border:1px solid #ffb3d1;border-radius:999px;padding:4px 8px;';
    ORDER.forEach(function (id) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = SOUNDS[id].label;
      select.appendChild(opt);
    });
    select.value = get();
    select.addEventListener('change', function () { set(select.value); });
    box.title = 'Honky tonk is the country twang. Original demo sound is the first in-browser voice. This choice is kept on this device.';
    box.appendChild(text);
    box.appendChild(select);
    function attach() {
      const parent = document.body || document.documentElement;
      if (parent && box.parentNode !== parent) parent.appendChild(box);
      applyLive(tone());
    }
    if (document.body) attach();
    else document.addEventListener('DOMContentLoaded', attach);
    if (typeof window !== 'undefined') {
      window.addEventListener('cb-vocal-sound', function () { syncSelects(get()); });
    }
    return box;
  }

  loadOriginal();

  return {
    KEY: KEY,
    SOUNDS: SOUNDS,
    get: get,
    set: set,
    tone: tone,
    style: style,
    mount: mount
  };
});
