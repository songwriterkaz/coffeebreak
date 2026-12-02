// Render the song the listener hears to a 16-bit 44.1 kHz stereo WAV.
export const WAV_SAMPLE_RATE = 44100;
export const WAV_DONE_TEXT = "Saved your song as WAV.";
export const WAV_FAIL_TEXT = "Could not render this song as WAV. Try the original download.";
export const WAV_EMPTY_TEXT = "Make or open a song first, then save it as WAV.";

export function wavFilename(title) {
  const cleaned = String(title || "")
    .replace(/[^a-z0-9\- ]/gi, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase();
  return (cleaned || "coffeebreak-song") + ".wav";
}

export function wavProgressText(fraction) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(fraction) * 100)));
  return "Rendering WAV, " + (Number.isFinite(pct) ? pct : 0) + " percent.";
}

function writeStr(view, offset, text) {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
}

function floatToInt16(sample) {
  const x = Math.max(-1, Math.min(1, Number(sample) || 0));
  const scaled = x < 0 ? x * 32768 : x * 32767;
  return Math.max(-32768, Math.min(32767, Math.round(scaled)));
}

export function encodeWavPcm16(buffer) {
  const channels = buffer.numberOfChannels;
  const frames = buffer.length;
  const sampleRate = buffer.sampleRate;
  const dataBytes = frames * channels * 2;
  const ab = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(ab);
  const chans = [];
  for (let c = 0; c < channels; c++) chans.push(buffer.getChannelData(c));
  writeStr(view, 0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(view, 8, "WAVE");
  writeStr(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(view, 36, "data");
  view.setUint32(40, dataBytes, true);
  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      view.setInt16(offset, floatToInt16(chans[c][i]), true);
      offset += 2;
    }
  }
  return ab;
}

function heardGain(options) {
  if (options && options.muted) return 0;
  if (options && options.volume != null && Number.isFinite(Number(options.volume))) {
    return Math.max(0, Math.min(1, Number(options.volume)));
  }
  return 1;
}

export async function renderHeardMix(audioBuffer, options) {
  const opts = options || {};
  const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : function () {};
  const duration = Number.isFinite(audioBuffer.duration) && audioBuffer.duration > 0
    ? audioBuffer.duration
    : audioBuffer.length / audioBuffer.sampleRate;
  const length = Math.max(1, Math.ceil(duration * WAV_SAMPLE_RATE));
  const Offline = opts.OfflineAudioContext || globalThis.OfflineAudioContext;
  if (typeof Offline !== "function") throw new Error("This browser cannot render a WAV.");
  const offline = new Offline(2, length, WAV_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = audioBuffer;
  const gain = offline.createGain();
  gain.gain.value = heardGain(opts);
  source.connect(gain);
  gain.connect(offline.destination);
  source.start(0);
  onProgress(0);
  if (duration >= 0.25 && typeof offline.suspend === "function") {
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const at = duration * (i / steps);
      try {
        offline.suspend(at).then(function () {
          try { onProgress(i / steps); } catch (err) { /* keep rendering */ }
          if (typeof offline.resume === "function") return offline.resume();
        }).catch(function () {});
      } catch (err) { /* this browser rejected a progress checkpoint */ }
    }
  }
  const rendered = await offline.startRendering();
  onProgress(1);
  return rendered;
}

export async function mixToWavBlob(audioBuffer, options) {
  const rendered = await renderHeardMix(audioBuffer, options);
  return new Blob([encodeWavPcm16(rendered)], { type: "audio/wav" });
}
