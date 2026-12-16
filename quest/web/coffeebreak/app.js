(function () {
  'use strict';
  var CAT = window.CB_APP;
  var KEY = 'cb-app-v1';
  var BLOCK = ['fuck','fuk','fck','shit','cunt','bitch','slut','whore','dick','cock','pussy','penis','vagina','nude','nudes','naked','porn','porno','sex','sexy','boobs','tits','anal','cum','rape','nigger','nigga','faggot','fag','retard','kys','onlyfans','hookup','horny','milf','dildo','blowjob','handjob','bastard','wank','wanker','twat','prick','motherfucker'];
  var BLOCK_RE = new RegExp('(^|[^a-z])(' + BLOCK.join('|') + ')(s|es|ing|ed|er|ers|y)?($|[^a-z])', 'i');
  var REASONS = ['Nudity or sexual content', 'Bullying or harassment', 'Private details', 'Spam or scam', 'A copy of someone else\'s work', 'Something else'];
  var FILTERS = [
    ['pink', 'Soft pink'],
    ['warm', 'Warm'],
    ['dream', 'Dream'],
    ['mono', 'Mono'],
    ['hearts', 'Hearts']
  ];

  var view = 'feed';
  var index = 0;
  var posts = [];
  var audio = new Audio();
  var unlocked = false;
  var playToken = 0;
  var wheelAcc = 0;
  var lastStep = 0;
  var camStream = null;
  var recorder = null;
  var recChunks = [];
  var recTimer = null;
  var deferInstall = null;
  var live = { on: false, mode: 'both', aStream: null, vStream: null, ac: null, an: null, asrc: null, dest: null, canvas: null, g: null, vid: null, logo: null, raf: 0, rec: null, chunks: [], bytes: 0, t0: 0, tick: null, keep: true, ending: false };
  var draft = { songId: CAT.songs[0].id, len: 15, start: 0, filter: 'pink', stickers: [], caption: '', blob: null, mediaType: '', previewUrl: '' };

  audio.preload = 'auto';
  audio.setAttribute('playsinline', '');

  function loadState() {
    var base = { likes: {}, comments: {}, saved: {}, follow: false, hidden: {} };
    try {
      var raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw) Object.assign(base, raw);
    } catch (e) {}
    base.likes = base.likes || {};
    base.comments = base.comments || {};
    base.saved = base.saved || {};
    base.hidden = base.hidden || {};
    return base;
  }
  var state = loadState();
  function saveState() { localStorage.setItem(KEY, JSON.stringify(state)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function badText(s) {
    var t = ' ' + String(s || '').toLowerCase().replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/\$/g, 's') + ' ';
    return BLOCK_RE.test(t);
  }
  function songById(id) {
    for (var i = 0; i < CAT.songs.length; i++) if (CAT.songs[i].id === id) return CAT.songs[i];
    return null;
  }
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.style.display = 'none'; }, 2800);
  }
  function openDB() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open('cb-app', 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('posts', { keyPath: 'id' }); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function idbAll() {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('posts', 'readonly');
        var req = tx.objectStore('posts').getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }
  function idbPut(post) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('posts', 'readwrite');
        tx.objectStore('posts').put(post);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function officialClip(song) {
    return {
      id: song.id,
      songId: song.id,
      title: song.title,
      audio: song.audio,
      dur: song.dur,
      start: song.start || 0,
      len: song.len || Math.min(30, song.dur),
      lyrics: song.lyrics || [],
      visual: song.visual,
      author: 'Coffeebreak',
      local: false,
      caption: '',
      filter: 'pink',
      stickers: []
    };
  }
  function localClip(post) {
    var song = songById(post.songId) || CAT.songs[0];
    if (!post.previewUrl) post.previewUrl = URL.createObjectURL(post.blob);
    return {
      id: post.id,
      songId: song.id,
      title: song.title,
      audio: song.audio,
      dur: song.dur,
      start: post.start || 0,
      len: post.len || 15,
      lyrics: song.lyrics || [],
      visual: { type: post.mediaType, src: post.previewUrl, alt: 'Your clip' },
      author: 'You',
      local: true,
      caption: post.caption || '',
      filter: post.filter || 'pink',
      stickers: post.stickers || []
    };
  }
  function feed() {
    var list = posts.map(localClip).concat(CAT.songs.map(officialClip));
    return list.filter(function (clip) { return !state.hidden[clip.id]; });
  }
  function clipsFor(songId) {
    return posts.map(localClip).concat(CAT.songs.map(officialClip)).filter(function (clip) {
      return clip.songId === songId && !state.hidden[clip.id];
    });
  }
  function current() {
    var list = feed();
    if (!list.length) return null;
    if (index >= list.length) index = 0;
    if (index < 0) index = 0;
    return list[index];
  }

  function readRoute() {
    var q = new URLSearchParams(location.search);
    var clip = q.get('clip');
    var song = q.get('song');
    var v = q.get('view');
    if (clip) {
      view = 'feed';
      var list = feed();
      for (var i = 0; i < list.length; i++) if (list[i].id === clip) { index = i; return; }
      toast('That clip is not on this device.');
      return;
    }
    if (song && songById(song)) { view = 'sound'; viewSong = song; return; }
    if (v && ['feed', 'create', 'live', 'sounds', 'saved', 'profile', 'about'].indexOf(v) >= 0) view = v;
  }
  var viewSong = CAT.songs[0].id;
  function writeRoute(replace) {
    var url = new URL(location.href);
    url.searchParams.delete('clip');
    url.searchParams.delete('song');
    url.searchParams.delete('view');
    if (view === 'feed') {
      var clip = current();
      if (clip) url.searchParams.set('clip', clip.id);
    } else if (view === 'sound') url.searchParams.set('song', viewSong);
    else if (view !== 'feed') url.searchParams.set('view', view);
    var fn = replace ? 'replaceState' : 'pushState';
    history[fn]({}, '', url);
  }

  function stopCam() {
    if (recTimer) clearInterval(recTimer);
    recTimer = null;
    if (recorder && recorder.state === 'recording') {
      recorder.stop();
      return;
    }
    if (camStream) camStream.getTracks().forEach(function (t) { t.stop(); });
    camStream = null;
    recorder = null;
  }

  function setDock() {
    document.querySelectorAll('.dock button').forEach(function (btn) {
      btn.classList.toggle('on', btn.getAttribute('data-go') === (view === 'sound' || view === 'about' ? (view === 'sound' ? 'sounds' : 'profile') : view));
    });
  }

  function hearts() {
    var html = '';
    for (var i = 0; i < 14; i++) {
      html += '<i style="left:' + (i * 7 + 3) + '%;animation-delay:' + (i * 0.4) + 's;font-size:' + (16 + (i % 4) * 6) + 'px">♥</i>';
    }
    return html;
  }

  function visualHTML(clip) {
    var v = clip.visual || {};
    var filter = ' filter-' + (clip.filter || 'pink');
    if (v.type === 'video') {
      return '<video class="vis' + filter + '" id="vis" playsinline muted loop poster="' + esc(v.poster || '') + '" src="' + esc(v.src) + '"></video>';
    }
    return '<img class="still' + filter + '" id="vis" alt="' + esc(v.alt || clip.title) + '" src="' + esc(v.src) + '">';
  }
  function stickerHTML(list) {
    return (list || []).map(function (s) {
      return '<span class="sticker" style="left:' + s.x + '%;top:' + s.y + '%">' + esc(s.text) + '</span>';
    }).join('');
  }

  function paintFeed() {
    var clip = current();
    var root = document.getElementById('view');
    if (!clip) {
      root.innerHTML = '<div class="scroll"><div class="card"><h2>Nothing to play</h2><p>Every clip on this device is hidden. Open Create to make one, or clear a report from About.</p></div></div>';
      return;
    }
    var liked = !!state.likes[clip.id];
    var saved = !!state.saved[clip.id];
    root.innerHTML =
      '<section class="stage" id="stage">' +
      visualHTML(clip) +
      '<div class="shade"></div><div class="hearts">' + hearts() + '</div>' +
      stickerHTML(clip.stickers) +
      '<div class="nav-arrows"><button type="button" data-step="-1" aria-label="Previous clip">↑</button><button type="button" data-step="1" aria-label="Next clip">↓</button></div>' +
      '<div class="meta"><button type="button" class="who" data-go="profile">' + esc(clip.author) + '</button>' +
      '<h2 class="clip-title" id="clip-title">' + esc(clip.title) + '</h2>' +
      '<button type="button" class="sound" data-song="' + esc(clip.songId) + '">Song · ' + esc(clip.title) + '</button>' +
      (clip.caption ? '<p class="caption">' + esc(clip.caption) + '</p>' : '') +
      '<p class="lyric" id="lyric"></p>' +
      (clip.local ? '<p class="note">Saved on this device</p>' : '') +
      '</div>' +
      '<div class="rail">' +
      '<button type="button" data-act="like" class="' + (liked ? 'on' : '') + '" aria-pressed="' + liked + '"><small>♥</small>' + (liked ? 'Liked' : 'Like') + '</button>' +
      '<button type="button" data-act="comment"><small>✎</small>Comment</button>' +
      '<button type="button" data-act="share"><small>↗</small>Share</button>' +
      '<button type="button" data-act="save" class="' + (saved ? 'on' : '') + '"><small>★</small>' + (saved ? 'Saved' : 'Save') + '</button>' +
      '<button type="button" data-act="follow" class="' + (state.follow ? 'on' : '') + '"><small>+</small>' + (state.follow ? 'Following' : 'Follow') + '</button>' +
      '<button type="button" data-act="report">Report</button>' +
      '</div>' +
      '<button type="button" class="tap" id="tap" data-act="play"' + (unlocked ? ' hidden' : '') + '>Tap to play song</button>' +
      '</section>';
    var stage = document.getElementById('stage');
    var startY = 0;
    var pid = null;
    stage.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button, a')) return;
      pid = e.pointerId;
      startY = e.clientY;
    });
    stage.addEventListener('pointerup', function (e) {
      if (pid !== e.pointerId) return;
      var dy = e.clientY - startY;
      pid = null;
      if (Math.abs(dy) > 48) step(dy < 0 ? 1 : -1);
    });
    playCurrent();
  }

  function lyricLine(clip, time) {
    var lines = clip.lyrics || [];
    var text = '';
    for (var i = 0; i < lines.length; i++) {
      if (lines[i][0] <= time + 0.05) text = lines[i][1];
    }
    if (text && badText(text)) return '';
    return text;
  }

  function playCurrent() {
    var clip = current();
    if (!clip) return;
    var my = ++playToken;
    var vis = document.getElementById('vis');
    if (vis && vis.tagName === 'VIDEO') {
      var p = vis.play();
      if (p && p.catch) p.catch(function () {});
    }
    audio.onloadedmetadata = null;
    audio.onerror = null;
    var armed = false;
    function seekAndPlay() {
      if (my !== playToken || armed) return;
      armed = true;
      var dur = isFinite(audio.duration) ? audio.duration : clip.dur;
      var want = Math.max(0, Math.min(clip.start || 0, Math.max(0, dur - 0.4)));
      var len = Math.min(clip.len || 30, dur);
      clip._start = want;
      clip._end = Math.min(dur, want + len);
      try { audio.currentTime = want; } catch (e) {}
      setTimeout(function () {
        if (my !== playToken) return;
        if (want > 0.8 && audio.currentTime < 0.4) {
          clip._start = 0;
          clip._end = Math.min(dur, len);
        }
        if (unlocked) {
          var play = audio.play();
          if (play && play.catch) play.catch(function () { showTap(); });
        }
      }, 280);
    }
    audio.onerror = function () {
      if (my !== playToken) return;
      var lyric = document.getElementById('lyric');
      if (lyric) lyric.textContent = 'This song file did not load.';
    };
    audio.onloadedmetadata = seekAndPlay;
    audio.src = clip.audio;
    if (audio.readyState >= 1) seekAndPlay();
    audio.ontimeupdate = function () {
      if (my !== playToken) return;
      var startAt = clip._start || 0;
      var end = clip._end || (startAt + clip.len);
      if (audio.currentTime >= end - 0.08) {
        try { audio.currentTime = startAt; } catch (e) {}
      }
      var lyric = document.getElementById('lyric');
      if (lyric) lyric.textContent = lyricLine(clip, audio.currentTime);
    };
  }
  function showTap() {
    var tap = document.getElementById('tap');
    if (tap) tap.hidden = false;
    unlocked = false;
  }
  function unlock() {
    unlocked = true;
    var tap = document.getElementById('tap');
    if (tap) tap.hidden = true;
    var clip = current();
    if (!clip) return;
    if (!audio.src) playCurrent();
    var play = audio.play();
    if (play && play.catch) play.catch(function () { showTap(); });
    var vis = document.getElementById('vis');
    if (vis && vis.tagName === 'VIDEO') {
      var vp = vis.play();
      if (vp && vp.catch) vp.catch(function () {});
    }
  }

  function step(dir) {
    var now = Date.now();
    if (now - lastStep < 320) return;
    var list = feed();
    if (!list.length) return;
    lastStep = now;
    index = (index + dir + list.length) % list.length;
    paint();
    writeRoute(true);
    if (unlocked) unlock();
  }

  function footerHTML() {
    return '<section class="card legal-block"><img src="cb-logo.png" alt="Coffeebreak logo" width="72" height="72">' +
      '<p>' + esc(CAT.bio) + '</p>' +
      '<p>Karen O\'Brien keeps all rights to her products, designs, apps, name and logo. Buyers and fans may resell the physical items they bought, but may not copy them or make their own versions.</p>' +
      '<p>Coffeebreak claims no ownership of any third-party brands named. Meta, Quest, Spotify, YouTube, Tesla and Starlink are trademarks of their owners and are named only for description.</p>' +
      '<p><a href="' + CAT.gofundme + '" target="_blank" rel="noopener">Support Coffeebreak on GoFundMe</a></p>' +
      '<p class="links"><a href="' + CAT.tesla + '" target="_blank" rel="noopener">Tesla</a><a href="' + CAT.starlink + '" target="_blank" rel="noopener">Starlink</a><a href="' + CAT.youtube + '" target="_blank" rel="noopener">YouTube</a><a href="' + CAT.spotify + '" target="_blank" rel="noopener">Spotify</a><a href="' + CAT.store + '">KOB Record Store</a></p>' +
      '<button type="button" class="tip" data-act="tip">' + esc(CAT.payid) + '</button>' +
      '<p class="note">Free to use. A tip is optional and does not unlock clips, songs or features. No loot boxes.</p>' +
      '<p class="note">Likes, comments, follows, saves and clips you make stay on this device. The songs in the feed are part of the app, so every visitor can play them. A shared post server is not connected from this copy.</p>' +
      '</section>';
  }

  function paintSounds() {
    document.getElementById('view').innerHTML = '<div class="scroll"><h2>Songs</h2><p class="note">Every song is already in the library. Pick one to see its clips.</p><div class="song-list">' +
      CAT.songs.map(function (s) {
        return '<button type="button" data-song="' + esc(s.id) + '">' + esc(s.title) + '</button>';
      }).join('') + '</div>' + footerHTML() + '</div>';
  }
  function paintSound() {
    var song = songById(viewSong) || CAT.songs[0];
    var clips = clipsFor(song.id);
    document.getElementById('view').innerHTML = '<div class="scroll"><p><button type="button" class="btn ghost" data-go="sounds">All songs</button></p>' +
      '<div class="card"><h2>' + esc(song.title) + '</h2><p>Coffeebreak</p>' +
      '<div class="row"><button type="button" class="btn" id="play-song">Play the song</button><button type="button" class="btn ghost" id="stop-song">Stop</button></div>' +
      '<p class="row"><a class="btn" href="' + CAT.store + '">Buy the song</a>' +
      '<a class="btn ghost" href="' + CAT.spotify + '" target="_blank" rel="noopener">Spotify</a>' +
      '<a class="btn ghost" href="' + CAT.youtube + '" target="_blank" rel="noopener">YouTube</a></p></div>' +
      '<h2>Clips using this song</h2><div class="song-list">' +
      (clips.map(function (c) {
        return '<button type="button" data-clip="' + esc(c.id) + '">' + esc(c.local ? 'Your clip' : 'Coffeebreak clip') + ' · ' + Math.round(c.len) + 's</button>';
      }).join('') || '<p>No clips yet.</p>') +
      '</div>' + footerHTML() + '</div>';
    var playBtn = document.getElementById('play-song');
    var stopBtn = document.getElementById('stop-song');
    if (playBtn) playBtn.onclick = function () {
      unlocked = true;
      audio.src = song.audio;
      audio.onloadedmetadata = function () { audio.currentTime = 0; audio.ontimeupdate = null; };
      audio.onended = function () {};
      var p = audio.play();
      if (p && p.catch) p.catch(function () { toast('Tap Play the song again to start audio.'); });
    };
    if (stopBtn) stopBtn.onclick = function () { audio.pause(); };
  }
  function paintSaved() {
    var all = posts.map(localClip).concat(CAT.songs.map(officialClip)).filter(function (c) { return state.saved[c.id] && !state.hidden[c.id]; });
    document.getElementById('view').innerHTML = '<div class="scroll"><h2>Saved</h2>' +
      (all.length ? '<div class="song-list">' + all.map(function (c) {
        return '<button type="button" data-clip="' + esc(c.id) + '">' + esc(c.title) + (c.local ? ' · your clip' : '') + '</button>';
      }).join('') + '</div>' : '<div class="card empty">No saved clips yet. Tap Save on a clip.</div>') +
      footerHTML() + '</div>';
  }
  function paintProfile() {
    var n = CAT.songs.length;
    document.getElementById('view').innerHTML = '<div class="scroll"><div class="card" style="text-align:center"><img src="cb-logo.png" alt="Coffeebreak logo" width="96" height="96" style="width:96px;height:96px;object-fit:contain;background:#fff;border-radius:20px">' +
      '<h2>Coffeebreak</h2><p>' + esc(CAT.bio) + '</p>' +
      '<p><button type="button" class="btn" data-act="follow">' + (state.follow ? 'Following' : 'Follow') + '</button></p>' +
      '<p class="note">' + n + ' songs in the app. Following is saved on this device.</p>' +
      '<p class="links"><a href="' + CAT.youtube + '" target="_blank" rel="noopener">YouTube @coffeebreakTVSERIES</a><br>' +
      '<a href="' + CAT.spotify + '" target="_blank" rel="noopener">Spotify</a><br>' +
      '<a href="' + CAT.store + '">KOB Record Store</a><br>' +
      '<a href="' + CAT.hub + '">Coffeebreak hub</a><br>' +
      '<a href="' + CAT.gofundme + '" target="_blank" rel="noopener">Support Coffeebreak on GoFundMe</a></p>' +
      '<button type="button" class="tip" data-act="tip">' + esc(CAT.payid) + '</button></div>' +
      '<h2>Clips</h2><div class="grid">' + CAT.songs.map(function (s) {
        return '<button type="button" data-clip="' + esc(s.id) + '">' + esc(s.title) + '</button>';
      }).join('') + '</div>' +
      '<p><button type="button" class="btn ghost" data-go="about">About, rules and rights</button></p>' +
      footerHTML() + '</div>';
  }
  function paintAbout() {
    document.getElementById('view').innerHTML = '<div class="scroll"><h2>About</h2><div class="card"><p>Swipe up or down to move through clips. On a desktop, use the mouse wheel or the arrow keys. In the Meta Quest browser, point and click the arrows, or drag up and down.</p>' +
      '<p>To install, use Install in the header, or the browser menu, then Add to Home Screen or Install app.</p>' +
      '<p class="warn">No nudity. Do not post nude, sexual or private photos or video. Comments with banned words are blocked. Use Report to hide a clip on this device.</p>' +
      '<p class="note">Posts you make, and your likes, comments and saves, stay on this device. Coffeebreak looked at the Vocal Social and Park Builder workers. This browser session cannot deploy a new worker, so there is no shared post feed.</p>' +
      '<button type="button" class="btn ghost" id="clear-hidden">Show reported clips again</button></div>' +
      footerHTML() + '</div>';
    var btn = document.getElementById('clear-hidden');
    if (btn) btn.onclick = function () { state.hidden = {}; saveState(); toast('Reported clips are visible again.'); };
  }

  function paintCreate() {
    var song = songById(draft.songId) || CAT.songs[0];
    var maxStart = Math.max(0, song.dur - draft.len);
    if (draft.start > maxStart) draft.start = maxStart;
    document.getElementById('view').innerHTML = '<div class="scroll"><h2>Create</h2>' +
      '<div class="card"><p class="warn">No nudity. Do not record or upload nude, sexual or private photos or video. Only post what you are happy to keep on this device.</p>' +
      '<p class="note">Your post is saved on this device. It is not sent to a shared server.</p>' +
      '<div class="row"><button type="button" class="btn" id="cam-video">Record video</button><button type="button" class="btn ghost" id="cam-photo">Take photo</button>' +
      '<label class="btn ghost" style="display:inline-block">Upload<input id="file" type="file" accept="image/*,video/*" hidden></label>' +
      '<button type="button" class="btn ghost" id="cam-stop" hidden>Stop</button></div>' +
      '<p id="rec-status" class="note"></p>' +
      '<div class="preview filter-' + esc(draft.filter) + '" id="preview">' +
      (draft.previewUrl ? (draft.mediaType === 'video'
        ? '<video playsinline muted loop autoplay src="' + esc(draft.previewUrl) + '"></video>'
        : '<img alt="Your upload" src="' + esc(draft.previewUrl) + '">') : '<div class="shade"></div><div class="hearts">' + hearts() + '</div>') +
      draft.stickers.map(function (s, i) {
        return '<span class="sticker" data-sticker="' + i + '" style="left:' + s.x + '%;top:' + s.y + '%">' + esc(s.text) + '</span>';
      }).join('') +
      '</div>' +
      '<label>Song<select id="song">' + CAT.songs.map(function (s) {
        return '<option value="' + esc(s.id) + '"' + (s.id === song.id ? ' selected' : '') + '>' + esc(s.title) + '</option>';
      }).join('') + '</select></label>' +
      '<p class="note">Song length about ' + Math.round(song.dur) + ' seconds. Trim a section of the song.</p>' +
      '<div class="row" id="lens">' + [15, 30, 60].map(function (n) {
        var off = song.dur + 0.2 < n;
        return '<button type="button" class="btn' + (draft.len === n ? '' : ' ghost') + '" data-len="' + n + '"' + (off ? ' disabled' : '') + '>' + n + ' seconds</button>';
      }).join('') + '</div>' +
      '<label>Section starts at <span id="start-label">' + Math.round(draft.start) + '</span>s<input id="start" type="range" min="0" max="' + maxStart.toFixed(2) + '" step="0.5" value="' + draft.start + '"></label>' +
      '<label>Filter<select id="filter">' + FILTERS.map(function (f) {
        return '<option value="' + f[0] + '"' + (draft.filter === f[0] ? ' selected' : '') + '>' + f[1] + '</option>';
      }).join('') + '</select></label>' +
      '<label>Text sticker<input id="sticker-text" type="text" maxlength="40" placeholder="A short line"></label>' +
      '<button type="button" class="btn ghost" id="add-sticker">Add sticker</button>' +
      '<label>Caption<input id="caption" type="text" maxlength="80" value="' + esc(draft.caption) + '"></label>' +
      '<div class="row"><button type="button" class="btn ghost" id="preview-sound">Preview section</button><button type="button" class="btn" id="post">Post to my feed</button></div>' +
      '</div>' + footerHTML() + '</div>';
    wireCreate(song, maxStart);
  }

  function setMedia(blob, type) {
    if (draft.previewUrl) URL.revokeObjectURL(draft.previewUrl);
    draft.blob = blob;
    draft.mediaType = type;
    draft.previewUrl = URL.createObjectURL(blob);
    paint();
  }
  function wireCreate(song, maxStart) {
    var file = document.getElementById('file');
    var status = document.getElementById('rec-status');
    file.onchange = function () {
      var f = file.files && file.files[0];
      if (!f) return;
      if (f.size > 40 * 1024 * 1024) { toast('That file is over 40 MB. Try a shorter clip.'); return; }
      setMedia(f, f.type.indexOf('video') === 0 ? 'video' : 'image');
    };
    document.getElementById('cam-video').onclick = function () { startCam('video'); };
    document.getElementById('cam-photo').onclick = function () { startCam('photo'); };
    document.getElementById('cam-stop').onclick = function () { stopRecording(); };
    document.getElementById('song').onchange = function (e) {
      draft.songId = e.target.value;
      var s = songById(draft.songId);
      if (s && s.dur + 0.2 < draft.len) draft.len = s.dur >= 30 ? 30 : 15;
      draft.start = 0;
      paint();
    };
    document.getElementById('lens').onclick = function (e) {
      var btn = e.target.closest('[data-len]');
      if (!btn || btn.disabled) return;
      draft.len = +btn.getAttribute('data-len');
      paint();
    };
    var start = document.getElementById('start');
    start.oninput = function () {
      draft.start = +start.value;
      document.getElementById('start-label').textContent = String(Math.round(draft.start));
    };
    document.getElementById('filter').onchange = function (e) { draft.filter = e.target.value; paint(); };
    document.getElementById('caption').oninput = function (e) { draft.caption = e.target.value; };
    document.getElementById('add-sticker').onclick = function () {
      var text = document.getElementById('sticker-text').value.trim();
      if (!text) { toast('Type a sticker first.'); return; }
      if (badText(text)) { toast('That text is not allowed here. Keep it kind, and no nudity.'); return; }
      if (draft.stickers.length >= 6) { toast('Six stickers is the limit.'); return; }
      draft.stickers.push({ text: text.slice(0, 40), x: 50, y: 30 + draft.stickers.length * 8 });
      paint();
    };
    document.getElementById('preview').querySelectorAll('.sticker').forEach(function (el) {
      el.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        var i = +el.getAttribute('data-sticker');
        var box = el.parentNode.getBoundingClientRect();
        function move(ev) {
          var x = (ev.clientX - box.left) / box.width * 100;
          var y = (ev.clientY - box.top) / box.height * 100;
          draft.stickers[i].x = Math.max(8, Math.min(92, x));
          draft.stickers[i].y = Math.max(8, Math.min(92, y));
          el.style.left = draft.stickers[i].x + '%';
          el.style.top = draft.stickers[i].y + '%';
        }
        function up() {
          window.removeEventListener('pointermove', move);
          window.removeEventListener('pointerup', up);
        }
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });
    });
    document.getElementById('preview-sound').onclick = function () {
      unlocked = true;
      function go() {
        try { audio.currentTime = draft.start; } catch (e) {}
        audio.ontimeupdate = function () {
          if (audio.currentTime >= draft.start + draft.len) audio.pause();
        };
        var p = audio.play();
        if (p && p.catch) p.catch(function () { toast('Tap Preview section again to start audio.'); });
      }
      audio.onloadedmetadata = go;
      audio.src = song.audio;
      if (audio.readyState >= 1) go();
    };
    document.getElementById('post').onclick = function () {
      if (!draft.blob) { toast('Record or upload a photo or video first.'); return; }
      if (badText(draft.caption)) { toast('That caption is not allowed here. Keep it kind, and no nudity.'); return; }
      var post = {
        id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        songId: draft.songId,
        start: draft.start,
        len: draft.len,
        filter: draft.filter,
        stickers: draft.stickers.map(function (s) { return { text: s.text, x: s.x, y: s.y }; }),
        caption: draft.caption.trim().slice(0, 80),
        mediaType: draft.mediaType,
        blob: draft.blob,
        created: Date.now()
      };
      idbPut(post).then(function () {
        posts.unshift(post);
        draft.stickers = [];
        draft.caption = '';
        index = 0;
        view = 'feed';
        toast('Posted on this device.');
        paint();
        writeRoute(false);
      }).catch(function () { toast('Could not save the clip on this device.'); });
    };
    function startCam(mode) {
      stopCam();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        status.textContent = 'This browser has no camera. You can still upload a photo or video.';
        return;
      }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: mode === 'video' }).then(function (stream) {
        camStream = stream;
        var preview = document.getElementById('preview');
        var vid = document.createElement('video');
        vid.autoplay = true;
        vid.muted = true;
        vid.playsInline = true;
        vid.srcObject = stream;
        preview.querySelectorAll('video, img').forEach(function (n) { n.remove(); });
        preview.insertBefore(vid, preview.firstChild);
        document.getElementById('cam-stop').hidden = false;
        if (mode === 'photo') {
          status.textContent = 'Camera is on. Tap Stop to take the photo.';
          document.getElementById('cam-stop').onclick = function () {
            var canvas = document.createElement('canvas');
            canvas.width = vid.videoWidth || 720;
            canvas.height = vid.videoHeight || 1280;
            canvas.getContext('2d').drawImage(vid, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(function (blob) {
              stopCam();
              if (blob) setMedia(blob, 'image');
            }, 'image/jpeg', 0.85);
          };
          return;
        }
        recChunks = [];
        var mime = MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : '';
        recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        recorder.ondataavailable = function (e) { if (e.data && e.data.size) recChunks.push(e.data); };
        recorder.onstop = function () {
          var blob = new Blob(recChunks, { type: (recorder && recorder.mimeType) || 'video/webm' });
          recorder = null;
          if (camStream) camStream.getTracks().forEach(function (t) { t.stop(); });
          camStream = null;
          if (recTimer) clearInterval(recTimer);
          recTimer = null;
          if (blob.size) setMedia(blob, 'video');
        };
        recorder.start();
        var left = 60;
        status.textContent = 'Recording. 60 seconds left.';
        recTimer = setInterval(function () {
          left -= 1;
          if (status) status.textContent = 'Recording. ' + left + ' seconds left.';
          if (left <= 0) stopRecording();
        }, 1000);
        document.getElementById('cam-stop').onclick = function () { stopRecording(); };
      }).catch(function () {
        status.textContent = 'The camera could not start. You can still upload a photo or video.';
      });
    }
    function stopRecording() {
      if (recorder && recorder.state === 'recording') recorder.stop();
      else stopCam();
    }
  }


  // ---------- Live: audio only, video only or both ----------
  var LIVE_MODES = [
    ['audio', 'Audio only', 'Microphone on, camera off. The Coffeebreak logo and a sound visualiser show on screen.'],
    ['video', 'Video only', 'Camera on, microphone off. Nobody hears you.'],
    ['both', 'Both', 'Camera and microphone on.']
  ];
  function liveModeName(m) { for (var i = 0; i < LIVE_MODES.length; i++) if (LIVE_MODES[i][0] === m) return LIVE_MODES[i][1]; return m; }
  function liveModeButtons(cls) {
    return '<div class="modes ' + cls + '" role="radiogroup" aria-label="Live mode">' + LIVE_MODES.map(function (m) {
      var on = live.mode === m[0];
      return '<button type="button" class="mode' + (on ? ' on' : '') + '" role="radio" aria-checked="' + on + '" data-live-mode="' + m[0] + '"><b>' + m[1] + '</b>' +
        (cls === 'big' ? '<span>' + m[2] + '</span>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function liveStatus(msg) { var s = document.getElementById('live-status'); if (s) s.textContent = msg; }
  function liveCanGrab() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
  function liveGrab(wantAudio, wantVideo) {
    return navigator.mediaDevices.getUserMedia({
      audio: wantAudio ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true } : false,
      video: wantVideo ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } : false
    });
  }
  function liveAttach(stream) {
    var at = stream.getAudioTracks(), vt = stream.getVideoTracks();
    if (at.length) {
      if (live.ac.state === 'suspended') live.ac.resume();
      live.aStream = new MediaStream(at);
      live.asrc = live.ac.createMediaStreamSource(live.aStream);
      live.asrc.connect(live.an);
      live.asrc.connect(live.dest);
    }
    if (vt.length) {
      live.vStream = new MediaStream(vt);
      live.vid.srcObject = live.vStream;
      var p = live.vid.play(); if (p && p.catch) p.catch(function () {});
    }
  }
  function liveDropAudio() {
    if (live.asrc) { try { live.asrc.disconnect(); } catch (e) {} }
    live.asrc = null;
    if (live.aStream) live.aStream.getTracks().forEach(function (t) { t.stop(); });
    live.aStream = null;
  }
  function liveDropVideo() {
    if (live.vStream) live.vStream.getTracks().forEach(function (t) { t.stop(); });
    live.vStream = null;
    if (live.vid) live.vid.srcObject = null;
  }
  function liveDraw() {
    if (!live.on) return;
    var c = live.canvas, g = live.g, W = c.width, H = c.height;
    var hasV = !!live.vStream && live.vid.readyState >= 2 && live.vid.videoWidth > 0;
    var grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#ffb3d8'); grad.addColorStop(1, '#7a1848');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    if (hasV) {
      var vw = live.vid.videoWidth, vh = live.vid.videoHeight, k = Math.max(W / vw, H / vh);
      g.drawImage(live.vid, (W - vw * k) / 2, (H - vh * k) / 2, vw * k, vh * k);
    } else if (live.logo && live.logo.complete && live.logo.naturalWidth) {
      var d = Math.round(H * 0.5), x = (W - d) / 2, y = H * 0.08;
      g.save(); g.beginPath(); g.arc(W / 2, y + d / 2, d / 2, 0, Math.PI * 2); g.closePath(); g.clip();
      g.fillStyle = '#fff'; g.fillRect(x, y, d, d); g.drawImage(live.logo, x, y, d, d); g.restore();
    }
    var level = 0;
    if (live.aStream && live.an) {
      var data = new Uint8Array(live.an.frequencyBinCount);
      live.an.getByteFrequencyData(data);
      var n = 32, bw = W * 0.8 / n, base = H * (hasV ? 0.97 : 0.9), maxh = H * (hasV ? 0.18 : 0.3);
      g.fillStyle = hasV ? 'rgba(255,255,255,.85)' : '#fff';
      for (var i = 0; i < n; i++) {
        var v = data[Math.floor(i * data.length * 0.75 / n)] / 255; level += v;
        var bh = Math.max(4, v * maxh);
        g.fillRect(W * 0.1 + i * bw + bw * 0.15, base - bh, bw * 0.7, bh);
      }
    }
    live.level = level;
    live.raf = requestAnimationFrame(liveDraw);
  }
  function liveFmt(ms) { var s = Math.floor(ms / 1000), m = Math.floor(s / 60); s = s % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }
  function liveSyncUI() {
    var t = document.getElementById('live-time');
    if (t) t.textContent = 'On air ' + liveFmt(Date.now() - live.t0) + ' · ' + liveModeName(live.mode);
    document.querySelectorAll('[data-live-mode]').forEach(function (b) {
      var on = b.getAttribute('data-live-mode') === live.mode;
      b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }
  function paintLive() {
    if (live.on) {
      document.getElementById('view').innerHTML = '<div class="scroll"><h2>Live</h2><div class="card">' +
        '<div class="live-stage" id="live-stage"></div>' +
        '<p id="live-time" class="note"></p>' +
        '<p class="note">Switch any time:</p>' + liveModeButtons('small') +
        '<div class="row"><button type="button" class="btn" id="live-end">End live</button></div>' +
        '<p id="live-status" class="note" role="status"></p></div>' + footerHTML() + '</div>';
      document.getElementById('live-stage').appendChild(live.canvas);
      liveSyncUI();
      wireLiveModes(); document.getElementById('live-end').onclick = function () { liveEnd(live.keep); };
      return;
    }
    document.getElementById('view').innerHTML = '<div class="scroll"><h2>Go live</h2><div class="card">' +
      '<p class="warn">No nudity. Do not show nude, sexual or private things on camera or on the microphone.</p>' +
      '<p class="note">Pick how you want to go live. You can switch while you are live.</p>' +
      liveModeButtons('big') +
      '<label class="check"><input type="checkbox" id="live-keep"' + (live.keep ? ' checked' : '') + '> Keep a recording on this device</label>' +
      '<div class="row"><button type="button" class="btn" id="live-go">Go live</button></div>' +
      '<p id="live-status" class="note" role="status"></p>' +
      '<p class="note">Your live shows on this screen and stays on this device. It is not sent to anyone else. Your browser will ask to use the microphone and camera you pick.</p>' +
      '</div>' + footerHTML() + '</div>';
    wireLiveModes();
    document.getElementById('live-go').onclick = liveStart;
  }
  function wireLiveModes() {
    document.querySelectorAll('[data-live-mode]').forEach(function (b) {
      b.onclick = function () {
        var m = b.getAttribute('data-live-mode');
        if (live.on) liveSwitch(m); else { live.mode = m; document.querySelectorAll('[data-live-mode]').forEach(function (x) { var on = x.getAttribute('data-live-mode') === m; x.classList.toggle('on', on); x.setAttribute('aria-checked', on ? 'true' : 'false'); }); }
      };
    });
  }
  function liveStart() {
    if (live.on) return;
    if (!liveCanGrab()) { liveStatus('This browser cannot use a camera or microphone.'); return; }
    var keepBox = document.getElementById('live-keep'); live.keep = keepBox ? keepBox.checked : true;
    var mode = live.mode, wantA = mode !== 'video', wantV = mode !== 'audio';
    liveStatus('Asking for access. Choose Allow.');
    var go = function (stream, usedMode) {
      live.mode = usedMode;
      var AC = window.AudioContext || window.webkitAudioContext;
      live.ac = new AC(); live.an = live.ac.createAnalyser(); live.an.fftSize = 128; live.an.smoothingTimeConstant = 0.6;
      live.dest = live.ac.createMediaStreamDestination();
      live.canvas = document.createElement('canvas'); live.canvas.width = 1280; live.canvas.height = 720;
      live.canvas.setAttribute('aria-label', 'Live preview'); live.g = live.canvas.getContext('2d');
      live.vid = document.createElement('video'); live.vid.muted = true; live.vid.playsInline = true;
      live.logo = new Image(); live.logo.src = 'cb-logo.png';
      live.aStream = null; live.vStream = null; live.asrc = null;
      liveAttach(stream);
      live.on = true; live.ending = false; live.t0 = Date.now(); live.chunks = []; live.bytes = 0;
      try {
        if (live.keep && window.MediaRecorder && live.canvas.captureStream) {
          var out = new MediaStream(live.canvas.captureStream(30).getVideoTracks().concat(live.dest.stream.getAudioTracks()));
          var mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].filter(function (m) { return MediaRecorder.isTypeSupported(m); })[0];
          live.rec = mime ? new MediaRecorder(out, { mimeType: mime, videoBitsPerSecond: 1500000 }) : new MediaRecorder(out);
          live.rec.ondataavailable = function (e) {
            if (e.data && e.data.size) { live.chunks.push(e.data); live.bytes += e.data.size; }
            if (live.bytes > 38 * 1024 * 1024 && live.rec && live.rec.state === 'recording') { live.rec.stop(); liveStatus('The recording reached its size limit and stopped. You are still live.'); }
          };
          live.rec.start(1000);
        } else live.rec = null;
      } catch (err) { live.rec = null; }
      live.tick = setInterval(liveSyncUI, 500);
      view = 'live'; paint(); writeRoute(false);
      live.raf = requestAnimationFrame(liveDraw);
      if (usedMode !== mode) liveStatus('No camera was found, so you are live with audio only.');
    };
    liveGrab(wantA, wantV).then(function (s) { go(s, mode); }).catch(function () {
      if (mode === 'both') {
        liveGrab(true, false).then(function (s) { go(s, 'audio'); }).catch(function () { liveStatus('Could not start. Check the camera and microphone permission.'); });
      } else liveStatus('Could not start. Check the ' + (mode === 'video' ? 'camera' : 'microphone') + ' permission.');
    });
  }
  function liveSwitch(mode) {
    if (!live.on || mode === live.mode) return;
    var wantA = mode !== 'video', wantV = mode !== 'audio';
    var needA = wantA && !live.aStream, needV = wantV && !live.vStream;
    var done = function () {
      if (!wantA) liveDropAudio();
      if (!wantV) liveDropVideo();
      live.mode = mode; liveSyncUI(); liveStatus('Switched to ' + liveModeName(mode).toLowerCase() + '.');
    };
    if (needA || needV) {
      liveGrab(needA, needV).then(function (s) { liveAttach(s); done(); }).catch(function () { liveStatus('Could not switch. Check the camera and microphone permission.'); });
    } else done();
  }
  function liveTeardown() {
    live.on = false;
    if (live.raf) cancelAnimationFrame(live.raf); live.raf = 0;
    if (live.tick) clearInterval(live.tick); live.tick = null;
    liveDropAudio(); liveDropVideo();
    if (live.ac) { try { live.ac.close(); } catch (e) {} }
    live.ac = null; live.an = null; live.dest = null; live.canvas = null; live.g = null; live.vid = null; live.rec = null;
  }
  function liveEnd(save) {
    if (!live.on || live.ending) return;
    live.ending = true;
    var rec = live.rec, mime = rec && rec.mimeType;
    var finish = function () {
      var blob = save && live.chunks.length ? new Blob(live.chunks, { type: mime || 'video/webm' }) : null;
      live.chunks = []; live.bytes = 0;
      liveTeardown(); live.ending = false;
      if (blob && blob.size) {
        view = 'create'; setMedia(blob, 'video'); writeRoute(false);
        toast('Your live was saved on this device. Pick a song and post it, or leave it.');
      } else { view = 'live'; paint(); writeRoute(false); toast('Live ended.'); }
    };
    if (rec && rec.state === 'recording') { rec.onstop = finish; rec.stop(); }
    else finish();
  }

  function paint() {
    if (view !== 'create') stopCam();
    if (view !== 'live' && live.on) liveEnd(false);
    if (view !== 'sound' && view !== 'create') audio.ontimeupdate = null;
    setDock();
    if (view === 'feed') paintFeed();
    else if (view === 'create') paintCreate();
    else if (view === 'live') paintLive();
    else if (view === 'sounds') paintSounds();
    else if (view === 'sound') paintSound();
    else if (view === 'saved') paintSaved();
    else if (view === 'profile') paintProfile();
    else if (view === 'about') paintAbout();
  }

  function openSheet(html) {
    var sheet = document.getElementById('sheet');
    sheet.innerHTML = html;
    sheet.hidden = false;
  }
  function closeSheet() { document.getElementById('sheet').hidden = true; }

  function openComments() {
    var clip = current();
    if (!clip) return;
    var list = state.comments[clip.id] || [];
    openSheet('<h3>Comments</h3><p class="note">Comments stay on this device.</p>' +
      (list.map(function (c) { return '<div class="comment">' + esc(c.text) + '</div>'; }).join('') || '<p>No comments on this device yet.</p>') +
      '<label>Add a comment<input id="comment-text" type="text" maxlength="180"></label>' +
      '<div class="row"><button type="button" class="btn" id="comment-send">Post comment</button><button type="button" class="btn ghost" data-close="1">Close</button></div>');
    document.getElementById('comment-send').onclick = function () {
      var text = document.getElementById('comment-text').value.trim();
      if (!text) return;
      if (badText(text)) { toast('That comment is not allowed here. Keep it kind, and no nudity.'); return; }
      state.comments[clip.id] = state.comments[clip.id] || [];
      state.comments[clip.id].push({ text: text.slice(0, 180), at: Date.now() });
      saveState();
      openComments();
    };
  }
  function openReport() {
    var clip = current();
    if (!clip) return;
    openSheet('<h3>Report this clip</h3><p class="warn">No nudity is allowed. Reported clips are hidden on this device.</p>' +
      REASONS.map(function (r) { return '<button type="button" class="btn ghost" data-reason="' + esc(r) + '" style="display:block;width:100%;margin:6px 0">' + esc(r) + '</button>'; }).join('') +
      '<button type="button" class="btn" data-close="1">Cancel</button>');
  }

  function shareClip(clip) {
    var url = new URL(location.href);
    url.search = '';
    url.searchParams.set('clip', clip.id);
    var link = url.toString();
    var data = { title: 'Coffeebreak', text: clip.title + ' · Coffeebreak', url: link };
    var localNote = clip.local ? ' This clip stays on this device, so the link opens it here.' : '';
    if (navigator.share) {
      navigator.share(data).then(function () {
        if (localNote) toast('Shared.' + localNote);
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return;
        copyLink(link, localNote);
      });
      return;
    }
    copyLink(link, localNote);
  }
  function copyLink(link, extra) {
    var done = function () { toast('Link copied.' + (extra || '')); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(done).catch(function () { toast(link); });
    } else toast(link);
  }

  document.body.addEventListener('click', function (e) {
    var t = e.target.closest('[data-go],[data-song],[data-clip],[data-act],[data-step],[data-close],[data-reason]');
    if (!t) return;
    if (t.hasAttribute('data-close')) { closeSheet(); return; }
    if (t.hasAttribute('data-reason')) {
      var clipR = current();
      if (clipR) {
        state.hidden[clipR.id] = t.getAttribute('data-reason');
        saveState();
        closeSheet();
        toast('Hidden on this device. Thank you for the report.');
        paint();
        writeRoute(true);
      }
      return;
    }
    if (t.hasAttribute('data-step')) { step(+t.getAttribute('data-step')); return; }
    if (t.id === 'tap' || t.hasAttribute('data-act') && t.getAttribute('data-act') === 'play') { unlock(); return; }
    var go = t.getAttribute('data-go');
    if (go) {
      closeSheet();
      audio.pause();
      view = go;
      paint();
      writeRoute(false);
      return;
    }
    var songId = t.getAttribute('data-song');
    if (songId) {
      closeSheet();
      audio.pause();
      viewSong = songId;
      view = 'sound';
      paint();
      writeRoute(false);
      return;
    }
    var clipId = t.getAttribute('data-clip');
    if (clipId) {
      var list = feed();
      for (var i = 0; i < list.length; i++) if (list[i].id === clipId) index = i;
      view = 'feed';
      paint();
      writeRoute(false);
      return;
    }
    var act = t.getAttribute('data-act');
    if (!act) return;
    if (act === 'tip') {
      var email = 'darkokaz@gmx.com';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(function () { toast('PayID copied. A tip is optional.'); }).catch(function () { toast(CAT.payid); });
      } else toast(CAT.payid);
      return;
    }
    var clip = current();
    if (act === 'follow') {
      state.follow = !state.follow;
      saveState();
      toast(state.follow ? 'Following Coffeebreak on this device.' : 'Unfollowed on this device.');
      paint();
      return;
    }
    if (!clip) return;
    if (act === 'like') {
      state.likes[clip.id] = !state.likes[clip.id];
      if (!state.likes[clip.id]) delete state.likes[clip.id];
      saveState();
      paint();
      if (unlocked) unlock();
      return;
    }
    if (act === 'save') {
      state.saved[clip.id] = !state.saved[clip.id];
      if (!state.saved[clip.id]) delete state.saved[clip.id];
      saveState();
      toast(state.saved[clip.id] ? 'Saved on this device.' : 'Removed from saved.');
      paint();
      if (unlocked) unlock();
      return;
    }
    if (act === 'comment') { if (!unlocked) unlock(); openComments(); return; }
    if (act === 'share') { shareClip(clip); return; }
    if (act === 'report') { openReport(); return; }
  });

  document.getElementById('install').onclick = function () {
    if (deferInstall) { deferInstall.prompt(); return; }
    toast('To install, open the browser menu and choose Install app or Add to Home Screen.');
  };
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferInstall = e;
  });

  window.addEventListener('keydown', function (e) {
    if (e.target.closest('input, textarea, select')) return;
    if (view !== 'feed') return;
    if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
  });
  window.addEventListener('wheel', function (e) {
    if (view !== 'feed') return;
    if (e.target.closest('.sheet, input, textarea, select, .scroll')) return;
    e.preventDefault();
    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) > 80) {
      step(wheelAcc > 0 ? 1 : -1);
      wheelAcc = 0;
    }
  }, { passive: false });
  window.addEventListener('popstate', function () {
    readRoute();
    paint();
  });

  idbAll().then(function (rows) {
    posts = rows.sort(function (a, b) { return b.created - a.created; });
  }).catch(function () { posts = []; }).then(function () {
    readRoute();
    paint();
    writeRoute(true);
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
