import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const clean = require('./clean-vocal.js');

function tone(freq, sr, seconds, amp) {
  const n = Math.floor(sr * seconds);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = amp * Math.sin(2 * Math.PI * freq * i / sr);
  return b;
}

function rms(buf, from) {
  const a = from || 0;
  let s = 0;
  let n = 0;
  for (let i = a; i < buf.length; i++) { s += buf[i] * buf[i]; n++; }
  return Math.sqrt(s / Math.max(1, n));
}

test('singing constraints keep a chosen device and turn on the three mic tools', () => {
  const device = { exact: 'mic-1' };
  const audio = clean.singingConstraints({ deviceId: device, channelCount: { ideal: 2 } });
  assert.equal(audio.echoCancellation, true);
  assert.equal(audio.noiseSuppression, true);
  assert.equal(audio.autoGainControl, true);
  assert.equal(audio.googHighpassFilter, false);
  assert.equal(audio.voiceIsolation, false);
  assert.equal(audio.deviceId, device);
  assert.equal(audio.channelCount.ideal, 2);
});

test('the vocal chain cuts rumble, eases mud, and lifts presence', () => {
  const sr = 48000;
  const low = tone(70, sr, 0.6, 0.2);
  const mud = tone(320, sr, 0.6, 0.2);
  const mid = tone(1000, sr, 0.6, 0.2);
  const presence = tone(4000, sr, 0.6, 0.2);
  const skip = Math.floor(sr * 0.08);
  clean.processMono(low, sr, { reverb: false, gate: false, makeup: false, compress: false, deess: false, limit: false });
  clean.processMono(mud, sr, { reverb: false, gate: false, makeup: false, compress: false, deess: false, limit: false });
  clean.processMono(mid, sr, { reverb: false, gate: false, makeup: false, compress: false, deess: false, limit: false });
  clean.processMono(presence, sr, { reverb: false, gate: false, makeup: false, compress: false, deess: false, limit: false });
  assert.ok(rms(low, skip) < 0.04, 'rumble rms ' + rms(low, skip));
  assert.ok(rms(mud, skip) < rms(mid, skip), 'mud ' + rms(mud, skip) + ' mid ' + rms(mid, skip));
  assert.ok(rms(presence, skip) > rms(mid, skip) * 1.15, 'presence ' + rms(presence, skip) + ' mid ' + rms(mid, skip));
});

test('the limiter keeps a hot vocal under the ceiling', () => {
  const sr = 48000;
  const hot = tone(220, sr, 0.4, 1.6);
  clean.processMono(hot, sr, { reverb: false, gate: false });
  let peak = 0;
  for (let i = 0; i < hot.length; i++) peak = Math.max(peak, Math.abs(hot[i]));
  assert.ok(peak <= clean.CEIL + 0.001, 'peak ' + peak);
  assert.ok(peak > 0.2, 'still audible ' + peak);
});

test('the noise gate ducks a near-silent take and keeps a sung note', () => {
  const sr = 48000;
  const quiet = tone(200, sr, 0.4, 0.001);
  const sung = tone(200, sr, 0.4, 0.25);
  const qBefore = rms(quiet, Math.floor(sr * 0.05));
  clean.processMono(quiet, sr, { gate: true, highpass: false, demud: false, presence: false, deess: false, compress: false, reverb: false, limit: false, makeup: false });
  clean.processMono(sung, sr, { gate: true, highpass: false, demud: false, presence: false, deess: false, compress: false, reverb: false, limit: false, makeup: false });
  assert.ok(rms(quiet, Math.floor(sr * 0.12)) < qBefore * 0.5, 'quiet was not ducked');
  assert.ok(rms(sung, Math.floor(sr * 0.08)) > 0.05, 'sung note was gated away');
});

test('a full-mix polish keeps bass and still limits the peak', () => {
  const sr = 44100;
  const bass = tone(80, sr, 0.5, 0.4);
  const before = rms(bass, Math.floor(sr * 0.05));
  const air = tone(8000, sr, 0.5, 0.5);
  clean.processMix([bass, air], sr);
  const after = rms(bass, Math.floor(sr * 0.05));
  assert.ok(after > before * 0.7, 'bass dropped from ' + before + ' to ' + after);
  let peak = 0;
  for (let i = 0; i < air.length; i++) peak = Math.max(peak, Math.abs(air[i]), Math.abs(bass[i]));
  assert.ok(peak <= clean.CEIL + 0.001, 'mix peak ' + peak);
});
