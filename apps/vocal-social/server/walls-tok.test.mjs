/* The tok channel is the Coffeebreak live list: posts, comments, and wall reports. */
import { DatabaseSync } from 'node:sqlite';
import worker from './worker.js';

const db = new DatabaseSync(':memory:');
db.exec(`
CREATE TABLE profiles (
  id TEXT PRIMARY KEY, handle TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  bio TEXT DEFAULT '', avatar TEXT DEFAULT '', token_hash TEXT NOT NULL,
  ip_hash TEXT, created INTEGER NOT NULL, xp INTEGER DEFAULT 0,
  streak INTEGER DEFAULT 0, last_day TEXT DEFAULT '', frame TEXT DEFAULT ''
);
CREATE TABLE posts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, lyrics TEXT NOT NULL,
  likes INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0
);
CREATE TABLE follows (
  follower TEXT NOT NULL, followee TEXT NOT NULL, created INTEGER NOT NULL,
  PRIMARY KEY (follower, followee)
);
CREATE TABLE badges (
  user_id TEXT NOT NULL, badge TEXT NOT NULL, created INTEGER NOT NULL,
  PRIMARY KEY (user_id, badge)
);
CREATE TABLE events (who TEXT NOT NULL, kind TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE reports (
  target_type TEXT NOT NULL, target_id TEXT NOT NULL, user_id TEXT NOT NULL,
  reason TEXT, created INTEGER NOT NULL,
  PRIMARY KEY (target_type, target_id, user_id)
);
CREATE TABLE wall_posts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, wall_id TEXT NOT NULL,
  channel TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL,
  comments INTEGER DEFAULT 0, hidden INTEGER DEFAULT 0, reports INTEGER DEFAULT 0
);
CREATE TABLE wall_comments (
  id TEXT PRIMARY KEY, post_id TEXT NOT NULL, user_id TEXT NOT NULL,
  text TEXT NOT NULL, created INTEGER NOT NULL,
  hidden INTEGER DEFAULT 0, reports INTEGER DEFAULT 0
);
`);

function prepare(sql) {
  const select = /^\s*select/i.test(sql);
  return {
    bind(...args) {
      const stmt = {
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
      stmt._select = select;
      return stmt;
    }
  };
}

const env = {
  DB: {
    prepare,
    batch(stmts) {
      return Promise.all(stmts.map((s) => (s._select ? s.all() : s.run())));
    }
  }
};

let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

function call(path, { method = 'GET', body, token, ip = '203.0.113.20' } = {}) {
  return worker.fetch(new Request('https://walls.test' + path, {
    method,
    headers: {
      'content-type': 'application/json',
      'CF-Connecting-IP': ip,
      ...(token ? { authorization: 'Bearer ' + token } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  }), env);
}

const caps = await (await call('/api/walls/capabilities')).json();
ok(Array.isArray(caps.channels) && caps.channels.includes('tok'), 'capabilities include the tok channel');

const made = await call('/api/profiles', { method: 'POST', ip: '203.0.113.21', body: { name: 'Ada', handle: 'ada', bio: '', avatar: 'a:0' } });
const madeBody = await made.json();
ok(made.status === 200 && madeBody.token && madeBody.profile, 'a host can make a profile, status ' + made.status);
const hostTok = madeBody.token;

const listing = 'CBTOKLIVE1 ' + JSON.stringify({ title: 'Porch session', peerId: 'cbtokhost01', started: Date.now() });
const posted = await call('/api/walls', { method: 'POST', token: hostTok, body: { text: listing, channel: 'tok' } });
const postBody = await posted.json();
ok(posted.status === 200 && postBody.post && postBody.post.channel === 'tok', 'tok listing is stored, status ' + posted.status);
const id = postBody.post && postBody.post.id;

const tokFeed = await (await call('/api/walls/feed?channel=tok')).json();
ok((tokFeed.posts || []).some(p => p.id === id && p.text.indexOf('cbtokhost01') >= 0), 'tok feed returns the live listing');
const vocalFeed = await (await call('/api/walls/feed?channel=vocal')).json();
ok(!(vocalFeed.posts || []).some(p => p.id === id), 'the vocal feed does not show the live listing');

const unknown = await call('/api/walls/feed?channel=stage');
ok(unknown.status === 400, 'an unknown channel is refused');
const badPost = await call('/api/walls', { method: 'POST', token: hostTok, body: { text: 'no', channel: 'stage' } });
ok(badPost.status === 400, 'a post on an unknown channel is refused');

const viewer = await call('/api/profiles', { method: 'POST', ip: '203.0.113.22', body: { name: 'Bea', handle: 'bea', bio: '', avatar: 'a:0' } });
const viewerTok = (await viewer.json()).token;
const commented = await call('/api/walls/' + id + '/comments', { method: 'POST', token: viewerTok, body: { text: 'Hello from the porch' } });
const commentBody = await commented.json();
ok(commented.status === 200 && commentBody.comment && commentBody.comment.text === 'Hello from the porch', 'a viewer can comment on the tok listing');
const comments = await (await call('/api/walls/' + id + '/comments')).json();
ok((comments.comments || []).some(c => c.text === 'Hello from the porch'), 'the comment is on the shared listing');

const reported = await call('/api/report', { method: 'POST', token: viewerTok, body: { type: 'wall', id: id, reason: 'Spam or scam' } });
const reportBody = await reported.json();
ok(reported.status === 200 && reportBody.ok === true, 'a wall report is saved, status ' + reported.status);
ok(!/!/.test(reportBody.message || ''), 'report reply has no exclamation');
let afterOne = await (await call('/api/walls/feed?channel=tok')).json();
ok((afterOne.posts || []).some(p => p.id === id), 'one report leaves the listing visible');

for (const [name, handle, ip] of [['Cee', 'cee', '203.0.113.23'], ['Dee', 'dee', '203.0.113.24']]) {
  const who = await call('/api/profiles', { method: 'POST', ip, body: { name: name, handle: handle, bio: '', avatar: 'a:0' } });
  const token = (await who.json()).token;
  await call('/api/report', { method: 'POST', token, ip, body: { type: 'wall', id: id, reason: 'Spam or scam' } });
}
afterOne = await (await call('/api/walls/feed?channel=tok')).json();
ok(!(afterOne.posts || []).some(p => p.id === id), 'three wall reports hide the tok listing');

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
