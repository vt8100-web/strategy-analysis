'use strict';

// Converts an authorized PAPER snapshot locally. There is no HTTP or credential handling here.
const fs = require('node:fs');
const path = require('node:path');
require('../src/data.js');
const { parse } = globalThis.StrategyData;

const clock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function check(ok, reason) {
  if (!ok) throw new Error(reason);
}

function utc(value) {
  const iso = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?Z$/;
  check(typeof value === 'string' && iso.test(value), 'Expected an ISO timestamp in UTC with Z.');
  const n = Date.parse(value);
  check(Number.isFinite(n) && new Date(n).toISOString().slice(0, 19) === value.slice(0, 19),
    'Invalid UTC date.');
  return n;
}

function local(ms) {
  const v = Object.fromEntries(clock.formatToParts(ms).map(p => [p.type, p.value]));
  return v.year + '-' + v.month + '-' + v.day + ' ' + v.hour + ':' + v.minute + ':' + v.second;
}

function scope(team, stats) {
  check(team?.workspace?.mode === 'paper' && stats?.portfolio === 'paper',
    'Stop. Select one authorized PAPER workspace and portfolio.');
  for (const data of [team, stats]) {
    check(Array.isArray(data.strategies) && Array.isArray(data.archived),
      'Missing current or archived catalog. Do not assume an empty list.');
    const seen = new Set();
    for (const s of [...data.strategies, ...data.archived]) {
      check(typeof s?.id === 'string' && s.id.trim() && !seen.has(s.id),
        'A strategy ID is missing or duplicated.');
      seen.add(s.id);
      check((data !== team || s.mode === 'paper') &&
        (s.mode === undefined || s.mode === 'paper') &&
        (s.portfolio === undefined || s.portfolio === 'paper'), 'Mixed or unknown strategy mode.');
    }
  }
}

// Only express current rules that have an unambiguous representation in format v1.
// For example, a time-delayed trail cannot be drawn as an always-on trail.
function currentPlan(s) {
  const e = s?.exits;
  const valid = v => Number.isFinite(v) && v >= 0;
  const pair = (low, high) => valid(low) && valid(high) && high >= low;
  if (!Array.isArray(s?.streams) || s.streams.length !== 1 ||
      !['bonding', 'graduated'].includes(s.streams[0]) ||
      !valid(s.tradeSol) || !s.tradeSol || !pair(s.minMarketCapUsd, s.maxMarketCapUsd) ||
      ![s.dipPct, s.minLiquidityUsd, s.minVolume24hUsd, s.maxTop10Percent, s.maxDevPercent].every(valid) ||
      !Array.isArray(e?.takeProfits) || !Array.isArray(e.stopLosses) ||
      e.scaleOut || e.lockStepPct || e.lockDropsTrail || s.deadBuyCut != null) return;
  const plan = {
    stage: s.streams[0], size: s.tradeSol, cap: [s.minMarketCapUsd, s.maxMarketCapUsd],
    dip: s.dipPct, liquidity: s.minLiquidityUsd, volume: s.minVolume24hUsd,
    top: s.maxTop10Percent, dev: s.maxDevPercent, tp: [], trail: [],
  };
  if (pair(s.minAgeMinutes, s.maxAgeMinutes)) plan.age = [s.minAgeMinutes, s.maxAgeMinutes];
  for (const p of e.takeProfits) {
    if (!valid(p?.gainPct) || !p.gainPct || !valid(p.sellPct) || !p.sellPct ||
        p.sellPct > 100 || p.pullbackPct) return;
    plan.tp.push([p.gainPct, p.sellPct]);
  }
  for (const p of e.stopLosses) {
    if (p?.sellPct !== 100 || !valid(p.lossPct)) return;
    if (p.trailing === true) {
      const arm = p.armAtGainPct ?? 0;
      if (!valid(arm) || p.afterMinutes || !p.trailDistancePct || p.trailDistancePct !== p.lossPct) return;
      plan.trail.push([arm, p.trailDistancePct]);
    } else if (!p.armAtGainPct && !p.afterMinutes && p.lossPct > 0 && plan.hard == null) {
      plan.hard = p.lossPct;
    } else if (!p.armAtGainPct && p.lossPct === 0 && valid(p.afterMinutes) && plan.be == null) {
      plan.be = p.afterMinutes;
    } else return;
  }
  if (s.drain != null) {
    if (!valid(s.drain.minutes) || !valid(s.drain.dropPct)) return;
    plan.drain = { minutes: s.drain.minutes, dropPct: s.drain.dropPct };
  }
  if (e.stall != null) {
    if (!valid(e.stall.minutes) || !valid(e.stall.armAtGainPct)) return;
    plan.stall = { minutes: e.stall.minutes, armAtGainPct: e.stall.armAtGainPct };
  }
  return plan;
}

function strategy(s, archived, until) {
  const item = {
    id: s.id, name: s.name, archived,
    activity: s.traded === true ? 'traded' : s.traded === false ? 'never' : 'unknown',
  };
  for (const [from, to] of [['startedAt', 'start'], ['archivedAt', 'archived_on']]) {
    if (s[from] == null || (to === 'archived_on' && !archived)) continue;
    const n = typeof s[from] === 'number' ? s[from] : utc(s[from]);
    check(n >= 1e12 && n <= until, 'Check strategy times (epoch milliseconds or ISO UTC) and cutoff.');
    item[to] = local(n).slice(0, 10);
  }
  // Current take-profit targets are gains, not the fractions of the position sold.
  const levels = s.settings?.exits?.takeProfits;
  if (!archived && Array.isArray(levels) && levels.length &&
    levels.every(p => Number.isFinite(p?.gainPct) && p.gainPct > 0 &&
      Number.isFinite(p.sellPct) && p.sellPct > 0 && p.sellPct <= 100)) {
    item.tags = [...new Set(levels.map(p => p.gainPct === 100 ? '2x' : 'TP ' + p.gainPct + '%'))];
  }
  const plan = !archived && currentPlan(s.settings);
  if (plan) item.plan = plan;
  return item;
}

function checkPage(page, cursor, seen) {
  check(page && page.cursor === cursor && Array.isArray(page.trades), 'Missing or out-of-order trade page.');
  const next = page.nextCursor;
  if (next === null) return null;
  check(typeof next === 'string' && next.trim(), 'Missing nextCursor. A final null is required.');
  check(!seen.has(next), 'Repeated nextCursor. Stop and check pagination.');
  seen.add(next);
  return next;
}

function summarize(portfolio, team, stats, pages, duplicates, since) {
  const controls = new Map([...stats.strategies, ...stats.archived].map(s => [s.id, s]));
  const catalog = new Map([...team.strategies, ...team.archived].map(s => [s.id, s]));
  const archived = new Set(stats.archived.map(s => s.id));
  const items = portfolio.strategies.map(s => ({
    id: s.id, archived: s.archived, activity: s.activity, closes: 0, wins: 0,
    cost_sol: null, pnl_sol: null, missing_addresses: 0, warnings: [],
  }));
  const byId = new Map(items.map(s => [s.id, s]));
  let first = null, last = null;
  for (const t of portfolio.trades) {
    const record = byId.get(t.strategy_id);
    record.closes++;
    if (t.pnl_sol > 0) record.wins++;
    record.cost_sol = (record.cost_sol ?? 0) + t.cost_sol;
    record.pnl_sol = (record.pnl_sol ?? 0) + t.pnl_sol;
    if (!t.token_address) record.missing_addresses++;
    if (!first || t.date < first) first = t.date;
    if (!last || t.date > last) last = t.date;
  }
  for (const row of items) {
    const stat = controls.get(row.id);
    if (!stat) row.warnings.push('Missing from get_stats');
    else if (row.archived !== archived.has(row.id)) row.warnings.push('Archive status changed');
    // Lifetime controls cannot validate an incremental slice.
    if (since != null) continue;
    if (!row.closes && row.activity !== 'never') row.warnings.push('No recovered closes');
    for (const [name, ref] of [['team', catalog.get(row.id)], ['stats', stat]]) {
      if (!ref) continue;
      if (ref.sold != null && ref.sold !== row.closes) row.warnings.push(name + ' sold differs');
      const won = ref.won ?? ref.wins;
      if (won != null && won !== row.wins) row.warnings.push(name + ' wins differ');
      const net = ref.realizedPnlSol;
      if (!Number.isFinite(net)) row.warnings.push(name + ' PnL unavailable');
      else if (Math.abs((row.pnl_sol ?? 0) - net) > 1e-9) row.warnings.push(name + ' PnL differs');
    }
    if (row.activity !== 'never' && stat?.sold == null && catalog.get(row.id).sold == null)
      row.warnings.push('No independent close count');
  }
  const statsOnly = [...controls.keys()].filter(id => !byId.has(id));
  return {
    cutoff: portfolio.cutoff, pages, reachedNull: true, duplicates, first, last,
    closes: portfolio.trades.length, strategies: items, statsOnly,
    since: since ?? null,
    coverage: since != null ? 'UPDATE_ONLY' : statsOnly.length || items.some(r => r.warnings.length)
      ? 'INDETERMINATE' : 'MATCHES_AVAILABLE_CONTROLS',
  };
}

function convert({ until, since, team, stats, pages }) {
  const end = utc(until);
  const start = since == null ? -Infinity : utc(since);
  check(start <= end, 'The start is after the cutoff.');
  scope(team, stats);
  const strategies = [
    ...team.strategies.map(s => strategy(s, false, end)),
    ...team.archived.map(s => strategy(s, true, end)),
  ];
  const ids = new Set(strategies.map(s => s.id));
  const seen = new Set(), unique = new Map(), trades = [];
  let cursor = null, duplicates = 0;
  check(Array.isArray(pages) && pages.length, 'At least one page is required.');
  for (const [i, page] of pages.entries()) {
    check(!i || cursor !== null, 'Unexpected trade page after the terminal null.');
    cursor = checkPage(page, cursor, seen);
    for (const t of page.trades) {
      check(ids.has(t?.strategyId), 'Unknown strategy in trade history.');
      check((t.mode === undefined || t.mode === 'paper') &&
        (t.portfolio === undefined || t.portfolio === 'paper'), 'Unexpected trade outside PAPER.');
      const stamp = utc(t.closedAt);
      check(stamp >= start && stamp <= end, 'Trade outside the requested time range.');
      const dateTime = local(stamp);
      const row = {
        id: t.id, strategy_id: t.strategyId,
        date: dateTime.slice(0, 10), time: dateTime.slice(11),
        pnl_sol: t.pnlSol, cost_sol: t.inSol,
        token: t.untrusted?.symbol ?? '', token_address: t.address ?? '',
      };
      const key = JSON.stringify([row.strategy_id, row.id]);
      const value = JSON.stringify([stamp, row]);
      if (unique.has(key)) {
        check(unique.get(key) === value, 'Conflicting records for the same strategy and close ID.');
        duplicates++;
        continue;
      }
      unique.set(key, value);
      trades.push(row);
    }
  }
  check(cursor === null, 'Incomplete history. Continue until nextCursor is null.');
  const output = { version: 1, cutoff: local(end), strategies, trades };
  if (Number.isFinite(team.money?.solUsd) && team.money.solUsd > 0) output.fixed_usd = team.money.solUsd;
  // Reuse the same constraints as the browser. Nothing else from the MCP responses is exported.
  const portfolio = parse(JSON.stringify(output));
  parse(JSON.stringify(portfolio));
  const report = summarize(portfolio, team, stats, pages.length, duplicates, since);
  return { portfolio, report };
}

// read(name, args) must return decoded objects from the caller's authorized MCP client.
// No credentials are accepted. The caller decides how to implement or retry a read.
async function collect(read, { until = new Date().toISOString(), since } = {}) {
  const end = utc(until);
  if (since != null) check(utc(since) <= end, 'The start is after the cutoff.');
  const team = await read('get_team', {});
  const stats = await read('get_stats', {});
  scope(team, stats);
  const query = { limit: 100, until };
  if (since != null) query.since = since;
  const pages = [], seen = new Set();
  let cursor = null;
  do {
    const args = cursor === null ? { ...query } : { ...query, cursor };
    const response = await read('get_trades', args);
    const page = { cursor, trades: response?.trades, nextCursor: response?.nextCursor };
    cursor = checkPage(page, cursor, seen);
    pages.push(page);
  } while (cursor !== null);
  return convert({ until, since, team, stats, pages });
}

function run(input, output, root = path.resolve(__dirname, '..')) {
  const dir = path.join(root, 'private');
  check(fs.realpathSync(dir) === dir, 'Use a regular private directory.');
  const location = name => {
    const resolved = path.resolve(root, name);
    check(path.dirname(resolved) === dir && /\.json$/i.test(resolved),
      'Choose a JSON file directly under private/.');
    return resolved;
  };
  const source = location(input), destination = location(output);
  const checks = destination.replace(/\.json$/i, '.checks.json');
  check(fs.lstatSync(source).isFile() && !fs.lstatSync(source).isSymbolicLink(), 'Use a regular input file.');
  check(!fs.existsSync(destination) && !fs.existsSync(checks), 'Output already exists. Choose a new name.');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(source));
  let snapshot;
  try {
    snapshot = JSON.parse(text);
  } catch {
    throw new Error('Invalid snapshot JSON.');
  }
  const { portfolio, report } = convert(snapshot);
  const options = { flag: 'wx', mode: 0o600 };
  fs.writeFileSync(checks, JSON.stringify(report, null, 2), options);
  fs.writeFileSync(destination, JSON.stringify(portfolio), options);
  return report;
}

if (require.main === module) {
  try {
    check(process.argv.length === 4, 'Usage: node tools/hotbot.js private/hotbot.json private/import.json');
    const result = run(process.argv[2], process.argv[3]);
    console.log(result.coverage, '· pages', result.pages, '· closes', result.closes);
    console.log('Review the private .checks.json report before importing. Keep both files private.');
  } catch (error) {
    console.error('Import stopped.', error.message);
    process.exitCode = 1;
  }
}
module.exports = { collect, convert, run };
