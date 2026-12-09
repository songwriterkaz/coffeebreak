import { isQuotaError, QUOTA_RECHECK_MS } from "./studio-core.js";
import {
  DAILY_TARGET,
  KEEP_DEFAULT,
  clampBatchCount,
  encodeWav,
  exportAndDrop,
  lyricsFor,
  packAudio,
  stylesFor,
  todayKey,
  toU8,
} from "./studio-storage.mjs";

export { DAILY_TARGET };

function clock(now) {
  if (typeof now === "function") return now();
  if (typeof now === "number") return now;
  return Date.now();
}

export function shownToday(meta, now) {
  const key = todayKey(clock(now));
  if (!meta || meta.key !== key) return 0;
  return meta.count | 0;
}

let madeChain = Promise.resolve();

export function noteSongMade(store, now) {
  const run = madeChain.then(async () => {
    const key = todayKey(clock(now));
    const current = await store.getMeta("madeDay");
    const record = current && current.key === key ? { key, count: current.count | 0 } : { key, count: 0 };
    record.count += 1;
    await store.setMeta("madeDay", record);
    return record.count;
  });
  madeChain = run.then(() => {}, () => {});
  return run;
}

export async function seedBatch(store, spec) {
  const count = clampBatchCount(spec.count);
  const now = clock(spec.now);
  const batchId = spec.batchId || ("b" + now + "-" + Math.floor(Math.random() * 1e6));
  const jobs = [];
  for (let i = 0; i < count; i++) {
    const style = stylesFor(spec.styleMix, i);
    const lyrics = spec.instrumental ? "[Instrumental]" : lyricsFor(spec.lyricSource || "box", spec.lyrics, i);
    const job = {
      id: batchId + "-" + i,
      batchId,
      index: i,
      title: (spec.title || "Coffeebreak Song") + " " + (i + 1),
      style,
      lyrics,
      duration: spec.duration,
      lang: spec.lang || "en",
      instrumental: !!spec.instrumental,
      status: "queued",
      engine: "",
      engineKind: "",
      error: "",
      songId: "",
      at: 0,
      createdAt: now,
    };
    jobs.push(job);
    await store.putJob(job);
  }
  await store.setMeta("activeBatchId", batchId);
  return { batchId, jobs };
}

export async function resumeRunning(store) {
  const jobs = await store.listJobs();
  for (const job of jobs) {
    if (job.status === "running") {
      job.status = "queued";
      job.error = "";
      await store.putJob(job);
    }
  }
}

export function batchProgress(jobs, batchId) {
  const mine = batchId ? (jobs || []).filter((job) => job.batchId === batchId) : (jobs || []);
  const done = mine.filter((job) => job.status === "done").length;
  const failed = mine.filter((job) => job.status === "failed").length;
  const running = mine.filter((job) => job.status === "running").length;
  const queued = mine.filter((job) => job.status === "queued").length;
  return { done, failed, running, queued, total: mine.length };
}

async function producedBytes(produced) {
  if (produced && produced.channels) {
    return { bytes: encodeWav(produced.channels, produced.sampleRate || 16000), mime: "audio/wav" };
  }
  return { bytes: toU8(produced && produced.bytes), mime: (produced && produced.mime) || "application/octet-stream" };
}

export async function commitSong(store, fields, produced, now) {
  const when = clock(now);
  const raw = await producedBytes(produced);
  const packed = await packAudio(raw.bytes, raw.mime);
  const record = {
    id: fields.id,
    title: fields.title,
    style: fields.style,
    lyrics: fields.lyrics,
    duration: fields.duration,
    at: when,
    backend: (produced && produced.backend) || "",
    engineKind: (produced && produced.engineKind) || "",
    status: "ok",
    bytes: packed.bytes.byteLength,
    codec: packed.codec,
    mime: packed.mime,
  };
  await store.putAudio(fields.id, packed.bytes);
  await store.putSong(record);
  await noteSongMade(store, when);
  await noteEngineMade(store, (produced && produced.backend) || (produced && produced.engineKind) || "In-browser engine", when);
  return record;
}

export function noteEngineMade(store, name, now) {
  const run = madeChain.then(async () => {
    const key = todayKey(clock(now));
    const current = await store.getMeta("engineCounts");
    const record = current && current.key === key ? { key, counts: Object.assign({}, current.counts) } : { key, counts: {} };
    const label = name || "Remote engine";
    record.counts[label] = (record.counts[label] || 0) + 1;
    await store.setMeta("engineCounts", record);
    return record;
  });
  madeChain = run.then(() => {}, () => {});
  return run;
}

async function tidyIfNeeded(store, opts) {
  if (!opts || opts.autoTidy == null) return false;
  const keep = Number(await store.getMeta("keepN")) || KEEP_DEFAULT;
  const songs = await store.listSongs();
  if (songs.length <= keep) return false;
  if (opts.autoTidy) {
    await exportAndDrop(store, keep, { download: opts.downloadZip, chunk: opts.tidyChunk || 40 });
    await store.setMeta("tidyWait", 0);
    return false;
  }
  await store.setMeta("tidyWait", 1);
  return true;
}

export async function runBatch(store, opts = {}) {
  const parallelism = Math.max(1, Math.min(4, opts.parallelism || 3));
  const maxJobs = opts.maxJobs || Infinity;
  const tick = () => clock(opts.now);
  await resumeRunning(store);
  let remoteResumeAt = Number(await store.getMeta("remoteResumeAt")) || 0;
  let started = 0;
  const active = new Set();

  async function work(job) {
    try {
      const song = {
        style: job.style,
        lyrics: job.lyrics,
        duration: job.duration,
        lang: job.lang,
        instrumental: job.instrumental,
      };
      let produced = null;
      let useBrowser = remoteResumeAt > tick();
      if (!useBrowser) {
        try {
          produced = await opts.makeRemote(song, job);
        } catch (err) {
          const message = (err && (err.message || String(err))) || "remote engine failed";
          if ((err && err.quota) || isQuotaError(message)) {
            remoteResumeAt = (err && err.resumeAt) || (tick() + QUOTA_RECHECK_MS);
            await store.setMeta("remoteResumeAt", remoteResumeAt);
            useBrowser = true;
            if (opts.onRemoteBlocked) await opts.onRemoteBlocked(err);
          } else if (err && err.busy) {
            useBrowser = true;
            if (opts.onRemoteBusy) await opts.onRemoteBusy(err);
          } else {
            job.status = "failed";
            job.error = message;
            await store.putJob(job);
            if (opts.onProgress) await opts.onProgress(batchProgress(await store.listJobs(), await store.getMeta("activeBatchId")));
            return;
          }
        }
      }
      if (useBrowser) produced = await opts.makeBrowser(song, job);
      const record = await commitSong(store, job, produced, tick());
      job.status = "done";
      job.engine = record.backend;
      job.engineKind = record.engineKind;
      job.songId = record.id;
      job.at = record.at;
      job.error = "";
      await store.putJob(job);
      const paused = await tidyIfNeeded(store, opts);
      if (opts.onProgress) await opts.onProgress(batchProgress(await store.listJobs(), job.batchId));
      if (paused && opts.onTidyWait) await opts.onTidyWait();
    } catch (err) {
      job.status = "failed";
      job.error = (err && err.message) || String(err);
      await store.putJob(job);
      if (opts.onProgress) await opts.onProgress(batchProgress(await store.listJobs(), job.batchId));
    }
  }

  while (true) {
    if (await store.getMeta("tidyWait")) {
      if (active.size === 0) break;
      await Promise.race(active);
      continue;
    }
    if (opts.shouldStop && opts.shouldStop()) {
      if (active.size === 0) break;
      await Promise.race(active);
      continue;
    }
    const queued = (await store.listJobs()).filter((job) => job.status === "queued");
    if (started >= maxJobs || !queued.length) {
      if (active.size === 0) break;
      await Promise.race(active);
      continue;
    }
    while (active.size < parallelism && queued.length && started < maxJobs) {
      const job = queued.shift();
      job.status = "running";
      await store.putJob(job);
      started += 1;
      const task = work(job).finally(() => active.delete(task));
      active.add(task);
    }
    if (active.size) await Promise.race(active);
    else break;
  }
}
