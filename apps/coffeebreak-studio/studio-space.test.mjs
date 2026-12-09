import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { isQuotaError, isQueueFullError, makeSong, planEngineWait, QUOTA_RECHECK_MS, allowanceStatus } from './studio-core.js';

const require = createRequire(import.meta.url);
const clean = require('../../shared/clean-vocal.js');

const storage = await import('./studio-storage.mjs');
const batch = await import('./studio-batch.mjs');
const browser = await import('./browser-engine.mjs');

test('a rate limit is the same kind of stop as a daily quota', () => {
  assert.equal(isQuotaError('ZeroGPU quota exceeded'), true);
  assert.equal(isQuotaError('HTTP 429 too many requests'), true);
  assert.equal(isQuotaError('rate limit reached'), true);
  assert.equal(isQuotaError('the engine is warming up'), false);
  assert.equal(isQuotaError('The queue is full.'), false);
  assert.equal(isQueueFullError('The queue is full.'), true);
});

function songEvents(events) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const event of events) yield event;
    },
    cancel() {},
  };
}

test('a full queue moves to the next Space and a quota recheck is about 15 minutes', async () => {
  const seen = [];
  const client = {
    async connect(id) {
      seen.push(id);
      return {
        submit() {
          if (id === 'a') return songEvents([{ type: 'status', stage: 'error', message: 'The queue is full.' }]);
          return songEvents([{ type: 'data', data: ['https://example.com/song.mp3'] }]);
        },
      };
    },
  };
  const song = { style: 'pop', lyrics: 'la', duration: 10, lang: 'en' };
  const made = await makeSong(client, song, () => {}, '', [
    { id: 'a', name: 'Engine A', kind: 'jam' },
    { id: 'b', name: 'Engine B', kind: 'jam' },
  ], { cursor: 0, blocks: {}, sleep: async () => {} });
  assert.deepEqual(seen, ['a', 'b']);
  assert.equal(made.backend, 'Engine B');
  assert.equal(made.pool.blocks.a.kind, 'queue');
  const quotaPlan = planEngineWait('quota', 'Try again in 01:02:03.', 1_000_000, 0);
  assert.equal(quotaPlan.until - 1_000_000, QUOTA_RECHECK_MS);
  assert.equal(quotaPlan.displayAt - 1_000_000, (1 * 3600 + 2 * 60 + 3) * 1000);
  assert.equal(allowanceStatus('6:13 pm'), 'Allowance used up (resumes about 6:13 pm).');
});

test('when every Space is out of allowance the pool is tried before the browser', async () => {
  const seen = [];
  const client = {
    async connect(id) {
      seen.push(id);
      return {
        submit() {
          return songEvents([{ type: 'status', stage: 'error', message: 'You have exceeded your ZeroGPU quota. Try again in 23:00:00.' }]);
        },
      };
    },
  };
  await assert.rejects(
    () => makeSong(client, { style: 'pop', lyrics: 'la', duration: 10, lang: 'en' }, () => {}, '', [
      { id: 'a', name: 'Engine A', kind: 'jam' },
      { id: 'b', name: 'Engine B', kind: 'jam' },
    ], { cursor: 0, blocks: {}, sleep: async () => {} }),
    (err) => {
      assert.equal(err.quota, true);
      assert.match(err.message, /Allowance used up \(resumes about /);
      assert.ok(err.resumeAt - Date.now() <= QUOTA_RECHECK_MS + 1000);
      assert.ok(err.displayAt - Date.now() > 20 * 60 * 60 * 1000);
      return true;
    }
  );
  assert.deepEqual(seen, ['a', 'b']);
});

test('audio is stored as a compressed blob and unpacks to the same bytes', async () => {
  const raw = new Uint8Array([82, 73, 70, 70, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const packed = await storage.packAudio(raw, 'audio/wav');
  assert.ok(packed.bytes.byteLength < raw.byteLength + 80);
  assert.equal(packed.codec, 'gzip');
  const back = await storage.unpackAudio(packed.bytes);
  assert.deepEqual(back.bytes, raw);
  assert.equal(back.mime, 'audio/wav');
});

test('an mp3 stays a compressed file blob instead of a base64 string', async () => {
  const raw = new Uint8Array([0xff, 0xfb, 0x90, 0x00, 1, 2, 3, 4, 5, 6, 7, 8]);
  const packed = await storage.packAudio(raw, 'audio/mpeg');
  assert.equal(packed.codec, 'file');
  const back = await storage.unpackAudio(packed.bytes);
  assert.deepEqual(back.bytes, raw);
  const asText = Buffer.from(packed.bytes).toString('utf8');
  assert.equal(asText.includes('base64'), false);
});

test('existing localStorage songs, including base64 audio, move into the song store', async () => {
  const payload = new Uint8Array([82, 73, 70, 70, 20, 21, 22, 23, 24, 25]);
  const b64 = Buffer.from(payload).toString('base64');
  const mem = storage.memoryStorage({
    'cbStudioSongs.v1': JSON.stringify([
      { id: 'old-b64', title: 'Old Base64', style: 'pop', lyrics: 'la', duration: 30, at: 5, audio: 'data:audio/wav;base64,' + b64 },
      { id: 'old-idb', title: 'Old Blob', style: 'rock', lyrics: 'na', duration: 20, at: 4, backend: 'ACE-Step Jam (community demo)' },
    ]),
  });
  const store = storage.createMemoryStore();
  const oldAudio = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  await storage.migrateLegacy(store, mem, async (id) => (id === 'old-idb' ? oldAudio : null));
  assert.equal(mem.getItem('cbStudioSongs.v1'), null);
  const b64Song = await store.getSong('old-b64');
  assert.equal(b64Song.audio, undefined);
  assert.deepEqual((await storage.unpackAudio(await store.getAudio('old-b64'))).bytes, payload);
  assert.deepEqual((await storage.unpackAudio(await store.getAudio('old-idb'))).bytes, oldAudio);
  await storage.migrateLegacy(store, mem, async () => { throw new Error('should not migrate twice'); });
});

test('auto-tidy keeps the newest N songs and the ZIP is built before they are removed', async () => {
  const store = storage.createMemoryStore();
  await store.setMeta('keepN', 2);
  for (let i = 0; i < 5; i++) {
    await store.putSong({ id: 's' + i, title: 'Song ' + i, style: 'pop', lyrics: 'la', duration: 10, at: 100 + i, status: 'ok', bytes: 4 });
    await store.putAudio('s' + i, await (await storage.packAudio(new Uint8Array([i, i, i, i]), 'audio/wav')).bytes);
  }
  let during = 0;
  let zip;
  const result = await storage.exportAndDrop(store, 2, {
    download: async (bytes) => {
      zip = bytes;
      during = (await store.listSongs()).length;
    },
  });
  assert.equal(during, 5);
  assert.equal(zip[0], 0x50);
  assert.equal(zip[1], 0x4b);
  assert.equal(result.dropped, 3);
  const left = await store.listSongs();
  assert.deepEqual(left.map((s) => s.id), ['s4', 's3']);
  const plan = storage.planTidy(Array.from({ length: 600 }, (_, i) => ({ id: String(i), at: i })), storage.KEEP_DEFAULT);
  assert.equal(plan.keep.length, 500);
  assert.equal(plan.drop.length, 100);
  assert.ok(plan.keep[0].at > plan.drop[0].at);
});

test('the library window stays small when thousands of songs are saved', () => {
  const view = storage.visibleRows({ scrollTop: 2000, viewport: 480, rowHeight: 120, count: 12000, overscan: 3 });
  assert.ok(view.end > view.start);
  assert.ok(view.end - view.start < 20);
  assert.equal(view.paddingTop, view.start * 120);
  const page = storage.pageSlice(12000, 4, storage.PAGE_SIZE);
  assert.equal(page.page, 4);
  assert.equal(page.start, 120);
  assert.equal(page.end, 160);
});

test('storage estimate text shows used and free space', async () => {
  const report = await storage.requestPersistentStorage({
    persisted: async () => false,
    persist: async () => true,
    estimate: async () => ({ usage: 2048, quota: 4096 }),
  });
  assert.equal(report.persisted, true);
  assert.match(report.text, /used/);
  assert.match(report.text, /free/);
  assert.match(report.text, /Kept on this device/);
});

test('the in-browser engine makes audible audio and the clean vocal chain is on by default', () => {
  const song = { style: 'sad country, male vocal, 80 BPM', lyrics: '[verse]\nMorning coffee on the porch', duration: 0.4, lang: 'en' };
  const plain = browser.renderSong(song, { clean: false });
  const cleaned = browser.renderSong(song, { cleanApi: clean });
  assert.equal(plain.engineKind, 'browser');
  assert.equal(plain.backend, 'In-browser engine');
  assert.match(plain.note, /not the remote/i);
  let peak = 0;
  for (let i = 0; i < plain.channels[0].length; i++) peak = Math.max(peak, Math.abs(plain.channels[0][i]));
  assert.ok(peak > 0.05);
  let diff = 0;
  for (let i = 0; i < cleaned.channels[0].length; i++) diff += Math.abs(cleaned.channels[0][i] - plain.channels[0][i]);
  assert.ok(diff > 0.01);
});

test('a batch of 50 resumes after a reload and the today counter stays right', async () => {
  const store = storage.createMemoryStore();
  const now = Date.now();
  await batch.seedBatch(store, {
    count: 50,
    styleMix: 'pop, female vocal, 110 BPM\ncountry, male vocal, 96 BPM',
    lyricSource: 'builtin',
    lyrics: '',
    title: 'Batch Song',
    duration: 0.2,
    lang: 'en',
    now,
  });
  let remoteCalls = 0;
  const engines = {
    parallelism: 1,
    now: () => now,
    makeRemote: async () => {
      remoteCalls += 1;
      throw Object.assign(new Error('ZeroGPU quota exceeded'), { quota: true });
    },
    makeBrowser: async () => ({
      bytes: new Uint8Array([82, 73, 70, 70, 9, 9, 9, 9]),
      mime: 'audio/wav',
      backend: 'In-browser engine',
      engineKind: 'browser',
    }),
  };
  await batch.runBatch(store, { ...engines, maxJobs: 10 });
  const midJobs = await store.listJobs();
  const crashed = midJobs.find((j) => j.status === 'queued');
  crashed.status = 'running';
  await store.putJob(crashed);
  assert.equal(midJobs.filter((j) => j.status === 'done').length, 10);
  assert.equal((await store.getMeta('madeDay')).count, 10);
  assert.equal(remoteCalls, 1);

  await batch.runBatch(store, engines);
  const jobs = await store.listJobs();
  assert.equal(jobs.filter((j) => j.status === 'done').length, 50);
  assert.equal(jobs.filter((j) => j.status === 'queued' || j.status === 'running').length, 0);
  assert.equal(batch.shownToday(await store.getMeta('madeDay'), now), 50);
  assert.equal(remoteCalls, 1);
  const songs = await store.listSongs();
  assert.equal(songs.length, 50);
  assert.ok(songs.every((s) => storage.engineLabel(s) === 'In-browser engine'));
  const styles = new Set(jobs.map((j) => j.style));
  assert.equal(styles.size, 2);
});

test('one remote song is kept, then a rate limit switches the rest of the batch', async () => {
  const store = storage.createMemoryStore();
  const now = Date.now();
  await batch.seedBatch(store, { count: 4, styleMix: 'pop, 100 BPM', lyricSource: 'box', lyrics: 'hello', title: 'Mix', duration: 1, now });
  let calls = 0;
  await batch.runBatch(store, {
    parallelism: 1,
    now: () => now,
    makeRemote: async () => {
      calls += 1;
      if (calls === 1) {
        return { bytes: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]), mime: 'audio/mpeg', backend: 'ACE-Step Jam (community demo)', engineKind: 'remote' };
      }
      throw new Error('429 rate limit');
    },
    makeBrowser: async () => ({ bytes: new Uint8Array([9, 9, 9, 9, 9, 9, 9, 9]), mime: 'audio/wav', backend: 'In-browser engine', engineKind: 'browser' }),
  });
  const songs = await store.listSongs();
  const remote = songs.filter((s) => s.engineKind === 'remote');
  const local = songs.filter((s) => s.engineKind === 'browser');
  assert.equal(remote.length, 1);
  assert.equal(local.length, 3);
  assert.match(storage.engineLabel(remote[0]), /Remote · ACE-Step Jam/);
  assert.equal(calls, 2);
});

test('clean up removes weights, temp audio, failed songs, empty songs and duplicates', async () => {
  const store = storage.createMemoryStore();
  await store.putWeight('model', new Uint8Array(100));
  await store.putTemp('part', new Uint8Array(50));
  await store.putSong({ id: 'keep', title: 'Same', style: 'pop', lyrics: 'la', duration: 10, at: 5, status: 'ok', bytes: 8 });
  await store.putAudio('keep', new Uint8Array(8));
  await store.putSong({ id: 'dupe', title: 'Same', style: 'pop', lyrics: 'la', duration: 10, at: 4, status: 'ok', bytes: 8 });
  await store.putAudio('dupe', new Uint8Array(8));
  await store.putSong({ id: 'bad', title: 'Bad', style: 'pop', lyrics: 'no', duration: 10, at: 3, status: 'failed', bytes: 6 });
  await store.putAudio('bad', new Uint8Array(6));
  await store.putSong({ id: 'empty', title: 'Empty', style: 'pop', lyrics: 'no', duration: 10, at: 2, status: 'ok', bytes: 0 });
  const caches = {
    names: ['cb-studio-weights', 'other'],
    async keys() { return this.names; },
    async delete(name) { this.names = this.names.filter((n) => n !== name); return true; },
  };
  const report = await storage.cleanLibrary(store, { caches, cachePrefixes: ['cb-studio'] });
  assert.equal(report.removedDuplicates, 1);
  assert.equal(report.removedFailed, 1);
  assert.equal(report.removedEmpty, 1);
  assert.ok(report.freed >= 100 + 50 + 8 + 6);
  assert.deepEqual((await store.listSongs()).map((s) => s.id), ['keep']);
  assert.deepEqual(caches.names, ['other']);
  assert.match(storage.formatBytes(report.freed), /B|KB/);
});

test('each engine keeps its own today count', async () => {
  const store = storage.createMemoryStore();
  const now = Date.now();
  await batch.noteEngineMade(store, 'ACE-Step Jam', now);
  await batch.noteEngineMade(store, 'ACE-Step Jam', now);
  await batch.noteEngineMade(store, 'DiffRhythm 2', now);
  const counts = await store.getMeta('engineCounts');
  assert.equal(counts.counts['ACE-Step Jam'], 2);
  assert.equal(counts.counts['DiffRhythm 2'], 1);
});

test('the page tells the truth about the remote daily limit', () => {
  assert.match(storage.REMOTE_LIMIT_COPY, /12,000/);
  assert.match(storage.REMOTE_LIMIT_COPY, /in-browser/i);
  assert.match(storage.REMOTE_LIMIT_COPY, /will not make 12,000 remote-quality songs/i);
  assert.match(storage.REMOTE_LIMIT_COPY, /15 minutes/);
  assert.match(storage.ENGINE_RATES.browser, /12,000/);
  assert.match(storage.ENGINE_RATES.remoteFree, /3 seconds/);
  assert.match(storage.ENGINE_RATES.remoteToken, /5 minutes/);
  const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /Pay by PayID \(Teachers Mutual Bank\): darkokaz@gmx.com/);
  assert.match(html, /cb-logo\.png/);
  assert.match(html, /Disclaimer/);
  assert.match(html, /tesla\.com/);
  assert.match(html, /starlink\.com/);
  assert.match(html, /youtube\.com\/@coffeebreakTVSERIES/);
  assert.match(html, /Subscribe to @coffeebreakTVSERIES/);
  assert.match(html, /Stream my music/);
  assert.doesNotMatch(html, /paypal/i);
  assert.doesNotMatch(html, /gumroad/i);
  assert.doesNotMatch(html, /itch\.io/i);
});
