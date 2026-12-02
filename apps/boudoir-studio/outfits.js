/* Coffeebreak Boudoir Studio outfits.
   Vector canvas garments only: opaque and fully covering. No photos.
   Palette: pink, black, red and cream. */
(function (root) {
  const OUTFITS = [
    { id: 'robe', name: 'Satin robe', tint: '#e7a0b4', group: 'look', layer: 10, bounds: { x: 0.14, y: 0.20, w: 0.72, h: 0.74 } },
    { id: 'corset', name: 'Corset top', tint: '#1c1416', group: 'corset', layer: 30, bounds: { x: 0.16, y: 0.18, w: 0.68, h: 0.46 } },
    { id: 'babydoll', name: 'Babydoll', tint: '#f4b4c4', group: 'look', layer: 10, bounds: { x: 0.18, y: 0.20, w: 0.64, h: 0.62 } },
    { id: 'pyjama', name: 'Silk pyjama set', tint: '#f3e6d4', group: 'look', layer: 10, bounds: { x: 0.14, y: 0.18, w: 0.72, h: 0.74 } },
    { id: 'stockings', name: 'Stockings and heels', tint: '#1c1416', group: 'legs', layer: 20, bounds: { x: 0.20, y: 0.40, w: 0.60, h: 0.54 } },
    { id: 'boa', name: 'Feather boa', tint: '#e85a8c', group: 'neck', layer: 50, bounds: { x: 0.12, y: 0.16, w: 0.76, h: 0.24 } },
    { id: 'cherry', name: 'Cherry-print corset', tint: '#b4233a', group: 'corset', layer: 30, bounds: { x: 0.16, y: 0.18, w: 0.68, h: 0.46 } },
    { id: 'bandana', name: 'Polka-dot bandana', tint: '#e7a0b4', group: 'head', layer: 60, bounds: { x: 0.26, y: 0.03, w: 0.48, h: 0.20 } },
    { id: 'jacket', name: 'Leopard-trim jacket', tint: '#1c1416', group: 'jacket', layer: 40, bounds: { x: 0.12, y: 0.18, w: 0.76, h: 0.56 } },
    { id: 'rolls', name: 'Victory-roll hair piece', tint: '#2a1c1e', group: 'hair', layer: 61, bounds: { x: 0.18, y: 0.02, w: 0.64, h: 0.22 } },
    { id: 'gown', name: '1930s bias-cut satin gown', tint: '#e8b4b8', group: 'look', layer: 10, bounds: { x: 0.10, y: 0.18, w: 0.80, h: 0.78 } },
    { id: 'tutu', name: 'Pink tutu', tint: '#f2a0c0', group: 'look', layer: 10, bounds: { x: 0.12, y: 0.16, w: 0.76, h: 0.76 } }
  ];

  function byId(id) {
    for (let i = 0; i < OUTFITS.length; i++) if (OUTFITS[i].id === id) return OUTFITS[i];
    return null;
  }

  function hexToRgb(hex) {
    let h = String(hex || '#e7a0b4').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    const n = parseInt(h, 16);
    if (!isFinite(n) || h.length < 6) return [231, 160, 180];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    const c = function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); };
    return '#' + c(r) + c(g) + c(b);
  }

  function shade(hex, amt) {
    const rgb = hexToRgb(hex);
    const t = amt < 0 ? 0 : 255;
    const p = Math.min(1, Math.abs(amt));
    return rgbToHex(rgb[0] + (t - rgb[0]) * p, rgb[1] + (t - rgb[1]) * p, rgb[2] + (t - rgb[2]) * p);
  }

  function palette(tint) {
    const main = tint || '#e7a0b4';
    return {
      main: main,
      dark: shade(main, -0.38),
      mid: shade(main, -0.16),
      light: shade(main, 0.42),
      cream: '#f6eadc',
      creamDark: '#e4d0b8',
      black: '#1a1214',
      red: '#b4233a',
      pink: '#e7a0b4'
    };
  }

  function contrastDot(main) {
    const rgb = hexToRgb(main);
    const lum = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    return lum > 170 ? '#1a1214' : '#f6eadc';
  }

  function map(w, h) {
    return { w: w, h: h, X: function (v) { return v / 100 * w; }, Y: function (v) { return v / 140 * h; } };
  }

  function bodyPath(ctx, m, pts) {
    ctx.beginPath();
    ctx.moveTo(m.X(pts[0][0]), m.Y(pts[0][1]));
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (p.length === 2) ctx.lineTo(m.X(p[0]), m.Y(p[1]));
      else if (p.length === 4) ctx.quadraticCurveTo(m.X(p[0]), m.Y(p[1]), m.X(p[2]), m.Y(p[3]));
      else ctx.bezierCurveTo(m.X(p[0]), m.Y(p[1]), m.X(p[2]), m.Y(p[3]), m.X(p[4]), m.Y(p[5]));
    }
    ctx.closePath();
  }

  function paint(ctx, m, pts, fill, edge) {
    bodyPath(ctx, m, pts);
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = Math.max(1, m.w * 0.004);
      ctx.stroke();
    }
  }

  function limb(ctx, m, x1, y1, cx, cy, x2, y2, color, thick) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = m.w * thick;
    ctx.beginPath();
    ctx.moveTo(m.X(x1), m.Y(y1));
    ctx.quadraticCurveTo(m.X(cx), m.Y(cy), m.X(x2), m.Y(y2));
    ctx.stroke();
    ctx.restore();
  }

  function satin(ctx, m, x0, y0, x1, y1, a, b) {
    const g = ctx.createLinearGradient(m.X(x0), m.Y(y0), m.X(x1), m.Y(y1));
    g.addColorStop(0, a);
    g.addColorStop(0.45, b);
    g.addColorStop(1, a);
    return g;
  }

  function sheen(ctx, m, x1, y1, x2, y2, color) {
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, m.w * 0.014);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(m.X(x1), m.Y(y1));
    ctx.quadraticCurveTo(m.X((x1 + x2) / 2 + 3), m.Y((y1 + y2) / 2), m.X(x2), m.Y(y2));
    ctx.stroke();
    ctx.restore();
  }

  function bow(ctx, m, x, y, color, s) {
    s = s || 4;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(m.X(x - s * 0.7), m.Y(y), m.X(s * 0.72), m.Y(s * 0.42), -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(m.X(x + s * 0.7), m.Y(y), m.X(s * 0.72), m.Y(s * 0.42), 0.4, 0, Math.PI * 2);
    ctx.fill();
    paint(ctx, m, [[x - 0.3, y], [x + 0.8, y + 0.2], [x - 1.1, y + s * 1.15], [x - 2.1, y + s]], color);
    paint(ctx, m, [[x, y + 0.2], [x + 1.1, y + 0.4], [x + 2.3, y + s * 1.2], [x + 1.1, y + s * 0.95]], color);
    ctx.beginPath();
    ctx.arc(m.X(x), m.Y(y), m.X(s * 0.26), 0, Math.PI * 2);
    ctx.fillStyle = shade(color, -0.25);
    ctx.fill();
  }

  function flower(ctx, m, x, y, color, s) {
    ctx.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(m.X(x + Math.cos(a) * s), m.Y(y + Math.sin(a) * s * 0.75), m.X(s * 0.7), m.Y(s * 0.42), a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(m.X(x), m.Y(y), m.X(s * 0.42), 0, Math.PI * 2);
    ctx.fillStyle = '#f6eadc';
    ctx.fill();
  }

  function drawMannequin(ctx, w, h) {
    const m = map(w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#4a3032');
    g.addColorStop(1, '#140e0c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#4a3428';
    ctx.lineWidth = Math.max(4, w * 0.018);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(m.X(50), m.Y(98));
    ctx.lineTo(m.X(50), m.Y(132));
    ctx.stroke();
    ctx.fillStyle = '#2c241c';
    ctx.beginPath();
    ctx.ellipse(m.X(50), m.Y(133), m.X(16), m.Y(3.2), 0, 0, Math.PI * 2);
    ctx.fill();
    const cloth = '#f3e6d4';
    const seam = '#d9c4ae';
    ctx.fillStyle = cloth;
    ctx.beginPath();
    ctx.ellipse(m.X(50), m.Y(15), m.X(9), m.Y(11), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = seam;
    ctx.lineWidth = Math.max(1, w * 0.004);
    ctx.beginPath();
    ctx.moveTo(m.X(50), m.Y(5));
    ctx.lineTo(m.X(50), m.Y(25));
    ctx.stroke();
    paint(ctx, m, [[46, 24], [54, 24], [55, 36], [45, 36]], cloth, seam);
    ctx.beginPath();
    ctx.moveTo(m.X(32), m.Y(36));
    ctx.quadraticCurveTo(m.X(26), m.Y(50), m.X(36), m.Y(64));
    ctx.quadraticCurveTo(m.X(30), m.Y(82), m.X(33), m.Y(98));
    ctx.lineTo(m.X(67), m.Y(98));
    ctx.quadraticCurveTo(m.X(70), m.Y(82), m.X(64), m.Y(64));
    ctx.quadraticCurveTo(m.X(74), m.Y(50), m.X(68), m.Y(36));
    ctx.quadraticCurveTo(m.X(50), m.Y(30), m.X(32), m.Y(36));
    ctx.fillStyle = cloth;
    ctx.fill();
    ctx.strokeStyle = seam;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(m.X(50), m.Y(34));
    ctx.quadraticCurveTo(m.X(50), m.Y(66), m.X(50), m.Y(96));
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(m.X(50), m.Y(27), m.X(3.2), m.Y(1.1), 0, 0, Math.PI * 2);
    ctx.fillStyle = '#c4b09a';
    ctx.fill();
  }

  function drawRobe(ctx, m, c) {
    const fill = satin(ctx, m, 30, 30, 80, 130, c.light, c.main);
    limb(ctx, m, 32, 38, 16, 70, 22, 100, c.main, 0.09);
    limb(ctx, m, 68, 38, 84, 70, 78, 100, c.mid, 0.09);
    paint(ctx, m, [[30, 36], [70, 36], [78, 70, 80, 130], [20, 130], [22, 70, 30, 36]], fill, c.dark);
    paint(ctx, m, [[48, 40], [68, 38], [74, 80, 62, 130], [44, 130]], c.mid, c.dark);
    paint(ctx, m, [[44, 32], [50, 42], [47, 44], [34, 36]], c.light, c.dark);
    paint(ctx, m, [[56, 32], [66, 36], [53, 44], [50, 42]], c.main, c.dark);
    paint(ctx, m, [[30, 72], [70, 72], [72, 78], [28, 78]], c.dark);
    bow(ctx, m, 50, 74, c.pink, 3.4);
    sheen(ctx, m, 38, 44, 34, 124, c.light);
  }

  function drawBlouse(ctx, m, c) {
    limb(ctx, m, 34, 36, 16, 58, 22, 78, c.cream, 0.075);
    limb(ctx, m, 66, 36, 84, 58, 78, 78, c.creamDark, 0.075);
    paint(ctx, m, [[40, 30], [60, 30], [62, 36], [38, 36]], c.cream, c.creamDark);
    paint(ctx, m, [[32, 34], [68, 34], [72, 50, 66, 80], [34, 80], [28, 50, 32, 34]], c.cream, c.creamDark);
  }

  function drawCorsetPanel(ctx, m, c, cherries) {
    drawBlouse(ctx, m, c);
    const fill = satin(ctx, m, 36, 42, 64, 72, c.light, c.main);
    paint(ctx, m, [[36, 42], [64, 42], [66, 48, 60, 72], [40, 72], [34, 48, 36, 42]], fill, c.dark);
    ctx.strokeStyle = c.dark;
    ctx.lineWidth = Math.max(1, m.w * 0.004);
    for (let i = 0; i < 5; i++) {
      const x = 42 + i * 4;
      ctx.beginPath();
      ctx.moveTo(m.X(x), m.Y(44));
      ctx.quadraticCurveTo(m.X(x + (i - 2) * 0.3), m.Y(58), m.X(x), m.Y(70));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(m.X(50), m.Y(43));
    ctx.lineTo(m.X(50), m.Y(71));
    ctx.stroke();
    ctx.fillStyle = c.light;
    for (let y = 46; y <= 68; y += 4) {
      ctx.beginPath();
      ctx.arc(m.X(50), m.Y(y), Math.max(1, m.w * 0.006), 0, Math.PI * 2);
      ctx.fill();
    }
    if (cherries) {
      [[45, 50], [55, 52], [50, 58], [43, 64], [57, 64]].forEach(function (p) {
        cherry(ctx, m, p[0], p[1], c);
      });
    }
    sheen(ctx, m, 42, 46, 40, 68, c.light);
  }

  function cherry(ctx, m, x, y, c) {
    ctx.fillStyle = '#b4233a';
    ctx.beginPath();
    ctx.arc(m.X(x - 1.3), m.Y(y), m.X(1.25), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(m.X(x + 1.3), m.Y(y + 0.3), m.X(1.25), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = c.black;
    ctx.lineWidth = Math.max(1, m.w * 0.004);
    ctx.beginPath();
    ctx.moveTo(m.X(x - 1.1), m.Y(y - 1));
    ctx.quadraticCurveTo(m.X(x), m.Y(y - 3.1), m.X(x + 1.2), m.Y(y - 0.6));
    ctx.stroke();
  }

  function drawBabydoll(ctx, m, c) {
    const fill = satin(ctx, m, 30, 34, 70, 112, c.light, c.main);
    paint(ctx, m, [
      [34, 36], [42, 32, 50, 40], [58, 32, 66, 36],
      [70, 44, 76, 110], [24, 110], [30, 44, 34, 36]
    ], fill, c.dark);
    ctx.fillStyle = c.main;
    ctx.beginPath();
    ctx.ellipse(m.X(30), m.Y(40), m.X(7), m.Y(4.2), -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(m.X(70), m.Y(40), m.X(7), m.Y(4.2), 0.4, 0, Math.PI * 2);
    ctx.fill();
    paint(ctx, m, [[32, 56], [68, 56], [70, 60], [30, 60]], c.dark);
    bow(ctx, m, 50, 57, c.cream, 3);
    ctx.fillStyle = c.light;
    for (let x = 28; x <= 74; x += 6) {
      ctx.beginPath();
      ctx.ellipse(m.X(x), m.Y(110), m.X(3.4), m.Y(2.2), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    sheen(ctx, m, 42, 44, 38, 104, c.light);
  }

  function drawPyjama(ctx, m, c) {
    const cloth = satin(ctx, m, 28, 30, 76, 120, c.light, c.main);
    paint(ctx, m, [[34, 80], [50, 78], [50, 126], [32, 126]], cloth, c.dark);
    paint(ctx, m, [[50, 78], [66, 80], [68, 126], [50, 126]], c.mid, c.dark);
    limb(ctx, m, 34, 38, 18, 64, 26, 90, c.main, 0.065);
    limb(ctx, m, 66, 38, 82, 64, 74, 90, c.mid, 0.065);
    paint(ctx, m, [[30, 32], [70, 32], [74, 50, 66, 88], [34, 88], [26, 50, 30, 32]], cloth, c.dark);
    paint(ctx, m, [[44, 32], [56, 32], [54, 40], [46, 40]], c.light, c.dark);
    ctx.strokeStyle = '#e7a0b4';
    ctx.lineWidth = Math.max(2, m.w * 0.008);
    ctx.beginPath();
    ctx.moveTo(m.X(50), m.Y(40));
    ctx.lineTo(m.X(50), m.Y(76));
    ctx.stroke();
    ctx.fillStyle = c.dark;
    for (let y = 44; y <= 72; y += 6) {
      ctx.beginPath();
      ctx.arc(m.X(50), m.Y(y), Math.max(1.2, m.w * 0.007), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#e7a0b4';
    ctx.beginPath();
    ctx.moveTo(m.X(40), m.Y(78));
    ctx.lineTo(m.X(40), m.Y(124));
    ctx.moveTo(m.X(60), m.Y(78));
    ctx.lineTo(m.X(60), m.Y(124));
    ctx.stroke();
  }

  function heel(ctx, m, x, y, color) {
    paint(ctx, m, [[x - 6, y], [x + 7, y + 0.4], [x + 7.2, y + 4.2], [x - 6.2, y + 4.4]], color, shade(color, -0.3));
    paint(ctx, m, [[x - 5.2, y + 4], [x - 3.1, y + 4], [x - 3.3, y + 8.2], [x - 6.2, y + 8.2]], shade(color, -0.15));
    paint(ctx, m, [[x - 7, y + 4.2], [x + 7.4, y + 4.2], [x + 7.4, y + 5.6], [x - 7, y + 5.6]], shade(color, -0.35));
  }

  function drawStockings(ctx, m, c) {
    paint(ctx, m, [[40, 100], [48, 98], [49, 120], [37, 120]], c.main, c.dark);
    paint(ctx, m, [[52, 98], [60, 100], [63, 120], [51, 120]], c.mid, c.dark);
    const skirt = satin(ctx, m, 30, 64, 74, 104, '#f6eadc', '#e7d3bc');
    paint(ctx, m, [[34, 64], [66, 64], [76, 104], [24, 104]], skirt, '#c4b09a');
    paint(ctx, m, [[36, 64], [64, 64], [66, 68], [34, 68]], '#e7a0b4');
    heel(ctx, m, 42, 118, c.main);
    heel(ctx, m, 58, 118, c.main);
  }

  function drawBoa(ctx, m, c) {
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      pts.push([16 + t * 68, 30 + Math.sin(t * Math.PI) * 8]);
    }
    pts.push([24, 40], [30, 46], [76, 40], [70, 46]);
    pts.forEach(function (p, n) {
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.ellipse(m.X(p[0] + (k - 2) * 1.15), m.Y(p[1] + (k % 2) * 1.3), m.X(3.3), m.Y(2.1), k + n, 0, Math.PI * 2);
        ctx.fillStyle = k % 2 ? c.light : (k === 4 ? c.dark : c.main);
        ctx.fill();
      }
    });
  }

  function drawBandana(ctx, m, c) {
    const shape = [[32, 14], [50, 6], [68, 14], [64, 24], [50, 22], [36, 24]];
    paint(ctx, m, shape, c.main, c.dark);
    ctx.save();
    bodyPath(ctx, m, shape);
    ctx.clip();
    ctx.fillStyle = contrastDot(c.main);
    for (let y = 6; y <= 26; y += 4) {
      for (let x = 32; x <= 70; x += 4) {
        ctx.beginPath();
        ctx.arc(m.X(x + (y % 8 === 0 ? 0 : 2)), m.Y(y), Math.max(1.1, m.w * 0.008), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    bow(ctx, m, 70, 18, c.main, 2.4);
  }

  function spots(ctx, m, pts) {
    ctx.save();
    bodyPath(ctx, m, pts);
    ctx.clip();
    const marks = [[0.2, 0.3, 1.2], [0.55, 0.7, 0.9], [0.4, 0.15, 0.7], [0.78, 0.42, 1], [0.15, 0.72, 0.65], [0.62, 0.28, 0.55]];
    let minX = 100, minY = 140, maxX = 0, maxY = 0;
    pts.forEach(function (p) {
      const x = p[p.length - 2], y = p[p.length - 1];
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    });
    marks.forEach(function (mk, i) {
      ctx.beginPath();
      ctx.ellipse(m.X(minX + mk[0] * (maxX - minX)), m.Y(minY + mk[1] * (maxY - minY)), m.X(mk[2]), m.Y(mk[2] * 0.65), i, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? '#1a1214' : '#e7a0b4';
      ctx.fill();
    });
    ctx.restore();
  }

  function drawJacket(ctx, m, c) {
    limb(ctx, m, 32, 36, 14, 62, 22, 86, c.main, 0.1);
    limb(ctx, m, 68, 36, 86, 62, 78, 86, c.mid, 0.1);
    const fill = satin(ctx, m, 24, 32, 78, 100, c.light, c.main);
    paint(ctx, m, [[28, 34], [72, 34], [80, 60, 74, 100], [26, 100], [20, 60, 28, 34]], fill, c.dark);
    const leftLap = [[40, 34], [50, 36], [46, 70], [36, 48]];
    const rightLap = [[60, 34], [50, 36], [54, 70], [64, 48]];
    paint(ctx, m, leftLap, c.cream, c.creamDark);
    paint(ctx, m, rightLap, c.cream, c.creamDark);
    spots(ctx, m, leftLap);
    spots(ctx, m, rightLap);
    paint(ctx, m, [[16, 82], [28, 82], [28, 90], [16, 90]], c.cream);
    paint(ctx, m, [[72, 82], [84, 82], [84, 90], [72, 90]], c.cream);
    spots(ctx, m, [[16,5, 82.5], [27.5, 82.5], [27.5, 89.5], [16.5, 89.5]]);
    spots(ctx, m, [[72.5, 82.5], [83.5, 82.5], [83.5, 89.5], [72.5, 89.5]]);
    ctx.fillStyle = c.light;
    ctx.beginPath();
    ctx.arc(m.X(50), m.Y(62), Math.max(1.5, m.w * 0.01), 0, Math.PI * 2);
    ctx.fill();
  }

  function roll(ctx, m, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(m.X(x), m.Y(y), m.X(r), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(color, 0.4);
    ctx.lineWidth = Math.max(1, m.w * 0.007);
    ctx.beginPath();
    ctx.arc(m.X(x), m.Y(y), m.X(r * 0.55), 0.3, 4.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(m.X(x), m.Y(y), m.X(r * 0.22), 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawRolls(ctx, m, c) {
    ctx.fillStyle = c.main;
    ctx.beginPath();
    ctx.ellipse(m.X(50), m.Y(13), m.X(10), m.Y(8), 0, Math.PI, Math.PI * 2);
    ctx.fill();
    roll(ctx, m, 36, 16, 6.2, c.main);
    roll(ctx, m, 64, 16, 6.2, c.dark);
    ctx.fillStyle = c.mid;
    ctx.beginPath();
    ctx.ellipse(m.X(50), m.Y(12), m.X(6), m.Y(4), 0, Math.PI, Math.PI * 2);
    ctx.fill();
    flower(ctx, m, 50, 8, '#e7a0b4', 2.2);
  }

  function drawGown(ctx, m, c) {
    const fill = satin(ctx, m, 24, 28, 76, 132, c.light, c.main);
    paint(ctx, m, [[34, 34], [18, 46], [16, 86], [30, 84], [32, 48]], fill, c.dark);
    paint(ctx, m, [[66, 34], [82, 46], [84, 86], [70, 84], [68, 48]], c.mid, c.dark);
    paint(ctx, m, [
      [30, 32], [70, 32],
      [76, 52, 72, 84], [80, 104, 84, 132], [16, 132],
      [20, 104, 28, 84], [24, 52, 30, 32]
    ], fill, c.dark);
    paint(ctx, m, [[40, 28], [60, 28], [58, 36], [42, 36]], c.light, c.dark);
    paint(ctx, m, [[38, 76], [62, 76], [64, 82], [36, 82]], c.dark);
    sheen(ctx, m, 46, 40, 40, 126, c.light);
    sheen(ctx, m, 58, 52, 64, 120, c.light);
  }

  function drawTutu(ctx, m, c) {
    paint(ctx, m, [[38, 86], [62, 86], [64, 126], [36, 126]], c.dark, shade(c.dark, -0.2));
    ctx.strokeStyle = shade(c.dark, -0.25);
    ctx.lineWidth = Math.max(1, m.w * 0.004);
    ctx.beginPath();
    ctx.moveTo(m.X(50), m.Y(90));
    ctx.lineTo(m.X(50), m.Y(124));
    ctx.stroke();
    limb(ctx, m, 34, 36, 20, 58, 28, 82, c.main, 0.05);
    limb(ctx, m, 66, 36, 80, 58, 72, 82, c.mid, 0.05);
    const body = satin(ctx, m, 28, 30, 72, 92, c.light, c.main);
    paint(ctx, m, [[28, 30], [72, 30], [78, 52, 70, 92], [30, 92], [22, 52, 28, 30]], body, c.dark);
    paint(ctx, m, [[40, 26], [60, 26], [58, 34], [42, 34]], c.light, c.dark);
    [0, 1, 2, 3].forEach(function (i) {
      ctx.beginPath();
      ctx.ellipse(m.X(50), m.Y(82 + i * 2.2), m.X(24 - i * 2), m.Y(6.2 - i * 0.35), 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? c.light : c.main;
      ctx.fill();
      ctx.strokeStyle = c.dark;
      ctx.lineWidth = Math.max(1, m.w * 0.004);
      ctx.stroke();
    });
    bow(ctx, m, 50, 80, c.cream, 2.4);
  }

  const DRAWS = {
    robe: drawRobe,
    corset: function (ctx, m, c) { drawCorsetPanel(ctx, m, c, false); },
    babydoll: drawBabydoll,
    pyjama: drawPyjama,
    stockings: drawStockings,
    boa: drawBoa,
    cherry: function (ctx, m, c) { drawCorsetPanel(ctx, m, c, true); },
    bandana: drawBandana,
    jacket: drawJacket,
    rolls: drawRolls,
    gown: drawGown,
    tutu: drawTutu
  };

  function drawOutfit(ctx, id, tint, w, h) {
    const fn = DRAWS[id];
    if (!fn) return;
    fn(ctx, map(w, h), palette(tint));
  }

  function placeOutfit(placed, id) {
    const spec = byId(id);
    if (!spec) return { placed: placed.slice(), selected: -1 };
    const idx = placed.findIndex(function (p) { return p.id === id; });
    if (idx >= 0) return { placed: placed.slice(), selected: idx };
    const next = placed.filter(function (p) {
      const o = byId(p.id);
      return !spec.group || !o || o.group !== spec.group;
    }).concat([{ id: spec.id, x: 0.5, y: 0.5, scale: 1, rot: 0, tint: spec.tint }]);
    return { placed: next, selected: next.length - 1 };
  }

  function pointerHits(item, spec, px, py, w, h) {
    if (!item || !spec || !spec.bounds) return false;
    const scale = item.scale || 1;
    const cx = item.x * w;
    const cy = item.y * h;
    const dx = px - cx;
    const dy = py - cy;
    const cos = Math.cos(-(item.rot || 0));
    const sin = Math.sin(-(item.rot || 0));
    const lx = (dx * cos - dy * sin) / scale + w / 2;
    const ly = (dx * sin + dy * cos) / scale + h / 2;
    const b = spec.bounds;
    return lx >= b.x * w && lx <= (b.x + b.w) * w && ly >= b.y * h && ly <= (b.y + b.h) * h;
  }

  function clean(s) {
    return String(s || '').replace(/[\r\n]+/g, ' ').trim();
  }

  function validateRequest(f) {
    if (!f || !clean(f.name) || !clean(f.description)) return 'Add your name and a description of the outfit.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(f.email))) return 'Add an email address so the reply can reach you.';
    return '';
  }

  function requestMailto(f) {
    f = f || {};
    const body = [
      'Name: ' + clean(f.name),
      'Email: ' + clean(f.email),
      'Outfit: ' + String(f.description || '').trim(),
      'Colours: ' + clean(f.colours || f.colors),
      'Size and notes: ' + String(f.notes || '').trim(),
      'Reference image filename: ' + (clean(f.filename) || '(none)')
    ].join('\n');
    return 'mailto:darkokaz@gmx.com?subject=' + encodeURIComponent('Boudoir Studio outfit request') + '&body=' + encodeURIComponent(body);
  }

  const API = {
    OUTFITS: OUTFITS,
    byId: byId,
    shade: shade,
    palette: palette,
    drawMannequin: drawMannequin,
    drawOutfit: drawOutfit,
    placeOutfit: placeOutfit,
    pointerHits: pointerHits,
    validateRequest: validateRequest,
    requestMailto: requestMailto
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.CBOutfits = API;

  function mount() {
    const O = API;
    const cv = document.getElementById('outfitCv');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    let placed = O.placeOutfit([], 'robe').placed;
    let selected = 0;
    let photo = null;
    let drag = null;
    const sprites = new Map();

    function ordered() {
      return placed.map(function (p, i) { return { p: p, i: i }; }).sort(function (a, b) {
        return (O.byId(a.p.id).layer - O.byId(b.p.id).layer) || (a.i - b.i);
      });
    }

    function sprite(p, w, h) {
      const key = p.id + '|' + p.tint + '|' + w + '|' + h;
      let c = sprites.get(key);
      if (!c) {
        c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        O.drawOutfit(c.getContext('2d'), p.id, p.tint, w, h);
        sprites.set(key, c);
        if (sprites.size > 80) sprites.delete(sprites.keys().next().value);
      }
      return c;
    }

    function drawCover(context, img, w, h) {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) return;
      const s = Math.max(w / iw, h / ih);
      const dw = iw * s;
      const dh = ih * s;
      context.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    }

    function strokeBounds(context, item, w, h) {
      const b = O.byId(item.id).bounds;
      const pts = [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]];
      const cos = Math.cos(item.rot || 0);
      const sin = Math.sin(item.rot || 0);
      context.beginPath();
      pts.forEach(function (p, n) {
        const x = (p[0] - 0.5) * w * item.scale;
        const y = (p[1] - 0.5) * h * item.scale;
        const rx = item.x * w + x * cos - y * sin;
        const ry = item.y * h + x * sin + y * cos;
        if (n === 0) context.moveTo(rx, ry);
        else context.lineTo(rx, ry);
      });
      context.closePath();
      context.strokeStyle = '#d9c08c';
      context.lineWidth = Math.max(2, w * 0.004);
      context.setLineDash([8, 6]);
      context.stroke();
      context.setLineDash([]);
    }

    function renderAt(context, w, h, ui) {
      if (photo) {
        context.fillStyle = '#140e0c';
        context.fillRect(0, 0, w, h);
        drawCover(context, photo, w, h);
      } else O.drawMannequin(context, w, h);
      ordered().forEach(function (row) {
        const p = row.p;
        context.save();
        context.translate(p.x * w, p.y * h);
        context.rotate(p.rot || 0);
        context.scale(p.scale, p.scale);
        context.drawImage(sprite(p, w, h), -w / 2, -h / 2);
        context.restore();
      });
      if (ui && placed[selected]) strokeBounds(context, placed[selected], w, h);
    }

    function render() {
      renderAt(ctx, cv.width, cv.height, true);
      mark();
      status();
    }

    function status() {
      const el = document.getElementById('outfitStatus');
      if (!el) return;
      const where = photo ? 'Placed on your photo.' : 'No photo yet, so this is the studio mannequin.';
      const worn = placed.map(function (p) { return O.byId(p.id).name; }).join(', ') || 'Nothing on yet.';
      el.textContent = where + ' Wearing: ' + worn + '. Drag to move. Scale and rotate, then save.';
    }

    function mark() {
      const on = {};
      placed.forEach(function (p) { on[p.id] = true; });
      document.querySelectorAll('#outfitGrid .othumb').forEach(function (b) {
        b.classList.toggle('on', !!on[b.dataset.id]);
        b.setAttribute('aria-pressed', on[b.dataset.id] ? 'true' : 'false');
      });
      const item = placed[selected];
      const scale = document.getElementById('outfitScale');
      const rot = document.getElementById('outfitRotate');
      const tint = document.getElementById('outfitTint');
      const pick = document.getElementById('outfitPick');
      const off = document.getElementById('outfitOff');
      if (scale) scale.disabled = !item;
      if (rot) rot.disabled = !item;
      if (tint) tint.disabled = !item;
      if (off) off.disabled = !item;
      if (!item) {
        if (pick) pick.textContent = 'None selected';
        return;
      }
      if (scale) scale.value = String(Math.round(item.scale * 100));
      if (rot) rot.value = String(Math.round((item.rot || 0) * 180 / Math.PI));
      if (tint) tint.value = item.tint;
      if (pick) pick.textContent = O.byId(item.id).name;
    }

    function fit() {
      const stage = document.getElementById('outfitStage');
      let w = stage ? stage.clientWidth : 0;
      if (w < 40) w = Math.min((window.innerWidth || 360) - 24, 520);
      w = Math.max(240, Math.floor(w));
      const h = Math.round(w * 4 / 3);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (cv.width === pw && cv.height === ph) return;
      cv.width = pw;
      cv.height = ph;
      cv.style.width = w + 'px';
      cv.style.height = h + 'px';
      render();
    }

    function setPhoto(src) {
      photo = src || null;
      render();
    }

    function localPoint(e) {
      const r = cv.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * cv.width / r.width,
        y: (e.clientY - r.top) * cv.height / r.height
      };
    }

    function hitIndex(x, y) {
      const rows = ordered();
      for (let n = rows.length - 1; n >= 0; n--) {
        const p = rows[n].p;
        if (O.pointerHits(p, O.byId(p.id), x, y, cv.width, cv.height)) return rows[n].i;
      }
      return -1;
    }

    function tryOn(id) {
      const next = O.placeOutfit(placed, id);
      placed = next.placed;
      selected = next.selected;
      render();
    }

    function thumbs() {
      document.querySelectorAll('#outfitGrid canvas').forEach(function (c) {
        const id = c.parentElement && c.parentElement.dataset.id;
        const spec = O.byId(id);
        if (!spec) return;
        const x = c.getContext('2d');
        O.drawMannequin(x, c.width, c.height);
        O.drawOutfit(x, id, spec.tint, c.width, c.height);
      });
    }

    function bind(id, fn) {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', fn);
    }

    function goOutfits() {
      const btn = document.querySelector('nav button[data-s="outfits"]');
      if (btn) btn.click();
      else {
        document.querySelectorAll('main section').forEach(function (s) { s.classList.toggle('on', s.id === 'outfits'); });
        fit();
      }
    }

    document.querySelectorAll('#outfitGrid .othumb').forEach(function (b) {
      b.addEventListener('click', function () { tryOn(b.dataset.id); });
    });

    cv.addEventListener('pointerdown', function (e) {
      const p = localPoint(e);
      const i = hitIndex(p.x, p.y);
      selected = i;
      if (i < 0) { mark(); render(); return; }
      drag = { dx: p.x - placed[i].x * cv.width, dy: p.y - placed[i].y * cv.height };
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
      mark();
      render();
    });
    cv.addEventListener('pointermove', function (e) {
      if (!drag || selected < 0) return;
      const p = localPoint(e);
      placed[selected].x = Math.max(0.05, Math.min(0.95, (p.x - drag.dx) / cv.width));
      placed[selected].y = Math.max(0.05, Math.min(0.95, (p.y - drag.dy) / cv.height));
      render();
    });
    function endDrag() { drag = null; }
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', endDrag);

    const scale = document.getElementById('outfitScale');
    const rot = document.getElementById('outfitRotate');
    const tint = document.getElementById('outfitTint');
    if (scale) scale.addEventListener('input', function () {
      if (selected < 0) return;
      placed[selected].scale = Number(scale.value) / 100;
      render();
    });
    if (rot) rot.addEventListener('input', function () {
      if (selected < 0) return;
      placed[selected].rot = Number(rot.value) * Math.PI / 180;
      render();
    });
    if (tint) tint.addEventListener('input', function () {
      if (selected < 0) return;
      placed[selected].tint = tint.value;
      render();
    });
    document.querySelectorAll('#tintSwatches .swatch').forEach(function (b) {
      b.addEventListener('click', function () {
        if (selected < 0) return;
        placed[selected].tint = b.dataset.tint;
        if (tint) tint.value = b.dataset.tint;
        render();
      });
    });

    bind('outfitOff', function () {
      if (selected < 0) return;
      placed.splice(selected, 1);
      selected = placed.length - 1;
      render();
    });
    bind('outfitClear', function () {
      placed = [];
      selected = -1;
      render();
    });
    bind('outfitMannequin', function () { setPhoto(null); });
    bind('outfitOpen', function () {
      const input = document.getElementById('outfitFile');
      if (input) input.click();
    });
    const file = document.getElementById('outfitFile');
    if (file) file.addEventListener('change', function () {
      const f = file.files && file.files[0];
      if (!f) return;
      const img = new Image();
      img.onload = function () { setPhoto(img); };
      img.src = URL.createObjectURL(f);
    });

    bind('toOutfits', function () {
      const frame = window.CBOutfitBridge && window.CBOutfitBridge.cameraFrame && window.CBOutfitBridge.cameraFrame();
      if (frame) setPhoto(frame);
      goOutfits();
    });
    bind('edOutfits', function () {
      const frame = window.CBOutfitBridge && window.CBOutfitBridge.editorFrame && window.CBOutfitBridge.editorFrame();
      if (frame) setPhoto(frame);
      goOutfits();
    });
    bind('reqJump', function () {
      const box = document.getElementById('outfitRequest');
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    function exportCanvas() {
      const aspect = cv.width / cv.height || 0.75;
      const W = 1200;
      const H = Math.max(1, Math.round(W / aspect));
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      renderAt(c.getContext('2d'), W, H, false);
      return c;
    }

    function db() {
      if (db.p) return db.p;
      db.p = new Promise(function (res, rej) {
        const r = indexedDB.open('cbbs', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('p', { keyPath: 'id', autoIncrement: true }); };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { rej(r.error); };
      });
      return db.p;
    }

    function dbPut(blob) {
      return db().then(function (d) {
        return new Promise(function (res, rej) {
          const t = d.transaction('p', 'readwrite');
          t.objectStore('p').add({ blob: blob, t: Date.now() });
          t.oncomplete = function () { res(); };
          t.onerror = function () { rej(t.error); };
        });
      });
    }

    function download(blob, name) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    }

    function note(msg) {
      const el = document.getElementById('outfitSaveMsg');
      if (el) el.textContent = msg;
    }

    bind('outfitSave', function () {
      exportCanvas().toBlob(function (blob) {
        dbPut(blob).then(function () { note('Saved privately on this device.'); }, function () { note('Could not save on this device.'); });
      }, 'image/jpeg', 0.92);
    });
    bind('outfitJpg', function () {
      exportCanvas().toBlob(function (blob) { download(blob, 'coffeebreak-outfit-' + Date.now() + '.jpg'); }, 'image/jpeg', 0.92);
    });
    bind('outfitPng', function () {
      exportCanvas().toBlob(function (blob) { download(blob, 'coffeebreak-outfit-' + Date.now() + '.png'); }, 'image/png');
    });

    const fsBtn = document.getElementById('fs');
    function fsLabel() {
      if (!fsBtn) return;
      const on = document.fullscreenElement || document.webkitFullscreenElement;
      fsBtn.textContent = on ? 'Exit full screen' : 'Full screen';
    }
    if (fsBtn) fsBtn.addEventListener('click', function () {
      const on = document.fullscreenElement || document.webkitFullscreenElement;
      if (on) {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) exit.call(document);
        return;
      }
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!req) { note('Full screen is not available in this browser. On iPhone, use Share, then Add to Home Screen.'); return; }
      const p = req.call(el);
      if (p && p.catch) p.catch(function () { note('Full screen is not available in this browser. On iPhone, use Share, then Add to Home Screen.'); });
    });
    document.addEventListener('fullscreenchange', fsLabel);
    document.addEventListener('webkitfullscreenchange', fsLabel);

    const REQ_KEY = 'cbbs-outfit-requests';
    function readRequests() {
      try { return JSON.parse(localStorage.getItem(REQ_KEY) || '[]'); } catch (e) { return []; }
    }
    function esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
      });
    }
    function renderRequests() {
      const list = document.getElementById('reqList');
      const empty = document.getElementById('reqEmpty');
      if (!list) return;
      const all = readRequests();
      if (empty) empty.hidden = all.length > 0;
      list.innerHTML = all.map(function (r) {
        let when = r.at || '';
        try { when = new Date(r.at).toLocaleString(); } catch (e) {}
        return '<li><strong>' + esc(r.name) + '</strong> <span>' + esc(when) + '</span><br>' +
          esc(r.description) + (r.colours ? '<br>Colours: ' + esc(r.colours) : '') +
          (r.notes ? '<br>Size and notes: ' + esc(r.notes) : '') +
          (r.filename ? '<br>Reference: ' + esc(r.filename) : '') +
          (r.email ? '<br>' + esc(r.email) : '') + '</li>';
      }).join('');
    }
    const form = document.getElementById('reqForm');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      const f = {
        name: document.getElementById('reqName').value,
        email: document.getElementById('reqEmail').value,
        description: document.getElementById('reqDesc').value,
        colours: document.getElementById('reqColours').value,
        notes: document.getElementById('reqNotes').value,
        filename: document.getElementById('reqFile').value
      };
      const err = O.validateRequest(f);
      const msg = document.getElementById('reqMsg');
      if (err) { if (msg) msg.textContent = err; return; }
      const rec = {
        name: clean(f.name),
        email: clean(f.email),
        description: String(f.description || '').trim(),
        colours: clean(f.colours),
        notes: String(f.notes || '').trim(),
        filename: clean(f.filename),
        at: new Date().toISOString()
      };
      const all = readRequests();
      all.unshift(rec);
      try { localStorage.setItem(REQ_KEY, JSON.stringify(all.slice(0, 40))); } catch (e2) {}
      renderRequests();
      if (msg) msg.textContent = 'Saved on this device. Your email app should open with the request to darkokaz@gmx.com.';
      window.location.href = O.requestMailto(rec);
    });

    thumbs();
    renderRequests();
    fit();
    window.addEventListener('resize', fit);
    if (window.ResizeObserver) {
      const stage = document.getElementById('outfitStage');
      if (stage) new ResizeObserver(function () { fit(); }).observe(stage);
    }
    requestAnimationFrame(fit);
    root.CBOutfitStage = { fit: fit, setPhoto: setPhoto, render: render };
  }

  if (typeof document !== 'undefined' && document.getElementById && document.getElementById('outfitCv')) mount();
})(typeof window !== 'undefined' ? window : globalThis);
