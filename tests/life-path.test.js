import test from 'node:test';
import assert from 'node:assert/strict';
import * as path from '../public/js/path.js';

test('Ah Ma’s nine stories produce only the three gaps of ten years or more', () => {
  const stories = [1945, 1951, 1957, 1962, 1968, 1980, 1997, 2020].map(year => ({ year }));
  stories.push({ is_today: true });
  const stops = path.lifeStops(stories, 1945, 2026);
  assert.deepEqual(stops.filter(s => s.gap).map(s => [s.a, s.b]), [[1968, 1980], [1980, 1997], [1997, 2020]]);
  assert.deepEqual(stops.filter(s => s.c).map(s => s.c), stories);
  assert.equal(stops.some(s => s.todo), false);
});

test('Today is a dated stop, and undated stories do not hide a long gap', () => {
  const stories = [{ year: 1996 }, { year: null }, { is_today: true }];
  const stops = path.lifeStops(stories, null, 2026);
  assert.deepEqual(stops.filter(s => s.gap).map(s => [s.a, s.b]), [[1996, 2026]]);
  assert.deepEqual(path.lifeStops([], 1960, 2026), [{ empty: true }, { todo: true }]);
});
