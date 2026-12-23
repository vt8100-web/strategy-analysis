'use strict';
function startDashboard({ BASE, plans, archiveSamples }, workspace, listen) {
  const demo = workspace.demo;
  const en = workspace.en ?? true;
  const T = (es, english) => (en ? english : es);
  translateShell(document.getElementById('dashboard'), en);
  document.title = 'Strategy Analysis by VTCRYPTO · ' + (demo ? 'Demo' : T('Mis datos', 'My data'));
  const $ = (id) => document.getElementById(id),
    esc = (s) =>
      String(s ?? '').replace(
        /[<>&"']/g,
        (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c],
      ),
    pad = (v) => String(v).padStart(2, '0'),
    fmt = (n) => n.toLocaleString('en-US'),
    add = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + 86400000 * n).toISOString().slice(0, 10),
    month = (d) => d.slice(0, 7);
  const mos = [
      T('enero', 'January'),
      T('febrero', 'February'),
      T('marzo', 'March'),
      T('abril', 'April'),
      T('mayo', 'May'),
      T('junio', 'June'),
      T('julio', 'July'),
      T('agosto', 'August'),
      T('septiembre', 'September'),
      T('octubre', 'October'),
      T('noviembre', 'November'),
      T('diciembre', 'December'),
    ],
    dow = [
      T('Dom', 'Sun'),
      T('Lun', 'Mon'),
      T('Mar', 'Tue'),
      T('Mié', 'Wed'),
      T('Jue', 'Thu'),
      T('Vie', 'Fri'),
      T('Sáb', 'Sat'),
    ],
    wk = (d) => dow[new Date(d + 'T12:00:00Z').getUTCDay()],
    dm = (d) =>
      en
        ? mos[Number(d.slice(5, 7)) - 1].slice(0, 3) + ' ' + Number(d.slice(8))
        : Number(d.slice(8)) + ' ' + mos[Number(d.slice(5, 7)) - 1].slice(0, 3),
    cap = (s) => s[0].toUpperCase() + s.slice(1),
    moName = (d) => cap(mos[Number(d.slice(5, 7)) - 1]) + ' ' + d.slice(0, 4),
    num = (v, n = 1) => Math.abs(v).toFixed(n),
    sign = (n) => (n < 0 ? '−' : n > 0 ? '+' : ''),
    pc = (n, k = 1) => (n == null ? '—' : sign(n) + num(n, k) + '%'),
    wr = (v) => (v.n ? num((v.w * 100) / v.n) + '%' : '—'),
    fraction = (v) => (v.n ? v.w + '/' + v.n : '—'),
    cls = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat'),
    tone = (n) => (n > 0 ? 'good' : n < 0 ? 'bad' : ''),
    arr = (a, b) => {
      let s = [];
      for (let i = a; i <= b; i = add(i, 1)) {
        s.push(i);
        if (i === b) break;
      }
      return s;
    };
  const catalog = BASE.rows,
    data = catalog.filter((r) => Object.keys(r.days).length),
    cut = BASE.cut.slice(0, 10),
    first = data.flatMap((r) => Object.keys(r.days)).sort()[0] || cut,
    all = arr(first, cut),
    months = [...new Set(all.map(month))],
    fg = (d) => BASE.fng[d]?.[0],
    fgName = (d) =>
      en
        ? BASE.fng[d]?.[1] || 'No data'
        : {
            'Extreme Fear': 'Miedo extremo',
            Fear: 'Miedo',
            Neutral: 'Neutral',
            Greed: 'Codicia',
            'Extreme Greed': 'Codicia extrema',
          }[BASE.fng[d]?.[1]] || (fg(d) != null ? 'Dato local' : 'Sin dato'),
    fgChip = (d) =>
      '<span title="Fear &amp; Greed · ' +
      fgName(d) +
      '" class="index ' +
      (fg(d) > 55 ? 'hi' : fg(d) > 44 ? 'mid' : '') +
      '">' +
      (fg(d) ?? '—') +
      '</span>';
  const lastDays = (n) => all[Math.max(0, all.length - n)];
  const priced = Boolean(BASE.rate),
    dailyPriced = data.length > 0 && data.every((r) => Object.keys(r.days).every((day) => BASE.sol[day] > 0));
  const initialUnit = demo && priced ? 'USD' : 'SOL';
  const sourceLabel = demo
    ? T('DEMO · Datos ficticios', 'DEMO · Synthetic data')
    : T('MIS DATOS · PAPER', 'MY DATA · PAPER');
  const fmtRate = () => (priced ? BASE.rate.toFixed(4) : '—');
  const compact = window.matchMedia('(max-width:580px)');
  const presets = { three: 3, five: 5, seven: 7, ten: 10 };
  const windowModes = [...Object.values(presets).map(String), 'week'];
  const windowKey = 'sa-table-window';
  function preferredWindow() {
    try {
      const saved = localStorage.getItem(windowKey);
      if (windowModes.includes(saved)) return saved;
    } catch {}
    return '7';
  }
  function saveWindow() {
    try {
      localStorage.setItem(windowKey, state.windowMode);
    } catch {}
  }
  const initialWindow = preferredWindow();
  const initialPeriod = initialWindow === '10' ? 'ten' : 'seven';

  let state = {
      view: 'matrix',
      unit: initialUnit,
      start: lastDays(presets[initialPeriod]),
      windowMode: initialWindow,
      end: cut,
      sort: 'id',
      matrixOrder: 'id',
      metric: 'p',
      ex: false,
      scope: 'all',
      styles: [],
      withNames: true,
      find: '',
      page: 0,
    },
    period,
    pages,
    visibleTotal,
    displayed,
    rows,
    visible,
    impactRows,
    byDay,
    baseRows;
  const {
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
  } = createAnalytics(BASE, state, add);
  const unitName = () => (state.unit === 'SOL' ? 'SOL' : 'USD'),
    price = (d) => (BASE.sol[d] ? '$' + BASE.sol[d].toFixed(2) : '—'),
    solLine = (d) => 'SOL ' + price(d);
  const labels = (arch) => new Map(catalog.filter((r) => r.arch === arch).map((r, i) => [r.id, i + 1]));
  const archiveIndex = labels(true),
    currentIndex = labels(false);
  const mny = (v, u = state.unit) =>
      v == null ? '—' : sign(v) + (u === 'SOL' ? num(v, 4) : '$' + num(u === 'day' ? v : v * BASE.rate, 2)),
    amount = (v) => mny(v),
    pct = (v) => (v.n ? pc(v.ret, 2) : '—'),
    identifier = (r) =>
      r.arch ? 'H' + String(archiveIndex.get(r.id)).padStart(3, '0') : pad(currentIndex.get(r.id)),
    name = (r) => esc(r.name),
    dateTitle = (d) => wk(d) + ' ' + dm(d) + (d === cut ? ' *' : ''),
    dlabel = (a, b) => (a === b ? dateTitle(a) : dm(a) + ' – ' + dm(b));

  function listFor(d) {
    const pairs = baseRows.map((row) => ({ r: row.r, t: row.ds[d] })).filter((x) => x.t.n),
      green = pairs.filter((x) => x.t.p > 0).length,
      red = pairs.filter((x) => x.t.p < 0).length,
      n = pairs.length,
      net = green - red,
      count = pairs.reduce((a, v) => a + v.t.n, 0);
    return { pairs, pnl: aggregate(pairs).p, green, red, n, net, count, rate: n ? green / n : 0 };
  }
  const headBtn = (r, label) =>
    '<button class="name" data-row="' +
    r.id +
    '"><span class="' +
    (r.arch ? 'arch' : '') +
    '">' +
    identifier(r) +
    '</span>' +
    label +
    '</button>';
  function stSort(x) {
    let { sort } = state;
    return {
      id: -x.r.id,
      p: x.t.p,
      loss: -x.t.p,
      w: x.t.rate,
      r: x.t.ret,
      n: x.t.n,
      days: x.green,
      longest: x.longest,
      ending: x.ending,
      red: x.red,
      share: greenPct(x),
      wlow: -x.t.rate,
      rlow: -x.t.ret,
      changes: x.recovered,
    }[sort];
  }

  function setTheme(night) {
    document.documentElement.classList.toggle('night', night);
    document.querySelector('meta[name=theme-color]').content = night ? '#000000' : '#ffffff';
    let txt = night ? T('Modo día', 'Light mode') : T('Modo noche', 'Dark mode');
    $('theme').innerHTML =
      '<svg><use href="#' + (night ? 'sun' : 'moon') + '"/></svg><span>' + txt + '</span>';
    $('theme').setAttribute('aria-label', txt);
    $('theme').title = txt;
  }
  // Only a language change carries the in-memory trail to the next instance.
  // Snapshots store navigation options and identifiers, never lists of trades.
  const trail = workspace.restore?.trail || [];
  let registry,
    zoom,
    activeDialog = null,
    parents = [];
  const scrollAreas = (root) => [root, ...root.querySelectorAll('.scroll, .rankTable, .regList, .tabs')];
  const positions = (root) => scrollAreas(root).map((el) => [el.scrollLeft, el.scrollTop]);
  function restorePositions(root, saved) {
    scrollAreas(root).forEach((el, i) => {
      if (saved[i]) [el.scrollLeft, el.scrollTop] = saved[i];
    });
  }
  function modalSnapshot() {
    if (!$('detail').open || !activeDialog) return null;
    return {
      route: typeof activeDialog === 'function' ? activeDialog() : activeDialog,
      scroll: positions($('detail')),
      expanded: [...$('content').querySelectorAll('details')].map((node) => node.open),
    };
  }
  function reopen(entry) {
    const [key, ...args] = entry.route;
    activeDialog = null;
    const open = {
      day: dayDetail,
      row: rowDetail,
      rescue: rescueDetails,
      plot: showPlotDate,
      registry: registry.open,
      guide,
      days: dayPanel,
    };
    open[key](...args);
    $('content')
      .querySelectorAll('details')
      .forEach((node, i) => (node.open = !!entry.expanded[i]));
    restorePositions($('detail'), entry.scroll);
  }
  function snapshot() {
    return {
      state: JSON.parse(JSON.stringify(state)),
      chart: { ...chart, peers: chart.peers.slice() },
      p: $('period').value,
      search: $('searchbox').value,
      advanced: $('advanced').getAttribute('aria-expanded'),
      expanded: document.body.classList.contains('expanded'),
      scroll: positions(document.querySelector('main')),
      x: window.scrollX,
      y: window.scrollY,
    };
  }
  function remember(includeDialog = true) {
    const entry = snapshot();
    if (includeDialog && $('detail').open) {
      entry.modal = modalSnapshot();
      entry.parents = parents.slice();
    }
    trail.push(entry);
  }
  function restoreView(entry) {
    Object.assign(state, entry.state);
    saveWindow();
    Object.assign(chart, entry.chart);
    $('searchbox').value = entry.search;
    $('period').value = entry.p;
    $('range').style.display = entry.p === 'custom' ? 'flex' : 'none';
    $('advanced').setAttribute('aria-expanded', entry.advanced);
    zoom(entry.expanded);
    render();
    restorePositions(document.querySelector('main'), entry.scroll);
    window.scrollTo(entry.x, entry.y);
    if (entry.modal) {
      reopen(entry.modal);
      parents = entry.parents;
    }
  }
  function goBack() {
    if ($('detail').open) {
      const prior = parents.pop();
      if (prior) reopen(prior);
      else $('detail').close();
      return;
    }
    if (trail.length) restoreView(trail.pop());
  }
  function updateNavigation() {
    const previous = trail.at(-1);
    for (const button of [$('backBtn'), $('expandedBack')]) {
      button.disabled = !previous;
      const tab = previous && document.querySelector('[data-view="' + previous.state.view + '"]');
      button.title = !previous
        ? T('Estás en la primera vista', 'You are on the first view')
        : previous.modal
          ? T('Volver al detalle anterior', 'Back to previous detail')
          : T('Volver a ', 'Back to ') + tab.textContent.trim();
    }
    const note = $('selectionNotice');
    const filtered = state.view === 'calendar' && !!(state.wonOn || state.calId);
    note.hidden = !filtered;
    note.textContent = filtered
      ? [
          T('Vista filtrada', 'Filtered view'),
          state.wonOn && T('Ganadoras del ', 'Winners on ') + dm(state.wonOn),
          state.calId
            ? catalog.find((r) => r.id === state.calId)?.name
            : T('Solo este grupo', 'This group only'),
        ]
          .filter(Boolean)
          .join(' · ')
      : '';
  }
  function setup() {
    $('lang').textContent = en ? 'ES' : 'EN';
    $('lang').title = en ? 'Español' : 'English';
    $('lang').onclick = () =>
      workspace.switchLanguage({
        ...snapshot(),
        trail,
        night: document.documentElement.classList.contains('night'),
      });
    registry = createRegistry(catalog, {
      dialog,
      show: (id) => showCalendar(id, true),
      identifier,
      fmt,
      esc,
      T,
    });
    const expandedBack = $('backBtn').cloneNode(true);
    expandedBack.id = 'expandedBack';
    $('expandBtn').before(expandedBack);
    expandedBack.onclick = $('backBtn').onclick = $('dialogBack').onclick = goBack;
    listen(document, 'keydown', (event) => {
      if (event.altKey && event.key === 'ArrowLeft' && !event.repeat && (trail.length || $('detail').open)) {
        event.preventDefault();
        goBack();
      }
    });

    const bar = document.createElement('div');
    bar.id = 'tableFilters';
    $('note').before(bar);
    setupRanking();
    setupImpactFilters();
    setupStyleFilter();
    const area = document.createElement('section');
    area.id = 'calPicker';
    $('overview').before(area);
    const help = document.createElement('button');
    help.className = 'currencyHelp';
    help.textContent = '?';
    help.title = T('Explicar USD y SOL', 'Explain USD and SOL');
    help.setAttribute('aria-label', help.title);
    help.onclick = unitGuide;
    $('unit').appendChild(help);
    $('unit').querySelector('[data-unit="USD"]').disabled = !priced;
    $('unit').querySelector('[data-unit="day"]').disabled = !dailyPriced;
    $('unit').querySelector('[data-unit="USD"]').title = priced
      ? T('Mismo precio cada día · $', 'Same rate every day · $') + fmtRate() + ' / SOL'
      : T('Falta el precio de SOL', 'Add a SOL price to use this view');
    $('unit').querySelector('[data-unit="day"]').title = dailyPriced
      ? T('Precio diario de SOL', 'Daily SOL price')
      : T('Faltan precios para algunas fechas', 'Missing prices for one or more trade dates');
    $('sourceBtn').onclick = () => workspace.open(dialog);
    document.querySelector('.identity .paper').textContent = demo ? 'DEMO' : T('MIS DATOS', 'MY DATA');
    document.querySelector('.demoNote').textContent = demo
      ? T('Datos ficticios', 'Synthetic data')
      : T('Operaciones cerradas', 'Closed trades');
    document.querySelector('footer div:last-child').textContent =
      'Strategy Analysis by VTCRYPTO · ' + T('Hora central', 'Central time') + ' · ' + sourceLabel;
    $('advanced').onclick = () => {
      const hidden = ($('advancedControls').hidden = !$('advancedControls').hidden);
      $('advanced').setAttribute('aria-expanded', String(!hidden));
      $('tableFilters').hidden = hidden;
    };

    listen(window, 'resize', () => {
      if ($('plotArea')) drawPlot($('plotArea'));
    });
    const compactQuery = compact;
    listen(compactQuery, 'change', () => {
      const balance = document.querySelector('th.balance');
      if (balance) balance.colSpan = compact.matches ? 3 : 4;
    });

    let theme;
    try {
      theme = localStorage.getItem('sa-review-theme');
    } catch {}
    setTheme(theme !== 'day');
    zoom = function (on) {
      document.body.classList.toggle('expanded', on);
      const b = $('expandBtn'),
        label = on ? T('Volver a la vista normal', 'Exit expanded view') : T('Ampliar cuadro', 'Expand view');
      b.title = label;
      b.setAttribute('aria-label', label);
      b.setAttribute('aria-pressed', String(on));
      b.innerHTML = '<svg><use href="#' + (on ? 'reduce' : 'expand') + '"/></svg>';
    };
    $('expandBtn').onclick = () => zoom(!document.body.classList.contains('expanded'));
    listen(document, 'keydown', (e) => {
      if (e.key === 'Escape' && !$('detail').open && document.body.classList.contains('expanded'))
        zoom(false);
    });
    let lastColumn = -1;
    function glow(n) {
      if (n === lastColumn) return;
      $('result')
        .querySelectorAll('.lit')
        .forEach((x) => x.classList.remove('lit'));
      lastColumn = n;
      if (n > 4)
        $('result')
          .querySelectorAll(
            '.matrix tbody td:nth-child(' +
              n +
              '), .matrix .dailyHeads th:nth-child(' +
              n +
              '), .matrix .pulse th:nth-child(' +
              (n - 3) +
              ')',
          )
          .forEach((x) => x.classList.add('lit'));
    }
    const mark = (e) => {
      let c = e.target.closest('.matrix td,.matrix th');
      glow(!c ? -1 : c.cellIndex + 1 + (c.parentElement.classList.contains('pulse') && c.cellIndex ? 3 : 0));
    };
    $('result').addEventListener('pointerover', mark);
    $('result').addEventListener('focusin', mark);
    $('result').addEventListener('pointerleave', () => glow(-1));
    $('result').addEventListener('focusout', () => glow(-1));
    $('theme').onclick = () => {
      let dark = !document.documentElement.classList.contains('night');
      setTheme(dark);
      if ($('plotArea')) drawPlot($('plotArea'));
      try {
        localStorage.setItem('sa-review-theme', dark ? 'night' : 'day');
      } catch {}
    };

    $('period').innerHTML =
      Object.entries(presets)
        .map(
          ([key, n]) =>
            '<option value="' + key + '">' + T('Últimos ' + n + ' días', 'Last ' + n + ' days') + '</option>',
        )
        .join('') +
      '<option value="all">' +
      T('Todo el historial', 'All history') +
      '</option>' +
      months.map((m) => '<option value="' + m + '">' + moName(m) + '</option>').join('') +
      T('<option value="custom">Elegir fechas</option>', '<option value="custom">Custom dates</option>');
    $('period').add(new Option(T('Hoy', 'Today') + ' · ' + dm(cut), 'today'), 0);
    $('period').value = initialPeriod;
    for (const [k, label] of [
      ['az', T('Estrategia A–Z', 'Strategy A–Z')],
      ['za', T('Estrategia Z–A', 'Strategy Z–A')],
      ['wlow', T('Menor acierto', 'Lowest win rate')],
      ['rlow', T('Menor rendimiento', 'Lowest return')],
      ['red', T('Más días rojos', 'Most red days')],
      ['share', T('Mayor % verde', 'Highest green %')],
      ['longest', T('Mayor racha verde', 'Longest green streak')],
      ['ending', T('Mayor racha al final', 'Longest end streak')],
    ])
      $('order').add(new Option(label, k));
    for (let el of [$('from'), $('to')]) {
      el.min = first;
      el.max = cut;
    }
    $('stamp').innerHTML =
      T('<span>Último corte</span><b>', '<span>Last update</span><b>') +
      dm(cut) +
      ' ' +
      cut.slice(0, 4) +
      ' · ' +
      BASE.cut.slice(11, 16) +
      ' CT' +
      '</b>';
    $('scope').onchange = (e) => {
      state.calId = 0;
      state.wonOn = '';
      state.scope = e.target.value;
      render();
    };
    $('searchbox').oninput = (e) => {
      state.calId = 0;
      state.wonOn = '';
      state.find = e.target.value.toLowerCase().trim();
      render();
    };
    $('order').onchange = (e) => {
      state.matrixOrder = state.sort = e.target.value;
      render();
    };
    $('metric').onchange = (e) => {
      state.metric = e.target.value;
      render();
    };
    $('except').onchange = (e) => {
      state.ex = e.target.checked;
      render();
    };
    $('period').onchange = (e) => setPeriod(e.target.value);
    $('apply').onclick = () => {
      let a = $('from').value,
        b = $('to').value;
      if (!a || !b || a > b || a < first || b > cut) {
        $('from').setCustomValidity(
          T('Elige fechas del ', 'Choose dates from ') +
            dm(first) +
            T(' al ', ' to ') +
            dm(cut) +
            T(' en orden cronológico.', ' in chronological order.'),
        );
        $('from').reportValidity();
        $('from').setCustomValidity('');
        return;
      }
      state.start = a;
      state.end = b;
      state.page = 0;
      render();
    };
    $('reset').onclick = () => {
      remember();
      state.calId = 0;
      state.wonOn = '';
      state.rank = resetRank();
      state.impactSort = resetImpactSort();
      state.impactFilters = resetImpactFilters();
      state.view = 'matrix';
      state.matrixOrder = 'id';
      state.scope = 'all';
      state.styles = [];
      state.withNames = true;
      state.find = '';
      $('searchbox').value = '';
      state.unit = initialUnit;
      state.ex = false;
      state.metric = 'p';
      state.sort = 'id';
      Object.assign(chart, initialChart());
      setPeriod(state.windowMode === '10' ? 'ten' : 'seven');
    };
    $('close').onclick = () => $('detail').close();
    $('detail').onclick = (e) => {
      if (e.target === $('detail') && !e.target.contains(document.elementFromPoint(e.clientX, e.clientY)))
        $('detail').close();
    };
    $('guide').onclick = guide;
    $('download').onclick = download;
    listen(document, 'click', (e) => {
      let b = e.target.closest('button');
      if (!b) return;
      let q = b.dataset;
      if (q.keyhelp) {
        marketKey();
        return;
      }
      if (q.monthjump) {
        $('month-' + q.monthjump)?.scrollIntoView({ block: 'start' });
        return;
      }
      if (chooseAction(q)) return;
      if (q.reveal) {
        rescueDetails(+q.reveal);
        return;
      }
      if (q.matrixsort) {
        const k = q.matrixsort,
          opts = tableKeys[k],
          i = opts.indexOf(state.sort);
        state.matrixOrder = state.sort = opts[i < 0 ? (k === 'name' ? 0 : 1) : 1 - i];
        const old = document.querySelector('.scroll.matrix'),
          pos = old?.scrollLeft || 0;
        render();
        const box = document.querySelector('.scroll.matrix');
        if (box) box.scrollLeft = pos;
        document.querySelector('[data-matrixsort="' + k + '"]')?.focus({ preventScroll: true });
        return;
      }
      if (q.sortkey || q.impactsort) {
        const key = q.impactsort || q.sortkey,
          order = q.impactsort ? state.impactSort : state.rank,
          attr = q.impactsort ? 'data-impactsort' : 'data-sortkey',
          sx = b.closest('.scroll').scrollLeft;
        order.dir = order.by === key ? -order.dir : ['name', 'token', 'low'].includes(key) ? 1 : -1;
        order.by = key;
        render();
        const next = $('result').querySelector('[' + attr + '="' + key + '"]');
        if (next) {
          next.closest('.scroll').scrollLeft = sx;
          next.focus({ preventScroll: true });
        }
        return;
      }
      if (q.jump) {
        const el = $('result').querySelector('[data-date="' + q.jump + '"]');
        if (el) {
          el.focus({ preventScroll: true });
          el.scrollIntoView({ block: 'center' });
        }
        return;
      }
      if (q.clearcal) {
        remember();
        state.calId = 0;
        state.wonOn = '';
        state.find = '';
        $('searchbox').value = '';
        render();
        return;
      }
      if (q.calendar) {
        showCalendar(+q.calendar, !!q.full);
        return;
      }
      if (q.compareday && state.view === 'calendar') {
        remember();
        $('detail').close();
        state.calId = 0;
        state.wonOn = '';
        state.find = '';
        $('searchbox').value = '';
        render();
        dayDetail(q.compareday);
        return;
      }
      if (q.compareday) {
        dayDetail(q.compareday);
        return;
      }
      if (q.daylist) {
        dayDetail(q.daylist, q.side || 'all');
        return;
      }
      if (q.pickwinners) {
        remember();
        zoom(false);
        $('detail').close();
        state.view = 'calendar';
        state.wonOn = q.pickwinners;
        state.calId = 0;
        state.ex = false;
        render();
        window.scrollTo(0, 0);
        return;
      }
      if (q.window && windowModes.includes(q.window)) {
        const current = presets[$('period').value];
        const width = q.window === 'week' ? 7 : Number(q.window);
        const wider = current && current < width;
        if (q.window === state.windowMode && !wider) return;
        remember();
        state.windowMode = q.window;
        state.page = 0;
        saveWindow();
        // A wider rolling window can expand a short preset. Keep explicit
        // months and custom ranges fixed, even at partial week boundaries.
        if (wider) setPeriod(Object.keys(presets).find((k) => presets[k] === width));
        else render();
        $('where')
          .querySelector('[data-window="' + q.window + '"]')
          ?.focus({ preventScroll: true });
        return;
      }
      if (q.windowdates) {
        remember();
        $('period').value = 'custom';
        $('range').style.display = 'flex';
        state.start = displayed[0];
        state.end = displayed.at(-1);
        state.page = 0;
        render();
        return;
      }
      if (q.daypanel) {
        dayPanel();
        return;
      }
      if (q.dayquick) {
        updateDays({ [q.dayquick]: { op: 'min', val: 3 } });
        return;
      }
      if (q.dayremove) {
        updateDays({ [q.dayremove]: null });
        return;
      }
      if (q.clearfilters) {
        if (state.view === 'ranking') clearRankLimits();
        updateDays(Object.fromEntries(dayOrder.map((k) => [k, null])));
        return;
      }
      if (q.view) {
        if (q.view === state.view) return;
        remember();
        if (q.view === 'charts' && (rows.length === 1 || state.find)) {
          selectAnchor(rows[0]?.r.id || null);
          state.find = '';
          $('searchbox').value = '';
        }
        state.ex = false;
        state.view = q.view;
        chart.at = -1;
        if (q.view === 'matrix') state.sort = state.matrixOrder || 'id';
        else state.sort = 'id';
        render();
      }
      if (q.mode) {
        chart.mode = q.mode;
        drawPlot($('plotArea'));
        for (const button of document.querySelectorAll('[data-mode]'))
          button.setAttribute('aria-pressed', String(button.dataset.mode === chart.mode));
        return;
      }
      if (q.chart) {
        remember();
        if (document.body.classList.contains('expanded')) zoom(false);
        $('detail').close();
        selectAnchor(+q.chart);
        state.find = '';
        $('searchbox').value = '';
        state.view = 'charts';
        state.ex = false;
        render();
      }
      if (q.unit) {
        if (state.unit !== q.unit) state.impactFilters.minAmount = 0;
        state.unit = q.unit;
        render();
      }
      if (q.step) {
        remember();
        state.page += Number(q.step);
        render();
      }
      if (q.date) {
        if (rows.length === 1 && rows[0].ds[q.date].n && state.view === 'calendar')
          rowDetail(rows[0].r.id, q.date);
        else dayDetail(q.date);
      }
      if (q.row) rowDetail(Number(q.row), q.day);
      if (q.focus) {
        const r = data.find((r) => identifier(r) === q.focus);
        if (r) showCalendar(r.id);
        return;
      }
      if (q.only) {
        remember();
        state.rank = resetRank();
        zoom(false);
        state.ex = false;
        $('detail').close();
        state.view = 'ranking';
        state.sort = 'p';
        $('period').value = 'custom';
        $('range').style.display = 'flex';
        state.start = state.end = q.only;
        state.page = 0;
        render();
      }
    });

    const restore = workspace.restore;
    if (restore) {
      setTheme(restore.night);
      restoreView(restore);
    } else render();
  }
  function setPeriod(p) {
    chart.at = -1;
    $('period').value = p;
    $('range').style.display = p === 'custom' ? 'flex' : 'none';
    if (p === 'custom') return;
    state.end = cut;
    state.start = first;
    if (p === 'today') state.start = cut;
    else if (presets[p]) state.start = lastDays(presets[p]);
    else if (p !== 'all') {
      let m = all.filter((d) => month(d) === p);
      state.start = m[0];
      state.end = m.at(-1);
    }
    state.page = 0;
    render();
  }
  function render() {
    const isM = state.view === 'matrix',
      isCal = state.view === 'calendar',
      impact = state.view === 'changes',
      charts = state.view === 'charts';
    document.querySelector('.filters .search').style.display = charts ? 'none' : '';
    if (charts && state.find) {
      state.find = '';
      $('searchbox').value = '';
    }
    period = arr(state.start, state.end);
    const runs = runMode();
    const paginated = isM && !runs;
    pages = paginated ? datePages(period, state.windowMode) : [period];
    if (paginated) state.page = Math.max(0, Math.min(state.page, pages.length - 1));
    displayed = paginated ? pages[state.page] : period;
    const inScope = data.filter(
      (r) =>
        (state.scope === 'all' || r.arch === (state.scope === 'past')) &&
        period.some((d) => r.days[d]?.length),
    );
    refreshStyleFilter(inScope);
    baseRows = inScope
      .filter((r) => stylePass(r) && strategyMatches(r, state.find))
      .map((r) => calc(r, period))
      .filter((x) => x.t.n);
    $('calPicker').hidden = !isCal;
    if (isCal) prepareCalendar();
    const rank = state.view === 'ranking';
    const beforeLimits = baseRows.length;
    if (rank || isM) {
      rankPool = rank
        ? baseRows.filter((x) => x.active >= state.rank.minActive && x.trades >= state.rank.minTrades)
        : baseRows;
      baseRows = rankPool.filter((x) => rankKeys.every((k) => rankPass(x, k)));
    }
    $('rankBar').hidden = !rank;
    byDay = Object.fromEntries(period.map((d) => [d, listFor(d)]));
    visibleTotal = windowTotal(displayed, byDay);
    rows = rank
      ? sortRank(baseRows)
      : baseRows.slice().sort(isM ? tableCompare : (a, b) => stSort(b) - stSort(a) || a.r.id - b.r.id);
    visible = isM && !runs ? rows.filter((x) => displayed.some((d) => x.ds[d].n)) : rows;
    $('impactBar').hidden = !impact;
    $('impactModes').hidden = !impact;
    impactRows = impact
      ? sortImpact(applyImpactFilters(tradeImpact(rows, period, state.impactFilters.mode)))
      : [];
    if (rank) rankAwards = podiumPlaces(rows);
    $('from').value = state.start;
    $('to').value = state.end;
    $('scope').value = state.scope;
    $('metric').value = state.metric;
    $('order').value = state.sort;
    $('except').checked = state.ex;
    $('meta').textContent =
      periodTitle() +
      '   ·   ' +
      rows.length +
      (rows.length === 1
        ? T(' estrategia con actividad', ' strategy with trades')
        : T(' estrategias con actividad', ' strategies with trades')) +
      '   ·   ' +
      fmt(rows.reduce((a, x) => a + x.t.n, 0)) +
      T(' cierres', ' closes');
    document.querySelectorAll('[data-view],[data-unit]').forEach((b) => {
      let v = b.dataset.view === state.view || b.dataset.unit === state.unit;
      b.classList.toggle('on', v);
      b.setAttribute('aria-pressed', String(v));
    });
    $('metric').disabled = state.ex;
    $('order').style.display = isCal || impact || charts || rank ? 'none' : '';
    $('metric').style.display = isM ? '' : 'none';
    $('adjust').style.display = isM ? 'flex' : 'none';
    const step = (off, offbound, txt, label) =>
      '<button data-step="' +
      off +
      '" aria-label="' +
      label +
      '" ' +
      (offbound ? 'disabled' : '') +
      '>' +
      txt +
      '</button>';
    $('where').innerHTML = isM
      ? '<span class="datePager">' +
        step(1, state.page >= pages.length - 1, '‹', T('Fechas anteriores', 'Previous dates')) +
        '<span aria-live="polite">' +
        dlabel(displayed[0], displayed.at(-1)) +
        '</span>' +
        step(-1, state.page === 0, '›', T('Fechas siguientes', 'Next dates')) +
        '</span>' +
        windowSelector()
      : isCal
        ? rows.length === 1
          ? identifier(rows[0].r) + ' · ' + name(rows[0].r)
          : T('Días por mayoría de estrategias', 'Days by majority outcome')
        : impact
          ? ''
          : T('Resultados del período', 'Period results');
    if (runs) $('where').innerHTML = runTitle();
    else if (isM && pages.length > 1)
      $('where').innerHTML +=
        '<button class="useDates" data-windowdates="1" title="' +
        T('Limitar el análisis a las fechas visibles', 'Limit results and filters to these dates') +
        '">' +
        T('Solo estas fechas', 'Use these dates') +
        '</button>';
    $('overview').innerHTML =
      isM || !rows.length ? '' : impact ? impactInfo() : rank ? podium() : summaries();
    $('note').className = isM && state.ex ? 'test' : '';
    $('note').innerHTML = isM
      ? (state.ex
          ? T(
              'Simulación por casilla · Se excluye solo el peor cierre negativo de cada día. Debajo queda el PnL original. Borde dorado si pasa de pérdida a ganancia.',
              'What if the worst loss were removed each day? Original PnL appears underneath. Gold outlines mark days that turn positive. Filters use actual results.',
            )
          : T(
              '<span>Color por PnL</span><span>F&amp;G · Miedo y codicia</span><span>* Día parcial</span><span>Selecciona una celda para ver los cierres</span>',
              '<span>Daily cells use PnL color</span><span>F&amp;G · Fear & Greed</span><span>* Partial day</span><span>Select a cell to see trades</span>',
            )) +
        (pages.length > 1
          ? T(
              ' <span>Filtros y columnas fijas del período completo · ',
              ' <span>Filters and fixed columns use the full period · ',
            ) +
            visible.length +
            T(' filas activas en este tramo.</span>', ' rows in view.</span>')
          : '')
      : isCal
        ? rows.length === 1
          ? T('Resultado diario en ', 'Daily results in ') +
            unitName() +
            T(
              ', acierto, Fear &amp; Greed y precio de SOL en USD. Selecciona un día para ver los cierres.',
              ', win rate, Fear &amp; Greed and SOL price in USD. Select a date for details.',
            )
          : T(
              'Cada día indica cuántas estrategias ganaron del total con cierres, el Fear &amp; Greed y el precio de SOL en USD. Verde si ganaron más, rojo si perdieron más. Selecciona un día para ver sus resultados.',
              'Each date shows profitable strategies out of those with closes, Fear &amp; Greed, and SOL in USD. Color follows the majority. Select a date for details.',
            )
        : impact
          ? impactNote()
          : T(
              'La última columna cuenta los días en que, al quitar la mayor pérdida, el resultado habría pasado de rojo a verde.',
              'The last column counts days that would turn profitable without the worst loss.',
            );
    if (runs) $('note').innerHTML = runNote();
    $('result').innerHTML = visible.length
      ? isM
        ? matrix()
        : isCal
          ? calendar()
          : impact
            ? impactTable()
            : charts
              ? ''
              : ranking()
      : T(
          '<div class="empty">Sin cierres para esta selección. Prueba otro período o restablece los filtros.</div>',
          '<div class="empty">No closed trades. Try a different period or reset filters.</div>',
        );
    $('foot').innerHTML =
      (state.unit === 'day'
        ? T('USD estimados según el precio diario de SOL.', 'Estimated USD at daily SOL prices.')
        : state.unit === 'SOL'
          ? T('Resultados en SOL.', 'Results in SOL.')
          : T('USD estimados a ', 'Estimated USD at ') +
            fmtRate() +
            T(' USD/SOL al corte original.', ' USD/SOL · Fixed reference.')) +
      T(
        (impact ? '' : ' &nbsp; — Sin cierres') +
          ' &nbsp; · &nbsp; H = histórica &nbsp; · &nbsp; * Día parcial',
        (impact ? '' : ' &nbsp; — No closes') + ' &nbsp; · &nbsp; H = archived &nbsp; · &nbsp; * Partial day',
      );
    $('advanced').hidden = !isM;
    $('advancedControls').hidden = !isM || $('advanced').getAttribute('aria-expanded') !== 'true';
    $('tableFilters').hidden = $('advancedControls').hidden;
    $('advanced').classList.toggle(
      'isSet',
      state.ex || state.metric !== 'p' || rankKeys.some((k) => state.rank[k]),
    );
    $('advanced').firstChild.textContent =
      (state.ex ? T('Simulación · ', 'What if · ') : '') +
      (state.metric === 'p' ? T('Más filtros', 'More filters') : $('metric').selectedOptions[0].text) +
      (rankKeys.some((k) => state.rank[k]) ? ' • ' : ' ');
    renderSummary(isM);

    if (isM) tableFilters();
    else $('tableFilters').innerHTML = '';
    if (isCal) calInfo();
    if (!rows.length) $('overview').replaceChildren();
    if (rank) {
      rankTools(beforeLimits);
      if (!visible.length && beforeLimits)
        $('result').innerHTML =
          '<div class="empty">' +
          T('Ninguna estrategia cumple los filtros.', 'No strategies match these filters.') +
          ' <button class="plainbtn" data-clearfilters="1">' +
          T('Quitar filtros', 'Clear filters') +
          '</button></div>';
    }
    if (charts) {
      $('overview').innerHTML = '';
      $('where').innerHTML =
        T('Comparar estrategias', 'Compare strategies') +
        (rows.length
          ? '<button class="howMatch" data-explain="1">' +
            iconUse('info') +
            T('Cómo se eligen', 'How matching works') +
            '</button>'
          : '');
      $('note').innerHTML = '';
      if (rows.length) {
        $('result').innerHTML = chartView();
        attachPlot();
        $('meta').textContent =
          dlabel(state.start, state.end) +
          ' · ' +
          scene.people.length +
          T(' en comparación · ', ' compared · ') +
          fmt(aggregate(scene.people).n) +
          T(' cierres seleccionados', ' selected closes');
      }
    }
    if (isM && visible.length) {
      let box = document.querySelector('.scroll.matrix');
      if (box && innerWidth < 800) box.scrollLeft = 0;
    }
    updateNavigation();
  }
  function windowSelector() {
    const label = T('Días visibles', 'Days in view');
    const options = windowModes
      .map((mode) => {
        const weekly = mode === 'week';
        const title = weekly
          ? T('Semana de lunes a domingo', 'Week from Monday to Sunday')
          : T('Bloques de ' + mode + ' días', mode + '-day blocks');
        const selected = state.windowMode === mode;
        return (
          '<button type="button" data-window="' +
          mode +
          '" aria-pressed="' +
          selected +
          '" title="' +
          title +
          '" class="' +
          (selected ? 'on' : '') +
          '">' +
          (weekly ? T('Semana', 'Week') : mode + 'D') +
          '</button>'
        );
      })
      .join('');
    return '<span class="switch windowSize" role="group" aria-label="' + label + '">' + options + '</span>';
  }
  function dayCard(d) {
    const x = byDay[d],
      v = rows.length === 1 && x.n ? x.pairs[0].t : null;
    const stat = v ? amount(v.p) : x.n ? x.green + '/' + x.n : '—',
      ratio = v ? wr(v) : x.n ? Math.round(x.rate * 100) + '%' : '';
    const green = v ? v.w / v.n : x.rate,
      red = v ? v.loss / v.n : x.n ? x.red / x.n : 0;
    return (
      '<th><button class="day" data-date="' +
      d +
      '" title="' +
      dateTitle(d) +
      ' · ' +
      x.count +
      T(' cierres · ', ' closes · ') +
      fgName(d) +
      '"><div class="dt">' +
      wk(d) +
      ' ' +
      dm(d) +
      (d === cut ? '*' : '') +
      '</div><div class="count ' +
      cls(x.net) +
      '"><b>' +
      stat +
      '</b><small>' +
      ratio +
      '</small></div><div class="track"><i style="width:' +
      green * 100 +
      '%"></i><em style="width:' +
      red * 100 +
      '%"></em></div>' +
      (!v && x.n ? '<div class="dayNet ' + cls(x.pnl) + '">' + amount(x.pnl) + '</div>' : '') +
      '<div class="markets"><span>' +
      price(d) +
      '</span>' +
      '<span title="Fear &amp; Greed">F&amp;G ' +
      fgChip(d) +
      '</span></div></button></th>'
    );
  }
  function balance() {
    const days = displayed.map((d) => byDay[d]).filter((v) => v.n),
      plus = days.filter((x) => x.net > 0).length,
      minus = days.filter((x) => x.net < 0).length;
    const counters = [
      [plus, T('Verdes', 'Green'), 'up'],
      [minus, T('Rojos', 'Red'), 'down'],
      [days.length - plus - minus, T('Empates', 'Tied'), 'flat'],
    ];
    return (
      '<th colspan="' +
      (compact.matches ? 3 : 4) +
      '"  class="balance"><div class="balanceBox"><div class="balanceCap">' +
      (rows.length === 1
        ? T('Días por PnL', 'Days by PnL')
        : T('Días por mayoría de estrategias', 'Days by majority outcome')) +
      '<span>' +
      fmt(visibleTotal.count) +
      T(' cierres</span></div><div class="stats">', ' closes</span></div><div class="stats">') +
      counters
        .map(([v, k, c]) => '<div><b class="' + c + '">' + v + '</b><span>' + k + '</span></div>')
        .join('') +
      '</div><div class="balanceLegend">' +
      (rows.length === 1
        ? T('PnL · Acierto', 'PnL · Win rate')
        : T('En verde / con cierres', 'Profitable / active')) +
      '<span>SOL / USD &nbsp; <em>F&amp;G</em></span></div></div></th>'
    );
  }
  function summaries() {
    let ds = Object.values(byDay).filter((x) => x.n),
      up = ds.filter((d) => d.net > 0).length,
      down = ds.filter((d) => d.net < 0).length,
      tie = ds.length - up - down;
    return [
      [up, T('Días verdes', 'Green days'), 'up'],
      [down, T('Días rojos', 'Red days'), 'down'],
      [tie, T('Días empatados', 'Tied days'), 'flat'],
      rows.length === 1
        ? [amount(rows[0].t.p), T('PnL del período · ', 'Period PnL · ') + unitName(), cls(rows[0].t.p)]
        : [
            rows.filter((x) => x.t.p > 0).length + ' / ' + rows.length,
            T('Estrategias en positivo', 'Profitable strategies'),
            '',
          ],
    ]
      .map(
        ([v, k, c]) =>
          '<div class="summary"><small>' + k + '</small><b class="' + c + '">' + v + '</b></div>',
      )
      .join('');
  }
  function mainVal(v) {
    return state.ex ? amount(v.wo) : { p: amount(v.p), w: wr(v), r: pc(v.ret), n: String(v.n) }[state.metric];
  }
  function subVal(v) {
    return state.ex
      ? 'Orig. ' + amount(v.p)
      : state.metric === 'p'
        ? fraction(v) + ' · ' + wr(v)
        : state.metric === 'w'
          ? fraction(v) + ' · ' + amount(v.p)
          : state.metric === 'r'
            ? fraction(v) + ' · ' + wr(v)
            : wr(v) + ' · ' + amount(v.p);
  }
  function cell(v, r, d) {
    if (!v.n)
      return (
        '<td class="' +
        (d < (r.start || '') || (r.archdate && d > r.archdate) ? 'off' : 'missing') +
        '">—</td>'
      );
    let p = state.ex ? v.wo : v.p;
    return (
      '<td class="' +
      tone(p) +
      (Math.abs(p * (state.unit === 'day' ? 1 : BASE.rate || 0)) >= 20 ? ' strong' : '') +
      (state.ex && v.p < 0 && p > 1e-10 ? ' changed' : '') +
      '"><button class="cell" data-row="' +
      r.id +
      '" data-day="' +
      d +
      '"><b>' +
      mainVal(v) +
      '</b><small>' +
      subVal(v) +
      '</small></button></td>'
    );
  }
  const total = (x, stat = () => '') =>
    '<td' +
    stat('p') +
    ' class="tot ' +
    tone(x.t.p) +
    '">' +
    amount(x.t.p) +
    '</td><td' +
    stat('w') +
    ' class="tot base">' +
    wr(x.t) +
    '<small>' +
    fraction(x.t) +
    '</small></td><td' +
    stat('r') +
    ' class="tot ret ' +
    tone(x.t.ret) +
    '">' +
    pct(x.t) +
    '</td>';
  const left = (x) => '<td class="base">' + headBtn(x.r, name(x.r)) + '</td>' + total(x);
  // Positive streak filters need dates from each strategy, including runs split across page boundaries.
  function positiveRun(f) {
    return (
      !!f && (f.op === 'min' ? f.val > 0 : f.op === 'in' && f.val.length > 0 && f.val.every((v) => v > 0))
    );
  }
  function runMode() {
    return state.view === 'matrix' && (positiveRun(state.rank.longest) || positiveRun(state.rank.ending));
  }
  function matchRuns(x) {
    const { longest, ending } = state.rank;
    return x.streak.greens
      .filter(
        (g) =>
          (positiveRun(longest) && g.length >= (longest.op === 'min' ? longest.val : x.longest)) ||
          (positiveRun(ending) && g.at(-1) === state.end),
      )
      .slice()
      .reverse();
  }
  function streakLines() {
    return visible.flatMap((x) =>
      matchRuns(x).map((g) => ({ x, g, net: g.reduce((p, d) => p + x.ds[d].p, 0) })),
    );
  }
  const runHeading = (i) => T('Día ', 'Day ') + (i + 1);
  const runPL = () => T('PnL de la racha', 'Streak PnL');
  function runTitle() {
    return (
      T('Rachas verdes', 'Green streaks') +
      ' <span class="streakPeriod">' +
      dlabel(state.start, state.end) +
      '</span>'
    );
  }
  function runNote() {
    return (
      '<b>' +
      T('Una fila por racha', 'One row per streak') +
      '</b> <span class="runExplain">' +
      T(
        'Las primeras columnas cubren todo el período. Pulsa una fecha para ver las operaciones.',
        'The first four columns cover the full period. Select a date to see its trades.',
      ) +
      '</span>' +
      (state.ex
        ? '<span>' +
          T(
            'Solo las celdas diarias simulan quitar la peor pérdida.',
            'Only daily cells exclude the worst loss. Streaks use actual PnL.',
          ) +
          '</span>'
        : '') +
      (state.end === cut ? ' <span>' + T('* Día parcial', '* Partial day') + '</span>' : '')
    );
  }
  function streakMatrix() {
    const lines = streakLines(),
      len = Math.max(...lines.map((l) => l.g.length));
    const headings = Array.from({ length: len }, (_, i) => '<th>' + runHeading(i) + '</th>').join('');
    const body = lines
      .map(({ x, g, net }) => {
        const desc = runDates(g),
          cal = T('Ver calendario de ', 'Open calendar for ') + identifier(x.r);
        const days = g
          .map((d) => {
            const v = x.ds[d],
              desc =
                dateTitle(d) +
                ' · ' +
                amount(v.p) +
                ' · ' +
                fraction(v) +
                ' · ' +
                wr(v) +
                ' · SOL ' +
                price(d) +
                ' · F&G ' +
                (fg(d) ?? '—');
            return (
              '<td class="good"><button class="cell" data-row="' +
              x.r.id +
              '" data-day="' +
              d +
              '" title="' +
              esc(desc) +
              '"><span>' +
              dateTitle(d) +
              '</span><b>' +
              mainVal(v) +
              '</b><small>' +
              subVal(v) +
              '</small></button></td>'
            );
          })
          .join('');
        return (
          '<tr>' +
          left(x) +
          '<td class="runSpan"><button data-calendar="' +
          x.r.id +
          '" title="' +
          esc(cal) +
          '"><b>' +
          desc +
          '</b><span>' +
          g.length +
          T(g.length === 1 ? ' día' : ' días', g.length === 1 ? ' day' : ' days') +
          ' · ' +
          T('Calendario', 'Calendar') +
          ' ↗</span></button></td><td class="runNet">' +
          amount(net) +
          '</td>' +
          days +
          '<td class="off">—</td>'.repeat(len - g.length) +
          '</tr>'
        );
      })
      .join('');
    return (
      '<div class="scroll matrix runGrid"><table><thead><tr class="dailyHeads">' +
      tableHead().replace('PnL ' + unitName(), T('PnL total ', 'Period PnL ') + unitName()) +
      '<th>' +
      T('Fechas de la racha', 'Streak dates') +
      '</th><th>' +
      runPL() +
      '</th>' +
      headings +
      '</tr></thead><tbody>' +
      body +
      '</tbody></table></div>'
    );
  }

  function matrix() {
    if (runMode()) return streakMatrix();
    return (
      '<div class="scroll matrix"><table><thead><tr class="pulse">' +
      balance() +
      displayed.map(dayCard).join('') +
      '</tr><tr class="dailyHeads">' +
      tableHead() +
      displayed
        .map(
          (d) =>
            '<th><button data-date="' +
            d +
            '" title="' +
            dateTitle(d) +
            ' · ' +
            byDay[d].count +
            T(' cierres">', ' closes">') +
            dm(d) +
            (d === cut ? '*' : '') +
            '</button></th>',
        )
        .join('') +
      '</tr></thead><tbody>' +
      visible
        .map((x) => '<tr>' + left(x) + displayed.map((d) => cell(x.ds[d], x.r, d)).join('') + '</tr>')
        .join('') +
      '</tbody></table></div>'
    );
  }
  state.calId = 0;
  state.wonOn = '';
  let calPool = [],
    calChoices = [];

  function runDates(a) {
    if (!a.length) return '—';
    const l = a[0],
      h = a.at(-1);
    return (
      (l === h
        ? dm(l)
        : month(l) === month(h)
          ? en
            ? dm(l) + '–' + Number(h.slice(8))
            : Number(l.slice(8)) + '–' + dm(h)
          : dm(l) + '–' + dm(h)) + (h === cut ? '*' : '')
    );
  }
  function prepareCalendar() {
    calPool = baseRows;
    if (!period.includes(state.wonOn)) state.wonOn = '';
    calChoices = state.wonOn
      ? calPool
          .filter((x) => x.ds[state.wonOn].p > 0)
          .sort((a, b) => b.ds[state.wonOn].p - a.ds[state.wonOn].p || a.r.id - b.r.id)
      : calPool;
    if (state.calId) baseRows = calChoices.filter((x) => x.r.id === state.calId);
    else baseRows = calChoices;
  }
  function calPicker() {
    const d = state.wonOn;
    const options = calChoices
      .map(
        (x) =>
          '<option value="' +
          x.r.id +
          '">' +
          identifier(x.r) +
          ' · ' +
          name(x.r) +
          (d ? '  ·  ' + amount(x.ds[d].p) : '') +
          '</option>',
      )
      .join('');
    const poolLabel = d ? T('Ganadoras', 'Winners') : T('Todas las filas', 'All matching strategies');
    const winnerOpts = period
      .slice()
      .reverse()
      .map((k) => {
        const n = calPool.filter((x) => x.ds[k].p > 0).length;
        return (
          '<option value="' +
          k +
          '">' +
          dateTitle(k) +
          ' · ' +
          n +
          ' ' +
          (n === 1 ? T('ganadora', 'winner') : T('ganadoras', 'winners')) +
          '</option>'
        );
      })
      .join('');
    const missing = state.calId && !baseRows.length ? data.find((r) => r.id === state.calId) : null;
    $('calPicker').innerHTML =
      '<label class="byStrategy"><span>' +
      T('Estrategia', 'Strategy') +
      '</span><select id="calSelect" aria-label="' +
      T('Estrategia del calendario', 'Calendar strategy') +
      '"><option value="0">' +
      poolLabel +
      ' (' +
      calChoices.length +
      ')</option>' +
      (missing
        ? '<option value="' +
          missing.id +
          '">' +
          identifier(missing) +
          ' · ' +
          name(missing) +
          ' · ' +
          T('Sin cierres', 'No closes') +
          '</option>'
        : '') +
      options +
      '</select></label><label class="byDate"><span>' +
      T('Ganadoras del', 'Winners on') +
      '</span><select id="wonOn" aria-label="' +
      T('Ganadoras del', 'Winners on') +
      '"><option value="">' +
      T('Cualquier fecha', 'Any date') +
      '</option>' +
      winnerOpts +
      '</select></label><button data-clearcal="1" ' +
      (!d && !state.calId && !state.find ? 'disabled' : '') +
      '>' +
      T('Quitar filtros', 'Clear selection') +
      '</button>';
    if ($('calSelect')) {
      $('calSelect').value = state.calId;
      $('calSelect').onchange = (e) => {
        remember();
        state.calId = +e.target.value;
        render();
      };
      $('wonOn').value = d;
      $('wonOn').onchange = (e) => {
        remember();
        state.wonOn = e.target.value;
        state.calId = 0;
        render();
      };
    }
  }
  function showCalendar(id, full = false) {
    const r = data.find((x) => x.id === +id);
    if (!r) return;
    remember();
    zoom(false);
    if ($('detail').open) $('detail').close();
    if (state.view !== 'calendar') state.wonOn = '';
    state.view = 'calendar';
    state.calId = r.id;
    if (state.scope !== 'all' && r.arch !== (state.scope === 'past')) state.scope = 'all';
    if (!stylePass(r)) {
      state.styles = [];
      state.withNames = true;
    }
    state.find = '';
    $('searchbox').value = '';
    state.ex = false;
    state.sort = 'id';
    if (full) {
      state.wonOn = '';
      setPeriod('all');
    } else render();
    if (typeof window !== 'undefined') window.scrollTo(0, 0);
  }
  function streakCard(label, list, color) {
    const span = list.length ? dlabel(list[0], list.at(-1)) : '—';
    return (
      '<div class="summary"><small>' +
      label +
      '</small><div class="streakLine"><b class="' +
      color +
      '">' +
      list.length +
      '</b><span>' +
      span +
      '</span></div></div>'
    );
  }
  function allRuns(x) {
    const runs = x.streak.greens.filter((a) => a.length > 1);
    return (
      '<div class="runList"><strong>' +
      T('Rachas verdes', 'Green streaks') +
      ' · 2+</strong>' +
      (runs.length
        ? runs
            .map(
              (a) =>
                '<button data-jump="' +
                a[0] +
                '" class="runChip ' +
                (a.length === x.longest ? 'topRun' : '') +
                '">' +
                runDates(a) +
                ' &nbsp; <b>' +
                a.length +
                T(' días', ' days') +
                '</b></button>',
            )
            .join('')
        : '<span>' + T('Ninguna', 'None') + '</span>') +
      '<span>' +
      dayLabel('ending') +
      ' · ' +
      x.ending +
      '</span></div>'
    );
  }
  function calInfo() {
    calPicker();
    const one = rows.length === 1;
    const selected = state.wonOn;
    if (!rows.length) {
      $('overview').innerHTML = '';
      $('where').textContent = T('Calendario', 'Calendar');
      $('note').textContent = T('Prueba otra fecha o estrategia.', 'Choose another date or strategy.');
      if (state.calId)
        $('result').innerHTML =
          '<div class="empty">' +
          T('Sin cierres en este período.', 'No trades closed during this period.') +
          ' <button class="calAction" data-calendar="' +
          state.calId +
          '" data-full="yes">' +
          T('Todo el historial', 'Full history') +
          '</button></div>';
      else if (selected)
        $('result').innerHTML =
          '<div class="empty">' +
          T(
            'Ninguna estrategia de esta selección ganó el ',
            'No strategies in this selection were profitable on ',
          ) +
          dateTitle(selected) +
          '.</div>';
      return;
    }
    if (one) {
      const x = rows[0],
        w = x.streak.win,
        l = x.streak.loss;
      $('overview').innerHTML =
        '<div class="summary"><small>' +
        T('Días verdes / rojos', 'Green / red days') +
        '</small><b><span class="up">' +
        x.green +
        '</span> <span class="flat">/</span> <span class="down">' +
        x.red +
        '</span></b></div>' +
        streakCard(T('Racha verde más larga', 'Longest green streak'), w, 'up') +
        streakCard(T('Racha roja más larga', 'Longest red streak'), l, 'down') +
        '<div class="summary"><small>' +
        T('PnL del período', 'Period PnL') +
        ' · ' +
        unitName() +
        '</small><b class="' +
        cls(x.t.p) +
        '">' +
        amount(x.t.p) +
        '</b></div>';
      $('where').innerHTML =
        '<span>' +
        identifier(x.r) +
        ' · ' +
        name(x.r) +
        '</span> ' +
        (period.length < all.length
          ? '<button class="calAction" data-calendar="' +
            x.r.id +
            '" data-full="yes">' +
            T('Todo el historial', 'Full history') +
            '</button> '
          : '') +
        '<button class="calAction" data-row="' +
        x.r.id +
        '">' +
        briefTitle() +
        '</button><button class="calAction" data-chart="' +
        x.r.id +
        '">' +
        T('Comparar', 'Compare') +
        '</button>';
      $('note').innerHTML =
        '<span>' +
        T(
          'PnL = ganancia o pérdida. Fear & Greed y el precio de SOL describen el mercado.',
          'PnL = strategy profit or loss. Fear & Greed and SOL price describe the market.',
        ) +
        '</span><span>' +
        T(
          'Los bordes marcan las rachas más largas de dos o más días. Un día sin cierres o con PnL cero corta la racha.',
          'Outlines mark the longest runs of at least two days. No closes or zero PnL breaks a run.',
        ) +
        '</span>' +
        allRuns(x);
    } else {
      $('overview').innerHTML = summaries()
        .replace(T('Días verdes', 'Green days'), T('Días con mayoría verde', 'Majority green days'))
        .replace(T('Días rojos', 'Red days'), T('Días con mayoría roja', 'Majority red days'));
      $('where').textContent = selected
        ? T('Ganadoras del ', 'Winners on ') + dateTitle(selected) + ' · ' + rows.length
        : T('Resultado diario por mayoría', 'Daily results by majority');
      $('note').textContent =
        (selected
          ? T(
              'Ves todo el período de las estrategias que ganaron ese día. ',
              'Showing the full period for strategies that made a profit on that date. ',
            )
          : '') +
        T(
          'Cada día muestra cuántas ganaron entre las que tuvieron cierres. Selecciona una fecha para ver las ganadoras o elige una estrategia arriba.',
          'Each day shows profitable strategies out of those with closes. Select a date to see its winners or choose a strategy above.',
        );
    }
  }
  function unitGuide() {
    explainUnits(dialog, T, BASE.rate, dailyPriced);
  }
  function marketInfo(d) {
    const fear = fg(d),
      label = fgName(d);
    return `<div class="marketInfo"><div><small>${T('Precio de 1 SOL', 'Price of 1 SOL')}</small><strong>${price(d)} USD</strong></div>
 <div><small>Crypto Fear &amp; Greed</small><strong>${fear ?? '—'} / 100 · ${esc(label)}</strong><div class="fgMeter"><i style="left:${fear ?? 0}%"></i></div><span>${T('Miedo extremo', 'Extreme fear')}<span>${T('Codicia extrema', 'Extreme greed')}</span></span></div></div>`;
  }
  function marketKey() {
    dialog(`<div class="kicker">Strategy Analysis · PAPER</div><h2>${T('Cómo leer cada día', 'Reading a day')}</h2>
 <p>${T('En una estrategia, PnL es la ganancia o pérdida de los cierres del día. El acierto indica qué porcentaje de los cierres dejó ganancias.', 'For one strategy, PnL is the profit or loss on trades closed that day. Win rate is the share of closes that made a profit.')}</p>
 <p>${T('En la vista de grupo, la fracción cuenta estrategias ganadoras entre las que tuvieron cierres. El color representa la mayoría.', 'In the group view, the fraction counts profitable strategies out of those with closes. Color follows the majority.')}</p>
 <h3>Crypto Fear &amp; Greed</h3><p>${T('El índice mide el sentimiento del mercado cripto. Va de 0 (miedo extremo) a 100 (codicia extrema). Un guion indica ausencia de datos.', 'The index measures crypto market sentiment from 0 (extreme fear) to 100 (extreme greed). A dash means no observation.')}</p>
 <h3>1 SOL · USD</h3><p>${T('El precio de referencia de un SOL siempre aparece en dólares, incluso al cambiar la unidad del PnL. El último día es parcial.', 'The price of one SOL is always in dollars, even when you change the PnL unit. The last day is partial.')}</p>`);
  }
  function calendar() {
    const single = rows.length === 1;
    const shown = months.filter((m) => period.some((d) => month(d) === m));
    let head = `<div class="monthNav">${shown.map((m) => '<button data-monthjump="' + m + '">' + moName(m) + '</button>').join('')}<button class="marketKey" data-keyhelp="1">${iconUse('info')}${T('Cómo leer cada día', 'How to read a day')}</button></div>`;
    return (
      head +
      '<div class="months v4cal' +
      (single ? ' individual' : '') +
      '">' +
      shown
        .map((m) => {
          const dates = period.filter((d) => month(d) === m),
            offset = (new Date(dates[0] + 'T12:00:00Z').getUTCDay() + 6) % 7;
          const green = dates.filter((d) => byDay[d].net > 0).length,
            red = dates.filter((d) => byDay[d].net < 0).length;
          let h =
            `<div class="month" id="month-${m}"><h3>${moName(m)}<span>${single ? '' : T('Mayoría · ', 'Majority · ')}<b class="up">${green} ${T('verdes', 'green')}</b> &nbsp; <b class="down">${red} ${T('rojos', 'red')}</b></span></h3><div class="week">` +
            (en
              ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
              : ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
            )
              .map((v) => '<span>' + v + '</span>')
              .join('') +
            '<i></i>'.repeat(offset);
          for (const d of dates) {
            const x = byDay[d],
              t = x.pairs[0]?.t,
              runs = single ? rows[0].streak : null;
            const mark =
              runs?.win.length >= 2 && runs.greens.some((a) => a.length === runs.win.length && a.includes(d))
                ? ' runWin'
                : runs?.loss.length >= 2 && runs.loss.includes(d)
                  ? ' runLoss'
                  : '';
            const value = x.n ? (single ? amount(t.p) : x.green + ' / ' + x.n) : '—',
              rate = x.n ? (single ? wr(t) : num(x.rate * 100) + '%') : '—';
            const label = single
                ? (x.net > 0 ? T('Ganancia', 'Profit') : x.net < 0 ? T('Pérdida', 'Loss') : 'PnL') +
                  ' · ' +
                  unitName()
                : T('Ganadoras', 'Profitable'),
              sub = single ? T('Acierto', 'Win rate') : T('% verdes', 'Green %');
            const mood = fg(d),
              sent = fgName(d);
            h += `<button class="cDay ${x.net ? tone(x.net) : 'mute'}${mark}${state.wonOn === d ? ' winnerAnchor' : ''}" data-date="${d}" title="${dateTitle(d)} · ${x.count} ${T('cierres', 'closes')} · Fear &amp; Greed ${mood ?? '—'}/100 · ${esc(sent)} · 1 SOL = ${price(d)}">
    <span class="cHead"><strong><i>${wk(d)} </i>${Number(d.slice(8))}${d === cut ? '*' : ''}</strong><span>${x.n ? label : T('Sin cierres', 'No closes')}</span></span>
    <b class="cPnl">${value}</b><span class="cRate">${sub}<strong>${rate}</strong></span>${!single && x.n ? '<span class="cRate">' + T('PnL neto', 'Net PnL') + '<strong class="' + cls(x.pnl) + '">' + amount(x.pnl) + '</strong></span>' : ''}
    <span class="cMarket"><span>Fear &amp; Greed <b>${mood ?? '—'}/100</b></span><span class="mood"><i class="fgMeter"><i style="left:${mood ?? 0}%"></i></i>${esc(sent)}</span>
    <span>1 SOL <strong>${price(d)}</strong></span></span></button>`;
          }
          return h + '</div></div>';
        })
        .join('') +
      '</div>'
    );
  }

  // Take-profit filters use stable keys. Null is reserved for unclassified rows.
  const styleCache = new WeakMap();
  const styleTitle = T('Toma de ganancias', 'Take profit');
  const styleLabels = new Map([
    [null, T('Sin clasificar', 'Unclassified')],
    ['style:ladder', T('Escalera', 'Ladder')],
    ['style:quick-flip', T('Venta rápida', 'Quick flip')],
    ['style:runner', 'Runner'],
  ]);
  let stylePool = [];

  function styleTagsFor(r, withNames = true) {
    if (!styleCache.has(r)) {
      const all = new Map(),
        declared = new Map();
      for (const { key, label, source } of StrategyData.strategyTags(r, plans[r.id])) {
        all.set(key, source);
        if (source !== 'name') declared.set(key, source);
        if (!styleLabels.has(key)) styleLabels.set(key, label);
      }
      if (!all.size) all.set(null, null);
      if (!declared.size) declared.set(null, null);
      styleCache.set(r, { all, declared });
    }
    const cached = styleCache.get(r);
    return withNames ? cached.all : cached.declared;
  }

  function matchesStyles(r, keys, withNames) {
    return keys.every((key) => styleTagsFor(r, withNames).has(key));
  }

  function stylePass(r) {
    return matchesStyles(r, state.styles, state.withNames);
  }

  function setupStyleFilter() {
    const scope = $('scope');
    const group = document.createElement('div');
    group.className = 'styleScope';
    scope.before(group);
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'styleFilter';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', 'detail');
    button.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18l-7 8v5l-4 2v-7Z"/></svg>' +
      esc(styleTitle) +
      '<span id="styleCount" hidden></span>';
    button.onclick = openStyleFilter;
    group.append(scope, button);
  }

  function refreshStyleFilter(pool) {
    stylePool = pool;
    // Restoring a different language may bring back an option absent from this period.
    if (state.styles.some((key) => !styleLabels.has(key))) data.forEach((r) => styleTagsFor(r));
    const n = state.styles.length;
    $('styleCount').hidden = !n;
    $('styleCount').textContent = n ? fmt(n) : '';
    $('styleFilter').classList.toggle('isSet', !!n);
    const selected = state.styles.map((key) => styleLabels.get(key) ?? key);
    if (!state.withNames && n) selected.push(T('Sin sugerencias', 'Excluding suggestions'));
    const title = [styleTitle, ...selected].join(' · ');
    $('styleFilter').title = title;
    $('styleFilter').setAttribute('aria-label', title);
  }

  function openStyleFilter() {
    const draft = new Set(state.styles);
    const options = new Map();
    function ensure(key) {
      if (!options.has(key)) options.set(key, { key, count: 0, declared: 0, sources: new Map() });
      return options.get(key);
    }
    let hasSuggestions = false;
    for (const r of stylePool) {
      for (const [key, source] of styleTagsFor(r)) {
        const option = ensure(key);
        option.count++;
        if (source === 'name') hasSuggestions = true;
        if (source) option.sources.set(source, (option.sources.get(source) || 0) + 1);
      }
      for (const key of styleTagsFor(r, false).keys()) ensure(key).declared++;
    }
    for (const key of draft) ensure(key);
    ensure(null);
    const sourceNames = {
      tag: T('Etiqueta importada', 'Imported tag'),
      plan: T('Plan de ventas', 'Take-profit plan'),
      name: T('Sugerido por el nombre', 'Suggested by name'),
    };
    const withNamesLabel = T('Incluir sugerencias por nombre', 'Include name suggestions');
    function sourceNote(o, withNames) {
      if (o.key === null) return T('Sin datos de TP', 'No TP tags');
      return (
        [...o.sources]
          .filter(([key]) => withNames || key !== 'name')
          .map(([key, n]) => sourceNames[key] + (o.sources.size > 1 ? ' ' + fmt(n) : ''))
          .join(' · ') ||
        (o.count
          ? T('Solo sugerencias', 'Suggestions only')
          : T('Sin cierres en la selección', 'No closes in selection'))
      );
    }
    const groups = [
      ['style', T('Formas de salida', 'Exit styles')],
      ['target', T('Objetivos TP', 'TP targets')],
      ['tag', T('Etiquetas personalizadas', 'Custom tags')],
      [null, T('Otros', 'Other')],
    ];
    const compare = new Intl.Collator(en ? 'en' : 'es', { numeric: true, sensitivity: 'base' });
    const entries = [...options.values()];
    entries.forEach((o, i) => {
      o.index = i;
    });
    const clean = (s) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    const lists = groups
      .map(([kind, title]) => {
        const group = entries.filter((o) => (kind ? o.key?.startsWith(kind + ':') : o.key === null));
        if (!group.length) return '';
        group.sort((a, b) =>
          kind === 'target'
            ? Number(a.key.slice(7)) - Number(b.key.slice(7))
            : compare.compare(styleLabels.get(a.key), styleLabels.get(b.key)),
        );
        const items = group
          .map((o) => {
            const label = styleLabels.get(o.key) ?? o.key;
            const note = sourceNote(o, state.withNames);
            o.terms = clean(
              [
                label,
                kind === 'style' ? o.key.slice(6).replaceAll('-', ' ') : '',
                kind === 'target' ? o.key.slice(7) + '%' : '',
              ].join(' '),
            );
            const value = esc(o.key ?? 'unclassified');
            return (
              '<label class="styleChoice"><input type="checkbox" data-style-index="' +
              o.index +
              '" value="' +
              value +
              '" data-style-key="' +
              value +
              '"><span><b>' +
              esc(label) +
              '</b><small>' +
              esc(note) +
              '</small></span><strong>' +
              fmt(o.count) +
              '</strong></label>'
            );
          })
          .join('');
        return '<fieldset><legend>' + esc(title) + '</legend>' + items + '</fieldset>';
      })
      .join('');
    const search = T('Buscar tipo u objetivo', 'Search styles or targets');
    dialog(
      '<form id="stylePanel" aria-labelledby="styleTitle"><h2 id="styleTitle">' +
        esc(styleTitle) +
        '</h2><p id="styleHelp">' +
        T(
          'Se deben cumplir todas las opciones marcadas. Cada cifra cuenta estrategias con cierres antes de aplicar este filtro. Las sugerencias por nombre pueden ser imprecisas.',
          'Strategies must match every selection. Counts include strategies with closes before this filter. Suggestions based on names may be inaccurate.',
        ) +
        '</p><label class="nameSuggestions" ' +
        (hasSuggestions || !state.withNames ? '' : 'hidden') +
        '><input type="checkbox" id="withNames" ' +
        (state.withNames ? 'checked' : '') +
        '>' +
        withNamesLabel +
        '</label><input type="search" id="styleSearch" aria-label="' +
        search +
        '" placeholder="' +
        search +
        '" aria-controls="styleOptions" autocomplete="off"><div id="styleOptions">' +
        lists +
        '<p id="styleEmpty" hidden>' +
        T('No hay coincidencias.', 'No matching options.') +
        '</p></div><div class="styleActions"><strong id="stylePreview" role="status" aria-live="polite"></strong>' +
        '<button type="button" id="styleClear">' +
        T('Quitar todos', 'Clear all') +
        '</button><button type="submit" id="styleApply" class="primaryAction">' +
        T('Aplicar', 'Apply') +
        '</button></div></form>',
    );

    function searchOptions() {
      const query = clean($('styleSearch').value.trim());
      for (const o of entries) o.input.closest('label').hidden = !o.terms.includes(query);
      for (const group of $('styleOptions').querySelectorAll('fieldset'))
        group.hidden = !group.querySelector('label:not([hidden])');
      $('styleEmpty').hidden = !!$('styleOptions').querySelector('fieldset:not([hidden])');
    }
    function preview() {
      for (const o of entries) {
        o.input.checked = draft.has(o.key);
        const count = $('withNames').checked ? o.count : o.declared;
        const item = o.input.closest('label');
        item.querySelector('strong').textContent = fmt(count);
        item.querySelector('small').textContent = sourceNote(o, $('withNames').checked);
        o.input.disabled = !count && !o.input.checked;
      }
      const keys = [...draft];
      const n = stylePool.filter((r) => matchesStyles(r, keys, $('withNames').checked)).length;
      $('stylePreview').textContent =
        fmt(n) + ' / ' + fmt(stylePool.length) + T(' estrategias', ' strategies');
      $('styleClear').disabled = !draft.size && $('withNames').checked;
    }
    for (const input of $('styleOptions').querySelectorAll('input')) {
      const option = entries[Number(input.dataset.styleIndex)];
      const key = option.key;
      option.input = input;
      input.onchange = () => {
        if (input.checked) {
          if (key === null) draft.clear();
          else draft.delete(null);
          draft.add(key);
        } else draft.delete(key);
        preview();
      };
    }
    $('withNames').onchange = preview;
    $('styleSearch').oninput = searchOptions;
    $('styleClear').onclick = () => {
      draft.clear();
      $('withNames').checked = true;
      $('styleSearch').value = '';
      searchOptions();
      preview();
      $('styleSearch').focus();
    };
    $('stylePanel').onsubmit = (event) => {
      event.preventDefault();
      const withNames = !draft.size || $('withNames').checked;
      const changed =
        withNames !== state.withNames ||
        draft.size !== state.styles.length ||
        state.styles.some((key) => !draft.has(key));
      if (changed) remember(false);
      $('detail').close();
      if (changed) {
        state.withNames = withNames;
        state.styles = [...draft];
        state.page = state.calId = 0;
        state.wonOn = '';
        chart.at = -1;
        render();
      }
      $('styleFilter').focus({ preventScroll: true });
    };
    preview();
    $('styleSearch').focus({ preventScroll: true });
  }

  function resetImpactFilters() {
    return { mode: 'loss', show: 'flips', open: false, token: '', minTrades: 0, minAmount: 0, unit: null };
  }
  const resetImpactSort = () => ({ by: 'date', dir: -1 });
  state.impactSort = resetImpactSort();
  state.impactFilters = resetImpactFilters();
  const impactModeLabel = (mode) =>
    ({
      loss: T('Sin la mayor pérdida', 'Without worst loss'),
      win: T('Sin la mayor ganancia', 'Without best win'),
      both: T('Sin ambas', 'Without both'),
    })[mode];

  function setupImpactFilters() {
    const modes = document.createElement('div');
    modes.id = 'impactModes';
    modes.hidden = true;
    modes.setAttribute('role', 'group');
    modes.setAttribute('aria-label', T('Simulación por estrategia y día', 'Simulation per strategy per day'));
    modes.innerHTML = ['loss', 'win', 'both']
      .map(
        (m) =>
          `<button type="button" data-impact-mode="${m}"><span aria-hidden="true">${m === 'loss' ? '↘' : m === 'win' ? '↗' : '↕'}</span>${impactModeLabel(m)}</button>`,
      )
      .join('');
    $('where').before(modes);
    for (const button of modes.children) {
      button.onclick = () => {
        const mode = button.dataset.impactMode,
          f = state.impactFilters;
        if (mode === f.mode) return;
        remember();
        Object.assign(f, { mode, token: '', minAmount: 0 });
        if (['low', 'high'].includes(state.impactSort.by)) state.impactSort = resetImpactSort();
        render();
      };
    }
    const bar = document.createElement('div');
    bar.id = 'impactBar';
    bar.hidden = true;
    const tokenHint = T('Moneda o dirección', 'Token or address');
    bar.innerHTML = `<div class="impactInputs" role="group" aria-label="${T('Filtros de impacto', 'Trade impact filters')}">
      <label class="impactShow">${T('Mostrar', 'Show')}
        <select id="impactShow"><option value="flips">${T('Solo cambios de signo', 'Only reversals')}</option><option value="all">${T('Todos los resultados', 'All results')}</option></select>
      </label>
      <input id="impactToken" type="search" maxlength="256" autocomplete="off" spellcheck="false" aria-label="${tokenHint}" placeholder="${tokenHint}" title="${T('Busca la moneda del cierre excluido. La dirección distingue mayúsculas.', 'Search the excluded token. Addresses are case-sensitive.')}">
      <button id="impactMore" type="button" aria-expanded="false" aria-controls="impactAdvanced">${T('Más filtros', 'More filters')}<span id="impactBadge"></span><span aria-hidden="true">⌄</span></button>
      <button id="impactClear" type="button">${T('Limpiar', 'Clear')}</button>
    </div>
    <div class="impactTotals" role="status" aria-atomic="true">
      <span>${T('Casos', 'Cases')} <b id="impactCount"></b></span>
      <span>${T('PnL real', 'Actual PnL')} <b id="impactActual"></b></span>
      <span>${T('PnL simulado', 'Simulated PnL')} <b id="impactSimulated"></b></span>
    </div>
    <div id="impactAdvanced" hidden>
      <div><label for="impactMinTrades">${T('Cierres por estrategia ese día', 'Closes per strategy that day')}</label>
        <input id="impactMinTrades" type="number" min="0" step="1" inputmode="numeric" aria-describedby="impactTradesHelp" placeholder="${T('Todos', 'Any')}">
        <small id="impactTradesHelp">${T('Con 5 solo verás días en que esa estrategia tuvo 5 cierres o más.', 'Enter 5 to see only days when that strategy had at least 5 closes.')}</small></div>
      <div><label for="impactMinLoss"><span id="impactThreshold"></span> · <span id="impactLossUnit"></span></label>
        <input id="impactMinLoss" type="number" min="0" step="any" inputmode="decimal" aria-describedby="impactAmountHelp" placeholder="${T('Sin mínimo', 'Any')}">
        <small id="impactAmountHelp"></small></div>
    </div>`;
    $('note').before(bar);
    $('impactShow').onchange = () => {
      remember();
      state.impactFilters.show = $('impactShow').value;
      render();
    };
    $('impactMore').onclick = () => {
      state.impactFilters.open = !state.impactFilters.open;
      impactDisclosure();
    };
    const token = $('impactToken');
    token.oninput = token.onchange = () => {
      if (token.value === state.impactFilters.token) return;
      state.impactFilters.token = token.value;
      render();
    };
    for (const [id, key] of [
      ['impactMinTrades', 'minTrades'],
      ['impactMinLoss', 'minAmount'],
    ]) {
      const input = $(id);
      input.oninput = input.onchange = () => {
        if (!input.validity.valid) return;
        const value = input.valueAsNumber || 0;
        if (key === 'minTrades' && !Number.isSafeInteger(value)) return;
        if (state.impactFilters[key] === value) return;
        state.impactFilters[key] = value;
        render();
      };
      input.onblur = () => {
        input.value = state.impactFilters[key] || '';
      };
    }
    $('impactClear').onclick = () => {
      Object.assign(state.impactFilters, { token: '', minTrades: 0, minAmount: 0 });
      render();
      token.focus({ preventScroll: true });
    };
  }

  function impactDisclosure() {
    const f = state.impactFilters;
    $('impactMore').setAttribute('aria-expanded', String(f.open));
    $('impactAdvanced').hidden = !f.open;
    const count = Number(!!f.minTrades) + Number(!!f.minAmount);
    $('impactBadge').textContent = count || '';
    $('impactMore').classList.toggle('isSet', !!count);
  }

  function impactExtremes(item) {
    const { mode } = state.impactFilters;
    if (mode === 'both') return [item.worst, item.best];
    return [mode === 'win' ? item.best : item.worst];
  }
  const tokenLabel = (token) => (token ? token[3] || token[2] + ' CT' : '—');
  const impactTokens = (item) => impactExtremes(item).map(tokenLabel).join(' / ');

  function applyImpactFilters(days) {
    const f = state.impactFilters;
    if (f.unit !== state.unit) {
      f.minAmount = 0;
      f.unit = state.unit;
    }
    for (const b of $('impactModes').children)
      b.setAttribute('aria-pressed', String(b.dataset.impactMode === f.mode));
    $('impactShow').value = f.show;
    impactDisclosure();
    $('impactThreshold').textContent = {
      loss: T('Pérdida de al menos', 'Loss of at least'),
      win: T('Ganancia de al menos', 'Win of at least'),
      both: T('Cada cierre excluido de al menos', 'Minimum size of each excluded close'),
    }[f.mode];
    $('impactLossUnit').textContent = unitName();
    const example = state.unit === 'SOL' ? '0.1 SOL' : '5 USD';
    $('impactAmountHelp').textContent =
      f.mode === 'both'
        ? T(
            `Con ${example}, tanto la pérdida como la ganancia deben alcanzar ese importe.`,
            `With ${example}, both the loss and the win must reach that amount.`,
          )
        : T(
            `Con ${example} filtras por el importe de un solo cierre, sin signo.`,
            `Enter ${example} to filter by the size of a single close. Use a positive value.`,
          );
    if ($('impactToken').value !== f.token) $('impactToken').value = f.token;
    if (document.activeElement !== $('impactMinTrades')) $('impactMinTrades').value = f.minTrades || '';
    if (document.activeElement !== $('impactMinLoss')) $('impactMinLoss').value = f.minAmount || '';
    $('impactClear').disabled = !(f.token || f.minTrades || f.minAmount);
    const query = f.token.trim(),
      symbol = query.toLowerCase();
    const rate = state.unit === 'USD' ? BASE.rate : 1;
    const cases = f.show === 'all' ? days : days.filter((x) => x.reversal);
    const filtered = cases.filter((item) => {
      if (item.t.n < f.minTrades) return false;
      const ops = impactExtremes(item);
      if (
        query &&
        !ops.some(
          (op) => op && ((op[3] || '').toLowerCase().includes(symbol) || (op[4] || '').includes(query)),
        )
      )
        return false;
      return (
        !f.minAmount ||
        ops.every((op) => op && Math.abs(op[5]) * rate >= f.minAmount - Number.EPSILON * f.minAmount)
      );
    });

    // A missing counterfactual must not change the population of either total.
    const comparable = filtered.filter((item) => item.simulated != null);
    $('impactCount').textContent = fmt(filtered.length) + ' / ' + fmt(cases.length);
    for (const [id, read] of [
      ['impactActual', (x) => x.t.p],
      ['impactSimulated', (x) => x.simulated],
    ]) {
      const total = comparable.length ? +comparable.reduce((s, x) => s + read(x), 0).toFixed(11) : null;
      $(id).textContent = amount(total);
      $(id).className = cls(total);
    }
    return filtered;
  }

  function impactNote() {
    const { mode, show } = state.impactFilters;
    const n = impactRows.filter((x) => x.simulated !== null).length;
    const intro = T(
      'Cada fila corresponde a una estrategia en un día.',
      'Each row covers one strategy on one day.',
    );
    const rule =
      mode === 'both'
        ? T(
            'Se quitan una pérdida y una ganancia, las mayores de ese día.',
            'The simulation removes the largest loss and the largest win that day.',
          )
        : mode === 'loss'
          ? T(
              'Se quita solo el cierre de mayor pérdida.',
              'The simulation removes only the largest losing close.',
            )
          : T(
              'Se quita solo el cierre de mayor ganancia.',
              'The simulation removes only the largest winning close.',
            );
    const hint =
      show === 'all'
        ? T(
            `Los totales incluyen ${fmt(n)} casos comparables. — Falta un cierre requerido o no quedarían cierres.`,
            `Totals include ${fmt(n)} comparable cases. — A required close is missing or no closes would remain.`,
          )
        : T(
            'Solo se muestran los cambios entre pérdida y ganancia.',
            'Only switches between loss and profit are shown.',
          );
    return [intro, rule, hint].join(' ');
  }

  function impactDefs() {
    const { mode } = state.impactFilters;
    return [
      ['name', T('Estrategia', 'Strategy'), (x) => x.r.name, 360],
      ['date', T('Fecha', 'Date'), (x) => x.d, 150],
      ['fg', 'F&G', (x) => fg(x.d), 85],
      ['sol', 'SOL / USD', (x) => BASE.sol[x.d] ?? null, 130],
      ['w', T('Aciertos', 'Wins'), (x) => x.t.rate, 155],
      ['p', 'PnL ' + unitName(), (x) => x.t.p, 145],
      [
        'token',
        mode === 'both' ? T('Monedas − / +', 'Tokens − / +') : T('Moneda', 'Token'),
        (x) => (impactExtremes(x).some(Boolean) ? impactTokens(x) : null),
        mode === 'both' ? 240 : 180,
      ],
      ...(mode === 'win'
        ? []
        : [['low', T('Mayor pérdida', 'Worst loss'), (x) => x.worst?.[5] ?? null, 166]]),
      ...(mode === 'loss'
        ? []
        : [['high', T('Mayor ganancia', 'Best win'), (x) => x.best?.[5] ?? null, 172]]),
      ['wo', T('PnL simulado', 'Simulated PnL'), (x) => x.simulated, 180],
    ];
  }
  function sortImpact(list) {
    const { by, dir } = state.impactSort;
    if (by === 'date' && dir === -1) return list;
    const def = impactDefs().find(([key]) => key === by);
    return sortRows(list, def[2], dir, en ? 'en' : 'es');
  }

  function impactInfo() {
    const a = impactRows,
      { mode, show } = state.impactFilters;
    const focus = show === 'all' || mode === 'both' ? 'all' : mode;
    const periodCount = rows.reduce(
      (s, x) => s + (focus === 'loss' ? x.red : focus === 'win' ? x.green : x.active),
      0,
    );
    const periodLabel =
      focus === 'loss'
        ? T('Casos en rojo del período', 'Period losing results')
        : focus === 'win'
          ? T('Casos en verde del período', 'Period winning results')
          : T('Casos del período', 'Period results');
    const changes = a.filter((x) => x.reversal);
    const flipsLabel =
      mode === 'loss'
        ? T('Pasarían a verde', 'Would turn green')
        : mode === 'win'
          ? T('Pasarían a rojo', 'Would turn red')
          : T('Cambios de signo', 'Reversals');
    return [
      [periodCount, periodLabel, focus === 'loss' ? 'down' : focus === 'win' ? 'up' : ''],
      [
        changes.length,
        flipsLabel + T(' · visibles', ' · shown'),
        mode === 'loss' ? 'up' : mode === 'win' ? 'down' : '',
      ],
      [new Set(a.map((x) => x.d)).size, T('Fechas distintas', 'Distinct dates'), ''],
      [new Set(a.map((x) => x.r.id)).size, T('Estrategias visibles', 'Strategies shown'), ''],
    ]
      .map(([v, k, c]) => `<div class="summary"><small>${k}</small><b class="${c}">${fmt(v)}</b></div>`)
      .join('');
  }

  function impactTable() {
    if (!impactRows.length) {
      const text = !$('impactClear').disabled
        ? T(
            'Ningún caso coincide con los filtros de impacto. Pulsa Limpiar para quitarlos.',
            'No cases match these impact filters. Select Clear to remove them.',
          )
        : T(
            'No hay cambios de signo. Elige Todos los resultados para ver los demás casos.',
            'No reversals. Select All results to see the remaining cases.',
          );
      return '<div class="empty">' + text + '</div>';
    }
    const markup = (item) => {
      const { r, d, t, simulated } = item;
      const excluded = impactExtremes(item)
        .map((op) => `<td class="${cls(op?.[5])}">${amount(op?.[5])}</td>`)
        .join('');
      return `<tr><td class="base">${headBtn(r, name(r)).replace('data-row', 'data-day="' + d + '" data-row')}</td>
        <td><button data-day="${d}" data-row="${r.id}">${dateTitle(d)}</button></td>
        <td>${fgChip(d)}</td><td>${price(d)}</td><td class="tot">${wr(t)}<small>${fraction(t)}</small></td>
        <td class="tot ${tone(t.p)}">${amount(t.p)}</td>
        <td class="token" title="${esc(impactTokens(item))}">${esc(impactTokens(item))}</td>
        ${excluded}<td class="tot ${tone(simulated)}">${amount(simulated)}</td></tr>`;
    };
    return (
      '<div class="scroll impact"><table><thead><tr>' +
      sortableHead(impactDefs(), state.impactSort, 'data-impactsort') +
      '</tr></thead><tbody>' +
      impactRows.map(markup).join('') +
      '</tbody></table></div>'
    );
  }

  function impactDescription(item) {
    const excluded = impactExtremes(item);
    const text = impactModeLabel(state.impactFilters.mode);
    if (item.simulated == null)
      return (
        text +
        ' · ' +
        (excluded.some((op) => !op)
          ? T('Falta una ganancia o pérdida para simular este caso.', 'A required win or loss is missing.')
          : T(
              'No quedarían cierres para calcular el resultado.',
              'No closes would remain to calculate a result.',
            ))
      );
    const list = excluded
      .map((op) => esc(tokenLabel(op)) + ' (' + amount(op[5]) + ' · ' + esc(op[2]) + ' CT)')
      .join(' / ');
    return `<b>${text}</b> · ${list} · ${T('PnL simulado', 'Simulated PnL')} <b class="${cls(item.simulated)}">${amount(item.simulated)}</b>`;
  }
  let rankPool = [];
  let rankAwards = new Map();
  const rankKeys = ['green', 'red', 'longest', 'ending'];
  const resetRank = () => ({
    by: 'p',
    dir: -1,
    mode: 'performance',
    minActive: 0,
    minTrades: 0,
    green: null,
    red: null,
    longest: null,
    ending: null,
  });
  state.rank = resetRank();
  const rankDefs = () => [
    ['name', T('Estrategia', 'Strategy'), (x) => x.r.name],
    ['p', 'PnL ' + unitName(), (x) => x.t.p],
    ['w', T('Acierto', 'Win rate'), (x) => x.t.rate],
    ['r', T('Rend. (SOL)', 'Return (SOL)'), (x) => x.t.ret],
    ['active', T('Días activos', 'Active days'), (x) => x.active],
    ['trades', T('Cierres', 'Trades'), (x) => x.trades],
    ['avg', T('PnL medio/día', 'Avg. daily PnL'), (x) => x.avg],
    ['pf', T('Factor de beneficio', 'Profit factor'), (x) => x.pf],
    ['green', T('Días verdes', 'Green days'), (x) => x.green],
    ['red', T('Días rojos', 'Red days'), (x) => x.red],
    ['share', T('% verdes', 'Green %'), greenPct],
    ['longest', dayLabel('longest'), (x) => x.longest],
    ['ending', dayLabel('ending'), (x) => x.ending],
    ['high', T('Mejor cierre', 'Best win'), (x) => x.t.high || null],
    ['low', T('Peor cierre', 'Worst loss'), (x) => x.t.low || null],
    ['changes', rescueTitle(), (x) => x.recovered],
  ];
  const factorText = (v) => (v == null ? '—' : v === Infinity ? '∞' : v.toFixed(2));
  const performanceStats = ['name', 'p', 'w', 'r', 'active', 'trades', 'avg', 'pf', 'share'];
  const dayStats = [
    'name',
    'p',
    'active',
    'green',
    'red',
    'share',
    'longest',
    'ending',
    'high',
    'low',
    'changes',
  ];
  function rankVisible(key) {
    return (
      state.rank.mode === 'all' || (state.rank.mode === 'days' ? dayStats : performanceStats).includes(key)
    );
  }
  function greenPct(x) {
    return (100 * x.green) / x.active;
  }
  function sortRank(list) {
    const r = state.rank,
      def = rankDefs().find((f) => f[0] === r.by) || rankDefs()[1],
      fn = def[2];
    return sortRows(list, fn, r.dir, en ? 'en' : 'es', (a, b) => b.t.p - a.t.p || a.r.id - b.r.id);
  }
  function rankPass(x, k, filters = state.rank) {
    const f = filters[k];
    if (!f) return true;
    if (f.op === 'in') return f.val.includes(x[k]);
    return f.op === 'min' ? x[k] >= f.val : x[k] <= f.val;
  }
  const dayLabel = (k) =>
    ({
      green: T('Días verdes', 'Green days'),
      red: T('Días rojos', 'Red days'),
      longest: T('Racha máxima', 'Best streak'),
      ending: T('Racha al final', 'End streak'),
    })[k];
  function filterHint(k) {
    if (k === 'longest')
      return T(
        'Mayor cantidad de días seguidos en verde. Elige un valor exacto o un mínimo. Un día rojo, en cero o sin cierres corta la racha.',
        'Longest run of consecutive green days. Choose an exact length or a minimum. A loss, zero PnL or no closes breaks the run.',
      );
    if (k === 'ending')
      return (
        T('Días verdes seguidos hasta el ', 'Consecutive green days ending on ') +
        dateTitle(state.end) +
        T(
          '. Si esa fecha no fue verde, la racha es cero.',
          '. If that date was not green, the count is zero.',
        )
      );
    return T(
      'Elige una o varias cantidades de días, o aplica un límite.',
      'Pick one or more day counts, or set a threshold.',
    );
  }
  function filterDay(k, draft) {
    const candidates = rankPool.filter((x) => rankKeys.every((key) => key === k || rankPass(x, key, draft)));
    const values = [...new Set(rankPool.map((x) => x[k]))].sort((a, b) => b - a);
    const f = draft[k],
      mode = f?.op || 'in';
    const selected = new Set(f?.op === 'in' ? f.val : []);
    const checks = values
      .map(
        (v) =>
          '<label><input type="checkbox" value="' +
          v +
          '" ' +
          (selected.has(v) ? 'checked' : '') +
          '><b>' +
          v +
          '</b><small>' +
          candidates.filter((x) => x[k] === v).length +
          ' ' +
          (candidates.filter((x) => x[k] === v).length === 1 ? T('fila', 'row') : T('filas', 'rows')) +
          '</small></label>',
      )
      .join('');
    dialog(
      '<div class="kicker">' +
        (state.view === 'matrix' ? T('CUADRO', 'TABLE') : 'RANKING') +
        ' · ' +
        dlabel(state.start, state.end) +
        '</div><h2>' +
        dayTitle(k) +
        '</h2><p>' +
        filterHint(k) +
        '</p><div class="rModes"><select id="fOp" aria-label="' +
        T('Condición', 'Condition') +
        '"><option value="in">' +
        T('Valores exactos', 'Exact values') +
        '</option><option value="min">' +
        T('Como mínimo', 'At least') +
        '</option><option value="max">' +
        T('Como máximo', 'At most') +
        '</option></select><input type="number" step="1" min="0" max="' +
        period.length +
        '" id="threshold" aria-label="' +
        T('Cantidad de días', 'Day count') +
        '" value="' +
        (mode !== 'in' ? f.val : 1) +
        '"></div><div id="checkDays">' +
        checks +
        '</div><div class="rActions"><button class="plainbtn" id="backDays">' +
        T('Volver', 'Back') +
        '</button><button class="plainbtn" id="clearOne">' +
        T('Quitar filtro', 'Clear filter') +
        '</button><button class="save" id="applyDays">' +
        T('Listo', 'Done') +
        '</button></div>',
    );
    const refresh = () => {
      let exact = $('fOp').value === 'in';
      $('threshold').hidden = exact;
      $('checkDays').style.display = exact ? 'grid' : 'none';
      $('applyDays').disabled = exact && !$('checkDays').querySelector('input:checked');
    };
    $('fOp').value = mode;
    $('fOp').onchange = refresh;
    $('checkDays').onchange = refresh;
    refresh();
    function act(value) {
      draft[k] = value;
      dayPanel(draft);
    }
    $('backDays').onclick = () => dayPanel(draft);
    $('clearOne').onclick = () => act(null);
    $('applyDays').onclick = () => {
      let op = $('fOp').value;
      if (op === 'in') {
        const val = Array.from($('checkDays').querySelectorAll('input:checked'), (e) => +e.value);
        if (val.length) act({ op, val });
      } else {
        $('threshold').required = true;
        if ($('threshold').reportValidity()) act({ op, val: +$('threshold').value });
      }
    };
  }

  const rescueTitle = () => T('Rojo → Verde', 'Red → Green');
  const rescueHint = () =>
    T(
      'Días en rojo que habrían terminado en verde al quitar el peor cierre de cada día.',
      'Losing days that would turn profitable without each day’s single worst close.',
    );
  function rescueDetails(id) {
    const x = rows.find((z) => z.r.id === id);
    if (!x) return;
    const cases = tradeImpact([x], period, 'loss').filter((item) => item.reversal);
    dialog(
      `<div class="kicker">${T('SIMULACIÓN', 'WHAT IF')} · ${kName(x)}</div><h2>${rescueTitle()} · ${cases.length}</h2>
 <p>${rescueHint()} ${T('El resultado registrado no cambia. Un empate no cuenta.', 'Recorded PnL stays unchanged. A break-even result does not count.')}</p>${
   cases.length
     ? `<div class="scroll"><table class="rescue"><thead><tr><th>${T('Fecha', 'Date')}</th><th>${T('Moneda', 'Token')}</th><th>${T('PnL real', 'Actual PnL')}</th><th>${T('Peor cierre', 'Worst loss')}</th><th>${T('Sin ese cierre', 'Without loss')}</th></tr></thead><tbody>${cases.map(({ d, t, worst: token, simulated }) => `<tr><td><button class="plainbtn" data-row="${id}" data-day="${d}">${dateTitle(d)}</button></td><td class="token">${esc(token[3] || token[2] + ' CT')}</td><td class="down">${amount(t.p)}</td><td class="down">${amount(t.low)}</td><td class="good">${amount(simulated)}</td></tr>`).join('')}</tbody></table></div>
 <p>${T('Pulsa una fecha para ver los cierres.', 'Select a date to see its trades.')} · ${state.unit === 'day' ? T('USD diario', 'Daily USD') : state.unit === 'USD' ? T('USD fijo', 'Fixed USD') : 'SOL'}</p>`
     : T('<p>Sin casos en este período.</p>', '<p>No qualifying days in this period.</p>')
 }`,
      ['rescue', id],
    );
  }
  const tableKeys = { name: ['az', 'za'], p: ['loss', 'p'], w: ['wlow', 'w'], r: ['rlow', 'r'] };
  function tableHead() {
    return rankDefs()
      .slice(0, 4)
      .map(([key, title]) => {
        const dir = tableKeys[key].indexOf(state.sort);
        const on = dir >= 0;
        const arrow = on ? (dir ? 'M3 5l4 4 4-4' : 'M3 9l4-4 4 4') : 'M4 5l3-3 3 3M4 9l3 3 3-3';
        return `<th scope="col" aria-sort="${on ? (dir ? 'descending' : 'ascending') : 'none'}" class="${key === 'name' ? '' : 'headtotal'} ${key === 'r' ? 'ret' : ''} ${on ? 'sorted' : ''}"><button data-matrixsort="${key}">${title}<svg viewBox="0 0 14 14" aria-hidden="true"><path d="${arrow}"/></svg></button></th>`;
      })
      .join('');
  }
  function tableCompare(a, b) {
    if (['az', 'za'].includes(state.sort))
      return (
        (state.sort === 'az' ? 1 : -1) *
          a.r.name.localeCompare(b.r.name, en ? 'en' : 'es', { numeric: true, sensitivity: 'base' }) ||
        a.r.id - b.r.id
      );
    return stSort(b) - stSort(a) || b.t.p - a.t.p || a.r.id - b.r.id;
  }
  function tableFilters() {
    const filtered = rankKeys.some((k) => state.rank[k]);
    const viewCount = runMode()
      ? '<span class="scopeTag">' + T('Período completo', 'Full period') + '</span>'
      : pages.length > 1
        ? '<span class="scopeTag">' + visible.length + T(' en estas fechas', ' in view') + '</span>'
        : '';
    $('tableFilters').innerHTML =
      `<span class="matchTotal">${T('Estrategias', 'Strategies')} <small>${rows.length} / ${rankPool.length}</small></span>${filterControls(rankPool.length)}${viewCount}`;
    if (!rows.length && filtered) {
      $('result').innerHTML =
        '<div class="empty">' +
        T('Ninguna estrategia cumple los filtros.', 'No strategies match these filters.') +
        ' <button class="plainbtn" data-clearfilters="1">' +
        T('Limpiar filtros', 'Clear filters') +
        '</button></div>';
    } else if (rows.length && !visible.length) {
      const latest = period.findLastIndex((d) => rows.some((x) => x.ds[d].n)),
        page = pages.findIndex((days) => days.includes(period[latest]));
      $('result').innerHTML =
        `<div class="empty">${T('Sin cierres en las fechas visibles.', 'No closes on the visible dates.')} <button class="plainbtn" data-step="${page - state.page}">${T('Ir al último cierre', 'Show latest close')} · ${dm(period[latest])}</button></div>`;
    }
  }

  const dayOrder = ['longest', 'ending', 'green', 'red'];
  const ruleOp = (k) => (k === 'red' ? 'max' : 'min');
  const dayTitle = (k) =>
    ({
      longest: T('Días verdes seguidos', 'Green days in a row'),
      ending: T('En verde hasta el ', 'Green through ') + dm(state.end),
      green: T('Total de días verdes', 'Total green days'),
      red: T('Total de días rojos', 'Total red days'),
    })[k];
  const dayHelp = (k) =>
    ({
      longest: T('En cualquier momento del período.', 'At any point in the selected period.'),
      ending: T('La racha debe incluir el último día.', 'The streak must include the last day.'),
      green: T('Cuentan también los días separados.', 'Count every profitable day, even if separated.'),
      red: T('Limita los días con pérdidas.', 'Limit the number of losing days.'),
    })[k];
  function dayPhrase(k, f) {
    const n = f.val;
    if (k === 'ending' && f.op === 'min' && n > 0) {
      const span =
        n <= period.length
          ? n === 1
            ? dm(state.end)
            : runDates(period.slice(-n))
          : T('hasta el ', 'through ') + dm(state.end);
      return (
        (n === 1
          ? T('Último día en verde', 'Last day green')
          : T('Últimos ' + n + ' días en verde', 'Last ' + n + ' days green')) +
        ' · ' +
        span
      );
    }
    if (k === 'red' && f.op === 'max' && n === 0) return T('Sin días rojos', 'No red days');
    if (f.op === 'min' && k !== 'red' && n > 0) {
      const count = T(n + ' o más días verdes', n + '+ green days');
      return count + (k === 'longest' ? T(' seguidos', ' in a row') : T(' en total', ' in total'));
    }
    const how =
      f.op === 'min'
        ? T('al menos ', 'at least ') + n
        : f.op === 'max'
          ? T('como máximo ', 'at most ') + n
          : T('exactamente ', 'exactly ') + n.join(', ');
    return (
      (k === 'ending'
        ? T('Racha verde al ', 'Green streak through ') + dm(state.end)
        : k === 'longest'
          ? T('Mayor racha verde', 'Longest green streak')
          : dayTitle(k)) +
      ' · ' +
      how
    );
  }
  function filterControls(total) {
    const active = dayOrder.filter((k) => state.rank[k]);
    const funnel =
      '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M2 4h16M5 10h10M8 16h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
    const edit =
      '<button class="dayEdit" data-daypanel="1" aria-haspopup="dialog" ' +
      (!total && !active.length ? 'disabled' : '') +
      '>' +
      funnel +
      T('Filtrar por días', 'Filter by days') +
      '</button>';
    const chips = active
      .map((k) => {
        const text = dayPhrase(k, state.rank[k]);
        return (
          '<button class="chosen dayChip" data-dayremove="' +
          k +
          '" aria-label="' +
          T('Quitar ', 'Remove ') +
          text +
          '"><span class="seed ' +
          (k === 'red' ? 'down' : 'up') +
          '"></span><span>' +
          text +
          '</span><span aria-hidden="true">×</span></button>'
        );
      })
      .join('');
    const quick =
      period.length >= 3 && !active.length && total
        ? ['longest', 'ending']
            .map((k) => {
              const n = rankPool.filter((x) => x[k] >= 3).length;
              const name =
                k === 'longest'
                  ? T('3 o más días verdes seguidos', '3+ green days in a row')
                  : T('Últimos 3 días en verde', 'Last 3 days green');
              return (
                '<button class="dayShortcut" data-dayquick="' +
                k +
                '" title="' +
                (k === 'ending' ? runDates(period.slice(-3)) : dlabel(state.start, state.end)) +
                '"><span class="seed up"></span>' +
                name +
                '<span class="dayCount">' +
                n +
                T(n === 1 ? ' estrategia' : ' estrategias', n === 1 ? ' strategy' : ' strategies') +
                '</span></button>'
              );
            })
            .join('')
        : '';
    return (
      '<div class="rankFilters">' +
      edit +
      quick +
      chips +
      (active.length > 1
        ? '<button data-clearfilters="1">' + T('Quitar todos', 'Clear all') + '</button>'
        : '') +
      '</div>'
    );
  }
  function updateDays(draft) {
    const old = document.querySelector('.scroll.matrix, .rankTable'),
      pos = old?.scrollLeft || 0;
    Object.assign(state.rank, draft);
    if ($('detail').open) $('detail').close();
    render();
    const next = document.querySelector('.scroll.matrix, .rankTable');
    if (next) next.scrollLeft = pos;
  }
  function dayPanel(draft = Object.fromEntries(dayOrder.map((k) => [k, state.rank[k]]))) {
    const title = T('Filtrar por días', 'Filter by days');
    const pick = (k) => {
      const f = draft[k],
        o = ruleOp(k),
        custom = f && (f.op !== o || f.val > period.length || (k !== 'red' && f.val === 0));
      const max = Math.max(
        k === 'longest' || k === 'ending' ? Math.min(7, period.length) : 0,
        ...rankPool.map((x) => x[k]),
        !custom && f ? f.val : 0,
      );
      let choices = '<option value="">' + T('Sin límite', 'No limit') + '</option>';
      for (let v = k === 'red' ? 0 : 1; v <= max; v++) {
        const days = v + T(v === 1 ? ' día' : ' días', v === 1 ? ' day' : ' days');
        const text =
          k === 'red'
            ? v === 0
              ? T('Ninguno', 'None')
              : T('Máximo ', 'Up to ') + days
            : k === 'ending'
              ? v === 1
                ? T('Último día', 'Last day')
                : T('Últimos ', 'Last ') + days
              : T('Mínimo ', 'At least ') + days;
        choices += '<option value="' + v + '">' + text + '</option>';
      }
      if (custom) choices += '<option value="current">' + T('Personalizado', 'Custom rule') + '</option>';
      choices += '<option value="custom">' + T('Personalizar…', 'Custom…') + '</option>';
      return (
        '<label class="dayPick"><span><b><span class="seed ' +
        (k === 'red' ? 'down' : 'up') +
        '"></span>' +
        dayTitle(k) +
        '</b><small>' +
        dayHelp(k) +
        '</small></span><select id="day-' +
        k +
        '" aria-label="' +
        dayTitle(k) +
        '">' +
        choices +
        '</select></label>'
      );
    };
    dialog(
      '<section class="dayPanel"><div class="kicker">' +
        dlabel(state.start, state.end) +
        (state.end === cut ? T(' · Último día parcial', ' · Last day partial') : '') +
        '</div><h2>' +
        title +
        '</h2>' +
        dayOrder.map(pick).join('') +
        '<div id="dayPreview" aria-live="polite"></div><div class="rActions"><button class="plainbtn" id="dayReset">' +
        T('Quitar filtros de días', 'Clear day filters') +
        '</button><button class="save" id="dayApply"></button></div></section>',
      ['days', draft],
    );
    function refresh() {
      const active = dayOrder.filter((k) => draft[k]);
      const count = rankPool.filter((x) => active.every((k) => rankPass(x, k, draft))).length;
      const phrases = active.map((k) => '<div>' + dayPhrase(k, draft[k]) + '</div>').join('');
      $('dayPreview').innerHTML =
        (phrases ||
          T(
            'Verde = ganancia del día. Rojo = pérdida del día.',
            'Green means a daily profit. Red means a daily loss.',
          )) +
        (count
          ? ''
          : '<div>' +
            T('Ninguna coincide. Prueba con menos condiciones.', 'No matches. Try fewer conditions.') +
            '</div>');
      $('dayApply').textContent = T(
        'Ver ' + count + (count === 1 ? ' estrategia' : ' estrategias'),
        'Show ' + count + (count === 1 ? ' strategy' : ' strategies'),
      );
      $('dayApply').disabled = !count && active.length > 0;
      $('dayReset').disabled = !active.length;
    }
    for (const k of dayOrder) {
      const el = $('day-' + k),
        f = draft[k];
      el.value = !f
        ? ''
        : f.op === ruleOp(k) && f.val <= period.length && (k === 'red' || f.val > 0)
          ? String(f.val)
          : 'current';
      el.onchange = () => {
        if (el.value === 'custom') {
          filterDay(k, draft);
          return;
        }
        if (el.value === 'current') return;
        draft[k] = el.value === '' ? null : { op: ruleOp(k), val: Number(el.value) };
        el.querySelector('option[value="current"]')?.remove?.();
        refresh();
      };
    }
    $('dayApply').onclick = () => updateDays(draft);
    $('dayReset').onclick = () => updateDays(Object.fromEntries(dayOrder.map((k) => [k, null])));
    refresh();
  }
  function clearRankLimits() {
    state.rank.minActive = state.rank.minTrades = 0;
  }
  function setupRanking() {
    const bar = document.createElement('div');
    bar.id = 'rankBar';
    bar.hidden = true;
    const modes = [
      ['performance', T('Rendimiento', 'Performance')],
      ['days', T('Días y rachas', 'Days & streaks')],
      ['all', T('Todas las columnas', 'All columns')],
    ];
    const minimum = (id, label, hint) => `<label title="${hint}">${label}
      <input type="number" inputmode="numeric" min="0" step="1" id="${id}" placeholder="0"></label>`;
    bar.innerHTML = `<div class="rankModes" role="group" aria-label="${T('Columnas', 'Columns')}">
      ${modes.map(([key, label]) => `<button data-rankmode="${key}">${label}</button>`).join('')}
      </div><div class="rankMinimums">
      ${minimum('minActive', T('Mín. días', 'Min. days'), T('Días con al menos un cierre', 'Days with at least one close'))}
      ${minimum('minTrades', T('Mín. cierres', 'Min. trades'), T('Cierres del período', 'Closes in the period'))}
      <button class="resetMinimums" id="resetMinimums" aria-label="${T('Quitar mínimos', 'Clear minimums')}" title="${T('Quitar mínimos', 'Clear minimums')}">×</button>
      </div><button id="rankHelp">${iconUse('info')}${T('Métricas', 'Metrics')}</button>`;
    $('note').before(bar);
    for (const mode of bar.querySelectorAll('[data-rankmode]')) {
      mode.onclick = () => {
        state.rank.mode = mode.dataset.rankmode;
        if (!rankVisible(state.rank.by)) Object.assign(state.rank, { by: 'p', dir: -1 });
        render();
      };
    }
    for (const key of ['minActive', 'minTrades']) {
      const field = $(key);
      field.onchange = field.oninput = () => {
        if (!field.validity.valid || (field.value && !Number.isSafeInteger(field.valueAsNumber))) {
          if (document.activeElement !== field) field.value = state.rank[key] || '';
          return;
        }
        const value = field.valueAsNumber || 0;
        if (value === state.rank[key]) return;
        updateDays({ [key]: value });
      };
      field.onblur = () => {
        field.value = state.rank[key] || '';
      };
    }
    $('resetMinimums').onclick = () => {
      clearRankLimits();
      render();
      $('minActive').focus({ preventScroll: true });
    };
    $('rankHelp').onclick = rankHelp;
  }
  function rankHelp() {
    const items = [
      [
        T('Medallas por PnL', 'PnL medals'),
        T(
          'El oro, la plata y el bronce corresponden a los tres primeros resultados positivos de la selección. Los empates comparten medalla. La columna # sigue el orden de la tabla.',
          'Gold, silver and bronze mark the top three positive results in the selection. Ties share a medal. Row numbers follow the current sort order.',
        ),
      ],
      [
        T('Días activos y cierres', 'Active days and trades'),
        T(
          'Un día activo tiene al menos un cierre, incluso si el neto es cero. Los mínimos se aplican solo al Ranking. Compara la cantidad de días antes de interpretar un porcentaje.',
          'An active day has at least one close, even if the net result is zero. Minimums apply to Ranking only. Check the number of days before comparing percentages.',
        ),
      ],
      [
        T('PnL medio por día', 'Average daily PnL'),
        T(
          'PnL neto dividido entre días activos. Los días sin cierres quedan fuera del promedio.',
          'Net PnL divided by active days. Days without closes are excluded.',
        ),
      ],
      [
        T('Factor de beneficio', 'Profit factor'),
        T(
          'Suma de ganancias entre el valor absoluto de las pérdidas de los cierres en la moneda seleccionada. ∞ indica ganancias sin pérdidas. Una raya indica que no hay ganancias ni pérdidas.',
          'Total gains divided by the absolute value of total losses across closed trades in the selected currency. ∞ means gains with no losses. A dash means neither gains nor losses.',
        ),
      ],
      [
        T('Días y rachas', 'Days and streaks'),
        T(
          'El porcentaje verde usa los días con cierres. La racha máxima cuenta días consecutivos en verde. La racha al final llega hasta el último día seleccionado. Pulsa una racha para ver las fechas.',
          'Green % uses days with closes. Best streak counts consecutive profitable days. End streak runs through the last selected date. Select a streak to inspect its dates.',
        ),
      ],
      [rescueTitle(), rescueHint()],
    ];
    dialog(
      `<h2>Ranking · ${T('Métricas', 'Metrics')}</h2>${items.map(([title, hint]) => `<h4>${title}</h4><p>${hint}</p>`).join('')}`,
    );
  }
  function rankTools(total) {
    const r = state.rank;
    $('where').innerHTML =
      '<span>Ranking <small aria-live="polite">' +
      rows.length +
      ' / ' +
      total +
      '</small></span>' +
      filterControls(rankPool.length);
    $('rankBar')
      .querySelectorAll('[data-rankmode]')
      .forEach((btn) => {
        btn.setAttribute('aria-pressed', String(r.mode === btn.dataset.rankmode));
      });
    for (const key of ['minActive', 'minTrades']) {
      if (Number($(key).value) !== r[key]) $(key).value = r[key] || '';
    }
    $('resetMinimums').disabled = !r.minActive && !r.minTrades;
    $('note').innerHTML = '';
  }

  const metal = (place) => [null, T('Oro', 'Gold'), T('Plata', 'Silver'), T('Bronce', 'Bronze')][place];
  function medal(place) {
    return `<span class="podiumMedal" role="img" aria-label="${metal(place)} · PnL">
      <svg viewBox="0 0 64 76" aria-hidden="true">
        <path d="M15 37 6 70l12-5 7 9 9-32m15-5 9 33-12-5-7 9-9-32" fill="#2666a0"/>
        <path d="M17 44 11 65l5-2 6-19m25 0 6 21-5-2-6-19" fill="#79c6ff"/>
        <circle cx="32" cy="31" r="28" fill="var(--metalEdge)"/>
        <circle cx="32" cy="29" r="28" fill="var(--metal)"/>
        <path d="M6 29a26 26 0 0 1 49-12" stroke="#fff" stroke-opacity=".68" stroke-width="2"/>
        <circle cx="32" cy="29" r="22" fill="var(--metalLight)" stroke="var(--metalEdge)" stroke-width="1.5"/>
        <path d="M12 30a20 20 0 0 1 36-13L17 42a20 20 0 0 1-5-12" fill="#fff" opacity=".23"/>
        <path d="M32 10l1.5 3 3.5.5-2.5 2.5.6 3.4-3.1-1.6-3.1 1.6.6-3.4-2.5-2.5 3.5-.5Z" fill="var(--metalInk)"/>
        <text x="32" y="42" font-size="27" font-weight="850" text-anchor="middle" fill="var(--metalInk)">${place}</text>
      </svg></span>`;
  }
  function podium() {
    const days = Object.values(byDay).filter((d) => d.n);
    const green = days.filter((d) => d.net > 0).length,
      red = days.filter((d) => d.net < 0).length;
    const net = aggregate(rows).p,
      wins = rows.filter((x) => x.t.p > 0).length;
    const labels = T('Mayoría por día', 'Daily majority');
    const tally = [
      [green, 'up', T('verdes', 'green')],
      [red, 'down', T('rojos', 'red')],
      [days.length - green - red, 'flat', T('empates', 'tied')],
    ];
    const result = `<div class="rankTotals">
      <div><span>${T('PnL neto', 'Net PnL')} · ${unitName()}</span><b class="rankNet ${cls(net)}">${amount(net)}</b></div>
      <div><span>${T('Rentables', 'Profitable')}</span><b class="rankProfitable">${wins} / ${rows.length}</b></div>
      <small title="${labels}">${T('Mayoría', 'Majority')} ${tally.map(([n, c, l]) => `<span class="${c}">${n} ${l}</span>`).join('')}</small>
      </div>`;
    const byId = new Map(rows.map((x) => [x.r.id, x]));
    const cards = [...rankAwards]
      .slice(0, 3)
      .map(([id, place]) => {
        const x = byId.get(id);
        const details =
          x.active +
          T(x.active === 1 ? ' día' : ' días', x.active === 1 ? ' day' : ' days') +
          ' · ' +
          fmt(x.trades) +
          T(x.trades === 1 ? ' cierre' : ' cierres', x.trades === 1 ? ' trade' : ' trades');
        return `<button class="podiumCard" data-place="${place}" data-row="${id}" title="${metal(place)} · PnL · ${name(x.r)}">
        ${medal(place)}<span class="podiumInfo">
          <span class="podiumName"><span>${identifier(x.r)}</span> ${name(x.r)}</span>
          <strong><span class="up">${amount(x.t.p)}</span> <small>${unitName()}</small></strong>
          <span class="podiumSample">${details}</span>
        </span></button>`;
      })
      .join('');
    const empty = T(
      'Ninguna estrategia terminó en positivo con estos filtros.',
      'No strategy finished in profit with these filters.',
    );
    return `<div class="rankSummary">${result}<div class="podium" role="group" aria-label="${T('Mejores resultados por PnL', 'Highest positive PnL')}">${cards || `<span class="podiumEmpty">${empty}</span>`}</div></div>`;
  }
  function calLink(x, n, c) {
    const label =
      T('Abrir calendario de ', 'Open calendar for ') +
      identifier(x.r) +
      ' · ' +
      (c === 'up'
        ? T('Días verdes', 'Green days')
        : c === 'down'
          ? T('Días rojos', 'Red days')
          : T('Racha verde', 'Green streak'));
    return (
      '<button class="toCalendar ' +
      c +
      '" title="' +
      label +
      '" aria-label="' +
      label +
      ' · ' +
      n +
      '" data-calendar="' +
      x.r.id +
      '">' +
      n +
      '</button>'
    );
  }
  function streakCell(x, key) {
    const dates = key === 'longest' ? x.streak.win : x.streak.tail;
    if (!dates.length) return '<span class="flat">0</span>';
    const label = dayLabel(key) + ' · ' + dates.length + ' · ' + runDates(dates);
    const blocks = '<i></i>'.repeat(Math.min(8, dates.length));
    return (
      '<button class="toCalendar runBtn" data-calendar="' +
      x.r.id +
      '" aria-label="' +
      label +
      '" title="' +
      label +
      '"><span>' +
      dates.length +
      '<span class="segments" aria-hidden="true">' +
      blocks +
      '</span></span><small>' +
      runDates(dates) +
      '</small></button>'
    );
  }
  function sortableHead(defs, r, attr) {
    return defs
      .map(([k, title]) => {
        const on = k === r.by,
          sort = on ? (r.dir === 1 ? 'ascending' : 'descending') : 'none';
        const hint =
          k === 'changes' ? rescueHint() : k === 'w' ? T('Porcentaje de aciertos', 'Win rate') : title;
        const icon = on ? (r.dir === 1 ? 'M3 10l5-5 5 5' : 'M3 6l5 5 5-5') : 'M4 6l4-4 4 4M4 10l4 4 4-4';
        return (
          '<th scope="col" data-stat="' +
          k +
          '" ' +
          (attr === 'data-sortkey' && !rankVisible(k) ? 'hidden ' : '') +
          'aria-sort="' +
          sort +
          '" class="' +
          (on ? 'sorted' : '') +
          '"><button ' +
          attr +
          '="' +
          k +
          '" title="' +
          esc(hint) +
          '"><span>' +
          esc(title) +
          '</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="' +
          icon +
          '"/></svg></button></th>'
        );
      })
      .join('');
  }
  function ranking() {
    const head =
      `<th scope="col" data-stat="position" title="${T('Posición en este orden', 'Position in current order')}">#</th>` +
      sortableHead(rankDefs(), state.rank, 'data-sortkey');
    const stat = (key) => ' data-stat="' + key + '"' + (rankVisible(key) ? '' : ' hidden');
    const body = visible
      .map((x, i) => {
        const place = rankAwards.get(x.r.id);
        const medalLabel = place ? metal(place) + ' · PnL' : '';
        const position = place
          ? `<span class="rankMedal" data-place="${place}" title="${medalLabel}" aria-label="${medalLabel} · ${i + 1}">${i + 1}</span>`
          : i + 1;
        return `<tr>
        <td data-stat="position">${position}</td>
        <td class="base" data-stat="name">${headBtn(x.r, name(x.r))}</td>
        ${total(x, stat)}
        <td${stat('active')}>${x.active}</td>
        <td${stat('trades')}>${fmt(x.trades)}</td>
        <td${stat('avg')} class="${cls(x.avg)}">${amount(x.avg)}</td>
        <td${stat('pf')}>${factorText(x.pf)}</td>
        <td${stat('green')}>${calLink(x, x.green, 'up')}</td>
        <td${stat('red')}>${calLink(x, x.red, 'down')}</td>
        <td class="tot base" data-stat="share">${greenPct(x).toFixed(1)}%<small>${x.green}/${x.active}</small></td>
        <td${stat('longest')}>${streakCell(x, 'longest')}</td>
        <td${stat('ending')}>${streakCell(x, 'ending')}</td>
        <td${stat('high')} class="up">${x.t.high ? amount(x.t.high) : '—'}</td>
        <td${stat('low')} class="down">${x.t.low ? amount(x.t.low) : '—'}</td>
        <td${stat('changes')}><button class="revealCase ${x.recovered ? 'hasCase' : ''}" data-reveal="${x.r.id}" title="${rescueHint()}" aria-label="${identifier(x.r)} · ${rescueTitle()} · ${x.recovered}">${x.recovered}</button></td>
      </tr>`;
      })
      .join('');
    return `<div class="scroll rankTable"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  function dialog(html, route = null) {
    if (!$('detail').open) parents = [];
    const previous = modalSnapshot();
    const sameDay = previous?.route[0] === 'day' && route?.[0] === 'day' && previous.route[1] === route[1];
    if (!previous && route?.[0] === 'days' && parents.at(-1)?.route[0] === 'days') parents.pop();
    if (previous && !sameDay) parents.push(previous);
    activeDialog = route;
    $('content').innerHTML = html;
    if (!$('detail').open) $('detail').showModal();
    $('detail').scrollTop = 0;
  }
  function chips(items) {
    return (
      '<div class="chips">' +
      items
        .map(([k, v, c]) => '<div><small>' + k + '</small><b class="' + (c || '') + '">' + v + '</b></div>')
        .join('') +
      '</div>'
    );
  }
  function dayDetail(d, side = 'all') {
    const x = byDay[d];
    if (!x) return;
    const winners = x.pairs
      .filter((p) => (side === 'win' ? p.t.p > 0 : side === 'loss' ? p.t.p < 0 : true))
      .sort((a, b) => (side === 'loss' ? a.t.p - b.t.p : b.t.p - a.t.p));
    const listTabs =
      '<div class="dayTabs"><div class="switch">' +
      [
        ['all', T('Todas', 'All'), x.n],
        ['win', T('Ganadoras', 'Winners'), x.green],
        ['loss', T('Perdedoras', 'Losers'), x.red],
      ]
        .map(
          ([key, txt, count]) =>
            '<button class="' +
            (side === key ? 'on' : '') +
            '" data-daylist="' +
            d +
            '" data-side="' +
            key +
            '" aria-pressed="' +
            (side === key) +
            '">' +
            txt +
            ' · ' +
            count +
            '</button>',
        )
        .join('') +
      '</div>' +
      (x.green > 0
        ? '<button class="calAction" data-pickwinners="' +
          d +
          '">' +
          T('Seguir ganadoras', 'Track winners') +
          '</button>'
        : '') +
      '</div>';
    dialog(
      T(
        '<div class="kicker">DÍA DE CIERRE · TEXAS</div><h2>',
        '<div class="kicker">TRADE DATE · TEXAS</div><h2>',
      ) +
        dateTitle(d) +
        ' ' +
        d.slice(0, 4) +
        '</h2>' +
        marketInfo(d) +
        (d === cut
          ? '<p>' + T('Día parcial hasta las ', 'Partial day through ') + BASE.cut.slice(11, 16) + ' CT</p>'
          : '') +
        chips([
          [T('PnL neto', 'Net PnL'), x.n ? amount(x.pnl) : '—', cls(x.pnl)],
          [T('En verde', 'Profitable'), x.green, 'up'],
          [T('En rojo', 'Unprofitable'), x.red, 'down'],
          [T('Sin cambio', 'Flat'), x.n - x.red - x.green],
          [T('Cierres', 'Closes'), fmt(x.count)],
        ]) +
        (x.n
          ? listTabs +
            (winners.length
              ? '<div class="scroll dayResults"><table><thead><tr><th>' +
                T('Estrategia', 'Strategy') +
                '</th><th>PnL ' +
                unitName() +
                '</th><th>' +
                T('Aciertos', 'Wins') +
                '</th><th>' +
                T('Rend.', 'Return') +
                '</th><th>' +
                T('Sin peor', 'Excl. worst') +
                '</th><th>' +
                T('Historial', 'History') +
                '</th></tr></thead><tbody>' +
                winners
                  .map(
                    ({ r, t }) =>
                      '<tr><td>' +
                      headBtn(r, name(r)).replace('data-row', 'data-day="' + d + '" data-row') +
                      '</td><td class="' +
                      tone(t.p) +
                      '">' +
                      amount(t.p) +
                      '</td><td>' +
                      fraction(t) +
                      ' · ' +
                      wr(t) +
                      '</td><td>' +
                      pct(t) +
                      '</td><td class="' +
                      cls(t.wo) +
                      (t.p < 0 && t.wo > 0 ? ' changed' : '') +
                      '">' +
                      amount(t.wo) +
                      '</td><td><button class="calAction" data-calendar="' +
                      r.id +
                      '">' +
                      T('Calendario', 'Calendar') +
                      '</button></td></tr>',
                  )
                  .join('') +
                '</tbody></table></div>'
              : '<p>' + T('Sin resultados para este filtro.', 'No results for this filter.') + '</p>') +
            '<button class="plainbtn" data-only="' +
            d +
            '">' +
            T('Ver solo este día', 'View this day') +
            '</button>'
          : '<p>' + T('Sin cierres para esta selección.', 'No closes for this selection.') + '</p>'),
      ['day', d, side],
    );
  }
  // Strategy details use the synthetic plans and observations in the first script.
  const briefTitle = () => T('Ficha de estrategia', 'Strategy brief');
  const setupOf = (r) => (r.arch ? null : plans[r.id] || null);
  const observation = new WeakMap();
  for (const r of data) {
    const history = archiveSamples[r.id];
    if (history)
      for (const [d, items] of Object.entries(r.days))
        items.forEach((z, i) => {
          const v = history[d + ' ' + i];
          if (v) observation.set(z, v);
        });
  }
  function medianOf(list) {
    const a = list.filter(Number.isFinite).sort((a, b) => a - b),
      n = a.length;
    return n ? (a[(n - 1) >> 1] + a[n >> 1]) / 2 : null;
  }
  const solSize = (v) => (v == null ? '—' : Number(v.toFixed(4)).toString() + ' SOL');
  const usdSize = (v) => (v == null ? '—' : '$' + Math.round(v).toLocaleString('en-US'));
  const rangeCap = (s) => s.cap.map(usdSize).join('–');
  const entryRule = (s) =>
    s.dip
      ? T('Caída del ', 'Dip of ') + s.dip + T('% desde la señal', '% from signal')
      : T('Entrada directa', 'Direct entry');
  const planStage = (s) => (s.stage === 'bonding' ? 'Bonding' : T('Graduadas', 'Graduated'));
  const tpText = (s) =>
    s.tp
      .map(([g, q]) => (q === 100 ? T('Todo', 'All') : q + '%') + T(' al +', ' at +') + g + '%')
      .join(' → ');
  const hardText = (s) => (s.hard != null ? '−' + s.hard + '%' : T('Sin stop fijo', 'No fixed stop'));
  const trailText = (s) =>
    s.trail
      .map(
        ([trigger, distance]) => distance + '%' + (trigger ? T(' desde +', ' from +') + trigger + '%' : ''),
      )
      .join(' → ');
  function guardText(s) {
    return [
      s.hard ? 'SL ' + hardText(s) : '',
      s.trail.length ? 'Trail ' + trailText(s) : '',
      s.be ? T('Salida en costo tras ', 'Break-even after ') + s.be + ' min' : '',
      s.stall
        ? T('Estancamiento ', 'Stall ') +
          s.stall.minutes +
          ' min ' +
          T('desde +', 'from +') +
          s.stall.armAtGainPct +
          '%'
        : '',
      s.drain
        ? T('Presión de venta ', 'Sell pressure ') + '−' + s.drain.dropPct + '% / ' + s.drain.minutes + ' min'
        : '',
      s.dead ? 'Dead buy ≥ ' + s.dead + '% / 1 min' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function filtersOf(s) {
    return [
      T('Liquidez', 'Liquidity') + ' ≥ ' + usdSize(s.liquidity),
      T('Volumen 24 h', '24h volume') + ' ≥ ' + usdSize(s.volume),
      'Top 10 ≤ ' + s.top + '%',
      T('Umbral dev', 'Dev threshold') + ' ' + s.dev + '%',
      s.age ? T('Edad ', 'Age ') + s.age.join('–') + ' min' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  function formatDuration(n) {
    if (n == null) return '—';
    n = Math.round(n);
    return n >= 3600
      ? Math.floor(n / 3600) + ' h ' + Math.floor((n % 3600) / 60) + ' min'
      : n >= 60
        ? Math.floor(n / 60) + ' min ' + (n % 60) + ' s'
        : n + ' s';
  }
  function reasonText(v) {
    return en
      ? esc(v)
      : {
          'Took profit': 'Toma de ganancia',
          'Trailing stop': 'Stop dinámico',
          'Stop-loss': 'Stop fijo',
          Stalled: 'Estancamiento',
          'Time stop': 'Salida por tiempo',
          Draining: 'Presión de venta',
          'Step lock': 'Bloqueo gradual',
          'Dead buy': 'Dead buy',
        }[v] || esc(v);
  }
  function sample(ops) {
    const observed = ops.map((x) => observation.get(x)).filter(Boolean),
      reasons = {};
    for (const [, r] of observed) reasons[r] = (reasons[r] || 0) + 1;
    const sorted = Object.entries(reasons).sort((a, b) => b[1] - a[1]);
    const returns = ops.filter((z) => z[1] > 0).map((z) => (100 * z[0]) / z[1]);
    return {
      size: solSize(medianOf(ops.map((z) => z[1]))),
      n: ops.length,
      win: pc(medianOf(returns.filter((z) => z > 0))),
      loss: pc(medianOf(returns.filter((z) => z < 0))),
      known: observed.length,
      cap: usdSize(medianOf(observed.map((z) => z[0]))),
      duration: formatDuration(medianOf(observed.map((z) => z[2]))),
      exits: sorted
        .slice(0, 2)
        .map(([key, c]) => reasonText(key) + ' ' + c + '/' + observed.length)
        .join(' · '),
    };
  }
  const briefOps = (x) => period.flatMap((d) => x.r.days[d] || []);
  function briefing(r, ops) {
    const s = setupOf(r),
      v = sample(ops);
    const box = (title, content, cl = '') =>
      `<div class="briefBox ${cl}"><small>${title}</small><strong>${content}</strong></div>`;
    const typical = box(
      T('Compra mediana', 'Median buy') + ' · ' + fmt(v.n) + T(' cierres', ' closes'),
      v.size,
    );
    const headline = `<div class="briefHead"><b>${briefTitle()}</b><span>${s ? 'HOTBOT · ' + (demo ? T('Reglas de ejemplo', 'Rules for this demo') : T('Reglas importadas', 'Imported rules')) : T('Cierres observados', 'Observed closes')}</span></div>`;
    const buy = s
      ? box(T('Tope por compra', 'Buy limit'), solSize(s.size)) +
        typical +
        box(T('Entrada', 'Entry'), planStage(s) + ' · ' + entryRule(s)) +
        box(T('Capitalización', 'Market cap'), rangeCap(s))
      : typical +
        box(
          T('Mediana ganadora / perdedora', 'Median win / loss'),
          '<span class="up">' + v.win + '</span> / <span class="down">' + v.loss + '</span>',
        );
    const trade = s
      ? box(T('Venta programada', 'Take profit'), tpText(s), 'wide targets') +
        box(T('Protección', 'Protection'), guardText(s), 'wide') +
        box(T('Filtros clave', 'Key filters'), filtersOf(s), 'wide')
      : v.known
        ? box(T('Capitalización mediana al entrar', 'Median entry cap'), v.cap) +
          box(T('Duración mediana', 'Median hold'), v.duration) +
          box(T('Salidas más frecuentes', 'Most common exits'), v.exits, 'wide')
        : '';
    const note = s
      ? !demo
        ? T(
            'Las reglas importadas pueden diferir de las vigentes al cierre.',
            'Imported rules may differ from rules in effect at the time of a close.',
          )
        : T(
            'Reglas ficticias. La mediana usa los cierres seleccionados. Las reglas anteriores pueden variar.',
            'Synthetic rules. Median buy uses the selected closes. Earlier rules may differ.',
          )
      : T(
          'Sin configuración histórica verificada. Medianas de los cierres seleccionados.',
          'Historical rules unavailable. Medians use selected closes only.',
        );
    const revision = '';
    return `<section class="briefPanel">${headline}<div class="briefGrid">${buy}${trade}</div><div class="briefFoot">${note}${revision}</div></section>`;
  }
  function ruleAffinity(x, y) {
    const a = setupOf(x.r),
      b = setupOf(y.r);
    if (!a || !b) return null;
    if (a.stage !== b.stage) return 0;
    const eq = (k) => JSON.stringify(a[k]) === JSON.stringify(b[k]);
    return (
      5 +
      12 * eq('cap') +
      6 * eq('dip') +
      5 * eq('tp') +
      3 * eq('size') +
      3 * (eq('liquidity') && eq('volume')) +
      2 * eq('dev') +
      2 * eq('hard')
    );
  }
  function compareFacts(y, key) {
    const [x] = scene.people;
    if (!y) return '';
    const a = setupOf(x.r),
      b = setupOf(y.r),
      paired = !!(a && b);
    const vx = sample(briefOps(x)),
      vy = sample(briefOps(y));
    const fields = [];
    function addField(title, v, w, actual = false) {
      fields.push({ title, v, w, actual, same: v === w });
    }
    if (paired) {
      addField(T('Mercado', 'Market'), planStage(a), planStage(b));
      addField(T('Capitalización', 'Market cap'), rangeCap(a), rangeCap(b));
      addField(T('Tope de compra', 'Buy limit'), solSize(a.size), solSize(b.size));
      addField(T('Entrada', 'Entry'), entryRule(a), entryRule(b));
      addField(T('Venta', 'Take profit'), tpText(a), tpText(b));
      addField('Stop loss', hardText(a), hardText(b));
      if (a.trail.length || b.trail.length)
        addField('Trailing stop', trailText(a) || '—', trailText(b) || '—');
      if (a.be || b.be || a.stall || b.stall || a.dead || b.dead || a.drain || b.drain) {
        const others = (s) => guardText({ ...s, hard: null, trail: [] }) || '—';
        addField(T('Otras salidas', 'Other exits'), others(a), others(b));
      }
      addField(T('Umbral dev', 'Dev threshold'), a.dev + '%', b.dev + '%');
      addField(T('Liquidez mínima', 'Min liquidity'), usdSize(a.liquidity), usdSize(b.liquidity));
      addField(T('Volumen mín. 24 h', 'Min 24h volume'), usdSize(a.volume), usdSize(b.volume));
      addField('Top 10', '≤ ' + a.top + '%', '≤ ' + b.top + '%');
      if (a.age || b.age)
        addField(
          T('Edad obligatoria', 'Required age'),
          a.age ? a.age.join('–') + ' min' : '—',
          b.age ? b.age.join('–') + ' min' : '—',
        );
    }
    addField(T('Compra mediana', 'Median buy'), vx.size, vy.size, true);
    addField(T('Ganancia mediana', 'Median win'), vx.win, vy.win, true);
    addField(T('Pérdida mediana', 'Median loss'), vx.loss, vy.loss, true);
    if (vx.known && vy.known) {
      addField(T('Capitalización mediana', 'Median entry cap'), vx.cap, vy.cap, true);
      addField(T('Duración mediana', 'Median hold'), vx.duration, vy.duration, true);
      addField(T('Salidas principales', 'Top exits'), vx.exits, vy.exits, true);
    }
    const view = (f) =>
      `<div class="factRow ${f.same ? '' : 'different'}"><span>${f.title}</span><b>${f.v}</b><b>${f.w}</b></div>`;
    const rules = fields.filter((f) => !f.actual),
      different = rules.filter((f) => !f.same),
      same = rules.filter((f) => f.same),
      obs = fields.filter((f) => f.actual);
    const line = paired
      ? different.length
        ? different
            .slice(0, 3)
            .map((f) => f.title + (f.v.length + f.w.length < 32 ? ' · ' + f.v + ' / ' + f.w : ''))
            .join('   ·   ') + (different.length > 3 ? '  +' + (different.length - 3) : '')
        : T('Coinciden las reglas resumidas', 'All displayed rules match')
      : T('Solo datos observados', 'Observed results only') +
        ' · ' +
        obs[0].title +
        ' ' +
        vx.size +
        ' / ' +
        vy.size;
    const title = paired
      ? T('Comparar reglas', 'Compare rules')
      : T('Comparar actividad', 'Compare activity');
    return `<details class="facts"><summary><b>A / ${key} · ${title}</b><span>${line}</span></summary><div class="factBody">
 <div class="factRow factHeading"><span>${T('Estrategia', 'Strategy')}</span><b>A · ${kName(x)}</b><b>${key} · ${kName(y)}</b></div>
 ${paired ? (different.length ? '<h4>' + T('Diferencias actuales', 'Current differences') + '</h4>' + different.map(view).join('') : '') + (same.length ? '<h4>' + T('Reglas en común', 'Shared rules') + '</h4>' + same.map(view).join('') : '') : '<div class="briefFoot">' + T('Faltan reglas históricas verificadas para comparar ambas configuraciones.', 'Historical rules are unavailable for at least one strategy. Only observed results are compared.') + '</div>'}
 <h4>${T('Cierres observados', 'Observed closes')} · ${basisName(chart.basis)} · A ${vx.n} / ${key} ${vy.n}</h4>${obs.map(view).join('')}
 <div class="briefFoot">${paired && !demo ? T('Reglas importadas. ', 'Imported rules. ') : paired ? T('Reglas clave de ejemplo. Pueden variar en fechas anteriores. ', 'Key rules for this demo. Earlier rules may differ. ') : ''}${T('Las medianas se calculan sobre los cierres seleccionados.', 'Medians reflect the selected closes.')}</div></div></details>`;
  }

  function rowDetail(n, d) {
    const x = (state.view === 'charts' ? scene.people : baseRows).find((x) => x.r.id === n);
    if (!x) return;
    const r = x.r,
      v = d ? x.ds[d] : x.t,
      ops = d ? r.days[d] : period.flatMap((k) => r.days[k] || []),
      worst = ops.find((o) => o[5] === v.low && o[0] < 0);
    const list = period.filter((k) => x.ds[k].n);
    const top =
      '<div class="kicker">' +
      (r.arch ? T('HISTÓRICA', 'ARCHIVED') : T('ACTUAL', 'CURRENT')) +
      ' · ' +
      identifier(r) +
      '</div><h2>' +
      name(r) +
      '</h2>' +
      (r.sourceId ? '<code class="sourceId">' + esc(r.sourceId) + '</code>' : '') +
      '<p>' +
      (d
        ? dateTitle(d) + ' · ' + T('Cierres de la estrategia', 'Strategy closes')
        : dlabel(state.start, state.end) +
          ' · ' +
          x.green +
          T(' días verdes y ', ' green days and ') +
          x.red +
          T(' rojos · ', ' red · ') +
          x.recovered +
          T(' de rojo a verde sin el peor cierre diario', ' would turn green without the worst daily loss')) +
      '</p>' +
      chips([
        ['PnL ' + unitName(), amount(v.p), cls(v.p)],
        [T('Aciertos', 'Wins'), fraction(v)],
        [T('Efectividad', 'Win rate'), wr(v)],
        [T('Rend. (SOL)', 'Return (SOL)'), pct(v), cls(v.ret)],
      ]);
    let body = '';
    if (!d) {
      body =
        '<button class="plainbtn" data-chart="' +
        n +
        T(
          '">Comparar</button> <button class="plainbtn" data-focus="',
          '">Compare</button> <button class="plainbtn" data-focus="',
        ) +
        identifier(r) +
        T(
          '">Calendario de esta estrategia</button><h3>Resultados por día</h3><p>Selecciona la fecha para ver los cierres y su efecto en el día.</p><div class="scroll"><table><thead><tr><th>Fecha</th><th>F&amp;G</th><th>SOL / USD</th><th>PnL</th><th>Ganadas</th><th>Rend.</th><th>Sin peor</th></tr></thead><tbody>',
          '">Strategy calendar</button><h3>Daily results</h3><p>Select a date to inspect the trades.</p><div class="scroll"><table><thead><tr><th>Date</th><th>F&amp;G</th><th>SOL / USD</th><th>PnL</th><th>Wins</th><th>Return</th><th>Excl. worst</th></tr></thead><tbody>',
        ) +
        list
          .slice()
          .reverse()
          .map((k) => {
            let t = x.ds[k];
            return (
              '<tr><td><button class="plainbtn" data-day="' +
              k +
              '" data-row="' +
              n +
              '">' +
              dateTitle(k) +
              '</button></td><td>' +
              fgChip(k) +
              '</td><td>' +
              price(k) +
              '</td><td class="' +
              tone(t.p) +
              '">' +
              amount(t.p) +
              '</td><td>' +
              fraction(t) +
              ' · ' +
              wr(t) +
              '</td><td>' +
              pct(t) +
              '</td><td class="' +
              cls(t.wo) +
              (t.p < 0 && t.wo > 0 ? ' changed' : '') +
              '">' +
              amount(t.wo) +
              '</td></tr>'
            );
          })
          .join('') +
        '</tbody></table></div>';
    } else {
      let q = ops.slice().sort((a, b) => a[0] - b[0]);
      const simulation =
        state.view === 'changes' ? impactRows.find((item) => item.r.id === n && item.d === d) : null;
      let desc = simulation
        ? impactDescription(simulation)
        : worst
          ? T('El peor cierre', 'The worst loss') +
            (worst[3] ? T(' de <b>', ' on <b>') + esc(worst[3]) + '</b>' : '') +
            T(' fue de <b>', ' was <b>') +
            amount(v.low) +
            T('</b> a las ', '</b> at ') +
            worst[2] +
            T(
              '. Sin ese cierre, el día habría quedado en <b class="',
              '. Excluding it would leave <b class="',
            ) +
            cls(v.wo) +
            '">' +
            amount(v.wo) +
            '</b>.'
          : T('Ningún cierre registró pérdida.', 'No trades closed at a loss.');
      if (!simulation && worst && worst[4]) {
        let same = ops.filter((t) => t[4] === worst[4]);
        if (same.length > 1)
          desc +=
            T(' Sin las ', ' Excluding all ') +
            same.length +
            T(' ventas de esa moneda, habría quedado en ', ' sales of this token would leave ') +
            amount(v.p - score(same).p) +
            '.';
      }
      body =
        '<button class="plainbtn" data-chart="' +
        n +
        T('">Comparar</button><p class="', '">Compare</button><p class="') +
        ((simulation ? simulation.reversal && simulation.simulated > 0 : v.p < 0 && v.wo > 0)
          ? 'turns'
          : '') +
        '">' +
        desc +
        T(
          '</p><div class="scroll"><table><thead><tr><th>Hora CT</th><th>Moneda</th><th>PnL ',
          '</p><div class="scroll"><table><thead><tr><th>Time CT</th><th>Token</th><th>PnL ',
        ) +
        unitName() +
        T('</th><th>Rendimiento</th></tr></thead><tbody>', '</th><th>Return</th></tr></thead><tbody>') +
        q
          .map(
            (t) =>
              '<tr><td>' +
              t[2] +
              '</td><td>' +
              esc(t[3] || T('Sin símbolo', 'No symbol')) +
              (simulation?.simulated != null && impactExtremes(simulation).includes(t)
                ? '<small class="excludedClose">' +
                  T('Excluido en simulación', 'Excluded in simulation') +
                  '</small>'
                : '') +
              '</td><td class="' +
              tone(t[0]) +
              '">' +
              amount(t[5]) +
              '</td><td class="' +
              cls(t[0]) +
              '">' +
              (t[1] ? pc((100 * t[0]) / t[1], 2) : '—') +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table></div><button class="plainbtn" data-row="' +
        n +
        T(
          '">Ver otros días</button> <button class="plainbtn" data-compareday="',
          '">View other dates</button> <button class="plainbtn" data-compareday="',
        ) +
        d +
        T('">Comparar el día</button>', '">Compare this day</button>');
    }
    dialog(
      top +
        (d ? '' : briefing(r, ops)) +
        (state.view === 'charts' ? '<p>' + basisName(chart.basis) + '</p>' : '') +
        (d
          ? '<button class="plainbtn" data-calendar="' +
            r.id +
            '">' +
            T('Calendario de esta estrategia', 'Strategy calendar') +
            '</button> '
          : '') +
        body +
        (d
          ? '<details class="facts"><summary>' +
            T('Ficha y mercado', 'Strategy brief &amp; market') +
            '</summary>' +
            briefing(r, ops) +
            marketInfo(d) +
            '</details>'
          : ''),
      ['row', n, d],
    );
  }

  function periodTitle() {
    const a = state.start,
      b = state.end;
    return a.slice(0, 4) === b.slice(0, 4)
      ? dlabel(a, b) + ' ' + b.slice(0, 4)
      : dm(a) + ' ' + a.slice(0, 4) + ' – ' + dm(b) + ' ' + b.slice(0, 4);
  }
  function strategyMatches(r, needle) {
    if (r.sourceId && needle === r.sourceId.toLowerCase()) return true;
    if (!needle) return true;
    const key = identifier(r).toLowerCase();
    if (/^h\d+$/i.test(needle)) return key === 'h' + needle.slice(1).padStart(3, '0');
    if (/^\d+$/.test(needle)) return key === needle.padStart(2, '0') || r.sourceId === needle;
    return [r.name, r.sourceId].some((v) => v?.toLowerCase().includes(needle));
  }
  function renderSummary(show) {
    const panel = $('summaryStrip');
    panel.hidden = !show || !rows.length;
    if (panel.hidden) return;
    const t = aggregate(rows);
    const stats = [
      [T('PnL del período · ', 'Period PnL · ') + unitName(), amount(t.p), cls(t.p), 'periodPnl'],
      [T('Acierto', 'Win rate'), wr(t), ''],
      [T('Rend. (SOL)', 'Return (SOL)'), pct(t), cls(t.ret)],
      [T('Cierres', 'Closed trades'), fmt(t.n), ''],
    ];
    panel.classList.toggle('withWindow', !runMode());
    if (!runMode()) {
      const net = pages.length === 1 ? t.p : visibleTotal.pnl;
      stats.push([T('PnL visible · ', 'Visible PnL · ') + unitName(), amount(net), cls(net), 'visiblePnl']);
    }
    panel.innerHTML = stats
      .map(
        ([k, v, c, id]) =>
          `<div><small>${k}</small><strong${id ? ' id="' + id + '"' : ''} class="${c}">${v}</strong></div>`,
      )
      .join('');
  }
  function guide() {
    dialog(
      !en
        ? spanishGuide()
        : `<div class="kicker">Strategy Analysis by VTCRYPTO</div><h2>Reading your results</h2>
  <p>Closed PAPER trades only. All dates use Central time (America/Chicago). An asterisk marks the cutoff day, which may be incomplete.</p>
  <h3>Keep your history up to date</h3>
  <p>Use Import data to copy the HOTBOT MCP prompt. Ask your agent for full history the first time. Save Backup JSON after every import. On your next visit, open that backup before choosing Update from my backup. Merge the new file, check the new closes and save another backup. For a gap in older dates, request full history again and merge it.</p>
  <h3>Table</h3>
  <p>Period PnL covers all matching closes in the selected period. Visible PnL covers only the dates shown. The fixed columns, win rate, return and close count use the full period. Use these dates limits the analysis to the visible dates.</p>
  <p>3D, 5D, 7D and 10D count back from the period end. Week groups Monday through Sunday within the period. The first or last group may be shorter. Use the arrows to move between groups.</p>
  <p>A green day means more strategies gained than lost. Net PnL adds the actual amounts, so it can be negative on a majority-green day. A dash means no closes or no data.</p>
  <p>Win rate counts profitable closes. Return divides total net PnL by total cost in SOL. Daily USD uses each date’s price. Fixed USD uses one reference price. Prices are estimates. Missing prices disable unavailable conversions.</p>
  <p>Click any name for daily history and any date cell for its trades. H marks archived strategies. The small row numbers are display labels. Use the source ID for imports.</p>
  <h3>Compare</h3><p>Pick A to suggest up to three matches. You can replace, add or remove B, C and D. Shared days requires closes from everyone. Same tokens also requires the same address and close date. Full period includes non-overlapping dates.</p>
  <p>Heatmap shows daily PnL. Drawdown measures how far cumulative PnL fell below its highest daily close, starting from zero. Days without closes have no result. Select a date to inspect trades.</p>
  <h3>Calendar &amp; Ranking</h3><p>Choose a day to follow its winners. Streaks count consecutive calendar days. A flat day or a day without trades ends a streak. Table and Ranking share day filters.</p>
  <h3>Trade Impact</h3><p>Each row covers one strategy on one date. Remove its worst loss, best win or both. Ties remove just one close per extreme. Reversals exclude break-even results. In All results, a dash means a required close is missing or no trades would remain. Both totals use only comparable rows. Your original results stay unchanged.</p>
  <button id="learnImport" class="plainbtn">Import data</button>`,
      ['guide'],
    );
    $('learnImport').onclick = () => workspace.open(dialog);
  }

  function download() {
    if (!visible.length) {
      dialog(
        T(
          '<h2>Sin resultados</h2><p>Selecciona un período con cierres.</p>',
          '<h2>No results</h2><p>Select a period with closed trades.</p>',
        ),
      );
      return;
    }
    if (state.view === 'charts') {
      exportChart();
      return;
    }
    const isM = state.view === 'matrix',
      isC = state.view === 'calendar',
      unit = unitName();
    const impact = state.view === 'changes';
    const isRank = state.view === 'ranking';
    const rankColumns = isRank ? rankDefs().filter(([key]) => rankVisible(key)) : [];
    const rankNet = isRank ? aggregate(visible).p : null;
    const solo = isC && rows.length === 1;
    let cols = solo
      ? [
          [T('Fecha', 'Date'), 170],
          ['F&G', 120],
          ['PnL ' + unit, 170],
          [T('Aciertos', 'Wins'), 140],
          [T('Acierto', 'Win rate'), 130],
          [T('Rend. (SOL)', 'Return (SOL)'), 160],
          [T('Sin peor', 'Excl. worst'), 150],
        ]
      : isC
        ? [
            [T('Fecha', 'Date'), 180],
            ['F&G', 120],
            [T('En verde', 'Profitable'), 155],
            [T('En rojo', 'Unprofitable'), 155],
            [T('Con cierres', 'With closes'), 170],
            [T('% en verde', '% profitable'), 160],
            [T('Cierres', 'Closes'), 150],
          ]
        : [
            [T('Estrategia', 'Strategy'), 360],
            ['PnL ' + unit, 125],
            [T('Aciertos', 'Wins'), 100],
            [T('Acierto', 'Win rate'), 105],
            [T('Rend.', 'Return (SOL)'), 115],
          ];
    const runs = runMode(),
      matched = runs ? streakLines() : [],
      width = runs ? Math.max(...matched.map((l) => l.g.length)) : 0;
    if (runs) cols[1] = [T('PnL total ', 'Period PnL ') + unit, 162];
    if (runs)
      cols.push(
        [T('Racha', 'Streak dates'), 160],
        [runPL(), 140],
        ...Array.from({ length: width }, (_, i) => [runHeading(i), 145]),
      );
    else if (isM) cols.push(...displayed.map((d) => [dateTitle(d), 133]));
    else if (isRank) {
      const widths = {
        name: 430,
        p: 155,
        w: 135,
        r: 155,
        active: 145,
        trades: 115,
        avg: 170,
        pf: 155,
        green: 135,
        red: 135,
        share: 130,
        longest: 170,
        ending: 165,
        high: 150,
        low: 150,
        changes: 170,
      };
      cols = [
        ['#', 72],
        ...rankColumns.map(([key, title]) => {
          const arrow = state.rank.by === key ? (state.rank.dir === 1 ? ' ↑' : ' ↓') : '';
          return [title + arrow, widths[key]];
        }),
      ];
    }
    if (impact)
      cols = impactDefs().map(([key, title, , width]) => {
        const { by, dir } = state.impactSort;
        return [title + (by === key ? (dir === 1 ? ' ↑' : ' ↓') : ''), width];
      });
    if (isC) cols.push(['SOL / USD', 130]);
    const lines = runs ? matched : impact ? impactRows : isC ? period : visible;
    if (!lines.length) {
      dialog(
        T(
          '<h2>Sin casos para exportar</h2><p>Prueba con otro período.</p>',
          '<h2>No matches to export</h2><p>Try a different period.</p>',
        ),
      );
      return;
    }
    const W = cols.reduce((s, c) => s + c[1], 0) + 48,
      rh = isM || state.view === 'ranking' ? 54 : 39,
      extra = isM && !runs ? 26 : 0,
      limit = Math.floor((7400 - 230 - extra) / rh);
    function page(p) {
      const subset = lines.slice(p * limit, (p + 1) * limit),
        H = 216 + extra + subset.length * rh,
        can = document.createElement('canvas'),
        scale = Math.min(2, 12800 / (isRank ? Math.max(W, H) : H), Math.sqrt(24000000 / (H * W)));
      can.width = isRank ? Math.ceil(W * scale) : W * scale;
      can.height = isRank ? Math.ceil(H * scale) : H * scale;
      const dark = document.documentElement.classList.contains('night');
      const ctx = can.getContext('2d');
      ctx.scale(scale, scale);
      const box = (x, y, w, h, c) => {
          ctx.fillStyle = c;
          ctx.fillRect(x, y, w, h);
        },
        tx = (s, x, y, size = 16, col = '#14344a', align = 'center', max = 700, wt = 600) => {
          ctx.fillStyle = col;
          ctx.textBaseline = 'middle';
          ctx.font = wt + ' ' + size + 'px Arial, sans-serif';
          ctx.textAlign = align;
          if (isRank) {
            // Fit the font uniformly instead of squeezing wide labels horizontally.
            const width = ctx.measureText(s).width;
            if (width > max) {
              const fit = Math.max(12, Math.floor((size * max) / width));
              ctx.font = wt + ' ' + fit + 'px Arial, sans-serif';
              if (ctx.measureText(s).width > max) {
                const letters = Array.from(s);
                while (letters.length && ctx.measureText(letters.join('') + '…').width > max) letters.pop();
                s = letters.join('') + '…';
              }
            }
            ctx.fillText(s, x, y);
            return;
          }
          ctx.fillText(s, x, y, max);
        };
      box(0, 0, W, H, dark ? '#000' : 'white');
      box(0, 0, W, 100 + extra, '#101012');
      box(0, 0, W, 5, '#75c5ff');
      tx('Strategy Analysis', 25, 24, 19, '#ffffff', 'left');
      tx('by VTCRYPTO', 25, 44, 12, '#8fcdff', 'left');
      tx(
        'PAPER     •     ' +
          (isC
            ? T('CALENDARIO', 'CALENDAR')
            : runs
              ? T('RACHAS VERDES', 'GREEN STREAKS')
              : isM
                ? T('CUADRO DIARIO', 'DAILY TABLE')
                : impact
                  ? T('IMPACTO', 'TRADE IMPACT') +
                    '  ·  ' +
                    $('impactShow').selectedOptions[0].text +
                    '  ·  ' +
                    unit
                  : 'RANKING'),
        226,
        30,
        14,
        '#8fcdff',
        'left',
        W - 526,
      );
      tx(
        periodTitle() +
          '   ·   ' +
          (solo
            ? identifier(rows[0].r) + '  ' + rows[0].r.name
            : rows.length + T(' estrategias', ' strategies')),
        25,
        69,
        24,
        'white',
        'left',
        W - 365,
      );
      tx(T('Corte ', 'Updated ') + BASE.cut + ' CT', W - 25, 34, 17, '#e5f2ff', 'right');
      tx(
        isM && state.ex
          ? T('Simulación diaria sin peor cierre', 'Excluding the worst daily loss')
          : isM
            ? $('metric').selectedOptions[0].text + '  ·  ' + unit
            : impact
              ? impactModeLabel(state.impactFilters.mode)
              : isC
                ? solo
                  ? T('Racha verde máxima · ', 'Longest green streak · ') + rows[0].streak.win.length
                  : T('Mayoría por día', 'Daily majority')
                : T('PnL neto · ', 'Net PnL · ') + unit + '  ' + amount(rankNet),
        W - 25,
        69,
        18,
        'white',
        'right',
      );
      if (extra) {
        const total = aggregate(rows).p;
        const net = pages.length === 1 ? total : visibleTotal.pnl;
        tx(
          T('PnL del período', 'Period PnL') +
            ' · ' +
            unit +
            '  ' +
            amount(total) +
            '     |     ' +
            T('PnL visible', 'Visible PnL') +
            ' · ' +
            dlabel(displayed[0], displayed.at(-1)) +
            '  ' +
            amount(net) +
            '   ·   ' +
            fmt(visibleTotal.count) +
            T(' cierres', ' closes'),
          25,
          103,
          16,
          '#8fcdff',
          'left',
          W - 50,
        );
      }
      let xx = 24;
      cols.forEach(([str, w], i) => {
        box(xx, 108 + extra, w - 2, 45, i > 0 && i < 5 ? '#173952' : '#26262a');
        let day = isM && !runs && i >= 5;
        tx(str, xx + w / 2, extra + (day ? 122 : 131), 16, '#fff', 'center', w - 8);
        if (day)
          tx(
            'FG ' + (fg(displayed[i - 5]) ?? '—') + ' · ' + solLine(displayed[i - 5]),
            xx + w / 2,
            141 + extra,
            12,
            '#cbede9',
          );
        xx += w;
      });
      subset.forEach((item, i) => {
        let x = 24,
          y = 155 + extra + i * rh;
        function cell(s, index, v = 0, sub = '', left = false, award = 0) {
          let w = cols[index][1],
            bg = v > 0 ? '#d4f3e7' : v < 0 ? '#fee0da' : i % 2 ? '#f4f8fa' : '#eaf1f5',
            c = v > 0 ? '#00644c' : v < 0 ? '#9d2a22' : '#173852';
          if (dark) {
            bg = v > 0 ? '#11221b' : v < 0 ? '#291619' : i % 2 ? '#151517' : '#101012';
            c = v > 0 ? '#5ce6a9' : v < 0 ? '#ff8388' : '#efeff1';
          }
          box(x, y, w - 2, rh - 2, bg);
          if (award) {
            ctx.fillStyle = [null, '#ffda67', '#ccd6e4', '#e9a474'][award];
            ctx.beginPath();
            ctx.arc(x + w / 2, y + rh / 2, 21, 0, Math.PI * 2);
            ctx.fill();
            c = '#19212d';
          }
          tx(
            String(s),
            x + (left ? 10 : w / 2),
            y + (sub ? 16 : rh / 2),
            16,
            c,
            left ? 'left' : 'center',
            award ? 38 : w - 18,
          );
          if (sub) tx(sub, x + w / 2, y + 37, 14, dark ? '#c4c4ca' : '#3b566c', 'center', w - 8, 400);
          x += w;
        }
        if (impact) {
          const { r, t, d, simulated } = item;
          const fields = [
            [identifier(r) + '   ' + r.name],
            [dateTitle(d)],
            [fg(d) ?? '—'],
            [price(d)],
            [fraction(t) + ' · ' + wr(t)],
            [amount(t.p), t.p],
            [impactTokens(item)],
            ...impactExtremes(item).map((op) => [amount(op?.[5]), op?.[5]]),
            [amount(simulated), simulated],
          ];
          fields.forEach(([val, value], k) => cell(val, k, value, '', k === 0));
          return;
        }
        if (solo) {
          let v = rows[0].ds[item];
          [
            dateTitle(item),
            fg(item) ?? '—',
            v.n ? amount(v.p) : '—',
            fraction(v),
            wr(v),
            pct(v),
            v.n ? amount(v.wo) : '—',
            price(item),
          ].forEach((val, k) => cell(val, k, k === 2 ? v.p : k === 6 ? v.wo : 0));
          return;
        }
        if (isC) {
          let z = byDay[item];
          [
            dateTitle(item),
            fg(item) ?? '—',
            z.green,
            z.red,
            z.n,
            z.n ? num(z.rate * 100) + '%' : '—',
            z.count,
            price(item),
          ].forEach((t, k) => cell(t, k, k === 5 ? z.net : 0));
          return;
        }
        if (runs) {
          const { x: itemRow, g, net } = item,
            t = itemRow.t;
          cell(identifier(itemRow.r) + '   ' + itemRow.r.name, 0, 0, '', true);
          cell(amount(t.p), 1, t.p);
          cell(fraction(t), 2);
          cell(wr(t), 3);
          cell(pct(t), 4, t.ret);
          cell(
            runDates(g),
            5,
            0,
            g.length + T(g.length === 1 ? ' día' : ' días', g.length === 1 ? ' day' : ' days'),
          );
          cell(amount(net), 6, net);
          g.forEach((d, k) => {
            const z = itemRow.ds[d];
            cell(mainVal(z), k + 7, z.p, dateTitle(d));
          });
          return;
        }
        const t = item.t;
        if (isRank) {
          cell(p * limit + i + 1, 0, 0, '', false, rankAwards.get(item.r.id));
          const values = {
            name: [identifier(item.r) + '   ' + item.r.name, 0, '', true],
            p: [amount(t.p), t.p],
            w: [wr(t), 0, fraction(t)],
            r: [pct(t), t.ret],
            active: [fmt(item.active)],
            trades: [fmt(item.trades)],
            avg: [amount(item.avg), item.avg],
            pf: [factorText(item.pf)],
            green: [fmt(item.green), item.green],
            red: [fmt(item.red), -item.red],
            share: [greenPct(item).toFixed(1) + '%', 0, item.green + '/' + item.active],
            longest: [item.longest, item.longest, item.longest ? runDates(item.streak.win) : ''],
            ending: [item.ending, item.ending, item.ending ? runDates(item.streak.tail) : ''],
            high: [t.high ? amount(t.high) : '—', t.high],
            low: [t.low ? amount(t.low) : '—', t.low],
            changes: [fmt(item.recovered)],
          };
          rankColumns.forEach(([key], j) => {
            const [value, color, sub, left] = values[key];
            cell(value, j + 1, color, sub, left);
          });
          return;
        }
        cell(identifier(item.r) + '   ' + item.r.name, 0, 0, '', true);
        cell(amount(t.p), 1, t.p);
        cell(fraction(t), 2);
        cell(wr(t), 3);
        cell(pct(t), 4, t.ret);
        displayed.forEach((d, k) => {
          let z = item.ds[d];
          cell(z.n ? mainVal(z) : '—', k + 5, state.ex ? z.wo : z.p, z.n ? subVal(z) : '');
        });
      });
      tx(
        sourceLabel +
          '   /   ' +
          (state.unit === 'day'
            ? T('USD diario', 'Daily USD')
            : state.unit === 'SOL'
              ? T('En SOL', 'In SOL')
              : T('USD fijo a ', 'Fixed USD at ') + fmtRate()) +
          T('   /   * Día parcial   /   H = histórica', '   /   * Partial day   /   H = archived'),
        24,
        H - 35,
        15,
        dark ? '#c4c4ca' : '#38586c',
        'left',
        W - 200,
      );
      tx(
        document.querySelector('.tagline').textContent,
        24,
        H - 14,
        13,
        dark ? '#b5b7c0' : '#38586c',
        'left',
        W - 160,
        400,
      );
      tx(
        p + 1 + ' / ' + Math.ceil(lines.length / limit),
        W - 25,
        H - 30,
        14,
        dark ? '#c4c4ca' : '#35586c',
        'right',
      );
      return can;
    }
    const count = Math.ceil(lines.length / limit);
    function save(i) {
      const can = page(i);
      dialog(
        T('<div class="kicker">IMAGEN PNG · ', '<div class="kicker">PNG IMAGE · ') +
          (i + 1) +
          ' / ' +
          count +
          T(
            '</div><h2>Guardar cuadro</h2><p>Descarga la imagen o haz clic derecho sobre ella para copiarla.</p><a class="saveimage" id="pnglink">Descargar PNG</a> ',
            '</div><h2>Save table</h2><p>Download the image or right-click to copy it.</p><a class="saveimage" id="pnglink">Download PNG</a> ',
          ) +
          (i > 0
            ? T(
                '<button class="plainbtn" id="previmg">Anterior</button>',
                '<button class="plainbtn" id="previmg">Previous</button>',
              )
            : '') +
          (i + 1 < count
            ? T(
                '<button class="plainbtn" id="nextimg">Siguiente</button>',
                '<button class="plainbtn" id="nextimg">Next</button>',
              )
            : '') +
          T(
            '<img id="previewpng" alt="Vista previa del cuadro de resultados">',
            '<img id="previewpng" alt="Results preview">',
          ),
      );
      const src = can.toDataURL('image/png');
      $('previewpng').src = src;
      $('pnglink').href = src;
      $('pnglink').download =
        'Strategy_Analysis_' +
        (demo ? 'DEMO' : 'PAPER') +
        '_' +
        displayed[0] +
        '_' +
        displayed.at(-1) +
        '_' +
        (i + 1) +
        '.png';
      if (i > 0) $('previmg').onclick = () => save(i - 1);
      if (i + 1 < count) $('nextimg').onclick = () => save(i + 1);
    }
    save(0);
  }

  const initialChart = () => ({
    id: null,
    peers: [],
    mode: 'cumulative',
    at: -1,
    basis: 'days',
    auto: true,
    market: false,
  });
  const chart = initialChart();
  function selectAnchor(id) {
    Object.assign(chart, { id, peers: [], auto: true, basis: 'days', at: -1 });
  }
  let scene = null;
  const iconUse = (i) => '<svg aria-hidden="true"><use href="#' + i + '"/></svg>';
  const allMode = () => T('Todo el período', 'Full period');
  const basisName = (k) =>
    k === 'days'
      ? T('Días comunes', 'Shared days')
      : k === 'tokens'
        ? T('Mismas monedas', 'Same tokens')
        : allMode();
  const kName = (x) => identifier(x.r) + ' · ' + name(x.r);
  const stageLabel = (k) =>
    ({ bond: 'Bonding', grad: T('Graduadas', 'Graduated'), other: T('Otras', 'Other') })[k];
  function profile(x) {
    const n = x.r.name.toLowerCase(),
      id = x.r.id;
    const family = x.r.family || '';
    const stage =
      plans[id]?.stage === 'bonding' ? 'bond' : plans[id]?.stage === 'graduated' ? 'grad' : 'other';
    const terms = new Set(
      n
        .replace(/take\s*30|tp30|30%/g, 'tp30')
        .replace(/graduated|grads/g, 'grad')
        .match(/[a-z]+[0-9]*|\d+-\d+k?/g) || [],
    );
    const days = new Set(),
      pairs = new Set();
    let known = 0;
    for (const d of period)
      if (x.ds[d].n) {
        days.add(d);
        for (const z of x.r.days[d])
          if (z[4]) {
            pairs.add(d + '|' + z[4]);
            known++;
          }
      }
    return { x, id, n, stage, terms, family, days, pairs, known };
  }
  function common(a, b) {
    if (a.size > b.size) return common(b, a);
    return new Set([...a].filter((v) => b.has(v)));
  }
  function relate(a, b) {
    const days = common(a.days, b.days),
      pairs = common(a.pairs, b.pairs);
    const tokens = new Set([...pairs].map((x) => x.slice(11))).size;
    const fam = !!a.family && a.family === b.family,
      stage = a.stage !== 'other' && a.stage === b.stage;
    const ratio = (n, u, v) => n / Math.max(1, u.size + v.size - n);
    const coverage = Math.min(a.known / a.x.t.n, b.known / b.x.t.n);
    const fit = ruleAffinity(a.x, b.x);
    const score =
      (fit ?? 0) +
      65 * ratio(pairs.size, a.pairs, b.pairs) * Math.sqrt(coverage) +
      24 * Number(fam) +
      12 * ratio(days.size, a.days, b.days) +
      16 * ratio(common(a.terms, b.terms).size, a.terms, b.terms) +
      6 * Number(stage) +
      Math.min(tokens, 8);
    return {
      ...b,
      daysTogether: days,
      shared: pairs,
      tokens,
      fam,
      stageMatch: stage,
      score,
      eligible:
        days.size > 0 &&
        (fit >= 27 || fam || tokens >= 3 || (tokens >= 1 && ratio(pairs.size, a.pairs, b.pairs) >= 0.2)),
    };
  }
  const pairOrder = (a, b) =>
    Number(b.eligible) - Number(a.eligible) || b.score - a.score || b.tokens - a.tokens || a.id - b.id;
  function why(p) {
    return [
      p.fam ? esc(p.family) : p.stageMatch ? stageLabel(p.stage) : '',
      p.daysTogether.size +
        (p.daysTogether.size === 1 ? T(' día común', ' shared day') : T(' días comunes', ' shared days')),
      p.tokens
        ? p.tokens + (p.tokens === 1 ? T(' moneda', ' token') : T(' monedas', ' tokens'))
        : p.known && scene.a.known
          ? T('0 coincidencias', '0 confirmed')
          : T('Sin ID', 'No token IDs'),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  const roles = 'ABCD';
  const modeLabels = {
    cumulative: T('PnL acumulado', 'Cumulative PnL'),
    daily: T('PnL diario', 'Daily PnL'),
    heatmap: T('Mapa de calor', 'Heatmap'),
    drawdown: T('Caída', 'Drawdown'),
    win: T('Acierto', 'Win rate'),
    ret: T('Rend. (SOL)', 'Return (SOL)'),
  };
  const seriesPalette = (night) =>
    night ? ['#68bcff', '#c3a0ff', '#ffae5b', '#46dcba'] : ['#0362b0', '#7a42bf', '#b65405', '#007f6b'];
  const daysText = (n) => fmt(n) + T(n === 1 ? ' día' : ' días', n === 1 ? ' day' : ' days');
  const tokensText = (n) => fmt(n) + T(n === 1 ? ' moneda' : ' monedas', n === 1 ? ' token' : ' tokens');
  const moneyMagnitude = (v) => amount(v).replace(/^\+/, '');
  function prepareScene() {
    const pool = rows.map(profile);
    const a = pool.find((p) => p.id === chart.id) || pool[0];
    if (chart.id !== a.id) selectAnchor(a.id);
    const alternatives = pool
      .filter((p) => p !== a)
      .map((p) => relate(a, p))
      .sort(pairOrder);
    const similar = alternatives.filter((p) => p.eligible);
    let peers;
    if (chart.auto) {
      // Keep at least one date in common across all suggested strategies.
      let overlap = a.days;
      peers = [];
      for (const candidate of similar) {
        const shared = common(overlap, candidate.daysTogether);
        if (!shared.size) continue;
        peers.push(candidate);
        overlap = shared;
        if (peers.length === roles.length - 1) break;
      }
    } else {
      peers = chart.peers.map((id) => alternatives.find((p) => p.id === id)).filter(Boolean);
    }
    chart.peers = peers.map((p) => p.id);
    const group = [a, ...peers],
      full = group.map((p) => p.x);
    let basis = peers.length ? chart.basis : 'full';
    let result = compareGroup(full, period, basis);
    const fallback = !result.used.length;
    if (fallback) {
      basis = result.commonDays.size ? 'days' : 'full';
      result = compareGroup(full, period, basis);
    }
    chart.basis = basis;
    const { people, used, known } = result;
    const dates = period.slice(period.indexOf(used[0]), period.indexOf(used.at(-1)) + 1);
    const series = people.map((x) => ({
      ...compareSeries(x, dates),
      win: dates.map((d) => x.ds[d].rate),
      ret: dates.map((d) => (x.ds[d].n ? x.ds[d].ret : null)),
    }));
    const partial = known.some((n, i) => n < full[i].t.n);
    scene = { pool, a, group, alternatives, similar, ...result, dates, series, partial, fallback };
    if (!dates[chart.at]) chart.at = dates.length - 1;
  }
  function card(x, i) {
    const letter = roles[i],
      t = x.t,
      r = x.r;
    const dd = scene.series[i].maxDrawdown;
    const label = identifier(r) + ' · ' + name(r);
    const open = T('Ver cierres de ', 'Inspect trades for ') + name(r);
    return `<article class="pairCard cp${i}" data-id="${r.id}">
      <div class="pcTop">
        <button data-pick="${letter}" class="who" title="${label}" aria-label="${T('Cambiar', 'Change')} ${letter} · ${label}">
          <span class="mark">${letter}</span>
          <span><small>${identifier(r)} · ${r.arch ? T('ARCHIVADA', 'ARCHIVED') : T('ACTUAL', 'CURRENT')}</small><strong>${name(r)}</strong></span>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5"/></svg>
        </button>
        ${i ? `<button class="removeB" data-remove="${letter}" aria-label="${T('Quitar', 'Remove')} ${letter}">×</button>` : ''}
      </div>
      <button class="cmpStats" data-row="${r.id}" title="${open}">
        <span class="cmpNet"><strong class="${cls(t.p)}" data-kpi="pnl">${amount(t.p)}</strong> ${unitName()} <span>↗</span></span>
        <span class="cmpNumbers">
          <span>${T('Cierres', 'Trades')}<b data-kpi="trades">${fmt(t.n)}</b></span>
          <span>${T('Acierto', 'Win rate')}<b>${wr(t)}</b></span>
          <span>${T('Caída máx.', 'Max DD')}<b data-kpi="dd">${moneyMagnitude(dd)}</b></span>
        </span>
      </button>
      <div class="cmpMeta"><span>${daysText(x.active)}</span><span>${T('Rend.', 'Return')} ${pct(t)}</span><span><b class="up">${x.green} ↑</b> <b class="down">${x.red} ↓</b></span></div>
    </article>`;
  }
  function awards() {
    const { people, series } = scene;
    if (people.length < 2) return '';
    const metrics = [
      [
        'M5 3h14v5a7 7 0 0 1-14 0zm0 2H2v2q0 5 5 5m12-7h3v2q0 5-5 5m-5 3v5m-5 1h10',
        T('Mayor PnL', 'Highest PnL'),
        (x) => (x.t.p > 0 ? x.t.p : null),
        amount,
      ],
      [
        'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 9-9m-3-1v4h4',
        T('Mejor acierto', 'Best win rate'),
        (x) => (x.t.w ? x.t.rate : null),
        (v) => v.toFixed(1) + '%',
      ],
      [
        'M12 2 3 6v5q1 7 9 11 8-4 9-11V6ZM8 12l3 3 5-6',
        T('Menor caída', 'Lowest drawdown'),
        (_, i) => -series[i].maxDrawdown,
        (v) => moneyMagnitude(-v),
      ],
      [
        'M3 17l6-6 4 4 8-10m-6 0h6v6M4 21h16',
        T('Mejor racha', 'Best streak'),
        (x) => x.longest || null,
        daysText,
      ],
    ];
    return (
      '<div class="cmpAwards">' +
      metrics
        .map(([path, label, get, format]) => {
          const values = people.map(get),
            best = Math.max(...values.filter((v) => v != null));
          const winners = values
            .map((v, i) =>
              v === best ? `<b class="cp${i}" title="${name(people[i].r)}">${roles[i]}</b>` : '',
            )
            .join('');
          return `<div><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><span>${label}<strong>${winners} ${winners ? format(best) : '—'}</strong></span></div>`;
        })
        .join('') +
      '</div>'
    );
  }
  function coverageLine() {
    const { people, commonDays, tokens, partial, known, used } = scene;
    if (people.length === 1)
      return `<span>${daysText(used.length)} · ${T('Elige otra estrategia para comparar.', 'Choose another strategy to compare.')}</span>`;
    const shared = commonDays.size;
    const dayLabel =
      daysText(shared) + T(shared === 1 ? ' común' : ' comunes', shared === 1 ? ' in common' : ' in common');
    const tokenLabel = known.some((n) => !n)
      ? T('Sin ID de token', 'Missing token IDs')
      : tokensText(tokens) + T(tokens === 1 ? ' común' : ' comunes', ' in common');
    const warning = !shared
      ? T('Sin fechas comunes. Se muestra todo el período.', 'No shared dates. Showing the full period.')
      : chart.basis === 'tokens' && used.length < 3
        ? T('Pocas fechas con esas monedas', 'Few matching dates')
        : shared < 3
          ? T('Pocas fechas comunes', 'Limited overlap')
          : '';
    return `<span>${dayLabel}</span>${tokens ? `<button data-tokenlist="1">${tokenLabel} ↗</button>` : `<span>${tokenLabel}</span>`}
      ${partial && known.every(Boolean) ? `<span class="limited">${T('IDs parciales', 'Partial IDs')}</span>` : ''}
      ${warning ? `<span class="limited">${warning}</span>` : ''}`;
  }
  function chartView() {
    prepareScene();
    const { people, dates, similar, commonDays, tokens, alternatives } = scene;
    const add = people.length < roles.length && scene.pool.length > people.length;
    const basis =
      people.length > 1
        ? `<div class="cmpSwitch" role="group" aria-label="${T('Base de comparación', 'Comparison basis')}">${[
            'days',
            'tokens',
            'full',
          ]
            .map(
              (k) =>
                `<button data-basis="${k}" aria-pressed="${chart.basis === k}" ${(k === 'days' && !commonDays.size) || (k === 'tokens' && !tokens) ? 'disabled' : ''}>${basisName(k)}</button>`,
            )
            .join('')}</div>`
        : '';
    const next = roles[people.length];
    const note =
      !similar.length && chart.auto && alternatives.length
        ? T('Sin coincidencias claras. Elige manualmente.', 'No close matches. Pick manually.')
        : T('Hasta 4 estrategias', 'Up to 4 strategies');
    return `<div class="compareView">
      <div class="cmpScope">${basis}<div class="cmpOverlap">${coverageLine()}</div>
      <button class="findPeers" data-autopeers="1" ${!similar.length ? 'disabled' : ''} title="${T('Sugerir según A', 'Suggest matches for A')}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2zm8-2v5m-2-2h4"/></svg>${T('Buscar similares', 'Find similar')}</button></div>
      <div class="cmpGrid" data-count="${people.length + Number(add)}">
        ${people.map(card).join('')}
        ${add ? `<button class="addPeer" data-pick="${next}"><b>＋</b>${T('Añadir estrategia', 'Add strategy')} ${next}<small>${note}</small></button>` : ''}
      </div>
      <div class="cmpControls"><div class="cmpModes" role="group" aria-label="${T('Gráfica', 'Chart')}">${Object.entries(
        modeLabels,
      )
        .map(
          ([key, label]) =>
            `<button data-mode="${key}" aria-pressed="${chart.mode === key}">${label}</button>`,
        )
        .join('')}</div>
        <button data-market="1" aria-pressed="${chart.market}">SOL / USD · F&amp;G</button></div>
      <div class="cmpPlot"><canvas id="plotArea" role="img"></canvas></div>
      <div class="cmpRead"><button id="readDate"></button><div id="readValues"></div><input type="range" id="scrub" min="0" max="${dates.length - 1}" aria-label="${T('Fecha de la gráfica', 'Chart date')}"></div>
      ${awards()}
      ${people
        .slice(1)
        .map((y, i) => compareFacts(y, roles[i + 1]))
        .join('')}
      </div>`;
  }
  function openChooser(key) {
    const isB = key !== 'A';
    const adding = roles.indexOf(key) >= scene.group.length;
    const list = isB ? scene.alternatives.filter((p) => !adding || !chart.peers.includes(p.id)) : scene.pool;
    dialog(`<div class="kicker">${isB ? key + T(' · COMPARAR CON A', ' · COMPARE WITH A') + ' · ' + kName(scene.a.x) : T('ESTRATEGIA A', 'STRATEGY A')}</div><h2>${isB ? T('Selecciona la estrategia ', 'Choose strategy ') + key : T('Selecciona una estrategia', 'Choose a strategy')}</h2>
 <div class="chooseFilters"><div class="search">${iconUse('search')}<input type="search" id="seek" aria-label="${T('Buscar', 'Search')}" placeholder="${T('Nombre o número', 'Name or ID')}"></div><select id="category" aria-label="${T('Grupo', 'Group')}"><option value="all">${T('Todos los grupos', 'All groups')}</option>${[
   ...new Set(list.map((p) => p.family).filter(Boolean)),
 ]
   .sort()
   .map((g) => '<option>' + esc(g) + '</option>')
   .join('')}</select></div>
 <div class="chooseFilters">${isB ? '<select id="priority" aria-label="' + T('Ordenar sugerencias', 'Sort suggestions') + '"><option value="related">' + T('Similares', 'Similar first') + '</option><option value="tokens">' + T('Más monedas en común', 'Most shared tokens') + '</option><option value="days">' + T('Más días en común', 'Most shared days') + '</option><option value="alpha">A–Z</option></select>' : ''}<span id="found"></span></div>
 <div id="choices"></div><p>${T('Solo estrategias con cierres en las fechas y el grupo elegidos.', 'Only strategies with closes in this period and scope.')} ${period.length !== all.length ? '<button data-widen="' + key + '" class="plainbtn">' + T('Ver todo el historial', 'Search all history') + '</button>' : ''}</p>`);
    const refresh = () => {
      const term = $('seek').value.trim().toLowerCase(),
        family = $('category').value;
      const result = list.filter(
        (p) =>
          (family === 'all' || p.family === family) &&
          term
            .split(/\s+/)
            .every((w) =>
              [
                identifier(p.x.r).toLowerCase(),
                p.n,
                (p.x.r.sourceId || '').toLowerCase(),
                p.family.toLowerCase(),
              ].some((v) => v.includes(w)),
            ),
      );
      const sort = isB ? $('priority').value : '';
      if (term)
        result.sort(
          (a, b) =>
            Number(identifier(b.x.r).toLowerCase() === term) -
            Number(identifier(a.x.r).toLowerCase() === term),
        );
      if (sort === 'tokens') result.sort((a, b) => b.tokens - a.tokens || pairOrder(a, b));
      if (sort === 'days')
        result.sort((a, b) => b.daysTogether.size - a.daysTogether.size || pairOrder(a, b));
      if (sort === 'alpha') result.sort((a, b) => a.n.localeCompare(b.n));
      $('found').textContent = result.length + ' / ' + list.length;
      $('choices').innerHTML =
        result
          .map(
            (p) =>
              `<button data-selectrole="${key}" data-selectid="${p.id}"><span>${identifier(p.x.r)}</span><span><b>${name(p.x.r)}</b><small>${isB ? why(p) : [esc(p.family), p.x.r.arch ? T('Archivada', 'Archived') : T('Actual', 'Current'), p.days.size + (p.days.size === 1 ? T(' día', ' day') : T(' días', ' days'))].filter(Boolean).join(' · ')}</small></span>${isB && chart.peers.includes(p.id) ? '<em>' + roles[chart.peers.indexOf(p.id) + 1] + '</em>' : isB && p.eligible ? '<em>' + T('Similar', 'Similar') + '</em>' : ''}<span>›</span></button>`,
          )
          .join('') || '<p>' + T('Sin resultados.', 'No results.') + '</p>';
      $('choices').scrollTop = 0;
    };
    $('seek').oninput = $('category').onchange = refresh;
    if (isB) $('priority').onchange = refresh;
    refresh();
    $('seek').focus();
  }
  function explainMatch() {
    const { group, known, commonDays, tokens } = scene;
    const rows = group
      .map(
        (p, i) =>
          `<p><b>${roles[i]} · ${kName(p.x)}</b><br>${i ? why(p) + ' · ' : ''}${T('Cierres con dirección', 'Closes with addresses')} ${known[i]}/${p.x.t.n}</p>`,
      )
      .join('');
    dialog(`<div class="kicker">${T('Comparar', 'Compare')} · PAPER</div><h2>${T('Cómo se eligen', 'How matching works')}</h2>
      <p>${T(
        'Elige A para buscar hasta tres estrategias con cierres en fechas comunes. Se valoran los mismos contratos en la misma fecha, los días activos, el nombre y, si existen, los grupos importados y las reglas actuales verificadas. El nombre por sí solo no confirma una coincidencia. El PnL no determina la selección.',
        'Choose A to find up to three strategies with shared close dates. Matches consider token addresses on the same date, active days, names and any supplied group or verified current rules. A name alone cannot confirm a match. PnL does not affect selection.',
      )}</p>
      <h4>${T('Coincidencias con A', 'Overlap with A')}</h4>${rows}
      ${group.length > 1 ? `<h4>${T('Todo el grupo', 'Whole group')} · ${daysText(commonDays.size)} · ${tokensText(tokens)}</h4>` : ''}
      <p><b>${basisName('days')}</b> · ${T('Incluye los cierres en fechas en que todas tuvieron actividad.', 'All closes on dates when every strategy had a close.')}</p>
      <p><b>${basisName('tokens')}</b> · ${T('Misma dirección completa y fecha de cierre en hora central (Chicago). Se incluyen las ventas parciales. Un símbolo no identifica una moneda.', 'Same full token address and Central close date (Chicago) across the group. Includes partial closes. Tickers alone do not identify a token.')}</p>
      <p><b>${allMode()}</b> · ${T('Cada estrategia conserva todos sus cierres del período, aunque no coincidan las fechas.', 'Each strategy includes all its closes, even on different dates.')}</p>
      <p>${T('Los premios comparan la muestra visible. La caída máxima usa los cierres diarios acumulados desde un saldo inicial de cero. La racha exige días naturales consecutivos. Un día sin datos no cuenta como un resultado de cero.', 'Awards compare the displayed sample. Maximum drawdown uses cumulative PnL at daily closes starting at zero. Streaks require consecutive calendar days. Missing activity never counts as a zero result.')}</p>`);
  }
  function chooseAction(q) {
    if (q.tokenlist) {
      matchedTable();
      return true;
    }
    if (q.pick) {
      openChooser(q.pick);
      return true;
    }
    if (q.explain) {
      explainMatch();
      return true;
    }
    if (q.widen) {
      remember(false);
      $('detail').close();
      setPeriod('all');
      openChooser(q.widen);
      return true;
    }
    if (q.market) {
      chart.market = !chart.market;
      document.querySelector('[data-market]').setAttribute('aria-pressed', String(chart.market));
      drawPlot($('plotArea'));
      return true;
    }
    if (!(q.remove || q.autopeers || q.selectid || q.basis)) return false;
    remember(false);
    if (q.selectid) $('detail').close();
    if (q.basis) chart.basis = q.basis;
    else if (q.autopeers || q.selectrole === 'A') selectAnchor(q.autopeers ? chart.id : Number(q.selectid));
    else {
      const ids = chart.peers.slice();
      const i = roles.indexOf(q.remove || q.selectrole) - 1;
      if (q.remove) ids.splice(i, 1);
      else {
        const id = Number(q.selectid),
          old = ids.indexOf(id);
        if (old >= 0) ids[old] = ids[i];
        ids[i] = id;
        if (!chart.peers.length) chart.basis = 'days';
      }
      chart.peers = ids;
      chart.auto = false;
    }
    chart.at = -1;
    render();
    return true;
  }

  function matchedTable() {
    const { group, commonPairs, tokens } = scene;
    if (!tokens || group.length < 2) return;
    const maps = group.map((p) => {
      const map = new Map();
      for (const d of p.days)
        for (const op of p.x.r.days[d]) {
          const key = d + '|' + op[4];
          if (!commonPairs.has(key)) continue;
          if (!map.has(key)) map.set(key, []);
          map.get(key).push(op);
        }
      return map;
    });
    const delta = group.length === 2;
    const body = [...commonPairs]
      .sort()
      .reverse()
      .map((key) => {
        const day = key.slice(0, 10),
          addr = key.slice(11);
        const coin = maps.map((m) => m.get(key)[0][3]).find(Boolean) || '—';
        const values = maps.map((m) => score(m.get(key)));
        const diff = values[0].p - values[1].p;
        return `<tr><td>${dm(day)}</td><td title="${esc(addr)}"><strong>${esc(coin)}</strong><small>${esc(addr.slice(0, 5))}…${esc(addr.slice(-5))}</small></td>${values.map((v) => `<td class="${cls(v.p)}">${amount(v.p)}<small>${pct(v)} · ${v.n}</small></td>`).join('')}${delta ? `<td class="${cls(diff)}">${amount(diff)}</td>` : ''}</tr>`;
      })
      .join('');
    dialog(`<div class="kicker">${basisName('tokens')} · ${unitName()}</div><h2>${tokensText(tokens)}</h2>
      <p>${group.map((p, i) => roles[i] + ' · ' + kName(p.x)).join('<br>')}</p>
      <p>${T('Una fila por dirección y fecha de cierre. Debajo del PnL se muestran el rendimiento en SOL y el número de cierres.', 'One row per address and close date. Return in SOL and the number of closes appear below PnL.')}</p>
      <div class="scroll"><table class="tokenMatch"><thead><tr><th>${T('Día', 'Date')}</th><th>${T('Moneda', 'Token')}</th>${group.map((p, i) => `<th>${roles[i]} · PnL</th>`).join('')}${delta ? '<th>A − B</th>' : ''}</tr></thead><tbody>${body}</tbody></table></div>`);
  }

  function drawPlot(canvas, exporting = false) {
    if (!canvas || !scene?.people.length) return;
    const { people, dates, series } = scene;
    const night = document.documentElement.classList.contains('night'),
      colors = seriesPalette(night),
      ink = night ? '#ebf1fa' : '#18324a',
      paper = night ? '#0d1014' : '#fff',
      muted = night ? '#a3b2c5' : '#526779',
      grid = night ? '#24303c' : '#dbe4ee',
      guide = night ? '#63809b' : '#91a6b8';
    const W = exporting ? 1320 : Math.max(255, Math.round(canvas.parentNode.clientWidth)),
      small = W < 620,
      top = exporting ? 146 : 0,
      heat = chart.mode === 'heatmap',
      bars = ['daily', 'ret'].includes(chart.mode),
      percentage = ['win', 'ret'].includes(chart.mode),
      fixed = state.unit === 'USD' && !percentage,
      unit = percentage ? '%' : unitName(),
      L = heat ? (small ? 36 : 53) : small ? 55 : 76,
      R = W - (small ? 14 : 28),
      n = dates.length,
      dx = (R - L) / n,
      cx = (i) => L + (i + 0.5) * dx,
      at = Math.min(n - 1, Math.max(0, chart.at)),
      current = dates[at],
      y0 = top + 40,
      mainHeight = heat
        ? Math.max(110, people.length * (exporting ? 68 : 48))
        : exporting
          ? 295
          : small
            ? 202
            : 222,
      bottom = y0 + mainHeight,
      foot = bottom + (chart.market ? 172 : 0),
      H = foot + (exporting ? 70 : 37),
      scale = exporting ? 2 : Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * scale) || canvas.height !== Math.round(H * scale)) {
      canvas.width = Math.round(W * scale);
      canvas.height = Math.round(H * scale);
    }
    const c = canvas.getContext('2d');
    c.setTransform(scale, 0, 0, scale, 0, 0);
    function rect(x, y, w, h, col, r = 0) {
      c.fillStyle = col;
      if (!r) c.fillRect(x, y, w, h);
      else {
        c.beginPath();
        c.roundRect(x, y, w, h, r);
        c.fill();
      }
    }
    function text(value, x, y, col = muted, size = 12, weight = 500, align = 'left', width = W) {
      c.font = weight + ' ' + size + 'px system-ui, sans-serif';
      c.textBaseline = 'middle';
      c.textAlign = align;
      c.fillStyle = col;
      c.fillText(String(value), x, y, Math.max(1, width));
    }
    function line(x, y, x2, y2, col, width = 1) {
      c.beginPath();
      c.strokeStyle = col;
      c.lineWidth = width;
      c.moveTo(x, y);
      c.lineTo(x2, y2);
      c.stroke();
    }
    function dot(x, y, r, col) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fillStyle = col;
      c.fill();
    }
    const values = series.map((s) =>
      s[heat ? 'daily' : chart.mode].map((v) => (v == null ? null : fixed ? v * BASE.rate : v)),
    );
    const format = (v) =>
      v == null ? '—' : percentage ? v.toFixed(1) + '%' : fixed ? mny(v, 'day') : amount(v);
    const title = modeLabels[chart.mode] + ' · ' + unit;
    rect(0, 0, W, H, paper);
    if (exporting) {
      rect(0, 0, W, 4, colors[0]);
      text('Strategy Analysis by VTCRYPTO', 24, 29, ink, 21, 760);
      text(
        sourceLabel +
          '  ·  ' +
          T('Comparar', 'Compare') +
          '  /  ' +
          basisName(chart.basis) +
          '  /  ' +
          dlabel(state.start, state.end),
        W - 24,
        28,
        muted,
        15,
        570,
        'right',
        W - 440,
      );
      const w = (W - 42) / people.length;
      people.forEach((x, i) => {
        const x0 = 21 + i * w;
        rect(x0, 55, w - 8, 80, colors[i] + '12', 9);
        text(
          roles[i] + '   ' + identifier(x.r) + ' · ' + x.r.name,
          x0 + 13,
          73,
          colors[i],
          15,
          680,
          'left',
          w - 30,
        );
        text(
          amount(x.t.p) +
            ' ' +
            unitName() +
            '   /   ' +
            wr(x.t) +
            '   /   ' +
            fmt(x.t.n) +
            T(' cierres', ' trades'),
          x0 + 13,
          98,
          ink,
          14,
          620,
          'left',
          w - 30,
        );
        text(
          daysText(x.active) +
            '   /   ' +
            T('Caída máx. ', 'Max DD ') +
            moneyMagnitude(series[i].maxDrawdown),
          x0 + 13,
          120,
          muted,
          13,
          540,
          'left',
          w - 30,
        );
      });
      text(document.querySelector('.tagline').textContent, 24, H - 17, muted, 13, 450, 'left', W - 570);
      text(
        (state.unit === 'day'
          ? T('USD diario', 'Daily USD')
          : fixed || state.unit === 'USD'
            ? T('USD fijo', 'Fixed USD')
            : 'SOL') +
          '  ·  ' +
          T('Corte ', 'Cutoff ') +
          BASE.cut +
          ' CT  ·  * ' +
          T('Día parcial', 'Partial day'),
        W - 24,
        H - 17,
        muted,
        13,
        500,
        'right',
        540,
      );
    }
    text(title, small ? 5 : 14, top + 18, ink, small ? 12 : 15, 690, 'left', W * 0.55);
    const heatHint = T('Pérdida  /  Ganancia  /  — Sin cierres', 'Loss  /  Profit  /  — No closes');
    text(
      heat && !small ? heatHint : dateTitle(current),
      R,
      top + 18,
      muted,
      small ? 11 : 13,
      570,
      'right',
      W * 0.4,
    );
    // One common scale for all strategies in each plot. Missing days stay blank.
    const range = (seq) => {
      let low = Infinity,
        high = -Infinity;
      for (const s of seq)
        for (const v of s)
          if (v != null) {
            low = Math.min(low, v);
            high = Math.max(high, v);
          }
      return low === Infinity ? null : [low, high];
    };
    function axis(v) {
      if (Math.abs(v) < 1e-12) return '0';
      if (Math.abs(v) >= 10000) return +(v / 1000).toFixed(1) + 'k';
      return String(+v.toPrecision(4));
    }
    function panel(seq, from, h, palette, kind, bar = false) {
      const limits = range(seq);
      if (!limits) {
        text(T('Sin datos', 'No data'), (L + R) / 2, from + h / 2, muted, 13, 500, 'center');
        return;
      }
      let [lo, hi] = limits;
      const denom = kind === 'win' || kind === 'fng',
        context = kind === 'fng' || kind === 'price';
      if (denom) {
        lo = 0;
        hi = 100;
      } else if (kind === 'price') {
        const margin = Math.max(0.25, (hi - lo) * 0.17);
        hi += margin;
        lo -= margin;
      } else {
        hi = Math.max(hi, 0);
        lo = Math.min(lo, 0);
        const delta = hi - lo;
        if (delta === 0) {
          if (kind === 'drawdown') lo = -1;
          else hi = 1;
        }
        if (lo < 0) lo -= 0.09 * delta;
        if (hi > 0) hi += 0.09 * delta;
      }
      const sy = (v) => from + ((hi - v) * h) / (hi - lo);
      const ticks = context ? 2 : 4;
      for (let j = 0; j <= ticks; j++) {
        const v = lo + ((hi - lo) * j) / ticks,
          y = sy(v);
        line(L, y, R, y, grid);
        if (j === ticks || j === 0 || Math.abs(sy(0) - y) > 14)
          text(axis(v), L - 9, y, muted, small ? 10 : 11, 520, 'right', L - 13);
      }
      if (lo <= 0 && hi >= 0) {
        line(L, sy(0), R, sy(0), guide, 1.2);
        if (lo < 0 && hi > 0 && Math.min(sy(0) - from, from + h - sy(0)) > 12)
          text('0', L - 9, sy(0), muted, 11, 600, 'right');
      }
      if (!exporting) {
        rect(cx(at) - dx / 2, from, dx, h, night ? '#c5dfff09' : '#4168880a');
        c.setLineDash([3, 4]);
        line(cx(at), from, cx(at), from + h, guide);
        c.setLineDash([]);
      }
      seq.forEach((s, k) => {
        const width = Math.min(43, (dx * 0.82) / seq.length),
          bw = Math.max(0.3, width * 0.88),
          color = palette[k];
        let prev = null;
        s.forEach((v, i) => {
          if (v == null) {
            prev = null;
            return;
          }
          const x = cx(i),
            y = sy(v);
          if (bar) {
            const mid = x + (k - (seq.length - 1) / 2) * width;
            const bh = Math.max(1.3, Math.abs(y - sy(0)));
            rect(mid - bw / 2, Math.min(y, sy(0)), bw, bh, color, Math.min(4, bw / 4, bh / 3));
          } else {
            if (prev) line(prev.x, prev.y, x, y, color, context ? 1.6 : 2.5);
            if (!prev || s[i + 1] == null || (!context && dx > 32)) dot(x, y, context ? 2 : 3, color);
            if (i === at && !exporting) {
              dot(x, y, 5.7, paper);
              dot(x, y, 4, color);
            }
            prev = { x, y };
          }
        });
      });
    }
    if (heat) {
      const [lo, hi] = range(values) || [0, 0],
        bound = Math.max(Math.abs(lo), Math.abs(hi), 1e-12);
      const h = mainHeight / people.length,
        gap = Math.min(4, dx * 0.1);
      values.forEach((s, k) => {
        const y = y0 + k * h;
        text(roles[k], L / 2, y + h / 2, colors[k], 16, 800, 'center');
        s.forEach((v, i) => {
          const x = L + dx * i,
            tone =
              v === null
                ? grid
                : v > 0
                  ? night
                    ? '#117253'
                    : '#97e4c8'
                  : v < 0
                    ? night
                      ? '#a33352'
                      : '#ffacb5'
                    : guide;
          rect(x + gap / 2, y + 2, dx - gap, h - 4, paper);
          c.globalAlpha = v === null ? 0.4 : v === 0 ? 0.25 : 0.27 + 0.73 * Math.sqrt(Math.abs(v) / bound);
          rect(x + gap / 2, y + 2, dx - gap, h - 4, tone, Math.min(6, dx / 6));
          c.globalAlpha = 1;
          if (dx > 54)
            text(
              format(v),
              cx(i),
              y + h / 2,
              v == null ? muted : ink,
              dx > 75 ? 13 : 11,
              620,
              'center',
              dx - 6,
            );
          else if (dx > 16)
            text(
              v === null ? '·' : v > 0 ? '+' : v < 0 ? '−' : '0',
              cx(i),
              y + h / 2,
              ink,
              11,
              600,
              'center',
            );
          if (!exporting && i === at) {
            c.strokeStyle = colors[k];
            c.lineWidth = 1.8;
            c.strokeRect(x + gap / 2, y + 2, dx - gap, h - 4);
          }
        });
      });
    } else panel(values, y0, mainHeight, colors, chart.mode, bars);
    if (chart.market) {
      const sol = dates.map((d) => BASE.sol[d] ?? null),
        fng = dates.map((d) => fg(d) ?? null);
      [
        [sol, 'SOL / USD', 'price', colors[0], price(current)],
        [fng, 'Fear & Greed', 'fng', colors[2], fg(current) == null ? '—' : fg(current) + ' / 100'],
      ].forEach(([s, label, kind, col, value], k) => {
        const y = bottom + 86 * k;
        text(label, 12, y + 21, ink, 12, 630);
        text(value, R, y + 21, col, 12, 620, 'right');
        panel([s], y + 36, 50, [col], kind);
      });
    }
    const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((R - L) / 71))));
    for (let i = 0; i < n; i += every)
      text(
        dm(dates[i]) + (dates[i] === cut ? '*' : ''),
        Math.max(L + 9, Math.min(R - 16, cx(i))),
        foot + 19,
        muted,
        small ? 10 : 12,
        520,
        'center',
        68,
      );
    if (exporting) return;
    canvas.setAttribute('aria-label', title + ' · ' + dateTitle(current));
    $('scrub').value = at;
    $('scrub').setAttribute('aria-valuetext', dateTitle(current));
    $('readDate').textContent = dateTitle(current) + ' ↗';
    $('readValues').innerHTML = people
      .map((x, i) => `<span class="cp${i}"><b>${roles[i]}</b> ${format(values[i][at])}</span>`)
      .join('');
    function move(event) {
      const box = canvas.getBoundingClientRect();
      const next = Math.max(
        0,
        Math.min(n - 1, Math.floor((((event.clientX - box.left) * W) / box.width - L) / dx)),
      );
      if (next !== chart.at) {
        chart.at = next;
        drawPlot(canvas);
      }
    }
    canvas.onpointermove = (e) => {
      if (e.pointerType === 'mouse') move(e);
    };
    canvas.onclick = (e) => {
      move(e);
      showPlotDate();
    };
  }
  function showPlotDate() {
    const d = scene.dates[chart.at] || scene.dates.at(-1),
      selected = scene.people.filter((x) => x.ds[d].n);
    if (selected.length === 1) rowDetail(selected[0].r.id, d);
    else
      dialog(
        '<h2>' +
          dateTitle(d) +
          '</h2>' +
          marketInfo(d) +
          '<p>' +
          basisName(chart.basis) +
          '</p>' +
          (selected.length
            ? selected
                .map(
                  (x, i) =>
                    '<p><button class="plainbtn" data-row="' +
                    x.r.id +
                    '" data-day="' +
                    d +
                    '">' +
                    roles[scene.people.indexOf(x)] +
                    ' · ' +
                    kName(x) +
                    '</button> <b class="' +
                    cls(x.ds[d].p) +
                    '">' +
                    amount(x.ds[d].p) +
                    '</b> · ' +
                    wr(x.ds[d]) +
                    ' · ' +
                    fraction(x.ds[d]) +
                    '</p>',
                )
                .join('')
            : '<p>' + T('Sin cierres en esta selección', 'No closes in this selection') + '</p>'),
        ['plot'],
      );
  }
  function attachPlot() {
    const c = $('plotArea');
    if (!c) return;

    $('scrub').oninput = (e) => {
      chart.at = +e.target.value;
      drawPlot(c);
    };
    $('readDate').onclick = showPlotDate;

    drawPlot(c);
  }
  function exportChart() {
    const c = document.createElement('canvas');
    drawPlot(c, true);
    dialog(
      '<h2>' +
        T('Comparar', 'Compare') +
        '</h2><a class="saveimage" id="pnglink">' +
        T('Descargar PNG', 'Download PNG') +
        '</a><img id="previewpng" alt="Strategy Analysis by VTCRYPTO">',
    );
    $('previewpng').src = $('pnglink').href = c.toDataURL();
    $('pnglink').download =
      'Strategy_Analysis_' +
      (demo ? 'DEMO' : 'PAPER') +
      '_Compare_' +
      chart.mode +
      '_' +
      period[0] +
      '_' +
      period.at(-1) +
      '.png';
  }

  setup();
}
StrategyWorkspace.start(startDashboard);
