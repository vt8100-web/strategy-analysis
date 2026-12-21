/* Strategy Analysis by VTCRYPTO • local data format v1. No storage or network access. */
(() => {
  'use strict';

  const header =
    'trade_id,strategy_id,strategy_name,date,time,pnl_sol,cost_sol,token,token_address,sol_usd,fg,archived';
  const maxBytes = 64 * 1024 * 1024;
  // A blank archive field means "leave unchanged" on an incremental import.
  // Canonical snapshots always contain a boolean, including for new strategies.
  const implicitArchive = new WeakSet();
  const fail = (message) => {
    throw new Error(message);
  };

  function object(value, label) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(label + ' must be an object.');
    return value;
  }

  function text(value, label, optional = false) {
    if (optional && (value == null || value === '')) return '';
    if (typeof value !== 'string' || !value.trim() || value.length > 256 || value.includes('\0'))
      fail(label + ' must be a nonempty string of up to 256 characters.');
    return value;
  }

  const tagKey = (s) => s.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();

  function tags(raw, label) {
    if (!Array.isArray(raw)) fail(label + ' must be an array of strings.');
    const unique = new Map();
    for (const [i, value] of raw.entries()) {
      const original = text(value, label + '[' + i + ']').trim();
      const key = tagKey(original);
      if (!unique.has(key)) unique.set(key, original);
    }
    return [...unique.values()];
  }

  // These are take-profit groups, not entry types, families or realized returns.
  // Canonical targets use the gain percentage as their key: a 2x exit is +100%.
  const styles = [
    [
      'ladder',
      'Ladder',
      /\b(?:ladders?|laddered(?: exits?)?|escalera|(?:salidas? |ventas? )?escalonadas?)\b/g,
    ],
    ['runner', 'Runner', /\brunners?\b/g],
    [
      'quick-flip',
      'Quick flip',
      /\b(?:(?:quick|fast)[ -]?flips?|flips? rapid[oa]s?|giro rapido|venta rapida)\b/g,
    ],
  ];
  const notProfit =
    /\b(?:shield[ -]?bot|snipers?|entry|entrada|bonding|graduated|dip|stop[ -]?loss|sl)(?=\b|\d)/;
  const excludedPrefix =
    /(?:[$€£]|\b(?:no|not|not a|non|sin|without|anti|sl|stop[ -]?loss|dip|size|buy|entry|entrada|compra|leverage|apalancamiento))[\s:=+-]*$/;
  const amountPattern =
    /^\s*(?:[:=]|de|al?|at)?\s*\+?\s*(\d+(?:[.,]\d+)?)(\s*%)?(?![\p{L}\p{N}]|[.,]\d|\s*[$€£%]|\s*[x×]\b|\s+(?:usd|sol|usdc|usdt)\b|\s*:\s*\d)/u;
  const objective =
    /\b(?:tp|take(?:[ -]?profit)?|(?:profit )?target|objetivo|meta|toma de (?:ganancias?|beneficios?)|salida (?:al|a)|sell at)(?=[\s:=+\d])/g;
  const multiple =
    /(?<![\p{L}\p{N}.,])(?:tp\s*)?(?:(\d+(?:[.,]\d+)?)\s*[x×]|[x×]\s*(\d+(?:[.,]\d+)?))(?![\p{L}\p{N}]|\s*[%$€£]|\s+(?:leverage|apalancamiento)\b)/gu;

  function strategyTags(row, verifiedPlan) {
    const result = new Map();
    function put(key, label, source) {
      if (!result.has(key)) result.set(key, { key, label, source });
    }
    function target(gain, source) {
      if (!Number.isFinite(gain) || gain <= 0) return;
      const label = gain % 100 === 0 ? 1 + gain / 100 + 'x' : 'TP ' + gain + '%';
      put('target:' + gain, label, source);
    }
    function infer(value, source, allowTargets) {
      const s = tagKey(value).normalize('NFD').replace(/\p{M}/gu, '').replace(/[_–—]/g, ' ');
      let recognized = false;
      function readTarget(match, requirePercent) {
        if (!allowTargets) return;
        const tail = s.slice(match.index + match[0].length);
        const amount = tail.match(amountPattern);
        if (!amount || (requirePercent && !amount[2])) return;
        target(Number(amount[1].replace(',', '.')), source);
        recognized = true;
      }
      for (const [id, label, pattern] of styles) {
        for (const match of s.matchAll(pattern)) {
          if (excludedPrefix.test(s.slice(0, match.index))) continue;
          put('style:' + id, label, source);
          recognized = true;
          if (id === 'quick-flip') readTarget(match, true);
        }
      }
      if (allowTargets) {
        for (const match of s.matchAll(objective)) {
          if (!excludedPrefix.test(s.slice(0, match.index))) {
            readTarget(match, !/^(?:tp|take(?:[ -]?profit)?)$/.test(match[0]));
          }
        }
        for (const match of s.matchAll(multiple)) {
          if (excludedPrefix.test(s.slice(0, match.index))) continue;
          const factor = Number((match[1] || match[2]).replace(',', '.'));
          target(+(100 * (factor - 1)).toFixed(10), source);
          recognized = true;
        }
      }
      if (source === 'tag' && !recognized && !notProfit.test(s) && !/[%$€£]|^[+\d., -]+$/.test(s)) {
        put('tag:' + tagKey(value), value, source);
      }
    }

    // Explicit metadata wins. Suggestions are computed on demand and never written back.
    for (const tag of row.tags || []) infer(tag, 'tag', true);
    const levels = new Set();
    if (!row.arch && verifiedPlan) {
      for (const [gain, share] of verifiedPlan.tp || []) {
        if (gain > 0 && share > 0) levels.add(gain);
      }
    }
    for (const gain of levels) target(gain, 'plan');
    if (levels.size > 1) put('style:ladder', 'Ladder', 'plan');
    const hasTarget = [...result.keys()].some((key) => key.startsWith('target:'));
    infer(row.name || '', 'name', !hasTarget);
    return [...result.values()];
  }

  function date(value, label) {
    if (
      typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value.startsWith('0000') ||
      !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value
    )
      fail(label + ' must be a valid date in YYYY-MM-DD format.');
    return value;
  }

  function time(value, label) {
    if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value))
      fail(label + ' must be a valid time in HH:MM:SS format.');
    return value;
  }

  function number(value, label, min = -1e15, max = 1e15) {
    if (!Number.isFinite(value) || value < min || value > max)
      fail(label + ' must be a finite number between ' + min + ' and ' + max + '.');
    return value;
  }

  function positive(value, label) {
    if (!(number(value, label) > 0)) fail(label + ' must be greater than zero.');
    return value;
  }

  function plan(raw, label) {
    object(raw, label);
    if (!['bonding', 'graduated'].includes(raw.stage)) fail(label + '.stage must be bonding or graduated.');
    function pair(v, key, range) {
      if (!Array.isArray(v) || v.length !== 2) fail(label + '.' + key + ' must contain two numbers.');
      const a = number(v[0], label + '.' + key, 0);
      const b = number(v[1], label + '.' + key, range ? a : 0);
      return [a, b];
    }
    function levels(key) {
      const list = raw[key];
      if (!Array.isArray(list) || list.length > 100)
        fail(label + '.' + key + ' must be an array of up to 100 pairs.');
      return list.map((v) => pair(v, key, false));
    }
    function guard(key, field) {
      const v = raw[key];
      if (v == null) return null;
      return {
        minutes: number(v.minutes, label + '.' + key + '.minutes', 0),
        [field]: number(v[field], label + '.' + key + '.' + field, 0),
      };
    }
    const optional = (key) => (raw[key] == null ? null : number(raw[key], label + '.' + key, 0));
    return {
      stage: raw.stage,
      size: positive(raw.size, label + '.size'),
      cap: pair(raw.cap, 'cap', true),
      dip: number(raw.dip, label + '.dip', 0),
      liquidity: number(raw.liquidity, label + '.liquidity', 0),
      volume: number(raw.volume, label + '.volume', 0),
      top: number(raw.top, label + '.top', 0),
      age: raw.age == null ? null : pair(raw.age, 'age', true),
      dev: number(raw.dev, label + '.dev', 0),
      tp: levels('tp'),
      hard: optional('hard'),
      trail: levels('trail'),
      be: optional('be'),
      stall: guard('stall', 'armAtGainPct'),
      drain: guard('drain', 'dropPct'),
      dead: optional('dead'),
    };
  }

  // Compare against all data already accepted for this date, including earlier files.
  function addDay(daily, day, values, label) {
    const entry = (daily[day] ??= {});
    for (const key of ['sol_usd', 'fg']) {
      const v = values[key];
      if (v == null) continue;
      if (key === 'sol_usd') positive(v, label + ' sol_usd');
      else if (!Number.isInteger(v) || v < 0 || v > 100)
        fail(label + ' fg must be an integer from 0 to 100.');
      if (entry[key] != null && entry[key] !== v)
        fail(label + ' has a conflicting ' + key + ' for ' + day + '.');
      entry[key] = v;
    }
  }

  // Stream logical records. A quoted field can span physical lines.
  function* records(raw) {
    let fields = [],
      field = '',
      quoted = false,
      closed = false,
      line = 1,
      first = 1;
    for (let i = 0; i <= raw.length; i++) {
      if (field.length > 256) fail('CSV field on line ' + first + ' exceeds 256 characters.');
      const c = raw[i];
      if (quoted) {
        if (c == null) fail('Unclosed CSV quote starting on line ' + first + '.');
        if (c === '"') {
          if (raw[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            quoted = false;
            closed = true;
          }
        } else {
          if (c === '\n' || (c === '\r' && raw[i + 1] !== '\n')) line++;
          field += c;
        }
      } else if (c === ',' || c === '\n' || c === '\r' || c == null) {
        if (fields.length || field || closed || c === ',') fields.push(field);
        if (fields.length > 12) fail('Too many columns on CSV line ' + first + '.');
        field = '';
        closed = false;
        if (c === ',') continue;
        if (fields.length) yield { fields, first };
        fields = [];
        if (c === '\r' && raw[i + 1] === '\n') i++;
        first = ++line;
      } else if (c === '"' && !field && !closed) {
        quoted = true;
      } else if (closed || c === '"') {
        fail('Invalid CSV quote on line ' + line + '.');
      } else field += c;
    }
  }

  function csv(raw) {
    const strategies = new Map(),
      trades = [],
      daily = {};
    let hasHeader = false;
    for (const { fields, first } of records(raw)) {
      if (!hasHeader) {
        if (fields.length !== 12 || fields.join(',') !== header)
          fail('Use the v1 CSV header in this order: ' + header);
        hasHeader = true;
        continue;
      }
      const label = 'CSV line ' + first;
      if (fields.length !== 12) fail(label + ' must have 12 columns, including empty fields.');
      const [id, strategy_id, name, day, clock, pnl, cost, token, token_address, price, fg, archived] =
        fields;
      const decimal = (s, key) => {
        if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s.trim()))
          fail(label + ' needs a decimal number for ' + key + '.');
        return number(Number(s), label + ' ' + key);
      };
      text(strategy_id, label + ' strategy_id');
      text(name, label + ' strategy_name');
      const strategy = strategies.get(strategy_id) || { id: strategy_id, name };
      if (strategy.name !== name) fail(label + ' has conflicting strategy names for one ID.');
      if (archived !== '') {
        if (!['true', 'false'].includes(archived)) fail(label + ' archived must be true, false or empty.');
        if (strategy.archived != null && strategy.archived !== (archived === 'true'))
          fail(label + ' has conflicting archive flags for one strategy.');
        strategy.archived = archived === 'true';
      }
      strategies.set(strategy_id, strategy);
      date(day, label + ' date');
      if (price || fg)
        addDay(
          daily,
          day,
          {
            sol_usd: price ? decimal(price, 'sol_usd') : null,
            fg: fg ? decimal(fg, 'fg') : null,
          },
          label,
        );
      trades.push({
        id: text(id, label + ' trade_id'),
        strategy_id,
        date: day,
        time: time(clock, label + ' time'),
        pnl_sol: decimal(pnl, 'pnl_sol'),
        cost_sol: positive(decimal(cost, 'cost_sol'), label + ' cost_sol'),
        token,
        token_address,
      });
    }
    return { version: 1, strategies: [...strategies.values()], trades, daily };
  }

  function strategyRecord(raw, i) {
    const label = 'Strategy ' + (i + 1);
    object(raw, label);
    const record = {
      id: text(raw.id, label + ' id'),
      name: text(raw.name, label + ' name'),
      archived: false,
      activity: raw.activity === undefined ? 'unknown' : raw.activity,
    };
    if (!['traded', 'never', 'unknown'].includes(record.activity))
      fail(label + ' activity must be traded, never or unknown.');
    if (raw.archived === undefined || (raw.archived === false && implicitArchive.has(raw)))
      implicitArchive.add(record);
    else if (typeof raw.archived !== 'boolean') fail(label + ' archived must be true or false.');
    else record.archived = raw.archived;
    if (raw.start != null) record.start = date(raw.start, label + ' start');
    if (raw.archived_on != null) {
      record.archived_on = date(raw.archived_on, label + ' archived_on');
      if (!record.archived || record.start > record.archived_on)
        fail(label + ' has an inconsistent archive date or archive status.');
    }
    if (raw.family != null) record.family = text(raw.family, label + ' family', true);
    if (raw.tags !== undefined) record.tags = tags(raw.tags, label + ' tags');
    if (raw.plan != null) record.plan = plan(raw.plan, label + ' plan');
    return record;
  }

  function normalize(raw) {
    object(raw, 'Portfolio');
    if (raw.version !== 1) fail('Expected JSON version 1.');
    if (!Array.isArray(raw.strategies) || !raw.strategies.length) fail('Provide at least one strategy.');
    if (!Array.isArray(raw.trades)) fail('Provide a trades array, empty if no closes were recovered.');
    if (!raw.trades.length && !raw.cutoff) fail('Provide a cutoff when there are no recorded closes.');
    const seen = new Map(),
      trades = [],
      daily = {};
    const strategies = raw.strategies.map(strategyRecord);
    for (const [i, s] of strategies.entries()) {
      if (seen.has(s.id)) fail('Duplicate strategy ID at strategy ' + (i + 1) + '.');
      seen.set(s.id, null);
    }
    let latest = '';
    for (const [i, row] of raw.trades.entries()) {
      const label = 'Trade ' + (i + 1);
      object(row, label);
      const t = {
        id: text(row.id, label + ' id'),
        strategy_id: text(row.strategy_id, label + ' strategy_id'),
        date: date(row.date, label + ' date'),
        time: time(row.time, label + ' time'),
        pnl_sol: number(row.pnl_sol, label + ' pnl_sol'),
        cost_sol: positive(row.cost_sol, label + ' cost_sol'),
        token: text(row.token, label + ' token', true),
        token_address: text(row.token_address, label + ' token_address', true),
      };
      if (!seen.has(t.strategy_id)) fail(label + ' references an unknown strategy_id.');
      if (!seen.get(t.strategy_id)) seen.set(t.strategy_id, new Map());
      const group = seen.get(t.strategy_id);
      const previous = group.get(t.id);
      if (previous) {
        if (Object.keys(t).some((k) => t[k] !== previous[k]))
          fail(label + ' conflicts with an existing trade ID for this strategy.');
        continue;
      }
      group.set(t.id, t);
      trades.push(t);
      const stamp = t.date + ' ' + t.time;
      if (stamp > latest) latest = stamp;
    }
    // A missing close history is not evidence of inactivity or a zero return.
    for (const [i, s] of strategies.entries()) {
      if (!seen.get(s.id)) continue;
      if (s.activity === 'never') fail('Strategy ' + (i + 1) + ' is marked never but has recorded closes.');
      s.activity = 'traded';
    }
    const cutoff = raw.cutoff ?? latest;
    if (typeof cutoff !== 'string' || cutoff.length !== 19 || cutoff[10] !== ' ')
      fail('Use YYYY-MM-DD HH:MM:SS for cutoff.');
    date(cutoff.slice(0, 10), 'Cutoff date');
    time(cutoff.slice(11), 'Cutoff time');
    if (cutoff < latest) fail('Cutoff precedes the last trade.');
    let lastPrice = '';
    for (const [day, values] of Object.entries(object(raw.daily ?? {}, 'daily'))) {
      date(day, 'Daily date');
      addDay(daily, day, object(values, 'Daily values for ' + day), 'Daily data for ' + day);
      if (daily[day].sol_usd != null && day > lastPrice) lastPrice = day;
    }
    const fixed_usd =
      raw.fixed_usd == null ? (daily[lastPrice]?.sol_usd ?? null) : positive(raw.fixed_usd, 'fixed_usd');
    return { version: 1, cutoff, fixed_usd, strategies, trades, daily };
  }

  function parse(input) {
    if (typeof input !== 'string' || !input.trim()) fail('Choose a nonempty CSV or JSON file.');
    if (input.length > maxBytes || new TextEncoder().encode(input).length > maxBytes)
      fail('Maximum file size is 64 MiB.');
    const source = input.replace(/^\uFEFF/, '');
    if (!/^\s*[\[{]/.test(source)) return normalize(csv(source));
    let raw;
    try {
      raw = JSON.parse(source);
    } catch {
      fail('Invalid JSON. Check the quotes, brackets and commas.');
    }
    return normalize(raw);
  }

  // A later export can replace a provisional close ID with a native one.
  // A timestamp alone cannot establish identity. Ask for reconciliation
  // instead of silently counting both closes or discarding either one.
  function checkProvisionalIds(previous, updates) {
    const provisional = /^src-[0-9a-f]{24}-\d+$/;
    const key = (t) => JSON.stringify([t.strategy_id, t.date, t.time]);
    const slots = new Set();
    for (const t of previous) {
      if (provisional.test(t.id)) slots.add(key(t));
    }
    if (!slots.size) return;
    const known = new Set(
      previous.filter((t) => slots.has(key(t))).map((t) => JSON.stringify([t.strategy_id, t.id])),
    );
    for (const t of updates) {
      if (slots.has(key(t)) && !provisional.test(t.id) && !known.has(JSON.stringify([t.strategy_id, t.id])))
        fail(
          'Overlapping provisional and native close IDs. Reconcile the IDs before merging or replace with a verified complete history.',
        );
    }
  }

  function merge(existing, incoming) {
    if (existing == null) return normalize(incoming);
    const a = normalize(existing),
      b = normalize(incoming);
    checkProvisionalIds(a.trades, b.trades);
    checkProvisionalIds(b.trades, a.trades);
    const strategies = new Map(a.strategies.map((s) => [s.id, s]));
    for (const update of b.strategies) {
      const prior = strategies.get(update.id);
      const merged = { ...prior, ...update };
      if (prior && implicitArchive.has(update)) merged.archived = prior.archived;
      if (prior && update.activity === 'unknown') merged.activity = prior.activity;
      if (prior?.activity === 'traded' && update.activity === 'never')
        fail('Cannot mark a previously traded strategy as never traded.');
      if (!merged.archived) delete merged.archived_on;
      strategies.set(update.id, merged);
    }
    for (const [day, values] of Object.entries(b.daily)) addDay(a.daily, day, values, 'Incoming data');
    return normalize({
      version: 1,
      cutoff: a.cutoff > b.cutoff ? a.cutoff : b.cutoff,
      fixed_usd: a.fixed_usd ?? b.fixed_usd,
      strategies: [...strategies.values()],
      trades: [...a.trades, ...b.trades],
      daily: a.daily,
    });
  }

  function toBase(dataset) {
    const source = normalize(dataset);
    const rows = [],
      byId = new Map(),
      plans = {},
      sol = {},
      fng = {};
    for (const s of source.strategies) {
      const row = {
        id: rows.length + 1,
        sourceId: s.id,
        name: s.name,
        arch: s.archived,
        activity: s.activity,
        start: s.start || '',
        archdate: s.archived_on || '',
        family: s.family || '',
        tags: s.tags || [],
        days: {},
      };
      if (s.plan) plans[row.id] = s.plan;
      rows.push(row);
      byId.set(s.id, row);
    }
    for (const t of source.trades) {
      const row = byId.get(t.strategy_id);
      if (!row.start || t.date < row.start) row.start = t.date;
      if (row.arch && row.archdate < t.date) row.archdate = t.date;
      (row.days[t.date] ??= []).push([t.pnl_sol, t.cost_sol, t.time, t.token, t.token_address]);
    }
    for (const row of rows) {
      for (const closes of Object.values(row.days))
        closes.sort((a, b) => (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0));
    }
    for (const [day, { sol_usd, fg }] of Object.entries(source.daily)) {
      if (sol_usd != null) sol[day] = sol_usd;
      if (fg != null)
        fng[day] = [
          fg,
          fg < 25
            ? 'Extreme Fear'
            : fg < 45
              ? 'Fear'
              : fg < 55
                ? 'Neutral'
                : fg < 75
                  ? 'Greed'
                  : 'Extreme Greed',
        ];
    }
    return {
      BASE: { rows, cut: source.cutoff, rate: source.fixed_usd, sol, fng },
      plans,
      archiveSamples: {},
    };
  }

  globalThis.StrategyData = Object.freeze({ parse, merge, toBase, strategyTags });
})();
