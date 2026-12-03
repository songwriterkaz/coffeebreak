/* Live listings only include real wall posts, and the copy has no exclamation marks. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const liveSrc = readFileSync(join(here, 'live.js'), 'utf8');
const appSrc = readFileSync(join(here, 'app.js'), 'utf8');
const html = readFileSync(join(here, 'index.html'), 'utf8');
const manifest = readFileSync(join(here, 'manifest.json'), 'utf8');
const worker = readFileSync(join(root, 'apps/vocal-social/server/worker.js'), 'utf8');
const hub = readFileSync(join(root, 'index.html'), 'utf8');
const pages = readFileSync(join(root, 'pages/index.html'), 'utf8');

function literals(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && src[i + 1] === '*') { const end = src.indexOf('*/', i + 2); i = end < 0 ? src.length : end + 2; continue; }
    if (c === '"' || c === "'") {
      const q = c;
      let j = i + 1;
      let s = '';
      while (j < src.length && src[j] !== q && src[j] !== '\n') {
        if (src[j] === '\\') { s += src[j + 1] || ''; j += 2; continue; }
        s += src[j];
        j++;
      }
      out.push(s);
      i = j + 1;
      continue;
    }
    i++;
  }
  return out;
}
const bangs = literals(liveSrc + '\n' + appSrc + '\n' + html).filter(s => s.includes('!'));
ok(bangs.length === 0, 'no exclamation marks in app strings');
if (bangs.length) console.log(bangs.slice(0, 20).join('\n'));
ok(!/paypal|gumroad|headspace/i.test(liveSrc + appSrc + html), 'no PayPal, Gumroad or Headspace');
ok(!/Coffeebreak Tok/.test(liveSrc + appSrc + html + manifest + hub + pages), 'display name is not Coffeebreak Tok');
ok(html.includes('>Coffeebreak</h1>') && html.includes('data-go="live"'), 'header and Live tab');
ok(manifest.includes('"name": "Coffeebreak"') && manifest.includes('"short_name": "Coffeebreak"'), 'manifest name');
ok(appSrc.includes("title: 'Coffeebreak'"), 'share title');
ok(html.includes('https://www.tesla.com') && html.includes('https://www.starlink.com'), 'Tesla and Starlink stay');
ok(html.includes('AI disclosure') && appSrc.includes('AI disclosure'), 'AI disclosure stays');
ok(html.includes('Disclaimer'), 'disclaimer stays');
ok(html.includes('cb-logo.png'), 'pink logo stays');
ok(html.includes('clean-vocal.js') && liveSrc.includes('CBCleanVocal'), 'clean vocal is used for the mic');
ok(html.includes('peerjs.min.js') && html.includes('walls.js'), 'peer and walls scripts are loaded');
ok(worker.includes("'tok'") && worker.includes("b.type === 'wall'"), 'worker accepts the tok wall and wall reports');
ok(hub.includes('apps/coffeebreak-tok/">Coffeebreak (free)'), 'hub link text');
ok(pages.includes('/apps/coffeebreak-tok/","title":"Coffeebreak"'), 'pages listing title');

const sandbox = { console, Date, Math, JSON, Object, isFinite };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(liveSrc, sandbox);
const Live = sandbox.CBTokLive;
ok(!!Live && typeof Live.listingsFrom === 'function', 'listings helper loads');

const now = 1_700_000_000_000;
function post(id, extra, age) {
  return {
    id: id,
    device: !!extra.device,
    author: { name: extra.name || 'Ada' },
    text: Live.PREFIX + JSON.stringify({ title: extra.title, peerId: extra.peerId || '', started: now - (age || 0) })
  };
}

const fresh = post('w1', { title: 'Porch session', peerId: 'cbtokabc' });
const stale = post('w2', { title: 'Old', peerId: 'cbtokold' }, Live.FRESH_MS + 1000);
const nobeat = post('w3', { title: 'Kept by a beat', peerId: 'cbtokbeat' }, Live.FRESH_MS + 1000);
const nope = { id: 'x', text: 'hello', author: { name: 'Ada' } };
const nopeer = post('w4', { title: 'No link', peerId: '' });
const list = Live.listingsFrom(
  [fresh, stale, nobeat, nope, nopeer],
  now,
  { w9: 'spam' },
  { w3: [{ text: Live.BEAT, created: now - 1000 }] }
);
ok(list.length === 2, 'only fresh peer listings remain');
ok(list[0].id === 'w1' && list[1].id === 'w3', 'order is newest started first');
ok(list.every(item => !('viewers' in item) && !('viewerCount' in item)), 'listings do not invent a viewer count');
ok(list[1].title === 'Kept by a beat', 'a real heartbeat comment keeps a listing');
ok(!list.some(item => item.peerId === ''), 'a post with no peer id is not shown as a stream');

const hidden = Live.listingsFrom([fresh], now, { w1: 'Nudity or sexual content' }, {});
ok(hidden.length === 0, 'a reported id is hidden');

const bad = Live.parseListing({ id: 'z', text: Live.PREFIX + '{"title":"","started":1}' });
ok(bad === null, 'an empty title is not a stream');

function bootWalls() {
  const store = {};
  const localStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; }
  };
  const box = { console, localStorage, fetch: () => Promise.reject(new Error('offline')), setTimeout, clearTimeout };
  box.globalThis = box;
  box.window = box;
  vm.createContext(box);
  vm.runInContext(readFileSync(join(root, 'apps/vocal-social/walls.js'), 'utf8'), box);
  return box.CBWalls.create({ api: 'https://example.test', channel: 'tok', storageKey: 'cb-walls-tok-v1' });
}
const walls = bootWalls();
const saved = await walls.publish(Live.PREFIX + JSON.stringify({ title: 'Desk', peerId: 'cbtokdesk', started: now }), 'Ada');
ok(saved && saved.channel === 'tok' && saved.device === true, 'tok channel stays on this device when the server is offline');
const echoed = Live.listingsFrom([saved], now, {}, {});
ok(echoed.length === 1 && echoed[0].title === 'Desk' && echoed[0].peerId === 'cbtokdesk', 'a saved device listing can be watched by peer id');

if (fails) {
  console.log(fails + ' FAILED');
  process.exit(1);
}
console.log('all passed');
