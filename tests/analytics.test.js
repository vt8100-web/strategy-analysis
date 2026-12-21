'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const createAnalytics = require('../src/analytics.js');
require('../src/data.js');

const read = (path) => readFileSync(join(__dirname, '..', path), 'utf8');
const add = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const dates = (count) => Array.from({ length: count }, (_, i) => add('2024-02-28', i));
const close = (pnl, cost = 1) => [pnl, cost, '12:00:00', '', ''];
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' differs from ' + expected);

function evaluate(base, unit) {
  const { calc, aggregate } = createAnalytics(base, { unit }, add);
  const days = Object.keys(base.sol).sort();
  const rows = base.rows.map((row) => calc(row, days));
  return aggregate(rows);
}

test('Sorting signed losses preserves ties, zero, missing quotes and the original rows', () => {
  const { sortRows } = createAnalytics({}, {}, add);
  const rows = [null, -0.2, 0, -1.5, undefined, -0.2].map((value, id) => ({ id, value }));
  const ids = (dir) => sortRows(rows, (row) => row.value, dir, 'en').map((row) => row.id);
  assert.deepEqual(ids(1), [3, 1, 5, 2, 0, 4]);
  assert.deepEqual(ids(-1), [2, 1, 5, 3, 0, 4]);
  assert.deepEqual(
    rows.map((row) => row.id),
    [0, 1, 2, 3, 4, 5],
  );
});

test('Sorting compares names naturally and uses the rate rather than the number of wins', () => {
  const { sortRows } = createAnalytics({}, {}, add);
  const a = { name: 'Idea 10', wins: 3, trades: 5 };
  const b = { name: 'idea 2', wins: 2, trades: 2 };
  assert.deepEqual(
    sortRows([a, b], (x) => x.name, 1, 'es'),
    [b, a],
  );
  assert.deepEqual(
    sortRows([a, b], (x) => x.wins / x.trades, -1, 'en'),
    [b, a],
  );
});

test('Rolling views partition the selected period without dropping or duplicating any dates', () => {
  const { datePages } = createAnalytics({}, {}, add);
  for (const width of [3, 5, 7, 10]) {
    for (const n of [1, 2, 7, 10, 20, 28, 31, 60]) {
      const period = dates(n);
      const pages = datePages(period, String(width));
      assert.deepEqual(pages[0], period.slice(-width));
      assert.equal(pages.length, Math.ceil(n / width));
      assert.deepEqual(pages.reverse().flat(), period);
    }
  }
  assert.throws(() => datePages(dates(3), '0'), RangeError);
});

test('Monday through Sunday stays inside the date filter across a year boundary', () => {
  const { datePages } = createAnalytics({}, {}, add);
  const days = Array.from({ length: 16 }, (_, i) => add('2024-12-25', i));
  const weeks = datePages(days, 'week');
  assert.deepEqual(
    weeks.map((week) => [week[0], week.at(-1)]),
    [
      ['2025-01-06', '2025-01-09'],
      ['2024-12-30', '2025-01-05'],
      ['2024-12-25', '2024-12-29'],
    ],
  );
  assert.deepEqual(weeks.reverse().flat(), days);
  assert.equal(datePages(days, '7')[0][0], '2025-01-03');
  assert.deepEqual(datePages(['2025-01-05', '2025-01-06'], 'week'), [['2025-01-06'], ['2025-01-05']]);
});

test('Every calendar week starts Monday or at the period boundary, including DST changes', () => {
  const { datePages } = createAnalytics({}, {}, add);
  const period = dates(280);
  const pages = datePages(period, 'week');
  for (const week of pages.slice(1, -1)) {
    assert.equal(week.length, 7);
    assert.equal(new Date(week[0] + 'T00:00:00Z').getUTCDay(), 1);
    assert.equal(new Date(week[6] + 'T00:00:00Z').getUTCDay(), 0);
  }
  assert.deepEqual(pages.reverse().flat(), period);
});

test('Visible PnL distinguishes absent closes from a true break-even and ignores other dates', () => {
  const { windowTotal } = createAnalytics({}, {}, add);
  const [a, b, c, d] = dates(4);
  const daily = {
    [a]: { count: 0, pnl: 0 },
    [b]: { count: 1, pnl: 1.25 },
    [c]: { count: 2, pnl: -1.25 },
    [d]: { count: 1, pnl: -9 },
  };
  assert.deepEqual(windowTotal([a], daily), { count: 0, pnl: null });
  assert.deepEqual(windowTotal([a, b], daily), { count: 1, pnl: 1.25 });
  assert.deepEqual(windowTotal([a, b, c], daily), { count: 3, pnl: 0 });
  assert.deepEqual(windowTotal([c, d], daily), { count: 3, pnl: -10.25 });
});

test('A positive SOL return can coincide with a loss at daily USD prices', () => {
  const [a, b] = dates(2);
  const base = {
    rate: 120,
    sol: { [a]: 50, [b]: 300 },
    rows: [{ days: { [a]: [close(0.2, 0.5)], [b]: [close(-0.1, 1.5)] } }],
  };
  const daily = evaluate(base, 'day');
  near(daily.p, -20); // +$10 on the first day and -$30 on the second.
  near(daily.native, 0.1);
  near(daily.c, 2);
  near(daily.ret, 5);
  const fixed = evaluate(base, 'USD');
  near(fixed.p * base.rate, 12); // Fixed USD is converted once at display time.
  near(fixed.ret, daily.ret);
  near(evaluate(base, 'SOL').p, 0.1);
});

test('Return weights allocated cost and win rate counts every close, including flat exits', () => {
  const { calc, aggregate } = createAnalytics({}, { unit: 'SOL' }, add);
  const [a] = dates(1);
  const first = calc({ days: { [a]: [close(0.1, 0.1)] } }, [a]);
  const second = calc({ days: { [a]: [close(-0.3, 0.7), close(0, 0.2)] } }, [a]);
  const total = aggregate([first, second]);
  near(first.t.ret, 100);
  near(second.t.ret, -100 / 3);
  near(total.c, 1);
  near(total.ret, -20);
  near(total.p, -0.2);
  assert.equal(total.n, 3);
  assert.equal(total.w, 1);
  assert.equal(second.t.loss, 1);
  assert.equal(second.t.rate, 0);
  near(total.w / total.n, 1 / 3);
});

test('No activity has no return or win rate, distinct from a flat close', () => {
  const { calc, aggregate } = createAnalytics({}, { unit: 'SOL' }, add);
  const [a, b] = dates(2);
  const result = calc({ days: { [b]: [close(0)] } }, [a, b]);
  assert.equal(result.ds[a].n, 0);
  assert.equal(result.ds[a].ret, null);
  assert.equal(result.ds[a].rate, null);
  assert.equal(result.ds[b].ret, 0);
  assert.equal(result.ds[b].rate, 0);
  assert.equal(result.green + result.red, 0);
  assert.equal(aggregate([]).ret, null);
});

test('PnL medals respect ties, the filtered pool and the positive cutoff regardless of table order', () => {
  const { podiumPlaces } = createAnalytics({}, {}, add);
  const rows = [0, 4, -1, 6, 5, 6, 5].map((p, id) => ({ r: { id }, t: { p } }));
  assert.deepEqual(
    [...podiumPlaces(rows)],
    [
      [3, 1],
      [5, 1],
      [4, 3],
      [6, 3],
    ],
  );
  assert.deepEqual([...podiumPlaces(rows.slice().reverse())], [...podiumPlaces(rows)]);
  assert.deepEqual(
    [...podiumPlaces(rows.slice(0, 4))],
    [
      [3, 1],
      [1, 2],
    ],
  );
  assert.equal(podiumPlaces(rows.filter((x) => x.t.p <= 0)).size, 0);
  assert.equal(podiumPlaces([]).size, 0);
});

test('Ranking counts flat days, skips missing days and sums gross results by close', () => {
  const { calc } = createAnalytics({}, { unit: 'SOL' }, add);
  const [a, b, c, d, e, outside] = dates(6);
  const row = {
    days: {
      [a]: [close(0.5), close(-0.5)],
      [b]: [close(0)],
      [c]: [],
      [e]: [close(1), close(-0.25)],
      [outside]: [close(-7)],
    },
  };
  const result = calc(row, [a, b, c, d, e]);
  assert.equal(result.active, 3);
  assert.equal(result.trades, 5);
  assert.equal(result.green, 1);
  assert.equal(result.red, 0);
  near(result.avg, 0.25);
  near(result.pf, 2);
});

test('Daily USD weights each close at its own price while fixed USD stays in SOL until display', () => {
  const [a, b] = dates(2);
  const base = { rate: 120, sol: { [a]: 50, [b]: 300 } };
  const row = { days: { [a]: [close(0.2)], [b]: [close(-0.1)] } };
  const state = { unit: 'day' };
  const { calc } = createAnalytics(base, state, add);
  const daily = calc(row, [a, b]);
  near(daily.avg, -10);
  near(daily.pf, 10 / 30);
  for (const unit of ['USD', 'SOL']) {
    state.unit = unit;
    const result = calc(row, [a, b]);
    near(result.avg, 0.05);
    near(result.pf, 2);
    near(result.t.ret, daily.t.ret);
  }
});

test('Profit factor distinguishes no losses, only losses, break-even closes and no activity', () => {
  const { calc } = createAnalytics({}, { unit: 'SOL' }, add);
  const [d] = dates(1);
  const row = (...values) => calc({ days: { [d]: values.map((v) => close(v)) } }, [d]);
  assert.equal(row(1, 0).pf, Infinity);
  assert.equal(row(-1, 0).pf, 0);
  assert.equal(row(1, -1).pf, 1);
  assert.equal(row(0).pf, null);
  assert.equal(row(0).avg, 0);
  const empty = row();
  assert.equal(empty.active, 0);
  assert.equal(empty.trades, 0);
  assert.equal(empty.avg, null);
  assert.equal(empty.pf, null);
  near(row(1, -0.000001).pf, 1000000);
});

test('Profit factor sorting keeps tied unbeaten strategies stable and missing values last', () => {
  const { calc, sortRows } = createAnalytics({}, { unit: 'SOL' }, add);
  const [d] = dates(1);
  const rows = [1, 0, -1, 2].map((pnl, id) => calc({ id, days: { [d]: [close(pnl)] } }, [d]));
  const ids = (dir) => sortRows(rows, (x) => x.pf, dir, 'en').map((x) => x.r.id);
  assert.deepEqual(ids(-1), [0, 3, 2, 1]);
  assert.deepEqual(ids(1), [2, 0, 3, 1]);
});

test('Loss Impact removes just one worst close per day and never revises actual totals', () => {
  const { calc, aggregate } = createAnalytics({}, { unit: 'SOL' }, add);
  const days = dates(4);
  const [a, b, c, d] = days;
  const result = calc(
    {
      days: {
        [a]: [close(-0.07), close(-0.07), close(0.09)],
        [b]: [close(-0.1), close(-0.02), close(0.02)],
        [c]: [close(0.1), close(-0.04)],
        [d]: [close(0.01)],
      },
    },
    days,
  );
  near(result.ds[a].p, -0.05);
  near(result.ds[a].wo, 0.02);
  near(result.ds[b].wo, 0);
  near(result.ds[c].wo, 0.1);
  near(result.ds[d].wo, 0.01);
  assert.equal(result.recovered, 1);
  near(result.what, 0.13);
  near(aggregate([result]).p, -0.08);
  assert.equal(result.t.n, 9);
});

test('Calendar streaks preserve tied runs and stop at empty, flat or omitted dates', () => {
  const { calc, streaks } = createAnalytics({}, { unit: 'SOL' }, add);
  const days = dates(10); // Crosses leap day and the start of March.
  const values = [1, 2, 0, -1, -2, null, 1, 1, 0, 1];
  const data = {};
  values.forEach((v, i) => {
    if (v != null) data[days[i]] = [close(v)];
  });
  const result = calc({ days: data }, days);
  assert.deepEqual(result.streak.greens, [days.slice(0, 2), days.slice(6, 8), days.slice(9)]);
  assert.deepEqual(result.streak.loss, days.slice(3, 5));
  assert.equal(result.longest, 2);
  assert.equal(result.ending, 1);
  assert.equal(result.green, 5);
  assert.equal(result.red, 2);
  const skipped = streaks(result.ds, [days[0], days[1], days[6]]);
  assert.deepEqual(skipped.tail, [days[6]]);
  assert.deepEqual(streaks(result.ds, days.slice(0, 6)).tail, []);
});

test('Published examples reproduce the documented SOL, fixed USD and daily USD totals', () => {
  for (const path of ['examples/trades.csv', 'examples/portfolio.json']) {
    const { BASE } = StrategyData.toBase(StrategyData.parse(read(path)));
    const sol = evaluate(BASE, 'SOL');
    assert.equal(sol.n, 8);
    assert.equal(sol.w, 5);
    near(sol.c, 1.4);
    near(sol.p, 0.09);
    near(sol.ret, (100 * 0.09) / 1.4);
    near(evaluate(BASE, 'USD').p * BASE.rate, 10.8);
    near(evaluate(BASE, 'day').p, 10);
  }
});

test('The built-in demo reconciles active and archived records over all 36 dates', () => {
  // Only the bundled, synthetic demo script runs here. Imports are always parsed as data.
  const { BASE } = runInNewContext(read('src/demo.js') + '\nmakeDemo()');
  assert.equal(BASE.rows.length, 12);
  assert.equal(BASE.rows.filter((row) => row.arch).length, 4);
  assert.equal(Object.keys(BASE.sol).length, 36);
  const totals = evaluate(BASE, 'SOL');
  assert.equal(totals.n, 1371);
  assert.equal(totals.w, 661);
  near(totals.p, -2.964708);
  near(totals.c, 268.47);
  near(totals.ret, (-100 * 2.964708) / 268.47);
});
