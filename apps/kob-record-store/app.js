/* KOB Country Music Record Store. Catalog titles come from the Coffeebreak radio and records lists. */
(function () {
  'use strict';
  var KEY = 'cb-kob-store-v1';
  var PRICE = 10;
  var SONGS = [
    ['Coffee Break', 'Coffeebreak Sessions'],
    ['Coffee', 'Coffeebreak Sessions'],
    ['Coffee Break Ride', 'Coffeebreak Sessions'],
    ['Coffeebreak', 'Coffeebreak Sessions'],
    ['Coffeebreak Moments', 'Coffeebreak Sessions'],
    ['Coffeebreak Grind', 'Coffeebreak Sessions'],
    ['Coffeebreak Car', 'Coffeebreak Sessions'],
    ['Coffeebreak Generator', 'Coffeebreak Sessions'],
    ['Coffeebreak After Dark', 'After Dark'],
    ["I'm Weak You Control My Body Now", 'After Dark'],
    ["KNEE DEEP x You're Already On Your Knees (Mashup)", 'After Dark'],
    ["That's My Naughty Girl (Hip Hop)", 'After Dark'],
    ['Sugar-Coated Fever', 'After Dark'],
    ['Talk Is Cheap', 'After Dark'],
    ['Cinnamon Candy', 'Candy Country'],
    ['Sweet Juices Cotton Candy', 'Candy Country'],
    ['Drip Drip Drip Country', 'Candy Country'],
    ['Kicking Marshmallows Up the Mud', 'Candy Country'],
    ['Fussell St', 'Candy Country'],
    ['A Delicious Disaster', 'Candy Country'],
    ['Restless Engine', 'Restless Engine'],
    ['Salsa Glitch', 'Restless Engine'],
    ['Thunder in My Hands', 'Restless Engine'],
    ["That's My Naughty Girl (Take 1)", 'Naughty Girl'],
    ["That's My Naughty Girl (Take 3)", 'Naughty Girl'],
    ["That's My Naughty Girl (Take 4)", 'Naughty Girl']
  ];
  var FORMATS = ['Single', 'Album', 'Vinyl', 'CD', 'Cassette', 'Merch', 'Bundle', 'Lyric Sheet'];
  var PHYSICAL = { Vinyl: 1, CD: 1, Cassette: 1, Merch: 1, 'Lyric Sheet': 1 };
  /* Real files matched to titles with punctuation ignored. full tracks can be downloaded after unlock. */
  var AUDIO = {
    'coffee-break': { src: '../../records-store/previews/coffee-break.mp3', full: false },
    'coffee': { src: '../../radio/music/coffee.mp3', full: true },
    'coffee-break-ride': { src: '../../records-store/previews/coffee-break-ride.mp3', full: false },
    'coffeebreak': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/coffeebreak.mp3', full: true },
    'coffeebreak-moments': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/coffeebreak-moments.mp3', full: true },
    'coffeebreak-grind': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/coffeebreak-grind.mp3', full: true },
    'coffeebreak-car': { src: '../../records-store/previews/coffeebreak-car.mp3', full: false },
    'coffeebreak-generator': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/coffeebreak-generator.mp3', full: true },
    'coffeebreak-after-dark': { src: '../../records-store/previews/coffeebreak-after-dark.mp3', full: false },
    'i-m-weak-you-control-my-body-now': { src: '../../records-store/previews/im-weak-you-control-my-body-now.mp3', full: false },
    'that-s-my-naughty-girl-hip-hop': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/thats-my-naughty-girl-hip-hop.mp3', full: true },
    'sugar-coated-fever': { src: '../../records-store/previews/sugar-coated-fever.mp3', full: false },
    'talk-is-cheap': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/talk-is-cheap.mp3', full: true },
    'cinnamon-candy': { src: '../../radio/music/cinnamon-candy.mp3', full: true },
    'sweet-juices-cotton-candy': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/sweet-juices-cotton-candy.mp3', full: true },
    'drip-drip-drip-country': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/drip-drip-drip-country.mp3', full: true },
    'kicking-marshmallows-up-the-mud': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/kicking-marshmallows-up-the-mud.mp3', full: true },
    'fussell-st': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/fussell-st.mp3', full: true },
    'a-delicious-disaster': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/a-delicious-disaster.mp3', full: true },
    'restless-engine': { src: 'https://raw.githubusercontent.com/songwriterkaz/coffeebreak/bc40066604cd2d3bc9c75eaf61e4dd75d108c3d4/radio/music/restless-engine.mp3', full: true },
    'salsa-glitch': { src: '../../radio/music/salsa-glitch.mp3', full: true },
    'thunder-in-my-hands': { src: '../../radio/music/thunder-in-my-hands.mp3', full: true },
    'that-s-my-naughty-girl-take-1': { src: '../../records-store/previews/naughty-girl-take-1.mp3', full: false },
    'that-s-my-naughty-girl-take-3': { src: '../../records-store/previews/naughty-girl-take-3.mp3', full: false },
    'that-s-my-naughty-girl-take-4': { src: '../../records-store/previews/naughty-girl-take-4.mp3', full: false }
  };
  var UNLOCK_KEY = 'cb-payid-unlock:apps/kob-record-store';
  var PREVIEW_MAX = 30;
  var FADE_SECS = 2;

  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function songTitle(key) {
    for (var i = 0; i < SONGS.length; i++) if (slug(SONGS[i][0]) === key) return SONGS[i][0];
    return key;
  }
  function isSongProduct(p) {
    if (p.format === 'Album' || p.format === 'Bundle') return false;
    for (var i = 0; i < SONGS.length; i++) if (SONGS[i][0] === p.title) return true;
    return false;
  }
  function readClaim() {
    try {
      var raw = JSON.parse(localStorage.getItem(UNLOCK_KEY) || 'null');
      if (!raw || typeof raw !== 'object') return { songs: {} };
      if (!raw.songs || typeof raw.songs !== 'object') raw.songs = {};
      return raw;
    } catch (e) { return { songs: {} }; }
  }
  function isUnlocked(key) {
    var row = readClaim().songs[key];
    return !!(row && row.unlocked === true && row.paid !== true && row.verified !== true && row.confirmed !== true);
  }
  function unlockSong(key) {
    var claim = readClaim();
    var ref = 'KOB' + key.replace(/[^a-z0-9]/gi, '').slice(0, 10).toUpperCase();
    claim.storeId = 'apps/kob-record-store';
    claim.paid = false;
    claim.verified = false;
    claim.confirmed = false;
    claim.customerClaimsPaid = true;
    claim.reference = ref;
    claim.songs[key] = {
      id: key,
      name: songTitle(key),
      qty: 1,
      unlocked: true,
      paid: false,
      verified: false,
      confirmed: false,
      customerClaimsPaid: true,
      reference: ref,
      storeId: 'apps/kob-record-store'
    };
    localStorage.setItem(UNLOCK_KEY, JSON.stringify(claim));
    document.documentElement.setAttribute('data-cb-payid-unlock', 'apps/kob-record-store');
    try { window.dispatchEvent(new CustomEvent('cb-payid-unlock', { detail: claim.songs[key] })); } catch (e) {}
  }
  function fmtTime(t) {
    t = Math.max(0, Math.floor(t || 0));
    var s = t % 60;
    return Math.floor(t / 60) + ':' + (s < 10 ? '0' : '') + s;
  }
  var player = document.getElementById('song-preview');
  var activeKey = '';
  var wantPlay = false;
  var tickTimer = 0;
  var audioCtx = null;
  var gainNode = null;
  function ensureGraph() {
    if (audioCtx || !player) return;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      audioCtx = new AC();
      var source = audioCtx.createMediaElementSource(player);
      gainNode = audioCtx.createGain();
      gainNode.gain.value = 1;
      source.connect(gainNode);
      gainNode.connect(audioCtx.destination);
    } catch (e) { audioCtx = null; gainNode = null; }
  }
  function setGain(v) {
    if (gainNode) gainNode.gain.value = v;
    else if (player) player.volume = v;
  }
  function previewCap() {
    var d = player && player.duration;
    if (!d || !isFinite(d)) return PREVIEW_MAX;
    return Math.min(PREVIEW_MAX, d);
  }
  function paintPreview() {
    var cap = activeKey ? previewCap() : PREVIEW_MAX;
    var t = activeKey && player ? (player.currentTime || 0) : 0;
    if (t > cap) t = cap;
    var buttons = document.querySelectorAll('[data-play]');
    for (var i = 0; i < buttons.length; i++) {
      var on = wantPlay && buttons[i].getAttribute('data-play') === activeKey;
      buttons[i].textContent = on ? 'Pause preview' : 'Play preview';
      buttons[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    var bars = document.querySelectorAll('[data-bar]');
    for (var j = 0; j < bars.length; j++) {
      var mine = bars[j].getAttribute('data-bar') === activeKey;
      var frac = mine && cap ? t / cap : 0;
      bars[j].style.width = (frac * 100) + '%';
      var meter = bars[j].parentNode;
      if (meter && meter.getAttribute('role') === 'progressbar') {
        meter.setAttribute('aria-valuenow', mine ? String(Math.floor(t)) : '0');
        meter.setAttribute('aria-valuemax', String(Math.round(mine ? cap : PREVIEW_MAX)));
      }
    }
    var times = document.querySelectorAll('[data-time]');
    for (var n = 0; n < times.length; n++) {
      if (times[n].getAttribute('data-time') === activeKey) times[n].textContent = fmtTime(t) + ' / ' + fmtTime(cap);
      else times[n].textContent = '0:00 / 0:30';
    }
  }
  function stopTick() { if (tickTimer) { clearInterval(tickTimer); tickTimer = 0; } }
  function endPreview() {
    wantPlay = false;
    stopTick();
    if (player) { player.pause(); try { player.currentTime = 0; } catch (e) {} }
    setGain(1);
    paintPreview();
  }
  function onTick() {
    if (!wantPlay || !activeKey || !player) { stopTick(); return; }
    var cap = previewCap();
    var t = player.currentTime || 0;
    if (t >= cap - 0.05) { endPreview(); return; }
    var fadeAt = Math.max(0, cap - FADE_SECS);
    setGain(t >= fadeAt ? Math.max(0, (cap - t) / FADE_SECS) : 1);
    paintPreview();
  }
  if (player) {
    player.addEventListener('ended', endPreview);
    player.addEventListener('error', function () { wantPlay = false; stopTick(); paintPreview(); });
  }
  function togglePreview(key) {
    var track = AUDIO[key];
    if (!track || !player) return;
    ensureGraph();
    if (audioCtx && audioCtx.resume) audioCtx.resume();
    if (activeKey === key && wantPlay) {
      player.pause();
      wantPlay = false;
      stopTick();
      paintPreview();
      return;
    }
    if (activeKey !== key) {
      player.pause();
      activeKey = key;
      setGain(1);
      player.src = track.src;
      try { player.currentTime = 0; } catch (e) {}
    }
    var started = player.play();
    wantPlay = true;
    if (started && started.catch) started.catch(function () { wantPlay = false; stopTick(); paintPreview(); });
    if (!tickTimer) tickTimer = setInterval(onTick, 100);
    paintPreview();
  }
  function previewBlock(p) {
    if (!isSongProduct(p)) return '';
    var key = slug(p.title);
    var track = AUDIO[key];
    if (!track) return '<p class="soon">Preview coming soon</p>';
    var html = '<div class="preview"><button type="button" class="btn quiet" data-play="' + esc(key) + '" aria-pressed="false">Play preview</button><div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="30" aria-valuenow="0" aria-label="Preview progress"><i data-bar="' + esc(key) + '"></i></div><span class="ptime" data-time="' + esc(key) + '">0:00 / 0:30</span>';
    if (track.full && isUnlocked(key)) {
      var file = track.src.split('/').pop();
      html += '<a class="btn" download="' + esc(file) + '" href="' + esc(track.src) + '">Download full song</a><p class="soon">Unlocked on this device. Payment is not verified.</p>';
    } else if (track.full) {
      html += '<button type="button" class="btn quiet" data-unlock="' + esc(key) + '">I\'ve paid by PayID, unlock now</button>';
    }
    return html + '</div>';
  }
  var products = [];
  SONGS.forEach(function (pair) {
    products.push({
      id: 'dig-' + slug(pair[0]),
      title: pair[0],
      album: pair[1],
      kind: 'Digital',
      format: 'Single',
      price: PRICE,
      note: 'Digital single. US$' + PRICE + '.'
    });
  });
  ['Coffeebreak Sessions', 'After Dark', 'Candy Country', 'Restless Engine', 'Naughty Girl'].forEach(function (album) {
    products.push({
      id: 'alb-' + slug(album),
      title: album,
      album: album,
      kind: 'Digital',
      format: 'Album',
      price: PRICE,
      note: 'Digital album. US$' + PRICE + '.'
    });
    products.push({
      id: 'bun-' + slug(album),
      title: album + ' bundle',
      album: album,
      kind: 'Physical',
      format: 'Bundle',
      price: PRICE,
      note: 'Pre-order. Album download plus a printed lyric sheet. US$' + PRICE + '.'
    });
  });
  SONGS.forEach(function (pair, i) {
    var format = ['Vinyl', 'CD', 'Cassette', 'Lyric Sheet', 'Merch'][i % 5];
    products.push({
      id: 'phy-' + slug(pair[0]) + '-' + slug(format),
      title: pair[0],
      album: pair[1],
      kind: 'Physical',
      format: format,
      price: PRICE,
      note: 'Pre-order. US$' + PRICE + '. Coffeebreak / KOB.'
    });
  });

  function load() {
    var s = { cart: [], wish: [], kind: '', format: '' };
    try { var raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw) Object.assign(s, raw); } catch (e) {}
    s.cart = Array.isArray(s.cart) ? s.cart : [];
    s.wish = Array.isArray(s.wish) ? s.wish : [];
    return s;
  }
  var state = load();
  function save() { localStorage.setItem(KEY, JSON.stringify({ cart: state.cart, wish: state.wish })); paintCounts(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function byId(id) { for (var i = 0; i < products.length; i++) if (products[i].id === id) return products[i]; return null; }
  function paintCounts() {
    document.getElementById('cart-n').textContent = String(state.cart.length);
    document.getElementById('wish-n').textContent = String(state.wish.length);
  }

  function visible() {
    var q = (document.getElementById('q').value || '').toLowerCase().trim();
    return products.filter(function (p) {
      if (state.kind && p.kind !== state.kind) return false;
      if (state.format && p.format !== state.format) return false;
      if (!q) return true;
      return (p.title + ' ' + p.album + ' ' + p.format + ' ' + p.kind).toLowerCase().indexOf(q) >= 0;
    });
  }
  function renderShelf() {
    var rows = visible();
    var box = document.getElementById('shelf');
    if (!rows.length) { box.innerHTML = '<p>No titles match that search.</p>'; return; }
    box.innerHTML = rows.map(function (p) {
      var wished = state.wish.indexOf(p.id) >= 0;
      return '<article class="item"><div class="disc">' + esc(p.format) + '</div><h3>' + esc(p.title) + '</h3><p>' + esc(p.album) + ' · ' + esc(p.kind) + '</p><p class="price">US$' + p.price.toFixed(2) + (p.kind === 'Physical' ? ' · pre-order' : '') + '</p><p>' + esc(p.note) + '</p>' + previewBlock(p) + '<div class="row"><button type="button" class="btn" data-add="' + esc(p.id) + '">Add to cart</button><button type="button" class="btn quiet" data-wish="' + esc(p.id) + '">' + (wished ? 'In wishlist' : 'Wishlist') + '</button></div></article>';
    }).join('');
    paintPreview();
  }
  function renderFilters() {
    var bits = [{ id: '', label: 'All' }, { id: 'Digital', label: 'Digital' }, { id: 'Physical', label: 'Physical' }];
    var html = bits.map(function (b) {
      return '<button type="button" data-kind="' + b.id + '"' + (state.kind === b.id ? ' class="on"' : '') + '>' + b.label + '</button>';
    }).join('');
    html += FORMATS.map(function (f) {
      return '<button type="button" data-format="' + f + '"' + (state.format === f ? ' class="on"' : '') + '>' + f + '</button>';
    }).join('');
    document.getElementById('filters').innerHTML = html;
  }

  function openDrawer(mode) {
    var drawer = document.getElementById('drawer');
    drawer.hidden = false;
    document.getElementById('drawer-title').textContent = mode === 'wish' ? 'Wishlist' : 'Cart';
    var ids = mode === 'wish' ? state.wish : state.cart;
    var body = document.getElementById('drawer-body');
    if (!ids.length) { body.innerHTML = '<p>Nothing here yet.</p>'; return; }
    var total = 0;
    body.innerHTML = ids.map(function (id) {
      var p = byId(id);
      if (!p) return '';
      if (mode !== 'wish') total += p.price;
      return '<article class="item"><h3>' + esc(p.title) + '</h3><p>' + esc(p.format) + ' · ' + esc(p.kind) + ' · US$' + p.price.toFixed(2) + '</p><button type="button" class="btn quiet" data-remove="' + esc(id) + '" data-mode="' + mode + '">Remove</button></article>';
    }).join('');
    if (mode !== 'wish') {
      var ref = 'KOB' + String(state.cart.join('').length + 1000);
      body.innerHTML += '<section class="panel"><h2>Checkout</h2><p>Total <b>US$' + total.toFixed(2) + '</b></p><p>Pay by PayID (Teachers Mutual Bank): <b>darkokaz@gmx.com</b></p><p>Reference: <b>' + esc(ref) + '</b></p><p>This page does not confirm payment. Send the PayID with that reference, then email darkokaz@gmx.com if you want the order checked.</p></section>';
    }
  }

  document.getElementById('shelf').addEventListener('click', function (ev) {
    var playKey = ev.target.getAttribute && ev.target.getAttribute('data-play');
    var unlockKey = ev.target.getAttribute && ev.target.getAttribute('data-unlock');
    if (playKey) { togglePreview(playKey); return; }
    if (unlockKey) {
      if (!AUDIO[unlockKey] || !AUDIO[unlockKey].full) return;
      unlockSong(unlockKey);
      renderShelf();
      return;
    }
    var add = ev.target.getAttribute && ev.target.getAttribute('data-add');
    var wish = ev.target.getAttribute && ev.target.getAttribute('data-wish');
    if (add) { if (state.cart.indexOf(add) < 0) state.cart.push(add); save(); openDrawer('cart'); }
    if (wish) {
      var i = state.wish.indexOf(wish);
      if (i >= 0) state.wish.splice(i, 1); else state.wish.push(wish);
      save(); renderShelf();
    }
  });
  document.getElementById('filters').addEventListener('click', function (ev) {
    if (ev.target.hasAttribute('data-kind')) { state.kind = ev.target.getAttribute('data-kind'); state.format = ''; }
    if (ev.target.hasAttribute('data-format')) { state.format = state.format === ev.target.getAttribute('data-format') ? '' : ev.target.getAttribute('data-format'); }
    renderFilters(); renderShelf();
  });
  document.getElementById('q').addEventListener('input', renderShelf);
  document.getElementById('open-cart').addEventListener('click', function () { openDrawer('cart'); });
  document.getElementById('open-wish').addEventListener('click', function () { openDrawer('wish'); });
  document.getElementById('drawer-close').addEventListener('click', function () { document.getElementById('drawer').hidden = true; });
  document.getElementById('drawer').addEventListener('click', function (ev) {
    if (ev.target.id === 'drawer') document.getElementById('drawer').hidden = true;
    var id = ev.target.getAttribute && ev.target.getAttribute('data-remove');
    if (!id) return;
    var mode = ev.target.getAttribute('data-mode');
    var list = mode === 'wish' ? state.wish : state.cart;
    var i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    save(); renderShelf(); openDrawer(mode);
  });
  document.getElementById('request-form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var name = document.getElementById('req-name').value.trim();
    var song = document.getElementById('req-song').value.trim();
    var note = document.getElementById('req-note').value.trim();
    var body = 'Name: ' + name + '\nSong: ' + song + '\n\n' + note;
    location.href = 'mailto:darkokaz@gmx.com?subject=' + encodeURIComponent('KOB record store song request: ' + song) + '&body=' + encodeURIComponent(body);
  });

  renderFilters();
  renderShelf();
  paintCounts();
})();
