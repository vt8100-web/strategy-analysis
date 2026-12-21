// Returns are calculated in SOL. Currency only changes the PnL display.
function createAnalytics(BASE, state, add) {
  function score(ops) {
    let n = ops.length,
      w = 0,
      p = 0,
      native = 0,
      c = 0,
      low = 0,
      high = 0,
      loss = 0;
    for (const t of ops) {
      p += t[5];
      native += t[0];
      c += t[1];
      if (t[0] > 0) w++;
      if (t[0] < 0) loss++;
      low = Math.min(low, t[5]);
      high = Math.max(high, t[5]);
    }
    p = +p.toFixed(11);
    native = +native.toFixed(12);
    return {
      n,
      w,
      p,
      native,
      c,
      loss,
      low,
      high,
      ret: c ? (100 * native) / c : null,
      rate: n ? (100 * w) / n : null,
      wo: +(p - low).toFixed(11),
    };
  }
  function calc(r, days) {
    const ds = {},
      ops = [];
    let active = 0,
      grossProfit = 0,
      grossLoss = 0,
      green = 0,
      red = 0,
      what = 0,
      recovered = 0;
    for (const d of days) {
      let a = r.days[d] || [];
      for (const t of a) t[5] = state.unit === 'day' ? t[0] * BASE.sol[d] : t[0];
      let v = score(a);
      ds[d] = v;
      if (!v.n) continue;
      active++;
      // Offset gains and losses still count separately on a flat day.
      for (const op of a) {
        ops.push(op);
        if (op[5] > 0) grossProfit += op[5];
        if (op[5] < 0) grossLoss -= op[5];
      }
      if (v.p > 0) green++;
      if (v.p < 0) red++;
      what += v.wo;
      if (v.p < 0 && v.wo > 1e-10) recovered++;
    }
    const t = score(ops),
      streak = streaks(ds, days);
    return {
      r,
      ds,
      t,
      active,
      trades: t.n,
      avg: active ? t.p / active : null,
      pf: grossLoss ? grossProfit / grossLoss : grossProfit ? Infinity : null,
      green,
      red,
      what,
      recovered,
      streak,
      longest: streak.win.length,
      ending: streak.tail.length,
    };
  }
  function streaks(ds, days) {
    const best = { win: [], loss: [], tail: [], greens: [] };
    let span = [],
      kind = '';
    for (const d of days) {
      const t = ds[d],
        next = !t?.n || !t.p ? '' : t.p > 0 ? 'win' : 'loss';
      if (next !== kind || !next || (span.length && add(span.at(-1), 1) !== d)) span = [];
      kind = next;
      if (!kind) continue;
      if (kind === 'win' && !span.length) best.greens.push(span);
      span.push(d);
      if (span.length > best[kind].length) best[kind] = span.slice();
    }
    if (kind === 'win') best.tail = span;
    return best;
  }

  function aggregate(rows) {
    const totals = rows.reduce(
      (s, { t }) => {
        for (const key of ['p', 'native', 'c', 'n', 'w']) s[key] += t[key];
        return s;
      },
      { p: 0, native: 0, c: 0, n: 0, w: 0 },
    );
    totals.p = +totals.p.toFixed(11);
    totals.native = +totals.native.toFixed(12);
    totals.ret = totals.c ? (100 * totals.native) / totals.c : null;
    return totals;
  }
  // The source dates already represent Chicago calendar days. Use UTC only
  // to read the weekday without a browser time zone or DST shifting a date.
  function datePages(days, mode) {
    const size = mode === 'week' ? 7 : Number(mode);
    if (![3, 5, 7, 10].includes(size)) throw new RangeError('Unknown table window');
    const pages = [];
    for (let end = days.length; end > 0; ) {
      const length =
        mode === 'week' && !pages.length ? new Date(days[end - 1] + 'T12:00:00Z').getUTCDay() || 7 : size;
      const start = Math.max(0, end - length);
      pages.push(days.slice(start, end));
      end = start;
    }
    return pages;
  }

  function windowTotal(dates, byDay) {
    let pnl = 0,
      count = 0;
    for (const day of dates) {
      const daily = byDay[day];
      if (!daily?.count) continue;
      pnl += daily.pnl;
      count += daily.count;
    }
    return { count, pnl: count ? +pnl.toFixed(11) : null };
  }
  // Keep missing values at the bottom in both directions. Equal values retain
  // the original row order unless the view supplies a secondary comparison.
  function sortRows(list, value, dir, locale, tieBreak = () => 0) {
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
    return list.slice().sort((a, b) => {
      const x = value(a),
        y = value(b);
      if (x == null || y == null) {
        if (x == null && y == null) return tieBreak(a, b);
        return x == null ? 1 : -1;
      }
      const diff = typeof x === 'string' ? collator.compare(x, y) : x - y;
      return diff * dir || tieBreak(a, b);
    });
  }
  // Competition ranking by positive period PnL, independent of the table sort.
  function podiumPlaces(list) {
    const leaders = list.filter((x) => x.t.p > 0).sort((a, b) => b.t.p - a.t.p || a.r.id - b.r.id);
    const places = new Map();
    let place = 0;
    for (const [i, x] of leaders.entries()) {
      if (!i || x.t.p !== leaders[i - 1].t.p) place = i + 1;
      if (place > 3) break;
      places.set(x.r.id, place);
    }
    return places;
  }

  function compareGroup(list, period, basis) {
    if (!['full', 'days', 'tokens'].includes(basis)) throw new RangeError('Unknown comparison basis');
    const dates = [...new Set(period)].sort();
    const commonDays = new Set();
    const commonPairs = new Set();
    const addresses = new Set();
    const known = list.map(() => 0);
    const filtered = list.map(() => ({}));
    const restrict = list.length > 1 && basis !== 'full';

    for (const date of dates) {
      const closes = list.map((x) => x.r.days[date] || []);
      const contracts = closes.map((ops, i) => {
        const unique = new Set();
        for (const op of ops) {
          const address = op[4];
          if (typeof address !== 'string' || !address.trim()) continue;
          known[i]++;
          unique.add(address);
        }
        return unique;
      });
      if (!closes.length || closes.some((ops) => !ops.length)) continue;
      commonDays.add(date);

      // Compare the entire address before serializing the pair. An address may itself contain '|'.
      const shared = new Set();
      for (const address of contracts[0]) {
        if (!contracts.every((set) => set.has(address))) continue;
        shared.add(address);
        addresses.add(address);
        commonPairs.add(date + '|' + address);
      }
      if (!restrict) continue;
      closes.forEach((ops, i) => {
        // Filter each original list once. No cross product between partial closes.
        const selected = basis === 'days' ? ops : ops.filter((op) => shared.has(op[4]));
        if (selected.length) filtered[i][date] = selected;
      });
    }

    const people = list.map((x, i) => (restrict ? calc({ ...x.r, days: filtered[i] }, dates) : x));
    const used = dates.filter((date) => people.some((x) => x.ds[date]?.n));
    return { people, commonDays, commonPairs, tokens: addresses.size, used, known };
  }

  function compareSeries(x, dates) {
    const cumulative = [],
      daily = [],
      drawdown = [];
    let total = 0,
      peak = 0,
      maxDrawdown = null;
    for (const date of dates) {
      const day = x.ds[date];
      if (!day?.n) {
        // Gaps interrupt the plotted lines but preserve both the balance and its peak.
        daily.push(null);
        cumulative.push(null);
        drawdown.push(null);
        continue;
      }
      total = +(total + day.p).toFixed(11);
      peak = Math.max(peak, total);
      const drop = +(total - peak).toFixed(11);
      daily.push(day.p);
      cumulative.push(total);
      drawdown.push(drop);
      maxDrawdown = Math.max(maxDrawdown ?? 0, -drop);
    }
    return { cumulative, daily, drawdown, maxDrawdown };
  }

  function tradeImpact(rows, period, mode) {
    if (!['loss', 'win', 'both'].includes(mode)) throw new RangeError('Unknown trade impact mode');
    const removeLoss = mode !== 'win',
      removeWin = mode !== 'loss',
      removed = mode === 'both' ? 2 : 1,
      result = [];
    for (const d of [...new Set(period)].sort().reverse()) {
      for (const { r, ds } of rows) {
        const t = ds[d];
        if (!t?.n) continue;
        const ops = r.days[d];
        // Use the first index so tied closes stay in their original order and only one is removed.
        const low = t.low < 0 ? ops.findIndex((op) => op[5] === t.low) : -1;
        const high = t.high > 0 ? ops.findIndex((op) => op[5] === t.high) : -1;
        const worst = low < 0 ? null : ops[low];
        const best = high < 0 ? null : ops[high];
        let simulated = null;
        if (t.n > removed && (!removeLoss || worst) && (!removeWin || best)) {
          // Sum the remaining closes before rounding, including any actual zero closes.
          let pnl = 0;
          for (let i = 0; i < ops.length; i++) {
            if ((removeLoss && i === low) || (removeWin && i === high)) continue;
            pnl += ops[i][5];
          }
          simulated = +pnl.toFixed(11);
          if (Object.is(simulated, -0)) simulated = 0;
        }
        const reversal =
          simulated !== null && ((t.p < 0 && simulated > 1e-10) || (t.p > 0 && simulated < -1e-10));
        result.push({ r, d, t, worst, best, simulated, reversal });
      }
    }
    return result;
  }

  return {
    score,
    calc,
    streaks,
    aggregate,
    datePages,
    windowTotal,
    sortRows,
    podiumPlaces,
    compareGroup,
    compareSeries,
    tradeImpact,
  };
}
if (typeof module !== 'undefined') module.exports = createAnalytics;
