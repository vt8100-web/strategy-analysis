'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { convert, collect, run } = require('../tools/hotbot.js');
const { parse, merge } = globalThis.StrategyData;
require('../src/prompts.js');
const { get } = globalThis.StrategyPrompts;
const root = path.resolve(__dirname, '..');
const read = file => readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

function fixture() {
  const until = '2026-11-02T05:25:00.000Z';
  const a = { id: '007', name: 'East', traded: true, mode: 'paper', sold: 2, wins: 1, realizedPnlSol: 0.03 };
  const b = { id: '7', name: 'East', traded: true, mode: 'paper', hidden: true, realizedPnlSol: -0.01 };
  const c = { id: 'c', name: 'West', mode: 'paper', traded: false, realizedPnlSol: 0, sold: 0, wins: 0 };
  const t = {
    id: '01', strategyId: '007', closedAt: '2026-11-01T06:15:00.220Z',
    inSol: 0.24, pnlSol: 0.03, address: 'ExampleMintA',
    untrusted: { symbol: 'E', reason: 'do not deliver' }, wallet: 'do not deliver',
  };
  const t2 = { ...t, id: '02', closedAt: '2026-11-01T07:15:00.221Z', pnlSol: 0 };
  const t3 = { ...t, strategyId: '7', closedAt: '2026-03-08T05:55:00.000Z', pnlSol: -0.01 };
  return {
    until,
    team: {
      workspace: { mode: 'paper', wallet: 'do not deliver' },
      money: { solUsd: 125, balance: 'do not deliver' },
      strategies: [
        { ...a, status: 'paused', startedAt: Date.parse('2026-11-01T02:00:00Z'),
          settings: { tradeSol: 0.5, budgetSol: 5, exits: { takeProfits: [
            { gainPct: 30, sellPct: 40 }, { gainPct: 100, sellPct: 60 },
          ] } } },
        c,
      ],
      archived: [{ ...b, archivedAt: Date.parse('2026-05-02T02:00:00Z') }],
    },
    stats: {
      portfolio: 'paper',
      strategies: [{ id: '007', portfolio: 'paper', sold: 2, won: 1, realizedPnlSol: 0.03 }, c],
      archived: [{ id: '7', realizedPnlSol: -0.01 }],
    },
    pages: [
      { cursor: null, nextCursor: 'p-2', trades: [t2] },
      { cursor: 'p-2', nextCursor: 'p-3', trades: [] },
      { cursor: 'p-3', nextCursor: null, trades: [t2, t, t3] },
    ],
  };
}

test('MCP client reads only team, stats and every page, even after a short or empty page', async () => {
  const data = fixture(), calls = [];
  const readTool = async (name, args) => {
    calls.push([name, args]);
    if (name === 'get_team') return data.team;
    if (name === 'get_stats') return data.stats;
    return data.pages.find(p => p.cursor === (args.cursor ?? null));
  };
  const query = { limit: 100, until: data.until };
  const { portfolio, report } = await collect(readTool, { until: data.until });
  assert.deepEqual(calls, [
    ['get_team', {}], ['get_stats', {}], ['get_trades', query],
    ['get_trades', { ...query, cursor: 'p-2' }], ['get_trades', { ...query, cursor: 'p-3' }],
  ]);
  assert.equal(report.duplicates, 1);
  assert.equal(report.reachedNull, true);
  assert.equal(report.coverage, 'INDETERMINATE'); // Archived record has no independent count.
  assert.deepEqual(report.strategies[0].warnings, []);
  assert.equal(report.strategies[0].wins, 1);
  assert.equal(report.strategies[0].cost_sol, 0.48);
  assert.equal(report.strategies[1].pnl_sol, null);
  assert.deepEqual(portfolio.strategies.map(s => s.id), ['007', 'c', '7']);
  assert.equal(portfolio.strategies[0].start, '2026-10-31');
  assert.deepEqual(portfolio.strategies[0].tags, ['TP 30%', '2x']);
  assert.equal(portfolio.strategies[1].activity, 'never');
  assert.equal(portfolio.strategies[2].archived, true);
  assert.equal(portfolio.strategies[2].archived_on, '2026-05-01');
  assert.equal(portfolio.trades.length, 3);
  assert.equal(portfolio.trades[0].pnl_sol, 0);
  assert.equal(portfolio.trades[1].cost_sol, 0.24);
  assert.equal(portfolio.trades[1].token_address, 'ExampleMintA');
  assert.equal(portfolio.trades[1].token, 'E');
  assert.equal(portfolio.fixed_usd, 125);
  assert.deepEqual(portfolio.daily, {});
  assert.doesNotMatch(JSON.stringify({ portfolio, report }), /do not deliver|wallet|p-2|p-3|budgetSol/);
});

test('verified current rules map separately from actual costs and archived results', () => {
  const f = fixture();
  const settings = f.team.strategies[0].settings;
  Object.assign(settings, {
    streams: ['bonding'], minMarketCapUsd: 42000, maxMarketCapUsd: 82000, dipPct: 5,
    minLiquidityUsd: 1200, minVolume24hUsd: 18000, maxTop10Percent: 40, maxDevPercent: 3,
    minAgeMinutes: 1, maxAgeMinutes: 10, drain: { minutes: 1, dropPct: 15 },
  });
  settings.exits.stopLosses = [
    { trailing: true, armAtGainPct: 20, lossPct: 15, trailDistancePct: 15, sellPct: 100 },
    { lossPct: 10, sellPct: 100 },
    { lossPct: 0, afterMinutes: 12, sellPct: 100 },
  ];
  f.team.archived[0].settings = settings;
  const { portfolio } = convert(f);
  const plan = portfolio.strategies[0].plan;
  assert.deepEqual(plan.tp, [[30, 40], [100, 60]]);
  assert.deepEqual(plan.trail, [[20, 15]]);
  assert.equal(plan.be, 12);
  assert.equal(plan.hard, 10);
  assert.equal(plan.size, 0.5);
  assert.equal(portfolio.trades[0].cost_sol, 0.24);
  assert.equal(portfolio.strategies[2].plan, undefined);
  assert.equal(portfolio.strategies[2].tags, undefined);
  for (const change of [
    s => { s.streams.push('graduated'); }, s => { delete s.minLiquidityUsd; },
    s => { s.exits.stopLosses[0].afterMinutes = 8; }, s => { s.deadBuyCut = 75; },
    s => { s.exits.scaleOut = {}; }, s => { s.exits.takeProfits[0].pullbackPct = 2; },
  ]) {
    const copy = structuredClone(f);
    change(copy.team.strategies[0].settings);
    assert.equal(convert(copy).portfolio.strategies[0].plan, undefined);
  }
});

test('Chicago autumn repeated hour and midnight rollover keep both stable IDs', () => {
  const { portfolio: p } = convert(fixture());
  assert.equal(p.cutoff, '2026-11-01 23:25:00');
  assert.equal(p.trades[0].time, '01:15:00');
  assert.equal(p.trades[1].time, '01:15:00');
  assert.notEqual(p.trades[0].id, p.trades[1].id);
  assert.equal(p.trades[2].date, '2026-03-07');
  assert.equal(p.trades[2].time, '23:55:00');
  assert.deepEqual(parse(JSON.stringify(p)), p);
});

test('spring daylight saving has no 02:00 hour in Chicago', () => {
  const f = fixture();
  f.pages[2].trades[2].closedAt = '2026-03-08T08:01:00Z';
  assert.equal(convert(f).portfolio.trades[2].time, '03:01:00');
});

test('incomplete, repeated, out-of-order and continued pages fail closed', () => {
  for (const alter of [
    p => p.pop(), p => delete p[2].nextCursor, p => { p[1].nextCursor = 'p-2'; },
    p => { p[0].cursor = 'x'; }, p => { p[0].nextCursor = null; },
    p => { p[1].cursor = 'other'; }, p => { p[1].nextCursor = ''; },
  ]) {
    const snap = fixture();
    alter(snap.pages);
    assert.throws(() => convert(snap), /cursor|page|null/i);
  }
});

test('a read failure or repeated cursor does not produce a partial portfolio', async () => {
  const f = fixture();
  for (const offline of [true, false]) {
    let count = 0;
    const readTool = async name => {
      if (name === 'get_team') return f.team;
      if (name === 'get_stats') return f.stats;
      count++;
      if (count > 1 && offline) throw new Error('offline');
      return f.pages[0];
    };
    await assert.rejects(collect(readTool, { until: f.until }), /offline|Repeated/);
    assert.equal(count, 2);
  }
});

test('unknown or mixed modes stop before trade retrieval', async () => {
  for (const change of [
    f => { f.team.workspace.mode = 'real'; },
    f => { f.stats.portfolio = 'other'; },
    f => { f.team.archived[0].mode = 'live'; },
    f => { delete f.team.strategies[0].mode; },
    f => { delete f.team.archived; },
    f => { f.stats.strategies[0].portfolio = 'real'; },
  ]) {
    const f = fixture();
    change(f);
    const calls = [];
    await assert.rejects(collect(async name => {
      calls.push(name);
      return name === 'get_team' ? f.team : f.stats;
    }, { until: f.until }), /mode|PAPER|catalog/);
    assert.deepEqual(calls, ['get_team', 'get_stats']);
  }
});

test('bad timestamps, conflicting closes, orphan IDs and invalid costs cannot pass', () => {
  for (const change of [
    { closedAt: '2026-11-01 01:20' }, { closedAt: '2026-02-30T03:00:00Z' },
    { closedAt: '2026-11-02T05:25:00.001Z' }, { strategyId: 'other' }, { inSol: 0 },
    { pnlSol: '0.2' }, { id: '' }, { mode: 'real' }, { id: '02' },
  ]) {
    const f = fixture();
    Object.assign(f.pages[2].trades[1], change);
    assert.throws(() => convert(f));
  }
  const s = fixture();
  s.pages[2].trades[0] = { ...s.pages[2].trades[0], closedAt: '2026-11-01T07:15:00.222Z' };
  assert.throws(() => convert(s), /Conflicting/);
});

test('missing historical closes remain unknown and count discrepancies are explicit', () => {
  const f = fixture();
  f.pages = [{ cursor: null, nextCursor: null, trades: [] }];
  delete f.team.strategies[1].traded;
  const { portfolio, report } = convert(f);
  assert.equal(portfolio.trades.length, 0);
  assert.deepEqual(portfolio.strategies.map(s => s.activity), ['traded', 'unknown', 'traded']);
  assert.equal(report.strategies[0].pnl_sol, null);
  assert.ok(report.strategies[0].warnings.includes('stats sold differs'));
  assert.ok(report.strategies[0].warnings.includes('team PnL differs'));
  assert.equal(report.coverage, 'INDETERMINATE');
});

test('update reuses one overlapping window, preserves earlier closes and merges twice without duplicates', async () => {
  const f = fixture(), since = '2026-11-01T00:00:00Z';
  const { portfolio: prior } = convert(f);
  const another = { ...f.pages[0].trades[0], id: '03', closedAt: '2026-11-02T08:00:00Z' };
  const until = '2026-11-02T09:00:00Z';
  const { portfolio: update, report } = await collect(async (name, args) => {
    if (name === 'get_team') return f.team;
    if (name === 'get_stats') return f.stats;
    assert.equal(args.since, since);
    assert.equal(args.until, until);
    return args.cursor
      ? { trades: f.pages[0].trades, nextCursor: null }
      : { trades: [another], nextCursor: 'older' };
  }, { until, since });
  assert.equal(report.coverage, 'UPDATE_ONLY');
  assert.deepEqual(report.strategies[0].warnings, []);
  const merged = merge(prior, update);
  assert.equal(merged.trades.length, 4);
  assert.equal(merged.cutoff, '2026-11-02 03:00:00');
  assert.equal(merged.strategies[2].archived, true);
  assert.deepEqual(merge(merged, update), merged);
  assert.throws(() => convert({ ...f, since }), /outside/);
});

test('CLI writes only private output and checks, without overwriting the input or other files', t => {
  const base = mkdtempSync(path.join(tmpdir(), 'sa-paper-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const dir = path.join(base, 'private');
  mkdirSync(dir);
  const data = JSON.stringify(fixture());
  writeFileSync(path.join(dir, 'input.json'), data);
  const go = output => run('private/input.json', output, base);
  assert.throws(() => go('outside.json'), /under private/);
  assert.throws(() => go('private/input.json'), /already exists/);
  go('private/output.json');
  assert.equal(parse(readFileSync(path.join(dir, 'output.json'), 'utf8')).trades.length, 3);
  assert.ok(existsSync(path.join(dir, 'output.checks.json')));
  assert.throws(() => go('private/output.json'), /already exists/);
  assert.equal(readFileSync(path.join(dir, 'input.json'), 'utf8'), data);
});

test('English and Spanish prompts distinguish MCP full, update and offline data', () => {
  for (const language of ['en', 'es']) {
    const full = get(language, 'hotbot');
    const update = get(language, 'update', '2026-11-01');
    const offline = get(language, 'files');
    for (const text of [full, update]) {
      for (const part of ['https://api.usehotbot.com/mcp', 'PAPER', 'get_team', 'get_stats',
        'get_trades', 'nextCursor', 'null', 'until', '100', 'pnlSol', 'inSol', 'token_address',
        'closedAt', 'America/Chicago', 'tools/hotbot.js', 'activity', 'archived']) {
        assert.ok(text.includes(part), part);
      }
      assert.doesNotMatch(text, /create_strategy|strategy_action|team_action|update_strategy/);
    }
    assert.match(full, /portfolio\.json/);
    assert.match(full, /realizedPnlSol/);
    assert.doesNotMatch(full, /since = |update\.json/);
    assert.match(update, /since = 2026-11-01T00:00:00Z/);
    assert.match(update, /update\.json/);
    assert.doesNotMatch(update, /portfolio\.json|\{SINCE\}/);
    assert.throws(() => get(language, 'update'));
    assert.throws(() => get(language, 'update', '2026-02-30'));
    assert.doesNotMatch(offline, /get_team|get_stats|get_trades|https:|MCP/);
    assert.match(offline, /portfolio\.json/);
    assert.match(offline, /token_address/);
    assert.ok(read('docs/PROMPT_' + language.toUpperCase() + '.md').includes('\n' + full + '\n'));
  }
});

test('standalone entry point keeps the license and the offline network policy', () => {
  const html = read('index.html');
  assert.ok(html.includes(read('LICENSE').trim()));
  assert.ok(html.includes("connect-src 'none'"));
  assert.ok(html.indexOf('src/prompts.js') > 0 && html.indexOf('src/prompts.js') < html.indexOf('src/workspace.js'));
  require('node:vm').createScript(read('src/workspace.js'));
});
