'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');
const medicine = (extra = {}) => ({ id: 'one', name: 'Example', strength: '500 mg', dose: 1,
  intakes: 2, units: 13, expiry: '2027-03-01', storage: 'Keep in PTP sheet', critical: false, ...extra });

test('coverage counts only complete days', () => assert.equal(L.coverage(medicine()), 6));
test('zero stock is allowed and has zero coverage', () => assert.equal(L.coverage(medicine({ units: 0 })), 0));
test('zero dose is rejected', () => assert.throws(() => L.coverage(medicine({ dose: 0 })), /positive/i));
test('negative intakes are rejected', () => assert.throws(() => L.coverage(medicine({ intakes: -1 }))));
test('nonfinite stock is rejected', () => assert.throws(() => L.coverage(medicine({ units: Infinity }))));
test('fractional doses work', () => assert.equal(L.coverage(medicine({ dose: 0.5, units: 7 })), 7));
test('decimal arithmetic does not lose a complete day', () => assert.equal(L.coverage(medicine({ dose: 0.1, intakes: 3, units: 2.1 })), 7));
test('shortfall rounds up to whole additional units', () => assert.equal(L.shortfall(medicine({ dose: 0.25, intakes: 1, units: 1 }), 7), 1));
test('shortfall never becomes negative', () => assert.equal(L.shortfall(medicine({ units: 100 }), 7), 0));
test('tiny positive doses with no stock still require a unit', () => assert.equal(L.shortfall(medicine({ dose: 1e-18, intakes: 1, units: 0 }), 7), 1));
test('decimal cancellation does not create a false extra unit', () => assert.equal(L.shortfall(medicine({ dose: 0.1, intakes: 3, units: 2.1 }), 7), 0));
test('invalid target is rejected', () => assert.throws(() => L.shortfall(medicine(), 0)));
test('real dates require a padded YYYY-MM-DD', () => assert.equal(L.validDate('2026-2-03'), false));
test('February 30 is rejected', () => assert.equal(L.validDate('2026-02-30'), false));
test('leap day 2028 is accepted', () => assert.equal(L.validDate('2028-02-29'), true));
test('nonleap day is rejected', () => assert.equal(L.validDate('2026-02-29'), false));
test('century leap rules are respected', () => { assert.equal(L.validDate('1900-02-29'), false); assert.equal(L.validDate('2000-02-29'), true); });
test('out of range month is rejected', () => assert.equal(L.validDate('2026-13-01'), false));
test('swap date crosses a year boundary', () => assert.equal(L.swapDate('2027-01-10', 30), '2026-12-11'));
test('swap date handles leap years', () => assert.equal(L.swapDate('2028-03-01', 1), '2028-02-29'));
test('zero margin is permitted', () => assert.equal(L.swapDate('2027-03-01', 0), '2027-03-01'));
test('negative margin is rejected', () => assert.throws(() => L.swapDate('2027-03-01', -1)));
test('invalid expiry cannot be normalized silently', () => assert.throws(() => L.swapDate('2026-02-30', 30)));
test('past expiry is expired', () => assert.equal(L.rotationStatus('2026-12-07', 30, '2026-12-08'), 'expired'));
test('expiry today is due, not already expired', () => assert.equal(L.rotationStatus('2026-12-08', 30, '2026-12-08'), 'due'));
test('margin boundary is due', () => assert.equal(L.rotationStatus('2027-01-07', 30, '2026-12-08'), 'due'));
test('outside margin is upcoming', () => assert.equal(L.rotationStatus('2027-01-08', 30, '2026-12-08'), 'upcoming'));
test('rotation sorts soonest first without mutating input', () => {
  const list = [medicine(), medicine({ id: 'two', expiry: '2027-01-01' })];
  assert.equal(L.rotationList(list, 30, '2026-12-08')[0].id, 'two'); assert.equal(list[0].id, 'one');
});
test('overall prioritizes minimum critical coverage', () => assert.equal(L.overall([medicine({ units: 0 }), medicine({ critical: true, units: 20 }), medicine({ critical: true, units: 14 })], '2026-12-08').days, 7));
test('without critical medicines overall uses all', () => assert.equal(L.overall([medicine({ units: 4 }), medicine()], '2026-12-08').days, 2));
test('expired critical supply cannot report ready', () => assert.equal(L.overall([medicine({ critical: true, expiry: '2026-12-07' })], '2026-12-08').days, 0));
test('empty kit has no coverage yet', () => assert.equal(L.overall([], '2026-12-08').days, null));
test('validation returns inline reasons for all invalid fields', () => {
  const errors = L.validateMedicine(medicine({ name: ' ', dose: '', intakes: 0, units: -1, expiry: '2026-02-30' }));
  for (const field of ['name', 'dose', 'intakes', 'units', 'expiry']) assert.ok(errors[field]);
});
test('validation accepts empty stock but rejects empty numeric text', () => {
  assert.deepEqual(L.validateMedicine(medicine({ units: 0 })), {});
  assert.ok(L.validateMedicine(medicine({ units: '' })).units);
});
test('ICS uses CRLF and exclusive next-day end', () => {
  const ics = L.generateICS([medicine()], 30, '2026-12-08T00:00:00Z');
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270130\r\n'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20270131\r\n'));
  assert.equal(/(?<!\r)\n/.test(ics), false);
});
test('ICS has one event and reminder per medicine', () => {
  const ics = L.generateICS([medicine(), medicine({ id: 'two' })], 30, '2026-12-08T00:00:00Z');
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.equal((ics.match(/BEGIN:VALARM/g) || []).length, 2);
});
test('ICS escapes content so input cannot inject events', () => {
  const ics = L.generateICS([medicine({ name: 'A, B; C\\D\nBEGIN:VEVENT' })], 30, '2026-12-08T00:00:00Z');
  assert.ok(ics.includes('A\\, B\\; C\\\\D\\nBEGIN:VEVENT'));
  assert.equal((ics.match(/^BEGIN:VEVENT/gm) || []).length, 1);
});
test('ICS folds at 75 UTF-8 octets without damaging Japanese', () => {
  const name = 'おくすり'.repeat(50);
  const ics = L.generateICS([medicine({ name })], 30, '2026-12-08T00:00:00Z');
  for (const line of ics.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  assert.ok(ics.replace(/\r\n /g, '').includes(name));
});
test('card text contains both languages and complete entered data', () => {
  const card = L.cardText({ name: 'Fictional person', conditions: 'Example condition', contact: 'Example clinic' }, [medicine({ critical: true })]);
  for (const text of ['Fictional person', 'Example condition', 'Example clinic', 'Example', '500 mg', '1 unit(s)', '2 time(s)', '重要', 'Critical', 'Keep in PTP sheet', '氏名']) assert.ok(card.includes(text), text);
});
