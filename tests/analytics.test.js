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
const tokenClose = (pnl, address, symbol = 'TEST') => [pnl, 1, '12:00:00', symbol, address];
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

test('Full and shared-day comparisons count coverage before filtering all four strategies', () => {
  const { calc, compareGroup } = createAnalytics({}, { unit: 'SOL' }, add);
  const [a, b, c, outside] = dates(4);
  const period = [a, b, c];
  const rows = [
    { [a]: [tokenClose(4, 'X')], [b]: [close(0)], [outside]: [tokenClose(1, 'X')] },
    { [a]: [tokenClose(2, 'X')], [b]: [tokenClose(-1, 'Z')] },
    { [a]: [tokenClose(1, 'X')], [b]: [tokenClose(1, 'Z'), close(0.5)] },
    { [b]: [tokenClose(-1, 'Y')], [c]: [tokenClose(7, 'X')] },
  ].map((days, id) => calc({ id, days }, period));
  const full = compareGroup(rows, [c, a, b], 'full');
  assert.deepEqual(full.used, [a, b, c]);
  assert.deepEqual(full.known, [1, 2, 2, 2]);
  assert.deepEqual(full.commonDays, new Set([b]));
  assert.equal(full.commonPairs.size, 0);
  assert.deepEqual(
    full.people.map((x) => x.t.p),
    [4, 1, 2.5, 6],
  );

  const byDay = compareGroup(rows, period, 'days');
  assert.deepEqual(byDay.known, full.known);
  assert.deepEqual(byDay.used, [b]);
  assert.deepEqual(
    byDay.people.map((x) => x.t.n),
    [1, 1, 2, 1],
  );
  assert.deepEqual(
    byDay.people.map((x) => x.t.p),
    [0, -1, 1.5, -1],
  );
  assert.deepEqual(
    byDay.people.map((x) => x.r.id),
    [0, 1, 2, 3],
  );
  assert.equal(byDay.people[0].ds[a].n, 0);
  assert.equal(rows[0].ds[a].n, 1);
  assert.deepEqual(compareGroup(rows.slice(0, 3), period, 'tokens').used, [a]);
  const empty = compareGroup(rows, period, 'tokens');
  assert.deepEqual(empty.used, []);
  assert.deepEqual(
    empty.people.map((x) => x.t.n),
    [0, 0, 0, 0],
  );
});

test('Matching full contracts on the same local date keeps each partial exit exactly once', () => {
  const { calc, compareGroup } = createAnalytics({}, { unit: 'SOL' }, add);
  const period = dates(3);
  const [a, b, c] = period;
  const rows = [
    {
      [a]: [tokenClose(0.2, 'A|1'), tokenClose(0.3, 'A|1'), tokenClose(1, 'A|2'), tokenClose(10, 'A|3')],
      [b]: [tokenClose(-1, 'A|1')],
      [c]: [tokenClose(2, '')],
    },
    {
      [a]: [tokenClose(1, 'A|1', 'OTHER'), tokenClose(-1, 'A|1'), tokenClose(2, 'A|2')],
      [b]: [tokenClose(0.5, 'A|1'), tokenClose(9, 'A|3')],
      [c]: [tokenClose(2, '')],
    },
    {
      [a]: [tokenClose(1, 'A|1'), tokenClose(0, 'A|2'), tokenClose(4, 'a|3')],
      [b]: [tokenClose(2, 'A|1')],
      [c]: [tokenClose(1, '   ')],
    },
  ].map((days, id) => calc({ id, days }, period));
  const result = compareGroup(rows, period, 'tokens');
  assert.deepEqual(result.commonDays, new Set(period));
  assert.deepEqual(result.commonPairs, new Set([a + '|A|1', a + '|A|2', b + '|A|1']));
  assert.equal(result.tokens, 2);
  assert.deepEqual(result.known, [5, 5, 4]);
  assert.deepEqual(result.used, [a, b]);
  assert.deepEqual(
    result.people.map((x) => x.t.n),
    [4, 4, 3],
  );
  assert.deepEqual(
    result.people.map((x) => x.t.p),
    [0.5, 2.5, 3],
  );
  assert.deepEqual(result.people[0].r.days[a], rows[0].r.days[a].slice(0, 3));
  assert.equal(rows[0].r.days[a].length, 4);
});

test('Pairwise overlap is insufficient when there is no common day or contract for the group', () => {
  const { calc, compareGroup, compareSeries } = createAnalytics({}, { unit: 'SOL' }, add);
  const period = dates(3);
  const [a, b, c] = period;
  const rows = [
    [a, b],
    [b, c],
    [a, c],
  ].map((pair) => calc({ days: Object.fromEntries(pair.map((d) => [d, [tokenClose(1, 'same')]])) }, period));
  for (const basis of ['days', 'tokens']) {
    const group = compareGroup(rows, period, basis);
    assert.deepEqual(group.known, [2, 2, 2]);
    assert.equal(group.commonDays.size, 0);
    assert.equal(group.commonPairs.size, 0);
    assert.equal(group.tokens, 0);
    assert.deepEqual(group.used, []);
    for (const x of group.people) {
      assert.equal(x.t.n, 0);
      assert.equal(x.t.ret, null);
      assert.equal(x.avg, null);
      assert.equal(compareSeries(x, period).maxDrawdown, null);
    }
  }
});

test('A single participant retains unidentified trades for every comparison basis', () => {
  const { calc, compareGroup } = createAnalytics({}, { unit: 'SOL' }, add);
  const period = dates(2);
  const [a, b] = period;
  const x = calc({ days: { [a]: [close(1)], [b]: [tokenClose(2, 'Z')] } }, period);
  for (const basis of ['full', 'days', 'tokens']) {
    const group = compareGroup([x], period, basis);
    assert.deepEqual(group.known, [1]);
    assert.deepEqual(group.used, period);
    assert.deepEqual(group.commonPairs, new Set([b + '|Z']));
    assert.equal(group.people[0].t.n, 2);
    assert.equal(group.people[0].t.p, 3);
  }
  assert.throws(() => compareGroup([x], period, 'other'), RangeError);
});

test('Gaps keep the running total and peak, including an initial loss and a flat close', () => {
  const { calc, compareSeries } = createAnalytics({}, { unit: 'SOL' }, add);
  const period = dates(9);
  const [a, b, c, d, e, f, g, h] = period;
  const x = calc(
    {
      days: {
        [b]: [close(-0.1)],
        [c]: [close(0.4)],
        [e]: [close(-0.6)],
        [f]: [close(0)],
        [g]: [close(0.1)],
        [h]: [close(1)],
      },
    },
    period,
  );
  assert.deepEqual(compareSeries(x, period), {
    daily: [null, -0.1, 0.4, null, -0.6, 0, 0.1, 1, null],
    cumulative: [null, -0.1, 0.3, null, -0.3, -0.3, -0.2, 0.8, null],
    drawdown: [null, -0.1, 0, null, -0.6, -0.6, -0.5, 0, null],
    maxDrawdown: 0.6,
  });
  assert.deepEqual(compareSeries(x, [a, d]), {
    daily: [null, null],
    cumulative: [null, null],
    drawdown: [null, null],
    maxDrawdown: null,
  });
  assert.equal(compareSeries(x, [f]).maxDrawdown, 0);
  assert.equal(compareSeries(x, [b]).maxDrawdown, 0.1);
});

test('Shared-token series use the filtered model currency without double conversion', () => {
  const period = dates(3);
  const [a, b, c] = period;
  const base = { rate: 110, sol: { [a]: 100, [b]: 120, [c]: 200 } };
  const first = {
    days: {
      [a]: [tokenClose(0.1, 'common'), tokenClose(4, 'other')],
      [b]: [close(8)],
      [c]: [tokenClose(-0.2, 'common')],
    },
  };
  const second = { days: { [a]: [tokenClose(1, 'common')], [c]: [tokenClose(1, 'common')] } };
  for (const unit of ['day', 'USD', 'SOL']) {
    const { calc, compareGroup, compareSeries } = createAnalytics(base, { unit }, add);
    const group = compareGroup([calc(first, period), calc(second, period)], period, 'tokens');
    const x = group.people[0];
    const series = compareSeries(x, period);
    assert.deepEqual(series.daily, unit === 'day' ? [10, null, -40] : [0.1, null, -0.2]);
    assert.deepEqual(series.cumulative, unit === 'day' ? [10, null, -30] : [0.1, null, -0.1]);
    assert.deepEqual(series.drawdown, unit === 'day' ? [0, null, -40] : [0, null, -0.2]);
    assert.equal(series.maxDrawdown, unit === 'day' ? 40 : 0.2);
    assert.equal(series.cumulative.at(-1), x.t.p);
    assert.equal(x.t.ret, -5);
  }
});

test('Loss Impact removes just one worst close per day and never revises actual totals', () => {
  const { calc, aggregate, tradeImpact } = createAnalytics({}, { unit: 'SOL' }, add);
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
  const impact = tradeImpact([result], days, 'loss');
  assert.deepEqual(
    impact.filter((x) => x.reversal).map((x) => x.d),
    [a],
  );
  for (const x of impact) assert.equal(x.simulated, x.worst ? x.t.wo : null);
  near(result.what, 0.13);
  near(aggregate([result]).p, -0.08);
  assert.equal(result.t.n, 9);
});

test('Trade Impact visits every active strategy by descending date and input order without mutation', () => {
  const { calc, tradeImpact } = createAnalytics({}, { unit: 'SOL' }, add);
  const days = dates(5);
  const [a, b, c, d, e] = days;
  const rows = [
    calc({ id: 9, days: { [a]: [close(0)], [c]: [close(1), close(-2)], [d]: [close(1)] } }, days),
    calc({ id: 1, days: { [b]: [], [c]: [close(2)], [e]: [close(-1)] } }, days),
  ];
  const period = [b, a, e, c, c, add(e, 1)];
  const before = structuredClone({ rows, period });
  for (const mode of ['loss', 'win', 'both']) {
    const result = tradeImpact(rows, period, mode);
    assert.deepEqual(
      result.map(({ r, d }) => [r.id, d]),
      [
        [1, e],
        [9, c],
        [1, c],
        [9, a],
      ],
    );
    assert.equal(result[1].r, rows[0].r);
    assert.equal(result[1].t, rows[0].ds[c]);
  }
  assert.deepEqual({ rows, period }, before);
  assert.deepEqual(tradeImpact([], period, 'win'), []);
  assert.deepEqual(tradeImpact(rows, [], 'both'), []);
  assert.throws(() => tradeImpact(rows, days, 'unknown'), RangeError);
});

test('Both extremes always identify the first matching close and exclude exactly one tied value', () => {
  const { calc, tradeImpact } = createAnalytics({}, { unit: 'SOL' }, add);
  const [d] = dates(1);
  const ops = [close(1), close(-4), close(3), close(-4), close(3)];
  const row = calc({ days: { [d]: ops } }, [d]);
  for (const [mode, expected, reversal] of [
    ['loss', 3, true],
    ['win', -4, false],
    ['both', 0, false],
  ]) {
    const [item] = tradeImpact([row], [d], mode);
    assert.equal(item.worst, ops[1]);
    assert.equal(item.best, ops[2]);
    assert.equal(item.simulated, expected);
    assert.equal(item.reversal, reversal);
  }
});

test('Missing extremes and no remaining closes differ from an actual flat result', () => {
  const { calc, tradeImpact } = createAnalytics({}, { unit: 'SOL' }, add);
  const [d] = dates(1);
  for (const [values, loss, win, both] of [
    [[1], null, null, null],
    [[-1], null, null, null],
    [[0], null, null, null],
    [[0, 0, 0], null, null, null],
    [[-1, -2, -3], -3, null, null],
    [[1, 2, 3], null, 3, null],
    [[-1, 0], 0, null, null],
    [[1, 0], null, 0, null],
    [[-1, 1], 1, -1, null],
    [[-1, 1, 0], 1, -1, 0],
    [[-10, -0.3, 0.1, 0.2, 5], 5, -10, 0],
  ]) {
    const ops = values.map((v) => close(v));
    const row = calc({ days: { [d]: ops } }, [d]);
    for (const [mode, expected] of Object.entries({ loss, win, both })) {
      const [item] = tradeImpact([row], [d], mode);
      assert.equal(item.worst === null, !values.some((v) => v < 0));
      assert.equal(item.best === null, !values.some((v) => v > 0));
      assert.equal(item.simulated, expected);
      if (!expected || !item.t.p) assert.equal(item.reversal, false);
    }
  }
});

test('Trade Impact keeps SOL for fixed USD and uses daily prices for both reversal directions', () => {
  const days = dates(2);
  const [a, b] = days;
  const base = { rate: 80, sol: { [a]: 50, [b]: 120 } };
  for (const unit of ['SOL', 'fixed', 'day']) {
    const { calc, tradeImpact } = createAnalytics(base, { unit }, add);
    const row = calc(
      {
        days: {
          [a]: [close(-0.8), close(0.3), close(0.1)],
          [b]: [close(0.8), close(-0.3), close(-0.1)],
        },
      },
      days,
    );
    const [green, red] = tradeImpact([row], days, 'both');
    assert.equal(red.simulated, unit === 'day' ? 5 : 0.1);
    assert.equal(green.simulated, unit === 'day' ? -12 : -0.1);
    assert.equal(red.reversal, true);
    assert.equal(green.reversal, true);
    const [withoutBest] = tradeImpact([row], days, 'win');
    assert.equal(withoutBest.simulated, unit === 'day' ? -48 : -0.4);
    assert.equal(withoutBest.reversal, true);
    const [, withoutWorst] = tradeImpact([row], days, 'loss');
    assert.equal(withoutWorst.simulated, unit === 'day' ? 20 : 0.4);
    assert.equal(withoutWorst.reversal, true);
  }
});

test('Trade reversals require a strict sign change above the existing tolerance', () => {
  const { calc, tradeImpact } = createAnalytics({}, { unit: 'SOL' }, add);
  const [d] = dates(1);
  for (const sign of [1, -1]) {
    for (const value of [1e-11, 1e-10, 1.1e-10]) {
      const row = calc({ days: { [d]: [close(-sign), close(sign * value)] } }, [d]);
      const [item] = tradeImpact([row], [d], sign === 1 ? 'loss' : 'win');
      assert.equal(item.simulated, sign * value);
      assert.equal(item.reversal, value > 1e-10);
    }
  }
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
