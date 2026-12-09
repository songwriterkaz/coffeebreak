/* Coffeebreak Vocal sound.
   Natural, Bright, or Warm, remembered on this device and shared by every
   music app that sings or records. Natural is the softer in-browser voice:
   a shorter glide that still lands on the note, a little breath, and gentle vibrato.
   Bright lifts presence. Warm adds body. The clean vocal chain stays on unless
   the listener turns that control off. */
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
  const SOUNDS = {
    natural: { id: 'natural', label: 'Natural', formant: 1, vibrato: 0.92, breath: 1.05, scoop: 1, rd: 0, oq: 0, presenceDb: 0, lowDb: 0 },
    bright: { id: 'bright', label: 'Bright', formant: 1.06, vibrato: 0.82, breath: 0.78, scoop: 0.82, rd: 0.05, oq: 0, presenceDb: 3.1, lowDb: -1.7 },
    warm: { id: 'warm', label: 'Warm', formant: 0.96, vibrato: 1.05, breath: 1.22, scoop: 1.08, rd: -0.05, oq: 0.02, presenceDb: 0.6, lowDb: 2.3 }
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
    if (!store) return 'natural';
    try {
      const v = store.getItem(KEY);
      if (v && SOUNDS[v]) return v;
    } catch (e) {}
    return 'natural';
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
    if (!SOUNDS[id]) id = 'natural';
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
    return {
      formant: (b.formant > 0 ? +b.formant : 1) * s.formant,
      vibrato: (b.vibrato != null ? +b.vibrato : 1) * s.vibrato,
      breath: (b.breath != null ? +b.breath : 1) * s.breath,
      scoop: (b.scoop != null ? +b.scoop : 1) * s.scoop,
      rd: (b.rd != null ? +b.rd : 0) + s.rd,
      oq: (b.oq != null ? +b.oq : 0) + s.oq
    };
  }

  function syncSelects(id) {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-cb-vocal-sound]').forEach(function (el) {
      if (el.value !== id) el.value = id;
    });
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
    ['natural', 'bright', 'warm'].forEach(function (id) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = SOUNDS[id].label;
      select.appendChild(opt);
    });
    select.value = get();
    select.addEventListener('change', function () { set(select.value); });
    box.title = 'Natural is the softer sung voice. Bright lifts the words. Warm rounds them. This choice is kept on this device.';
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
