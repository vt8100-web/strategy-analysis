'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
require('../src/data.js');
const { parse, merge, toBase, strategyTags } = globalThis.StrategyData;

const header =
  'trade_id,strategy_id,strategy_name,date,time,pnl_sol,cost_sol,token,token_address,sol_usd,fg,archived';
const line = 't1,s1,North,2024-02-29,19:55:37,-0.0034,0.2,T1,token-id,110,0,true';
const csv = (...rows) => parse([header, ...rows].join('\r\n'));
const sample = {
  version: 1,
  strategies: [{ id: 's1', name: 'North' }],
  trades: [
    { id: 't1', strategy_id: 's1', date: '2024-02-29', time: '19:55:37', pnl_sol: -0.0034, cost_sol: 0.2 },
  ],
};
const json = (fields = {}) => parse(JSON.stringify({ ...sample, ...fields }));

test('JSON profit tags are validated, deduplicated and copied without changing the CSV schema', () => {
  const tagged = (tags) => json({ strategies: [{ ...sample.strategies[0], tags }] });
  for (const invalid of ['Ladder', null, {}, [15], [null], [''], ['   '], ['bad\0tag'], ['x'.repeat(257)]])
    assert.throws(() => tagged(invalid), /tags/);
  const expected = ['Runner', 'Timed exit'];
  const saved = tagged([' Runner ', 'runner', 'Timed exit', 'TIMED  EXIT']);
  assert.deepEqual(saved.strategies[0].tags, expected);
  assert.deepEqual(parse(JSON.stringify(saved)), saved);
  assert.equal(Object.hasOwn(csv(line).strategies[0], 'tags'), false);
  assert.deepEqual(toBase(csv(line)).BASE.rows[0].tags, []);
  const row = toBase(saved).BASE.rows[0];
  assert.deepEqual(row.tags, expected);
  row.tags.push('New');
  assert.deepEqual(saved.strategies[0].tags, expected);
  assert.deepEqual(merge(saved, json()).strategies[0].tags, expected);
  assert.deepEqual(merge(saved, csv(line.replace('t1,', 't2,'))).strategies[0].tags, expected);
  assert.deepEqual(merge(saved, tagged(['Ladder'])).strategies[0].tags, ['Ladder']);
  assert.deepEqual(merge(saved, tagged([])).strategies[0].tags, []);
});

test('Profit groups keep custom labels and ignore family, entry filters and realized results', () => {
  const strategy = {
    ...sample.strategies[0],
    family: 'Runner',
    tags: ['ShieldBot', 'Sniper', 'SL30', '30', '50%', 'Timed exit'],
  };
  const data = json({ strategies: [strategy], trades: [{ ...sample.trades[0], pnl_sol: 0.2 }] });
  const row = toBase(data).BASE.rows[0];
  assert.equal(row.family, 'Runner');
  assert.deepEqual(strategyTags(row), [{ key: 'tag:timed exit', label: 'Timed exit', source: 'tag' }]);
  assert.deepEqual(data.strategies[0].tags, strategy.tags);
});

test('Explicit target and style aliases in English and Spanish use stable profit keys', () => {
  const keys = (name) => strategyTags({ name }).map((t) => t.key);
  for (const name of ['Quick flip 30%', 'QuickFlip_TP30', 'Flip rápido 30%', 'Venta rápida al 30%'])
    assert.deepEqual(keys(name), ['style:quick-flip', 'target:30'], name);
  for (const name of ['TP 50%', 'take50', 'Take Profit at +50%', 'Objetivo de 50%', 'Toma de ganancias 50%'])
    assert.deepEqual(keys(name), ['target:50'], name);
  for (const name of ['TP100', '2X', 'TP 2 x', 'x2', '2×', 'TP 100% + 2x'])
    assert.deepEqual(strategyTags({ name }), [{ key: 'target:100', label: '2x', source: 'name' }], name);
  assert.deepEqual(keys('Ventas escalonadas 3X'), ['style:ladder', 'target:200']);
  assert.deepEqual(keys('Runner TP 12,5%'), ['style:runner', 'target:12.5']);
  assert.deepEqual(keys('1.5x'), ['target:50']);
});

test('Ambiguous numbers, percentages, currencies and entry conditions are not profit evidence', () => {
  for (const name of [
    'ShieldBot 30',
    'Sniper 50%',
    'Dip 30%, SL 20% and $40',
    'SL -2x',
    'TP $30',
    'TP30 USD',
    'TP1: 30%',
    'TP -30%',
    'No Runner',
    'Sin escalera',
    '3x leverage',
    'Entry 3x',
    'next2x',
    '1x 0.5x',
  ])
    assert.deepEqual(strategyTags({ name }), [], name);
  assert.deepEqual(strategyTags({ name: 'Quick flip 30' }), [
    { key: 'style:quick-flip', label: 'Quick flip', source: 'name' },
  ]);
});

test('Only positive exits at distinct verified gain levels imply a ladder, never a runner', () => {
  const plan = {
    tp: [
      [30, 40],
      [30, 30],
      [50, 0],
      [0, 10],
    ],
    trail: [[100, 20]],
    hard: 25,
  };
  const row = { name: 'TP70', tags: [] };
  assert.deepEqual(strategyTags(row, plan), [{ key: 'target:30', label: 'TP 30%', source: 'plan' }]);
  plan.tp.push([200, 20]);
  assert.deepEqual(strategyTags(row, plan), [
    { key: 'target:30', label: 'TP 30%', source: 'plan' },
    { key: 'target:200', label: '3x', source: 'plan' },
    { key: 'style:ladder', label: 'Ladder', source: 'plan' },
  ]);
  assert.deepEqual(strategyTags({ ...row, arch: true }, plan), [
    { key: 'target:70', label: 'TP 70%', source: 'name' },
  ]);
  assert.deepEqual(row.tags, []);
});

test('An imported target takes precedence over an outdated name even without a plan', () => {
  assert.deepEqual(strategyTags({ name: 'Old TP 90%', tags: ['TP 30%'], arch: true }), [
    { key: 'target:30', label: 'TP 30%', source: 'tag' },
  ]);
});

test('Explicit aliases win over plan and name suggestions, which are never saved', () => {
  const data = json({
    strategies: [{ ...sample.strategies[0], name: 'Runner ladder 2x', tags: ['Escalera', 'TP 100%', '2x'] }],
  });
  const row = toBase(data).BASE.rows[0];
  const before = JSON.stringify(row);
  assert.deepEqual(
    strategyTags(row, {
      tp: [
        [100, 40],
        [50, 60],
      ],
    }),
    [
      { key: 'style:ladder', label: 'Ladder', source: 'tag' },
      { key: 'target:100', label: '2x', source: 'tag' },
      { key: 'target:50', label: 'TP 50%', source: 'plan' },
      { key: 'style:runner', label: 'Runner', source: 'name' },
    ],
  );
  assert.equal(JSON.stringify(row), before);
  assert.deepEqual(data.strategies[0].tags, ['Escalera', 'TP 100%', '2x']);
});

test('Provisional and native IDs overlapping in one second require review in either merge direction', () => {
  const local = json({ trades: [{ ...sample.trades[0], id: 'src-123456789abcdef012345678-1' }] });
  assert.throws(() => merge(local, json()), /Overlapping provisional/);
  assert.throws(() => merge(json(), local), /Overlapping provisional/);
  assert.deepEqual(merge(local, local), local);
  assert.equal(merge(local, json({ trades: [{ ...sample.trades[0], time: '19:55:38' }] })).trades.length, 2);
});

test('Both public examples describe the same portfolio and round-trip through JSON', () => {
  const load = (file) => parse(readFileSync(join(__dirname, '../examples', file), 'utf8'));
  const data = load('trades.csv');
  assert.deepEqual(data, load('portfolio.json'));
  assert.deepEqual(parse(JSON.stringify(data)), data);
  assert.deepEqual(merge(data, data), data);
});

test('Quoted commas, escaped quotes, embedded line breaks and a BOM survive import', () => {
  const raw =
    '\uFEFF' +
    header +
    '\r\n' +
    '001,"02","A, ""special""\r\nname",2023-12-15,00:00:00,+0.04,1e-2,"B,C","token""id",,,\r\n';
  const data = parse(raw);
  assert.equal(data.strategies[0].name, 'A, "special"\r\nname');
  assert.equal(data.strategies[0].id, '02');
  assert.equal(data.trades[0].id, '001');
  assert.equal(data.trades[0].token, 'B,C');
  assert.equal(data.trades[0].token_address, 'token"id');
  assert.equal(data.trades[0].cost_sol, 0.01);
  assert.equal(data.fixed_usd, null);
  assert.deepEqual(data.daily, {});
});

test('Optional blank CSV fields keep missing prices and token IDs unknown', () => {
  assert.deepEqual(csv('t1,s1,North,2024-02-29,19:55:37,-0.0034,.2,,,,,'), json());
  const base = toBase(json()).BASE;
  assert.equal(base.rate, null);
  assert.deepEqual(base.sol, {});
  assert.deepEqual(base.fng, {});
  assert.deepEqual(base.rows[0].days['2024-02-29'][0], [-0.0034, 0.2, '19:55:37', '', '']);
});

test('Opaque IDs are scoped to a strategy, including special object property names', () => {
  const rows = ['1', '01', '__proto__', 'constructor', 'group|one'].map((id) => line.replace('s1', id));
  const portfolio = csv(...rows, ...rows);
  assert.equal(portfolio.trades.length, 5);
  const { rows: projected } = toBase(portfolio).BASE;
  assert.deepEqual(
    projected.map((r) => r.id),
    [1, 2, 3, 4, 5],
  );
  assert.deepEqual(
    projected.map((r) => r.sourceId),
    ['1', '01', '__proto__', 'constructor', 'group|one'],
  );
});

test('Derive the cutoff and fixed price chronologically, regardless of file order', () => {
  const latest = 't3,s1,North,2027-04-01,00:00:00,.1,.2,,,,,true';
  const early = 't2,s1,North,2021-01-01,23:59:59,.1,.2,,,29,100,true';
  const data = csv(latest, line, early);
  assert.equal(data.cutoff, '2027-04-01 00:00:00');
  assert.equal(data.fixed_usd, 110);
  const { BASE } = toBase(data);
  assert.equal(BASE.rows[0].start, '2021-01-01');
  assert.equal(BASE.rows[0].archdate, '2027-04-01');
  assert.deepEqual(BASE.fng['2024-02-29'], [0, 'Extreme Fear']);
  assert.deepEqual(BASE.fng['2021-01-01'], [100, 'Extreme Greed']);
});

test('Merge older trades, retain a fixed reference and apply only explicit archive changes', () => {
  const a = csv(line);
  const b = csv('t0,s1,South,2020-01-01,08:00:00,-.1,.2,,,50,,');
  const inputs = JSON.stringify([a, b]);
  const result = merge(a, b);
  assert.equal(JSON.stringify([a, b]), inputs);
  assert.equal(result.fixed_usd, 110);
  assert.equal(result.cutoff, a.cutoff);
  assert.equal(result.trades.length, 2);
  assert.deepEqual(result.strategies[0], { id: 's1', name: 'South', archived: true, activity: 'traded' });
  const reopened = merge(result, csv('t4,s1,South,2026-01-01,16:30:00,.5,.4,,,125,,false'));
  assert.equal(reopened.fixed_usd, 110);
  assert.equal(reopened.cutoff, '2026-01-01 16:30:00');
  assert.equal(reopened.strategies[0].archived, false);
  assert.equal(result.strategies[0].archived, true);
});

test('Reject conflicting trade IDs, prices and sentiment within or across files without partial writes', () => {
  const original = csv(line);
  const snapshot = JSON.stringify(original);
  for (const [variant, message] of [
    [line.replace('token-id', 'other'), /trade ID/],
    [line.replace('0.2,', '0.3,'), /trade ID/],
    [line.replace('110,', '111,'), /sol_usd/],
    [line.replace(',0,true', ',20,true'), /fg/],
  ]) {
    assert.throws(() => csv(line, variant), message);
    assert.throws(() => merge(original, csv(variant)), message);
    assert.equal(JSON.stringify(original), snapshot);
  }
  assert.equal(merge(original, csv(line)).trades.length, 1);
});

test('Daily metadata can be completed incrementally without double-counting trades', () => {
  const a = json({ daily: { '2024-02-29': { fg: 0 } } });
  const b = json({ daily: { '2024-02-29': { sol_usd: 105 } } });
  const result = merge(a, b);
  assert.deepEqual(result.daily['2024-02-29'], { fg: 0, sol_usd: 105 });
  assert.equal(result.trades.length, 1);
  assert.equal(result.fixed_usd, 105);
});

test('UI projection sorts time within each day and keeps calculation slots out of source data', () => {
  const original = csv(line, line.replace('t1,', 't0,').replace('19:55:37', '05:30:00'));
  const before = JSON.stringify(original);
  const day = toBase(original).BASE.rows[0].days['2024-02-29'];
  assert.deepEqual(
    day.map((t) => t[2]),
    ['05:30:00', '19:55:37'],
  );
  day[0][5] = 12;
  assert.equal(JSON.stringify(original), before);
});

test('Plan fields are checked before presentation and copied without sharing nested arrays', () => {
  const plan = {
    stage: 'bonding',
    size: 0.1,
    cap: [15000, 30000],
    dip: 3,
    liquidity: 9000,
    volume: 20000,
    top: 20,
    age: [5, 40],
    dev: 12,
    tp: [
      [18, 60],
      [32, 40],
    ],
    hard: null,
    trail: [[12, 5]],
    be: 5,
    stall: { minutes: 4, armAtGainPct: 10 },
    drain: { minutes: 2, dropPct: 8 },
    dead: null,
  };
  const withPlan = (values) => json({ strategies: [{ ...sample.strategies[0], plan: values }] });
  const data = withPlan(plan);
  const ui = toBase(data);
  assert.deepEqual(ui.plans[1], plan);
  ui.plans[1].tp[0][0] = 20;
  assert.equal(data.strategies[0].plan.tp[0][0], 18);
  for (const invalid of [{ cap: [9, 5] }, { trail: 'none' }, { stall: {} }, { tp: [[10]] }, { dip: '<bad>' }])
    assert.throws(() => withPlan({ ...plan, ...invalid }), /plan/);
});

test('Reject malformed CSV, unsupported versions, bad timestamps and invalid financial fields', () => {
  for (const input of ['', header, 'wrong,header\n0,1', '{"bad":', '[]', '{}'])
    assert.throws(() => parse(input));
  for (const row of [
    line + ',',
    line.slice(0, line.lastIndexOf(',')),
    line.replace('North', '"North'),
    line.replace('North', 'Nor"th'),
    line.replace('North', '"North"x'),
    line.replace('true', 'yes'),
    line.replace('2024', '2023'),
    line.replace('19:55:37', '24:00:00'),
    line.replace('0.2,', '0,'),
    line.replace('110,', '-10,'),
    line.replace(',0,true', ',101,true'),
    line.replace('0.2,', '0x02,'),
  ])
    assert.throws(() => csv(row), Error, row);
  for (const invalid of [
    { version: 2 },
    { fixed_usd: -1 },
    { cutoff: '2024-02-29 19:55:36' },
    { strategies: [] },
    { strategies: [...sample.strategies, ...sample.strategies] },
    { trades: [] },
    { daily: { '2024-02-29': { fg: 3.5 } } },
    { daily: { '2024-02-31': {} } },
  ])
    assert.throws(() => json(invalid));
  for (const invalid of [
    { id: 1 },
    { strategy_id: 'absent' },
    { pnl_sol: '1' },
    { cost_sol: null },
    { token: 0 },
  ])
    assert.throws(() => json({ trades: [{ ...sample.trades[0], ...invalid }] }));
});

test('Reject oversized fields while accepting the documented maximum length', () => {
  assert.throws(() => csv(line.replace('North', 'X'.repeat(257))), /256/);
  assert.equal(csv(line.replace('North', 'X'.repeat(256))).strategies[0].name.length, 256);
});

const registry = (strategies) => json({ cutoff: '2024-02-01 14:30:00', strategies, trades: [] });

test('A registry without closes preserves activity and archive status without inventing performance', () => {
  const data = registry([
    { id: 'past', name: 'North', activity: 'traded', archived: true },
    { id: 'new', name: 'North', activity: 'never' },
    { id: 'missing', name: 'North', archived: true },
  ]);
  const { BASE } = toBase(data);
  assert.deepEqual(
    BASE.rows.map((r) => [r.sourceId, r.activity, r.arch]),
    [
      ['past', 'traded', true],
      ['new', 'never', false],
      ['missing', 'unknown', true],
    ],
  );
  assert.equal(data.trades.length, 0);
  assert.equal(BASE.rate, null);
  for (const row of BASE.rows) {
    assert.deepEqual(row.days, {});
    assert.equal(row.start, '');
  }
  assert.deepEqual(parse(JSON.stringify(data)), data);
  assert.throws(() => json({ trades: [] }), /cutoff/);
  assert.throws(() => registry([{ id: 's1', name: 'North', activity: 'inactive' }]), /activity/);
  assert.throws(() => json({ strategies: [{ id: 's1', name: 'North', activity: 'never' }] }), /never/);
});

test('Incremental registry updates retain history and add active and archived strategies by ID', () => {
  const original = registry([
    { id: 's1', name: 'North', activity: 'never' },
    { id: 's2', name: 'North', activity: 'traded', archived: true },
  ]);
  const current = merge(original, json());
  assert.equal(current.strategies[0].activity, 'traded');
  assert.equal(original.strategies[0].activity, 'never');
  const expanded = merge(
    current,
    registry([
      { id: 's1', name: 'Renamed', archived: true },
      { id: 's2', name: 'North' },
      { id: 's3', name: 'New', activity: 'never' },
      { id: 's4', name: 'New', archived: true, activity: 'unknown' },
    ]),
  );
  assert.deepEqual(
    expanded.strategies.map((s) => [s.id, s.activity, s.archived]),
    [
      ['s1', 'traded', true],
      ['s2', 'traded', true],
      ['s3', 'never', false],
      ['s4', 'unknown', true],
    ],
  );
  assert.equal(expanded.strategies[0].name, 'Renamed');
  assert.deepEqual(expanded.trades, current.trades);
  assert.equal(toBase(expanded).BASE.rows.filter((row) => Object.keys(row.days).length).length, 1);
  assert.throws(() => merge(expanded, original), /previously traded/);
  assert.deepEqual(merge(expanded, expanded), expanded);
});

test('A growing synthetic portfolio retains every strategy and close across imports', () => {
  const strategies = Array.from({ length: 3001 }, (_, i) => ({
    id: 's' + i,
    name: 'Synthetic ' + i,
    archived: i % 3 !== 0,
  }));
  const trades = Array.from({ length: 30010 }, (_, i) => ({
    ...sample.trades[0],
    strategy_id: strategies[i % strategies.length].id,
    id: 't' + i,
  }));
  const portfolio = merge(registry(strategies.slice(0, 100)), json({ strategies, trades }));
  const rows = toBase(portfolio).BASE.rows;
  assert.equal(rows.length, strategies.length);
  assert.equal(rows.filter((r) => !r.arch).length, 1001);
  assert.equal(
    rows.reduce((n, row) => n + row.days['2024-02-29'].length, 0),
    trades.length,
  );
  const fromCSV = csv(...strategies.map((s) => line.replace('s1', s.id)));
  assert.equal(fromCSV.strategies.length, strategies.length);
});
