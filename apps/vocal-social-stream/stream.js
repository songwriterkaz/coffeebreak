/* Coffeebreak. Songs come from the Vocal Social API. Walls use the shared walls client. Pictures and video stay on this device. */
(function () {
  'use strict';
  var API = 'https://cb-vocal-social.coffeebreaks.workers.dev';
  var APP = 'https://songwriterkaz.github.io/coffeebreak/apps/vocal-social-stream/';
  var YT_CHANNEL = 'UCNuPovMUFJDrl9fhztDgy4w';
  var MEDIA_DB = 'cb-vss-media';
  var MEDIA_KEY = 'cb-vss-media-v1';
  var MAX_IMAGE = 8 * 1024 * 1024;
  var MAX_VIDEO = 50 * 1024 * 1024;
  var CHAT_PREFIX = 'Live chat: ';
  var walls = window.CBWalls.create({ api: API, channel: 'vocal', storageKey: 'cb-walls-vocal-v1' });
  var audio = new Audio();
  var blobUrls = {};
  var liveStream = null;
  var recorder = null;
  var chunks = [];
  var selectedId = '';

  function view() {
    var h = (location.hash || '#stream').slice(1).split('?')[0];
    if (h === 'walls' || h === 'vocals' || h === 'profile' || h === 'live') return h;
    return 'stream';
  }
  function app() { return document.getElementById('app'); }
  function plain(err, fallback) {
    return String((err && err.message) || fallback || 'That could not be saved.').replace(/!/g, '');
  }

  function paintNav() {
    document.querySelectorAll('nav a[data-v]').forEach(function (a) { a.style.outline = a.getAttribute('data-v') === view() ? '2px solid #fff' : ''; });
  }

  function loadIndex() {
    try {
      var raw = JSON.parse(localStorage.getItem(MEDIA_KEY) || 'null');
      if (raw && Array.isArray(raw.items)) return raw;
    } catch (e) {}
    return { items: [] };
  }
  function saveIndex(box) {
    try { localStorage.setItem(MEDIA_KEY, JSON.stringify(box)); } catch (e) {}
  }
  function openMediaDb() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('This browser cannot save pictures and video on the device.')); return; }
      var req = indexedDB.open(MEDIA_DB, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('Could not open saved media on this device.')); };
    });
  }
  function idbDo(mode, fn) {
    return openMediaDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('files', mode);
        var result = fn(tx.objectStore('files'));
        tx.oncomplete = function () { resolve(result); };
        tx.onerror = function () { reject(tx.error || new Error('Could not save that file on this device.')); };
      });
    });
  }
  function idbPut(id, blob) {
    return idbDo('readwrite', function (store) { store.put(blob, id); });
  }
  function idbGet(id) {
    return openMediaDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('files', 'readonly');
        var req = tx.objectStore('files').get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }
  function idbDel(id) {
    return idbDo('readwrite', function (store) { store.delete(id); });
  }
  function kindOf(file) {
    var t = String(file && file.type || '').toLowerCase();
    if (t.indexOf('image/') === 0) return 'image';
    if (t.indexOf('video/') === 0) return 'video';
    var n = String(file && file.name || '').toLowerCase();
    if (/\.(png|jpe?g|gif|webp|bmp|heic|heif)$/.test(n)) return 'image';
    if (/\.(mp4|webm|mov|m4v|ogg)$/.test(n)) return 'video';
    return '';
  }
  function addMedia(file, caption) {
    var kind = kindOf(file);
    if (!kind) return Promise.reject(new Error('Choose a picture or a video.'));
    var limit = kind === 'image' ? MAX_IMAGE : MAX_VIDEO;
    if (file.size > limit) {
      return Promise.reject(new Error(kind === 'image'
        ? 'That picture is over 8 MB. Choose a smaller picture.'
        : 'That video is over 50 MB. Choose a shorter clip.'));
    }
    var id = 'm' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    var item = {
      id: id,
      kind: kind,
      name: file.name || (kind === 'image' ? 'Picture' : 'Video'),
      caption: String(caption || '').trim().slice(0, 200),
      mime: file.type || (kind === 'image' ? 'image/jpeg' : 'video/mp4'),
      size: file.size || 0,
      created: Date.now()
    };
    return idbPut(id, file).then(function () {
      var box = loadIndex();
      box.items.unshift(item);
      if (box.items.length > 80) box.items.length = 80;
      saveIndex(box);
      return item;
    }, function () {
      return Promise.reject(new Error('This device could not store that file. Free some space and try again.'));
    });
  }
  function editMedia(id, caption) {
    var box = loadIndex();
    var found = null;
    for (var i = 0; i < box.items.length; i++) {
      if (box.items[i].id === id) {
        box.items[i].caption = String(caption || '').trim().slice(0, 200);
        found = box.items[i];
      }
    }
    if (!found) return Promise.reject(new Error('That saved item is not on this device.'));
    saveIndex(box);
    return Promise.resolve(found);
  }
  function removeMedia(id) {
    var box = loadIndex();
    var next = [];
    for (var i = 0; i < box.items.length; i++) if (box.items[i].id !== id) next.push(box.items[i]);
    box.items = next;
    saveIndex(box);
    if (blobUrls[id]) { try { URL.revokeObjectURL(blobUrls[id]); } catch (e) {} delete blobUrls[id]; }
    if (selectedId === id) selectedId = '';
    return idbDel(id).catch(function () {});
  }
  function urlFor(id) {
    if (blobUrls[id]) return Promise.resolve(blobUrls[id]);
    return idbGet(id).then(function (blob) {
      if (!blob) return '';
      blobUrls[id] = URL.createObjectURL(blob);
      return blobUrls[id];
    }, function () { return ''; });
  }

  function savedNote(shared) {
    return shared
      ? 'Saved on this device. Shared posts are on while the shared server is switched on.'
      : 'Saved on this device. Shared posts appear only when the shared server is switched on.';
  }

  function mountPickers(noteId) {
    function take(input) {
      var file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      var capEl = document.getElementById('media-caption');
      var caption = capEl ? capEl.value : '';
      addMedia(file, caption).then(function () {
        if (capEl) capEl.value = '';
        var note = document.getElementById(noteId);
        if (note) note.textContent = 'Saved on this device.';
        render();
      }, function (err) {
        var note = document.getElementById(noteId);
        if (note) note.textContent = plain(err, 'That file could not be saved.');
      });
    }
    var file = document.getElementById('file-pick');
    var cam = document.getElementById('cam-pick');
    if (file) file.onchange = function () { take(file); };
    if (cam) cam.onchange = function () { take(cam); };
    var add = document.getElementById('add-file');
    var camBtn = document.getElementById('add-cam');
    if (add && file) add.onclick = function () { file.click(); };
    if (camBtn && cam) camBtn.onclick = function () { cam.click(); };
  }

  function pickerHtml() {
    return '<p class="note" id="media-note">Saved on this device. Shared posts appear only when the shared server is switched on.</p>' +
      '<input id="media-caption" maxlength="200" placeholder="Caption">' +
      '<p class="row"><button class="btn" id="add-file" type="button">Add a picture or video</button>' +
      '<button class="btn quiet" id="add-cam" type="button">Camera</button></p>' +
      '<input class="file" id="file-pick" type="file" accept="image/*,video/*" aria-label="Choose a picture or video">' +
      '<input class="file" id="cam-pick" type="file" accept="image/*,video/*" capture="environment" aria-label="Take a picture or video">';
  }

  function paintSaved(host, items, asGrid) {
    host.innerHTML = '';
    if (!items.length) {
      var empty = document.createElement('p');
      empty.textContent = 'No saved pictures or video yet.';
      host.appendChild(empty);
      return;
    }
    items.forEach(function (item) {
      var card = document.createElement(asGrid ? 'button' : 'article');
      card.className = asGrid ? 'thumb' : 'card media-card';
      card.setAttribute('data-id', item.id);
      if (asGrid) {
        card.type = 'button';
        card.setAttribute('aria-label', 'View ' + (item.caption || item.name || 'saved item'));
        if (item.id === selectedId) card.className += ' on';
      }
      var frame = document.createElement(item.kind === 'video' ? 'video' : 'img');
      if (item.kind === 'video') {
        frame.muted = true;
        frame.playsInline = true;
        frame.setAttribute('playsinline', '');
        if (!asGrid) frame.controls = true;
        frame.preload = 'metadata';
      } else {
        frame.alt = item.caption || 'Saved picture';
      }
      card.appendChild(frame);
      var cap = document.createElement(asGrid ? 'span' : 'p');
      cap.className = 'caption';
      cap.textContent = item.caption || (item.kind === 'video' ? 'Video' : 'Picture');
      card.appendChild(cap);
      if (!asGrid) {
        var tag = document.createElement('p');
        tag.className = 'tag';
        tag.textContent = 'Saved on this device';
        card.appendChild(tag);
        var row = document.createElement('p');
        row.className = 'row';
        var edit = document.createElement('button');
        edit.className = 'btn quiet';
        edit.type = 'button';
        edit.textContent = 'Edit';
        edit.onclick = function () { openMediaEdit(card, item); };
        var del = document.createElement('button');
        del.className = 'btn quiet';
        del.type = 'button';
        del.textContent = 'Delete';
        del.onclick = function () {
          if (!confirm('Delete this saved item?')) return;
          del.disabled = true;
          removeMedia(item.id).then(function () { render(); });
        };
        row.appendChild(edit);
        row.appendChild(del);
        card.appendChild(row);
      } else {
        card.onclick = function () { selectedId = item.id; render(); };
      }
      urlFor(item.id).then(function (url) { if (url && frame.isConnected) frame.src = url; });
      host.appendChild(card);
    });
  }

  function openMediaEdit(card, item) {
    var old = card.querySelector('form.media-edit');
    if (old) old.remove();
    var form = document.createElement('form');
    form.className = 'media-edit';
    var input = document.createElement('input');
    input.maxLength = 200;
    input.value = item.caption || '';
    var save = document.createElement('button');
    save.className = 'btn';
    save.type = 'submit';
    save.textContent = 'Save';
    form.appendChild(input);
    form.appendChild(save);
    form.onsubmit = function (ev) {
      ev.preventDefault();
      editMedia(item.id, input.value).then(function () { render(); }, function (err) {
        var note = document.getElementById('media-note');
        if (note) note.textContent = plain(err);
      });
    };
    card.appendChild(form);
    input.focus();
  }

  function stopPreview() {
    if (recorder && recorder.state === 'recording') {
      try { recorder.stop(); } catch (e) {}
    }
    recorder = null;
    if (liveStream) {
      liveStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e2) {} });
      liveStream = null;
    }
  }

  function render() {
    if (view() !== 'live') stopPreview();
    paintNav();
    if (view() === 'walls') return renderWalls();
    if (view() === 'vocals') return renderVocals();
    if (view() === 'profile') return renderProfile();
    if (view() === 'live') return renderLive();
    return renderStream();
  }

  function renderStream() {
    app().innerHTML = '<section class="card"><h2>Newsfeed</h2>' + pickerHtml() +
      '<div id="saved-feed"></div>' +
      '<textarea id="wall-text" maxlength="500" placeholder="Write on your wall. It also shows in this newsfeed."></textarea>' +
      '<p><button class="btn" id="post" type="button">Post</button></p><p id="news-note"></p><div id="news"></div></section>' +
      '<section id="songs"><h2 style="color:#e8c872">Songs</h2><p>The same Vocal Social songs, in stream cards.</p></section>';
    mountPickers('media-note');
    paintSaved(document.getElementById('saved-feed'), loadIndex().items, false);
    document.getElementById('post').onclick = function () {
      var text = document.getElementById('wall-text').value.trim();
      var note = document.getElementById('news-note');
      if (!text) { if (note) note.textContent = 'Write something first.'; return; }
      walls.publish(text, 'You').then(function (p) {
        var box = document.getElementById('wall-text');
        if (box) box.value = '';
        loadNews();
        var liveNote = document.getElementById('news-note');
        if (liveNote && p && p.device) liveNote.textContent = 'Posted. Saved on this device.';
      }, function (err) {
        if (note) note.textContent = plain(err, 'That post could not be saved.');
      });
    };
    loadNews();
    fetch(API + '/api/feed?mode=latest').then(function (r) { return r.json(); }).then(function (j) {
      var host = document.getElementById('songs');
      if (!host) return;
      (j.posts || []).forEach(function (p) { host.appendChild(songCard(p)); });
      if (!(j.posts || []).length) host.appendChild(Object.assign(document.createElement('p'), { textContent: 'No songs in the shared feed yet.' }));
    }, function () {
      var host = document.getElementById('songs');
      if (host) host.appendChild(Object.assign(document.createElement('p'), { textContent: 'The song feed could not be loaded.' }));
    });
  }

  function songCard(p) {
    var card = document.createElement('article');
    card.className = 'card';
    var who = p.author ? (p.author.name + ' @' + p.author.handle) : 'Coffeebreak';
    card.innerHTML = '<div class="row"><button class="play" type="button" aria-label="Play">▶</button><div><h3></h3><p></p></div></div><audio controls preload="none"></audio>';
    card.querySelector('h3').textContent = p.title || 'Song';
    card.querySelector('p').textContent = who + (p.genre ? ' · ' + p.genre : '');
    var player = card.querySelector('audio');
    player.src = p.audio || (API + '/api/audio/' + p.id);
    card.querySelector('.play').onclick = function () {
      if (audio.src !== player.src) audio.src = player.src;
      if (audio.paused) audio.play(); else audio.pause();
    };
    return card;
  }

  function drawPosts(host, posts, shared, withDelete) {
    host.innerHTML = '';
    posts = (posts || []).filter(function (p) { return String(p && p.text || '').indexOf(CHAT_PREFIX) !== 0; });
    var note = document.getElementById('news-note');
    if (note && !note.textContent) note.textContent = shared ? 'Shared newsfeed for Vocal Social walls.' : savedNote(false);
    if (note && note.id === 'news-note' && shared) {
      /* keep a fresh shared line when the feed reloads, unless a post just set Posted */
    }
    if (note && shared && note.textContent.indexOf('Posted.') !== 0) note.textContent = 'Shared newsfeed for Vocal Social walls. ' + savedNote(true);
    if (note && !shared && note.textContent.indexOf('Posted.') !== 0) note.textContent = savedNote(false);
    if (!posts.length) { var empty = document.createElement('p'); empty.textContent = 'No wall posts yet.'; host.appendChild(empty); }
    posts.forEach(function (p) {
      var card = document.createElement('article');
      card.className = 'card';
      var who = (p.author && (p.author.name || p.author.handle)) || 'Someone';
      var wall = p.wall && p.wall.handle ? ' · @' + p.wall.handle : '';
      card.innerHTML = '<h3></h3><p class="body"></p><p class="row"></p><div class="comments"></div><form class="row"><input maxlength="280" placeholder="Comment"><button class="btn quiet" type="submit">Comment</button></form>';
      card.querySelector('h3').textContent = who + wall;
      card.querySelector('.body').textContent = p.text || '';
      if (p.device) { var tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = 'On this device for now'; card.querySelector('.row').appendChild(tag); }
      var list = card.querySelector('.comments');
      walls.commentsFor(p.id).then(function (cs) {
        (cs || []).forEach(function (c) {
          var line = document.createElement('p');
          line.textContent = ((c.author && (c.author.name || c.author.handle)) || 'Someone') + ': ' + (c.text || '');
          list.appendChild(line);
        });
      });
      card.querySelector('form').onsubmit = function (ev) {
        ev.preventDefault();
        var input = card.querySelector('input');
        walls.comment(p.id, input.value, 'You').then(function () {
          input.value = '';
          if (document.getElementById('news')) loadNews();
          else if (document.getElementById('open')) document.getElementById('open').click();
        }, function (err) {
          var msg = card.querySelector('.delete-msg');
          if (!msg) {
            msg = document.createElement('span');
            msg.className = 'tag delete-msg';
            card.querySelector('.row').appendChild(msg);
          }
          msg.textContent = plain(err, 'That comment could not be saved.');
        });
      };
      if ((withDelete || walls.canRemove(p)) && walls.canRemove(p)) {
        var edit = document.createElement('button');
        edit.className = 'btn quiet';
        edit.type = 'button';
        edit.textContent = 'Edit';
        edit.onclick = function () {
          var form = document.createElement('form');
          form.className = 'media-edit';
          var area = document.createElement('textarea');
          area.maxLength = 500;
          area.value = p.text || '';
          var save = document.createElement('button');
          save.className = 'btn';
          save.type = 'submit';
          save.textContent = 'Save';
          form.appendChild(area);
          form.appendChild(save);
          form.onsubmit = function (ev) {
            ev.preventDefault();
            save.disabled = true;
            walls.edit(p.id, area.value).then(function () {
              if (document.getElementById('news')) loadNews();
              else if (document.getElementById('open')) document.getElementById('open').click();
            }, function (err) {
              save.disabled = false;
              var msg = card.querySelector('.delete-msg');
              if (!msg) {
                msg = document.createElement('span');
                msg.className = 'tag delete-msg';
                card.querySelector('.row').appendChild(msg);
              }
              msg.textContent = plain(err, 'Could not save that edit.');
            });
          };
          card.appendChild(form);
          area.focus();
        };
        var del = document.createElement('button');
        del.className = 'btn quiet';
        del.type = 'button';
        del.textContent = 'Delete';
        del.onclick = function () {
          if (!confirm('Delete this post?')) return;
          del.disabled = true;
          walls.remove(p.id).then(function () {
            var opener = document.getElementById('open');
            if (opener && host && host.id === 'wall') opener.click();
            else card.remove();
          }, function (err) {
            del.disabled = false;
            var msg = card.querySelector('.delete-msg');
            if (!msg) {
              msg = document.createElement('span');
              msg.className = 'tag delete-msg';
              card.querySelector('.row').appendChild(msg);
            }
            msg.textContent = plain(err, 'Could not delete that post.');
          });
        };
        card.querySelector('.row').appendChild(edit);
        card.querySelector('.row').appendChild(del);
      }
      host.appendChild(card);
    });
  }

  function loadNews() {
    walls.feed().then(function (j) {
      var host = document.getElementById('news');
      if (!host) return;
      var posted = '';
      var note = document.getElementById('news-note');
      if (note && note.textContent.indexOf('Posted.') === 0) posted = note.textContent;
      drawPosts(host, j.posts || [], j.shared);
      if (posted && document.getElementById('news-note')) document.getElementById('news-note').textContent = posted;
      var mediaNote = document.getElementById('media-note');
      if (mediaNote) mediaNote.textContent = savedNote(j.shared);
      var feed = document.getElementById('saved-feed');
      if (feed) paintSaved(feed, loadIndex().items, false);
    });
  }

  function renderWalls() {
    app().innerHTML = '<section class="card"><h2>Walls</h2><p>Open a handle to see that person\'s wall. Posts here are the same notes as the stream newsfeed.</p><input id="who" placeholder="handle"><p><button class="btn" id="open" type="button">Open wall</button></p><div id="wall"></div></section>';
    document.getElementById('open').onclick = function () {
      var handle = document.getElementById('who').value.trim() || 'you';
      walls.wall(handle).then(function (j) { drawPosts(document.getElementById('wall'), j.posts || [], j.shared, true); });
    };
  }

  function renderProfile() {
    var items = loadIndex().items;
    app().innerHTML = '<section class="card"><h2>Profile</h2>' + pickerHtml() +
      '<div id="viewer"></div><div id="saved-grid" class="thumbs"></div></section>';
    mountPickers('media-note');
    var grid = document.getElementById('saved-grid');
    paintSaved(grid, items, true);
    var chosen = null;
    for (var i = 0; i < items.length; i++) if (items[i].id === selectedId) chosen = items[i];
    var viewer = document.getElementById('viewer');
    if (!chosen) {
      var hint = document.createElement('p');
      hint.textContent = items.length ? 'Choose a saved item to view or delete it.' : 'Saved pictures and video show here after you add them.';
      viewer.appendChild(hint);
      return;
    }
    var card = document.createElement('article');
    card.className = 'card media-card';
    card.setAttribute('data-id', chosen.id);
    var frame = document.createElement(chosen.kind === 'video' ? 'video' : 'img');
    if (chosen.kind === 'video') { frame.controls = true; frame.playsInline = true; frame.setAttribute('playsinline', ''); }
    else frame.alt = chosen.caption || 'Saved picture';
    var cap = document.createElement('p');
    cap.className = 'caption';
    cap.textContent = chosen.caption || (chosen.kind === 'video' ? 'Video' : 'Picture');
    var tag = document.createElement('p');
    tag.className = 'tag';
    tag.textContent = 'Saved on this device';
    var row = document.createElement('p');
    row.className = 'row';
    var edit = document.createElement('button');
    edit.className = 'btn quiet';
    edit.type = 'button';
    edit.textContent = 'Edit';
    edit.onclick = function () { openMediaEdit(card, chosen); };
    var del = document.createElement('button');
    del.className = 'btn quiet';
    del.type = 'button';
    del.textContent = 'Delete';
    del.onclick = function () {
      if (!confirm('Delete this saved item?')) return;
      removeMedia(chosen.id).then(function () { render(); });
    };
    row.appendChild(edit);
    row.appendChild(del);
    card.appendChild(frame);
    card.appendChild(cap);
    card.appendChild(tag);
    card.appendChild(row);
    viewer.appendChild(card);
    urlFor(chosen.id).then(function (url) { if (url) frame.src = url; });
  }

  function renderLive() {
    app().innerHTML = '<section class="card"><h2>Watch live</h2>' +
      '<p>Karen\'s channel, when a live show is on.</p>' +
      '<div class="live-frame"><iframe id="watch-live" title="Coffeebreak live" src="https://www.youtube.com/embed/live_stream?channel=' + YT_CHANNEL + '" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>' +
      '<p><a class="btn" href="https://www.youtube.com/@coffeebreakTVSERIES/live" target="_blank" rel="noopener">Open the channel live page</a></p>' +
      '</section>' +
      '<section class="card"><h2>Go live preview</h2>' +
      '<p id="live-note">Going live to other viewers happens on YouTube. This preview stays on this device.</p>' +
      '<video id="live-preview" class="preview" autoplay muted playsinline></video>' +
      '<p class="row"><button class="btn" id="open-cam" type="button">Open camera preview</button>' +
      '<button class="btn quiet" id="record" type="button">Record</button></p>' +
      '<p id="record-note"></p></section>' +
      '<section class="card"><h2>Live chat</h2><p id="chat-note"></p>' +
      '<div id="chat-log"></div>' +
      '<form class="row" id="chat-form"><input id="chat-text" maxlength="280" placeholder="Say something"><button class="btn" type="submit">Send</button></form></section>';
    var preview = document.getElementById('live-preview');
    var note = document.getElementById('live-note');
    document.getElementById('open-cam').onclick = function () {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        note.textContent = 'This browser cannot open the camera. You can still watch the channel live. Going live to other viewers happens on YouTube.';
        return;
      }
      navigator.mediaDevices.getUserMedia({ audio: true, video: { facingMode: 'user' } }).then(function (stream) {
        stopPreview();
        liveStream = stream;
        preview.srcObject = stream;
        preview.muted = true;
        var play = preview.play();
        if (play && play.catch) play.catch(function () {});
        note.textContent = 'Going live to other viewers happens on YouTube. This preview stays on this device.';
      }, function () {
        note.textContent = 'The camera or microphone could not be opened. You can still watch the channel live. Going live to other viewers happens on YouTube.';
      });
    };
    document.getElementById('record').onclick = function () { toggleRecord(); };
    document.getElementById('chat-form').onsubmit = function (ev) {
      ev.preventDefault();
      var input = document.getElementById('chat-text');
      var text = input.value.trim();
      if (!text) return;
      input.value = '';
      walls.publish(CHAT_PREFIX + text, 'You').then(function () { loadChat(); }, function (err) {
        document.getElementById('chat-note').textContent = plain(err, 'That line could not be saved.');
      });
    };
    loadChat();
  }

  function toggleRecord() {
    var note = document.getElementById('record-note');
    var btn = document.getElementById('record');
    if (!liveStream) {
      if (note) note.textContent = 'Open the camera preview first. The recording stays on this device.';
      return;
    }
    if (!window.MediaRecorder) {
      if (note) note.textContent = 'This browser cannot record the preview.';
      return;
    }
    if (recorder && recorder.state === 'recording') {
      try { recorder.stop(); } catch (e) {}
      return;
    }
    chunks = [];
    var mime = '';
    if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported('video/webm')) mime = 'video/webm';
    else if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported('video/mp4')) mime = 'video/mp4';
    try { recorder = mime ? new MediaRecorder(liveStream, { mimeType: mime }) : new MediaRecorder(liveStream); }
    catch (err) {
      if (note) note.textContent = 'This browser cannot record the preview.';
      return;
    }
    recorder.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
    recorder.onstop = function () {
      var type = (recorder && recorder.mimeType) || mime || 'video/webm';
      var blob = new Blob(chunks, { type: type });
      blob.name = 'live-preview.' + (type.indexOf('mp4') >= 0 ? 'mp4' : 'webm');
      recorder = null;
      if (btn) btn.textContent = 'Record';
      addMedia(blob, 'Live preview').then(function () {
        var line = document.getElementById('record-note');
        if (line) line.textContent = 'Saved on this device.';
      }, function (err) {
        var line = document.getElementById('record-note');
        if (line) line.textContent = plain(err, 'That clip could not be saved.');
      });
    };
    recorder.start();
    if (btn) btn.textContent = 'Stop recording';
    if (note) note.textContent = 'Recording on this device. This is not sent to other people.';
  }

  function loadChat() {
    var log = document.getElementById('chat-log');
    var note = document.getElementById('chat-note');
    if (!log) return;
    walls.feed().then(function (j) {
      if (note) {
        note.textContent = j.shared
          ? 'Shared wall chat is on. Messages are wall posts. Your camera is not sent to other people.'
          : 'Saved on this device. This chat stays on this device until the shared server is switched on. Your camera is not sent to other people.';
      }
      log.innerHTML = '';
      var lines = (j.posts || []).filter(function (p) { return String(p.text || '').indexOf(CHAT_PREFIX) === 0; });
      if (!lines.length) {
        var empty = document.createElement('p');
        empty.textContent = 'No chat lines yet.';
        log.appendChild(empty);
        return;
      }
      lines.forEach(function (p) {
        var row = document.createElement('p');
        var who = (p.author && (p.author.name || p.author.handle)) || 'You';
        row.textContent = who + ': ' + String(p.text || '').slice(CHAT_PREFIX.length);
        log.appendChild(row);
      });
    });
  }

  var page = 0;
  function renderVocals() {
    var lib = window.CBVocals;
    app().innerHTML = '<section class="card"><h2>12,000 vocals</h2><p>The same preset library as Vocal Social. Preview sings in this browser.</p><input id="q" type="search" placeholder="Search"><div id="list"></div><p class="row"><button class="btn quiet" id="prev" type="button">Previous</button><button class="btn quiet" id="next" type="button">Next</button></p><p id="vmsg"></p><div class="row"><button class="btn" id="dl" type="button">Download preview WAV</button><div id="qr" class="qr"></div></div><audio id="prev-audio" controls></audio></section>';
    if (window.QRCode) { try { new QRCode(document.getElementById('qr'), { text: APP, width: 96, height: 96 }); } catch (e) {} }
    function draw() {
      var result = lib.search(document.getElementById('q').value, {}, page);
      var list = document.getElementById('list');
      list.innerHTML = '';
      result.items.forEach(function (p) {
        var row = document.createElement('p');
        row.className = 'row';
        var b = document.createElement('button');
        b.className = 'btn quiet'; b.type = 'button'; b.textContent = 'Preview';
        b.onclick = function () { preview(p.id); };
        var name = document.createElement('span');
        name.textContent = p.name;
        row.appendChild(b); row.appendChild(name); list.appendChild(row);
      });
    }
    document.getElementById('q').oninput = function () { page = 0; draw(); };
    document.getElementById('prev').onclick = function () { page = Math.max(0, page - 1); draw(); };
    document.getElementById('next').onclick = function () { page += 1; draw(); };
    document.getElementById('dl').onclick = function () {
      var picked = lib.getSelected() || lib.presetAt(0);
      try {
        var bytes = lib.previewWav(picked);
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
        a.download = 'vocal-preview.wav';
        a.click();
      } catch (err) { document.getElementById('vmsg').textContent = err.message; }
    };
    draw();
  }
  function preview(id) {
    var lib = window.CBVocals;
    try {
      lib.setSelected(id);
      var bytes = lib.previewWav(lib.presetAt(id));
      var url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
      var player = document.getElementById('prev-audio');
      player.src = url; player.play();
      document.getElementById('vmsg').textContent = lib.presetAt(id).name;
    } catch (err) { document.getElementById('vmsg').textContent = err.message || 'Preview failed.'; }
  }

  var full = document.getElementById('full-screen');
  if (full) full.addEventListener('click', function () {
    var root = document.documentElement;
    var on = document.fullscreenElement || document.webkitFullscreenElement;
    try {
      if (on && (document.exitFullscreen || document.webkitExitFullscreen)) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else if (root.requestFullscreen || root.webkitRequestFullscreen) {
        (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
      } else {
        var n = document.getElementById('news-note') || document.getElementById('live-note');
        if (n) n.textContent = 'Full screen is not available in this browser.';
      }
    } catch (e) {
      var n2 = document.getElementById('news-note') || document.getElementById('live-note');
      if (n2) n2.textContent = 'Full screen is not available in this browser.';
    }
  });

  window.CBStreamMedia = { add: addMedia, edit: editMedia, remove: removeMedia };
  window.addEventListener('hashchange', render);
  render();
})();
