// Baut aus Inhalt + Konfiguration ein SVG (Vorschau und Export nutzen dasselbe SVG).
(function () {
  'use strict';

  const U = 10; // Grösse eines Moduls in SVG-Einheiten

  const FONTS = {
    sans: "Inter, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', Times, serif",
    mono: "'JetBrains Mono', 'SFMono-Regular', Consolas, 'Courier New', monospace",
    rounded: "'Nunito', 'Arial Rounded MT Bold', 'Varela Round', 'Trebuchet MS', sans-serif",
  };

  const esc = (s) => String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const num = (n) => Math.round(n * 100) / 100;

  // Relative Helligkeit für automatische Textfarbe
  function luminance(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return 1;
    const v = parseInt(m[1], 16);
    const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => {
      x /= 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  const contrast = (a, b) => {
    const la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const contrastOn = (hex) => (luminance(hex) > 0.4 ? '#111827' : '#ffffff');

  let measureCtx = null;
  function textWidth(text, font, weight, size) {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    measureCtx.font = weight + ' ' + size + 'px ' + font;
    return measureCtx.measureText(text).width;
  }

  function makeQR(content, ec) {
    const qr = window.qrcode(0, ec);
    qr.addData(content, 'Byte');
    qr.make();
    return qr;
  }

  // Positionen der Ausrichtungsmuster (ISO/IEC 18004, Anhang E)
  const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
    [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78],
    [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90], [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102],
    [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118], [6, 26, 50, 74, 98, 122],
    [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138],
    [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146], [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154],
    [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170]];

  // Module, die für die Erkennung wichtig sind (Ausrichtung + Taktlinien)
  function structuralMask(n) {
    const v = (n - 17) / 4;
    const mask = new Uint8Array(n * n);
    for (let i = 0; i < n; i++) { mask[6 * n + i] = 1; mask[i * n + 6] = 1; }
    const pos = ALIGN[v] || [];
    for (const r of pos) for (const c of pos) {
      if ((r < 9 && c < 9) || (r < 9 && c > n - 10) || (r > n - 10 && c < 9)) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) mask[(r + dr) * n + c + dc] = 1;
    }
    return mask;
  }

  const isFinder = (r, c, n) =>
    (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

  function moduleShape(style, x, y) {
    switch (style) {
      case 'dots':
        return 'M' + (x + 0.2) + ' ' + (y + 5) + 'a4.8 4.8 0 1 0 9.6 0a4.8 4.8 0 1 0 -9.6 0Z';
      case 'rounded':
        return 'M' + (x + 3) + ' ' + y + 'h4a3 3 0 0 1 3 3v4a3 3 0 0 1 -3 3h-4a3 3 0 0 1 -3 -3v-4a3 3 0 0 1 3 -3Z';
      case 'diamond':
        return 'M' + (x + 5) + ' ' + (y - 1.2) + 'L' + (x + 11.2) + ' ' + (y + 5) + 'L' + (x + 5) + ' ' + (y + 11.2) + 'L' + (x - 1.2) + ' ' + (y + 5) + 'Z';
      default:
        return 'M' + x + ' ' + y + 'h10v10h-10Z';
    }
  }

  function roundedRect(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    if (!r) return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + -w + 'Z';
    return 'M' + num(x + r) + ' ' + num(y) + 'h' + num(w - 2 * r) +
      'a' + num(r) + ' ' + num(r) + ' 0 0 1 ' + num(r) + ' ' + num(r) + 'v' + num(h - 2 * r) +
      'a' + num(r) + ' ' + num(r) + ' 0 0 1 ' + num(-r) + ' ' + num(r) + 'h' + num(-(w - 2 * r)) +
      'a' + num(r) + ' ' + num(r) + ' 0 0 1 ' + num(-r) + ' ' + num(-r) + 'v' + num(-(h - 2 * r)) +
      'a' + num(r) + ' ' + num(r) + ' 0 0 1 ' + num(r) + ' ' + num(-r) + 'Z';
  }

  // Positionsmarker (7x7 Module) an Position x/y
  function finderShape(style, x, y) {
    if (style === 'circle') {
      const cx = x + 35, cy = y + 35;
      const circ = (r) => 'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0Z';
      return { outer: circ(35) + circ(25), inner: circ(15) };
    }
    if (style === 'rounded') {
      return {
        outer: roundedRect(x, y, 70, 70, 20) + roundedRect(x + 10, y + 10, 50, 50, 12),
        inner: roundedRect(x + 20, y + 20, 30, 30, 9),
      };
    }
    if (style === 'leaf') {
      const leaf = (lx, ly, s, r) =>
        'M' + lx + ' ' + ly + 'h' + (s - r) + 'a' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + r + 'v' + (s - r) +
        'h' + -(s - r) + 'a' + r + ' ' + r + ' 0 0 1 ' + -r + ' ' + -r + 'Z';
      return { outer: leaf(x, y, 70, 26) + leaf(x + 10, y + 10, 50, 16), inner: leaf(x + 20, y + 20, 30, 11) };
    }
    return {
      outer: roundedRect(x, y, 70, 70, 0) + roundedRect(x + 10, y + 10, 50, 50, 0),
      inner: roundedRect(x + 20, y + 20, 30, 30, 0),
    };
  }

  /**
   * Erzeugt das komplette Bild als SVG-String.
   * @returns {{svg: string, width: number, height: number, modules: number, version: number}}
   */
  function build(content, cfg) {
    const d = cfg.design, f = cfg.frame, t = cfg.text, lg = cfg.logo;
    const ec = lg.enabled && lg.src && d.ec !== 'H' && d.ec !== 'Q' ? 'H' : d.ec;
    const qr = makeQR(content, ec);
    const n = qr.getModuleCount();
    const m = d.margin;
    const qrSize = (n + 2 * m) * U;

    // ---- Layout ------------------------------------------------------
    const style = f.style;
    const solid = style === 'solid' || style === 'bubble';
    const bordered = style === 'line' || style === 'rounded' || style === 'dashed';
    const th = style === 'none' ? 0 : Math.max(2, (f.thickness / 100) * qrSize);
    const radius = (f.radius / 100) * qrSize;

    let textColor = t.color;
    if (t.auto) {
      if (solid) textColor = contrastOn(f.color);
      else if (style === 'none' || d.transparent || contrast(f.color, d.bg) < 2.5) textColor = d.fg;
      else textColor = f.color;
    }
    const font = FONTS[t.font] || FONTS.sans;
    const weight = t.bold ? 700 : 400;
    let fs = (t.size / 100) * qrSize;
    const band = (txt) => (txt ? fs * 1.9 : 0);

    // Breite des Bildes (für Textanpassung)
    const W = qrSize + 2 * th;
    const maxTextW = W - Math.max(th, fs) * 2;
    for (const txt of [t.top, t.bottom]) {
      if (!txt) continue;
      const w = textWidth(txt, font, weight, fs);
      if (w > maxTextW) fs = fs * (maxTextW / w);
    }

    const topBand = band(t.top);
    const bottomBand = band(t.bottom);
    let H, qx = th, qy, parts = [];
    const bgFill = d.transparent ? 'none' : d.bg;

    const textEl = (txt, cy) =>
      '<text x="' + num(W / 2) + '" y="' + num(cy) + '" text-anchor="middle" dominant-baseline="central" ' +
      'font-family="' + esc(font) + '" font-weight="' + weight + '" font-size="' + num(fs) + '" fill="' + esc(textColor) + '">' +
      esc(txt) + '</text>';

    if (solid) {
      const bubble = style === 'bubble' && t.bottom;
      qy = th + topBand;
      const boxH = qy + qrSize + th + (bubble ? 0 : bottomBand);
      parts.push('<path d="' + roundedRect(0, 0, W, boxH, radius) + '" fill="' + esc(f.color) + '"/>');
      if (!d.transparent) {
        parts.push('<path d="' + roundedRect(qx, qy, qrSize, qrSize, radius * 0.55) + '" fill="' + esc(d.bg) + '"/>');
      }
      if (t.top) parts.push(textEl(t.top, th / 2 + topBand / 2 + th * 0.15));
      if (bubble) {
        const gap = Math.max(th * 1.4, fs * 0.7);
        const by = boxH + gap;
        const bh = bottomBand + th * 0.8;
        const tw = gap * 1.1;
        parts.push('<path d="M' + num(W / 2 - tw) + ' ' + num(by + 1) + 'L' + num(W / 2) + ' ' + num(boxH - 1) +
          'L' + num(W / 2 + tw) + ' ' + num(by + 1) + 'Z" fill="' + esc(f.color) + '"/>');
        parts.push('<path d="' + roundedRect(0, by, W, bh, Math.min(radius, bh / 2)) + '" fill="' + esc(f.color) + '"/>');
        parts.push(textEl(t.bottom, by + bh / 2));
        H = by + bh;
      } else {
        if (t.bottom) parts.push(textEl(t.bottom, qy + qrSize + bottomBand / 2 + th * 0.35));
        H = boxH;
      }
    } else {
      qy = th + topBand;
      H = qy + qrSize + bottomBand + th;
      const r = style === 'line' || style === 'dashed' ? radius * 0.25 : radius;
      if (!d.transparent) parts.push('<path d="' + roundedRect(0, 0, W, H, style === 'none' ? 0 : r) + '" fill="' + esc(d.bg) + '"/>');
      if (bordered) {
        const dash = style === 'dashed' ? ' stroke-dasharray="' + num(th * 2) + ' ' + num(th * 1.3) + '"' : '';
        parts.push('<path d="' + roundedRect(th / 2, th / 2, W - th, H - th, Math.max(0, r - th / 2)) +
          '" fill="none" stroke="' + esc(f.color) + '" stroke-width="' + num(th) + '"' + dash + '/>');
      }
      if (t.top) parts.push(textEl(t.top, th + topBand / 2 + (m ? fs * 0.15 : 0)));
      if (t.bottom) parts.push(textEl(t.bottom, qy + qrSize + bottomBand / 2 - (m ? fs * 0.15 : 0)));
    }

    // ---- Logo-Bereich ---------------------------------------------------
    let logoBox = null;
    if (lg.enabled && lg.src) {
      const area = n * U;
      const s = (Math.min(lg.size, 30) / 100) * area;
      const o = m * U + (area - s) / 2;
      logoBox = { x: o, y: o, s };
    }

    // ---- QR-Module -----------------------------------------------------
    const fgPaint = d.gradient ? 'url(#qrcr-grad)' : esc(d.fg);
    const eyePaint = d.eyeCustom ? esc(d.eyeColor) : fgPaint;
    let path = '';
    const pad = U * 0.9;
    // Bei Punkten/Rauten Ausrichtungsmuster und Taktlinien gut lesbar zeichnen
    const strong = d.moduleStyle === 'dots' || d.moduleStyle === 'diamond' ? structuralMask(n) : null;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!qr.isDark(r, c) || isFinder(r, c, n)) continue;
        const x = (c + m) * U, y = (r + m) * U;
        if (logoBox && lg.clear &&
          x + U > logoBox.x - pad && x < logoBox.x + logoBox.s + pad &&
          y + U > logoBox.y - pad && y < logoBox.y + logoBox.s + pad) continue;
        path += moduleShape(strong && strong[r * n + c] ? 'rounded' : d.moduleStyle, x, y);
      }
    }

    let eyesOuter = '', eyesInner = '';
    for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      const fsh = finderShape(d.eyeStyle, (c + m) * U, (r + m) * U);
      eyesOuter += fsh.outer;
      eyesInner += fsh.inner;
    }

    let defs = '';
    if (d.gradient) {
      const a = ((d.gradAngle || 0) * Math.PI) / 180;
      const cx = qrSize / 2, half = qrSize / 2;
      const dx = Math.cos(a) * half, dy = Math.sin(a) * half;
      defs += '<linearGradient id="qrcr-grad" gradientUnits="userSpaceOnUse" x1="' + num(cx - dx) + '" y1="' + num(cx - dy) +
        '" x2="' + num(cx + dx) + '" y2="' + num(cx + dy) + '"><stop offset="0" stop-color="' + esc(d.fg) +
        '"/><stop offset="1" stop-color="' + esc(d.fg2) + '"/></linearGradient>';
    }

    let q = '<g transform="translate(' + num(qx) + ' ' + num(qy) + ')">';
    q += '<path d="' + path + '" fill="' + fgPaint + '"/>';
    q += '<path d="' + eyesOuter + '" fill="' + eyePaint + '" fill-rule="evenodd"/>';
    q += '<path d="' + eyesInner + '" fill="' + eyePaint + '"/>';
    if (logoBox) {
      if (lg.clear && !d.transparent && lg.plate) {
        q += '<path d="' + roundedRect(logoBox.x - pad * 0.5, logoBox.y - pad * 0.5, logoBox.s + pad, logoBox.s + pad, pad) + '" fill="' + esc(d.bg) + '"/>';
      }
      q += '<image href="' + esc(lg.src) + '" x="' + num(logoBox.x) + '" y="' + num(logoBox.y) + '" width="' + num(logoBox.s) +
        '" height="' + num(logoBox.s) + '" preserveAspectRatio="xMidYMid meet"/>';
    }
    q += '</g>';

    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + num(W) + ' ' + num(H) + '" width="' + num(W) + '" height="' + num(H) + '">' +
      (defs ? '<defs>' + defs + '</defs>' : '') + parts.join('') + q + '</svg>';

    return { svg, width: W, height: H, modules: n, version: (n - 17) / 4, ec };
  }

  // SVG mit fester Pixelgrösse (Breite) – für Download
  function sized(result, pxWidth) {
    const h = Math.round((result.height / result.width) * pxWidth);
    return result.svg.replace(/width="[^"]+" height="[^"]+">/, 'width="' + pxWidth + '" height="' + h + '">');
  }

  function toCanvas(result, pxWidth, background) {
    return new Promise((resolve, reject) => {
      const h = Math.round((result.height / result.width) * pxWidth);
      const img = new Image();
      const blob = new Blob([sized(result, pxWidth)], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      img.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = pxWidth;
        cv.height = h;
        const ctx = cv.getContext('2d');
        if (background) {
          ctx.fillStyle = background;
          ctx.fillRect(0, 0, pxWidth, h);
        }
        ctx.drawImage(img, 0, 0, pxWidth, h);
        URL.revokeObjectURL(url);
        resolve(cv);
      };
      img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
      img.src = url;
    });
  }

  window.QRCR_RENDER = { build, sized, toCanvas, FONTS };
})();
