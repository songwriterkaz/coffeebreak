/* Karen's voice.
   A sampler: vowel grains sliced from shared/karen-voice-sample.mp3 are
   pitch-shifted with TD-PSOLA (period overlap-add), which keeps the
   formants of the recording while the note follows the melody.
   This is the recorded voice, not a formant synthesizer. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CBKarenVoice = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SR = 22050;

  function grainsApi() {
    const g = typeof globalThis !== 'undefined' ? globalThis : null;
    if (g && g.CBKarenGrains && g.CBKarenGrains.grains) return g.CBKarenGrains;
    if (typeof require === 'function') {
      try { return require('./karen-voice-grains.js'); } catch (e) { return null; }
    }
    return null;
  }

  function decodeGrain(b64) {
    const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
    const n = (bin.length / 2) | 0;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
      if (v & 0x8000) v -= 65536;
      out[i] = v / 32768;
    }
    return out;
  }

  let cached = null;
  function grains() {
    if (cached) return cached;
    const api = grainsApi();
    if (!api) return [];
    cached = api.grains.map(function (g) {
      const raw = decodeGrain(g.b64);
      const warm = lowerFormants(raw, g.hz);
      return { id: g.id, hz: warm.hz, pcm: warm.pcm };
    });
    return cached;
  }

  function vowelOf(word) {
    const m = String(word || '').toLowerCase().match(/[aeiou]/);
    return m ? m[0] : 'a';
  }

  const FORMANT = 0.88;

  function lowerFormants(pcm, hz) {
    const n = Math.max(8, Math.floor(pcm.length / FORMANT));
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i * FORMANT;
      const a = x | 0;
      const f = x - a;
      const s0 = pcm[Math.min(pcm.length - 1, a)] || 0;
      const s1 = pcm[Math.min(pcm.length - 1, a + 1)] || 0;
      out[i] = s0 * (1 - f) + s1 * f;
    }
    return { pcm: out, hz: hz * FORMANT };
  }

  function pickGrain(list, vowel, targetHz) {
    let best = list[0];
    let bestScore = 1e9;
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      const cents = Math.abs(1200 * Math.log(g.hz / targetHz) / Math.LN2);
      const score = cents + (g.id === vowel ? 0 : 200);
      if (score < bestScore) { best = g; bestScore = score; }
    }
    return best;
  }


  function midiHz(p) {
    return 440 * Math.pow(2, (p - 69) / 12);
  }

  function psola(grain, f0, targetHz, nOut) {
    const out = new Float32Array(nOut);
    const period = Math.max(8, Math.round(SR / f0));
    const syn = Math.max(8, Math.round(SR / targetHz));
    const half = period;
    const epochs = [];
    for (let c = period; c + period < grain.length; c += period) epochs.push(c);
    if (!epochs.length) return out;
    let ai = 0;
    let dir = 1;
    for (let p = syn; p < nOut - 2; p += syn) {
      const center = epochs[ai];
      if (dir > 0) {
        ai++;
        if (ai >= epochs.length) { ai = epochs.length - 1; dir = -1; }
      } else {
        ai--;
        if (ai < 0) { ai = 0; dir = 1; }
      }
      for (let k = -half; k <= half; k++) {
        const gi = center + k;
        const oi = p + k;
        if (gi < 0 || gi >= grain.length || oi < 0 || oi >= nOut) continue;
        const w = 0.5 + 0.5 * Math.cos(Math.PI * k / half);
        out[oi] += grain[gi] * w;
      }
    }
    return out;
  }

  function highpass(buf, hz) {
    const a = (1 / (2 * Math.PI * hz)) / ((1 / (2 * Math.PI * hz)) + 1 / SR);
    let y = 0;
    let x1 = 0;
    for (let i = 0; i < buf.length; i++) {
      y = a * (y + buf[i] - x1);
      x1 = buf[i];
      buf[i] = y;
    }
  }

  function notesOf(score) {
    const raw = (score && score.notes) || [];
    const out = [];
    let t = 0;
    for (let i = 0; i < raw.length; i++) {
      const n = raw[i] || {};
      const dur = n.d != null ? +n.d : +n.duration;
      const start = n.t != null ? +n.t : t;
      const pitch = n.p != null ? +n.p : (n.pitch != null ? +n.pitch : 67);
      const word = n.w != null ? n.w : (n.text || 'ah');
      const rest = !!n.rest || !word || word === ' ';
      if (!rest && dur > 0.04) out.push({ w: word, p: pitch, t: start, d: dur });
      t = start + (dur > 0 ? dur : 0);
    }
    return out;
  }

  function encodeWav(left, right, sr) {
    const n = left.length;
    const ch = right ? 2 : 1;
    const data = n * ch * 2;
    const buf = new ArrayBuffer(44 + data);
    const v = new DataView(buf);
    function str(o, s) { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF');
    v.setUint32(4, 36 + data, true);
    str(8, 'WAVE');
    str(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, ch, true);
    v.setUint32(24, sr, true);
    v.setUint32(28, sr * ch * 2, true);
    v.setUint16(32, ch * 2, true);
    v.setUint16(34, 16, true);
    str(36, 'data');
    v.setUint32(40, data, true);
    let o = 44;
    for (let i = 0; i < n; i++) {
      const l = left[i];
      v.setInt16(o, Math.max(-32768, Math.min(32767, l < 0 ? l * 32768 : l * 32767)), true);
      o += 2;
      if (right) {
        const r = right[i];
        v.setInt16(o, Math.max(-32768, Math.min(32767, r < 0 ? r * 32768 : r * 32767)), true);
        o += 2;
      }
    }
    return buf;
  }

  function decodeMono(arrayBuffer) {
    const v = new DataView(arrayBuffer);
    let offset = 12;
    let sr = SR;
    let ch = 1;
    while (offset + 8 <= v.byteLength) {
      const id = String.fromCharCode(v.getUint8(offset), v.getUint8(offset + 1), v.getUint8(offset + 2), v.getUint8(offset + 3));
      const size = v.getUint32(offset + 4, true);
      if (id === 'fmt ') {
        ch = v.getUint16(offset + 10, true) || 1;
        sr = v.getUint32(offset + 12, true) || sr;
      }
      if (id === 'data') {
        const count = Math.floor(size / 2 / ch);
        const samples = new Float32Array(count);
        for (let i = 0; i < count; i++) {
          let s = 0;
          for (let c = 0; c < ch; c++) s += v.getInt16(offset + 8 + (i * ch + c) * 2, true) / 32768;
          samples[i] = s / ch;
        }
        return { samples: samples, sampleRate: sr };
      }
      offset += 8 + size + (size & 1);
    }
    return { samples: new Float32Array(0), sampleRate: sr };
  }

  function sing(score, opts) {
    opts = opts || {};
    const list = grains();
    if (!list.length) throw new Error("Karen's voice sample could not be loaded.");
    const notes = notesOf(score);
    const last = notes.length ? notes[notes.length - 1] : null;
    const scored = (score && score.seconds) || (last ? last.t + last.d : 1.2);
    const seconds = Math.max(0.4, scored) + 0.35;
    const n = Math.ceil(seconds * SR);
    const mono = new Float32Array(n);
    notes.forEach(function (note) {
      const target = midiHz(Math.max(48, Math.min(76, note.p || 60)));
      const grain = pickGrain(list, vowelOf(note.w), target);
      const start = Math.max(0, Math.floor(note.t * SR));
      const len = Math.max(8, Math.floor(note.d * SR));
      const tone = psola(grain.pcm, grain.hz, target, len);
      const attack = Math.min(len, Math.floor(0.02 * SR));
      const release = Math.min(len, Math.floor(0.04 * SR));
      for (let i = 0; i < len; i++) {
        const o = start + i;
        if (o >= n) break;
        let env = 1;
        if (i < attack) env = i / attack;
        if (i > len - release) env = Math.min(env, (len - i) / release);
        mono[o] += tone[i] * env;
      }
    });
    highpass(mono, 95);
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const a = mono[i] < 0 ? -mono[i] : mono[i];
      if (a > peak) peak = a;
    }
    const g = peak > 0.001 ? Math.min(2.5, 0.82 / peak) : 1;
    const left = new Float32Array(n);
    const right = new Float32Array(n);
    const slap = Math.round(0.07 * SR);
    for (let i = 0; i < n; i++) {
      const s = mono[i] * g;
      const echo = i >= slap ? mono[i - slap] * g * 0.16 : 0;
      left[i] = Math.max(-0.95, Math.min(0.95, s + echo));
      right[i] = Math.max(-0.95, Math.min(0.95, s * 0.98 + echo * 0.8));
    }
    return encodeWav(left, right, SR);
  }

  return {
    SR: SR,
    sing: sing,
    decodeMono: decodeMono,
    vowelOf: vowelOf,
    grains: grains
  };
});
