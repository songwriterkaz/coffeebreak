/* Coffeebreak Clean Vocal.
   One chain for sung audio and for microphone takes:
   noise gate, high-pass near 95 Hz, a gentle de-mud cut around 320 Hz,
   a presence lift around 4 kHz, a de-esser, light compression, a short reverb
   on generated vocals, and a limiter so the words stay clear without clipping.
   The microphone path is on by default and can be turned off. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.CBCleanVocal = api;
  if (typeof document !== 'undefined' && document.currentScript && document.currentScript.hasAttribute('data-install')) {
    api.install();
    api.mountToggle();
    api.loadVocalSound();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const KEY = 'cb-clean-vocal';
  const CEIL = 0.89;
  const chains = [];
  let audioCtx = null;
  let gateReady = null;
  let patched = false;

  const VOCAL = {
    highpass: true,
    hpHz: 95,
    demud: true,
    mudHz: 320,
    mudDb: -2.4,
    presence: true,
    presenceHz: 4000,
    presenceDb: 3.2,
    deess: true,
    compress: true,
    reverb: true,
    gate: false,
    limit: true,
    makeup: true
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function isOn() {
    try {
      if (typeof localStorage === 'undefined') return true;
      const v = localStorage.getItem(KEY);
      if (v == null || v === '') return true;
      return v !== '0';
    } catch (e) {
      return true;
    }
  }

  function setOn(on) {
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
    chains.forEach(function (c) { c.setEnabled(!!on); });
  }

  function singingConstraints(base) {
    const a = {};
    if (base && typeof base === 'object') {
      Object.keys(base).forEach(function (k) { a[k] = base[k]; });
    }
    /* Browser tools take the room and the speaker bleed off a sung take.
       The chain does the musical high-pass, so the browser high-pass stays off.
       autoGainControl is on, and the compressor after it stays gentle. */
    a.echoCancellation = true;
    a.noiseSuppression = true;
    a.autoGainControl = true;
    if (!a.channelCount) a.channelCount = { ideal: 1 };
    if (!a.sampleRate) a.sampleRate = { ideal: 48000 };
    a.googEchoCancellation = true;
    a.googNoiseSuppression = true;
    a.googAutoGainControl = true;
    a.googHighpassFilter = false;
    a.voiceIsolation = false;
    return a;
  }

  function biquad(type, freq, q, gainDb, sr) {
    const f0 = clamp(freq, 20, sr * 0.45);
    const A = Math.pow(10, (gainDb || 0) / 40);
    const w0 = 2 * Math.PI * f0 / sr;
    const cw = Math.cos(w0);
    const sw = Math.sin(w0);
    const alpha = sw / (2 * Math.max(0.15, q || 0.707));
    let b0, b1, b2, a0, a1, a2;
    if (type === 'highpass') {
      b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2;
      a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
    } else if (type === 'highshelf') {
      const t = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) + (A - 1) * cw + t);
      b1 = -2 * A * ((A - 1) + (A + 1) * cw);
      b2 = A * ((A + 1) + (A - 1) * cw - t);
      a0 = (A + 1) - (A - 1) * cw + t;
      a1 = 2 * ((A - 1) - (A + 1) * cw);
      a2 = (A + 1) - (A - 1) * cw - t;
    } else {
      b0 = 1 + alpha * A; b1 = -2 * cw; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cw; a2 = 1 - alpha / A;
    }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    return function tick(x) {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      return y;
    };
  }

  function soft(x) {
    const ax = x < 0 ? -x : x;
    if (ax <= 0.72) return x;
    const sign = x < 0 ? -1 : 1;
    return sign * (0.72 + 0.22 * Math.tanh((ax - 0.72) / 0.22));
  }

  function peakOf(buf) {
    let p = 0;
    for (let i = 0; i < buf.length; i++) {
      const a = buf[i] < 0 ? -buf[i] : buf[i];
      if (a > p) p = a;
    }
    return p;
  }

  function processBuffers(channels, sr, opts) {
    const o = Object.assign({}, VOCAL, opts || {});
    if (!channels.length || !channels[0] || !channels[0].length) return channels;
    const n = channels[0].length;
    const rate = sr > 1000 ? sr : 48000;
    const hp = [];
    const hp2 = [];
    const mud = [];
    const presence = [];
    const ess = [];
    const compTh = Math.pow(10, (o.mix ? -8 : -18) / 20);
    const compRatio = o.mix ? 1.5 : 2.15;
    const compMakeup = o.compress ? (o.mix ? 1 : 1.12) : 1;
    for (let c = 0; c < channels.length; c++) {
      hp.push(biquad('highpass', o.hpHz || 95, 0.707, 0, rate));
      hp2.push(biquad('highpass', o.hpHz || 95, 0.707, 0, rate));
      mud.push(biquad('peaking', o.mudHz || 320, 0.9, o.mudDb == null ? -2.4 : o.mudDb, rate));
      presence.push(biquad('peaking', o.presenceHz || 4000, o.mix ? 0.7 : 0.85, o.presenceDb == null ? 3.2 : o.presenceDb, rate));
      ess.push(biquad('highpass', 6200, 0.7, 0, rate));
    }
    const body = channels.map(function () { return new Float32Array(n); });
    const essRel = Math.exp(-1 / (rate * 0.045));
    const cAtk = Math.exp(-1 / (rate * 0.01));
    const cRel = Math.exp(-1 / (rate * 0.16));
    const gAtk = Math.exp(-1 / (rate * 0.004));
    const gRel = Math.exp(-1 / (rate * 0.13));
    const th = compTh;
    const gth = Math.pow(10, -46 / 20);
    const floor = Math.pow(10, -18 / 20);
    const holdN = Math.round(rate * 0.08);
    let essEnv = 0;
    let compEnv = 0;
    let gateEnv = 0;
    let gateG = 1;
    let hold = 0;
    for (let i = 0; i < n; i++) {
      let rawMax = 0;
      const raw = [];
      for (let c = 0; c < channels.length; c++) {
        let x = channels[c][i] || 0;
        if (x > 2) x = 2;
        if (x < -2) x = -2;
        raw.push(x);
        const a = x < 0 ? -x : x;
        if (a > rawMax) rawMax = a;
      }
      const gCoef = rawMax > gateEnv ? 0.2 : Math.exp(-1 / (rate * 0.04));
      gateEnv = gCoef * gateEnv + (1 - gCoef) * rawMax;
      if (gateEnv >= gth) hold = holdN;
      else if (hold) hold--;
      const open = !o.gate || hold > 0 || gateEnv >= gth;
      const target = open ? 1 : floor;
      const gc = target > gateG ? gAtk : gRel;
      gateG = gc * gateG + (1 - gc) * target;
      let hmax = 0;
      const highs = [];
      const shaped = [];
      for (let c = 0; c < channels.length; c++) {
        let x = soft(raw[c] * (o.gate ? gateG : 1));
        if (o.highpass) x = hp2[c](hp[c](x));
        if (o.demud) x = mud[c](x);
        if (o.presence) x = presence[c](x);
        const high = o.deess ? ess[c](x) : 0;
        highs.push(high);
        shaped.push(x);
        const ha = high < 0 ? -high : high;
        if (ha > hmax) hmax = ha;
      }
      essEnv = hmax > essEnv ? hmax : essEnv * essRel + hmax * (1 - essRel);
      const dg = o.deess && essEnv > 0.085 ? Math.max(0.38, 0.085 / essEnv) : 1;
      let amax = 0;
      for (let c = 0; c < channels.length; c++) {
        let y = shaped[c];
        if (o.deess) y = (y - highs[c]) + highs[c] * (0.42 + 0.58 * dg);
        const a = y < 0 ? -y : y;
        if (a > amax) amax = a;
        shaped[c] = y;
      }
      if (amax > compEnv) compEnv = cAtk * compEnv + (1 - cAtk) * amax;
      else compEnv = cRel * compEnv + (1 - cRel) * amax;
      let cg = 1;
      if (o.compress && compEnv > th) cg = (th + (compEnv - th) / compRatio) / compEnv;
      const makeup = compMakeup;
      for (let c = 0; c < channels.length; c++) body[c][i] = shaped[c] * cg * makeup;
    }
    if (o.reverb) {
      const wet = 0.1;
      for (let c = 0; c < channels.length; c++) {
        const d1 = Math.round(rate * (0.027 + c * 0.004));
        const d2 = Math.round(rate * (0.049 + c * 0.006));
        const src = body[c];
        const next = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          let r = 0;
          if (i >= d1) r += src[i - d1] * 0.62;
          if (i >= d2) r += src[i - d2] * 0.38;
          next[i] = src[i] * 0.9 + r * wet;
        }
        body[c] = next;
      }
    }
    if (o.makeup && !o.mix) {
      let peak = 0;
      for (let c = 0; c < body.length; c++) peak = Math.max(peak, peakOf(body[c]));
      if (peak > 0.02 && peak < 0.78) {
        const g = Math.min(2.1, 0.8 / peak);
        for (let c = 0; c < body.length; c++) {
          const b = body[c];
          for (let i = 0; i < n; i++) b[i] *= g;
        }
      }
    }
    if (o.limit) limitBuffers(body, rate, CEIL);
    for (let c = 0; c < channels.length; c++) channels[c].set(body[c]);
    return channels;
  }

  function limitBuffers(channels, sr, ceil) {
    const n = channels[0].length;
    const look = Math.max(8, Math.round(sr * 0.0012));
    const rel = Math.exp(-1 / (sr * 0.05));
    let env = 0;
    let g = 1;
    const gRel = Math.exp(-1 / (sr * 0.012));
    for (let i = 0; i < n; i++) {
      let p = 0;
      const end = Math.min(n, i + look);
      for (let j = i; j < end; j += 4) {
        for (let c = 0; c < channels.length; c++) {
          const s = channels[c][j];
          const a = s < 0 ? -s : s;
          if (a > p) p = a;
        }
      }
      env = p > env ? p : env * rel + p * (1 - rel);
      const target = env > ceil ? ceil / env : 1;
      g = target < g ? target : gRel * g + (1 - gRel) * target;
      for (let c = 0; c < channels.length; c++) {
        let y = channels[c][i] * g;
        if (y > ceil) y = ceil;
        if (y < -ceil) y = -ceil;
        channels[c][i] = y;
      }
    }
  }

  function processMono(samples, sampleRate, opts) {
    processBuffers([samples], sampleRate, opts || VOCAL);
    return samples;
  }

  function processMix(channels, sampleRate) {
    return processBuffers(channels, sampleRate, {
      highpass: false,
      demud: false,
      presence: true,
      presenceDb: 2,
      presenceHz: 4000,
      deess: true,
      compress: true,
      reverb: false,
      gate: false,
      limit: true,
      makeup: false,
      mix: true
    });
  }

  function encodeWav(channels, sr) {
    const n = channels[0].length;
    const ch = channels.length;
    const data = n * ch * 2;
    const buf = new ArrayBuffer(44 + data);
    const v = new DataView(buf);
    function wstr(o, s) { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
    wstr(0, 'RIFF');
    v.setUint32(4, 36 + data, true);
    wstr(8, 'WAVE');
    wstr(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, ch, true);
    v.setUint32(24, sr, true);
    v.setUint32(28, sr * ch * 2, true);
    v.setUint16(32, ch * 2, true);
    v.setUint16(34, 16, true);
    wstr(36, 'data');
    v.setUint32(40, data, true);
    let o = 44;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < ch; c++) {
        const s = clamp(channels[c][i] || 0, -1, 1);
        v.setInt16(o, s < 0 ? s * 32768 : s * 32767, true);
        o += 2;
      }
    }
    return buf;
  }

  function getCtx() {
    if (audioCtx) return audioCtx;
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AC();
    return audioCtx;
  }

  function gateSource() {
    return [
      'class CBCleanGate extends AudioWorkletProcessor {',
      '  constructor(){ super(); this.env=0; this.g=1; this.hold=0;',
      '    this.th=Math.pow(10,-46/20); this.floor=Math.pow(10,-18/20);',
      '    this.holdN=Math.round(sampleRate*0.08);',
      '    this.aA=Math.exp(-1/(sampleRate*0.004)); this.aR=Math.exp(-1/(sampleRate*0.13));',
      '    this.eR=Math.exp(-1/(sampleRate*0.04)); }',
      '  process(inputs, outputs){',
      '    const input=inputs[0], output=outputs[0];',
      '    if(!input.length||!output.length||!input[0]) return true;',
      '    const n=output[0].length;',
      '    for(let i=0;i<n;i++){',
      '      let p=0;',
      '      for(let c=0;c<input.length;c++){ const s=input[c][i]||0; const a=s<0?-s:s; if(a>p)p=a; }',
      '      const coef=p>this.env?0.25:this.eR; this.env=coef*this.env+(1-coef)*p;',
      '      if(this.env>=this.th) this.hold=this.holdN; else if(this.hold) this.hold--;',
      '      const target=(this.hold||this.env>=this.th)?1:this.floor;',
      '      const gc=target>this.g?this.aA:this.aR; this.g=gc*this.g+(1-gc)*target;',
      '      for(let c=0;c<output.length;c++){ const s=(input[c]&&input[c][i])||0; output[c][i]=s*this.g; }',
      '    }',
      '    return true;',
      '  }',
      '}',
      "registerProcessor('cb-clean-gate', CBCleanGate);"
    ].join('\n');
  }

  function ensureGate(ctx) {
    if (gateReady) return gateReady;
    if (!ctx.audioWorklet) {
      gateReady = Promise.resolve(false);
      return gateReady;
    }
    const blob = new Blob([gateSource()], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    gateReady = ctx.audioWorklet.addModule(url).then(function () { return true; }).catch(function () { return false; });
    return gateReady;
  }

  function makeDeEss(ctx) {
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 6000;
    low.Q.value = 0.707;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 6000;
    high.Q.value = 0.707;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -28;
    comp.knee.value = 8;
    comp.ratio.value = 8;
    comp.attack.value = 0.002;
    comp.release.value = 0.05;
    const highGain = ctx.createGain();
    highGain.gain.value = 0.62;
    const sum = ctx.createGain();
    return { inputSplit: function (node) { node.connect(low); node.connect(high); }, low: low, high: high, comp: comp, highGain: highGain, sum: sum };
  }

  async function buildGraph(ctx) {
    const input = ctx.createGain();
    const dry = ctx.createGain();
    const wetIn = ctx.createGain();
    const output = ctx.createGain();
    input.connect(dry);
    input.connect(wetIn);
    dry.connect(output);
    let gateNode = null;
    const workletOk = await ensureGate(ctx);
    if (workletOk) {
      try { gateNode = new AudioWorkletNode(ctx, 'cb-clean-gate'); } catch (e) { gateNode = null; }
    }
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 95;
    hp.Q.value = 0.707;
    const hp2 = ctx.createBiquadFilter();
    hp2.type = 'highpass';
    hp2.frequency.value = 95;
    hp2.Q.value = 0.707;
    const mud = ctx.createBiquadFilter();
    mud.type = 'peaking';
    mud.frequency.value = 320;
    mud.Q.value = 0.9;
    mud.gain.value = -2.4;
    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 4000;
    presence.Q.value = 0.85;
    presence.gain.value = 3.2;
    const de = makeDeEss(ctx);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 8;
    comp.ratio.value = 2.15;
    comp.attack.value = 0.012;
    comp.release.value = 0.18;
    const makeup = ctx.createGain();
    makeup.gain.value = 1.12;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -4;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.003;
    lim.release.value = 0.08;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      const ax = Math.abs(x);
      let y = x;
      if (ax > CEIL) y = Math.sign(x) * (CEIL + (1 - CEIL) * Math.tanh((ax - CEIL) / (1 - CEIL)) * 0.15);
      if (y > CEIL) y = CEIL;
      if (y < -CEIL) y = -CEIL;
      curve[i] = y;
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    let head = wetIn;
    if (gateNode) { head.connect(gateNode); head = gateNode; }
    head.connect(hp);
    hp.connect(hp2);
    hp2.connect(mud);
    const lowShelf = ctx.createBiquadFilter();
    lowShelf.type = 'lowshelf';
    lowShelf.frequency.value = 220;
    lowShelf.gain.value = 0;
    const air = ctx.createBiquadFilter();
    air.type = 'peaking';
    air.frequency.value = 3500;
    air.Q.value = 0.8;
    air.gain.value = 0;
    const toneNow = (typeof globalThis !== 'undefined' && globalThis.CBVocalSound && globalThis.CBVocalSound.tone) ? globalThis.CBVocalSound.tone() : null;
    if (toneNow) {
      lowShelf.gain.value = toneNow.lowDb || 0;
      air.gain.value = toneNow.presenceDb || 0;
    }
    mud.connect(presence);
    presence.connect(lowShelf);
    lowShelf.connect(air);
    de.inputSplit(air);
    de.low.connect(de.sum);
    de.high.connect(de.comp);
    de.comp.connect(de.highGain);
    de.highGain.connect(de.sum);
    de.sum.connect(comp);
    comp.connect(makeup);
    makeup.connect(lim);
    lim.connect(shaper);
    shaper.connect(output);
    function setEnabled(on) {
      const t = ctx.currentTime;
      dry.gain.setTargetAtTime(on ? 0 : 1, t, 0.015);
      wetIn.gain.setTargetAtTime(on ? 1 : 0, t, 0.015);
    }
    setEnabled(isOn());
    const chain = { input: input, output: output, setEnabled: setEnabled, lowShelf: lowShelf, air: air };
    chains.push(chain);
    return chain;
  }

  async function wrapStream(stream) {
    if (!stream || stream.__cbClean) return stream;
    if (!stream.getAudioTracks || !stream.getAudioTracks().length) return stream;
    if (typeof window === 'undefined' || !window.AudioContext && !window.webkitAudioContext) return stream;
    const ctx = getCtx();
    if (ctx.state === 'suspended') {
      try { await ctx.resume(); } catch (e) {}
    }
    const chain = await buildGraph(ctx);
    const src = ctx.createMediaStreamSource(stream);
    const dest = ctx.createMediaStreamDestination();
    src.connect(chain.input);
    chain.output.connect(dest);
    const out = new MediaStream();
    dest.stream.getAudioTracks().forEach(function (t) { out.addTrack(t); });
    stream.getVideoTracks().forEach(function (t) { out.addTrack(t); });
    out.__cbClean = { raw: stream, src: src, chain: chain };
    out.getAudioTracks().forEach(function (t) {
      const stop = t.stop.bind(t);
      t.stop = function () {
        stop();
        try { stream.getTracks().forEach(function (rt) { rt.stop(); }); } catch (e) {}
        try { src.disconnect(); } catch (e) {}
      };
    });
    stream.getAudioTracks().forEach(function (t) {
      t.addEventListener('ended', function () {
        out.getAudioTracks().forEach(function (pt) { try { pt.stop(); } catch (e) {} });
      });
    });
    return out;
  }

  function constraintsHaveAudio(constraints) {
    if (!constraints) return true;
    if (constraints.audio === false || constraints.audio == null && constraints.video) return !!constraints.audio;
    return constraints.audio !== false && (constraints.audio || !constraints.video);
  }

  function withSinging(constraints) {
    const c = constraints ? Object.assign({}, constraints) : { audio: true };
    if (c.audio === true || c.audio == null) c.audio = singingConstraints({});
    else if (typeof c.audio === 'object') c.audio = singingConstraints(c.audio);
    return c;
  }

  function install() {
    if (patched || typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async function (constraints) {
      const audio = constraintsHaveAudio(constraints);
      const next = audio && isOn() ? withSinging(constraints) : constraints;
      let stream;
      try {
        stream = await orig(next || { audio: true });
      } catch (err) {
        if (next !== constraints) stream = await orig(constraints || { audio: true });
        else throw err;
      }
      if (!audio) return stream;
      try { return await wrapStream(stream); } catch (e) { return stream; }
    };
    navigator.mediaDevices.__cbClean = true;
    patched = true;
    return true;
  }

  function applySound(tone) {
    const low = tone && tone.lowDb ? +tone.lowDb : 0;
    const pres = tone && tone.presenceDb ? +tone.presenceDb : 0;
    chains.forEach(function (c) {
      if (!c.lowShelf || !c.air) return;
      const ctx = c.lowShelf.context;
      const t = ctx && ctx.currentTime ? ctx.currentTime : 0;
      try {
        c.lowShelf.gain.setTargetAtTime(low, t, 0.02);
        c.air.gain.setTargetAtTime(pres, t, 0.02);
      } catch (e) {
        c.lowShelf.gain.value = low;
        c.air.gain.value = pres;
      }
    });
  }

  function loadVocalSound() {
    if (typeof document === 'undefined') return false;
    if (document.querySelector('script[src*="vocal-sound.js"]')) {
      if (typeof globalThis !== 'undefined' && globalThis.CBVocalSound && globalThis.CBVocalSound.mount) globalThis.CBVocalSound.mount();
      return true;
    }
    const cur = document.currentScript;
    if (!cur || !cur.src || !/clean-vocal\.js/.test(cur.src)) return false;
    const src = cur.src.replace(/clean-vocal\.js(\?.*)?$/, 'vocal-sound.js$1');
    const s = document.createElement('script');
    s.src = src;
    s.async = false;
    s.setAttribute('data-install', '');
    if (cur.parentNode) cur.parentNode.insertBefore(s, cur.nextSibling);
    else document.head.appendChild(s);
    return true;
  }

  function mountToggle() {
    if (typeof document === 'undefined') return null;
    const existing = document.getElementById('cb-clean-vocal');
    if (existing) return existing;
    const box = document.createElement('label');
    box.id = 'cb-clean-vocal';
    box.style.cssText = 'position:fixed;top:max(8px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));z-index:2147482000;display:flex;align-items:center;gap:8px;background:#fff5fa;color:#4a1030;border:2px solid #ffb3d1;border-radius:999px;padding:8px 12px;font:700 14px/1.2 system-ui,-apple-system,sans-serif;box-shadow:0 6px 16px rgba(74,16,48,.22);cursor:pointer;max-width:calc(100vw - 24px);';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = isOn();
    input.style.cssText = 'width:18px;height:18px;accent-color:#d6336c;';
    input.setAttribute('aria-label', 'Clean vocal');
    const text = document.createElement('span');
    text.textContent = 'Clean vocal';
    box.title = 'High-pass, tone, de-esser, compressor and limiter for singing. On for monitoring, recording and export.';
    box.appendChild(input);
    box.appendChild(text);
    input.addEventListener('change', function () { setOn(input.checked); });
    function attach() {
      const parent = document.body || document.documentElement;
      if (parent && box.parentNode !== parent) parent.appendChild(box);
    }
    if (document.body) attach();
    else document.addEventListener('DOMContentLoaded', attach);
    return box;
  }

  async function polishSongBlob(blob) {
    if (!blob || typeof window === 'undefined') return blob;
    const ctx = getCtx();
    if (ctx.state === 'suspended') {
      try { await ctx.resume(); } catch (e) {}
    }
    const raw = await blob.arrayBuffer();
    const audio = await ctx.decodeAudioData(raw.slice(0));
    const channels = [];
    for (let c = 0; c < audio.numberOfChannels; c++) channels.push(new Float32Array(audio.getChannelData(c)));
    processMix(channels, audio.sampleRate);
    return new Blob([encodeWav(channels, audio.sampleRate)], { type: 'audio/wav' });
  }

  return {
    isOn: isOn,
    setOn: setOn,
    singingConstraints: singingConstraints,
    processMono: processMono,
    processBuffers: processBuffers,
    processMix: processMix,
    encodeWav: encodeWav,
    wrapStream: wrapStream,
    install: install,
    mountToggle: mountToggle,
    applySound: applySound,
    loadVocalSound: loadVocalSound,
    polishSongBlob: polishSongBlob,
    CEIL: CEIL
  };
});
