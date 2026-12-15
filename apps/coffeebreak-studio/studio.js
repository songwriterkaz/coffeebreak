import { makeSong, isQuotaError, formatResume, allowanceStatus, QUOTA_RECHECK_MS } from "./studio-core.js";
import { mixToWavBlob, wavFilename, wavProgressText, WAV_DONE_TEXT, WAV_FAIL_TEXT, WAV_EMPTY_TEXT } from "./wav-export.mjs";
import {
  DAILY_TARGET, ENGINE_RATES, KEEP_DEFAULT, MAX_BATCH, PAGE_SIZE, REMOTE_LIMIT_COPY, ROW_HEIGHT,
  cleanLibrary, clampBatchCount, createMemoryStore, describeStorage, encodeWav, engineLabel,
  exportAndDrop, formatBytes, memoryStorage, migrateLegacy, pageSlice, planTidy,
  requestPersistentStorage, todayKey, unpackAudio, visibleRows,
} from "./studio-storage.mjs";
import { commitSong, runBatch, seedBatch, shownToday } from "./studio-batch.mjs";
import { renderSong } from "./browser-engine.mjs";
import { openStudioStore } from "./studio-idb.mjs";

const $ = (id) => document.getElementById(id);
const TOKEN_KEY = "cbStudioHfToken";
const CHIPS = ["pop", "female vocal", "male vocal", "country", "rock", "R&B", "soul", "gospel", "hip hop", "EDM", "lofi", "ballad", "piano", "acoustic guitar", "strings", "sad", "happy", "romantic", "energetic", "120 BPM"];
const CBTEST = new URLSearchParams(location.search).get("cbtest") === "1";

let store = null;
let library = [];
let paintedKey = "";
let scrollRaf = 0;
let stopRequested = false;
let batchPromise = null;
let clientPromise = null;
let currentUrl = null;

function setStatus(msg, kind) {
  const s = $("status");
  s.textContent = msg;
  s.className = "status" + (kind ? " " + kind : "");
}
function setBatchStatus(msg, kind) {
  const s = $("batchStatus");
  s.textContent = msg;
  s.className = "status" + (kind ? " " + kind : "");
}
function safeName(t) { return (t || "coffeebreak-song").replace(/[^a-z0-9\- ]/gi, "").trim().replace(/\s+/g, "-").toLowerCase() || "coffeebreak-song"; }
function extOf(blob, url) {
  const t = (blob && blob.type) || "";
  if (/wav/.test(t) || /^data:audio\/wav/.test(url) || /\.wav/i.test(url)) return "wav";
  if (/flac/.test(t) || /\.flac/i.test(url)) return "flac";
  return "mp3";
}
function browserStorage() {
  try {
    localStorage.setItem("__cbStudioProbe", "1");
    localStorage.removeItem("__cbStudioProbe");
    return localStorage;
  } catch (e) {
    return memoryStorage();
  }
}
function cleanOn() {
  return !window.CBCleanVocal || typeof window.CBCleanVocal.isOn !== "function" || window.CBCleanVocal.isOn();
}
function keepValue() {
  const n = Math.floor(Number($("keepN").value));
  if (!n || n < 1) return KEEP_DEFAULT;
  return Math.min(MAX_BATCH, n);
}
function testMax() {
  if (!CBTEST) return Infinity;
  try {
    const n = Number(sessionStorage.getItem("cbtestMax") || "");
    return n > 0 ? n : Infinity;
  } catch (e) {
    return Infinity;
  }
}

const chipBox = $("chips");
CHIPS.forEach((c) => {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = "+ " + c;
  b.onclick = () => { const s = $("style"); s.value = s.value.trim() ? s.value.trim().replace(/,\s*$/, "") + ", " + c : c; };
  chipBox.appendChild(b);
});
$("duration").oninput = () => { $("durOut").textContent = $("duration").value; };
$("token").value = localStorage.getItem(TOKEN_KEY) || "";
$("saveToken").onclick = () => {
  const v = $("token").value.trim();
  if (v && !/^hf_/.test(v)) { setStatus("That doesn't look like a Hugging Face token (it should start with hf_).", "err"); return; }
  if (v) localStorage.setItem(TOKEN_KEY, v); else localStorage.removeItem(TOKEN_KEY);
  setStatus(v ? "Token saved in this browser." : "Token removed.");
};
$("clearToken").onclick = () => { localStorage.removeItem(TOKEN_KEY); $("token").value = ""; setStatus("Token removed."); };

function showSong(title, blobOrUrl, info, scroll) {
  if (currentUrl && currentUrl.startsWith("blob:")) URL.revokeObjectURL(currentUrl);
  const url = typeof blobOrUrl === "string" ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  currentUrl = url;
  $("result").hidden = false;
  $("resTitle").textContent = title;
  $("player").src = url;
  $("dl").href = url;
  $("dl").download = safeName(title) + "." + extOf(typeof blobOrUrl === "string" ? null : blobOrUrl, url);
  $("resInfo").textContent = info || "";
  clearWavProgress();
  if (scroll !== false) $("result").scrollIntoView({ behavior: "smooth", block: "start" });
}

function clearWavProgress() {
  $("wavProgress").hidden = true;
  $("wavBar").value = 0;
  $("wavMsg").textContent = "";
  $("dlWav").disabled = false;
}
function songSourceUrl() {
  const player = $("player");
  if (player.currentSrc) return player.currentSrc;
  const attr = player.getAttribute("src");
  if (!attr) return "";
  try { return new URL(attr, location.href).href; } catch (e) { return ""; }
}
function showWavMessage(text, value) {
  $("wavProgress").hidden = false;
  $("wavMsg").textContent = text;
  $("wavBar").value = value;
}
async function decodeSong(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Could not read the song audio.");
  const bytes = await response.arrayBuffer();
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  try {
    return await ctx.decodeAudioData(bytes.slice(0));
  } finally {
    if (ctx.close) await ctx.close().catch(function () {});
  }
}
function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}
$("dlWav").onclick = async function () {
  const btn = $("dlWav");
  const url = songSourceUrl();
  const title = ($("resTitle").textContent || "").trim();
  if (!url) {
    showWavMessage(WAV_EMPTY_TEXT, 0);
    return;
  }
  btn.disabled = true;
  showWavMessage(wavProgressText(0), 0);
  try {
    const audio = await decodeSong(url);
    const player = $("player");
    const blob = await mixToWavBlob(audio, {
      volume: player.volume,
      muted: player.muted,
      onProgress: function (fraction) {
        const pct = Math.max(0, Math.min(100, Math.round(fraction * 100)));
        showWavMessage(wavProgressText(fraction), pct);
      },
    });
    downloadBlob(blob, wavFilename(title));
    showWavMessage(WAV_DONE_TEXT, 100);
  } catch (e) {
    showWavMessage(WAV_FAIL_TEXT, 0);
  } finally {
    btn.disabled = false;
  }
};

async function toBlob(url) {
  if (typeof url === "string" && url.startsWith("data:")) {
    const match = url.match(/^data:([^;,]+)?;base64,(.+)$/);
    if (!match) throw new Error("The music engine sent an unreadable song.");
    const bin = atob(match[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: match[1] || "audio/wav" });
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error("download failed " + r.status);
  return r.blob();
}

async function loadClient() {
  if (!clientPromise) clientPromise = import("https://cdn.jsdelivr.net/npm/@gradio/client@2.8.0/dist/index.min.js");
  try {
    return await clientPromise;
  } catch (err) {
    clientPromise = null;
    throw err;
  }
}

async function makeRemote(song, onStatus) {
  if (CBTEST) {
    const err = new Error("ZeroGPU quota exceeded");
    err.quota = true;
    err.resumeAt = Date.now() + QUOTA_RECHECK_MS;
    throw err;
  }
  const mod = await loadClient();
  const token = localStorage.getItem(TOKEN_KEY) || "";
  const pool = (await store.getMeta("enginePool")) || { cursor: 0, blocks: {} };
  let res;
  try {
    res = await makeSong(mod.Client, song, onStatus || (() => {}), token, undefined, pool);
  } catch (err) {
    if (err && err.pool) await store.setMeta("enginePool", err.pool);
    throw err;
  }
  if (res.pool) await store.setMeta("enginePool", res.pool);
  let blob = await toBlob(res.url);
  if (cleanOn() && window.CBCleanVocal && typeof window.CBCleanVocal.polishSongBlob === "function") {
    try { blob = await window.CBCleanVocal.polishSongBlob(blob); } catch (e) { /* keep the engine audio */ }
  }
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    mime: blob.type || "audio/mpeg",
    backend: res.backend,
    engineKind: "remote",
  };
}

async function makeBrowser(song) {
  if (CBTEST) {
    return {
      bytes: encodeWav([new Float32Array([0.2, -0.2, 0.2, -0.2])], 8000),
      mime: "audio/wav",
      backend: "In-browser engine",
      engineKind: "browser",
      note: "On-device arrangement. This is not the remote ACE-Step model.",
    };
  }
  let vocal = "karen";
  try {
    if (window.CBVocalSound && typeof window.CBVocalSound.get === "function") vocal = window.CBVocalSound.get();
  } catch (e) { /* Karen's voice stays the default */ }
  const rendered = renderSong(song, { clean: cleanOn(), cleanApi: window.CBCleanVocal, vocal: vocal });
  return rendered;
}

async function blobFromProduced(id, produced) {
  const stored = id ? await store.getAudio(id) : null;
  if (stored) {
    const unpacked = await unpackAudio(stored);
    return new Blob([unpacked.bytes], { type: unpacked.mime || "audio/wav" });
  }
  if (produced && produced.channels) return new Blob([encodeWav(produced.channels, produced.sampleRate)], { type: "audio/wav" });
  if (produced && produced.bytes) return new Blob([produced.bytes], { type: produced.mime || "audio/mpeg" });
  return null;
}

function paintRates() {
  $("remoteLimit").textContent = REMOTE_LIMIT_COPY;
  const ul = $("engineRates");
  ul.replaceChildren();
  [
    ["Remote engine, no token", ENGINE_RATES.remoteFree],
    ["Remote engine, with a token", ENGINE_RATES.remoteToken],
    ["In-browser engine", ENGINE_RATES.browser],
  ].forEach(([name, rate]) => {
    const li = document.createElement("li");
    li.textContent = name + ": " + rate;
    ul.appendChild(li);
  });
}

async function refreshStorage() {
  const report = await Promise.race([
    requestPersistentStorage(navigator.storage),
    new Promise((resolve) => setTimeout(() => resolve(describeStorage(null, false)), 2000)),
  ]);
  $("storageLine").textContent = report.text || describeStorage(null, false).text;
}

async function refreshToday() {
  const n = shownToday(await store.getMeta("madeDay"), Date.now());
  $("todayCount").textContent = "Songs made today: " + n + " / " + DAILY_TARGET.toLocaleString("en-US");
  const counts = await store.getMeta("engineCounts");
  const list = $("engineToday");
  list.replaceChildren();
  const today = counts && counts.key === todayKey(Date.now()) ? counts.counts : null;
  if (!today) return;
  Object.keys(today).sort().forEach((name) => {
    const li = document.createElement("li");
    li.textContent = name + ": " + today[name] + " today";
    list.appendChild(li);
  });
}

function resumeLabel(ts) {
  return formatResume(ts || Date.now() + QUOTA_RECHECK_MS, Date.now());
}

async function renderRemoteNote() {
  const resumeAt = Number(await store.getMeta("remoteResumeAt")) || 0;
  const blocked = resumeAt > Date.now();
  $("remotePause").hidden = !blocked;
  $("tryRemote").hidden = !blocked;
  $("remotePause").textContent = blocked
    ? allowanceStatus(resumeLabel(resumeAt)) + " Until that check, new songs use the in-browser engine."
    : "";
}

async function renderTidyNote() {
  const keep = keepValue();
  const songs = library.length ? library : await store.listSongs();
  const plan = planTidy(songs, keep);
  $("tidyNote").textContent = plan.drop.length
    ? plan.drop.length + " older songs can be exported as a ZIP, then removed. This device keeps the newest " + keep + "."
    : "This device keeps the newest " + keep + " songs. Nothing is waiting to be tidied.";
}

function songRow(song) {
  const li = document.createElement("li");
  const title = document.createElement("div");
  title.className = "t";
  title.textContent = song.title + " ";
  const badge = document.createElement("span");
  badge.className = "engine " + (song.engineKind === "browser" ? "browser" : "remote");
  badge.textContent = engineLabel(song);
  title.appendChild(badge);
  const meta = document.createElement("div");
  meta.className = "m";
  meta.textContent = new Date(song.at || Date.now()).toLocaleString() + " · " + (song.duration || "?") + "s · " + String(song.style || "").slice(0, 90);
  const acts = document.createElement("div");
  acts.className = "acts";
  const play = document.createElement("button");
  play.type = "button"; play.className = "small"; play.textContent = "▶ Play";
  play.onclick = async () => {
    const blob = await blobFromProduced(song.id);
    if (blob && blob.size) showSong(song.title, blob, engineLabel(song));
    else setStatus("Sorry, this song's audio is no longer stored in this browser.", "err");
  };
  const reuse = document.createElement("button");
  reuse.type = "button"; reuse.className = "small ghost"; reuse.textContent = "Reuse lyrics";
  reuse.onclick = () => {
    $("title").value = song.title || "";
    $("style").value = song.style || "";
    $("lyrics").value = song.lyrics || "";
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const del = document.createElement("button");
  del.type = "button"; del.className = "small ghost"; del.textContent = "Delete";
  del.onclick = async () => {
    if (!confirm("Delete \"" + song.title + "\" from this browser?")) return;
    await store.deleteAudio(song.id);
    await store.deleteSong(song.id);
    await renderList();
    await renderTidyNote();
  };
  acts.append(play, reuse, del);
  li.append(title, meta, acts);
  return li;
}

function paintList() {
  const view = $("songView");
  const inner = $("songInner");
  const ul = $("songList");
  const count = library.length;
  if (!count) {
    inner.style.height = "auto";
    ul.style.transform = "none";
    ul.replaceChildren();
    const li = document.createElement("li");
    li.className = "muted";
    li.textContent = "No songs yet. Make your first one above!";
    ul.appendChild(li);
    $("pageLabel").textContent = "Page 1 of 1";
    paintedKey = "empty";
    return;
  }
  const win = visibleRows({
    scrollTop: view.scrollTop,
    viewport: view.clientHeight || 480,
    rowHeight: ROW_HEIGHT,
    count,
    overscan: 4,
  });
  const page = Math.floor(view.scrollTop / (ROW_HEIGHT * PAGE_SIZE)) + 1;
  const info = pageSlice(count, page, PAGE_SIZE);
  $("pageLabel").textContent = "Page " + info.page + " of " + info.pages + " · " + count + " on this device";
  const key = win.start + ":" + win.end + ":" + library.slice(win.start, win.end).map((s) => s.id + ":" + s.at).join(",");
  inner.style.height = win.totalHeight + "px";
  ul.style.transform = "translateY(" + win.paddingTop + "px)";
  if (key === paintedKey) return;
  paintedKey = key;
  const frag = document.createDocumentFragment();
  for (let i = win.start; i < win.end; i++) frag.appendChild(songRow(library[i]));
  ul.replaceChildren(frag);
}

async function renderList() {
  library = await store.listSongs();
  paintedKey = "";
  paintList();
}

function jumpPage(delta) {
  const current = Math.floor($("songView").scrollTop / (ROW_HEIGHT * PAGE_SIZE)) + 1;
  const info = pageSlice(library.length, current + delta, PAGE_SIZE);
  $("songView").scrollTop = info.start * ROW_HEIGHT;
  paintList();
}

function renderProgress(progress) {
  if (!progress || !progress.total) return;
  $("batchBar").value = Math.round((progress.done / progress.total) * 100);
  setBatchStatus("Batch: " + progress.done + " done, " + progress.running + " running, " + progress.queued + " queued, " + progress.failed + " failed.", progress.running ? "busy" : "");
}

function ensureBatch() {
  if (batchPromise) return batchPromise;
  batchPromise = runBatch(store, {
    parallelism: Number($("parallel").value) || 3,
    maxJobs: testMax(),
    autoTidy: !!$("autoExport").checked,
    downloadZip: async (bytes, slice, part) => {
      downloadBlob(new Blob([bytes], { type: "application/zip" }), "coffeebreak-older-songs-" + ((part || 0) + 1) + ".zip");
    },
    shouldStop: () => stopRequested,
    makeRemote: (song) => makeRemote(song, (message) => setBatchStatus(message, "busy")),
    makeBrowser,
    onRemoteBlocked: async (err) => {
      setBatchStatus(allowanceStatus(resumeLabel(err && (err.displayAt || err.resumeAt))) + " Until that check, songs use the in-browser engine.", "err");
      await renderRemoteNote();
    },
    onRemoteBusy: async () => {
      setBatchStatus("Busy (retrying). The free Spaces' queues are full, so this song uses the in-browser engine.", "err");
    },
    onTidyWait: async () => {
      setBatchStatus("Paused so you can export older songs before they are removed.");
      await renderTidyNote();
    },
    onProgress: async (progress) => {
      renderProgress(progress);
      await refreshToday();
      await renderList();
      await renderTidyNote();
    },
  }).catch((err) => {
    setBatchStatus("Batch stopped. " + ((err && err.message) || err), "err");
  }).finally(() => {
    batchPromise = null;
    refreshToday();
    renderList();
    renderRemoteNote();
    refreshStorage();
  });
  return batchPromise;
}

$("go").onclick = async () => {
  await booted;
  const title = $("title").value.trim() || "My Coffeebreak Song";
  const style = $("style").value.trim();
  let lyrics = $("lyrics").value.trim();
  const instrumental = $("instrumental").checked;
  if (!style) { setStatus("Add a few style tags first, like: pop, female vocal, piano.", "err"); return; }
  if (instrumental) lyrics = "[Instrumental]";
  else if (!lyrics) { setStatus("Add some lyrics so there's something to sing (or tick Instrumental).", "err"); return; }
  const song = { style, lyrics, duration: Number($("duration").value), lang: $("lang").value, instrumental };
  const btn = $("go");
  btn.disabled = true;
  btn.textContent = "🎶 Making your song...";
  setStatus("Starting...", "busy");
  try {
    await requestPersistentStorage(navigator.storage).catch(() => {});
    const resumeAt = Number(await store.getMeta("remoteResumeAt")) || 0;
    let produced;
    if (resumeAt <= Date.now()) {
      try {
        setStatus("Working. Starting a free music Space.", "busy");
        produced = await makeRemote(song, (message) => setStatus(message, "busy"));
      } catch (err) {
        const message = (err && (err.message || String(err))) || "";
        if ((err && err.quota) || isQuotaError(message)) {
          await store.setMeta("remoteResumeAt", (err && err.resumeAt) || Date.now() + QUOTA_RECHECK_MS);
          setStatus(allowanceStatus(resumeLabel(err && (err.displayAt || err.resumeAt))) + " This song uses the in-browser engine.", "busy");
          produced = await makeBrowser(song);
          await renderRemoteNote();
        } else if (err && err.busy) {
          setStatus("Busy (retrying). The free Spaces' queues are full, so this song uses the in-browser engine.", "busy");
          produced = await makeBrowser(song);
        } else {
          throw err;
        }
      }
    } else {
      setStatus(allowanceStatus(resumeLabel(resumeAt)) + " This song uses the in-browser engine.", "busy");
      produced = await makeBrowser(song);
    }
    const id = "s" + Date.now();
    try {
      await store.putTemp(id, produced.bytes || encodeWav(produced.channels || [new Float32Array([0])], produced.sampleRate || 16000));
    } catch (e) { /* temp is optional */ }
    await commitSong(store, { id, title, style, lyrics, duration: song.duration }, produced, Date.now());
    if (store.deleteTemp) await store.deleteTemp(id);
    const blob = await blobFromProduced(id, produced);
    const info = engineLabel({ backend: produced.backend, engineKind: produced.engineKind }) + (produced.note ? ". " + produced.note : "");
    if (blob) showSong(title, blob, info);
    setStatus("Done! Your song is ready below.");
    await refreshToday();
    await renderList();
    await renderTidyNote();
    await refreshStorage();
  } catch (err) {
    const message = (err && err.message) || String(err);
    if ((err && err.quota) || isQuotaError(message)) {
      setStatus("The free music engine's daily allowance for your internet connection is used up. The batch maker can keep going on the in-browser engine.", "err");
    } else {
      setStatus("All the free music engines are busy or resting right now. Please try again in a few minutes. (" + message + ")", "err");
    }
    if (err && err.all) console.warn("Coffeebreak Studio engine errors:", err.all);
  } finally {
    btn.disabled = false;
    btn.textContent = "🎤 Make my song";
  }
};

$("batchGo").onclick = async () => {
  await booted;
  const count = clampBatchCount($("batchCount").value);
  $("batchCount").value = String(count);
  await store.setMeta("keepN", keepValue());
  await store.setMeta("tidyWait", 0);
  await requestPersistentStorage(navigator.storage).catch(() => {});
  await seedBatch(store, {
    count,
    styleMix: $("styleMix").value,
    lyricSource: $("lyricSource").value,
    lyrics: $("lyrics").value,
    title: $("title").value.trim() || "Coffeebreak Song",
    duration: Number($("duration").value),
    lang: $("lang").value,
    instrumental: $("instrumental").checked,
  });
  stopRequested = false;
  setBatchStatus("Batch queued. The remote engine stops at its own daily limit. The in-browser engine keeps going.", "busy");
  ensureBatch();
};

$("batchStop").onclick = () => {
  stopRequested = true;
  setBatchStatus("Pausing after the songs already started. Reload the page and the queue continues.");
};

$("tryRemote").onclick = async () => {
  await booted;
  await store.setMeta("remoteResumeAt", 0);
  await store.setMeta("enginePool", { cursor: 0, blocks: {} });
  await renderRemoteNote();
  setBatchStatus("Working. The free Spaces will be tried again. A full queue retries on its own. An allowance check is about every 15 minutes.");
};

$("keepN").onchange = async () => {
  await booted;
  await store.setMeta("keepN", keepValue());
  await renderTidyNote();
};

$("exportOlder").onclick = async () => {
  await booted;
  const result = await exportAndDrop(store, keepValue(), {
    download: (bytes, slice, part) => {
      downloadBlob(new Blob([bytes], { type: "application/zip" }), "coffeebreak-older-songs-" + ((part || 0) + 1) + ".zip");
    },
  });
  await store.setMeta("tidyWait", 0);
  setStatus(result.dropped ? "Exported " + result.dropped + " older songs, then removed them from this device." : "The newest songs already fit on this device.");
  await renderList();
  await renderTidyNote();
  const jobs = await store.listJobs();
  if (jobs.some((job) => job.status === "queued" || job.status === "running")) ensureBatch();
};

$("removeOlder").onclick = async () => {
  await booted;
  const plan = planTidy(await store.listSongs(), keepValue());
  if (!plan.drop.length) { setStatus("The newest songs already fit on this device."); return; }
  if (!confirm("Remove " + plan.drop.length + " older songs from this device without a ZIP? Export them first if you want to keep them.")) return;
  const result = await exportAndDrop(store, keepValue(), { skipZip: true });
  await store.setMeta("tidyWait", 0);
  setStatus("Removed " + result.dropped + " older songs from this device.");
  await renderList();
  await renderTidyNote();
};

$("cleanBtn").onclick = async () => {
  await booted;
  if (!confirm("Clean up cached model files, temporary audio, failed or empty songs, and duplicates?")) return;
  const before = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => ({ usage: 0 })) : { usage: 0 };
  const report = await cleanLibrary(store, { caches: window.caches, cachePrefixes: ["cb-studio", "ace-step"] });
  const after = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate().catch(() => ({ usage: 0 })) : { usage: 0 };
  const deviceFreed = Math.max(0, (before.usage || 0) - (after.usage || 0));
  const freed = Math.max(report.freed, deviceFreed);
  $("cleanMsg").hidden = false;
  $("cleanMsg").textContent = "Clean up finished. Space freed: " + formatBytes(freed) + ". Removed " + report.removedFailed + " failed, " + report.removedEmpty + " empty, " + report.removedDuplicates + " duplicates.";
  await refreshStorage();
  await renderList();
};

$("pagePrev").onclick = () => jumpPage(-1);
$("pageNext").onclick = () => jumpPage(1);
$("songView").addEventListener("scroll", () => {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; paintList(); });
});

async function boot() {
  try {
    try { store = await openStudioStore(); }
    catch (e) { store = createMemoryStore(); }
    await migrateLegacy(store, browserStorage(), async (id) => store.getAudio(id));
    const keep = await store.getMeta("keepN");
    $("keepN").value = String(keep || KEEP_DEFAULT);
    if (!keep) await store.setMeta("keepN", KEEP_DEFAULT);
    paintRates();
    await refreshStorage();
    await refreshToday();
    await renderRemoteNote();
    await renderList();
    await renderTidyNote();
    const jobs = await store.listJobs();
    if (!(await store.getMeta("tidyWait")) && jobs.some((job) => job.status === "queued" || job.status === "running")) {
      setBatchStatus("Resuming the saved batch.", "busy");
      ensureBatch();
    }
  } catch (err) {
    console.warn(err);
    setStatus("This browser blocked saved songs. You can still make a song and download it.", "err");
  } finally {
    window.__cbStudioReady = true;
  }
}

const booted = boot();
