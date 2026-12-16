import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SPACES = [
  { name: 'GO', blurb: 'Start. Collect a kiss.', kind: 'go', tint: '#e2b340' },
  { name: 'Kiss Avenue', blurb: 'Collect 1 heart.', kind: 'heart', n: 1, tint: '#ff8fb8' },
  { name: 'Tea Party Lane', blurb: 'Sing a song.', kind: 'song', tint: '#7dae78' },
  { name: 'Cheshire Cat', blurb: 'Go back 2 spaces.', kind: 'back', tint: '#8d74c4' },
  { name: 'Grateful Street', blurb: 'Collect 2 hearts.', kind: 'heart', n: 2, tint: '#e08a4f' },
  { name: 'Biscuit Boulevard', blurb: 'Eat a biscuit and take a break.', kind: 'skip', tint: '#c4a574' },
  { name: 'Detective Kaz Square', blurb: 'You are being careful. Collect 1 heart.', kind: 'heart', n: 1, tint: '#5d7eaa' },
  { name: 'Honky-Tonk Highway', blurb: 'Vocals from scratch. Collect 3 hearts.', kind: 'honky', n: 3, tint: '#d4564e' },
  { name: 'Mad Hatter Tax', blurb: 'Pay 1 heart.', kind: 'tax', tint: '#a34b86' },
  { name: 'Sleepy Lane', blurb: 'Night, birthday boy. Rest here.', kind: 'rest', tint: '#5c6494' },
  { name: 'Birthday Palace', blurb: 'The finish.', kind: 'finish', tint: '#d4af37' }
];

const NAMES = ['Kaz', 'Bret', 'Nell', 'Jo'];
const COLOURS = [0xff4f9a, 0x2a2208, 0x2f7d6d, 0xc47b3a];
const SPOTS = [
  [-0.72, 0.42], [-0.24, 0.42], [0.24, 0.42], [0.72, 0.42],
  [0.86, 0.08], [0.86, -0.28],
  [0.72, -0.48], [0.24, -0.48], [-0.24, -0.48], [-0.72, -0.48],
  [-0.86, 0.02]
];

const $ = (id) => document.getElementById(id);
const view = $('view');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.xr.enabled = true;
renderer.setClearColor(0xf6e4f0, 1);
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 40);
camera.position.set(0, 1.55, 2.15);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.85, -0.15);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 0.8;
controls.maxDistance = 4;

scene.add(new THREE.HemisphereLight(0xfff0f6, 0xc9a27a, 1.15));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(1.5, 3, 2);
scene.add(sun);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(5, 40),
  new THREE.MeshStandardMaterial({ color: 0xf8d5e6, roughness: 1 })
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

const board = new THREE.Group();
board.position.set(0, 0.78, -0.35);
scene.add(board);

const wood = new THREE.MeshStandardMaterial({ color: 0xe7c4a4, roughness: 0.8 });
const top = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 1.45), wood);
board.add(top);
[[-0.9, -0.55], [0.9, -0.55], [-0.9, 0.55], [0.9, 0.55]].forEach(([x, z]) => {
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), wood);
  leg.position.set(x, -0.43, z);
  board.add(leg);
});

const cloth = new THREE.Mesh(
  new THREE.BoxGeometry(1.95, 0.02, 1.22),
  new THREE.MeshStandardMaterial({ color: 0xfff6ea, roughness: 0.9 })
);
cloth.position.y = 0.05;
board.add(cloth);

function canvasTex(draw, w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { canvas: c, ctx: c.getContext('2d'), tex };
}

function pipTex(n) {
  return canvasTex((g, w, h) => {
    g.fillStyle = '#fffaf6';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f3c2d4';
    g.lineWidth = 8;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#4a1030';
    const map = {
      1: [[64, 64]],
      2: [[40, 40], [88, 88]],
      3: [[40, 40], [64, 64], [88, 88]],
      4: [[40, 40], [88, 40], [40, 88], [88, 88]],
      5: [[40, 40], [88, 40], [64, 64], [40, 88], [88, 88]],
      6: [[40, 34], [88, 34], [40, 64], [88, 64], [40, 94], [88, 94]]
    };
    map[n].forEach(([x, y]) => {
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fill();
    });
  }, 128, 128).tex;
}

const faceOrder = [3, 4, 1, 6, 2, 5];
const dieMats = faceOrder.map((n) => new THREE.MeshStandardMaterial({ map: pipTex(n), roughness: 0.45 }));
const die = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), dieMats);
die.position.set(0, 0.16, 0);
board.add(die);
const FACE_UP = {
  1: new THREE.Euler(0, 0, 0),
  6: new THREE.Euler(Math.PI, 0, 0),
  2: new THREE.Euler(-Math.PI / 2, 0, 0),
  5: new THREE.Euler(Math.PI / 2, 0, 0),
  3: new THREE.Euler(0, 0, -Math.PI / 2),
  4: new THREE.Euler(0, 0, Math.PI / 2)
};

function labelMat(title, sub, tint) {
  const pack = canvasTex((g, w, h) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = tint;
    g.fillRect(0, 0, 18, h);
    g.fillStyle = '#4a1030';
    g.font = 'bold 42px sans-serif';
    wrap(g, title, 36, 70, 250, 48);
    g.font = '28px sans-serif';
    g.fillStyle = '#7a3a58';
    wrap(g, sub, 36, 150, 250, 34);
  }, 512, 256);
  return new THREE.MeshStandardMaterial({ map: pack.tex, roughness: 0.85 });
}

function wrap(g, text, x, y, max, line) {
  const words = text.split(' ');
  let row = '';
  words.forEach((word) => {
    const next = row ? row + ' ' + word : word;
    if (g.measureText(next).width > max && row) {
      g.fillText(row, x, y);
      y += line;
      row = word;
    } else row = next;
  });
  if (row) g.fillText(row, x, y);
}

const tiles = SPOTS.map((xy, i) => {
  const s = SPACES[i];
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.28), labelMat(s.name, s.blurb, s.tint));
  mesh.position.set(xy[0], 0.08, xy[1]);
  board.add(mesh);
  if (s.kind === 'heart' || s.kind === 'honky') {
    const count = s.n >= 3 ? 1 : s.n;
    for (let h = 0; h < count; h++) {
      const piece = s.n >= 3 ? hotel() : house();
      piece.position.set(xy[0] + 0.12, 0.12, xy[1] - 0.08 + h * 0.07);
      board.add(piece);
    }
  }
  return mesh;
});

function house() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.045), new THREE.MeshStandardMaterial({ color: 0xfff1c9 }));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.03, 4), new THREE.MeshStandardMaterial({ color: 0xd6336c }));
  roof.position.y = 0.032;
  roof.rotation.y = Math.PI / 4;
  g.add(body, roof);
  return g;
}

function hotel() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.05), new THREE.MeshStandardMaterial({ color: 0xffe08a }));
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.06), new THREE.MeshStandardMaterial({ color: 0xd6336c }));
  roof.position.y = 0.045;
  g.add(body, roof);
  return g;
}

const cardPack = canvasTex((g, w, h) => {
  g.fillStyle = '#fff7fb';
  g.fillRect(0, 0, w, h);
}, 512, 320);
const card = new THREE.Mesh(
  new THREE.PlaneGeometry(0.52, 0.32),
  new THREE.MeshStandardMaterial({ map: cardPack.tex, roughness: 0.7 })
);
card.position.set(0.55, 0.28, 0.05);
card.rotation.y = -0.5;
board.add(card);

const pursePack = canvasTex(() => {}, 512, 512);
const purse = new THREE.Mesh(
  new THREE.PlaneGeometry(0.42, 0.42),
  new THREE.MeshStandardMaterial({ map: pursePack.tex, roughness: 0.7 })
);
purse.position.set(-0.55, 0.3, 0.02);
purse.rotation.y = 0.55;
board.add(purse);

const logoTex = new THREE.TextureLoader().load('../../cb-logo.png');
logoTex.colorSpace = THREE.SRGBColorSpace;
const logo = new THREE.Mesh(
  new THREE.PlaneGeometry(0.28, 0.2),
  new THREE.MeshStandardMaterial({ map: logoTex, roughness: 0.8 })
);
logo.position.set(0, 0.22, -0.48);
board.add(logo);

const pickables = [];
function makeButton(text, x, z, action) {
  const pack = canvasTex((g, w, h) => {
    g.fillStyle = '#d6336c';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = 'bold 54px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2);
  }, 256, 128);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.06, 0.12),
    new THREE.MeshStandardMaterial({ map: pack.tex, roughness: 0.5 })
  );
  mesh.position.set(x, 0.1, z);
  mesh.userData.onPick = action;
  board.add(mesh);
  pickables.push(mesh);
  return mesh;
}

const rollBtn = makeButton('Roll', -0.46, 0.56, () => onRoll());
const takeBtn = makeButton('Take', -0.14, 0.56, () => onTake());
makeButton('2', 0.18, 0.56, () => reset(2));
makeButton('3', 0.48, 0.56, () => reset(3));
makeButton('4', 0.78, 0.56, () => reset(4));
die.userData.onPick = () => onRoll();
pickables.push(die);

let players = [];
let count = 2;
let turn = 0;
let busy = false;
let over = false;
let gen = 0;
let pending = null;
let lines = [];
const tweens = [];
let dieJob = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

function word(n) { return n === 1 ? '1 heart' : n + ' hearts'; }
function log(text) {
  lines.unshift(text);
  if (lines.length > 30) lines.pop();
  const list = $('log');
  list.replaceChildren();
  lines.forEach((line) => {
    const li = document.createElement('li');
    li.textContent = line;
    list.appendChild(li);
  });
}

function showCard(text) {
  const g = cardPack.ctx;
  const w = cardPack.canvas.width;
  const h = cardPack.canvas.height;
  g.fillStyle = '#fff7fb';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d6336c';
  g.lineWidth = 10;
  g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = '#4a1030';
  g.font = '32px sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  wrap(g, text, 28, 70, w - 56, 40);
  cardPack.tex.needsUpdate = true;
}

function drawPurse() {
  const g = pursePack.ctx;
  const w = pursePack.canvas.width;
  const h = pursePack.canvas.height;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#d6336c';
  g.font = 'bold 40px sans-serif';
  g.fillText('Hearts', 24, 56);
  g.font = '32px sans-serif';
  g.fillStyle = '#4a1030';
  players.forEach((p, i) => {
    const mark = i === turn && !over ? '>' : ' ';
    g.fillText(mark + ' ' + p.name + '  ' + p.hearts + ' / 5   kisses ' + p.kisses, 24, 120 + i * 70);
  });
  pursePack.tex.needsUpdate = true;
}

function tokenMesh(i) {
  const colour = new THREE.MeshStandardMaterial({ color: COLOURS[i], roughness: 0.45 });
  const group = new THREE.Group();
  if (i === 0) {
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), colour);
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.05, 8), colour);
    const earR = earL.clone();
    earL.position.set(-0.02, 0.05, 0);
    earR.position.set(0.02, 0.05, 0);
    group.add(head, earL, earR);
  } else if (i === 1) {
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.05, 12), colour);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 16), new THREE.MeshStandardMaterial({ color: 0xf6e27a }));
    crown.position.y = 0.03;
    group.add(crown, brim);
  } else if (i === 2) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.05, 16), colour);
    group.add(cup);
  } else {
    const biscuit = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.018, 16), colour);
    group.add(biscuit);
  }
  board.add(group);
  return group;
}

function spot(space, player) {
  const tile = tiles[space].position;
  return new THREE.Vector3(tile.x + (player - 1.5) * 0.05, 0.16, tile.z);
}

function refresh() {
  const p = players[turn];
  let status = 'The birthday has begun.';
  if (!over) {
    status = p.skip ? p.name + ' is on a biscuit break.' : p.name + ' to roll.';
  }
  $('status').textContent = status;
  $('roll').disabled = busy || over;
  $('roll').textContent = busy ? 'Rolling' : (p && p.skip && !over ? 'Biscuit break' : 'Roll');
  $('take').disabled = !pending;
  ['p2', 'p3', 'p4'].forEach((id, i) => {
    $(id).setAttribute('aria-pressed', count === i + 2 ? 'true' : 'false');
  });
  drawPurse();
}

function reset(n) {
  gen += 1;
  if (pending) {
    const fn = pending;
    pending = null;
    fn();
  }
  tweens.splice(0).forEach((tw) => tw.resolve());
  dieJob = null;
  players.forEach((p) => board.remove(p.mesh));
  count = n;
  turn = 0;
  busy = false;
  over = false;
  players = [];
  lines = [];
  for (let i = 0; i < n; i++) {
    const mesh = tokenMesh(i);
    mesh.position.copy(spot(0, i));
    players.push({ name: NAMES[i], pos: 0, hearts: 0, kisses: 1, skip: false, mesh });
  }
  log(players.map((p) => p.name).join(', ') + ' start on GO and each collect a kiss. First to Birthday Palace with 5 hearts wins.');
  showCard('Property card. Roll, then take the gift on the square. Houses mark 1 or 2 hearts. The hotel marks 3 hearts.');
  refresh();
}

function advance() { turn = (turn + 1) % players.length; }

function moveTo(mesh, to, ms) {
  return new Promise((resolve) => {
    tweens.push({ mesh, from: mesh.position.clone(), to, t0: performance.now(), ms, resolve });
  });
}

async function hop(p, pos, stamp) {
  if (stamp !== gen) return;
  await moveTo(p.mesh, spot(pos, players.indexOf(p)), 260);
  if (stamp !== gen) return;
  p.pos = pos;
  if (pos === 0) {
    p.kisses += 1;
    log(p.name + ' collects a kiss on the cheek at GO.');
    drawPurse();
  }
}

function waitTake() {
  const stamp = gen;
  return new Promise((resolve) => {
    pending = () => {
      pending = null;
      if (stamp === gen) resolve();
    };
    refresh();
  });
}

function onTake() { if (pending) pending(); }

async function land(p, stamp) {
  if (stamp !== gen) return;
  const s = SPACES[p.pos];
  if (s.kind !== 'song' && s.kind !== 'honky') {
    showCard(p.name + ' lands on ' + s.name + '. ' + s.blurb);
    await waitTake();
    if (stamp !== gen) return;
  }
  if (s.kind === 'heart') {
    p.hearts += s.n;
    log(p.name + ' collects ' + word(s.n) + ' on ' + s.name + '.');
  } else if (s.kind === 'song') {
    tune([[523, 0.22], [659, 0.22], [784, 0.28], [659, 0.22], [523, 0.36]]);
    showCard('Tea Party Lane. Sing a short song for the table. A happy birthday line is perfect.');
    await waitTake();
    if (stamp !== gen) return;
    log(p.name + ' sings a little song on Tea Party Lane.');
  } else if (s.kind === 'honky') {
    tune([[392, 0.16], [494, 0.16], [587, 0.16], [784, 0.28], [587, 0.16], [494, 0.24]]);
    showCard('Honky-Tonk Highway. Sing a line from scratch, in any words you like.');
    await waitTake();
    if (stamp !== gen) return;
    p.hearts += s.n;
    log(p.name + ' sings from scratch on Honky-Tonk Highway and collects ' + word(s.n) + '.');
  } else if (s.kind === 'back') {
    log(p.name + ' meets the Cheshire Cat and goes back 2 spaces.');
    await hop(p, (p.pos + 11 - 2) % 11, stamp);
    await land(p, stamp);
  } else if (s.kind === 'skip') {
    p.skip = true;
    log(p.name + ' eats a biscuit on Biscuit Boulevard and will sit out the next turn.');
  } else if (s.kind === 'tax') {
    if (p.hearts > 0) {
      p.hearts -= 1;
      log(p.name + ' pays 1 heart for Mad Hatter Tax.');
    } else log(p.name + ' has no heart for Mad Hatter Tax, so the Hatter lets it pass.');
  } else if (s.kind === 'rest') {
    log(p.name + ' rests on Sleepy Lane. Night, birthday boy.');
  }
  drawPurse();
}

function celebrate(p) {
  over = true;
  const text = p.name + ' reaches Birthday Palace with ' + p.hearts + ' hearts. Bret lifts his top hat. Happy birthday, Bret.';
  showCard(text);
  log(p.name + ' wins the birthday with ' + word(p.hearts) + '.');
  refresh();
}

async function travel(p, steps, stamp) {
  for (let i = 0; i < steps; i++) {
    if (stamp !== gen) return 'cancel';
    const next = (p.pos + 1) % 11;
    if (next === 10) {
      await hop(p, 10, stamp);
      if (stamp !== gen) return 'cancel';
      if (p.hearts >= 5) {
        celebrate(p);
        return 'win';
      }
      log(p.name + ' reaches Birthday Palace with ' + p.hearts + ' hearts, so the path loops on from GO.');
      if (i === steps - 1) {
        await hop(p, 0, stamp);
        await land(p, stamp);
        return 'ok';
      }
      continue;
    }
    await hop(p, next, stamp);
  }
  await land(p, stamp);
  return 'ok';
}

function rollNumber() { return 1 + Math.floor(Math.random() * 6); }

function spin(n) {
  return new Promise((resolve) => {
    dieJob = { n, t0: performance.now(), ms: 700, resolve };
  });
}

let audio;
function tune(notes) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    if (!audio) audio = new AC();
    if (audio.state === 'suspended') audio.resume();
    let t = audio.currentTime + 0.04;
    notes.forEach((note) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = 'triangle';
      o.frequency.value = note[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + note[1]);
      o.connect(g);
      g.connect(audio.destination);
      o.start(t);
      o.stop(t + note[1] + 0.02);
      t += note[1];
    });
  } catch (e) { /* sound is optional */ }
}

async function onRoll() {
  if (busy || over || pending) return;
  const stamp = gen;
  const p = players[turn];
  if (p.skip) {
    p.skip = false;
    log(p.name + ' sits out this turn with a biscuit.');
    advance();
    refresh();
    return;
  }
  busy = true;
  refresh();
  const n = rollNumber();
  await spin(n);
  if (stamp !== gen) return;
  log(p.name + ' rolls a ' + n + '.');
  const result = await travel(p, n, stamp);
  if (stamp !== gen) return;
  busy = false;
  if (result !== 'win') advance();
  refresh();
}

function tick(now) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i];
    const t = Math.min(1, (now - tw.t0) / tw.ms);
    tw.mesh.position.lerpVectors(tw.from, tw.to, t);
    tw.mesh.position.y = tw.to.y + Math.sin(t * Math.PI) * 0.04;
    if (t >= 1) {
      tweens.splice(i, 1);
      tw.mesh.position.copy(tw.to);
      tw.resolve();
    }
  }
  if (dieJob) {
    const t = Math.min(1, (now - dieJob.t0) / dieJob.ms);
    die.rotation.x += 0.35;
    die.rotation.z += 0.27;
    if (t >= 1) {
      const face = FACE_UP[dieJob.n];
      die.rotation.set(face.x, face.y, face.z);
      const done = dieJob.resolve;
      dieJob = null;
      done();
    }
  }
}

function resize() {
  const w = view.clientWidth || 640;
  const h = view.clientHeight || 480;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

function pickAt(x, y) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((x - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((y - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickables, false);
  if (hits[0] && hits[0].object.userData.onPick) hits[0].object.userData.onPick();
}

let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || renderer.xr.isPresenting) return;
  const dx = e.clientX - down.x;
  const dy = e.clientY - down.y;
  down = null;
  if (dx * dx + dy * dy < 36) pickAt(e.clientX, e.clientY);
});

function onXRSelect(event) {
  raycaster.setFromXRController(event.target);
  const hits = raycaster.intersectObjects(pickables, false);
  if (hits[0] && hits[0].object.userData.onPick) hits[0].object.userData.onPick();
}

for (let i = 0; i < 2; i++) {
  const hand = renderer.xr.getController(i);
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xff4f9a }));
  line.scale.z = 2.2;
  hand.add(line);
  hand.addEventListener('select', onXRSelect);
  scene.add(hand);
}

$('roll').onclick = () => onRoll();
$('take').onclick = () => onTake();
$('p2').onclick = () => reset(2);
$('p3').onclick = () => reset(3);
$('p4').onclick = () => reset(4);
$('vr').onclick = async () => {
  if (!navigator.xr) {
    $('status').textContent = 'This browser has no VR session. You can still play on the screen.';
    return;
  }
  try {
    renderer.xr.setReferenceSpaceType('local-floor');
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor']
    });
    await renderer.xr.setSession(session);
  } catch (e) {
    $('status').textContent = 'VR did not start. You can still drag the view and tap Roll.';
  }
};

window.addEventListener('resize', resize);
resize();
reset(2);
renderer.setAnimationLoop((now) => {
  tick(now);
  if (!renderer.xr.isPresenting) controls.update();
  renderer.render(scene, camera);
});
