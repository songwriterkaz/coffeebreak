import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;

const ROOMS = [
  { id: 'hall', name: 'Portrait hallway', z0: 0, z1: 28, x0: -3.35, x1: 3.35, fog: 0x120c09, dens: 0.048, amb: 0.34, hemi: 0.42 },
  { id: 'hospital', name: 'Hospital wing', z0: 28, z1: 54, x0: -4.3, x1: 4.3, fog: 0x07181c, dens: 0.072, amb: 0.16, hemi: 0.22 },
  { id: 'scale', name: 'Drink Me room', z0: 54, z1: 72, x0: -5.2, x1: 5.2, fog: 0x161018, dens: 0.02, amb: 0.42, hemi: 0.55 },
  { id: 'tea', name: 'Mad Hatter tea', z0: 72, z1: 90, x0: -5.2, x1: 5.2, fog: 0x14100c, dens: 0.034, amb: 0.3, hemi: 0.4 },
  { id: 'grin', name: 'Cheshire dark', z0: 90, z1: 104, x0: -4.1, x1: 4.1, fog: 0x010102, dens: 0.15, amb: 0.04, hemi: 0.05 },
  { id: 'queen', name: 'Queen of Hearts', z0: 104, z1: 126, x0: -7.1, x1: 7.1, fog: 0x14060c, dens: 0.026, amb: 0.32, hemi: 0.48 },
  { id: 'glass', name: 'Looking glass', z0: 126, z1: 140, x0: -4.1, x1: 4.1, fog: 0x0c1218, dens: 0.028, amb: 0.36, hemi: 0.5 }
];

const state = {
  live: false,
  intro: 0,
  calm: false,
  scale: 1,
  fear: 0.18,
  lightOn: true,
  room: 'hall',
  clue: 'A pocket watch lies on the carpet.',
  keys: { hall: false, hospital: false, scale: false, tea: false, grin: false, queen: false },
  clocks: [3, 9, 1],
  grinCharge: 0,
  grinLunged: false,
  hearts: 0,
  won: false,
  kick: 0,
  nag: 0
};

const solids = [];
const doors = [];
const floors = [];
const items = [];
const pupils = [];
const portraits = [];
const tickers = [];
const lights = [];

let renderer, scene, camera, dolly, yaw = Math.PI, pitch = 0;
let amb, hemi, flash, clock;
let arc, reticle, aimHit = null, aiming = false;
const keysDown = {};
const joy = { x: 0, y: 0, id: null };
let lookPtr = null;
const prevXR = { left: {}, right: {} };
let moving = false;
let captionTimer = 0;

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const raycaster = new THREE.Raycaster();

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function lambert(opts) {
  return new THREE.MeshLambertMaterial(opts);
}

const tex = {};
function buildTextures() {
  tex.wood = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3a2a22';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = x % 64 ? '#2c211b' : '#4a3428';
      g.fillRect(x, 0, 30, h);
      g.strokeStyle = 'rgba(0,0,0,.35)';
      g.beginPath();
      for (let y = 0; y < h; y += 8) {
        g.moveTo(x + 2, y);
        g.lineTo(x + 24 + Math.sin(y * 0.2) * 4, y + 6);
      }
      g.stroke();
    }
    g.fillStyle = '#6a5038';
    g.fillRect(0, 0, w, 10);
    g.fillRect(0, h - 14, w, 14);
  });
  tex.carpet = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#4a1824';
    g.fillRect(0, 0, w, h);
    for (let y = 8; y < h; y += 28) {
      for (let x = 8; x < w; x += 28) {
        g.fillStyle = ((x + y) / 28) % 2 ? '#7a2434' : '#2a1018';
        g.beginPath();
        g.ellipse(x + 8, y + 8, 9, 6, 0.4, 0, TAU);
        g.fill();
        g.fillStyle = '#c6a15a';
        g.fillRect(x + 6, y + 6, 4, 4);
        g.fillStyle = '#1c3a4a';
        g.beginPath();
        g.arc(x + 16, y + 16, 3, 0, TAU);
        g.fill();
      }
    }
  });
  tex.hosp = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#1a4a4e';
    g.fillRect(0, 0, w, h);
    const rnd = mulberry(9);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = rnd() > 0.5 ? '#6d675c' : '#0d2c30';
      const x = rnd() * w, y = rnd() * h, rw = 10 + rnd() * 40, rh = 8 + rnd() * 28;
      g.fillRect(x, y, rw, rh);
    }
    g.strokeStyle = 'rgba(0,0,0,.35)';
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      g.moveTo(Math.random() * w, Math.random() * h);
      g.lineTo(Math.random() * w, Math.random() * h);
      g.stroke();
    }
  });
  tex.tile = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#cfd4d2';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#9aa29e';
    g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) {
      g.beginPath();
      g.moveTo(i * 32, 0); g.lineTo(i * 32, h);
      g.moveTo(0, i * 32); g.lineTo(w, i * 32);
      g.stroke();
    }
  });
  tex.stain = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2a3032';
    g.fillRect(0, 0, w, h);
    const rnd = mulberry(4);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(10,16,18,${0.25 + rnd() * 0.4})`;
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, 8 + rnd() * 30, 4 + rnd() * 12, rnd() * 3, 0, TAU);
      g.fill();
    }
  });
  tex.hedge = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#1d3a22';
    g.fillRect(0, 0, w, h);
    const rnd = mulberry(2);
    for (let i = 0; i < 200; i++) {
      const v = 30 + rnd() * 50 | 0;
      g.fillStyle = `rgb(${v * 0.4 | 0},${v | 0},${v * 0.45 | 0})`;
      g.fillRect(rnd() * w, rnd() * h, 3, 3);
    }
  });
  tex.shadow = canvasTex(128, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grd = g.createRadialGradient(w / 2, h * 0.45, 8, w / 2, h * 0.5, h * 0.48);
    grd.addColorStop(0, 'rgba(0,0,0,.72)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.ellipse(w / 2, h * 0.42, w * 0.28, h * 0.16, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.moveTo(w * 0.38, h * 0.5);
    g.lineTo(w * 0.22, h * 0.92);
    g.lineTo(w * 0.42, h * 0.9);
    g.lineTo(w * 0.48, h * 0.58);
    g.lineTo(w * 0.58, h * 0.9);
    g.lineTo(w * 0.78, h * 0.88);
    g.lineTo(w * 0.62, h * 0.5);
    g.fill();
  });
}

function portraitTex(seed, blind) {
  const rnd = mulberry(seed + 3);
  return canvasTex(256, 320, (g, w, h) => {
    g.fillStyle = '#1a140e';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(180,150,90,.25)';
    for (let i = -h; i < w + h; i += 7) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + h, h);
      g.stroke();
    }
    g.fillStyle = '#c4a574';
    g.beginPath();
    g.ellipse(w / 2, h * 0.4, w * 0.2, h * 0.2, 0, 0, TAU);
    g.fill();
    g.fillStyle = rnd() > 0.5 ? '#24160f' : '#5a3a22';
    g.beginPath();
    g.ellipse(w / 2, h * 0.32, w * 0.24, h * 0.16, 0, Math.PI, TAU);
    g.fill();
    if (blind) {
      g.strokeStyle = '#2a1c14';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(w * 0.4, h * 0.4); g.lineTo(w * 0.48, h * 0.44);
      g.moveTo(w * 0.48, h * 0.4); g.lineTo(w * 0.4, h * 0.44);
      g.moveTo(w * 0.52, h * 0.4); g.lineTo(w * 0.6, h * 0.44);
      g.moveTo(w * 0.6, h * 0.4); g.lineTo(w * 0.52, h * 0.44);
      g.stroke();
    } else {
      g.fillStyle = '#f4efe6';
      g.beginPath(); g.ellipse(w * 0.43, h * 0.42, 8, 5, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(w * 0.57, h * 0.42, 8, 5, 0, 0, TAU); g.fill();
    }
    const coats = ['#3a1c24', '#1a2436', '#3a2c16', '#2a1830', '#16302c'];
    g.fillStyle = coats[seed % coats.length];
    g.fillRect(w * 0.22, h * 0.6, w * 0.56, h * 0.4);
    g.fillStyle = '#efe6da';
    g.fillRect(w * 0.4, h * 0.58, w * 0.2, h * 0.08);
  });
}

function labelTex(text, bg, fg) {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = 'bold 42px Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
  });
}

function cardTex() {
  return canvasTex(128, 220, (g, w, h) => {
    g.fillStyle = '#f7f1e6';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8e1a2b';
    g.lineWidth = 8;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#9d2034';
    g.font = 'bold 48px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('Q', w / 2, 58);
    g.font = '72px Georgia, serif';
    g.fillText('\u2665', w / 2, h * 0.62);
  });
}

function addMesh(mesh) {
  scene.add(mesh);
  return mesh;
}

function box(w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return addMesh(m);
}

function addSolid(x, z, w, d) {
  solids.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, off: false });
}

function roomAt(z) {
  if (z < ROOMS[0].z0) return ROOMS[0];
  for (const r of ROOMS) if (z >= r.z0 && z < r.z1) return r;
  return ROOMS[ROOMS.length - 1];
}

function doorBlocks(x, z, r) {
  for (const d of doors) {
    if (d.off) continue;
    if (Math.abs(z - d.z) < 0.34 && Math.abs(x) < 0.92 + r * 0.1) return d;
  }
  return null;
}

function blocked(x, z, r) {
  if (z < -1.3 || z > 139.3) return true;
  const inHoleZ = z > 60 && z < 62.6;
  if (x < -5.2 && inHoleZ) {
    if (x < -7.55 || z < 60.2 || z > 62.4) return true;
    return false;
  }
  const room = roomAt(z);
  const hole = room.id === 'scale' && inHoleZ && state.scale < 0.55 && x < room.x0 + r;
  if (!hole && (x < room.x0 + r || x > room.x1 - r)) return true;
  if (doorBlocks(x, z, r)) return true;
  for (const s of solids) {
    if (s.off) continue;
    const cx = Math.max(s.minX, Math.min(x, s.maxX));
    const cz = Math.max(s.minZ, Math.min(z, s.maxZ));
    const dx = x - cx, dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

function bindItem(mesh, spec) {
  spec.mesh = mesh;
  mesh.userData.item = spec;
  items.push(spec);
  return spec;
}

function keyCount() {
  return Object.values(state.keys).filter(Boolean).length;
}

function refreshHud() {
  $('room').textContent = roomAt(dolly.position.z).name;
  $('keys').textContent = 'Keys ' + keyCount() + ' of 6';
  $('btn-light').textContent = state.lightOn ? 'Flashlight on' : 'Flashlight off';
  $('btn-calm').textContent = state.calm ? 'Calm on' : 'Calm off';
  const lines = [$('room').textContent, $('keys').textContent, state.clue];
  const ctx = hudCanvas.getContext('2d');
  ctx.clearRect(0, 0, 512, 160);
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = '#fff6ea';
  ctx.font = '28px sans-serif';
  ctx.fillText(lines[0] + '   ' + lines[1], 16, 42);
  ctx.font = '22px sans-serif';
  wrapText(ctx, state.clue, 16, 84, 480, 28);
  hudTex.needsUpdate = true;
}

function wrapText(ctx, text, x, y, max, lh) {
  const words = text.split(' ');
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > max) {
      ctx.fillText(line, x, y);
      line = word;
      y += lh;
    } else line = test;
  }
  ctx.fillText(line, x, y);
}

const hudCanvas = document.createElement('canvas');
hudCanvas.width = 512;
hudCanvas.height = 160;
const hudTex = new THREE.CanvasTexture(hudCanvas);

function caption(text) {
  const el = $('caption');
  el.textContent = text;
  captionTimer = 3.4;
}

function setClue(text) {
  state.clue = text;
  caption(text);
  refreshHud();
}

function nag(text) {
  const now = performance.now();
  if (now - state.nag < 2200) return;
  state.nag = now;
  caption(text);
}

const sfx = {
  ctx: null,
  whisperGain: null,
  nextBeat: 0,
  nextStep: 0,
  ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!this.ctx) {
      this.ctx = new AC();
      this.startWhisper();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },
  tone(freq, dur, type, gain, slide) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, gain, freq) {
    const ctx = this.ensure();
    if (!ctx) return;
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq || 400;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter); filter.connect(g); g.connect(ctx.destination);
    src.start();
  },
  startWhisper() {
    const ctx = this.ctx;
    const n = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 700;
    filter.Q.value = 0.7;
    this.whisperGain = ctx.createGain();
    this.whisperGain.gain.value = 0.012;
    src.connect(filter); filter.connect(this.whisperGain); this.whisperGain.connect(ctx.destination);
    src.start();
  },
  thud() { this.noise(0.25, 0.2, 120); this.tone(90, 0.3, 'sine', 0.12, 40); },
  creak() { this.tone(320, 0.45, 'triangle', 0.04, 140); },
  squeak() { this.tone(680, 0.18, 'square', 0.03, 420); },
  chime() { this.tone(660, 0.4, 'sine', 0.06); this.tone(990, 0.5, 'sine', 0.04); },
  sting() { this.tone(196, 0.7, 'sawtooth', state.calm ? 0.02 : 0.08, 70); },
  step() { this.noise(0.05, 0.05, 180); },
  beat() {
    this.tone(70, 0.09, 'sine', 0.08 + state.fear * 0.08, 40);
    setTimeout(() => this.tone(58, 0.1, 'sine', 0.06 + state.fear * 0.05, 36), 140);
  }
};

function scare() {
  state.fear = Math.min(1, state.fear + (state.calm ? 0.2 : 0.8));
  if (state.calm) {
    sfx.creak();
    return;
  }
  sfx.sting();
  state.kick = 0.22;
  const fl = $('flash');
  fl.style.opacity = '0.82';
  setTimeout(() => { fl.style.opacity = '0'; }, 130);
}

function giveKey(id, text) {
  if (state.keys[id]) return;
  state.keys[id] = true;
  const door = doors.find((d) => d.id === id);
  if (door) {
    door.off = true;
    if (door.mesh) door.mesh.position.x = 2.35;
  }
  sfx.chime();
  setClue(text);
  caption('Key ' + keyCount() + ' of 6.');
}

function findItem(origin, dir) {
  raycaster.set(origin, dir);
  raycaster.far = 3.4;
  const meshes = items.map((it) => it.mesh);
  const hits = raycaster.intersectObjects(meshes, true);
  if (hits[0]) {
    let o = hits[0].object;
    while (o) {
      if (o.userData && o.userData.item) return o.userData.item;
      o = o.parent;
    }
  }
  let best = null, bestD = 2.4;
  for (const it of items) {
    if (!it.mesh.visible) continue;
    it.mesh.getWorldPosition(v1);
    const dist = v1.distanceTo(origin);
    if (dist > (it.radius || 1.7)) continue;
    v2.copy(v1).sub(origin).normalize();
    if (dir.dot(v2) < 0.35) continue;
    if (dist < bestD) { best = it; bestD = dist; }
  }
  return best;
}

function interactFrom(obj) {
  if (!state.live || state.intro > 0 || state.won) return;
  obj.getWorldPosition(v1);
  obj.getWorldDirection(v2);
  const item = findItem(v1, v2);
  if (!item) {
    $('prompt').textContent = '';
    return;
  }
  item.onUse();
}

function currentItem() {
  if (renderer.xr.isPresenting) return null;
  camera.getWorldPosition(v1);
  camera.getWorldDirection(v2);
  return findItem(v1, v2);
}

function buildWorld() {
  buildTextures();
  const wood = lambert({ map: tex.wood });
  const carpet = lambert({ map: tex.carpet });
  const gold = lambert({ color: 0xd4b06a });
  const hosp = lambert({ map: tex.hosp });
  const stain = lambert({ map: tex.stain });
  const tile = lambert({ map: tex.tile });
  const plaster = lambert({ color: 0x3a3438 });
  const hedge = lambert({ map: tex.hedge });
  const cloth = lambert({ color: 0x6e2430 });
  const rotten = lambert({ color: 0x6a5a32 });
  const mould = lambert({ color: 0x3d6a3a });
  const sheetMat = lambert({ color: 0xd9d4cc });
  const brass = lambert({ color: 0xb08a3e });
  const bulb = lambert({ color: 0xfff2d8, emissive: 0xffe2a8, emissiveIntensity: 0.85 });
  const tubeOn = lambert({ color: 0xd8fffb, emissive: 0xc8fff8, emissiveIntensity: 0.9 });
  const tubeOff = lambert({ color: 0x22383a, emissive: 0x061012, emissiveIntensity: 0.1 });
  const metal = lambert({ color: 0x8d9498 });
  const glassMat = lambert({ color: 0xb7d4e0, emissive: 0x8fb8cc, emissiveIntensity: 0.35, transparent: true, opacity: 0.85 });

  const cyl = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3, 2.3, 16, 20, 1, true),
    lambert({ map: tex.wood, side: THREE.BackSide })
  );
  cyl.position.set(0, 8, -1.2);
  scene.add(cyl);
  box(8, 0.2, 6, stain, 0, -0.1, -1);

  for (const room of ROOMS) {
    const w = room.x1 - room.x0;
    const d = room.z1 - room.z0;
    const cx = (room.x0 + room.x1) / 2;
    const cz = (room.z0 + room.z1) / 2;
    const h = room.id === 'scale' ? 7.4 : 3.35;
    const floorMat = room.id === 'hall' ? wood : room.id === 'hospital' ? stain : room.id === 'queen' ? hedge : plaster;
    const wallMat = room.id === 'hospital' ? hosp : room.id === 'hall' ? wood : room.id === 'queen' ? hedge : plaster;
    const ceilMat = room.id === 'hospital' ? tile : lambert({ color: room.id === 'grin' ? 0x050506 : 0x2a2428 });
    const floor = box(w, 0.2, d, floorMat, cx, -0.1, cz);
    floor.userData.floor = true;
    floors.push(floor);
    box(w, 0.16, d, ceilMat, cx, h, cz);
    box(0.22, h, d, wallMat, room.x0, h / 2, cz);
    box(0.22, h, d, wallMat, room.x1, h / 2, cz);
    if (room.id !== 'glass') {
      const doorW = 1.9;
      const side = (w - doorW) / 2;
      box(side, h, 0.28, wallMat, room.x0 + side / 2, h / 2, room.z1);
      box(side, h, 0.28, wallMat, room.x1 - side / 2, h / 2, room.z1);
      addSolid(room.x0 + side / 2, room.z1, side, 0.45);
      addSolid(room.x1 - side / 2, room.z1, side, 0.45);
      const door = box(1.7, 2.7, 0.16, lambert({ color: room.id === 'hospital' ? 0x1c3034 : 0x4a3024 }), 0, 1.35, room.z1);
      doors.push({ id: room.id, z: room.z1, off: false, mesh: door });
    }
  }

  const runner = box(1.7, 0.04, 26, carpet, 0, 0.02, 14);
  runner.material = lambert({ map: tex.carpet });

  const spots = [
    { z: 5, x: -3.05, side: 1, seed: 1 },
    { z: 9, x: 3.05, side: -1, seed: 2 },
    { z: 13, x: -3.05, side: 1, seed: 3, blind: true },
    { z: 17, x: 3.05, side: -1, seed: 4 },
    { z: 21, x: -3.05, side: 1, seed: 5 },
    { z: 25, x: 3.05, side: -1, seed: 6 }
  ];
  spots.forEach((p, i) => addPortrait(p, i, gold, bulb, brass));

  const fallen = makePortraitGroup(7, false, gold);
  fallen.position.set(-1.15, 0.55, 8.2);
  fallen.rotation.z = 1.15;
  fallen.rotation.y = 0.4;
  scene.add(fallen);

  for (const z of [6, 12, 18, 24]) {
    const x = z % 12 === 0 ? 2.7 : -2.7;
    addSconce(x, 2.05, z, x > 0 ? -1 : 1, brass, bulb, true);
  }

  const watch1 = makeWatch();
  watch1.position.set(0.85, 0.16, 4.2);
  watch1.userData.baseY = 0.16;
  scene.add(watch1);
  bindItem(watch1, {
    radius: 1.6,
    onUse() { setClue('Only the portrait that will not meet your eye keeps the key. Leave the watching ones alone.'); }
  });

  buildHospital(sheetMat, metal, tubeOn, tubeOff, brass);
  buildScale(gold, brass, cloth);
  buildTea(rotten, mould, cloth, gold, brass);
  buildGrin();
  buildQueen(hedge, gold, cloth);
  buildGlass(gold, glassMat);

  tickers.push((dt, t) => {
    for (const p of pupils) {
      if (!p.parent.visible) continue;
      camera.getWorldPosition(v3);
      const local = p.parent.worldToLocal(v3.clone());
      if (local.lengthSq() < 0.0001) continue;
      local.normalize().multiplyScalar(0.05);
      p.position.copy(local);
    }
    for (const frame of portraits) {
      const f = frame.userData.fall;
      if (!f || f.done) continue;
      f.vy -= 9 * dt;
      frame.position.y += f.vy * dt;
      frame.rotation.z += f.spin * dt;
      if (frame.position.y < 0.55) {
        frame.position.y = 0.55;
        f.done = true;
        if (!f.quiet) sfx.thud();
      }
    }
  });
}

function makePortraitGroup(seed, blind, gold) {
  const group = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.25, 0.07), gold);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 1.02), lambert({ map: portraitTex(seed, blind) }));
  art.position.z = 0.05;
  group.add(frame, art);
  if (!blind) {
    for (const ex of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf6f1e8 }));
      eye.position.set(ex, 0.12, 0.08);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), new THREE.MeshBasicMaterial({ color: 0x140c08 }));
      eye.add(pupil);
      pupils.push(pupil);
      group.add(eye);
    }
  }
  group.userData.art = art;
  return group;
}

function addPortrait(p, index, gold, bulb, brass) {
  const group = makePortraitGroup(p.seed, p.blind, gold);
  group.position.set(p.x, 1.65, p.z);
  group.rotation.y = p.side > 0 ? Math.PI / 2 : -Math.PI / 2;
  scene.add(group);
  portraits.push(group);
  addSconce(p.x + p.side * -0.15, 2.15, p.z + 1.3, p.side, brass, bulb, false);
  bindItem(group.userData.art, {
    radius: 2.2,
    onUse() {
      if (p.blind) {
        giveKey('hall', 'The quiet portrait opens. Ahead, a bed with no shadow hides the next key. When the trolley squeaks, stand in the right-hand bay.');
        return;
      }
      dropFrame(group, false);
      scare();
      caption(state.calm ? 'The frame leans, then stops.' : 'A frame tears off the wall.');
    }
  });
  group.userData.index = index;
}

function dropFrame(group, quiet) {
  if (group.userData.fall) return;
  group.userData.fall = { vy: 0.4, spin: (Math.random() - 0.5) * 2.5, done: false, quiet };
}

function addSconce(x, y, z, side, brass, bulb, lit) {
  const g = new THREE.Group();
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.06), brass);
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bulb);
  cup.position.x = side * 0.16;
  g.add(arm, cup);
  g.position.set(x, y, z);
  scene.add(g);
  if (lit) {
    const light = new THREE.PointLight(0xffe2b8, 36, 7.5, 2);
    light.position.set(x + side * 0.2, y, z);
    scene.add(light);
    lights.push({ light, room: 'hall' });
  }
}

function makeWatch() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 16), lambert({ color: 0xe6c56a }));
  body.rotation.x = Math.PI / 2;
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.08, 16), new THREE.MeshBasicMaterial({ color: 0xf8f1e4 }));
  face.position.y = 0.03;
  face.rotation.x = -Math.PI / 2;
  g.add(body, face);
  const base = g.position.y;
  tickers.push((dt, t) => {
    if (!g.visible) return;
    g.rotation.y = t * 0.8;
    g.position.y = (g.userData.baseY ?? g.position.y) + Math.sin(t * 2) * 0.04;
  });
  g.userData.baseY = base;
  return g;
}

function buildHospital(sheetMat, metal, tubeOn, tubeOff, brass) {
  for (let i = 0; i < 4; i++) {
    const z = 32 + i * 6;
    const on = i !== 2;
    const tube = box(0.18, 0.08, 1.6, on ? tubeOn : tubeOff, 0, 3.05, z);
    if (on) {
      const light = new THREE.PointLight(0xd8fff8, 28, 8, 2);
      light.position.set(0, 2.9, z);
      scene.add(light);
      lights.push({ light, room: 'hospital', flicker: true, base: 28 });
    }
    tube.userData.flickerMat = on;
  }
  const beds = [34, 42, 50];
  beds.forEach((z, i) => {
    const bed = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 2.0), metal);
    frame.position.y = 0.45;
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 1.85), lambert({ color: 0xc8c2b8 }));
    mattress.position.y = 0.75;
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 1.7), sheetMat);
    sheet.position.set(0, 0.9, 0.05);
    bed.add(frame, mattress, sheet);
    bed.position.set(-2.35, 0, z);
    scene.add(bed);
    addSolid(-2.35, z, 1.05, 2.15);
    if (i !== 1) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 3.2), new THREE.MeshBasicMaterial({
        map: tex.shadow, transparent: true, depthWrite: false
      }));
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(-1.2, 0.03, z + 0.8);
      scene.add(sh);
    }
    const safe = i === 1;
    bindItem(sheet, {
      radius: 2,
      onUse() {
        if (safe) {
          giveKey('hospital', 'Under the sheet, a key. Next: grow tall for a mantel, shrink to read the mouse-hole, then take one sip back to fit the door.');
          sheet.position.y = 1.15;
        } else nag('This sheet only hides a shadow.');
      }
    });
    if (i === 0) bed.userData.sheet = sheet;
  });
  const gurney = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 1.7), metal);
  top.position.y = 0.8;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 1.6), sheetMat);
  pad.position.y = 0.88;
  for (const sx of [-0.28, 0.28]) {
    for (const sz of [-0.6, 0.6]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), lambert({ color: 0x222222 }));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(sx, 0.08, sz);
      gurney.add(wheel);
    }
  }
  gurney.add(top, pad);
  gurney.position.set(0.95, 0, 33);
  scene.add(gurney);
  const gState = { z: 33, dir: 1, wait: 1.6, warned: false, cool: 0 };
  tickers.push((dt) => {
    gState.cool = Math.max(0, gState.cool - dt);
    if (gState.wait > 0) {
      gState.wait -= dt;
      if (gState.wait < 0.55 && !gState.warned) {
        gState.warned = true;
        if (state.room === 'hospital') {
          sfx.squeak();
          caption('The trolley squeaks. Step to the right-hand bay.');
        }
      }
      return;
    }
    gState.z += gState.dir * dt * (state.calm ? 2.2 : 3.4);
    if (gState.z > 50 || gState.z < 32) {
      gState.dir *= -1;
      gState.z = Math.max(32, Math.min(50, gState.z));
      gState.wait = 2.3;
      gState.warned = false;
    }
    gurney.position.z = gState.z;
    if (state.room !== 'hospital' || state.intro > 0 || gState.cool > 0) return;
    const dx = Math.abs(dolly.position.x - 0.95);
    const dz = Math.abs(dolly.position.z - gState.z);
    if (dx < 0.7 && dz < 0.85 && dolly.position.x < 2) {
      gState.cool = 1.8;
      scare();
      dolly.position.set(2.55, 0, 30.5);
      caption(state.calm ? 'The trolley rolls past the bay.' : 'The trolley finds you. The right-hand bay is safe.');
    }
  });
  const w = makeWatch();
  w.position.set(1.4, 0.9, 30.2);
  w.userData.baseY = 0.9;
  scene.add(w);
  bindItem(w, {
    radius: 1.8,
    onUse() { setClue('The bed with no shadow hides the key. When the trolley squeaks, stand in the right-hand bay.'); }
  });
  tickers.push((dt, t) => {
    if (state.room === 'hospital' && dolly.position.z > 35 && !state._sheet) {
      state._sheet = 1;
      const sheet = portraits.length && scene;
      const first = scene.children.find((o) => o.userData && o.userData.sheet);
      // sheet rise is on the first bed group
    }
  });
  // direct handle stored below via scene traverse after build - set on group
  const firstBed = scene.children.find((o) => o.userData && o.userData.sheet);
  if (firstBed) {
    tickers.push(() => {
      if (state._sheetDone || state.room !== 'hospital' || dolly.position.z < 36) return;
      state._sheetDone = 1;
      const sheet = firstBed.userData.sheet;
      if (state.calm) {
        sheet.rotation.x = -0.2;
        caption('The sheet shifts, and settles.');
        sfx.creak();
      } else {
        sheet.rotation.x = -0.85;
        scare();
        caption('A sheet lifts, and nothing is under it.');
      }
    });
  }
}

function buildScale(gold, brass, cloth) {
  box(2.2, 0.9, 1.2, lambert({ color: 0x6a5344 }), 0, 0.45, 62);
  addSolid(0, 62, 2.3, 1.3);
  const bottle = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.42, 12), lambert({ color: 0x88c8b0, transparent: true, opacity: 0.85 }));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.16, 10), lambert({ color: 0xddeee8 }));
  neck.position.y = 0.28;
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), lambert({ map: labelTex('Drink Me', '#f4efe4', '#1a140e') }));
  tag.position.set(0, 0.05, 0.15);
  bottle.add(body, neck, tag);
  bottle.position.set(-0.45, 1.15, 61.6);
  scene.add(bottle);
  bindItem(tag, { radius: 2, onUse() { setPlayerScale(0.42, 'You shrink. The mouse-hole in the left wall will take you now.'); } });

  const cake = new THREE.Group();
  [0.28, 0.2, 0.12].forEach((r, i) => {
    const layer = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.1, 16), lambert({ color: i === 1 ? 0xd2b48c : 0xf0d2c4 }));
    layer.position.y = i * 0.1;
    cake.add(layer);
  });
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.1), lambert({ map: labelTex('Eat Me', '#f7e7c2', '#3a2414') }));
  flag.position.set(0, 0.28, 0.12);
  cake.add(flag);
  cake.position.set(0.5, 1.05, 62.2);
  scene.add(cake);
  bindItem(flag, { radius: 2, onUse() { setPlayerScale(2.15, 'You grow. The mantel is within reach.'); } });

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.12, 12), lambert({ color: 0xf4f0ea }));
  cup.position.set(0.05, 1.02, 61.5);
  scene.add(cup);
  const sip = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.08), lambert({ map: labelTex('One sip back', '#efe6da', '#24180e') }));
  sip.position.set(0.05, 1.2, 61.5);
  scene.add(sip);
  bindItem(sip, { radius: 2, onUse() { setPlayerScale(1, 'Your own size returns. The door will take you like this.'); } });

  const mantel = box(2.4, 0.12, 0.45, lambert({ color: 0x5a4636 }), 0, 3.15, 70.6);
  const key = makeWatch();
  key.position.set(0.4, 3.28, 70.45);
  key.userData.baseY = 3.28;
  scene.add(key);
  bindItem(key, {
    radius: 2.4,
    onUse() {
      if (state.scale < 1.7) { nag('Too high. The cake is on the table.'); return; }
      giveKey('scale', 'The mantel key is warm. Set every clock in the next room to six. It is not always tea time.');
      key.visible = false;
    }
  });

  box(1.6, 2.2, 0.2, lambert({ color: 0x2a242c }), -6.6, 1.1, 61.3);
  const holeWatch = makeWatch();
  holeWatch.position.set(-6.5, 0.2, 61.3);
  holeWatch.userData.baseY = 0.2;
  scene.add(holeWatch);
  bindItem(holeWatch, {
    radius: 1.5,
    onUse() { setClue('Tall Alice takes the mantel key. One sip back fits the door. Six is the hour past the cake room.'); }
  });
  // mouse hole visual gap marker
  box(0.15, 0.7, 1.5, lambert({ color: 0x0c0a0e }), -5.15, 0.4, 61.3);
}

function setPlayerScale(s, line) {
  state.scale = s;
  caption(line);
  sfx.tone(s > 1 ? 180 : s < 1 ? 720 : 440, 0.25, 'sine', 0.05);
}

function buildTea(rotten, mould, cloth, gold, brass) {
  box(4.2, 0.12, 1.6, cloth, 0, 0.78, 80);
  box(4.4, 0.7, 1.7, lambert({ color: 0x4a382c }), 0, 0.35, 80);
  addSolid(0, 80, 4.5, 1.9);
  for (let i = 0; i < 4; i++) {
    const cake = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.16, 12), i % 2 ? rotten : mould);
    cake.position.set(-1.4 + i * 0.7, 0.95, 80.15);
    scene.add(cake);
    const spot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), mould);
    spot.position.set(-1.2 + i * 0.55, 1.05, 79.9);
    scene.add(spot);
  }
  const pot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), lambert({ color: 0xc4554a }));
  pot.position.set(1.5, 1.05, 80);
  scene.add(pot);
  const hands = [];
  for (let i = 0; i < 3; i++) {
    const clock = new THREE.Group();
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 20), lambert({ color: 0xf3ead8 }));
    face.rotation.x = Math.PI / 2;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.02), lambert({ color: 0x1a120c }));
    hand.position.y = 0.06;
    hand.rotation.z = -state.clocks[i] / 12 * TAU;
    clock.add(face, hand);
    clock.position.set(-1.2 + i * 1.2, 1.15, 79.4);
    scene.add(clock);
    hands.push(hand);
    const ii = i;
    bindItem(face, {
      radius: 2,
      onUse() {
        state.clocks[ii] = state.clocks[ii] % 12 + 1;
        hand.rotation.z = -state.clocks[ii] / 12 * TAU;
        if (state.clocks.every((n) => n === 6)) {
          giveKey('tea', 'Six. The pot gives up a key. In the dark ahead, hold your light on the grin until it fades.');
        } else caption('That clock shows ' + state.clocks[ii] + '.');
      }
    });
  }
  const card = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2), lambert({ map: labelTex('Six', '#f6efe2', '#3a1020') }));
  card.position.set(-1.7, 0.95, 79.3);
  scene.add(card);
  bindItem(card, { radius: 1.8, onUse() { setClue('Set every clock to six. It is not always tea time.'); } });
  for (let i = 0; i < 5; i++) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.1, 10), lambert({ color: 0xefe8df }));
    cup.position.set(-1.6 + i * 0.75, 0.9, 80.45);
    cup.rotation.z = i === 2 ? 0.8 : 0;
    scene.add(cup);
  }
}

function buildGrin() {
  const grin = new THREE.Group();
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.045, 8, 24, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0xf7f3ea })
  );
  smile.rotation.z = Math.PI;
  smile.rotation.y = Math.PI;
  const toothMat = new THREE.MeshBasicMaterial({ color: 0xfffaf2 });
  for (let i = 0; i < 6; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.03), toothMat);
    tooth.position.set(-0.22 + i * 0.09, -0.08, 0.02);
    grin.add(tooth);
  }
  for (const ex of [-0.16, 0.16]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0xf4f0c8 }));
    eye.position.set(ex, 0.28, 0);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), new THREE.MeshBasicMaterial({ color: 0x120c08 }));
    p.position.z = 0.04;
    eye.add(p);
    grin.add(eye);
  }
  grin.add(smile);
  grin.position.set(0, 1.6, 96);
  scene.add(grin);
  const key = makeWatch();
  key.position.set(0, 0.2, 97);
  key.userData.baseY = 0.2;
  key.visible = false;
  scene.add(key);
  tickers.push((dt, t) => {
    if (state.keys.grin) return;
    grin.position.x = Math.sin(t * 0.45) * 1.7;
    grin.position.z = 96 + Math.sin(t * 0.27) * 2.4;
    grin.position.y = 1.55 + Math.sin(t * 0.9) * 0.18;
    grin.rotation.y = Math.sin(t * 0.3) * 0.4;
    if (state.room !== 'grin' || state.intro > 0) return;
    camera.getWorldPosition(v1);
    camera.getWorldDirection(v2);
    const to = v3.copy(grin.position).sub(v1);
    const dist = to.length();
    to.multiplyScalar(1 / (dist || 1));
    const hit = state.lightOn && dist < 16 && v2.dot(to) > 0.84;
    if (hit) state.grinCharge = Math.min(1, state.grinCharge + dt / 3);
    else state.grinCharge = Math.max(0, state.grinCharge - dt * 0.4);
    if (!state.grinLunged && state.grinCharge > 0.5) {
      state.grinLunged = true;
      if (!state.calm) {
        grin.scale.setScalar(1.8);
        scare();
        caption('The grin rushes close, then drifts back.');
        setTimeout(() => grin.scale.setScalar(1), 280);
      }
    }
    if (state.grinCharge >= 1) {
      giveKey('grin', 'The grin leaves a key. Hearts, not heads. Hide in the roses when the cards face you.');
      grin.visible = false;
      key.visible = true;
    } else if (state.room === 'grin') {
      $('prompt').textContent = 'Hold the light on the grin. ' + Math.round(state.grinCharge * 100) + ' of 100.';
    }
  });
}

function buildQueen(hedge, gold, cloth) {
  const bushes = [[-5.2, 110], [5.3, 112], [0.2, 116], [-5.4, 120], [5.2, 121], [-2.2, 124]];
  state.bushes = bushes;
  for (const [x, z] of bushes) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 10), hedge);
    b.position.set(x, 0.7, z);
    scene.add(b);
    addSolid(x, z, 1.1, 1.1);
    const rose = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), lambert({ color: 0xb4233a }));
    rose.position.set(x + 0.2, 1.35, z);
    scene.add(rose);
  }
  const heartGeo = new THREE.ShapeGeometry(heartShape());
  const heartMat = new THREE.MeshBasicMaterial({ color: 0xd1263e, side: THREE.DoubleSide });
  const heartPos = [[-2.2, 109.2], [3.1, 114.4], [-3.4, 118.6]];
  state.heartMeshes = [];
  heartPos.forEach((p, i) => {
    const h = new THREE.Mesh(heartGeo, heartMat);
    h.position.set(p[0], 1.15, p[1]);
    h.scale.setScalar(0.45);
    scene.add(h);
    state.heartMeshes.push(h);
    bindItem(h, {
      radius: 1.6,
      onUse() {
        if (h.userData.got) return;
        h.userData.got = true;
        h.visible = false;
        state.hearts += 1;
        sfx.chime();
        caption('Heart ' + state.hearts + ' of 3. Hide when a card faces you.');
      }
    });
    tickers.push((dt, t) => { if (h.visible) h.rotation.y = t; h.position.y = 1.15 + Math.sin(t * 2 + i) * 0.08; });
  });
  const throne = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 1.1), cloth);
  seat.position.y = 0.55;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 0.2), cloth);
  back.position.set(0, 1.3, -0.45);
  throne.add(seat, back);
  throne.position.set(0, 0, 123.4);
  scene.add(throne);
  addSolid(0, 123.4, 1.5, 1.2);
  bindItem(back, {
    radius: 2.2,
    onUse() {
      if (state.hearts < 3) { nag('The throne wants three hearts. You hold ' + state.hearts + '.'); return; }
      giveKey('queen', 'The throne accepts the hearts. The looking glass is the way home, once every key is yours.');
    }
  });
  const cardMat = lambert({ map: cardTex() });
  const guards = [
    { x: -3.2, z: 108, pts: [[-3.2, 108], [3.4, 108], [3.4, 115], [-3.2, 115]], speed: 1.15, i: 0 },
    { x: 3, z: 118, pts: [[3, 118], [-4, 118], [-4, 122], [4, 122], [4, 118]], speed: 1.05, i: 0 }
  ];
  for (const g of guards) {
    const m = new THREE.Group();
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.7, 0.06), cardMat);
    card.position.y = 1.15;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.06), cardMat);
    armL.position.set(-0.35, 1.2, 0);
    const armR = armL.clone();
    armR.position.x = 0.35;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.06), cardMat);
    legL.position.set(-0.12, 0.25, 0);
    const legR = legL.clone();
    legR.position.x = 0.12;
    m.add(card, armL, armR, legL, legR);
    m.position.set(g.x, 0, g.z);
    scene.add(m);
    g.mesh = m;
    g.cool = 0;
    g.chase = false;
  }
  state.guards = guards;
  tickers.push((dt) => tickGuards(dt));
}

function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.35);
  s.bezierCurveTo(0, 0.65, -0.55, 0.65, -0.55, 0.25);
  s.bezierCurveTo(-0.55, -0.05, 0, -0.25, 0, -0.55);
  s.bezierCurveTo(0, -0.25, 0.55, -0.05, 0.55, 0.25);
  s.bezierCurveTo(0.55, 0.65, 0, 0.65, 0, 0.35);
  return s;
}

function hiddenFromGuards(x, z) {
  for (const b of state.bushes) {
    const dx = x - b[0], dz = z - b[1];
    if (dx * dx + dz * dz < 1.15 * 1.15) return true;
  }
  return false;
}

function tickGuards(dt) {
  if (!state.guards) return;
  const px = dolly.position.x, pz = dolly.position.z;
  for (const g of state.guards) {
    g.cool = Math.max(0, g.cool - dt);
    const hidden = hiddenFromGuards(px, pz);
    const dx = px - g.x, dz = pz - g.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    let see = false;
    if (state.room === 'queen' && !hidden && dist < 7.2 && state.intro <= 0) {
      const fx = Math.cos(g.ang || 0), fz = Math.sin(g.ang || 0);
      see = (dx * fx + dz * fz) / dist > 0.42;
    }
    g.chase = see || (g.chase && !hidden && dist < 8 && state.room === 'queen');
    let tx, tz;
    if (g.chase) { tx = px; tz = pz; }
    else {
      const pt = g.pts[g.i];
      tx = pt[0]; tz = pt[1];
      if (Math.hypot(g.x - tx, g.z - tz) < 0.25) g.i = (g.i + 1) % g.pts.length;
    }
    const mx = tx - g.x, mz = tz - g.z;
    const md = Math.hypot(mx, mz) || 1;
    const sp = (g.chase ? 2.5 : g.speed) * dt;
    g.x += mx / md * sp;
    g.z += mz / md * sp;
    g.ang = Math.atan2(mz, mx);
    g.mesh.position.set(g.x, 0, g.z);
    g.mesh.rotation.y = -g.ang + Math.PI / 2;
    if (g.chase && dist < 0.85 && g.cool <= 0 && state.room === 'queen' && !state.won) {
      g.cool = 2;
      scare();
      state.hearts = 0;
      for (const h of state.heartMeshes) { h.userData.got = false; h.visible = true; }
      dolly.position.set(0, 0, 106);
      caption(state.calm ? 'A card turns you back. The roses will hide you.' : 'The cards send you back to the roses. Hide when they face you.');
    }
  }
}

function buildGlass(gold, glassMat) {
  const frame = box(2.6, 3.2, 0.12, gold, 0, 1.7, 136.2);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.8), glassMat);
  pane.position.set(0, 1.7, 136.1);
  scene.add(pane);
  state.pane = pane;
  bindItem(pane, {
    radius: 2.6,
    onUse() {
      if (keyCount() < 6) { nag('The glass stays cold. Keys: ' + keyCount() + ' of 6.'); return; }
      win();
    }
  });
  tickers.push((dt, t) => {
    if (!state.pane) return;
    state.pane.material.emissiveIntensity = 0.25 + Math.sin(t * 2) * 0.12;
  });
  const w = makeWatch();
  w.position.set(-1.2, 0.2, 130);
  w.userData.baseY = 0.2;
  scene.add(w);
  bindItem(w, { radius: 1.6, onUse() { setClue('Every key you gathered is a step. Use the glass when you hold all six.'); } });
}

function applyRoom(id) {
  const room = ROOMS.find((r) => r.id === id) || ROOMS[0];
  scene.fog.color.setHex(room.fog);
  scene.fog.density = room.dens;
  scene.background.setHex(room.fog);
  amb.intensity = room.amb;
  hemi.intensity = room.hemi;
  for (const L of lights) L.light.visible = L.room === id || L.room === 'hall' && id === 'hall';
  if (id === 'grin' && !state.lightOn) {
    state.lightOn = true;
    caption('The dark takes the path, so the light returns to your hand.');
  }
}

function win() {
  if (state.won) return;
  state.won = true;
  sfx.tone(523, 0.4, 'sine', 0.06);
  sfx.tone(659, 0.5, 'sine', 0.05);
  sfx.tone(784, 0.8, 'sine', 0.05);
  $('win-copy').textContent = 'Alice steps through. The house keeps the footprints, and the way home stays open. Keys ' + keyCount() + ' of 6.';
  $('win').classList.add('show');
  document.body.classList.remove('playing');
}

function radius() { return 0.32 * (state.scale < 0.8 ? 0.7 : state.scale > 1.5 ? 1.35 : 1); }

function speedMul() {
  if (state.scale < 0.8) return 0.72;
  if (state.scale > 1.5) return 1.22;
  return 1;
}

function stickOf(gp) {
  const a = gp.axes || [];
  let x = a[0] || 0, y = a[1] || 0;
  if (a.length >= 4) {
    const m1 = Math.abs(a[0] || 0) + Math.abs(a[1] || 0);
    const m2 = Math.abs(a[2] || 0) + Math.abs(a[3] || 0);
    if (m2 > m1 + 0.05) { x = a[2]; y = a[3]; }
  }
  const dead = 0.18;
  if (Math.abs(x) < dead) x = 0;
  if (Math.abs(y) < dead) y = 0;
  return { x, y };
}

let snapCool = 0;
let vrMX = 0, vrMZ = 0;

function pollXR(dt) {
  vrMX = 0; vrMZ = 0;
  const session = renderer.xr.getSession();
  if (!session) return;
  const mode = $('move-mode').value;
  const list = Array.from(session.inputSources);
  list.forEach((source, i) => {
    const gp = source.gamepad;
    if (!gp) return;
    const hand = source.handedness || (i === 0 ? 'left' : 'right');
    const st = stickOf(gp);
    const grip = !!(gp.buttons[1] && gp.buttons[1].pressed) || !!(gp.buttons[3] && gp.buttons[3].pressed);
    const flashBtn = !!((gp.buttons[4] && gp.buttons[4].pressed) || (gp.buttons[5] && gp.buttons[5].pressed));
    const prev = prevXR[hand] || (prevXR[hand] = {});
    const ctrl = i === 0 ? controllers[0] : controllers[1];
    if (flashBtn && !prev.flash) {
      state.lightOn = !state.lightOn;
      refreshHud();
    }
    if (mode === 'slide') {
      if (hand === 'left' || list.length < 2) { vrMX += st.x; vrMZ += st.y; }
      if ((hand === 'right' || list.length < 2) && Math.abs(st.x) > 0.72 && snapCool <= 0) {
        yaw -= Math.sign(st.x) * (Math.PI / 6);
        snapCool = 0.38;
      }
      if (grip && !prev.grip) { aiming = true; aimCtrl = ctrl; }
      if (!grip && prev.grip) finishTeleport();
    } else {
      const forward = st.y < -0.55;
      if ((hand === 'right' || list.length < 2) && Math.abs(st.x) > 0.72 && snapCool <= 0 && !forward) {
        yaw -= Math.sign(st.x) * (Math.PI / 6);
        snapCool = 0.38;
      }
      if (forward) { aiming = true; aimCtrl = ctrl; }
      if (!forward && prev.forward) finishTeleport();
      prev.forward = forward;
    }
    prev.grip = grip;
    prev.flash = flashBtn;
  });
}

function finishTeleport() {
  aiming = false;
  if (aimHit && !blocked(aimHit.x, aimHit.z, radius())) {
    const head = camera.getWorldPosition(v1);
    const dx = head.x - dolly.position.x;
    const dz = head.z - dolly.position.z;
    const fade = $('fade');
    fade.style.opacity = '1';
    dolly.position.x = aimHit.x - dx;
    dolly.position.z = aimHit.z - dz;
    setTimeout(() => { fade.style.opacity = '0'; }, 140);
  }
  aimHit = null;
  if (arc) arc.visible = false;
  if (reticle) reticle.visible = false;
}

function updateAim() {
  if (!aiming || !aimCtrl) {
    arc.visible = false;
    reticle.visible = false;
    return;
  }
  aimCtrl.updateMatrixWorld();
  aimCtrl.getWorldPosition(v1);
  aimCtrl.getWorldDirection(v2);
  const points = [];
  let p = v1.clone();
  const vel = v2.clone().multiplyScalar(7);
  let hit = null;
  for (let i = 0; i < 26; i++) {
    const next = p.clone().addScaledVector(vel, 0.07);
    next.y += -7 * 0.07 * 0.07;
    vel.y += -7 * 0.07;
    points.push(p.clone());
    if (next.y <= 0.02) {
      const t = p.y / ((p.y - next.y) || 1);
      hit = p.clone().lerp(next, Math.min(1, Math.max(0, t)));
      hit.y = 0.03;
      points.push(hit);
      break;
    }
    p = next;
  }
  arc.geometry.setFromPoints(points);
  arc.visible = true;
  if (hit && !blocked(hit.x, hit.z, radius())) {
    aimHit = hit;
    reticle.visible = true;
    reticle.position.copy(hit);
  } else {
    aimHit = null;
    reticle.visible = false;
  }
}

const controllers = [];

function setupVR() {
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  for (let i = 0; i < 2; i++) {
    const c = renderer.xr.getController(i);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.08), lambertSafe());
    grip.position.z = -0.04;
    c.add(grip);
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1.2)]);
    c.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe2b0 })));
    c.addEventListener('selectstart', () => interactFrom(c));
    dolly.add(c);
    controllers.push(c);
  }
  arc = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd2e6 }));
  scene.add(arc);
  arc.visible = false;
  reticle = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.26, 20), new THREE.MeshBasicMaterial({ color: 0xff8cc0, side: THREE.DoubleSide }));
  reticle.rotation.x = -Math.PI / 2;
  reticle.visible = false;
  scene.add(reticle);
}

function lambertSafe() {
  return new THREE.MeshLambertMaterial({ color: 0x222222 });
}

async function enterVR() {
  startGame();
  if (renderer.xr.isPresenting) {
    const s = renderer.xr.getSession();
    if (s) s.end();
    return;
  }
  if (!navigator.xr) {
    caption('WebXR is not in this browser. On a Quest, open this page in the Meta Quest Browser.');
    return;
  }
  const supported = await navigator.xr.isSessionSupported('immersive-vr');
  if (!supported) {
    caption('Immersive VR is not available here.');
    return;
  }
  const session = await navigator.xr.requestSession('immersive-vr', {
    optionalFeatures: ['local-floor', 'bounded-floor']
  });
  renderer.xr.setReferenceSpaceType('local-floor');
  try {
    await renderer.xr.setSession(session);
  } catch (err) {
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(session);
  }
  $('enter-vr').textContent = 'Exit VR';
  session.addEventListener('end', () => {
    $('enter-vr').textContent = 'Enter VR';
    camera.position.set(0, 1.55 * state.scale, 0);
  });
}

function startGame() {
  unlockAudio();
  if (!state.live) {
    state.live = true;
    state.intro = 3;
    dolly.position.set(0, 12, 2.2);
    yaw = Math.PI;
    pitch = -0.35;
  }
  document.body.classList.add('playing');
  $('menu').style.display = 'none';
  $('play').textContent = 'Resume';
  refreshHud();
}

function unlockAudio() {
  sfx.ensure();
  const song = $('song');
  if ($('music').checked) {
    song.volume = state.live ? 0.12 : 0.32;
    song.play().catch(() => {});
  } else song.pause();
}

function showMenu() {
  $('menu').style.display = '';
  document.body.classList.remove('playing');
}

function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  snapCool = Math.max(0, snapCool - dt);
  if (state.live && !state.won) {
    if (state.intro > 0) {
      state.intro -= dt;
      const u = Math.max(0, state.intro / 3);
      dolly.position.y = u * u * 14;
      yaw = Math.PI + u * 6;
      pitch = -0.45 * u;
      if (state.intro <= 0) {
        dolly.position.y = 0;
        yaw = Math.PI;
        pitch = 0;
        caption('The house was already awake.');
      }
    } else {
      pollXR(dt);
      movePlayer(dt);
      const room = roomAt(dolly.position.z).id;
      if (room !== state.room) {
        state.room = room;
        applyRoom(room);
        refreshHud();
        if (room === 'grin') caption('Hold the light on the grin.');
      }
      const item = currentItem();
      $('prompt').textContent = state.room === 'grin' && !state.keys.grin
        ? $('prompt').textContent
        : (item ? 'E, tap, or trigger: use' : '');
      if (state.kick > 0) {
        pitch += state.kick;
        state.kick *= 0.8;
        if (state.kick < 0.01) state.kick = 0;
      }
    }
    state.fear = Math.max(0.12, state.fear - dt * 0.15);
    if (state.room === 'queen' && state.guards && state.guards.some((g) => g.chase)) state.fear = Math.max(state.fear, 0.75);
    if (sfx.ctx) {
      const beatEvery = 0.95 - state.fear * 0.55;
      sfx.nextBeat -= dt;
      if (sfx.nextBeat <= 0) { sfx.beat(); sfx.nextBeat = beatEvery; }
      if (moving && state.intro <= 0) {
        sfx.nextStep -= dt;
        if (sfx.nextStep <= 0) { sfx.step(); sfx.nextStep = 0.46 / speedMul(); }
      }
      if (sfx.whisperGain) {
        const target = state.room === 'grin' ? 0.04 : 0.012;
        sfx.whisperGain.gain.value += (target - sfx.whisperGain.gain.value) * 0.05;
      }
    }
    if (!renderer.xr.isPresenting) {
      dolly.rotation.y = yaw;
      camera.rotation.x = pitch;
      camera.position.y = 1.55;
      dolly.scale.setScalar(state.scale);
    } else {
      dolly.rotation.y = yaw;
      dolly.scale.setScalar(state.scale);
      hudPlane.visible = true;
    }
    flash.intensity = state.lightOn ? 90 : 0;
    for (const L of lights) {
      if (L.flicker && L.light.visible) {
        const dip = Math.random() < 0.06 ? 0.15 : 1;
        L.light.intensity = L.base * dip * (0.75 + 0.25 * Math.sin(t * 23 + L.light.position.z));
      }
    }
  }
  for (const fn of tickers) fn(dt, t);
  if (renderer.xr.isPresenting) updateAim();
  else { arc.visible = false; reticle.visible = false; hudPlane.visible = false; }
  if (captionTimer > 0) {
    captionTimer -= dt;
    if (captionTimer <= 0) $('caption').textContent = '';
  }
  const song = $('song');
  if (song && state.live) song.volume = $('music').checked ? 0.1 : 0;
  renderer.render(scene, camera);
}

function movePlayer(dt) {
  if (state.intro > 0) { moving = false; return; }
  let mx = (keysDown.KeyD || keysDown.ArrowRight ? 1 : 0) - (keysDown.KeyA || keysDown.ArrowLeft ? 1 : 0);
  let mz = (keysDown.KeyS || keysDown.ArrowDown ? 1 : 0) - (keysDown.KeyW || keysDown.ArrowUp ? 1 : 0);
  mx += joy.x;
  mz += joy.y;
  mx += vrMX;
  mz += vrMZ;
  camera.getWorldDirection(v1);
  v1.y = 0;
  if (v1.lengthSq() < 0.0001) v1.set(0, 0, -1);
  v1.normalize();
  v2.set(v1.z, 0, -v1.x);
  v3.set(0, 0, 0).addScaledVector(v1, -mz).addScaledVector(v2, mx);
  if (v3.lengthSq() > 1) v3.normalize();
  moving = v3.lengthSq() > 0.01;
  const sp = 2.35 * speedMul() * dt;
  const r = radius();
  let nx = dolly.position.x + v3.x * sp;
  let nz = dolly.position.z + v3.z * sp;
  if (dolly.position.z < 72 && nz >= 71.7 && (state.scale < 0.85 || state.scale > 1.25)) {
    nag('You do not fit the door. One sip back sets your size.');
    nz = Math.min(nz, 71.55);
  }
  const bumped = doorBlocks(nx, nz, r);
  if (bumped) nag('This door stays shut until you find the key in this room.');
  if (!blocked(nx, dolly.position.z, r)) dolly.position.x = nx;
  if (!blocked(dolly.position.x, nz, r)) dolly.position.z = nz;
  dolly.position.y = 0;
}

function boot() {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    $('status').textContent = 'This browser could not start 3D graphics.';
    return;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  $('view').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120c09);
  scene.fog = new THREE.FogExp2(0x120c09, 0.048);
  camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.06, 80);
  camera.position.set(0, 1.55, 0);
  camera.rotation.order = 'YXZ';
  dolly = new THREE.Group();
  dolly.add(camera);
  scene.add(dolly);
  amb = new THREE.AmbientLight(0x4a342c, 0.34);
  hemi = new THREE.HemisphereLight(0xfff0dd, 0x1a1014, 0.42);
  scene.add(amb, hemi);
  flash = new THREE.SpotLight(0xfff1d4, 90, 20, 0.58, 0.45, 1.2);
  flash.position.set(0.02, -0.05, 0);
  flash.target.position.set(0, -0.12, -1);
  camera.add(flash);
  camera.add(flash.target);
  const hudMat = new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthTest: false });
  const hudPlaneMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.22), hudMat);
  hudPlaneMesh.position.set(0, -0.38, -1);
  hudPlaneMesh.renderOrder = 20;
  camera.add(hudPlaneMesh);
  hudPlane = hudPlaneMesh;

  buildWorld();
  setupVR();
  applyRoom('hall');
  dolly.position.set(0, 0, 3);
  clock = new THREE.Clock();
  renderer.setAnimationLoop(loop);
  $('status').textContent = 'The house is ready.';
  refreshHud();
  bindUI();
  const preview = new URLSearchParams(location.search).get('preview');
  if (preview === 'hall') {
    state.live = true;
    state.intro = 0;
    dolly.position.set(0, 0, 6);
    yaw = Math.PI;
    pitch = -0.04;
    document.body.classList.add('playing');
    $('menu').style.display = 'none';
    unlockAudio();
  }
  window.__alice = {
    ready: true,
    state, scene, camera, dolly, renderer, ROOMS, doors, items,
    selfCheck() {
      const errors = [];
      if (ROOMS.length !== 7) errors.push('rooms');
      if (items.length < 10) errors.push('items ' + items.length);
      if (doors.length !== 6) errors.push('doors ' + doors.length);
      if (!renderer.getContext()) errors.push('gl');
      return { ok: errors.length === 0, errors, items: items.length, children: scene.children.length, doors: doors.length };
    },
    giveKey, setPlayerScale, win,
    setPose(x, z, y, p) {
      dolly.position.set(x, 0, z);
      yaw = y;
      if (p != null) pitch = p;
    }
  };
}

let hudPlane;
function bindUI() {
  $('play').addEventListener('click', startGame);
  $('enter-vr').addEventListener('click', () => { enterVR().catch((err) => caption(err && err.message ? err.message : 'VR did not start.')); });
  $('restart').addEventListener('click', () => location.reload());
  $('win-again').addEventListener('click', () => location.reload());
  $('win-menu').addEventListener('click', () => { $('win').classList.remove('show'); showMenu(); });
  $('btn-menu').addEventListener('click', showMenu);
  $('btn-light').addEventListener('click', () => { state.lightOn = !state.lightOn; refreshHud(); });
  $('btn-calm').addEventListener('click', () => {
    state.calm = !state.calm;
    $('calm').checked = state.calm;
    refreshHud();
  });
  $('calm').addEventListener('change', () => { state.calm = $('calm').checked; refreshHud(); });
  $('music').addEventListener('change', unlockAudio);
  if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

  addEventListener('keydown', (e) => {
    keysDown[e.code] = true;
    if (!state.live || state.won) return;
    if (e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); interactFrom(camera); }
    if (e.code === 'KeyF') { state.lightOn = !state.lightOn; refreshHud(); }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => { keysDown[e.code] = false; });

  const canvas = renderer.domElement;
  canvas.addEventListener('click', () => {
    if (state.live && !renderer.xr.isPresenting && !matchMedia('(pointer: coarse)').matches) {
      canvas.requestPointerLock();
    }
  });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    yaw -= e.movementX * 0.0022;
    pitch -= e.movementY * 0.0022;
    pitch = Math.max(-1.2, Math.min(1.2, pitch));
  });

  const joyEl = $('joy');
  const knob = $('knob');
  function setJoy(e) {
    const r = joyEl.getBoundingClientRect();
    let x = (e.clientX - r.left - 59) / 46;
    let y = (e.clientY - r.top - 59) / 46;
    const len = Math.hypot(x, y) || 1;
    if (len > 1) { x /= len; y /= len; }
    joy.x = x; joy.y = y;
    knob.style.left = 39 + x * 36 + 'px';
    knob.style.top = 39 + y * 36 + 'px';
  }
  joyEl.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); setJoy(e); });
  joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) setJoy(e); });
  joyEl.addEventListener('pointerup', () => {
    joy.id = null; joy.x = 0; joy.y = 0;
    knob.style.left = '39px'; knob.style.top = '39px';
  });

  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas) return;
    if (e.pointerType === 'touch' && e.clientX < innerWidth * 0.42) return;
    down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    lookPtr = down;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!lookPtr || e.pointerId !== lookPtr.id || document.pointerLockElement === canvas) return;
    const dx = e.clientX - lookPtr.x, dy = e.clientY - lookPtr.y;
    lookPtr.x = e.clientX; lookPtr.y = e.clientY;
    yaw -= dx * 0.005;
    pitch -= dy * 0.005;
    pitch = Math.max(-1.2, Math.min(1.2, pitch));
  });
  addEventListener('pointerup', (e) => {
    if (!down || e.pointerId !== down.id) return;
    const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 280 && dist < 18;
    if (quick && state.live && e.clientX > innerWidth * 0.42) interactFrom(camera);
    if (lookPtr && e.pointerId === lookPtr.id) lookPtr = null;
    down = null;
  });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
}

window.addEventListener('error', (e) => {
  const s = $('status');
  if (s && !window.__alice) s.textContent = 'The house stalled. ' + (e.message || '');
});

boot();
