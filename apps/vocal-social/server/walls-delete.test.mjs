/* DELETE /api/walls/:id — author, wall owner, or admin/owner handle. Everyone else is refused. */
import { DatabaseSync } from 'node:sqlite';
import worker from './worker.js';

const db = new DatabaseSync(':memory:');
db.exec(`
CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  handle TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  bio TEXT DEFAULT '',
  avatar TEXT DEFAULT '',
  token_hash TEXT NOT NULL,
  ip_hash TEXT,
  created INTEGER NOT NULL,
  xp INTEGER DEFAULT 0,
  streak INTEGER DEFAULT 0,
  last_day TEXT DEFAULT '',
  frame TEXT DEFAULT ''
);
CREATE TABLE events (who TEXT NOT NULL, kind TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE wall_posts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  wall_id TEXT NOT NULL,
  channel TEXT NOT NULL,
  text TEXT NOT NULL,
  created INTEGER NOT NULL,
  comments INTEGER DEFAULT 0,
  hidden INTEGER DEFAULT 0,
  reports INTEGER DEFAULT 0
);
CREATE TABLE wall_comments (
  id TEXT PRIMARY KEY,
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  text TEXT NOT NULL,
  created INTEGER NOT NULL,
  hidden INTEGER DEFAULT 0,
  reports INTEGER DEFAULT 0
);
`);

const env = {
  DB: {
    prepare(sql) {
      return {
        bind(...args) {
          const bound = {
            first() {
              const row = db.prepare(sql).get(...args);
              return row === undefined ? null : row;
            },
            all() { return { results: db.prepare(sql).all(...args) }; },
            run() {
              const info = db.prepare(sql).run(...args);
              return { meta: { changes: info.changes } };
            }
          };
          return bound;
        }
      };
    },
    batch(stmts) { return Promise.resolve(stmts.map(s => s.run())); }
  },
  ADMIN_HANDLES: 'kazowner'
};

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

async function addUser(id, handle, token) {
  db.prepare('INSERT INTO profiles (id, handle, name, bio, avatar, token_hash, created) VALUES (?,?,?,?,?,?,?)')
    .run(id, handle, handle, '', 'a:0', await sha(token), Date.now());
  return token;
}

const authorTok = await addUser('user-author', 'singer', 'token-author-aaaaaaaa');
const ownerTok = await addUser('user-owner', 'hostwall', 'token-owner-bbbbbbbbbb');
const otherTok = await addUser('user-other', 'listener', 'token-other-cccccccccc');
const adminTok = await addUser('user-admin', 'kazowner', 'token-admin-dddddddddd');

function call(path, { method = 'GET', body, token } = {}) {
  return worker.fetch(new Request('https://walls.test' + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'CF-Connecting-IP': '203.0.113.10',
      ...(token ? { authorization: 'Bearer ' + token } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  }), env);
}

let posted = await call('/api/walls', { method: 'POST', token: authorTok, body: { text: 'On the host wall', channel: 'vocal', wall: 'hostwall' } });
let postBody = await posted.json();
ok(posted.status === 200 && postBody.post && postBody.post.id, 'author can post on a wall, status ' + posted.status + ' ' + JSON.stringify(postBody).slice(0, 180));
const id = postBody.post && postBody.post.id;
ok(postBody.post && postBody.post.canDelete === true, 'author response marks canDelete');

let asOther = await call('/api/walls/hostwall?channel=vocal', { token: otherTok });
let otherPosts = (await asOther.json()).posts || [];
ok(otherPosts.some(p => p.id === id && p.canDelete === false), 'a stranger does not get canDelete');
let asOwner = await call('/api/walls/hostwall?channel=vocal', { token: ownerTok });
ok(((await asOwner.json()).posts || []).some(p => p.id === id && p.canDelete === true), 'the wall owner gets canDelete');
let asAdmin = await call('/api/walls/hostwall?channel=vocal', { token: adminTok });
ok(((await asAdmin.json()).posts || []).some(p => p.id === id && p.canDelete === true), 'an admin handle gets canDelete');

let anon = await call('/api/walls/' + id, { method: 'DELETE' });
let anonBody = await anon.json();
ok(anon.status === 401, 'signed-out delete is refused, status ' + anon.status);

let stranger = await call('/api/walls/' + id, { method: 'DELETE', token: otherTok });
let strangerBody = await stranger.json();
ok(stranger.status === 403 && strangerBody.error === 'You can only delete your own posts.', 'another person cannot delete the post: ' + stranger.status + ' ' + (strangerBody.error || ''));
ok(!/!/.test(strangerBody.error || ''), 'refusal text has no exclamation');

let still = await call('/api/walls/hostwall?channel=vocal');
let stillBody = await still.json();
ok((stillBody.posts || []).some(p => p.id === id), 'refused delete leaves the post on the wall');

let admin = await call('/api/walls/' + id, { method: 'DELETE', token: adminTok });
ok(admin.status === 200 && (await admin.json()).ok === true, 'admin handle can delete');
let afterAdmin = await call('/api/walls/feed?channel=vocal');
ok(!(await afterAdmin.json()).posts.some(p => p.id === id), 'admin delete removes the post from the shared feed');

posted = await call('/api/walls', { method: 'POST', token: authorTok, body: { text: 'Second note', channel: 'vocal', wall: 'hostwall' } });
postBody = await posted.json();
const id2 = postBody.post.id;
let commented = await call('/api/walls/' + id2 + '/comments', { method: 'POST', token: authorTok, body: { text: 'A comment' } });
ok(commented.status === 200, 'comment saved before delete');
let byAuthor = await call('/api/walls/' + id2, { method: 'DELETE', token: authorTok });
ok(byAuthor.status === 200, 'author can delete their post');
let comments = await call('/api/walls/' + id2 + '/comments');
ok(((await comments.json()).comments || []).length === 0, 'author delete removes stored comments');
let feed = await call('/api/walls/feed?channel=vocal');
ok(!(await feed.json()).posts.some(p => p.id === id2), 'author delete removes the post from storage');

posted = await call('/api/walls', { method: 'POST', token: authorTok, body: { text: 'Third note', channel: 'vocal', wall: 'hostwall' } });
postBody = await posted.json();
const id3 = postBody.post.id;
let byOwner = await call('/api/walls/' + id3, { method: 'DELETE', token: ownerTok });
ok(byOwner.status === 200, 'wall owner can delete a post on their wall');
let ownerFeed = await call('/api/walls/hostwall?channel=vocal');
ok(!(await ownerFeed.json()).posts.some(p => p.id === id3), 'owner delete removes the post from the wall');

posted = await call('/api/walls', { method: 'POST', token: authorTok, body: { text: 'Edit me', channel: 'vocal' } });
postBody = await posted.json();
const editId = postBody.post.id;
let strangerEdit = await call('/api/walls/' + editId, { method: 'PATCH', token: otherTok, body: { text: 'Nope' } });
let strangerEditBody = await strangerEdit.json();
ok(strangerEdit.status === 403 && strangerEditBody.error === 'You can only edit your own posts.', 'another person cannot edit the post');
ok(!/!/.test(strangerEditBody.error || ''), 'edit refusal has no exclamation');
let authorEdit = await call('/api/walls/' + editId, { method: 'PATCH', token: authorTok, body: { text: 'Edited on the server' } });
let authorEditBody = await authorEdit.json();
ok(authorEdit.status === 200 && authorEditBody.ok === true && authorEditBody.post.text === 'Edited on the server', 'author edit updates the text');
let editedFeed = await call('/api/walls/feed?channel=vocal', { token: authorTok });
ok((await editedFeed.json()).posts.some(p => p.id === editId && p.text === 'Edited on the server'), 'edited text is in the shared feed');
let signedOutEdit = await call('/api/walls/' + editId, { method: 'PATCH', body: { text: 'No token' } });
ok(signedOutEdit.status === 401, 'edit without a token is refused');

let missing = await call('/api/walls/w-missing', { method: 'DELETE', token: authorTok });
let missingBody = await missing.json();
ok(missing.status === 404 && missingBody.error === 'That post is not here.', 'missing post delete is 404: ' + missing.status + ' ' + (missingBody.error || ''));

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
