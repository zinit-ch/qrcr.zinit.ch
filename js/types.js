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

  window.QRCR_TYPES = TYPES;
})();
