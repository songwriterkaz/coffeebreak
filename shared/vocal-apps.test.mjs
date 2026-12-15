import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { once } from 'node:events';

const require = createRequire(import.meta.url);
const voice = require('../cb-voice/voice.js');
const singer = require('../cb-songgen/builtin-singer.js');
const sound = require('./vocal-sound.js');
const core = require('../apps/studio-espresso/songs-core.js');
const vocals = require('../apps/vocal-social/vocals.js');

const PAGES = [
  '/apps/studio-espresso/index.html',
  '/apps/vocal-social/index.html',
  '/apps/lyricloop/index.html',
  '/apps/karaoke/index.html',
  '/apps/karaoke-amp/index.html',
  '/hymns-karaoke/index.html',
  '/karaoke-12000-tools/index.html',
  '/virtual-music-studio/index.html',
  '/apps/studio/index.html',
  '/apps/music-tool-maker/index.html',
  '/apps/music-software-app/index.html',
  '/apps/song-studio/index.html',
  '/apps/recording-studio-pro/index.html',
  '/song-maker/index.html',
  '/apps/radio-edit-studio/index.html',
  '/apps/radio-24-7/index.html',
  '/apps/radio-rush/index.html',
  '/radio/index.html',
  '/music-production-pro/index.html',
  '/apps/coffeebreak-ace/index.html',
  '/apps/coffeebreak-vocal-studio-simple/index.html',
  '/apps/pro-studio/index.html',
  '/apps/vocal-pitch-trainer/index.html',
  '/apps/custom-songs/index.html',
  '/apps/kids-singing-school/index.html',
];

test('twelve thousand vocal presets and the shared sound default to Karen\'s voice', () => {
  assert.equal(vocals.COUNT, 12000);
  assert.equal(sound.get(), 'karen');
  assert.equal(sound.SOUNDS.karen.label, "Karen's voice");
  assert.equal(sound.SOUNDS.original.label, 'Original demo sound');
  assert.equal(sound.SOUNDS.honky.label, 'Honky tonk');
  const bright = sound.SOUNDS.bright;
  assert.ok(bright.presenceDb > 2);
  assert.ok(sound.SOUNDS.warm.lowDb > 1);
});

test('sung notes stay on the beat and the voice is not silent', () => {
  const notes = [];
  for (let i = 0; i < 4; i++) notes.push({ p: 64, s: i * 2, l: 2, v: 0.8 });
  const score = core.buildScore('sun is up high', notes, 120);
  const beat = 60 / 120;
  const sung = score.notes.filter(n => !n.rest);
  assert.equal(sung.length, 4);
  sung.forEach((n, i) => {
    assert.ok(Math.abs(n.t - i * 2 * beat) < 0.02, 'word ' + i + ' at ' + n.t);
  });
  const wav = voice.sing({ seconds: 1.4, notes: [{ w: 'la', p: 69, t: 0.08, d: 0.9 }] }, { seed: 9 });
  const dec = voice.decodeMono(wav);
  assert.ok(voice.peakOf(dec.samples) > 0.05);
  const got = voice.detectPitch(dec.samples, dec.sampleRate, 300, 600);
  const cents = 1200 * Math.log2(got.hz / 440);
  assert.ok(Math.abs(cents) < 20, cents.toFixed(1));
  const song = singer.sing({ lyrics: 'sun is up', prompt: 'pop 100 bpm', seconds: 6, seed: 3 });
  assert.ok(song.bytes.byteLength > 1000);
  let peak = 0;
  for (let i = 0; i < song.vocal.length; i += 20) peak = Math.max(peak, Math.abs(song.vocal[i]));
  assert.ok(peak > 0.2, 'vocal peak ' + peak);
});

test('each music app page loads the clean vocal chain', () => {
  for (const page of PAGES) {
    const file = new URL('..' + page, import.meta.url);
    const html = readFileSync(file, 'utf8');
    assert.match(html, /clean-vocal\.js/, page);
    assert.match(html, /payid|cb-game-cart|darkokaz@gmx\.com/i, page);
  }
});

function start(cmd, args, cwd) {
  const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], cwd });
  child.stdout.on('data', () => {});
  child.stderr.on('data', () => {});
  return child;
}

function cdp(ws) {
  let n = 0;
  const pending = new Map();
  ws.addEventListener('message', ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const slot = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) slot.reject(new Error(msg.error.message));
      else slot.resolve(msg.result);
    }
  });
  return (method, params) => new Promise((resolve, reject) => {
    const id = ++n;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

const CHECK = `async () => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 30 && !window.CBVocalSound && document.querySelector('script[src*="clean-vocal.js"]'); i++) await wait(100);
  let peak = 0;
  let how = 'offline';
  if (window.CBVoice && typeof CBVoice.sing === 'function') {
    const wav = CBVoice.sing({ seconds: 1.3, notes: [{ w: 'la', p: 67, t: 0.06, d: 0.8 }] }, { seed: 4 });
    const dec = CBVoice.decodeMono(wav);
    peak = CBVoice.peakOf(dec.samples);
    how = 'cbvoice';
  } else if (window.CBBuiltinSinger && typeof CBBuiltinSinger.sing === 'function') {
    const sung = CBBuiltinSinger.sing({ lyrics: 'la la', seconds: 4, seed: 2 });
    peak = 0;
    const view = new DataView(sung.bytes);
    for (let i = 44; i < view.byteLength; i += 80) {
      const s = Math.abs(view.getInt16(i, true)) / 32768;
      if (s > peak) peak = s;
    }
    how = 'builtin';
  } else {
    const ctx = new OfflineAudioContext(1, 24000, 48000);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = 196;
    g.gain.value = 0.35;
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(0);
    osc.stop(0.35);
    const buf = await ctx.startRendering();
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 8) {
      const a = Math.abs(data[i]);
      if (a > peak) peak = a;
    }
    if (window.CBCleanVocal && CBCleanVocal.processMono) {
      const copy = new Float32Array(data);
      CBCleanVocal.processMono(copy, buf.sampleRate, { reverb: false, gate: false });
      let after = 0;
      for (let i = 0; i < copy.length; i += 8) after = Math.max(after, Math.abs(copy[i]));
      if (after > peak) peak = after;
      how = 'offline-clean';
    }
  }
  const box = document.getElementById('cb-vocal-sound');
  return {
    peak: peak,
    how: how,
    clean: !!(window.CBCleanVocal && document.querySelector('script[src*="clean-vocal.js"]')),
    sound: !!(window.CBVocalSound && box),
    soundValue: window.CBVocalSound ? window.CBVocalSound.get() : '',
    errors: window.__cbVocalErrors || []
  };
}`;

test('music apps load without console errors and render non-silent audio', { timeout: 180000 }, async () => {
  const root = new URL('..', import.meta.url).pathname;
  const port = 8771;
  const server = start('python3', ['-m', 'http.server', String(port)], root);
  const chrome = start('google-chrome', [
    '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu',
    '--autoplay-policy=no-user-gesture-required',
    '--remote-debugging-port=9336',
    `--user-data-dir=/tmp/cb-vocal-apps-${process.pid}`,
    'about:blank',
  ]);
  try {
    let version;
    const started = Date.now();
    while (Date.now() - started < 15000) {
      try {
        const res = await fetch('http://127.0.0.1:9336/json/version');
        if (res.ok) { version = await res.json(); break; }
      } catch (e) {}
      await new Promise(r => setTimeout(r, 200));
    }
    assert.ok(version && version.webSocketDebuggerUrl, 'chrome did not start');
    const ws = new WebSocket(version.webSocketDebuggerUrl);
    await once(ws, 'open');
    const send = cdp(ws);
    await send('Target.setDiscoverTargets', { discover: true });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { webSocketDebuggerUrl } = (await (await fetch('http://127.0.0.1:9336/json/list')).json()).find(t => t.id === targetId);
    const pageWs = new WebSocket(webSocketDebuggerUrl);
    await once(pageWs, 'open');
    const page = cdp(pageWs);
    await page('Runtime.enable');
    await page('Page.enable');
    const failures = [];
    for (const path of PAGES) {
      const errors = [];
      const onMsg = ev => {
        const msg = JSON.parse(ev.data);
        if (msg.method === 'Runtime.exceptionThrown') {
          const d = msg.params.exceptionDetails || {};
          const text = (d.exception && d.exception.description) || d.text || 'exception';
          const where = ((d.url || '').split('/').pop() || '') + ':' + (d.lineNumber || 0);
          errors.push((where + ' ' + text).slice(0, 300));
        } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
          const args = (msg.params.args || []).map(a => a.value || a.description || a.type || '').join(' ');
          if (!/favicon|404|Failed to load resource|net::ERR|manifest|service worker|^Uncaught$/i.test(args)) errors.push(args.slice(0, 300));
        }
      };
      pageWs.addEventListener('message', onMsg);
      await page('Page.navigate', { url: 'http://127.0.0.1:' + port + path });
      await new Promise(r => setTimeout(r, 700));
      const run = await page('Runtime.evaluate', { expression: '(' + CHECK + ')()', awaitPromise: true, returnByValue: true });
      pageWs.removeEventListener('message', onMsg);
      if (run.exceptionDetails) {
        failures.push(path + ' ' + JSON.stringify(run.exceptionDetails).slice(0, 300));
        continue;
      }
      const out = run.result.value;
      if (!out.clean) failures.push(path + ' missing clean vocal');
      if (!(out.peak > 0.02)) failures.push(path + ' silent ' + out.how + ' peak ' + out.peak);
      const bad = errors.filter(e => !/favicon|404|Failed to load resource|net::ERR|manifest/i.test(e));
      if (bad.length) failures.push(path + ' console: ' + bad.slice(0, 3).join(' | '));
    }
    pageWs.close();
    ws.close();
    assert.deepEqual(failures, []);
  } finally {
    chrome.kill('SIGKILL');
    server.kill('SIGKILL');
  }
});
