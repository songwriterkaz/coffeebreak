// On-device arrangement used when the remote ACE-Step quota or rate limit is hit.
// This is a small arrangement so a batch can keep going. It is not the remote model.
// Songs default to about 3 minutes. Lyrics loop through verse, chorus, verse,
// chorus, bridge, chorus, and the vocal is mixed across the whole length.
export const BROWSER_ENGINE_NAME = "In-browser engine";
export const BROWSER_NOTE = "On-device arrangement. This is not the remote ACE-Step model.";
export const SONG_SECONDS = 180;
const SECTIONS = ["verse", "chorus", "verse", "chorus", "bridge", "chorus"];

export function bpmOf(style) {
  const match = String(style || "").match(/(\d{2,3})\s*bpm/i);
  const bpm = match ? Number(match[1]) : 110;
  return Math.max(60, Math.min(180, bpm || 110));
}

export function songSeconds(song) {
  const n = Number(song && song.duration);
  if (!n) return SONG_SECONDS;
  return Math.max(0.2, Math.min(SONG_SECONDS, n));
}

function clamp(value) {
  if (value > 0.95) return 0.95;
  if (value < -0.95) return -0.95;
  return value;
}

function wordsOf(song) {
  return String((song && song.lyrics) || "").replace(/\[[^\]]+\]/g, " ").trim().split(/\s+/).filter(Boolean);
}

function singing(song, words) {
  return !(song && song.instrumental) && !/^\[instrumental\]$/i.test(String((song && song.lyrics) || "").trim()) && words.length > 0;
}

export function arrangeNotes(song, seconds) {
  const words = wordsOf(song);
  if (!singing(song, words)) return [];
  const style = (song && song.style) || "";
  const beat = 60 / bpmOf(style);
  const step = beat / 2;
  const minor = /sad|minor|blues|soul|ballad/i.test(style);
  const low = /bass|male/i.test(style) ? 196 : 262;
  const root = /lofi|slow|calm/i.test(style) ? low * 0.75 : low;
  const scale = [0, 2, 4, 5, 7, 9, 11];
  const sectionLen = seconds / SECTIONS.length;
  const notes = [];
  let wi = 0;
  let t = 0.12;
  while (t < seconds - step * 0.6 && notes.length < 4000) {
    const section = SECTIONS[Math.min(SECTIONS.length - 1, Math.floor(t / sectionLen))];
    const lift = section === "chorus" ? 2 : section === "bridge" ? 3 : 0;
    const word = words[wi % words.length];
    wi += 1;
    const degree = ((word.charCodeAt(0) + word.length + lift) % scale.length);
    const freq = root * 2 * Math.pow(2, scale[degree] / 12);
    const midi = Math.round(69 + 12 * Math.log(freq / 440) / Math.LN2);
    notes.push({ w: word, p: Math.max(52, Math.min(76, midi)), t: +t.toFixed(3), d: +(step * 0.9).toFixed(3), section: section });
    t += step;
  }
  return notes;
}

function prepare(song, opts) {
  const seconds = songSeconds(song);
  const sr = (opts && opts.sampleRate) || 16000;
  const frames = Math.max(1, Math.floor(sr * seconds));
  const style = (song && song.style) || "";
  const beat = 60 / bpmOf(style);
  const minor = /sad|minor|blues|soul|ballad/i.test(style);
  const low = /bass|male/i.test(style) ? 196 : 262;
  const rootHz = /lofi|slow|calm/i.test(style) ? low * 0.75 : low;
  const chord = minor ? [0, 3, 7, 10] : [0, 4, 7, 11];
  const words = wordsOf(song);
  return {
    seconds,
    sr,
    frames,
    beat,
    rootHz,
    chord,
    words,
    sing: singing(song, words),
    notes: arrangeNotes(song, seconds),
    vocal: (opts && opts.vocal) || "karen",
  };
}

function fillBacking(mono, from, to, plan) {
  const { sr, beat, rootHz, chord } = plan;
  for (let i = from; i < to; i++) {
    const t = i / sr;
    const bar = Math.floor(t / (beat * 2));
    const pos = (t % beat) / beat;
    let sample = 0;
    if (pos < 0.12) sample += Math.sin(2 * Math.PI * (68 + (1 - pos) * 36) * t) * Math.exp(-pos * 28) * 0.18;
    if (pos > 0.48 && pos < 0.56) {
      const hat = 1 - Math.abs(pos - 0.52) * 18;
      const noise = ((i * 17 + bar * 13) % 100) / 100 - 0.5;
      sample += noise * hat * 0.05;
    }
    for (let k = 0; k < chord.length; k++) {
      const freq = rootHz * Math.pow(2, chord[(bar + k) % chord.length] / 12);
      sample += Math.sin(2 * Math.PI * freq * t) * 0.02;
    }
    mono[i] = clamp(sample);
  }
}

function singerApi() {
  const g = typeof globalThis !== "undefined" ? globalThis : null;
  if (!g) return null;
  if (g.CBVoice && typeof g.CBVoice.sing === "function" && typeof g.CBVoice.decodeMono === "function") return g.CBVoice;
  if (g.CBKarenVoice && typeof g.CBKarenVoice.sing === "function" && typeof g.CBKarenVoice.decodeMono === "function") return g.CBKarenVoice;
  return null;
}

function mixVocal(mono, plan) {
  if (!plan.sing || !plan.notes.length) return { vocalFrames: 0, missing: false };
  const singer = singerApi();
  if (!singer) return { vocalFrames: 0, missing: true };
  const slice = 20;
  let vocalFrames = 0;
  let failed = false;
  for (let t0 = 0; t0 < plan.seconds; t0 += slice) {
    const part = [];
    for (let n = 0; n < plan.notes.length; n++) {
      const note = plan.notes[n];
      if (note.t >= t0 && note.t < t0 + slice) part.push({ w: note.w, p: note.p, t: note.t - t0, d: note.d });
    }
    if (!part.length) continue;
    let wav;
    try {
      wav = singer.sing({ notes: part, seconds: Math.min(slice, plan.seconds - t0) + 0.2 });
    } catch (e) {
      failed = true;
      continue;
    }
    const dec = singer.decodeMono(wav);
    const origin = Math.floor(t0 * plan.sr);
    for (let i = 0; i < dec.samples.length; i++) {
      const dest = origin + Math.floor(i * plan.sr / dec.sampleRate);
      if (dest >= mono.length) break;
      const s = dec.samples[i] * 1.7;
      if (s > 0.012 || s < -0.012) vocalFrames += 1;
      mono[dest] = clamp(mono[dest] + s);
    }
  }
  return { vocalFrames, missing: failed && vocalFrames === 0 };
}

function finish(mono, plan, opts, vocalFrames) {
  const { frames, sr } = plan;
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
    seconds: plan.seconds,
    notes: plan.notes.length,
    vocalFrames,
    backend: BROWSER_ENGINE_NAME,
    engineKind: "browser",
    note: BROWSER_NOTE,
  };
}

export function renderSong(song, opts = {}) {
  const plan = prepare(song, opts);
  const mono = new Float32Array(plan.frames);
  fillBacking(mono, 0, plan.frames, plan);
  const mixed = mixVocal(mono, plan);
  return finish(mono, plan, opts, mixed.vocalFrames);
}

export async function renderSongAsync(song, opts = {}) {
  const plan = prepare(song, opts);
  const mono = new Float32Array(plan.frames);
  const chunk = Math.max(1, Math.floor(plan.sr * 8));
  for (let i = 0; i < plan.frames; i += chunk) {
    fillBacking(mono, i, Math.min(plan.frames, i + chunk), plan);
    if (opts.onProgress) opts.onProgress((Math.min(plan.frames, i + chunk) / plan.frames) * 0.65);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  let vocalFrames = 0;
  if (plan.sing && plan.notes.length && plan.vocal === "karen") {
    const slice = 20;
    for (let t0 = 0; t0 < plan.seconds; t0 += slice) {
      const partPlan = Object.assign({}, plan, {
        seconds: Math.min(slice, plan.seconds - t0) + 0.2,
        notes: plan.notes.filter((note) => note.t >= t0 && note.t < t0 + slice).map((note) => ({
          w: note.w, p: note.p, t: note.t - t0, d: note.d,
        })),
      });
      const piece = new Float32Array(Math.floor(partPlan.seconds * plan.sr) + 8);
      const mixed = mixVocal(piece, partPlan);
      vocalFrames += mixed.vocalFrames;
      const origin = Math.floor(t0 * plan.sr);
      for (let i = 0; i < piece.length && origin + i < mono.length; i++) {
        mono[origin + i] = clamp(mono[origin + i] + piece[i]);
      }
      if (opts.onProgress) opts.onProgress(0.65 + 0.35 * Math.min(1, (t0 + slice) / plan.seconds));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  return finish(mono, plan, opts, vocalFrames);
}
