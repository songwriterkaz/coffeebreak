import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

async function loadWav() {
  try {
    return await import('./wav-export.mjs');
  } catch (err) {
    assert.fail('wav-export module missing: ' + err.message);
  }
}

function ascii(bytes, start, end) {
  return String.fromCharCode(...bytes.subarray(start, end));
}

function fakeSong(sampleRate, frames) {
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    left[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.5;
    right[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * -0.25;
  }
  return {
    sampleRate,
    numberOfChannels: 2,
    length: frames,
    duration: frames / sampleRate,
    getChannelData(ch) { return ch === 0 ? left : right; },
  };
}

class FakeOffline {
  constructor(channels, length, sampleRate) {
    this.channels = channels;
    this.length = length;
    this.sampleRate = sampleRate;
    this.destination = { name: 'dest' };
    this.suspends = [];
    FakeOffline.last = this;
  }
  createBufferSource() {
    const node = {
      buffer: null,
      connect(target) { node.connectedTo = target; },
      start(when) { node.started = when; },
    };
    this.source = node;
    return node;
  }
  createGain() {
    const node = {
      gain: { value: 1 },
      connect(target) { node.connectedTo = target; },
    };
    this.gain = node;
    return node;
  }
  suspend(time) {
    this.suspends.push(time);
    return Promise.resolve();
  }
  resume() { return Promise.resolve(); }
  startRendering() {
    const gain = this.gain ? this.gain.gain.value : 1;
    const left = new Float32Array(this.length);
    const right = new Float32Array(this.length);
    left[0] = 0.5 * gain;
    right[0] = -0.25 * gain;
    const rendered = {
      sampleRate: this.sampleRate,
      numberOfChannels: 2,
      length: this.length,
      duration: this.length / this.sampleRate,
      getChannelData(ch) { return ch === 0 ? left : right; },
    };
    return Promise.resolve(rendered);
  }
}

test('encodeWavPcm16 writes 16-bit little-endian PCM with a canonical WAV header', async () => {
  const wav = await loadWav();
  const left = Float32Array.from([0, 0.5, -1, 2]);
  const right = Float32Array.from([0, -0.5, 1, -2]);
  const bytes = new Uint8Array(wav.encodeWavPcm16({
    sampleRate: 44100,
    numberOfChannels: 2,
    length: 4,
    getChannelData(ch) { return ch === 0 ? left : right; },
  }));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(ascii(bytes, 0, 4), 'RIFF');
  assert.equal(ascii(bytes, 8, 12), 'WAVE');
  assert.equal(ascii(bytes, 12, 16), 'fmt ');
  assert.equal(view.getUint32(4, true), 36 + 16);
  assert.equal(view.getUint32(16, true), 16);
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getUint32(28, true), 44100 * 4);
  assert.equal(view.getUint16(32, true), 4);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(ascii(bytes, 36, 40), 'data');
  assert.equal(view.getUint32(40, true), 16);
  assert.equal(bytes.length, 60);
  assert.equal(view.getInt16(44, true), 0);
  assert.equal(view.getInt16(46, true), 0);
  assert.equal(view.getInt16(48, true), 16384);
  assert.equal(view.getInt16(50, true), -16384);
  assert.equal(view.getInt16(52, true), -32768);
  assert.equal(view.getInt16(54, true), 32767);
  assert.equal(view.getInt16(56, true), 32767);
  assert.equal(view.getInt16(58, true), -32768);
});

test('a song filename becomes a safe wav download name', async () => {
  const wav = await loadWav();
  assert.equal(wav.wavFilename('My Coffeebreak Song'), 'my-coffeebreak-song.wav');
  assert.equal(wav.wavFilename('  Hello, World! '), 'hello-world.wav');
  assert.equal(wav.wavFilename(''), 'coffeebreak-song.wav');
  assert.equal(wav.wavFilename('!!!'), 'coffeebreak-song.wav');
});

test('renderHeardMix builds a 44.1kHz stereo offline mix at the heard volume', async () => {
  const wav = await loadWav();
  const song = fakeSong(48000, 48000);
  const seen = [];
  const rendered = await wav.renderHeardMix(song, {
    OfflineAudioContext: FakeOffline,
    volume: 0.5,
    muted: false,
    onProgress(p) { seen.push(p); },
  });
  const offline = FakeOffline.last;
  assert.equal(offline.channels, 2);
  assert.equal(offline.sampleRate, 44100);
  assert.equal(offline.length, 44100);
  assert.equal(offline.source.buffer, song);
  assert.equal(offline.source.started, 0);
  assert.equal(offline.gain.gain.value, 0.5);
  assert.equal(offline.gain.connectedTo, offline.destination);
  assert.equal(offline.source.connectedTo, offline.gain);
  assert.ok(offline.suspends.length >= 1);
  assert.ok(offline.suspends.every((t) => t > 0 && t < song.duration));
  assert.equal(rendered.sampleRate, 44100);
  assert.equal(rendered.numberOfChannels, 2);
  assert.equal(rendered.length, 44100);
  assert.equal(seen[0], 0);
  assert.equal(seen[seen.length - 1], 1);
  assert.ok(seen.every((p, i) => p >= 0 && p <= 1 && (i === 0 || p >= seen[i - 1])));

  const muted = await wav.renderHeardMix(song, {
    OfflineAudioContext: FakeOffline,
    volume: 1,
    muted: true,
    onProgress() {},
  });
  assert.equal(FakeOffline.last.gain.gain.value, 0);
  assert.equal(muted.getChannelData(0)[0], 0);
});

test('mixToWavBlob is a 16-bit 44.1kHz stereo file of the rendered mix', async () => {
  const wav = await loadWav();
  const song = fakeSong(48000, 24000);
  const blob = await wav.mixToWavBlob(song, {
    OfflineAudioContext: FakeOffline,
    volume: 1,
    onProgress() {},
  });
  assert.equal(blob.type, 'audio/wav');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(ascii(bytes, 0, 4), 'RIFF');
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getUint16(34, true), 16);
  const expectedLength = Math.ceil(0.5 * 44100);
  assert.equal(view.getUint32(40, true), expectedLength * 4);
  assert.equal(view.getInt16(44, true), 16384);
  assert.equal(view.getInt16(46, true), -8192);
});

test('progress and result text stays plain', async () => {
  const wav = await loadWav();
  const texts = [
    wav.wavProgressText(0),
    wav.wavProgressText(0.4),
    wav.wavProgressText(1),
    wav.WAV_DONE_TEXT,
    wav.WAV_FAIL_TEXT,
    wav.WAV_EMPTY_TEXT,
  ];
  assert.equal(wav.wavProgressText(0.4), 'Rendering WAV, 40 percent.');
  assert.match(wav.WAV_DONE_TEXT, /Save song as WAV|Saved your song as WAV/);
  for (const text of texts) {
    assert.equal(text.includes('!'), false, text);
    assert.doesNotMatch(text, /paypal|gumroad|headspace/i);
  }
});

test('the studio page offers Download WAV and keeps the existing footer', () => {
  const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /id="dlWav"/);
  assert.match(html, />Download WAV</);
  assert.match(html, /Save song as WAV/);
  assert.match(html, /id="wavProgress"/);
  assert.match(html, /id="wavBar"/);
  assert.match(html, /PayID \(Teachers Mutual Bank\): <b>darkokaz@gmx\.com<\/b>/);
  assert.match(html, /href="https:\/\/www\.tesla\.com"/);
  assert.match(html, /href="https:\/\/www\.starlink\.com"/);
  assert.match(html, /<b>Disclaimer:<\/b> Songs are made by an AI model on free shared servers/);
  assert.match(html, /You own 100% of the commercial rights to the songs you create here\. Use, sell, stream and license them freely\./);
  assert.doesNotMatch(html, /paypal|gumroad|headspace/i);
  const added = html.match(/id="dlWav"[\s\S]*?id="wavProgress"[\s\S]*?<\/div>/);
  assert.ok(added, 'wav controls missing');
  assert.equal(added[0].includes('!'), false);
});
