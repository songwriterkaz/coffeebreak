/* Phone-sized check: guest post, saved media survives reload, edit, delete, Live tab. */
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const root = path.resolve(__dirname, '../..');
const port = 8765;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

function waitForPort() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    (function ping() {
      const req = http.get({ host: '127.0.0.1', port, path: '/apps/vocal-social-stream/' }, (res) => {
        res.resume();
        resolve();
      });
      req.on('error', () => {
        if (Date.now() - started > 8000) reject(new Error('server did not start'));
        else setTimeout(ping, 150);
      });
    })();
  });
}

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  let browser;
  try {
    await waitForPort();
    browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('dialog', (dialog) => dialog.accept());
    await page.route('https://cb-vocal-social.coffeebreaks.workers.dev/**', (route) => {
      route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"Not found."}' });
    });
    await page.goto('http://127.0.0.1:' + port + '/apps/vocal-social-stream/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#post');
    if ((await page.title()) !== 'Coffeebreak') throw new Error('title is ' + await page.title());
    const banned = await page.locator('body').innerText();
    if (/tiktok|reels/i.test(banned)) throw new Error('platform name on the page');
    if (!(await page.locator('#full-screen').isVisible())) throw new Error('full screen button missing');

    const tokenBefore = await page.evaluate(() => localStorage.getItem('cb-vocal-social-v2'));
    if (tokenBefore) throw new Error('a first visit already had a profile');
    await page.fill('#wall-text', 'First visit note');
    await page.click('#post');
    await page.waitForFunction(() => document.getElementById('news') && document.getElementById('news').innerText.indexOf('First visit note') >= 0);
    const tokenAfter = await page.evaluate(() => localStorage.getItem('cb-vocal-social-v2'));
    if (tokenAfter) throw new Error('posting created a profile token');
    if ((await page.locator('#news-note').innerText()).indexOf('Posted.') !== 0) throw new Error('guest post was not confirmed');

    await page.locator('#news .card', { hasText: 'First visit note' }).getByRole('button', { name: 'Edit' }).click();
    await page.locator('#news textarea').fill('First visit edited');
    await page.locator('#news form.media-edit button').click();
    await page.waitForFunction(() => document.getElementById('news').innerText.indexOf('First visit edited') >= 0);
    await page.locator('#news .card', { hasText: 'First visit edited' }).getByRole('button', { name: 'Delete' }).click();
    await page.waitForFunction(() => document.getElementById('news').innerText.indexOf('First visit edited') < 0);

    await page.fill('#media-caption', 'Practice clip');
    await page.setInputFiles('#file-pick', { name: 'clip.png', mimeType: 'image/png', buffer: png });
    await page.waitForFunction(() => {
      const feed = document.getElementById('saved-feed');
      return feed && feed.innerText.indexOf('Practice clip') >= 0 && feed.innerText.indexOf('Saved on this device') >= 0;
    });
    await page.click('a[data-v="profile"]');
    await page.waitForFunction(() => {
      const grid = document.getElementById('saved-grid');
      return grid && grid.innerText.indexOf('Practice clip') >= 0;
    });
    await page.locator('#saved-grid .thumb').click();
    await page.waitForSelector('#viewer .media-card');
    await page.click('a[data-v="stream"]');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const feed = document.getElementById('saved-feed');
      return feed && feed.innerText.indexOf('Practice clip') >= 0;
    });
    const stored = await page.evaluate(async () => {
      const box = JSON.parse(localStorage.getItem('cb-vss-media-v1') || '{"items":[]}');
      if (!box.items.length) return 0;
      const db = await new Promise((resolve, reject) => {
        const req = indexedDB.open('cb-vss-media');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const blob = await new Promise((resolve, reject) => {
        const tx = db.transaction('files', 'readonly');
        const req = tx.objectStore('files').get(box.items[0].id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      return blob ? blob.size : 0;
    });
    if (!stored) throw new Error('saved file was not in IndexedDB after reload');

    await page.locator('#saved-feed .media-card', { hasText: 'Practice clip' }).getByRole('button', { name: 'Edit' }).click();
    await page.locator('#saved-feed .media-edit input').fill('Practice clip two');
    await page.locator('#saved-feed .media-edit button').click();
    await page.waitForFunction(() => document.getElementById('saved-feed').innerText.indexOf('Practice clip two') >= 0);

    const tooBig = await page.evaluate(async () => {
      const blob = new Blob([new Uint8Array(16)], { type: 'image/png' });
      blob.name = 'big.png';
      try { Object.defineProperty(blob, 'size', { value: 8 * 1024 * 1024 + 8 }); } catch (e) { return 'skip'; }
      try { await window.CBStreamMedia.add(blob, 'too big'); return 'saved'; }
      catch (err) { return err.message; }
    });
    if (tooBig !== 'skip' && !/over 8 MB/.test(tooBig)) throw new Error('image limit message: ' + tooBig);

    await page.locator('#saved-feed .media-card', { hasText: 'Practice clip two' }).getByRole('button', { name: 'Delete' }).click();
    await page.waitForFunction(() => document.getElementById('saved-feed').innerText.indexOf('Practice clip two') < 0);

    await page.click('a[data-v="live"]');
    await page.waitForSelector('#watch-live');
    const src = await page.locator('#watch-live').getAttribute('src');
    if (!src || src.indexOf('https://www.youtube.com/embed/live_stream?channel=UCNuPovMUFJDrl9fhztDgy4w') !== 0) throw new Error('live embed src ' + src);
    const liveText = await page.locator('body').innerText();
    if (liveText.indexOf('Going live to other viewers happens on YouTube') < 0) throw new Error('missing go-live note');
    if (liveText.indexOf('Saved on this device') < 0) throw new Error('missing device chat note');
    if (liveText.indexOf('Your camera is not sent to other people') < 0) throw new Error('chat claims a broadcast');
    await page.fill('#chat-text', 'Hello from this phone');
    await page.locator('#chat-form button').click();
    await page.waitForFunction(() => document.getElementById('chat-log').innerText.indexOf('Hello from this phone') >= 0);
    const imgs = await page.$$eval('img', (els) => els.map((el) => el.getAttribute('src') || ''));
    imgs.forEach((src) => {
      if (src.indexOf('cb-logo.png') >= 0 || src.indexOf('blob:') === 0 || src === '') return;
      throw new Error('unexpected image ' + src);
    });
    if (errors.length) throw new Error(errors.join('\n'));
    console.log('PLAYWRIGHT PASSED');
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
