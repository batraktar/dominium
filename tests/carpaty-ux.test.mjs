// Logic of the «Карпати» conveniences that runs without a page: address search, filter count,
// the mortgage payment. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { documentElement: { dataset: {} }, getElementById: () => null, body: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });

const { textMatch, baseMatch, activeCount, kindOf } = await import('../static/carpaty/js/search-page/state.js');
const { payment } = await import('../static/carpaty/js/object-page/mortgage.js');

const flat = { id: 1118, a: 'Ужгород, Шухевича, 12', city: 'Ужгород', t: '4 кімнати', d: 'Продаж', k: 'Квартира', rm: 4, p: 88000 };
const rent = { id: 778, a: "Хуст, Об'їзна, 3", city: 'Хуст', t: 'Офіс', d: 'Оренда', k: 'Офіс', p: 500 };

test('address search: words in any order, apostrophes ignored', () => {
  assert.equal(textMatch('шухевича ужгород')(flat), true);
  assert.equal(textMatch('обїзна')(rent), true);
  assert.equal(textMatch('мукачево')(flat), false);
  assert.equal(textMatch('')(flat), true);
});

test('object number finds the object across deals and filters', () => {
  const s = { deal: 'sale', city: 'Ужгород', kind: 'flat', rooms: 0, q: '#778' };
  assert.equal(baseMatch(s)(rent), true);
  assert.equal(baseMatch({ ...s, q: '1118' })(flat), true);
  assert.equal(baseMatch({ ...s, q: '9999' })(flat), false);
});

test('a room is searched with flats', () => {
  assert.equal(kindOf('Кімната'), 'flat');
  assert.equal(kindOf('Офіс'), 'biz');
});

test('filter count on the phone button', () => {
  assert.equal(activeCount({ city: '', kind: '', rooms: 0, q: '', pmin: 0, pmax: 0 }), 0);
  assert.equal(activeCount({ city: 'Хуст', kind: 'flat', rooms: 2, q: 'x', pmin: 1, pmax: 0 }), 5);
});

test('annuity payment', () => {
  assert.equal(Math.round(payment(100000, 12, 1)), 8885); // 100k at 12% for a year
  assert.equal(Math.round(payment(120000, 0, 10)), 1000); // no interest: equal parts
  assert.equal(payment(0, 7, 20), 0);
});
