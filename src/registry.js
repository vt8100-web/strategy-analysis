'use strict';
// Coverage refers to the complete snapshot, independently of performance filters.
function createRegistry(data, { dialog, show, identifier, fmt, esc, T }) {
  const captions = {
    covered: T('Con cierres', 'With closes'),
    missing: T('Operadas sin cierres recuperados', 'Traded · missing closes'),
    never: T('Nunca operaron', 'Never traded'),
    unknown: T('Actividad desconocida', 'Unknown activity'),
  };
  const counts = { covered: 0, missing: 0, never: 0, unknown: 0 };
  const records = data.map((row) => {
    const n = Object.values(row.days).reduce((sum, a) => sum + a.length, 0);
    const category = n
      ? 'covered'
      : row.activity === 'traded'
        ? 'missing'
        : row.activity === 'never'
          ? 'never'
          : 'unknown';
    counts[category]++;
    return { row, n, category, id: row.sourceId || 'demo-' + row.id };
  });
  const current = records.filter((x) => !x.row.arch).length;
  const $ = (id) => document.getElementById(id);
  const groups = Object.keys(captions).filter((k) => k !== 'unknown' || counts.unknown);
  const summary = groups
    .map(
      (k) =>
        `<button class="coverageStat ${k}" data-category="${k}"><b>${fmt(counts[k])}</b> ${captions[k]}</button>`,
    )
    .join('');
  const bar = document.createElement('section');
  bar.className = 'coverage';
  bar.setAttribute('aria-label', T('Registro completo', 'Full strategy registry'));
  bar.innerHTML = `<button class="registryBtn" data-category="all">${T('Registro de estrategias', 'Strategy registry')} <b>${fmt(records.length)}</b> ↗</button>${summary}`;
  $('panel').before(bar);
  bar.onclick = (e) => {
    const group = e.target.closest('button')?.dataset.category;
    if (group) open(group);
  };
  function open(category, saved = {}) {
    let page = saved.page || 0;
    const snapshot = () => [
      'registry',
      category,
      {
        page,
        search: $('regSearch').value,
        scope: $('regScope').value,
      },
    ];
    dialog(
      `<div class="kicker">${T('Registro completo', 'Full snapshot')} · ${fmt(current)}${T(' actuales ·', ' current ·')} ${fmt(records.length - current)}${T(' archivadas', ' archived')}</div>
      <h2>${T('Registro de estrategias', 'Strategy registry')}</h2><p>${T('Solo participan en el rendimiento las estrategias con cierres en el período. Si faltan cierres no se calcula el PnL ni el rendimiento.', 'Only strategies with recorded closes in the selected period contribute to performance. Missing history has no PnL or return.')}</p>
      <div class="coverage registryTabs"><button class="coverageStat" data-category="all">${T('Todas ', 'All ')}${fmt(records.length)}</button>${summary}</div>
      <div class="registrySearch"><input type="search" id="regSearch" aria-label="${T('Buscar por nombre o ID', 'Find by name or ID')}" placeholder="${T('Buscar por nombre o ID', 'Find by name or ID')}"><select id="regScope" aria-label="${T('Estado en el registro', 'Registry status')}"><option value="all">${T('Todos los estados', 'All statuses')}</option><option value="current">${T('Actuales', 'Current')}</option><option value="archived">${T('Archivadas', 'Archived')}</option></select></div>
      <div class="regPager"><span id="regCount"></span><button id="regPrev">${T('Anterior', 'Previous')}</button><button id="regNext">${T('Siguiente', 'Next')}</button></div>
      <div id="regList" class="regList"></div>`,
      snapshot,
    );
    $('regSearch').value = saved.search || '';
    $('regScope').value = saved.scope || 'all';
    const perPage = 40;
    const tabs = document.querySelector('.registryTabs');
    const refresh = () => {
      const term = $('regSearch').value.trim().toLowerCase(),
        scope = $('regScope').value;
      const matching = records.filter(
        (x) =>
          (category === 'all' || category === x.category) &&
          (scope === 'all' || x.row.arch === (scope === 'archived')) &&
          [x.id, x.row.name, identifier(x.row)].some((a) => a.toLowerCase().includes(term)),
      );
      tabs
        .querySelectorAll('button')
        .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.category === category)));
      const start = page * perPage;
      $('regCount').textContent = matching.length
        ? `${fmt(start + 1)}–${fmt(Math.min(start + perPage, matching.length))} ${T('de', 'of')} ${fmt(matching.length)}`
        : T('Sin coincidencias', 'No matches');
      $('regPrev').disabled = !page;
      $('regNext').disabled = start + perPage >= matching.length;
      $('regList').innerHTML = matching
        .slice(start, start + perPage)
        .map(
          ({ row, n, category, id }) =>
            `<div class="regItem"><div><b>${esc(row.name)}</b><code>${esc(id)}</code></div>
          <div><small>${row.arch ? T('Archivada', 'Archived') : T('Actual', 'Current')}</small>
          ${n ? `<button class="regOpen" data-record="${row.id}">${fmt(n)} ${n === 1 ? T('cierre', 'close') : T('cierres', 'closes')} ↗</button>` : `<span class="${category}">${captions[category]}</span>`}</div></div>`,
        )
        .join('');
      $('regList').scrollTop = 0;
    };
    const reset = () => {
      page = 0;
      refresh();
    };
    tabs.onclick = (e) => {
      const next = e.target.closest('button')?.dataset.category;
      if (next) {
        category = next;
        reset();
      }
    };
    $('regSearch').oninput = $('regScope').onchange = reset;
    $('regPrev').onclick = () => {
      page--;
      refresh();
    };
    $('regNext').onclick = () => {
      page++;
      refresh();
    };
    $('regList').onclick = (e) => {
      const key = e.target.closest('button')?.dataset.record;
      if (key) show(Number(key));
    };
    refresh();
  }
  return { counts, open };
}
