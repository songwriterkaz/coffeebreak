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
  const step = beat / 2;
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
    mono[i] = clamp(sample);
  }
  const vocalId = (opts && opts.vocal) || "karen";
  if (sing && words.length && vocalId === "karen") {
    const karen = typeof globalThis !== "undefined" ? globalThis.CBKarenVoice : null;
    if (karen && typeof karen.sing === "function" && typeof karen.decodeMono === "function") {
      const notes = words.map(function (word, i) {
        const degree = (word.charCodeAt(0) + word.length) % scale.length;
        const freq = root * 2 * Math.pow(2, scale[degree] / 12);
        const midi = Math.round(69 + 12 * Math.log(freq / 440) / Math.LN2);
        return { w: word, p: midi, t: i * step, d: step * 0.9 };
      });
      try {
        const wav = karen.sing({ notes: notes, seconds: seconds });
        const dec = karen.decodeMono(wav);
        for (let i = 0; i < frames; i++) {
          const src = i * dec.sampleRate / sr;
          const a = src | 0;
          const frac = src - a;
          const s0 = dec.samples[a] || 0;
          const s1 = dec.samples[Math.min(dec.samples.length - 1, a + 1)] || 0;
          mono[i] = clamp(mono[i] + (s0 * (1 - frac) + s1 * frac) * 0.9);
        }
      } catch (e) { /* backing still plays if the sample is missing */ }
    }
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
