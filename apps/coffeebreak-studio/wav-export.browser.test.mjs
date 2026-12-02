import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const PORT = 8771;
const DEBUG_PORT = 9347;
const ROOT = new URL('../../', import.meta.url).pathname;
const PAGE = `http://127.0.0.1:${PORT}/apps/coffeebreak-studio/index.html`;

function start(cmd, args, opts) {
  const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], cwd: opts && opts.cwd });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  child.log = () => log;
  return child;
}

async function waitFor(fn, ms) {
  const startAt = Date.now();
  let last;
  while (Date.now() - startAt < ms) {
    try { return await fn(); } catch (err) { last = err; }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw last || new Error('timed out');
}

function cdp(ws, events) {
  let n = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.method && events) events.push(msg);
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

const server = start('python3', ['-m', 'http.server', String(PORT)], { cwd: ROOT });
const chrome = start('google-chrome', [
  '--headless=new',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--autoplay-policy=no-user-gesture-required',
  '--remote-debugging-port=' + DEBUG_PORT,
  '--user-data-dir=/tmp/cb-studio-wav-' + process.pid,
  'about:blank',
]);

try {
  await waitFor(async () => {
    const res = await fetch('http://127.0.0.1:' + DEBUG_PORT + '/json/version');
    if (!res.ok) throw new Error('chrome not ready');
    return true;
  }, 15000);
  const created = await fetch('http://127.0.0.1:' + DEBUG_PORT + '/json/new?' + encodeURIComponent(PAGE), { method: 'PUT' });
  if (!created.ok) throw new Error('could not open the studio page ' + created.status + ' ' + await created.text());
  const target = await created.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await once(ws, 'open');
  const events = [];
  const send = cdp(ws, events);
  await send('Runtime.enable');
  await send('Page.enable');
  await waitFor(async () => {
    const ready = await send('Runtime.evaluate', {
      expression: 'window.__cbStudioReady === true',
      returnByValue: true,
    });
    if (!ready.result.value) throw new Error('studio script has not finished loading');
    return true;
  }, 20000);

  const run = await send('Runtime.evaluate', {
    awaitPromise: true,
    returnByValue: true,
    timeout: 120000,
    expression: `(() => (async () => {
      const pageErrors = [];
      const sampleUrl = new URL('sample.mp3', location.href).href;
      document.getElementById('result').hidden = false;
      document.getElementById('resTitle').textContent = 'My Coffeebreak Song';
      const player = document.getElementById('player');
      player.volume = 0.8;
      player.muted = false;
      player.src = sampleUrl;
      const downloads = [];
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.download) downloads.push({ name: this.download, href: this.href });
        return origClick.apply(this, arguments);
      };
      const seen = [];
      const msg = document.getElementById('wavMsg');
      const bar = document.getElementById('wavBar');
      const box = document.getElementById('wavProgress');
      const textContent = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
      const progressValue = Object.getOwnPropertyDescriptor(HTMLProgressElement.prototype, 'value');
      const note = () => {
        const text = textContent.get.call(msg);
        const value = Number(progressValue.get.call(bar));
        const hidden = box.hidden;
        const last = seen[seen.length - 1];
        if (!last || last.text !== text || last.value !== value || last.hidden !== hidden) {
          seen.push({ text, value, hidden });
        }
      };
      Object.defineProperty(msg, 'textContent', {
        configurable: true,
        get() { return textContent.get.call(msg); },
        set(v) { textContent.set.call(msg, v); note(); },
      });
      Object.defineProperty(bar, 'value', {
        configurable: true,
        get() { return progressValue.get.call(bar); },
        set(v) { progressValue.set.call(bar, v); note(); },
      });
      document.getElementById('dlWav').click();
      const started = Date.now();
      while (Date.now() - started < 90000) {
        note();
        if (downloads.length && document.getElementById('wavMsg').textContent.indexOf('Saved your song as WAV') === 0) break;
        await new Promise((r) => setTimeout(r, 30));
      }
      note();
      if (!downloads.length) return { ok: false, reason: 'no download', seen };
      const file = downloads[0];
      const wavBytes = new Uint8Array(await (await fetch(file.href)).arrayBuffer());
      const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
      const header = {
        riff: String.fromCharCode(wavBytes[0], wavBytes[1], wavBytes[2], wavBytes[3]),
        wave: String.fromCharCode(wavBytes[8], wavBytes[9], wavBytes[10], wavBytes[11]),
        format: view.getUint16(20, true),
        channels: view.getUint16(22, true),
        sampleRate: view.getUint32(24, true),
        bits: view.getUint16(34, true),
        dataBytes: view.getUint32(40, true),
      };
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      const decodedWav = await ctx.decodeAudioData(wavBytes.buffer.slice(0));
      const original = await ctx.decodeAudioData(await (await fetch(sampleUrl)).arrayBuffer());
      const referenceLength = Math.ceil(original.duration * 44100);
      const offline = new OfflineAudioContext(2, referenceLength, 44100);
      const source = offline.createBufferSource();
      source.buffer = original;
      const gain = offline.createGain();
      gain.gain.value = 0.8;
      source.connect(gain);
      gain.connect(offline.destination);
      source.start(0);
      const reference = await offline.startRendering();
      const n = Math.min(decodedWav.length, reference.length);
      let maxError = 0;
      let sum = 0;
      let energy = 0;
      for (let c = 0; c < 2; c++) {
        const a = decodedWav.getChannelData(c);
        const b = reference.getChannelData(c);
        for (let i = 0; i < n; i++) {
          const err = Math.abs(a[i] - b[i]);
          if (err > maxError) maxError = err;
          energy += a[i] * a[i];
        }
      }
      sum = Math.sqrt(energy / (n * 2));
      function envelope(buffer) {
        const win = Math.max(1, Math.floor(buffer.sampleRate * 0.05));
        const bins = Math.floor(buffer.length / win);
        const out = new Float32Array(bins);
        const left = buffer.getChannelData(0);
        const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : left;
        for (let i = 0; i < bins; i++) {
          let acc = 0;
          const start = i * win;
          for (let j = 0; j < win; j++) acc += left[start + j] * left[start + j] + right[start + j] * right[start + j];
          out[i] = Math.sqrt(acc / win);
        }
        return out;
      }
      function correlate(a, b) {
        const count = Math.min(a.length, b.length);
        let ma = 0, mb = 0;
        for (let i = 0; i < count; i++) { ma += a[i]; mb += b[i]; }
        ma /= count; mb /= count;
        let num = 0, da = 0, db = 0;
        for (let i = 0; i < count; i++) {
          const xa = a[i] - ma, xb = b[i] - mb;
          num += xa * xb; da += xa * xa; db += xb * xb;
        }
        return num / Math.sqrt(da * db);
      }
      const correlation = correlate(envelope(decodedWav), envelope(original));
      const playback = document.createElement('audio');
      playback.src = file.href;
      await playback.play();
      await new Promise((r) => setTimeout(r, 400));
      const playedSeconds = playback.currentTime;
      const paused = playback.paused;
      playback.pause();
      document.getElementById('result').scrollIntoView();
      return {
        ok: true,
        filename: file.name,
        bytes: wavBytes.byteLength,
        header,
        wavDuration: decodedWav.duration,
        originalDuration: original.duration,
        lengthDelta: Math.abs(decodedWav.length - reference.length),
        maxError,
        rms: sum,
        correlation,
        playedSeconds,
        paused,
        seen,
        pageErrors,
      };
    })())()`,
  });
  if (run.exceptionDetails) {
    throw new Error(JSON.stringify(run.exceptionDetails, null, 2).slice(0, 2000));
  }
  const report = run.result.value;
  console.log(JSON.stringify({
    filename: report.filename,
    header: report.header,
    wavDuration: report.wavDuration,
    originalDuration: report.originalDuration,
    lengthDelta: report.lengthDelta,
    maxError: report.maxError,
    rms: report.rms,
    correlation: report.correlation,
    playedSeconds: report.playedSeconds,
    paused: report.paused,
    seen: report.seen,
    reason: report.reason,
  }, null, 2));
  assert.equal(report.ok, true, report.reason || 'wav export failed');
  assert.equal(report.filename, 'my-coffeebreak-song.wav');
  assert.equal(report.header.riff, 'RIFF');
  assert.equal(report.header.wave, 'WAVE');
  assert.equal(report.header.format, 1);
  assert.equal(report.header.channels, 2);
  assert.equal(report.header.sampleRate, 44100);
  assert.equal(report.header.bits, 16);
  assert.ok(report.rms > 0.01, 'wav is silent');
  assert.ok(report.correlation > 0.98, 'wav does not match the song envelope ' + report.correlation);
  assert.ok(report.maxError < 0.002, 'wav samples diverge from the heard mix ' + report.maxError);
  assert.ok(report.lengthDelta < 8, 'wav length does not match the mix ' + report.lengthDelta);
  assert.equal(report.paused, false);
  assert.ok(report.playedSeconds > 0.05, 'wav did not play, currentTime=' + report.playedSeconds);
  assert.ok(report.seen.some((row) => row.hidden === false && /Rendering WAV, \d+ percent\./.test(row.text)));
  assert.ok(report.seen.some((row) => row.value > 0 && row.value < 100), 'progress did not advance while rendering');
  assert.ok(report.seen.some((row) => row.text === 'Saved your song as WAV.' && row.value === 100));
  for (const row of report.seen) assert.equal(row.text.includes('!'), false, row.text);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const fs = await import('node:fs');
  fs.mkdirSync('/opt/cursor/artifacts', { recursive: true });
  fs.writeFileSync('/opt/cursor/artifacts/studio-wav-download.png', Buffer.from(shot.data, 'base64'));
} catch (err) {
  console.error(chrome.log());
  console.error(server.log());
  throw err;
} finally {
  chrome.kill('SIGKILL');
  server.kill('SIGKILL');
}
