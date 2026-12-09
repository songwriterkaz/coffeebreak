import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const O = require('./outfits.js');

const NAMES = [
  'Satin robe',
  'Corset top',
  'Babydoll',
  'Silk pyjama set',
  'Stockings and heels',
  'Feather boa',
  'Cherry-print corset',
  'Polka-dot bandana',
  'Leopard-trim jacket',
  'Victory-roll hair piece',
  '1930s bias-cut satin gown',
  'Pink tutu'
];

function mockCtx() {
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fills: 0,
    lowFills: 0,
    _stack: [],
    save() { this._stack.push(this.globalAlpha); },
    restore() { this.globalAlpha = this._stack.length ? this._stack.pop() : 1; },
    fill() { this.fills++; if (this.globalAlpha < 0.92) this.lowFills++; },
    fillRect() { this.fill(); },
    createLinearGradient() { return { addColorStop() {} }; }
  };
  return new Proxy(ctx, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'canvas') return { width: 300, height: 400 };
      return () => {};
    }
  });
}

test('catalogue lists the twelve covering outfits', () => {
  assert.equal(O.OUTFITS.length, 12);
  assert.deepEqual(O.OUTFITS.map(o => o.name), NAMES);
  const ids = new Set(O.OUTFITS.map(o => o.id));
  assert.equal(ids.size, 12);
  for (const o of O.OUTFITS) {
    assert.match(o.tint, /^#[0-9a-fA-F]{6}$/);
    assert.ok(o.bounds.w > 0 && o.bounds.h > 0);
    assert.equal(typeof O.byId(o.id).name, 'string');
  }
});

test('trying on a full look replaces the previous look and keeps add-ons', () => {
  const start = [];
  const robe = O.placeOutfit(start, 'robe');
  assert.equal(start.length, 0);
  assert.deepEqual(robe.placed.map(p => p.id), ['robe']);
  const gown = O.placeOutfit(robe.placed, 'gown');
  assert.deepEqual(gown.placed.map(p => p.id), ['gown']);
  const withBoa = O.placeOutfit(gown.placed, 'boa');
  assert.deepEqual(withBoa.placed.map(p => p.id), ['gown', 'boa']);
  const again = O.placeOutfit(withBoa.placed, 'gown');
  assert.equal(again.selected, 0);
  assert.equal(again.placed.length, 2);
  const cherry = O.placeOutfit(withBoa.placed, 'cherry');
  const corset = O.placeOutfit(cherry.placed, 'corset');
  assert.ok(corset.placed.some(p => p.id === 'corset'));
  assert.ok(!corset.placed.some(p => p.id === 'cherry'));
  assert.ok(corset.placed.some(p => p.id === 'gown'));
  assert.ok(corset.placed.some(p => p.id === 'boa'));
});

test('hit testing uses the outfit bounds', () => {
  const robe = O.byId('robe');
  const item = { id: 'robe', x: 0.5, y: 0.5, scale: 1, rot: 0 };
  assert.equal(O.pointerHits(item, robe, 150, 220, 300, 400), true);
  assert.equal(O.pointerHits(item, robe, 4, 4, 300, 400), false);
});

test('every outfit draws as opaque vector art', () => {
  for (const o of O.OUTFITS) {
    const ctx = mockCtx();
    O.drawOutfit(ctx, o.id, o.tint, 300, 400);
    assert.ok(ctx.fills > 3, o.id + ' should paint fabric');
    assert.equal(ctx.lowFills, 0, o.id + ' stays opaque');
  }
  const mannequin = mockCtx();
  O.drawMannequin(mannequin, 300, 400);
  assert.ok(mannequin.fills > 2);
  assert.equal(mannequin.lowFills, 0);
});

test('outfit requests open a mailto and reject an empty form', () => {
  assert.equal(O.validateRequest({ name: '', email: '', description: '' }), 'Add your name and a description of the outfit.');
  assert.match(O.validateRequest({ name: 'Ada', email: 'not-an-email', description: 'A long robe' }), /email/i);
  assert.equal(O.validateRequest({ name: 'Ada', email: 'ada@example.com', description: 'A floor length satin robe' }), '');
  const url = O.requestMailto({
    name: 'Ada',
    email: 'ada@example.com',
    description: 'A floor length satin robe',
    colours: 'pink and cream',
    notes: 'Size M',
    filename: 'robe-sketch.png'
  });
  assert.ok(url.startsWith('mailto:darkokaz@gmx.com?'));
  assert.ok(url.includes('subject=' + encodeURIComponent('Boudoir Studio outfit request')));
  const body = decodeURIComponent(url.split('body=')[1]);
  assert.match(body, /A floor length satin robe/);
  assert.match(body, /robe-sketch.png/);
  assert.equal(url.includes('!'), false);
});

test('the page shows the outfits panel, request form, and PayID cart', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  assert.match(html, /<section id="outfits" class="on"/);
  assert.match(html, /<button[^>]*data-s="outfits"[^>]*class="on">Outfits<\/button>/);
  assert.match(html, /id="outfitRequest"/);
  assert.match(html, /Request an outfit/);
  assert.match(html, /Requests are reviewed and must be non-nude\./);
  assert.match(html, /Pay by PayID \(Teachers Mutual Bank\): darkokaz@gmx.com/);
  assert.match(html, /id="fs"/);
  assert.match(html, />Full screen</);
  assert.match(html, /src="outfits\.js"/);
  for (const name of NAMES) assert.ok(html.includes(name), name);
  assert.equal(/pay\s?pal|gumroad|itch\.io/i.test(html), false);
  const section = html.slice(html.indexOf('id="outfits"'), html.indexOf('id="cam"'));
  assert.equal(section.includes('!'), false);
});
