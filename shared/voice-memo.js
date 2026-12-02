/* Coffeebreak voice memos.
   Shared recorder for music apps. Each app path gets its own IndexedDB
   database, and the audio never leaves this device. */
(function () {
  'use strict';
  if (window.__cbVoiceMemo) return;
  window.__cbVoiceMemo = true;

  var APP_KEY = appKey();
  var DB_NAME = 'cb-voice-memos:' + APP_KEY;
  var DB_VERSION = 1;

  var host = document.createElement('div');
  host.id = 'cb-voice-memo';
  host.setAttribute('data-app', APP_KEY);
  var root = host.attachShadow({ mode: 'open' });

  var state = {
    open: false,
    recording: false,
    starting: false,
    cancelStart: false,
    memos: [],
    playingId: null,
    confirmId: null,
    status: '',
    seconds: 0,
    loaded: false
  };

  var rec = null;
  var stream = null;
  var session = null;
  var recStarted = 0;
  var tickTimer = null;
  var playUrl = '';
  var player = null;
  var saveTimers = Object.create(null);
  var observedBody = null;

  var els = {};

  function appKey() {
    var path = (location && location.pathname) || '/';
    try { path = decodeURI(path); } catch (e) { /* keep raw path */ }
    path = path.replace(/\/index\.html$/i, '/');
    if (path.slice(-1) !== '/') path += '/';
    return path;
  }

  function css() {
    return [
      ':host{all:initial;display:block;position:fixed;z-index:2147483000;inset:0;pointer-events:none;',
      'font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#4a1030;line-height:1.35;}',
      '*,*::before,*::after{box-sizing:border-box;}',
      'button,input{font-family:inherit;}',
      '.mic{pointer-events:auto;position:fixed;right:max(16px, env(safe-area-inset-right));',
      'bottom:max(16px, env(safe-area-inset-bottom));width:58px;height:58px;border-radius:50%;',
      'border:3px solid #fff;background:linear-gradient(160deg,#ff7eb6,#d6336c);color:#fff;',
      'box-shadow:0 8px 22px rgba(214,51,108,.45);cursor:pointer;display:flex;align-items:center;',
      'justify-content:center;padding:0;}',
      '.mic svg{display:block;}',
      '.mic.rec{background:linear-gradient(160deg,#ff4f7b,#b0003a);animation:cbvm-pulse 1.2s ease-out infinite;}',
      '@keyframes cbvm-pulse{from{box-shadow:0 0 0 0 rgba(214,51,108,.55)}to{box-shadow:0 0 0 14px rgba(214,51,108,0)}}',
      '@media (prefers-reduced-motion: reduce){.mic.rec{animation:none;}}',
      '.panel{pointer-events:auto;position:fixed;right:max(12px, env(safe-area-inset-right));',
      'bottom:calc(max(16px, env(safe-area-inset-bottom)) + 84px);',
      'width:min(380px, calc(100vw - 24px));max-height:min(72vh, 560px);display:none;flex-direction:column;',
      'background:#fff5fa;color:#4a1030;border:2px solid #ffb3d1;border-radius:18px;',
      'box-shadow:0 16px 40px rgba(74,16,48,.28);overflow:hidden;}',
      '.panel.on{display:flex;}',
      '.hd{display:flex;align-items:center;gap:8px;padding:10px 12px;color:#fff;',
      'background:linear-gradient(135deg,#b8326a,#f06292);}',
      '.hd h2{margin:0;font-size:16px;font-weight:800;letter-spacing:.01em;}',
      '.hd p{margin:2px 0 0;font-size:12px;opacity:.92;}',
      '.hd .grow{flex:1;min-width:0;}',
      '.x{width:44px;height:44px;border:0;border-radius:12px;background:rgba(255,255,255,.2);color:#fff;',
      'font-size:20px;font-weight:700;cursor:pointer;}',
      '.body{padding:10px 12px 0;display:flex;flex-direction:column;gap:8px;}',
      '.status{min-height:18px;font-size:13px;color:#9b345c;}',
      '.recbtn{width:100%;min-height:48px;border:0;border-radius:999px;cursor:pointer;font-weight:800;',
      'font-size:16px;color:#fff;background:linear-gradient(160deg,#ff4f9a,#d6336c);}',
      '.recbtn.stop{background:linear-gradient(160deg,#ff4f7b,#9b1038);}',
      '.recbtn:disabled{opacity:.6;cursor:default;}',
      '.list{overflow:auto;-webkit-overflow-scrolling:touch;padding:8px 12px 12px;display:flex;flex-direction:column;gap:8px;}',
      '.empty{margin:0;font-size:14px;color:#7a3a56;}',
      '.memo{background:#fff;border:1px solid #ffd0e2;border-radius:14px;padding:10px;}',
      '.name{width:100%;font-size:16px;border:2px solid #ffb3d1;border-radius:10px;padding:8px 10px;color:#4a1030;background:#fff;}',
      '.meta{margin-top:4px;font-size:12px;color:#9b4d6c;}',
      '.row{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;}',
      '.row button{flex:1 1 auto;min-width:72px;min-height:44px;border-radius:999px;padding:8px 10px;',
      'font-weight:700;font-size:14px;cursor:pointer;}',
      '.play{background:#ff4f9a;color:#fff;border:0;}',
      '.play.on{background:#4a1030;}',
      '.ghost{background:#fff;color:#d6336c;border:2px solid #ffb3d1;}',
      '.ask{margin-top:8px;background:#fff0f6;border-radius:12px;padding:8px;font-size:14px;}',
      '.ask .row{margin-top:6px;}',
      '@media (max-width:640px){',
      '.panel{left:max(12px, env(safe-area-inset-left));right:max(12px, env(safe-area-inset-right));width:auto;}',
      '}'
    ].join('');
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function build() {
    var style = document.createElement('style');
    style.textContent = css();
    root.appendChild(style);

    var mic = el('button', 'mic');
    mic.type = 'button';
    mic.setAttribute('aria-label', 'Voice memos');
    mic.setAttribute('aria-expanded', 'false');
    mic.setAttribute('aria-controls', 'cb-voice-memo-panel');
    mic.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V20H9v2h6v-2h-2v-2.08A7 7 0 0 0 19 11h-2z"/></svg>';
    mic.addEventListener('click', toggle);

    var panel = el('section', 'panel');
    panel.id = 'cb-voice-memo-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Voice memos');
    panel.hidden = true;

    var hd = el('div', 'hd');
    var grow = el('div', 'grow');
    grow.appendChild(el('h2', '', 'Voice memos'));
    grow.appendChild(el('p', '', 'Saved on this device for this app'));
    var x = el('button', 'x', '\u00d7');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close voice memos');
    x.addEventListener('click', close);
    hd.appendChild(grow);
    hd.appendChild(x);

    var body = el('div', 'body');
    var status = el('div', 'status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    var recbtn = el('button', 'recbtn', 'Record');
    recbtn.type = 'button';
    recbtn.addEventListener('click', onRecordClick);
    body.appendChild(status);
    body.appendChild(recbtn);

    var list = el('div', 'list');

    panel.appendChild(hd);
    panel.appendChild(body);
    panel.appendChild(list);
    root.appendChild(mic);
    root.appendChild(panel);

    els.mic = mic;
    els.panel = panel;
    els.status = status;
    els.recbtn = recbtn;
    els.list = list;

    player = new Audio();
    player.setAttribute('playsinline', '');
    player.preload = 'auto';
    player.addEventListener('ended', function () {
      state.playingId = null;
      paintPlayButtons();
    });

    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onOutside);
  }

  function onKey(e) {
    if (!state.open) return;
    if (e.key !== 'Escape') return;
    if (state.confirmId) {
      state.confirmId = null;
      renderList();
      return;
    }
    close();
  }

  function onOutside(e) {
    if (!state.open || state.recording || state.starting) return;
    var path = e.composedPath ? e.composedPath() : [];
    if (path.indexOf(host) !== -1) return;
    close();
  }

  function toggle() {
    if (state.open) close();
    else open();
  }

  function open() {
    state.open = true;
    els.panel.hidden = false;
    els.panel.classList.add('on');
    els.mic.setAttribute('aria-expanded', 'true');
    paintStatus();
    try { els.recbtn.focus(); } catch (e) { /* ignore */ }
  }

  function close() {
    state.open = false;
    els.panel.classList.remove('on');
    els.panel.hidden = true;
    els.mic.setAttribute('aria-expanded', 'false');
    try { els.mic.focus(); } catch (e) { /* ignore */ }
  }

  function setStatus(text) {
    state.status = text || '';
    paintStatus();
  }

  function paintStatus() {
    var text = state.status;
    if (state.recording) text = 'Recording ' + fmt(state.seconds * 1000);
    els.status.textContent = text;
    els.recbtn.textContent = state.recording ? 'Stop' : (state.starting ? 'Waiting for the microphone' : 'Record');
    els.recbtn.classList.toggle('stop', state.recording);
    els.recbtn.disabled = state.starting && !state.recording;
    els.mic.classList.toggle('rec', state.recording);
    els.mic.setAttribute('aria-label', state.recording ? 'Voice memos, recording' : 'Voice memos');
  }

  function fmt(ms) {
    var s = Math.max(0, Math.round((ms || 0) / 1000));
    var m = Math.floor(s / 60);
    s = s % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function fmtWhen(ts) {
    try {
      return new Date(ts).toLocaleString(undefined, {
        month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
      });
    } catch (e) {
      return '';
    }
  }

  function extOf(mime) {
    var m = String(mime || '').toLowerCase();
    if (m.indexOf('mp4') >= 0 || m.indexOf('aac') >= 0 || m.indexOf('m4a') >= 0) return 'm4a';
    if (m.indexOf('ogg') >= 0) return 'ogg';
    if (m.indexOf('wav') >= 0) return 'wav';
    if (m.indexOf('mpeg') >= 0 || m.indexOf('mp3') >= 0) return 'mp3';
    return 'webm';
  }

  function safeFile(name) {
    var s = String(name || 'memo').replace(/[^\w\- ]+/g, '').trim();
    return (s || 'memo').slice(0, 80);
  }

  function defaultName() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return 'Memo ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function pickMime() {
    if (!window.MediaRecorder) return null;
    var list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
    var i;
    if (!MediaRecorder.isTypeSupported) return '';
    for (i = 0; i < list.length; i++) {
      try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) { /* try next */ }
    }
    return '';
  }

  function stopStream() {
    if (!stream) return;
    try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ignore */ }
    stream = null;
  }

  function stopPlayback() {
    state.playingId = null;
    try { player.pause(); } catch (e) { /* ignore */ }
    if (playUrl) {
      URL.revokeObjectURL(playUrl);
      playUrl = '';
    }
    paintPlayButtons();
  }

  function onRecordClick() {
    if (state.recording) stopRec();
    else startRec();
  }

  function cleanScriptUrl() {
    var scripts = document.getElementsByTagName('script');
    var i;
    for (i = 0; i < scripts.length; i++) {
      var src = scripts[i].getAttribute('src') || '';
      if (/voice-memo\.js(?:\?|$)/.test(src)) return src.replace(/voice-memo\.js(\?.*)?$/, 'clean-vocal.js$1');
    }
    return '';
  }

  function loadClean() {
    if (window.CBCleanVocal) {
      if (window.CBCleanVocal.mountToggle) window.CBCleanVocal.mountToggle();
      return Promise.resolve(window.CBCleanVocal);
    }
    var url = cleanScriptUrl();
    if (!url) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = url;
      s.onload = function () {
        if (window.CBCleanVocal && window.CBCleanVocal.mountToggle) window.CBCleanVocal.mountToggle();
        resolve(window.CBCleanVocal || null);
      };
      s.onerror = function () { resolve(null); };
      document.head.appendChild(s);
    });
  }

  async function openMic() {
    var clean = await loadClean();
    var audio = true;
    if (clean && clean.isOn && clean.isOn() && clean.singingConstraints) audio = clean.singingConstraints({});
    var raw = await navigator.mediaDevices.getUserMedia({ audio: audio });
    if (clean && clean.wrapStream) {
      try { return await clean.wrapStream(raw); } catch (e) { return raw; }
    }
    return raw;
  }

  async function startRec() {
    if (state.recording || state.starting) {
      if (state.starting) state.cancelStart = true;
      return;
    }
    stopPlayback();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      setStatus('This browser cannot record audio.');
      return;
    }
    var mime = pickMime();
    if (mime === null) {
      setStatus('This browser cannot record audio.');
      return;
    }
    state.starting = true;
    state.cancelStart = false;
    setStatus('Waiting for the microphone');
    paintStatus();
    try {
      stream = await openMic();
    } catch (e) {
      state.starting = false;
      stopStream();
      setStatus('Microphone permission is needed to record.');
      return;
    }
    if (state.cancelStart) {
      state.cancelStart = false;
      state.starting = false;
      stopStream();
      setStatus('');
      return;
    }
    var mine = {
      done: false,
      chunks: [],
      mime: mime || 'audio/webm',
      started: 0,
      recorder: null,
      stream: stream
    };
    try {
      mine.recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    } catch (e) {
      state.starting = false;
      stopTracks(mine.stream);
      if (stream === mine.stream) stream = null;
      setStatus('Could not start the microphone.');
      return;
    }
    mine.mime = mine.recorder.mimeType || mime || 'audio/webm';
    session = mine;
    rec = mine.recorder;
    mine.recorder.ondataavailable = function (e) {
      if (e.data && e.data.size) mine.chunks.push(e.data);
    };
    mine.recorder.onstop = function () { finishRec(mine); };
    try {
      mine.recorder.start(250);
    } catch (e) {
      state.starting = false;
      session = null;
      rec = null;
      stopTracks(mine.stream);
      if (stream === mine.stream) stream = null;
      setStatus('Could not start the microphone.');
      return;
    }
    mine.started = Date.now();
    recStarted = mine.started;
    state.seconds = 0;
    state.recording = true;
    state.starting = false;
    setStatus('');
    tickTimer = setInterval(function () {
      state.seconds = Math.floor((Date.now() - mine.started) / 1000);
      paintStatus();
    }, 250);
  }

  function stopTracks(s) {
    if (!s) return;
    try { s.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* ignore */ }
  }

  function stopRec() {
    var mine = session;
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    state.recording = false;
    paintStatus();
    if (mine && mine.recorder && mine.recorder.state !== 'inactive') {
      try { mine.recorder.stop(); } catch (e) { finishRec(mine); }
    } else if (mine) {
      finishRec(mine);
    } else {
      stopStream();
    }
  }

  async function finishRec(mine) {
    if (!mine || mine.done) return;
    mine.done = true;
    if (session === mine) session = null;
    if (rec === mine.recorder) rec = null;
    if (tickTimer && session === null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    var durationMs = Math.max(0, Date.now() - (mine.started || recStarted));
    stopTracks(mine.stream);
    if (stream === mine.stream) stream = null;
    if (session === null) {
      state.recording = false;
      state.starting = false;
      paintStatus();
    }
    var blob = new Blob(mine.chunks, { type: mine.mime });
    mine.chunks = [];
    if (!blob.size) {
      setStatus('Nothing was captured. Try recording again.');
      return;
    }
    var memo = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
      name: defaultName(),
      blob: blob,
      mime: blob.type || mine.mime,
      created: Date.now(),
      durationMs: durationMs
    };
    try {
      await putMemo(memo);
      state.memos.unshift(memo);
      state.confirmId = null;
      setStatus('Saved on this device.');
      renderList();
    } catch (e) {
      setStatus('Memos could not be saved on this device.');
    }
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); }
      catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('memos')) db.createObjectStore('memos', { keyPath: 'id' });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function withStore(mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('memos', mode);
        var result;
        var requestDone = false;
        var txDone = false;
        var settled = false;
        function succeed() {
          if (settled || !requestDone || !txDone) return;
          settled = true;
          try { db.close(); } catch (e) { /* ignore */ }
          resolve(result);
        }
        function fail(err) {
          if (settled) return;
          settled = true;
          try { db.close(); } catch (e) { /* ignore */ }
          reject(err);
        }
        tx.oncomplete = function () { txDone = true; succeed(); };
        tx.onerror = function () { fail(tx.error); };
        tx.onabort = function () { fail(tx.error || new Error('aborted')); };
        try {
          Promise.resolve(fn(tx.objectStore('memos'))).then(function (value) {
            result = value;
            requestDone = true;
            succeed();
          }, fail);
        } catch (err) {
          fail(err);
        }
      });
    });
  }

  function requestToPromise(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function putMemo(memo) {
    return withStore('readwrite', function (store) {
      return requestToPromise(store.put(memo));
    });
  }

  function deleteMemo(id) {
    return withStore('readwrite', function (store) {
      return requestToPromise(store.delete(id));
    });
  }

  async function loadMemos() {
    try {
      var rows = await withStore('readonly', function (store) {
        return requestToPromise(store.getAll());
      });
      rows = rows || [];
      rows.sort(function (a, b) { return (b.created || 0) - (a.created || 0); });
      state.memos = rows;
      state.loaded = true;
      renderList();
    } catch (e) {
      state.loaded = true;
      setStatus('Could not load saved memos.');
      renderList();
    }
  }

  function renderList() {
    var list = els.list;
    list.textContent = '';
    if (!state.memos.length) {
      list.appendChild(el('p', 'empty', 'No memos yet. Tap Record to keep a voice memo on this device.'));
      return;
    }
    var i;
    for (i = 0; i < state.memos.length; i++) list.appendChild(memoCard(state.memos[i]));
  }

  function memoCard(memo) {
    var card = el('article', 'memo');
    card.setAttribute('data-id', memo.id);

    var name = el('input', 'name');
    name.type = 'text';
    name.value = memo.name || '';
    name.setAttribute('aria-label', 'Memo name');
    name.maxLength = 80;
    name.addEventListener('input', function () {
      memo.name = name.value;
      scheduleSave(memo);
    });

    var meta = el('div', 'meta', fmt(memo.durationMs) + (memo.created ? ' · ' + fmtWhen(memo.created) : ''));

    var row = el('div', 'row');
    var play = el('button', 'play' + (state.playingId === memo.id ? ' on' : ''), state.playingId === memo.id ? 'Stop' : 'Play');
    play.type = 'button';
    play.setAttribute('data-play', memo.id);
    play.addEventListener('click', function () { togglePlay(memo); });

    var down = el('button', 'ghost', 'Download');
    down.type = 'button';
    down.addEventListener('click', function () { downloadMemo(memo); });

    var del = el('button', 'ghost', 'Delete');
    del.type = 'button';
    del.addEventListener('click', function () {
      state.confirmId = memo.id;
      renderList();
      var field = els.list.querySelector('article[data-id="' + cssEscape(memo.id) + '"] input');
      if (field) field.focus();
    });

    row.appendChild(play);
    row.appendChild(down);
    row.appendChild(del);
    card.appendChild(name);
    card.appendChild(meta);
    card.appendChild(row);

    if (state.confirmId === memo.id) {
      var ask = el('div', 'ask', 'Delete this memo');
      var arow = el('div', 'row');
      var yes = el('button', 'play', 'Delete');
      yes.type = 'button';
      yes.addEventListener('click', function () { removeMemo(memo); });
      var no = el('button', 'ghost', 'Keep');
      no.type = 'button';
      no.addEventListener('click', function () {
        state.confirmId = null;
        renderList();
      });
      arow.appendChild(yes);
      arow.appendChild(no);
      ask.appendChild(arow);
      card.appendChild(ask);
    }
    return card;
  }

  function cssEscape(id) {
    if (window.CSS && CSS.escape) return CSS.escape(id);
    return String(id).replace(/[^a-zA-Z0-9_-]/g, '');
  }

  function scheduleSave(memo) {
    if (saveTimers[memo.id]) clearTimeout(saveTimers[memo.id]);
    saveTimers[memo.id] = setTimeout(function () {
      delete saveTimers[memo.id];
      putMemo(memo).catch(function () {
        setStatus('Memos could not be saved on this device.');
      });
    }, 350);
  }

  function paintPlayButtons() {
    var nodes = els.list.querySelectorAll('button[data-play]');
    var i;
    for (i = 0; i < nodes.length; i++) {
      var id = nodes[i].getAttribute('data-play');
      var on = id === state.playingId;
      nodes[i].textContent = on ? 'Stop' : 'Play';
      nodes[i].classList.toggle('on', on);
    }
  }

  async function togglePlay(memo) {
    if (state.recording || state.starting) {
      setStatus('Stop recording before playback.');
      return;
    }
    if (state.playingId === memo.id) {
      stopPlayback();
      return;
    }
    stopPlayback();
    if (!memo.blob) {
      setStatus('Playback could not start.');
      return;
    }
    playUrl = URL.createObjectURL(memo.blob);
    player.src = playUrl;
    state.playingId = memo.id;
    paintPlayButtons();
    try {
      await player.play();
    } catch (e) {
      stopPlayback();
      setStatus('Playback could not start.');
    }
  }

  function downloadMemo(memo) {
    if (!memo.blob) return;
    var url = URL.createObjectURL(memo.blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = safeFile(memo.name) + '.' + extOf(memo.mime || memo.blob.type);
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2500);
  }

  async function removeMemo(memo) {
    if (state.playingId === memo.id) stopPlayback();
    try {
      await deleteMemo(memo.id);
    } catch (e) {
      setStatus('Memos could not be saved on this device.');
      return;
    }
    state.memos = state.memos.filter(function (m) { return m.id !== memo.id; });
    state.confirmId = null;
    setStatus('');
    renderList();
  }

  function attach() {
    var parent = document.body || document.documentElement;
    if (!parent) return;
    if (host.parentNode !== parent) parent.appendChild(host);
    if (document.body && document.body !== observedBody) {
      observedBody = document.body;
      observer.observe(document.body, { childList: true });
    }
  }

  var observer = new MutationObserver(function () { attach(); });

  function boot() {
    build();
    observer.observe(document.documentElement, { childList: true });
    attach();
    loadMemos();
    loadClean();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
