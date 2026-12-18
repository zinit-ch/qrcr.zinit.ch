// Inhaltstypen: Felder für das Formular und wie daraus der QR-Inhalt entsteht.
(function () {
  'use strict';

  // Escaping für vCard / iCalendar (RFC 6350 / 5545)
  const vEsc = (s) => String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');

  // Escaping für WLAN-Codes (ZXing-Format)
  const wifiEsc = (s) => String(s || '').replace(/([\\;,:"])/g, '\\$1');

  const pad = (n) => String(n).padStart(2, '0');

  // "2026-12-18T10:30" -> "20261218T103000" (lokale Zeit, ohne Zeitzone)
  const icsDate = (v, allDay) => {
    if (!v) return '';
    const [d, t = '00:00'] = v.split('T');
    const date = d.replace(/-/g, '');
    if (allDay) return date;
    return date + 'T' + t.replace(/:/g, '').padEnd(6, '0').slice(0, 6);
  };

  const addDay = (d) => {
    const dt = new Date(d + 'T00:00:00');
    dt.setDate(dt.getDate() + 1);
    return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate());
  };

  const TYPES = {
    url: {
      label: 'Link',
      fields: [
        { k: 'url', label: 'Webadresse (URL)', type: 'url', placeholder: 'https://example.com', def: 'https://qrcr.zinit.ch' },
      ],
      build(d) {
        let u = (d.url || '').trim();
        if (u && !/^[a-z][a-z0-9+.-]*:/i.test(u)) u = 'https://' + u;
        return u;
      },
    },

    text: {
      label: 'Text',
      fields: [
        { k: 'text', label: 'Text', type: 'textarea', placeholder: 'Beliebiger Text …', def: 'Hallo von QRCR!' },
      ],
      build: (d) => d.text || '',
    },

    email: {
      label: 'E-Mail',
      fields: [
        { k: 'to', label: 'Empfänger', type: 'email', placeholder: 'name@example.com' },
        { k: 'subject', label: 'Betreff', type: 'text' },
        { k: 'body', label: 'Nachricht', type: 'textarea' },
      ],
      build(d) {
        const to = (d.to || '').trim();
        if (!to) return '';
        const q = [];
        if (d.subject) q.push('subject=' + encodeURIComponent(d.subject));
        if (d.body) q.push('body=' + encodeURIComponent(d.body));
        return 'mailto:' + to + (q.length ? '?' + q.join('&') : '');
      },
    },

    phone: {
      label: 'Telefon',
      fields: [
        { k: 'number', label: 'Telefonnummer', type: 'tel', placeholder: '+41 79 123 45 67' },
      ],
      build: (d) => (d.number ? 'tel:' + d.number.replace(/[^\d+]/g, '') : ''),
    },

    sms: {
      label: 'SMS',
      fields: [
        { k: 'number', label: 'Telefonnummer', type: 'tel', placeholder: '+41 79 123 45 67' },
        { k: 'message', label: 'Nachricht', type: 'textarea' },
      ],
      build(d) {
        if (!d.number) return '';
        return 'SMSTO:' + d.number.replace(/[^\d+]/g, '') + ':' + (d.message || '');
      },
    },

    wifi: {
      label: 'WLAN',
      fields: [
        { k: 'ssid', label: 'Netzwerkname (SSID)', type: 'text' },
        { k: 'password', label: 'Passwort', type: 'text' },
        { k: 'enc', label: 'Verschlüsselung', type: 'select', def: 'WPA',
          options: [['WPA', 'WPA / WPA2 / WPA3'], ['WEP', 'WEP'], ['nopass', 'Keine']] },
        { k: 'hidden', label: 'Verstecktes Netzwerk', type: 'checkbox', def: false },
      ],
      build(d) {
        if (!d.ssid) return '';
        let s = 'WIFI:T:' + (d.enc || 'WPA') + ';S:' + wifiEsc(d.ssid) + ';';
        if (d.enc !== 'nopass' && d.password) s += 'P:' + wifiEsc(d.password) + ';';
        if (d.hidden) s += 'H:true;';
        return s + ';';
      },
    },

    vcard: {
      label: 'Kontakt (vCard)',
      fields: [
        { k: 'first', label: 'Vorname', type: 'text', half: true },
        { k: 'last', label: 'Nachname', type: 'text', half: true },
        { k: 'org', label: 'Firma', type: 'text', half: true },
        { k: 'title', label: 'Funktion', type: 'text', half: true },
        { k: 'mobile', label: 'Mobile', type: 'tel', half: true },
        { k: 'work', label: 'Telefon Geschäft', type: 'tel', half: true },
        { k: 'email', label: 'E-Mail', type: 'email', half: true },
        { k: 'web', label: 'Webseite', type: 'url', half: true },
        { k: 'street', label: 'Strasse', type: 'text' },
        { k: 'zip', label: 'PLZ', type: 'text', half: true },
        { k: 'city', label: 'Ort', type: 'text', half: true },
        { k: 'country', label: 'Land', type: 'text', half: true },
        { k: 'birthday', label: 'Geburtstag', type: 'date', half: true },
        { k: 'note', label: 'Notiz', type: 'textarea' },
      ],
      build(d) {
        const has = ['first', 'last', 'org', 'mobile', 'work', 'email'].some((k) => d[k]);
        if (!has) return '';
        const l = ['BEGIN:VCARD', 'VERSION:3.0'];
        l.push('N:' + vEsc(d.last) + ';' + vEsc(d.first) + ';;;');
        l.push('FN:' + vEsc([d.first, d.last].filter(Boolean).join(' ') || d.org));
        if (d.org) l.push('ORG:' + vEsc(d.org));
        if (d.title) l.push('TITLE:' + vEsc(d.title));
        if (d.mobile) l.push('TEL;TYPE=CELL:' + d.mobile);
        if (d.work) l.push('TEL;TYPE=WORK:' + d.work);
        if (d.email) l.push('EMAIL:' + d.email);
        if (d.web) l.push('URL:' + d.web);
        if (d.street || d.city || d.zip || d.country) {
          l.push('ADR:;;' + vEsc(d.street) + ';' + vEsc(d.city) + ';;' + vEsc(d.zip) + ';' + vEsc(d.country));
        }
        if (d.birthday) l.push('BDAY:' + d.birthday);
        if (d.note) l.push('NOTE:' + vEsc(d.note));
        l.push('END:VCARD');
        return l.join('\n');
      },
    },

    geo: {
      label: 'Standort',
      fields: [
        { k: 'lat', label: 'Breitengrad', type: 'number', step: 'any', placeholder: '47.3769', half: true },
        { k: 'lon', label: 'Längengrad', type: 'number', step: 'any', placeholder: '8.5417', half: true },
        { k: 'format', label: 'Format', type: 'select', def: 'geo',
          options: [['geo', 'geo: (Standard, Karten-App)'], ['google', 'Google-Maps-Link'], ['osm', 'OpenStreetMap-Link']] },
      ],
      build(d) {
        if (d.lat === '' || d.lon === '' || d.lat == null || d.lon == null) return '';
        if (d.format === 'google') return 'https://www.google.com/maps/search/?api=1&query=' + d.lat + ',' + d.lon;
        if (d.format === 'osm') return 'https://www.openstreetmap.org/?mlat=' + d.lat + '&mlon=' + d.lon + '#map=17/' + d.lat + '/' + d.lon;
        return 'geo:' + d.lat + ',' + d.lon;
      },
    },

    event: {
      label: 'Termin',
      fields: [
        { k: 'summary', label: 'Titel', type: 'text' },
        { k: 'location', label: 'Ort', type: 'text' },
        { k: 'allDay', label: 'Ganztägig', type: 'checkbox', def: false },
        { k: 'start', label: 'Beginn', type: 'datetime-local', half: true },
        { k: 'end', label: 'Ende', type: 'datetime-local', half: true },
        { k: 'description', label: 'Beschreibung', type: 'textarea' },
      ],
      build(d) {
        if (!d.summary || !d.start) return '';
        const l = ['BEGIN:VEVENT', 'SUMMARY:' + vEsc(d.summary)];
        if (d.allDay) {
          const s = d.start.split('T')[0];
          const e = d.end ? d.end.split('T')[0] : s;
          l.push('DTSTART;VALUE=DATE:' + icsDate(s, true));
          l.push('DTEND;VALUE=DATE:' + icsDate(addDay(e), true));
        } else {
          l.push('DTSTART:' + icsDate(d.start));
          if (d.end) l.push('DTEND:' + icsDate(d.end));
        }
        if (d.location) l.push('LOCATION:' + vEsc(d.location));
        if (d.description) l.push('DESCRIPTION:' + vEsc(d.description));
        l.push('END:VEVENT');
        return l.join('\n');
      },
    },
  };

  // ---------------------------------------------------------------------
  // vCard-Datei (.vcf, Version 2.1 / 3.0 / 4.0) in die Formularfelder lesen
  // ---------------------------------------------------------------------
  function decodeQP(str, charset) {
    const bytes = [];
    const s = str.replace(/=\r?\n/g, '');
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '=' && /^[0-9a-f]{2}$/i.test(s.substr(i + 1, 2))) {
        bytes.push(parseInt(s.substr(i + 1, 2), 16));
        i += 2;
      } else bytes.push(s.charCodeAt(i) & 0xff);
    }
    try {
      return new TextDecoder(charset || 'utf-8').decode(new Uint8Array(bytes));
    } catch (e) {
      return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
    }
  }

  const vUnesc = (s) => String(s || '').replace(/\\([\\,;nN])/g, (m, c) => (c === 'n' || c === 'N' ? '\n' : c));

  // Teilt an ";" (nicht an "\;")
  const splitV = (s) => {
    const out = [];
    let cur = '';
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '\\' && i + 1 < s.length) { cur += s[i] + s[i + 1]; i++; }
      else if (s[i] === ';') { out.push(cur); cur = ''; }
      else cur += s[i];
    }
    out.push(cur);
    return out.map(vUnesc);
  };

  function parseVCard(text) {
    // Erste Karte, Zeilenumbrüche normalisieren, gefaltete Zeilen zusammenführen
    text = String(text).replace(/\r\n?/g, '\n');
    const begin = text.search(/^BEGIN:VCARD/im);
    if (begin < 0) return null;
    text = text.slice(begin);
    const end = text.search(/^END:VCARD/im);
    if (end > 0) text = text.slice(0, end);
    text = text.replace(/=\n/g, '=\u0000'); // Quoted-Printable-Umbrüche schützen
    text = text.replace(/\n[ \t]/g, '');
    text = text.replace(/=\u0000/g, '=\n');

    const d = {};
    const tels = [];
    for (const line of text.split('\n')) {
      const idx = line.indexOf(':');
      if (idx < 0) continue;
      const head = line.slice(0, idx);
      let value = line.slice(idx + 1);
      const parts = head.split(';');
      const name = parts[0].replace(/^item\d+\./i, '').toUpperCase();
      const params = parts.slice(1).join(';').toUpperCase();
      if (/ENCODING=QUOTED-PRINTABLE|(^|;)QUOTED-PRINTABLE/.test(params)) {
        const cs = /CHARSET=([^;:]+)/.exec(params);
        value = decodeQP(value, cs && cs[1].toLowerCase());
      }
      const typeStr = params;
      switch (name) {
        case 'N': {
          const n = splitV(value);
          if (n[0]) d.last = n[0];
          if (n[1]) d.first = n[1];
          break;
        }
        case 'FN':
          d._fn = vUnesc(value);
          break;
        case 'ORG':
          d.org = splitV(value).filter(Boolean).join(', ');
          break;
        case 'TITLE':
          d.title = vUnesc(value);
          break;
        case 'TEL':
          tels.push({ v: value.replace(/^tel:/i, '').trim(), t: typeStr });
          break;
        case 'EMAIL':
          if (!d.email) d.email = value.replace(/^mailto:/i, '').trim();
          break;
        case 'URL':
          if (!d.web) d.web = vUnesc(value).trim();
          break;
        case 'ADR':
          if (!d._adr) {
            const a = splitV(value);
            d._adr = true;
            d.street = [a[1], a[2]].filter(Boolean).join(', ');
            d.city = a[3] || '';
            d.zip = a[5] || '';
            d.country = a[6] || '';
          }
          break;
        case 'BDAY': {
          const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(value.trim());
          if (m) d.birthday = m[1] + '-' + m[2] + '-' + m[3];
          break;
        }
        case 'NOTE':
          d.note = vUnesc(value);
          break;
      }
    }
    // Telefonnummern: Mobile und Geschäft zuordnen
    const cell = tels.find((t) => /CELL|MOBILE|IPHONE/.test(t.t));
    const work = tels.find((t) => t !== cell && /WORK/.test(t.t));
    const other = tels.filter((t) => t !== cell && t !== work);
    if (cell) d.mobile = cell.v;
    if (work) d.work = work.v;
    if (!d.mobile && other.length) d.mobile = other.shift().v;
    if (!d.work && other.length) d.work = other.shift().v;
    if (!d.first && !d.last && d._fn) {
      const p = d._fn.trim().split(/\s+/);
      d.last = p.length > 1 ? p.pop() : '';
      d.first = p.join(' ');
    }
    delete d._fn;
    delete d._adr;
    return d;
  }

  window.QRCR_TYPES = TYPES;
  window.QRCR_PARSE_VCARD = parseVCard;
})();
