// Device storage for Coffeebreak Studio: compressed audio, tidy, ZIP, paging.
export const LIST_KEY = "cbStudioSongs.v1";
export const KEEP_DEFAULT = 500;
export const DAILY_TARGET = 12000;
export const MAX_BATCH = 12000;
export const PAGE_SIZE = 40;
export const ROW_HEIGHT = 148;

export const REMOTE_LIMIT_COPY =
  "These free Spaces share one GPU allowance. A live check used about 3 seconds for a 10-second ACE-Step Jam song, and ACE-Step 1.5 asks for 180 seconds, so a full allowance is dozens of short Jam songs or about one 1.5 song. A free Hugging Face key raises the shared allowance to about 5 minutes. The public servers will not make 12,000 remote-quality songs in a day. When an allowance or a full queue hits, the batch tries the next Space, checks again about every 15 minutes, and keeps going on the in-browser engine. Each song is labelled with the engine that made it.";

export const ENGINE_RATES = {
  remoteFree: "about 3 seconds of shared GPU per 10-second ACE-Step Jam song, or one ACE-Step 1.5 song when 180 seconds are free. Not 12,000.",
  remoteToken: "about 5 minutes of shared GPU a day with a free read key (Hugging Face's published free-account figure). Still one pool for every Space, not 12,000 remote-quality songs.",
  browser: "about 12,000 songs a day while this tab stays open, at on-device quality",
};

export function formatBytes(n) {
  const v = Math.max(0, Number(n) || 0);
  if (v < 1024) return Math.round(v) + " B";
  if (v < 1024 * 1024) return (v / 1024).toFixed(1) + " KB";
  if (v < 1024 * 1024 * 1024) return (v / (1024 * 1024)).toFixed(1) + " MB";
  return (v / (1024 * 1024 * 1024)).toFixed(1) + " GB";
}

export function describeStorage(estimate, persisted) {
  const used = (estimate && estimate.usage) || 0;
  const quota = (estimate && estimate.quota) || 0;
  const free = Math.max(0, quota - used);
  const text = "Storage " + formatBytes(used) + " used, " + formatBytes(free) + " free. " +
    (persisted ? "Kept on this device." : "The browser may clear this.");
  return { used, free, quota, persisted: !!persisted, text };
}

export async function requestPersistentStorage(storage) {
  if (!storage) return { persisted: false, estimate: { usage: 0, quota: 0 }, ...describeStorage(null, false) };
  let persisted = false;
  try {
    if (storage.persisted) persisted = await storage.persisted();
    if (!persisted && storage.persist) persisted = await storage.persist();
  } catch (e) { /* private mode */ }
  let estimate = { usage: 0, quota: 0 };
  try {
    if (storage.estimate) estimate = (await storage.estimate()) || estimate;
  } catch (e) { /* estimate blocked */ }
  return { persisted: !!persisted, estimate, ...describeStorage(estimate, persisted) };
}

export function todayKey(ts) {
  const d = new Date(ts || Date.now());
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return d.getFullYear() + "-" + m + "-" + day;
}

export function startOfLocalDay(ts) {
  const d = new Date(ts || Date.now());
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function clampBatchCount(n) {
  const x = Math.floor(Number(n) || 0);
  if (x < 1) return 1;
  if (x > MAX_BATCH) return MAX_BATCH;
  return x;
}

export function stylesFor(text, index) {
  const lines = String(text || "").split(/\n+/).map((s) => s.trim()).filter(Boolean);
  const list = lines.length ? lines : ["upbeat pop, female vocal, acoustic guitar, warm, 110 BPM"];
  return list[index % list.length];
}

export const BUILTIN_LYRICS = [
  "[verse]\nMorning coffee, sunshine on my face\nCoffeebreak, my favourite place\n\n[chorus]\nSing it loud, sing it sweet\nCoffeebreak with a happy beat",
  "[verse]\nKettle sings, the day can start\nWarm cup sitting by my heart\n\n[chorus]\nOne more song before I go\nCoffee steam and radio",
  "[verse]\nRain on the tin, boots by the door\nWrite it down, then write some more\n\n[chorus]\nHold the note, let it ring\nCoffeebreak is where I sing",
  "[verse]\nStreetlight gold on a quiet street\nHum the line, tap the beat\n\n[chorus]\nSoft and clear, say the words\nSo anybody could be heard",
  "[verse]\nSaturday, the cafe glows\nFriends drop in, the chorus grows\n\n[chorus]\nPass the sugar, pass the song\nWe can stay the whole day long",
  "[verse]\nNotebook open, pencil worn\nA little tune from early dawn\n\n[chorus]\nKeep it simple, keep it kind\nLeave a melody behind",
  "[verse]\nHighway hum and thermos tea\nWindow down, the chorus free\n\n[chorus]\nMiles of sky, a steady drum\nSing until the morning comes",
  "[verse]\nPorch light on, the crickets play\nI will try the bridge today\n\n[chorus]\nClear and close, like a friend\nSing it once and sing again",
];

export function lyricsFor(source, text, index) {
  if (source === "builtin") return BUILTIN_LYRICS[index % BUILTIN_LYRICS.length];
  if (source === "lines") {
    const blocks = String(text || "").split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    const list = blocks.length ? blocks : ["[verse]\nLa la la"];
    return list[index % list.length];
  }
  const box = String(text || "").trim();
  return box || "[verse]\nLa la la";
}

export function visibleRows({ scrollTop, viewport, rowHeight, count, overscan = 4 }) {
  const rh = rowHeight > 0 ? rowHeight : 1;
  const start = Math.max(0, Math.floor((scrollTop || 0) / rh) - overscan);
  const end = Math.min(count || 0, Math.ceil(((scrollTop || 0) + (viewport || 0)) / rh) + overscan);
  return {
    start,
    end,
    paddingTop: start * rh,
    paddingBottom: Math.max(0, ((count || 0) - end) * rh),
    totalHeight: (count || 0) * rh,
  };
}

export function pageSlice(count, page, pageSize = PAGE_SIZE) {
  const size = pageSize > 0 ? pageSize : PAGE_SIZE;
  const total = count || 0;
  const pages = Math.max(1, Math.ceil(total / size) || 1);
  const p = Math.min(pages, Math.max(1, page || 1));
  const start = (p - 1) * size;
  const end = Math.min(total, start + size);
  return { page: p, pages, start, end };
}

export function planTidy(songs, keepN) {
  const keep = Math.max(1, keepN || KEEP_DEFAULT);
  const sorted = (songs || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  return { keep: sorted.slice(0, keep), drop: sorted.slice(keep) };
}

export function songKey(song) {
  return [song && song.title, song && song.style, song && song.lyrics, song && song.duration]
    .map((x) => String(x == null ? "" : x).trim().toLowerCase())
    .join("\n");
}

export function duplicateIds(songs) {
  const groups = new Map();
  for (const song of songs || []) {
    const key = songKey(song);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(song);
  }
  const drop = [];
  for (const arr of groups.values()) {
    if (arr.length < 2) continue;
    arr.sort((a, b) => (b.at || 0) - (a.at || 0));
    const keep = arr.find((s) => (s.bytes || 0) > 0) || arr[0];
    for (const song of arr) if (song.id !== keep.id) drop.push(song.id);
  }
  return drop;
}

export function engineLabel(song) {
  if (!song) return "";
  if (song.engineKind === "browser" || /in-browser/i.test(song.backend || "")) return "In-browser engine";
  if (song.backend) return "Remote · " + song.backend;
  return "Remote engine";
}

export function memoryStorage(initial) {
  const map = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
  };
}

function copySong(song) {
  return song ? { ...song } : null;
}

export function createMemoryStore() {
  const songs = new Map();
  const audio = new Map();
  const jobs = new Map();
  const meta = new Map();
  const weights = new Map();
  const temp = new Map();
  return {
    async putSong(song) { songs.set(song.id, { ...song }); },
    async getSong(id) { return copySong(songs.get(id)); },
    async deleteSong(id) { songs.delete(id); },
    async listSongs() {
      return [...songs.values()].map((s) => ({ ...s })).sort((a, b) => (b.at || 0) - (a.at || 0));
    },
    async putAudio(id, bytes) { audio.set(id, toU8(bytes).slice()); },
    async getAudio(id) {
      const value = audio.get(id);
      return value ? value.slice() : null;
    },
    async deleteAudio(id) { audio.delete(id); },
    async putJob(job) { jobs.set(job.id, { ...job }); },
    async getJob(id) {
      const job = jobs.get(id);
      return job ? { ...job } : null;
    },
    async deleteJob(id) { jobs.delete(id); },
    async listJobs() {
      return [...jobs.values()].map((j) => ({ ...j })).sort((a, b) => (a.index || 0) - (b.index || 0));
    },
    async putWeight(id, bytes) { weights.set(id, toU8(bytes).slice()); },
    async clearWeights() {
      let freed = 0;
      for (const value of weights.values()) freed += value.byteLength || 0;
      weights.clear();
      return freed;
    },
    async putTemp(id, bytes) { temp.set(id, toU8(bytes).slice()); },
    async deleteTemp(id) { temp.delete(id); },
    async clearTemp() {
      let freed = 0;
      for (const value of temp.values()) freed += value.byteLength || 0;
      temp.clear();
      return freed;
    },
    async getMeta(key) {
      if (!meta.has(key)) return null;
      const value = meta.get(key);
      if (value && typeof value === "object") return { ...value };
      return value;
    },
    async setMeta(key, value) { meta.set(key, value); },
  };
}

export function toU8(value) {
  if (!value) return new Uint8Array();
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  if (typeof value.arrayBuffer === "function" && typeof value.size === "number") return new Uint8Array();
  return new Uint8Array(value);
}

export async function bytesOf(value) {
  if (!value) return new Uint8Array();
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (value.bytes) return bytesOf(value.bytes);
  if (typeof value.arrayBuffer === "function") return new Uint8Array(await value.arrayBuffer());
  return toU8(value);
}

export function sniffMime(bytes) {
  const u8 = toU8(bytes);
  const head = String.fromCharCode(u8[0] || 0, u8[1] || 0, u8[2] || 0, u8[3] || 0);
  if (head.startsWith("RIFF")) return "audio/wav";
  if (head.startsWith("fLaC")) return "audio/flac";
  if (head.startsWith("OggS")) return "audio/ogg";
  if (head.startsWith("ID3") || u8[0] === 0xff) return "audio/mpeg";
  return "application/octet-stream";
}

async function gzipBytes(u8) {
  if (typeof CompressionStream === "function") {
    const stream = new Blob([u8]).stream().pipeThrough(new CompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const { gzipSync } = await import("node:zlib");
  return new Uint8Array(gzipSync(u8));
}

async function gunzipBytes(u8) {
  if (typeof DecompressionStream === "function") {
    const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  const { gunzipSync } = await import("node:zlib");
  return new Uint8Array(gunzipSync(u8));
}

export async function packAudio(bytes, mime) {
  const raw = toU8(bytes);
  const type = mime || "application/octet-stream";
  const already = /mpeg|mp3|flac|ogg|mp4|aac/i.test(type);
  const payload = already ? raw : await gzipBytes(raw);
  const mimeBytes = new TextEncoder().encode(type);
  const out = new Uint8Array(16 + mimeBytes.length + payload.length);
  const view = new DataView(out.buffer);
  out[0] = 0x43; out[1] = 0x42; out[2] = 0x53; out[3] = 0x5a;
  out[4] = 1;
  out[5] = already ? 2 : 1;
  view.setUint16(6, mimeBytes.length, true);
  view.setUint32(8, raw.length, true);
  out.set(mimeBytes, 16);
  out.set(payload, 16 + mimeBytes.length);
  return { bytes: out, codec: already ? "file" : "gzip", mime: type };
}

export async function unpackAudio(bytes) {
  const u8 = toU8(bytes);
  if (u8.length < 16 || u8[0] !== 0x43 || u8[1] !== 0x42 || u8[2] !== 0x53 || u8[3] !== 0x5a) {
    return { bytes: u8.slice(), mime: sniffMime(u8) };
  }
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const mimeLen = view.getUint16(6, true);
  const mime = new TextDecoder().decode(u8.subarray(16, 16 + mimeLen));
  const payload = u8.subarray(16 + mimeLen);
  const raw = u8[5] === 1 ? await gunzipBytes(payload) : payload.slice();
  return { bytes: toU8(raw), mime: mime || "application/octet-stream" };
}

export function decodeLegacyAudio(value) {
  if (!value) return null;
  if (value instanceof Uint8Array) return { bytes: value, mime: sniffMime(value) };
  if (value instanceof ArrayBuffer) return decodeLegacyAudio(new Uint8Array(value));
  const text = String(value).trim();
  let b64 = text;
  let mime = "application/octet-stream";
  const match = text.match(/^data:([^;,]+)?(?:;charset=[^;,]+)?;base64,([\s\S]+)$/i);
  if (match) {
    mime = match[1] || mime;
    b64 = match[2];
  } else if (!/^[A-Za-z0-9+/=\s]+$/.test(text) || text.length < 16) {
    return null;
  }
  const bin = atob(b64.replace(/\s/g, ""));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (mime === "application/octet-stream") mime = sniffMime(bytes);
  return { bytes, mime };
}

function isPacked(bytes) {
  return bytes && bytes.length >= 4 && bytes[0] === 0x43 && bytes[1] === 0x42 && bytes[2] === 0x53 && bytes[3] === 0x5a;
}

export async function migrateLegacy(store, storage, getOldAudio) {
  if (await store.getMeta("migratedV2")) return { migrated: 0 };
  let list = [];
  try { list = JSON.parse((storage && storage.getItem(LIST_KEY)) || "[]"); } catch (e) { list = []; }
  if (!Array.isArray(list)) list = [];
  let migrated = 0;
  for (const item of list) {
    if (!item || !item.id) continue;
    let extracted = decodeLegacyAudio(item.audio || item.data || item.b64 || item.audioBase64);
    if (!extracted && getOldAudio) {
      const old = await getOldAudio(item.id);
      if (old) {
        const bytes = await bytesOf(old);
        extracted = { bytes, mime: old.type || sniffMime(bytes) };
      }
    }
    let packed = null;
    if (extracted && extracted.bytes && extracted.bytes.length) {
      packed = isPacked(extracted.bytes)
        ? { bytes: extracted.bytes, codec: "gzip", mime: extracted.mime || "application/octet-stream" }
        : await packAudio(extracted.bytes, extracted.mime);
      await store.putAudio(item.id, packed.bytes);
    }
    await store.putSong({
      id: item.id,
      title: item.title || "Song",
      style: item.style || "",
      lyrics: item.lyrics || "",
      duration: item.duration || 0,
      at: item.at || 0,
      backend: item.backend || "",
      engineKind: item.engineKind || (/in-browser/i.test(item.backend || "") ? "browser" : "remote"),
      status: packed ? "ok" : (item.status || "empty"),
      bytes: packed ? packed.bytes.byteLength : 0,
      codec: packed ? packed.codec : "",
      mime: packed ? packed.mime : "",
    });
    migrated += 1;
  }
  if (storage) storage.removeItem(LIST_KEY);
  await store.setMeta("migratedV2", 1);
  return { migrated };
}

function crc32(bytes) {
  let crc = ~0;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

function concat(parts) {
  let size = 0;
  for (const part of parts) size += part.length;
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export function zipName(song, mime) {
  const base = String((song && (song.title || song.id)) || "song")
    .replace(/[^a-z0-9\- ]/gi, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase() || "song";
  const ext = /mpeg|mp3/i.test(mime || "") ? "mp3"
    : /wav/i.test(mime || "") ? "wav"
    : /flac/i.test(mime || "") ? "flac"
    : /ogg/i.test(mime || "") ? "ogg"
    : "audio";
  return base + "-" + String((song && song.id) || "song").replace(/[^a-z0-9\-]/gi, "").slice(-12) + "." + ext;
}

export function buildZip(files) {
  const encoder = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const file of files || []) {
    const name = encoder.encode(String(file.name || "song.audio").slice(0, 180));
    const data = toU8(file.bytes);
    const crc = crc32(data);
    const local = new Uint8Array(30 + name.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(8, 0, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, data.length, true);
    view.setUint32(22, data.length, true);
    view.setUint16(26, name.length, true);
    local.set(name, 30);
    parts.push(local, data);
    const cen = new Uint8Array(46 + name.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    cen.set(name, 46);
    central.push(cen);
    offset += local.length + data.length;
  }
  const centralBytes = concat(central);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, (files || []).length, true);
  ev.setUint16(10, (files || []).length, true);
  ev.setUint32(12, centralBytes.length, true);
  ev.setUint32(16, offset, true);
  return concat([...parts, centralBytes, end]);
}

export async function exportAndDrop(store, keepN, opts = {}) {
  const keep = Math.max(1, keepN || KEEP_DEFAULT);
  const plan = planTidy(await store.listSongs(), keep);
  if (!plan.drop.length) return { dropped: 0 };
  const chunk = opts.chunk || 40;
  let dropped = 0;
  let part = 0;
  for (let i = 0; i < plan.drop.length; i += chunk) {
    const slice = plan.drop.slice(i, i + chunk);
    if (!opts.skipZip) {
      const files = [];
      for (const song of slice) {
        const stored = await store.getAudio(song.id);
        const unpacked = stored ? await unpackAudio(stored) : { bytes: new Uint8Array(), mime: "application/octet-stream" };
        files.push({ name: zipName(song, unpacked.mime), bytes: unpacked.bytes });
      }
      const zip = buildZip(files);
      if (opts.download) await opts.download(zip, slice, part);
    }
    for (const song of slice) {
      await store.deleteAudio(song.id);
      await store.deleteSong(song.id);
    }
    dropped += slice.length;
    part += 1;
  }
  return { dropped };
}

export async function clearNamedCaches(cachesApi, prefixes) {
  if (!cachesApi || !cachesApi.keys) return [];
  const keys = await cachesApi.keys();
  const removed = [];
  for (const key of keys) {
    const name = String(key);
    if ((prefixes || []).some((prefix) => name.startsWith(prefix))) {
      await cachesApi.delete(name);
      removed.push(name);
    }
  }
  return removed;
}

function byteLengthOf(value) {
  if (!value) return 0;
  if (value instanceof Uint8Array) return value.byteLength;
  if (value.byteLength != null && typeof value.byteLength === "number") return value.byteLength;
  if (typeof value.size === "number") return value.size;
  return 0;
}

export async function cleanLibrary(store, opts = {}) {
  let freed = 0;
  if (store.clearWeights) freed += await store.clearWeights();
  if (store.clearTemp) freed += await store.clearTemp();
  const cachesRemoved = await clearNamedCaches(opts.caches, opts.cachePrefixes || ["cb-studio", "ace-step"]);
  const songs = await store.listSongs();
  const dupes = new Set(duplicateIds(songs));
  let removedDuplicates = 0;
  let removedFailed = 0;
  let removedEmpty = 0;
  for (const song of songs) {
    const audio = await store.getAudio(song.id);
    const len = byteLengthOf(audio);
    const failed = song.status === "failed";
    const empty = !failed && len === 0;
    const dupe = !failed && !empty && dupes.has(song.id);
    if (!failed && !empty && !dupe) continue;
    if (failed) removedFailed += 1;
    else if (empty) removedEmpty += 1;
    else removedDuplicates += 1;
    freed += len;
    await store.deleteAudio(song.id);
    await store.deleteSong(song.id);
  }
  return { freed, removedDuplicates, removedFailed, removedEmpty, clearedWeights: true, cachesRemoved };
}

export function encodeWav(channels, sampleRate) {
  const list = channels && channels.length ? channels : [new Float32Array(0)];
  const frames = list[0].length;
  const ch = list.length;
  const sr = sampleRate > 0 ? sampleRate : 16000;
  const data = frames * ch * 2;
  const buffer = new ArrayBuffer(44 + data);
  const view = new DataView(buffer);
  function write(offset, text) {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  }
  write(0, "RIFF");
  view.setUint32(4, 36 + data, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, data, true);
  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < ch; c++) {
      let sample = list[c][i] || 0;
      if (sample > 1) sample = 1;
      if (sample < -1) sample = -1;
      view.setInt16(offset, sample < 0 ? sample * 32768 : sample * 32767, true);
      offset += 2;
    }
  }
  return new Uint8Array(buffer);
}
