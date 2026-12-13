(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RxLogic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const DAY = 86400000;
  function validDate(value) {
    if (typeof value !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    if (year < 1 || month < 1 || month > 12 || day < 1) return false;
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    return day <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  }
  function dateValue(value) {
    if (!validDate(value)) throw new RangeError('Use a real date in YYYY-MM-DD format.');
    return new Date(value + 'T00:00:00Z');
  }
  function addDays(value, days) {
    const result = new Date(dateValue(value).getTime() + days * DAY).toISOString().slice(0, 10);
    if (!validDate(result)) throw new RangeError('The resulting date is outside years 0001–9999.');
    return result;
  }
  function numeric(value, allowZero = false) {
    if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return false;
    const n = Number(value);
    return Number.isFinite(n) && (allowZero ? n >= 0 : n > 0) && n <= 1e9;
  }
  function dailyUnits(m) {
    if (!numeric(m.dose) || !numeric(m.intakes)) throw new RangeError('Dose and intakes must be positive numbers.');
    if (!numeric(m.units, true)) throw new RangeError('Stock must be a nonnegative finite number.');
    const daily = Number(m.dose) * Number(m.intakes);
    if (!Number.isFinite(daily) || daily <= 0) throw new RangeError('Daily dose is outside the supported range.');
    return daily;
  }
  // Correct only floating-point noise at an integer boundary (e.g. 2.1 / 0.3).
  function nearInteger(n) {
    const rounded = Math.round(n);
    return Math.abs(n - rounded) <= Number.EPSILON * Math.abs(n) * 4 ? rounded : n;
  }
  function coverage(m) {
    const days = Number(m.units) / dailyUnits(m);
    if (!Number.isFinite(days) || days > Number.MAX_SAFE_INTEGER) throw new RangeError('Coverage is too large; check the dose and stock.');
    return Math.floor(nearInteger(days));
  }
  function shortfall(m, target) {
    if (!Number.isInteger(target) || target <= 0) throw new RangeError('Target must be a positive whole number.');
    const required = dailyUnits(m) * target;
    let missing = required - Number(m.units);
    // Cancellation can leave a tiny remainder even when decimal quantities match.
    // Scale the tolerance to the quantities, never to 1 (small real doses matter).
    if (Math.abs(missing) <= Number.EPSILON * Math.max(required, Number(m.units)) * 4) missing = 0;
    if (!Number.isFinite(missing) || missing > Number.MAX_SAFE_INTEGER) throw new RangeError('Required units are too large; check the dose.');
    return Math.max(0, Math.ceil(nearInteger(missing)));
  }
  function swapDate(expiry, margin) {
    if (!Number.isInteger(margin) || margin < 0 || margin > 3650) throw new RangeError('Margin must be a whole number from 0 to 3650.');
    return addDays(expiry, -margin);
  }
  function rotationStatus(expiry, margin, today) {
    dateValue(today);
    const swap = swapDate(expiry, margin);
    return expiry < today ? 'expired' : swap <= today ? 'due' : 'upcoming';
  }
  function rotationList(medicines, margin, today) {
    return medicines.map(m => ({ ...m, swap: swapDate(m.expiry, margin), status: rotationStatus(m.expiry, margin, today) }))
      .sort((a, b) => a.swap.localeCompare(b.swap) || a.name.localeCompare(b.name));
  }
  function overall(medicines, today) {
    dateValue(today);
    const critical = medicines.filter(m => m.critical);
    const relevant = critical.length ? critical : medicines;
    return { days: relevant.length ? Math.min(...relevant.map(m => m.expiry < today ? 0 : coverage(m))) : null,
      critical: critical.length > 0 };
  }
  function validateMedicine(m) {
    const errors = {};
    if (typeof m.name !== 'string' || !m.name.trim()) errors.name = 'Enter the medicine name from its label.';
    for (const key of ['dose', 'intakes', 'units']) {
      if (!numeric(m[key], key === 'units')) errors[key] = key === 'units'
        ? 'Enter stock from 0 to 1,000,000,000. Zero means none left.' : 'Enter a positive number up to 1,000,000,000.';
    }
    if (!validDate(m.expiry)) errors.expiry = 'Enter a real calendar date as YYYY-MM-DD (for example, 2028-02-29).';
    if (!errors.dose && !errors.intakes && !errors.units) {
      try { coverage(m); shortfall(m, 14); } catch (error) { errors.dose = error.message; }
    }
    return errors;
  }
  function schedule(m, language = 'en') {
    return language === 'ja' ? `1回 ${m.dose} 単位、1日 ${m.intakes} 回` : `${m.dose} unit(s) per intake, ${m.intakes} time(s) per day`;
  }
  function cardText(person, medicines) {
    const lines = ['RxReserve — Shelter medicine card / 避難所用お薬カード',
      `Name / 氏名: ${person.name || '—'}`, `Conditions / 病名: ${person.conditions || '—'}`,
      `Clinic / pharmacy contact / 処方元・薬局の連絡先: ${person.contact || '—'}`,
      'Units follow the medicine label. / 単位は薬の表示に従います。'];
    for (const m of medicines) lines.push('', `${m.name} — ${m.strength || '—'}`,
      `${schedule(m)} / ${schedule(m, 'ja')}`,
      m.critical ? 'Critical: missing doses is dangerous / 重要：服用の中断は危険です' : 'Critical flag: no / 重要フラグ：なし',
      `Storage / 保管: ${m.storage || '—'}`);
    lines.push('', 'Patient-entered information; verify with the prescription. / 本人入力の情報です。処方内容を確認してください。');
    return lines.join('\n');
  }
  function escapeICS(text) {
    return String(text).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
  }
  function foldLine(line) {
    const encoder = new TextEncoder();
    let out = '', bytes = 0;
    for (const char of line) {
      const size = encoder.encode(char).length;
      if (bytes + size > 75) { out += '\r\n '; bytes = 1; }
      out += char; bytes += size;
    }
    return out;
  }
  function generateICS(medicines, margin, timestamp) {
    const stamp = new Date(timestamp);
    if (!Number.isFinite(stamp.getTime())) throw new RangeError('A valid export timestamp is required.');
    const dtstamp = stamp.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RxReserve//Medicine rotation//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    medicines.forEach((m, i) => {
      if (Object.keys(validateMedicine(m)).length) throw new RangeError('Fix medicine details before exporting.');
      const swap = swapDate(m.expiry, margin);
      // Encode IDs to prevent calendar property injection; deterministic on repeated exports.
      const uid = encodeURIComponent(String(m.id || i));
      lines.push('BEGIN:VEVENT', `UID:${uid}-${i}@rxreserve.local`, `DTSTAMP:${dtstamp}`,
        `DTSTART;VALUE=DATE:${swap.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(swap, 1).replace(/-/g, '')}`,
        `SUMMARY:${escapeICS('Swap backup: ' + m.name)}`,
        `DESCRIPTION:${escapeICS(`Rotate your backup supply. Earliest expiry: ${m.expiry}. Storage: ${m.storage || 'Follow label'}. Confirm replacement with your pharmacist.`)}`,
        'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'TRIGGER:PT9H', 'ACTION:DISPLAY',
        `DESCRIPTION:${escapeICS('Swap backup: ' + m.name)}`, 'END:VALARM', 'END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(foldLine).join('\r\n') + '\r\n';
  }
  return { validDate, addDays, coverage, shortfall, swapDate, rotationStatus, rotationList, overall, validateMedicine, schedule, cardText, generateICS };
});
