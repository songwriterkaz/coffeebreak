// On-device arrangement used when the remote ACE-Step quota or rate limit is hit.
// This is a small synth sketch so a batch can keep going. It is not the remote model.
export const BROWSER_ENGINE_NAME = "In-browser engine";
export const BROWSER_NOTE = "On-device arrangement. This is not the remote ACE-Step model.";

export function bpmOf(style) {
  const match = String(style || "").match(/(\d{2,3})\s*bpm/i);
  const bpm = match ? Number(match[1]) : 110;
  return Math.max(60, Math.min(180, bpm || 110));
}

function clamp(value) {
  if (value > 0.95) return 0.95;
  if (value < -0.95) return -0.95;
  return value;
}

const HONKY_F = {
  a: [840, 1380, 2560],
  e: [520, 1900, 2660],
  i: [360, 2280, 3000],
  o: [560, 960, 2500],
  u: [400, 880, 2400],
};
const ORIG_F = {
  a: [730, 1090, 2440],
  e: [530, 1840, 2480],
  i: [310, 2250, 2960],
  o: [500, 840, 2620],
  u: [350, 760, 2380],
};

function resonator(sr) {
  const st = { a1: 0, a2: 0, g: 1, y1: 0, y2: 0 };
  function set(freq, bw) {
    const f = Math.max(40, Math.min(sr * 0.45, freq));
    const b = Math.max(20, Math.min(800, bw));
    const r = Math.exp(-Math.PI * b / sr);
    st.a1 = 2 * r * Math.cos(2 * Math.PI * f / sr);
    st.a2 = -r * r;
    st.g = 1 - r;
  }
  return {
    set: set,
    tick: function (x) {
      const y = st.g * x + st.a1 * st.y1 + st.a2 * st.y2;
      st.y2 = st.y1;
      st.y1 = y;
      return y;
    },
  };
}

export function renderSong(song, opts = {}) {
  const seconds = Math.max(0.2, Math.min(180, Number(song && song.duration) || 30));
  const sr = (opts && opts.sampleRate) || 16000;
  const frames = Math.max(1, Math.floor(sr * seconds));
  const mono = new Float32Array(frames);
  const style = (song && song.style) || "";
  const bpm = bpmOf(style);
  const beat = 60 / bpm;
  const minor = /sad|minor|blues|soul|ballad/i.test(style);
  const low = /bass|male/i.test(style) ? 196 : 262;
  const root = /lofi|slow|calm/i.test(style) ? low * 0.75 : low;
  const chord = minor ? [0, 3, 7, 10] : [0, 4, 7, 11];
  const scale = [0, 2, 4, 5, 7, 9, 11];
  const words = String((song && song.lyrics) || "").replace(/\[[^\]]+\]/g, " ").trim().split(/\s+/).filter(Boolean);
  const sing = !(song && song.instrumental) && !/^\[instrumental\]$/i.test(String((song && song.lyrics) || "").trim());
  const vocalId = (opts && opts.vocal) || "honky";
  const original = vocalId === "original";
  const table = original ? ORIG_F : HONKY_F;
  const r1 = resonator(sr);
  const r2 = resonator(sr);
  const r3 = resonator(sr);
  const nasal = resonator(sr);
  nasal.set(280, 70);
  let vphase = 0;
  const step = beat / 2;
  const slapN = Math.max(1, Math.floor(sr * (original ? 0.018 : 0.09)));
  const voiceBuf = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const t = i / sr;
    const bar = Math.floor(t / (beat * 2));
    const pos = (t % beat) / beat;
    let sample = 0;
    if (pos < 0.12) sample += Math.sin(2 * Math.PI * (68 + (1 - pos) * 36) * t) * Math.exp(-pos * 28) * 0.48;
    if (pos > 0.48 && pos < 0.56) {
      const hat = 1 - Math.abs(pos - 0.52) * 18;
      const noise = ((i * 17 + bar * 13) % 100) / 100 - 0.5;
      sample += noise * hat * 0.18;
    }
    for (let k = 0; k < chord.length; k++) {
      const freq = root * Math.pow(2, chord[(bar + k) % chord.length] / 12);
      sample += Math.sin(2 * Math.PI * freq * t) * 0.055;
    }
    if (sing && words.length) {
      const word = words[Math.floor(t / step) % words.length];
      const vow = (String(word).toLowerCase().match(/[aeiou]/) || ["a"])[0];
      const form = table[vow] || table.a;
      const degree = (word.charCodeAt(0) + word.length) % scale.length;
      const freq = root * 2 * Math.pow(2, scale[degree] / 12);
      const stepPos = (t % step) / step;
      const env = Math.sin(Math.PI * Math.min(1, stepPos));
      const vib = !original && stepPos > 0.35 ? 0.008 * Math.sin(2 * Math.PI * 5.1 * t) : 0;
      vphase += (freq * (1 + vib)) / sr;
      if (vphase >= 1) vphase -= Math.floor(vphase);
      const pulse = vphase < 0.07 ? 1 - vphase / 0.07 : 0;
      r1.set(form[0], original ? 90 : 70);
      r2.set(form[1], original ? 110 : 95);
      r3.set(form[2], 150);
      let voice = r1.tick(pulse) * 0.9 + r2.tick(pulse) * 0.7 + r3.tick(pulse) * 0.32;
      if (!original) voice = voice * 0.8 + nasal.tick(pulse) * 0.28;
      voice *= env * 0.42;
      voiceBuf[i] = voice;
      const slap = i >= slapN ? voiceBuf[i - slapN] * (original ? 0.06 : 0.22) : 0;
      sample += voice + slap;
    }
    mono[i] = clamp(sample);
  }
  const right = new Float32Array(frames);
  const delay = Math.max(1, Math.floor(sr * 0.012));
  for (let i = 0; i < frames; i++) {
    right[i] = mono[i] * 0.85 + (i >= delay ? mono[i - delay] * 0.15 : 0);
  }
  const channels = [mono, right];
  const cleanApi = opts && opts.cleanApi;
  if (opts && opts.clean !== false && cleanApi && typeof cleanApi.processMix === "function") {
    cleanApi.processMix(channels, sr);
  }
  return {
    channels,
    sampleRate: sr,
    backend: BROWSER_ENGINE_NAME,
    engineKind: "browser",
    note: BROWSER_NOTE,
  };
}
