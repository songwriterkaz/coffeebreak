import { spawn } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const PORT = 8773;
const DEBUG_PORT = 9349;
const ROOT = new URL('../../', import.meta.url).pathname;
const PAGE = `http://127.0.0.1:${PORT}/apps/coffeebreak-studio/index.html?cbtest=1`;

function start(cmd, args, opts) {
  const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], cwd: opts && opts.cwd });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  child.log = () => log;
  return child;
}

async function waitFor(fn, ms) {
  const startAt = Date.now();
  let last;
  while (Date.now() - startAt < ms) {
    try { return await fn(); } catch (err) { last = err; }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw last || new Error('timed out');
}

function cdp(ws) {
  let n = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const slot = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) slot.reject(new Error(msg.error.message));
      else slot.resolve(msg.result);
    }
  });
  return (method, params) => new Promise((resolve, reject) => {
    const id = ++n;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalText(send, expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails).slice(0, 800));
  return result.result.value;
}

const server = start('python3', ['-m', 'http.server', String(PORT)], { cwd: ROOT });
const chrome = start('google-chrome', [
  '--headless=new',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--remote-debugging-port=' + DEBUG_PORT,
  '--user-data-dir=/tmp/cb-studio-batch-' + process.pid,
  'about:blank',
]);

try {
  await waitFor(async () => {
    const res = await fetch('http://127.0.0.1:' + DEBUG_PORT + '/json/version');
    if (!res.ok) throw new Error('chrome not ready');
    return true;
  }, 15000);
  const created = await fetch('http://127.0.0.1:' + DEBUG_PORT + '/json/new?' + encodeURIComponent(PAGE), { method: 'PUT' });
  if (!created.ok) throw new Error('could not open the studio page ' + created.status + ' ' + await created.text());
  const target = await created.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await once(ws, 'open');
  const send = cdp(ws);
  await send('Runtime.enable');
  await send('Page.enable');
  await waitFor(async () => {
    const ready = await evalText(send, 'window.__cbStudioReady === true');
    if (!ready) throw new Error('studio script has not finished loading');
    return true;
  }, 20000);

  const honest = await evalText(send, `(() => {
    const text = document.body.innerText;
    return {
      limit: document.getElementById('remoteLimit').textContent,
      payid: text.includes('Pay by PayID (Teachers Mutual Bank): darkokaz@gmx.com'),
      logo: !!document.querySelector('img[src*="cb-logo.png"]'),
      subscribe: text.includes('Subscribe to @coffeebreakTVSERIES'),
      stream: text.includes('Stream my music'),
      disclaimer: text.includes('Disclaimer'),
      youtube: !!document.querySelector('a[href*="youtube.com/@coffeebreakTVSERIES"]'),
      tesla: !!document.querySelector('a[href*="tesla.com"]'),
      starlink: !!document.querySelector('a[href*="starlink.com"]'),
    };
  })()`);
  assert.match(honest.limit, /will not make 12,000 remote-quality songs/i);
  assert.equal(honest.payid, true);
  assert.equal(honest.logo, true);
  assert.equal(honest.subscribe, true);
  assert.equal(honest.stream, true);
  assert.equal(honest.disclaimer, true);
  assert.equal(honest.youtube, true);
  assert.equal(honest.tesla, true);
  assert.equal(honest.starlink, true);

  await evalText(send, `(() => {
    sessionStorage.setItem('cbtestMax', '10');
    document.getElementById('batchCount').value = '50';
    document.getElementById('batchGo').click();
    return true;
  })()`);

  const mid = await waitFor(async () => {
    const state = await evalText(send, `(() => ({
      today: document.getElementById('todayCount').textContent,
      batch: document.getElementById('batchStatus').textContent,
      storage: document.getElementById('storageLine').textContent,
    }))()`);
    if (!/Songs made today: 10 \/ 12,000/.test(state.today)) throw new Error('counter ' + state.today);
    if (!/10 done/.test(state.batch) || !/40 queued/.test(state.batch)) throw new Error('batch ' + state.batch);
    return state;
  }, 20000);
  assert.match(mid.storage, /used/);
  assert.match(mid.storage, /free/);

  await evalText(send, `sessionStorage.removeItem('cbtestMax')`);
  await send('Page.reload', { ignoreCache: true });
  await waitFor(async () => {
    const ready = await evalText(send, 'window.__cbStudioReady === true');
    if (!ready) throw new Error('studio did not resume');
    const today = await evalText(send, `document.getElementById('todayCount').textContent`);
    if (today !== 'Songs made today: 50 / 12,000') throw new Error('after reload ' + today);
    const batch = await evalText(send, `document.getElementById('batchStatus').textContent`);
    if (!/50 done/.test(batch) || !/0 queued/.test(batch)) throw new Error('queue ' + batch);
    return true;
  }, 20000);

  await evalText(send, `(() => { window.confirm = () => true; document.getElementById('cleanBtn').click(); return true; })()`);
  const cleaned = await waitFor(async () => {
    const text = await evalText(send, `document.getElementById('cleanMsg').textContent`);
    if (!/Clean up finished/.test(text)) throw new Error('clean ' + text);
    return text;
  }, 15000);
  assert.match(cleaned, /Space freed:/);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const fs = await import('node:fs');
  fs.mkdirSync('/opt/cursor/artifacts', { recursive: true });
  fs.writeFileSync('/opt/cursor/artifacts/studio-batch-cleanup.png', Buffer.from(shot.data, 'base64'));
  console.log(JSON.stringify({ mid, cleaned }, null, 2));
} catch (err) {
  console.error(chrome.log());
  console.error(server.log());
  throw err;
} finally {
  chrome.kill('SIGKILL');
  server.kill('SIGKILL');
}
