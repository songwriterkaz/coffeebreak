/* Wall delete: device notes leave localStorage, shared notes call DELETE, only the author, wall owner, or a server-marked post can be removed. */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

const html = readFileSync(join(root, 'apps/vocal-social-stream/index.html'), 'utf8');
const streamJs = readFileSync(join(root, 'apps/vocal-social-stream/stream.js'), 'utf8');
ok(html.includes('Pay by PayID (Teachers Mutual Bank): <b>darkokaz@gmx.com</b>'), 'PayID wording stays');
ok(html.includes('https://www.tesla.com') && html.includes('https://www.starlink.com'), 'Tesla and Starlink footer stays');
ok(html.includes('<b>Disclaimer:</b> Provided as is for personal and entertainment use.'), 'disclaimer stays');
ok(!/paypal|gumroad|headspace/i.test(html + streamJs), 'stream page has no PayPal, Gumroad or Headspace');
ok(streamJs.includes("confirm('Delete this post?')"), 'walls delete asks for a simple confirm');
ok(streamJs.includes("textContent = 'Delete'"), 'walls delete button label');
ok(streamJs.includes("drawPosts(document.getElementById('wall'), j.posts || [], j.shared, true)"), 'delete controls are on the walls view');
ok(!/getElementById\('news'\)[^;\n]*true/.test(streamJs), 'the newsfeed does not gain a delete control');
const uiStrings = streamJs.slice(streamJs.indexOf('function drawPosts')).match(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g) || [];
ok(uiStrings.every(s => !s.includes('!')), 'no exclamation in post card UI text');

function boot(fetchImpl) {
  const store = {};
  const localStorage = {
    getItem(k) { return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); },
    removeItem(k) { delete store[k]; }
  };
  const sandbox = { console, localStorage, fetch: fetchImpl, setTimeout, clearTimeout };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(join(here, 'walls.js'), 'utf8'), sandbox);
  const api = sandbox.CBWalls || sandbox.globalThis.CBWalls;
  return { walls: api.create({ api: 'https://example.test', channel: 'vocal', storageKey: 'cb-walls-vocal-v1' }), store, sandbox };
}

function jsonRes(status, body) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body)
  });
}

const offline = boot(() => Promise.reject(new Error('offline')));
if (typeof offline.walls.remove !== 'function' || typeof offline.walls.canRemove !== 'function') {
  ok(false, 'walls client exposes remove and canRemove');
  console.log(fails + ' FAILED');
  process.exit(1);
}
ok(true, 'walls client exposes remove and canRemove');

const device = await offline.walls.publish('Hello from this browser', 'You');
ok(device && device.device && device.text === 'Hello from this browser', 'offline publish stays on the device');
ok(offline.walls.canRemove(device) === true, 'the author can delete a device post');
ok(offline.walls.canRemove({ id: 'd-other', device: true, author: { id: 'other', handle: 'them' }, wall: { id: 'other', handle: 'them' } }) === false, 'someone else device note is not deletable');
const boxBefore = JSON.parse(offline.store['cb-walls-vocal-v1']);
ok(boxBefore.posts.some(p => p.id === device.id), 'device post is in localStorage');
const removed = await offline.walls.remove(device.id);
ok(removed && removed.ok, 'device delete resolves');
const boxAfter = JSON.parse(offline.store['cb-walls-vocal-v1']);
ok(!boxAfter.posts.some(p => p.id === device.id), 'device delete removes the post from localStorage');
const feed = await offline.walls.feed();
ok(!(feed.posts || []).some(p => p.id === device.id), 'deleted device post leaves the wall feed');

const mine = { id: 'w-mine', text: 'Mine', device: false, author: { id: 'user-me', handle: 'you' }, wall: { id: 'user-me', handle: 'you' } };
const other = { id: 'w-other', text: 'Theirs', device: false, author: { id: 'user-them', handle: 'them' }, wall: { id: 'user-them', handle: 'them' } };
const onMine = { id: 'w-on-mine', text: 'On my wall', device: false, author: { id: 'user-them', handle: 'them' }, wall: { id: 'user-me', handle: 'you' } };
const marked = { id: 'w-admin', text: 'Admin can', device: false, canDelete: true, author: { id: 'user-them', handle: 'them' }, wall: { id: 'user-them', handle: 'them' } };

offline.store['cb-vocal-social-v2'] = JSON.stringify({ token: 't'.repeat(24), profile: { id: 'user-me', handle: 'you', name: 'You' } });
const signedIn = boot(() => Promise.reject(new Error('offline')));
signedIn.store['cb-vocal-social-v2'] = offline.store['cb-vocal-social-v2'];
ok(signedIn.walls.canRemove(mine) === true, 'author can delete their shared post');
ok(signedIn.walls.canRemove(other) === false, 'a stranger cannot delete someone else shared post');
ok(signedIn.walls.canRemove(onMine) === true, 'the wall owner can delete a post on their wall');
ok(signedIn.walls.canRemove(marked) === true, 'a server-marked owner or admin post can be deleted');
const anon = boot(() => Promise.reject(new Error('offline')));
ok(anon.walls.canRemove(mine) === false, 'signed-out viewer cannot delete a shared post');

const calls = [];
const online = boot((url, options) => {
  calls.push({ url: String(url), options: options || {} });
  const path = String(url).replace('https://example.test', '');
  if (path === '/api/walls/capabilities') return jsonRes(200, { walls: true, shared: true });
  if (options && options.method === 'DELETE') return jsonRes(200, { ok: true });
  return jsonRes(404, { error: 'Not found.' });
});
online.store['cb-vocal-social-v2'] = JSON.stringify({ token: 't'.repeat(24), profile: { id: 'user-me', handle: 'you', name: 'You' } });
online.store['cb-walls-vocal-v1'] = JSON.stringify({ posts: [{ id: 'w-mine', device: false, text: 'cached', author: { id: 'user-me' } }] });
const gone = await online.walls.remove('w-mine');
ok(gone && gone.ok, 'shared delete resolves');
const del = calls.find(c => c.options.method === 'DELETE');
ok(!!del && del.url.endsWith('/api/walls/w-mine'), 'shared delete calls the walls API');
ok(del && del.options.headers && del.options.headers.Authorization === 'Bearer ' + 't'.repeat(24), 'shared delete sends the author token');
ok(!JSON.parse(online.store['cb-walls-vocal-v1']).posts.some(p => p.id === 'w-mine'), 'shared delete also clears a cached copy from localStorage');

const denied = [];
const blocked = boot((url, options) => {
  denied.push({ url: String(url), options: options || {} });
  const path = String(url).replace('https://example.test', '');
  if (path === '/api/walls/capabilities') return jsonRes(200, { walls: true });
  if (options && options.method === 'DELETE') return jsonRes(403, { error: 'You can only delete your own posts.' });
  return jsonRes(404, { error: 'Not found.' });
});
let rejected = null;
try { await blocked.walls.remove('w-other'); } catch (err) { rejected = err; }
ok(rejected && rejected.message === 'You can only delete your own posts.', 'server refusal is surfaced: ' + (rejected && rejected.message));
ok(!/!/.test(rejected ? rejected.message : ''), 'delete error text has no exclamation');

const guestCalls = [];
const guest = boot((url, options) => {
  guestCalls.push({ url: String(url), options: options || {} });
  const path = String(url).replace('https://example.test', '');
  if (path === '/api/walls/capabilities') return jsonRes(200, { walls: true, shared: true });
  if (path === '/api/profiles') return jsonRes(401, { error: 'Make a profile first.' });
  if (options && options.method === 'POST') return jsonRes(401, { error: 'Make a profile first.' });
  return jsonRes(404, { error: 'Not found.' });
});
const guestPost = await guest.walls.publish('Hello with no profile', 'You');
ok(guestPost && guestPost.device && guestPost.text === 'Hello with no profile', 'a visitor with no profile still gets a saved post');
ok(JSON.parse(guest.store['cb-walls-vocal-v1']).posts.some(p => p.id === guestPost.id), 'guest post is stored on this device');
ok(!guest.store['cb-vocal-social-v2'], 'guest post does not invent a profile token');

const edited = await offline.walls.publish('Edit me', 'You');
const changed = await offline.walls.edit(edited.id, 'Edited line');
ok(changed && changed.ok && changed.device, 'device edit stays on the device');
ok(JSON.parse(offline.store['cb-walls-vocal-v1']).posts.some(p => p.id === edited.id && p.text === 'Edited line'), 'device edit updates localStorage');

const patchCalls = [];
const patcher = boot((url, options) => {
  patchCalls.push({ url: String(url), options: options || {} });
  const path = String(url).replace('https://example.test', '');
  if (path === '/api/walls/capabilities') return jsonRes(200, { walls: true, shared: true });
  if (options && options.method === 'PATCH') return jsonRes(200, { ok: true, post: { id: 'w-mine', text: 'Updated on the server', device: false } });
  return jsonRes(404, { error: 'Not found.' });
});
patcher.store['cb-vocal-social-v2'] = JSON.stringify({ token: 't'.repeat(24), profile: { id: 'user-me', handle: 'you', name: 'You' } });
patcher.store['cb-walls-vocal-v1'] = JSON.stringify({ posts: [{ id: 'w-mine', device: false, text: 'cached', author: { id: 'user-me', handle: 'you' }, wall: { id: 'user-me', handle: 'you' } }] });
const patched = await patcher.walls.edit('w-mine', 'Updated on the server');
ok(patched && patched.ok, 'shared edit resolves');
const patch = patchCalls.find(c => c.options.method === 'PATCH');
ok(!!patch && patch.url.endsWith('/api/walls/w-mine'), 'shared edit calls the walls API');
ok(patch && patch.options.headers && patch.options.headers.Authorization === 'Bearer ' + 't'.repeat(24), 'shared edit sends the owner token');
ok(JSON.parse(patcher.store['cb-walls-vocal-v1']).posts.some(p => p.id === 'w-mine' && p.text === 'Updated on the server'), 'shared edit also updates localStorage');

ok(html.includes('<title>Coffeebreak</title>'), 'page title is Coffeebreak');
ok(html.includes('<strong>Coffeebreak</strong>'), 'wordmark is Coffeebreak');
ok(!/tiktok|reels/i.test(html + streamJs), 'no other short-video platform names');
ok(streamJs.includes('Saved on this device'), 'saved-on-device note');
ok(streamJs.includes('UCNuPovMUFJDrl9fhztDgy4w'), 'live channel id from the repo');
ok(streamJs.includes('indexedDB.open'), 'pictures and video use IndexedDB');

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
