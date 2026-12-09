/* Live camera for Coffeebreak.
   The preview is the real getUserMedia camera and mic on this device.
   The mic goes through CBCleanVocal when that script is loaded.
   A remote viewer hears and sees the host only after a PeerJS call connects.
   Listings come from the tok wall. Nothing is added that is not a real post or this device's camera.
   The connected count is the number of open peer calls, and it is shown only on your own preview. */
(function (root) {
  'use strict';
  var PREFIX = 'CBTOKLIVE1 ';
  var BEAT = 'CBTOKLIVEBEAT';
  var FRESH_MS = 5 * 60 * 1000;
  var HIDDEN_KEY = 'cb-tok-live-hidden';
  var NAME_KEY = 'cb-tok-live-name';
  var API = 'https://cb-vocal-social.coffeebreaks.workers.dev';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function parseListing(post) {
    if (!post || typeof post.text !== 'string' || post.text.indexOf(PREFIX) !== 0) return null;
    var data;
    try { data = JSON.parse(post.text.slice(PREFIX.length)); } catch (e) { return null; }
    if (!data || typeof data.title !== 'string' || !data.title.trim()) return null;
    if (typeof data.started !== 'number' || !isFinite(data.started)) return null;
    return {
      id: post.id,
      title: data.title.trim().slice(0, 60),
      peerId: typeof data.peerId === 'string' ? data.peerId : '',
      started: data.started,
      name: (post.author && post.author.name) || 'Guest',
      device: !!post.device
    };
  }

  function lastBeat(listing, comments) {
    var last = listing.started;
    (comments || []).forEach(function (c) {
      if (c && c.text === BEAT && typeof c.created === 'number' && c.created > last) last = c.created;
    });
    return last;
  }

  function listingsFrom(posts, now, hidden, commentsById) {
    now = typeof now === 'number' ? now : Date.now();
    hidden = hidden || {};
    commentsById = commentsById || {};
    var out = [];
    (posts || []).forEach(function (post) {
      var item = parseListing(post);
      if (!item || hidden[item.id]) return;
      if (!item.peerId) return;
      var seen = Object.prototype.hasOwnProperty.call(commentsById, item.id);
      var last = seen ? lastBeat(item, commentsById[item.id]) : item.started;
      if (item.started > now + 60000) return;
      if (now - last > FRESH_MS) return;
      out.push(item);
    });
    out.sort(function (a, b) { return b.started - a.started; });
    return out;
  }

  function loadHidden() {
    try {
      var raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch (e) { return {}; }
  }
  function saveHidden(map) {
    try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(map)); } catch (e) {}
  }

  function create(opts) {
    opts = opts || {};
    var badText = opts.badText || function () { return false; };
    var toast = opts.toast || function () {};
    var walls = opts.walls || (root.CBWalls ? root.CBWalls.create({
      api: API,
      channel: 'tok',
      storageKey: 'cb-walls-tok-v1'
    }) : null);
    var session = blank();
    var visible = false;
    var listTimer = null;
    var commentTimer = null;
    var footerHtml = '';
    var rootEl = null;
    var liveGen = 0;

    function blank() {
      return {
        streaming: false,
        stream: null,
        title: '',
        name: '',
        started: 0,
        peer: null,
        peerId: '',
        peerStatus: 'off',
        calls: [],
        postId: '',
        postDevice: true,
        pendingComments: [],
        beatTimer: null,
        watching: '',
        commentPostId: '',
        comments: [],
        remoteStream: null,
        viewerPeer: null,
        viewerCall: null,
        viewerSilent: null,
        watchError: '',
        listings: [],
        reportFor: null
      };
    }

    function isOn() { return !!session.streaming; }

    function makePeerId() {
      var s = 'cbtok';
      for (var i = 0; i < 8; i++) s += Math.floor(Math.random() * 36).toString(36);
      return s;
    }

    function stopStream(stream) {
      if (!stream) return;
      if (stream.__cbSilence) {
        try { stream.__cbSilence.osc.stop(); } catch (e) {}
        try { stream.__cbSilence.ctx.close(); } catch (e) {}
      }
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    }

    function closeViewer() {
      if (session.viewerCall) { try { session.viewerCall.close(); } catch (e) {} }
      if (session.viewerPeer) { try { session.viewerPeer.destroy(); } catch (e) {} }
      stopStream(session.viewerSilent);
      session.viewerCall = null;
      session.viewerPeer = null;
      session.viewerSilent = null;
      session.remoteStream = null;
    }

    function statusText() {
      if (!session.streaming) return 'Go live with your camera and microphone. People can watch with the share link.';
      var n = session.calls.length;
      var count = n + (n === 1 ? ' person connected' : ' people connected');
      if (session.peerStatus === 'connecting') return 'Camera preview is on. Opening a peer link for the share link.';
      if (session.peerStatus === 'open') return 'You are live. ' + count + '. People can watch with the share link.';
      return 'Camera preview is on. The peer link is not ready yet, so the share link is not ready.';
    }

    function shareUrl() {
      if (!session.peerId) return '';
      var url = new URL('./', location.href);
      url.search = '';
      url.hash = '';
      url.searchParams.set('watch', session.peerId);
      return url.toString();
    }

    function copyShareLink() {
      var link = shareUrl();
      if (!link) { toast('The share link is not ready yet.'); return; }
      var data = { title: 'Coffeebreak', text: (session.title || 'Live') + ' · Coffeebreak', url: link };
      function copied() { toast('Live link copied. People can watch with the share link.'); }
      if (navigator.share) {
        navigator.share(data).catch(function (err) {
          if (err && err.name === 'AbortError') return;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(link).then(copied).catch(function () { toast(link); });
          } else toast(link);
        });
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(copied).catch(function () { toast(link); });
      } else toast(link);
    }

    function renderStatus() {
      var el = document.getElementById('live-status');
      if (el) el.textContent = statusText();
      var go = document.getElementById('live-go');
      var end = document.getElementById('live-end');
      var title = document.getElementById('live-title');
      var name = document.getElementById('live-name');
      if (go) go.hidden = session.streaming;
      if (end) end.hidden = !session.streaming;
      if (title) title.disabled = session.streaming;
      if (name) name.disabled = session.streaming;
      var ready = !!(session.streaming && session.peerStatus === 'open' && session.peerId);
      var share = document.getElementById('live-share');
      var shareBox = document.getElementById('live-share-url');
      if (share) share.hidden = !ready;
      if (shareBox) {
        shareBox.hidden = !ready;
        if (ready) shareBox.value = shareUrl();
      }
    }

    function attachPreview() {
      var video = document.getElementById('live-preview');
      var wait = document.getElementById('live-wait');
      if (!video) return;
      if (session.stream) {
        video.hidden = false;
        if (wait) wait.hidden = true;
        if (video.srcObject !== session.stream) video.srcObject = session.stream;
        var play = video.play();
        if (play && play.catch) play.catch(function () {});
      } else {
        video.hidden = true;
        video.srcObject = null;
        if (wait) wait.hidden = false;
      }
    }

    function localCard() {
      if (!session.streaming) return null;
      return {
        id: 'local',
        title: session.title || 'Live',
        name: session.name || 'You',
        peerId: session.peerId,
        local: true,
        device: session.postDevice,
        postId: session.postId,
        viewers: session.peerStatus === 'open' ? session.calls.length : null
      };
    }

    function renderList() {
      var box = document.getElementById('live-list');
      if (!box) return;
      var cards = [];
      var mine = localCard();
      if (mine) cards.push(mine);
      session.listings.forEach(function (item) {
        if (session.postId && item.id === session.postId) return;
        if (session.peerId && item.peerId === session.peerId) return;
        cards.push(item);
      });
      if (!cards.length) {
        box.innerHTML = '<div class="card empty">No one is live right now.</div>';
        return;
      }
      box.innerHTML = cards.map(function (item) {
        var meta;
        if (item.local) {
          meta = item.viewers == null
            ? 'Your camera preview. The share link is not ready yet.'
            : 'Your camera preview. ' + item.viewers + (item.viewers === 1 ? ' person connected.' : ' people connected.') + ' People can watch with the share link.';
        } else if (item.device) {
          meta = 'Listed on this device. Watch tries a real peer call.';
        } else {
          meta = 'Listed on the shared wall. Watch tries a real peer call.';
        }
        return '<article class="card live-card">' +
          '<h3>' + esc(item.title) + '</h3>' +
          '<p class="note">' + esc(item.name || 'Guest') + '</p>' +
          '<p class="note">' + esc(meta) + '</p>' +
          '<div class="row">' +
          '<button type="button" class="btn" data-watch="' + esc(item.id) + '">Watch</button>' +
          '<button type="button" class="btn ghost" data-report="' + esc(item.id) + '">Report</button>' +
          '</div></article>';
      }).join('');
    }

    function visibleComments() {
      var list = (session.comments || []).slice();
      (session.pendingComments || []).forEach(function (text) {
        if (!list.some(function (c) { return c && c.text === text; })) {
          list.push({ text: text, author: { name: session.name || 'You' } });
        }
      });
      return list;
    }

    function renderComments() {
      var box = document.getElementById('live-comments');
      if (!box) return;
      var list = visibleComments();
      if (!list.length) {
        box.innerHTML = '<p class="note">No comments yet.</p>';
        return;
      }
      box.innerHTML = list.map(function (c) {
        var who = (c.author && (c.author.name || c.author.handle)) || 'Guest';
        return '<div class="comment"><b>' + esc(who) + '</b> ' + esc(c.text || '') + '</div>';
      }).join('');
    }

    function renderWatch() {
      var box = document.getElementById('live-watch');
      if (!box) return;
      if (!session.watching) { box.innerHTML = ''; return; }
      var local = session.watching === 'local';
      var remoteVideo = local ? '' :
        '<div class="live-stage"><p class="live-wait" id="live-remote-wait"' + (session.remoteStream ? ' hidden' : '') + '>' +
        esc(session.watchError || 'Waiting for the stream to connect.') +
        '</p><video id="live-remote" playsinline autoplay' + (session.remoteStream ? '' : ' hidden') + '></video></div>';
      var note = local
        ? 'You are watching your own camera preview above.'
        : (session.watchError ? session.watchError : 'Watching a connected stream.');
      box.innerHTML = '<div class="card"><h3>' + (local ? 'Your preview' : 'Watching') + '</h3>' +
        '<p class="note" id="live-watch-note">' + esc(note) + '</p>' +
        remoteVideo +
        '<div id="live-comments"></div>' +
        '<label>Comment<input id="live-comment" type="text" maxlength="180" autocomplete="off"></label>' +
        '<div class="row"><button type="button" class="btn" id="live-send">Post comment</button></div>' +
        '<div id="live-report" hidden></div></div>';
      renderComments();
      var video = document.getElementById('live-remote');
      if (video && session.remoteStream) {
        video.srcObject = session.remoteStream;
        video.muted = false;
        var play = video.play();
        if (play && play.catch) play.catch(function () {
          video.muted = true;
          var retry = video.play();
          if (retry && retry.catch) retry.catch(function () {});
          var note = document.getElementById('live-watch-note');
          if (note) note.textContent = 'Tap the video to hear it.';
        });
        video.onclick = function () {
          video.muted = false;
          var again = video.play();
          if (again && again.catch) again.catch(function () {});
        };
      }
      var send = document.getElementById('live-send');
      if (send) send.onclick = sendComment;
    }

    function renderReport() {
      var box = document.getElementById('live-report');
      if (!box) return;
      var item = session.reportFor;
      if (!item) { box.hidden = true; box.innerHTML = ''; return; }
      var reasons = ['Nudity or sexual content', 'Bullying or harassment', 'Private details', 'Spam or scam', 'Something else'];
      box.hidden = false;
      box.innerHTML = '<h3>Report this stream</h3><p class="warn">Community rules: no nudity, 18+ content or harassment.</p>' +
        reasons.map(function (r) {
          return '<button type="button" class="btn ghost" data-live-reason="' + esc(r) + '" style="display:block;width:100%;margin:6px 0">' + esc(r) + '</button>';
        }).join('') +
        '<button type="button" class="btn" id="live-report-cancel">Cancel</button>';
      var cancel = document.getElementById('live-report-cancel');
      if (cancel) cancel.onclick = function () { session.reportFor = null; renderReport(); };
    }

    function findCard(id) {
      if (id === 'local') return localCard();
      for (var i = 0; i < session.listings.length; i++) if (session.listings[i].id === id) return session.listings[i];
      return null;
    }

    function shell() {
      var cleanOn = root.CBCleanVocal && root.CBCleanVocal.isOn ? root.CBCleanVocal.isOn() : true;
      return '<div class="scroll"><h2>Live</h2>' +
        '<p class="warn" id="live-rules">Community rules: no nudity, 18+ content or harassment.</p>' +
        '<div class="card">' +
        '<label>Title<input id="live-title" type="text" maxlength="60" autocomplete="off" value="' + esc(session.title) + '"></label>' +
        '<label>Display name<input id="live-name" type="text" maxlength="24" autocomplete="nickname" value="' + esc(session.name) + '"></label>' +
        '<label class="check"><input id="live-clean" type="checkbox"' + (cleanOn ? ' checked' : '') + '> Clean vocal on the mic</label>' +
        '<div class="row"><button type="button" class="btn" id="live-go">Go Live</button>' +
        '<button type="button" class="btn ghost" id="live-end"' + (session.streaming ? '' : ' hidden') + '>End live</button>' +
        '<button type="button" class="btn" id="live-share" hidden>Share live link</button></div>' +
        '<input id="live-share-url" type="text" readonly hidden aria-label="Share live link">' +
        '<p class="note" id="live-status"></p>' +
        '<div class="live-stage" id="live-stage"><p class="live-wait" id="live-wait">Camera preview appears here after you go live.</p>' +
        '<video id="live-preview" playsinline autoplay muted hidden></video></div>' +
        '</div>' +
        '<h2>Live now</h2><div id="live-list"></div><div id="live-watch"></div>' +
        footerHtml + '</div>';
    }

    function readName() {
      var input = document.getElementById('live-name');
      var name = input ? input.value.trim().slice(0, 24) : session.name;
      if (!name) name = 'Guest';
      try { localStorage.setItem(NAME_KEY, name); } catch (e) {}
      return name;
    }

    function hasLink(text) {
      return /(https?:\/\/|www\.|\.(com|net|org|io|ly|xyz|au)\b)/i.test(text || '');
    }

    function goLive() {
      if (session.streaming) return;
      var titleEl = document.getElementById('live-title');
      var title = titleEl ? titleEl.value.trim().slice(0, 60) : '';
      if (!title) { toast('Add a title first.'); return; }
      if (hasLink(title)) { toast('The title cannot contain a link.'); return; }
      if (badText(title)) { toast('That title is not allowed here. Keep it kind, and no nudity.'); return; }
      var name = readName();
      if (badText(name)) { toast('That name is not allowed here.'); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        toast('This browser has no camera.');
        return;
      }
      if (root.CBCleanVocal && root.CBCleanVocal.install) root.CBCleanVocal.install();
      var my = ++liveGen;
      var goBtn = document.getElementById('live-go');
      if (goBtn) goBtn.disabled = true;
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true }).then(function (stream) {
        if (my !== liveGen) { stopStream(stream); return false; }
        session.streaming = true;
        session.stream = stream;
        session.title = title;
        session.name = name;
        session.started = Date.now();
        session.peerStatus = 'connecting';
        session.watching = 'local';
        if (goBtn) goBtn.disabled = false;
        attachPreview();
        renderStatus();
        renderList();
        renderWatch();
        return startPeer(my);
      }).then(function (ok) {
        if (my !== liveGen || !session.streaming) return;
        renderStatus();
        renderList();
        if (!ok) return;
        return publishListing();
      }).then(function () {
        if (my !== liveGen || !session.streaming) return;
        if (session.postId) session.commentPostId = session.postId;
        flushPending();
        startBeat();
        renderStatus();
        renderList();
        renderWatch();
        refresh();
      }).catch(function () {
        if (goBtn) goBtn.disabled = false;
        if (my === liveGen && !session.streaming) toast('The camera or microphone could not start.');
      });
    }

    function startPeer(my) {
      var PeerCtor = root.Peer;
      if (typeof PeerCtor !== 'function') {
        session.peerStatus = 'failed';
        return Promise.resolve(false);
      }
      return new Promise(function (resolve) {
        var settled = false;
        function finish(ok) {
          if (settled) return;
          settled = true;
          resolve(ok);
        }
        var peer;
        try { peer = new PeerCtor(makePeerId(), { debug: 0 }); }
        catch (e) { session.peerStatus = 'failed'; finish(false); return; }
        session.peer = peer;
        var timer = setTimeout(function () {
          if (my !== liveGen) { finish(false); return; }
          if (session.peerStatus !== 'open') session.peerStatus = 'failed';
          finish(session.peerStatus === 'open');
        }, 15000);
        peer.on('open', function (id) {
          clearTimeout(timer);
          if (my !== liveGen) { try { peer.destroy(); } catch (e) {} finish(false); return; }
          session.peerId = id;
          session.peerStatus = 'open';
          finish(true);
        });
        peer.on('error', function () {
          if (my !== liveGen) { finish(false); return; }
          if (session.peerStatus === 'open') return;
          clearTimeout(timer);
          session.peerStatus = 'failed';
          finish(false);
        });
        peer.on('call', function (call) {
          if (my !== liveGen || !session.stream || !session.streaming) {
            try { call.close(); } catch (e) {}
            return;
          }
          try { call.answer(session.stream); } catch (e) { return; }
          session.calls.push(call);
          var drop = function () {
            session.calls = session.calls.filter(function (c) { return c !== call; });
            renderStatus();
            renderList();
          };
          call.on('close', drop);
          call.on('error', drop);
          renderStatus();
          renderList();
        });
      });
    }

    function publishListing() {
      if (!walls || !session.peerId) return Promise.resolve(null);
      var text = PREFIX + JSON.stringify({ title: session.title, peerId: session.peerId, started: session.started });
      return walls.publish(text, session.name).then(function (post) {
        if (!post) return null;
        session.postId = post.id;
        session.postDevice = !!post.device;
        session.commentPostId = post.id;
        return post;
      }, function () { return null; });
    }

    function startBeat() {
      if (session.beatTimer) clearInterval(session.beatTimer);
      session.beatTimer = setInterval(function () {
        if (!session.streaming || !session.postId || !walls) return;
        walls.comment(session.postId, BEAT, session.name || 'Guest').catch(function () {});
      }, 120000);
    }

    function end() {
      liveGen++;
      var postId = session.postId;
      if (session.beatTimer) clearInterval(session.beatTimer);
      session.calls.forEach(function (call) { try { call.close(); } catch (e) {} });
      if (session.peer) { try { session.peer.destroy(); } catch (e) {} }
      closeViewer();
      stopStream(session.stream);
      var name = session.name;
      session = blank();
      session.name = name;
      if (postId && walls) walls.remove(postId).catch(function () {});
      if (visible) {
        show(rootEl, footerHtml);
      }
    }

    function viewerStream() {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC || !root.MediaStream) return null;
      try {
        var ctx = new AC();
        var dest = ctx.createMediaStreamDestination();
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(dest);
        osc.start();
        var stream = dest.stream;
        /* The offer has to include video or the host camera has no path back. */
        var canvas = root.document && root.document.createElement('canvas');
        var videoTrack = null;
        if (canvas && canvas.captureStream) {
          canvas.width = 16;
          canvas.height = 16;
          var g = canvas.getContext('2d');
          if (g) { g.fillStyle = '#111'; g.fillRect(0, 0, 16, 16); }
          var captured = canvas.captureStream(5);
          videoTrack = captured.getVideoTracks()[0] || null;
          if (videoTrack) stream.addTrack(videoTrack);
        }
        stream.__cbSilence = { ctx: ctx, osc: osc, canvas: canvas, videoTrack: videoTrack };
        return stream;
      } catch (e) { return null; }
    }

    function watch(id) {
      var item = findCard(id);
      if (!item) return;
      closeViewer();
      session.watching = id;
      session.watchError = '';
      session.remoteStream = null;
      session.comments = [];
      if (item.local) {
        session.commentPostId = session.postId || '';
        renderWatch();
        if (session.commentPostId) loadComments(session.commentPostId);
        return;
      }
      session.commentPostId = item.id;
      if (!item.peerId || typeof root.Peer !== 'function') {
        session.watchError = 'This stream has no peer link, so there is no video to play.';
        renderWatch();
        loadComments(item.id);
        return;
      }
      session.watchError = 'Waiting for the stream to connect.';
      renderWatch();
      loadComments(item.id);
      var peer;
      try { peer = new root.Peer(undefined, { debug: 0 }); }
      catch (e) {
        session.watchError = 'This stream did not connect.';
        renderWatch();
        return;
      }
      session.viewerPeer = peer;
      var silent = viewerStream();
      session.viewerSilent = silent;
      if (!silent) {
        session.watchError = 'This browser could not open a return audio channel, so the call cannot start.';
        renderWatch();
        return;
      }
      peer.on('open', function () {
        if (session.watching !== id) return;
        var call;
        try { call = peer.call(item.peerId, silent); }
        catch (e) { call = null; }
        if (!call) {
          session.watchError = 'This stream did not connect.';
          renderWatch();
          return;
        }
        session.viewerCall = call;
        call.on('stream', function (remote) {
          if (session.watching !== id) return;
          session.remoteStream = remote;
          session.watchError = '';
          renderWatch();
        });
        call.on('error', function () {
          if (session.watching !== id || session.remoteStream) return;
          session.watchError = 'This stream did not connect.';
          renderWatch();
        });
        call.on('close', function () {
          if (session.watching !== id || session.remoteStream) return;
          session.watchError = 'This stream ended.';
          renderWatch();
        });
      });
      peer.on('error', function () {
        if (session.watching !== id || session.remoteStream) return;
        session.watchError = 'This stream did not connect.';
        renderWatch();
      });
    }

    function loadComments(postId) {
      if (!postId || !walls) return;
      walls.commentsFor(postId).then(function (list) {
        if (session.commentPostId !== postId) return;
        session.comments = (list || []).filter(function (c) { return c && c.text !== BEAT; });
        renderComments();
      }, function () {});
    }

    function flushPending() {
      if (!session.commentPostId || !walls || !session.pendingComments.length) return;
      var queued = session.pendingComments.slice();
      session.pendingComments = [];
      queued.forEach(function (text) {
        walls.comment(session.commentPostId, text, session.name || 'Guest').then(function () {
          loadComments(session.commentPostId);
        }, function () {
          session.pendingComments.push(text);
          renderComments();
        });
      });
    }

    function sendComment() {
      var input = document.getElementById('live-comment');
      if (!input) return;
      var text = input.value.trim().slice(0, 180);
      if (!text) return;
      if (hasLink(text)) { toast('A comment cannot contain a link.'); return; }
      if (badText(text)) { toast('That comment is not allowed here. Keep it kind, and no nudity.'); return; }
      var name = session.name || readName();
      input.value = '';
      if (session.commentPostId && walls) {
        walls.comment(session.commentPostId, text, name).then(function () {
          loadComments(session.commentPostId);
        }, function () {
          session.pendingComments.push(text);
          renderComments();
        });
        return;
      }
      session.pendingComments.push(text);
      renderComments();
    }

    function sendServerReport(id, reason, device) {
      if (!walls || device || !id || id === 'local') return Promise.resolve(false);
      var profileStep = walls.ensureProfile ? walls.ensureProfile(session.name || 'Guest') : Promise.resolve(null);
      return profileStep.then(function () {
        var local = null;
        try { local = JSON.parse(localStorage.getItem('cb-vocal-social-v2') || 'null'); } catch (e) { local = null; }
        if (!local || !local.token) return false;
        return fetch(API + '/api/report', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + local.token },
          body: JSON.stringify({ type: 'wall', id: id, reason: reason })
        }).then(function (r) { return !!r.ok; }, function () { return false; });
      }, function () { return false; });
    }

    function report(id, reason) {
      var item = findCard(id) || session.reportFor;
      var hidden = loadHidden();
      var postId = item && item.local ? (item.postId || '') : id;
      if (postId && postId !== 'local') hidden[postId] = reason;
      if (id && id !== 'local') hidden[id] = reason;
      saveHidden(hidden);
      var device = !item || item.local || item.device;
      var serverId = item && item.local ? item.postId : id;
      sendServerReport(serverId, reason, device).then(function (ok) {
        toast(ok ? 'Hidden on this device. A report was sent.' : 'Hidden on this device.');
      });
      session.reportFor = null;
      if (id === 'local' || (item && item.local)) end();
      else {
        if (session.watching === id) {
          closeViewer();
          session.watching = '';
          session.commentPostId = '';
        }
        refresh();
      }
    }

    function linkPeerId() {
      var id = '';
      try { id = new URLSearchParams(location.search).get('watch') || ''; } catch (e) { return ''; }
      if (!/^[A-Za-z0-9]{4,32}$/.test(id)) return '';
      if (session.peerId && id === session.peerId) return '';
      return id;
    }

    function withLink(items) {
      var id = linkPeerId();
      var next = items || [];
      if (!id) return next;
      var card = { id: 'link-' + id, title: 'Live', peerId: id, name: 'Live link', device: false, started: Date.now() };
      next = next.filter(function (item) { return item.peerId !== id && item.id !== card.id; });
      next.unshift(card);
      return next;
    }

    function watchFromUrl() {
      var id = linkPeerId();
      if (!id) return;
      session.listings = withLink(session.listings);
      renderList();
      var cardId = 'link-' + id;
      if (session.watching === cardId && (session.remoteStream || session.viewerPeer)) {
        renderWatch();
        return;
      }
      watch(cardId);
    }

    function refresh() {
      if (!visible || !walls) {
        session.listings = withLink(session.listings);
        renderList();
        return Promise.resolve();
      }
      return walls.feed().then(function (pack) {
        var posts = (pack && pack.posts) || [];
        var hidden = loadHidden();
        var now = Date.now();
        var older = [];
        posts.forEach(function (post) {
          var item = parseListing(post);
          if (!item || hidden[item.id] || !item.peerId) return;
          if (now - item.started > 120000) older.push(item);
        });
        return Promise.all(older.map(function (item) {
          return walls.commentsFor(item.id).then(function (list) {
            return { id: item.id, comments: list || [] };
          }, function () { return { id: item.id, comments: [] }; });
        })).then(function (rows) {
          var byId = {};
          rows.forEach(function (row) { byId[row.id] = row.comments; });
          session.listings = withLink(listingsFrom(posts, now, hidden, byId));
          if (visible) renderList();
        });
      }, function () {
        session.listings = withLink(session.listings);
        if (visible) renderList();
      });
    }

    function onClick(e) {
      var watchBtn = e.target.closest('[data-watch]');
      if (watchBtn) { watch(watchBtn.getAttribute('data-watch')); return; }
      var reportBtn = e.target.closest('[data-report]');
      if (reportBtn) {
        var id = reportBtn.getAttribute('data-report');
        session.reportFor = findCard(id);
        session.watching = id;
        if (id !== 'local') watch(id);
        else renderWatch();
        renderReport();
        return;
      }
      var reasonBtn = e.target.closest('[data-live-reason]');
      if (reasonBtn && session.reportFor) {
        report(session.reportFor.local ? 'local' : session.reportFor.id, reasonBtn.getAttribute('data-live-reason'));
      }
    }

    function wire() {
      var go = document.getElementById('live-go');
      var endBtn = document.getElementById('live-end');
      var clean = document.getElementById('live-clean');
      var view = document.getElementById('view');
      if (go) go.onclick = goLive;
      if (endBtn) endBtn.onclick = function () { end(); };
      var shareBtn = document.getElementById('live-share');
      if (shareBtn) shareBtn.onclick = copyShareLink;
      if (clean && root.CBCleanVocal && root.CBCleanVocal.setOn) {
        clean.onchange = function () { root.CBCleanVocal.setOn(clean.checked); };
      }
      if (view) view.onclick = onClick;
    }

    function show(el, footer) {
      visible = true;
      rootEl = el;
      footerHtml = footer || '';
      if (!session.name) {
        try { session.name = localStorage.getItem(NAME_KEY) || ''; } catch (e) { session.name = ''; }
      }
      el.innerHTML = shell();
      wire();
      attachPreview();
      renderStatus();
      renderList();
      renderWatch();
      watchFromUrl();
      if (session.reportFor) renderReport();
      if (listTimer) clearInterval(listTimer);
      listTimer = setInterval(refresh, 15000);
      if (commentTimer) clearInterval(commentTimer);
      commentTimer = setInterval(function () {
        if (session.commentPostId) loadComments(session.commentPostId);
      }, 4000);
      refresh();
    }

    function hide() {
      visible = false;
      if (listTimer) clearInterval(listTimer);
      if (commentTimer) clearInterval(commentTimer);
      listTimer = null;
      commentTimer = null;
      var view = document.getElementById('view');
      if (view && view.onclick === onClick) view.onclick = null;
    }

    if (root.CBCleanVocal && root.CBCleanVocal.install) root.CBCleanVocal.install();

    return { show: show, hide: hide, end: end, isOn: isOn };
  }

  root.CBTokLive = {
    PREFIX: PREFIX,
    BEAT: BEAT,
    FRESH_MS: FRESH_MS,
    parseListing: parseListing,
    listingsFrom: listingsFrom,
    create: create
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
