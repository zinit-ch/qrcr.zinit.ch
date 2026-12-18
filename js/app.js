// QRCR: Bedienoberfläche, Zustand, Import/Export
(function () {
  'use strict';

  const TYPES = window.QRCR_TYPES;
  const R = window.QRCR_RENDER;
  const VERSION = window.QRCR_VERSION || 'dev';
  const STORAGE_KEY = 'qrcr.state.v1';
  const SCHEMA = 1;

  // Umlaute & Emojis korrekt als UTF-8 kodieren
  window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));

  // ---------------------------------------------------------------------
  // Zustand
  // ---------------------------------------------------------------------
  function defaults() {
    const content = {};
    for (const [key, t] of Object.entries(TYPES)) {
      content[key] = {};
      for (const f of t.fields) content[key][f.k] = f.def !== undefined ? f.def : (f.type === 'checkbox' ? false : '');
    }
    return {
      type: 'url',
      content,
      design: {
        fg: '#111827', bg: '#ffffff', transparent: false,
        gradient: false, fg2: '#7c3aed', gradAngle: 45,
        eyeCustom: false, eyeColor: '#7c3aed',
        moduleStyle: 'square', eyeStyle: 'square',
        ec: 'M', margin: 4,
      },
      frame: { style: 'none', color: '#111827', thickness: 4, radius: 6 },
      text: { top: '', bottom: '', font: 'sans', size: 9, bold: true, auto: true, color: '#111827' },
      logo: { enabled: false, src: '', size: 22, clear: true, plate: true },
      output: { size: 1024, format: 'png' },
    };
  }

  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

  // Übernimmt nur bekannte Schlüssel mit passendem Typ aus "src"
  function merge(base, src) {
    if (!isObj(src)) return base;
    for (const k of Object.keys(base)) {
      if (!(k in src)) continue;
      if (isObj(base[k])) merge(base[k], src[k]);
      else if (typeof base[k] === typeof src[k]) base[k] = src[k];
    }
    return base;
  }

  const get = (path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), state);
  function set(path, val) {
    const keys = path.split('.');
    let o = state;
    for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    o[keys[keys.length - 1]] = val;
  }

  let state = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved) state = merge(defaults(), saved);
  } catch (e) { /* ignorieren */ }
  if (!TYPES[state.type]) state.type = 'url';

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Speicher voll (z. B. grosses Logo): ohne Logo speichern
      try {
        const copy = JSON.parse(JSON.stringify(state));
        copy.logo.src = '';
        localStorage.setItem(STORAGE_KEY, JSON.stringify(copy));
      } catch (e2) { /* ignorieren */ }
    }
  }

  // ---------------------------------------------------------------------
  // Formular für Inhaltstypen
  // ---------------------------------------------------------------------
  function buildTypeTabs() {
    const tabs = $('#type-tabs');
    tabs.innerHTML = '';
    for (const [key, t] of Object.entries(TYPES)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.role = 'tab';
      b.dataset.type = key;
      b.textContent = t.label;
      b.addEventListener('click', () => {
        state.type = key;
        buildTypeFields();
        update();
      });
      tabs.appendChild(b);
    }
  }

  function buildTypeFields() {
    const box = $('#type-fields');
    box.innerHTML = '';
    const t = TYPES[state.type];
    if (state.type === 'vcard') {
      const bar = document.createElement('div');
      bar.className = 'import-bar full';
      bar.innerHTML = '<button type="button" class="btn small">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14"/></svg>' +
        'vCard-Datei importieren</button><span>.vcf aus Kontakte, Outlook, Google usw. – oder Datei hierher ziehen</span>';
      bar.querySelector('button').addEventListener('click', () => $('#file-vcf').click());
      box.appendChild(bar);
    }
    for (const f of t.fields) {
      const key = 'content.' + state.type + '.' + f.k;
      let wrap;
      if (f.type === 'checkbox') {
        wrap = document.createElement('label');
        wrap.className = 'check full';
        const inp = document.createElement('input');
        inp.type = 'checkbox';
        inp.dataset.k = key;
        wrap.append(inp, ' ' + f.label);
      } else {
        wrap = document.createElement('label');
        wrap.className = 'field' + (f.half ? '' : ' full');
        const span = document.createElement('span');
        span.textContent = f.label;
        let inp;
        if (f.type === 'textarea') {
          inp = document.createElement('textarea');
          inp.rows = 3;
        } else if (f.type === 'select') {
          inp = document.createElement('select');
          for (const [v, l] of f.options) {
            const o = document.createElement('option');
            o.value = v;
            o.textContent = l;
            inp.appendChild(o);
          }
        } else {
          inp = document.createElement('input');
          inp.type = f.type;
          if (f.step) inp.step = f.step;
        }
        if (f.placeholder) inp.placeholder = f.placeholder;
        inp.dataset.k = key;
        inp.dataset.raw = '1'; // Zahlenfelder hier als Text speichern
        wrap.append(span, inp);
      }
      box.appendChild(wrap);
    }
    bindInputs(box);
    syncUI();
  }

  // ---------------------------------------------------------------------
  // Datenbindung
  // ---------------------------------------------------------------------
  const HEX = /^#[0-9a-f]{6}$/i;

  function bindInputs(root) {
    for (const el of $$('[data-k]', root)) {
      if (el.dataset.bound) continue;
      el.dataset.bound = '1';
      const evt = el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        const k = el.dataset.k;
        let v;
        if (el.type === 'checkbox') v = el.checked;
        else if ((el.type === 'number' || el.type === 'range') && !el.dataset.raw) {
          v = parseFloat(el.value);
          if (isNaN(v)) return;
          if (k === 'output.size') v = Math.round(Math.min(8192, Math.max(64, v)));
        } else v = el.value;
        if (typeof get(k) === 'string' && /color|^design\.(fg|bg|fg2|eyeColor)$/.test(k) && el.type === 'text') {
          if (!/^#/.test(v)) v = '#' + v;
          if (!HEX.test(v)) return;
        }
        set(k, v);
        syncUI(el);
        update();
      });
      if (el.dataset.k === 'output.size') {
        el.addEventListener('change', () => { el.value = state.output.size; });
      }
    }
  }

  function bindSegments() {
    for (const seg of $$('[data-seg]')) {
      const k = seg.dataset.seg;
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-v]');
        if (!b) return;
        const cur = get(k);
        const v = typeof cur === 'number' ? Number(b.dataset.v) : b.dataset.v;
        set(k, v);
        if (k === 'frame.style' && v !== 'none' && !state.text.bottom && (v === 'solid' || v === 'bubble')) {
          state.text.bottom = 'SCAN MICH';
        }
        syncUI();
        update();
      });
    }
  }

  // Schreibt den Zustand in alle Eingabefelder
  function syncUI(except) {
    for (const el of $$('[data-k]')) {
      if (el === except) continue;
      const v = get(el.dataset.k);
      if (el.type === 'checkbox') el.checked = !!v;
      else if (document.activeElement === el && el.value == v) continue;
      else el.value = v == null ? '' : v;
    }
    for (const seg of $$('[data-seg]')) {
      const v = String(get(seg.dataset.seg));
      for (const b of $$('button[data-v]', seg)) {
        b.classList.toggle('active', b.dataset.v === v);
        b.setAttribute('aria-pressed', b.dataset.v === v);
      }
    }
    for (const o of $$('[data-out]')) o.textContent = get(o.dataset.out);
    for (const el of $$('[data-show]')) el.hidden = !get(el.dataset.show);
    for (const el of $$('[data-hide-if]')) {
      const [k, v] = el.dataset.hideIf.split('=');
      el.hidden = String(get(k)) === v;
    }
    for (const b of $$('#type-tabs button')) {
      const on = b.dataset.type === state.type;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
    }
    const lp = $('#logo-preview');
    lp.hidden = !state.logo.src;
    if (state.logo.src) lp.src = state.logo.src;
    $('#logo-hint').hidden = !!state.logo.src;
    $('#logo-remove').hidden = !state.logo.src;
  }

  // ---------------------------------------------------------------------
  // Vorschau
  // ---------------------------------------------------------------------
  let current = null;
  let currentContent = '';
  let raf = 0;
  let saveTimer = 0;

  function update() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 300);
  }

  function render() {
    const content = TYPES[state.type].build(state.content[state.type]);
    const preview = $('#preview');
    const status = $('#status');
    const empty = !content;
    currentContent = content;
    const dump = $('#content-dump');
    if (!dump.hidden) dump.textContent = content || '(leer)';
    try {
      current = R.build(empty ? 'https://qrcr.zinit.ch' : content, state);
      preview.innerHTML = current.svg;
      preview.classList.toggle('empty', empty);
      preview.dataset.empty = empty ? 'Bitte Inhalt eingeben' : '';
      status.classList.remove('error');
      if (empty) {
        status.textContent = 'Bitte Inhalt eingeben, um den QR-Code zu erzeugen.';
      } else {
        const bytes = new TextEncoder().encode(content).length;
        status.textContent = 'Version ' + current.version + ' · ' + current.modules + '×' + current.modules +
          ' Module · Fehlerkorrektur ' + current.ec + ' · ' + bytes + ' Bytes';
      }
    } catch (e) {
      current = null;
      preview.classList.add('empty');
      preview.dataset.empty = 'Zu viele Daten';
      status.classList.add('error');
      status.textContent = 'Der Inhalt ist zu lang für einen QR-Code. Bitte kürzen oder eine tiefere Fehlerkorrektur wählen.';
    }
    $('#preview-stage').classList.toggle('checker', state.design.transparent);
    updateSizeInfo();
    setDisabled(!current || empty);
  }

  function setDisabled(dis) {
    for (const id of ['btn-download', 'btn-copy']) $('#' + id).disabled = dis;
  }

  function updateSizeInfo() {
    const info = $('#size-info');
    if (!current) { info.textContent = ''; return; }
    const w = state.output.size;
    const h = Math.round((current.height / current.width) * w);
    const cm = (w / 300 * 2.54).toFixed(1);
    info.textContent = w + ' × ' + h + ' px · ≈ ' + cm + ' cm bei 300 dpi';
  }

  // ---------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------
  const stamp = () => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  };

  function downloadBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };

  async function makeBlob(fmt) {
    if (fmt === 'svg') {
      return new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + R.sized(current, state.output.size)], { type: 'image/svg+xml' });
    }
    const bg = fmt === 'jpg' ? (state.design.transparent ? '#ffffff' : null) : null;
    const cv = await R.toCanvas(current, state.output.size, bg);
    return new Promise((res) => cv.toBlob(res, MIME[fmt], 0.95));
  }

  async function download() {
    if (!current) return;
    const fmt = state.output.format;
    try {
      const blob = await makeBlob(fmt);
      downloadBlob(blob, 'qrcr-' + state.type + '-' + stamp() + '.' + fmt);
      toast('Bild heruntergeladen');
    } catch (e) {
      toast('Export fehlgeschlagen', true);
    }
  }

  async function copy() {
    if (!current) return;
    try {
      if (!navigator.clipboard || !window.ClipboardItem) throw new Error('nicht unterstützt');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': makeBlob('png') })]);
      toast('Bild in die Zwischenablage kopiert');
    } catch (e) {
      toast('Kopieren wird von diesem Browser nicht unterstützt', true);
    }
  }

  function exportConfig() {
    const data = {
      app: 'QRCR',
      schema: SCHEMA,
      appVersion: VERSION,
      exported: new Date().toISOString(),
      config: state,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    downloadBlob(blob, 'qrcr-konfig-' + stamp() + '.json');
    toast('Konfiguration exportiert');
  }

  function importConfig(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const cfg = data && data.app === 'QRCR' ? data.config : null;
        if (!isObj(cfg)) throw new Error('Keine QRCR-Konfiguration');
        state = merge(defaults(), cfg);
        if (!TYPES[state.type]) state.type = 'url';
        buildTypeFields();
        update();
        toast('Konfiguration geladen');
      } catch (e) {
        toast('Datei ist keine gültige QRCR-Konfiguration', true);
      }
    };
    reader.readAsText(file);
  }

  function importVcf(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const d = window.QRCR_PARSE_VCARD(reader.result);
      if (!d || !Object.keys(d).length) { toast('Datei enthält keine gültige vCard', true); return; }
      const c = state.content.vcard;
      for (const k of Object.keys(c)) c[k] = typeof d[k] === 'string' ? d[k] : (typeof c[k] === 'boolean' ? false : '');
      state.type = 'vcard';
      buildTypeFields();
      update();
      const name = [d.first, d.last].filter(Boolean).join(' ') || d.org || 'Kontakt';
      toast('vCard von ' + name + ' importiert');
    };
    reader.readAsText(file);
  }

  // ---------------------------------------------------------------------
  // Logo
  // ---------------------------------------------------------------------
  function loadLogo(file) {
    if (!file || !/^image\//.test(file.type)) { toast('Bitte eine Bilddatei wählen', true); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Auf max. 512 px verkleinern, damit Konfig-Dateien klein bleiben
        const max = 512;
        const s = Math.min(1, max / Math.max(img.naturalWidth || max, img.naturalHeight || max));
        const w = Math.max(1, Math.round((img.naturalWidth || max) * s));
        const h = Math.max(1, Math.round((img.naturalHeight || max) * s));
        const cv = document.createElement('canvas');
        cv.width = w;
        cv.height = h;
        cv.getContext('2d').drawImage(img, 0, 0, w, h);
        state.logo.src = cv.toDataURL('image/png');
        state.logo.enabled = true;
        syncUI();
        update();
      };
      img.onerror = () => toast('Bild konnte nicht gelesen werden', true);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  // ---------------------------------------------------------------------
  // Vorlagen
  // ---------------------------------------------------------------------
  const PRESETS = [
    { name: 'Klassisch', fg: '#111827', bg: '#ffffff', frame: '#111827' },
    { name: 'Violett', fg: '#4c1d95', bg: '#ffffff', frame: '#6d28d9', grad: '#7c3aed' },
    { name: 'Ozean', fg: '#0c4a6e', bg: '#f0f9ff', frame: '#0369a1', grad: '#06b6d4' },
    { name: 'Wald', fg: '#14532d', bg: '#f0fdf4', frame: '#15803d' },
    { name: 'Sonnenuntergang', fg: '#9a3412', bg: '#fff7ed', frame: '#ea580c', grad: '#db2777' },
    { name: 'Kirsche', fg: '#9f1239', bg: '#fff1f2', frame: '#e11d48' },
    { name: 'Nacht', fg: '#e0e7ff', bg: '#1e1b4b', frame: '#312e81', grad: '#22d3ee' },
    { name: 'Schweiz', fg: '#111111', bg: '#ffffff', frame: '#da291c', eye: '#da291c' },
  ];

  function buildPresets() {
    const box = $('#presets');
    for (const p of PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'preset';
      b.title = p.name;
      b.setAttribute('aria-label', 'Farbvorlage ' + p.name);
      const fg = p.grad ? 'linear-gradient(135deg,' + p.fg + ',' + p.grad + ')' : p.fg;
      b.innerHTML = '<span style="background:' + p.bg + '"><i style="background:' + fg + '"></i><b style="background:' + p.frame + '"></b></span>';
      b.addEventListener('click', () => {
        Object.assign(state.design, {
          fg: p.fg, bg: p.bg, transparent: false,
          gradient: !!p.grad, fg2: p.grad || state.design.fg2,
          eyeCustom: !!p.eye, eyeColor: p.eye || state.design.eyeColor,
        });
        state.frame.color = p.frame;
        syncUI();
        update();
      });
      box.appendChild(b);
    }
  }

  const CAPTIONS = ['SCAN MICH', 'Scan me', 'Mehr erfahren', 'Zur Webseite', 'Zum Menü', 'WLAN verbinden', 'Kontakt speichern'];
  function buildCaptions() {
    const box = $('#caption-chips');
    for (const c of CAPTIONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = c;
      b.addEventListener('click', () => { state.text.bottom = c; syncUI(); update(); });
      box.appendChild(b);
    }
  }

  // ---------------------------------------------------------------------
  // Diverses
  // ---------------------------------------------------------------------
  let toastTimer = 0;
  function toast(msg, err) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('error', !!err);
    t.hidden = false;
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => { t.hidden = true; }, 250);
    }, 2600);
  }

  function init() {
    for (const el of $$('#version, #version-badge')) el.textContent = /^\d/.test(VERSION) ? 'v' + VERSION : VERSION;
    buildTypeTabs();
    buildPresets();
    buildCaptions();
    bindInputs(document);
    bindSegments();
    buildTypeFields();

    // Hell/Dunkel: ohne gespeicherte Wahl folgt die Seite dem System
    const darkMQ = window.matchMedia('(prefers-color-scheme: dark)');
    const isDark = () => (document.documentElement.dataset.theme || (darkMQ.matches ? 'dark' : 'light')) === 'dark';
    const themeBtn = $('#btn-theme');
    const syncThemeBtn = () => {
      const label = isDark() ? 'Hellen Modus aktivieren' : 'Dunklen Modus aktivieren';
      themeBtn.title = label;
      themeBtn.setAttribute('aria-label', label);
      document.querySelector('meta[name=theme-color]').content = isDark() ? '#0b1020' : '#1e1b4b';
    };
    themeBtn.addEventListener('click', () => {
      const next = isDark() ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('qrcr.theme', next); } catch (e) { /* ignorieren */ }
      syncThemeBtn();
    });
    darkMQ.addEventListener('change', syncThemeBtn);
    syncThemeBtn();

    $('#btn-download').addEventListener('click', download);
    $('#btn-copy').addEventListener('click', copy);
    $('#btn-export-config').addEventListener('click', exportConfig);
    $('#btn-import').addEventListener('click', () => $('#file-import').click());
    $('#file-import').addEventListener('change', (e) => {
      if (e.target.files[0]) importConfig(e.target.files[0]);
      e.target.value = '';
    });
    $('#btn-reset').addEventListener('click', () => {
      state = defaults();
      buildTypeFields();
      update();
      toast('Einstellungen zurückgesetzt');
    });
    $('#btn-show-content').addEventListener('click', () => {
      const pre = $('#content-dump');
      pre.hidden = !pre.hidden;
      pre.textContent = currentContent || '(leer)';
      $('#btn-show-content').textContent = pre.hidden ? 'Inhalt anzeigen' : 'Inhalt ausblenden';
    });

    $('#logo-file').addEventListener('change', (e) => {
      if (e.target.files[0]) loadLogo(e.target.files[0]);
      e.target.value = '';
    });
    $('#logo-remove').addEventListener('click', (e) => {
      e.preventDefault();
      state.logo.src = '';
      state.logo.enabled = false;
      syncUI();
      update();
    });
    const drop = $('#logo-drop');
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      if (e.dataTransfer.files[0]) loadLogo(e.dataTransfer.files[0]);
    });

    // Konfig-Datei per Drag & Drop auf die Seite
    document.addEventListener('dragover', (e) => e.preventDefault());
    document.addEventListener('drop', (e) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      const f = e.dataTransfer.files[0];
      if (!f) return;
      if (/\.vcf$|vcard/i.test(f.name + ' ' + f.type)) importVcf(f);
      else if (/json|qrcr/i.test(f.name + f.type)) importConfig(f);
    });
    $('#file-vcf').addEventListener('change', (e) => {
      if (e.target.files[0]) importVcf(e.target.files[0]);
      e.target.value = '';
    });

    syncUI();
    render();
  }

  window.addEventListener('DOMContentLoaded', init);
})();
