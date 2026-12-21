// Synthetic fixture. Never combined with imported data.
function makeDemo() {
  const rows = [],
    sol = {},
    fng = {},
    plans = {},
    archiveSamples = {};
  const day = (n) => new Date(Date.UTC(2025, 3, 20 + n)).toISOString().slice(0, 10);
  const names = ['Lumen', 'Prism', 'Orbit', 'Harbor', 'Echo', 'Cedar'];
  const exits = [
    [
      [18, 60],
      [36, 40],
    ],
    [[30, 100]],
    [
      [50, 50],
      [100, 50],
    ],
    [
      [30, 40],
      [50, 35],
      [100, 25],
    ],
  ];
  const profitTags = [[], ['Quick flip'], ['Runner'], [], ['Quick flip', 'TP 50%'], []];
  const num = (n) => String(n).padStart(2, '0');
  for (let j = 0; j < 36; j++) {
    const d = day(j),
      level = 45 + Math.round(31 * Math.sin(j * 0.33));
    sol[d] = +(110 + 14 * Math.sin(j * 0.26) + 3 * Math.cos(j * 0.78)).toFixed(2);
    fng[d] = [
      level,
      level < 25
        ? 'Extreme Fear'
        : level < 45
          ? 'Fear'
          : level < 55
            ? 'Neutral'
            : level < 75
              ? 'Greed'
              : 'Extreme Greed',
    ];
  }
  for (let i = 0; i < 12; i++) {
    const id = i < 8 ? i + 1 : 31 + i - 8,
      arch = i >= 8,
      group = Math.floor(i / 2),
      variant = i % 2;
    const name = names[group] + ' · ' + (variant ? 'B' : 'A');
    const start = i < 2 ? 0 : i % 7,
      end = arch ? 22 + (i % 4) * 3 : 35;
    const row = {
      id,
      name,
      arch,
      start: day(start),
      archdate: arch ? day(end) : '',
      days: {},
      family: names[group],
      tags: [...profitTags[group]],
    };
    if (!arch)
      plans[id] = {
        stage: group % 2 ? 'bonding' : 'graduated',
        size: 0.25,
        cap: [22000 + group * 10000, 48000 + group * 10000],
        dip: variant ? 7 : 0,
        liquidity: 13000,
        volume: 42000,
        top: 17,
        age: [3, 75],
        dev: 12,
        tp: exits[group].map((level) => [...level]),
        hard: variant ? 14 : 19,
        trail: [[25, 11]],
        be: null,
        stall: null,
        drain: null,
        dead: null,
      };
    else archiveSamples[id] = {};
    for (let j = start; j <= end; j++) {
      if ((j + i * 2) % 11 === 0 && i > 1) continue;
      const d = day(j),
        closes = (row.days[d] = []);
      for (let t = 0; t < 3 + ((i + j) % 3); t++) {
        const k = (group * 9 + j * 5 + t) % 41;
        const drift = (i === 0 && j >= 32) || (i === 8 && j >= 8 && j <= 11) ? 0.035 : 0;
        const profit = +(
          drift +
          0.046 * Math.sin(1.31 * j + 0.75 * t + i * 1.6) +
          0.017 * Math.cos(i + 4 * t) -
          ((i + j) % 8 === 2 && t === 0 ? 0.094 : 0)
        ).toFixed(6);
        closes.push([
          profit,
          0.18 + 0.01 * t,
          num(8 + t * 2) + ':' + num((i * 5 + j + t) % 60) + ':00',
          'DEMO-' + num(k),
          'fixture-token-' + num(k),
        ]);
        if (arch)
          archiveSamples[id][d + ' ' + t] = [
            25500 + 410 * k,
            profit > 0 ? 'Took profit' : 'Stop-loss',
            60 + 13 * k,
          ];
      }
    }
    rows.push(row);
  }
  return { BASE: { rows, sol, fng, rate: sol[day(35)], cut: day(35) + ' 18:00:00' }, plans, archiveSamples };
}
