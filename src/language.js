'use strict';
// Translate only the trusted shell, before adding any user data.
function translateShell(root, en) {
  document.documentElement.lang = en ? 'en' : 'es';
  if (en) return;
  const es = {
    'An independent, open-source analytics tool for the HOTBOT community.':
      'Herramienta de análisis independiente y de código abierto para la comunidad de HOTBOT.',
    'Daily results': 'Resultados diarios',
    Back: 'Volver',
    'Synthetic data': 'Datos ficticios',
    'Import data': 'Importar datos',
    'Closed trades': 'Cierres',
    'Reading your results': 'Cómo leer los resultados',
    Guide: 'Guía',
    Table: 'Tabla',
    Compare: 'Comparar',
    Calendar: 'Calendario',
    Ranking: 'Ranking',
    'Trade Impact': 'Impacto',
    'Search strategies': 'Buscar estrategias',
    'Search by strategy': 'Buscar estrategia',
    'Strategy group': 'Grupo',
    'All strategies': 'Todas las estrategias',
    Current: 'Actuales',
    Archived: 'Archivadas',
    Period: 'Período',
    'Fixed USD': 'USD fijo',
    'Daily USD': 'USD diario',
    'Reset filters': 'Restablecer filtros',
    Reset: 'Restablecer',
    'Save image': 'Guardar imagen',
    From: 'Desde',
    To: 'Hasta',
    'Apply dates': 'Aplicar fechas',
    'Selected results': 'Resultados de la selección',
    'More filters': 'Más filtros',
    'Primary metric': 'Métrica principal',
    'Daily PnL': 'PnL diario',
    'Win rate': 'Acierto',
    'Return (SOL)': 'Rend. (SOL)',
    'Sort by': 'Ordenar por',
    'Default order': 'Orden original',
    'Highest PnL': 'Mayor PnL',
    'Lowest PnL': 'Menor PnL',
    'Highest win rate': 'Mayor acierto',
    'Highest return': 'Mayor rendimiento',
    'Most closes': 'Más cierres',
    'Most green days': 'Más días verdes',
    'Most red → green days': 'Más días rojo → verde',
    'Exclude worst close per day': 'Excluir el peor cierre de cada día',
    'Expand view': 'Ampliar vista',
    Close: 'Cerrar',
  };
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode,
      key = t.nodeValue.trim();
    if (Object.hasOwn(es, key)) t.nodeValue = t.nodeValue.replace(key, es[key]);
  }
  for (const el of root.querySelectorAll('[aria-label],[placeholder],[title]')) {
    for (const attr of ['aria-label', 'placeholder', 'title']) {
      const key = el.getAttribute(attr);
      if (Object.hasOwn(es, key)) el.setAttribute(attr, es[key]);
    }
  }
}
function explainUnits(dialog, T, rate, hasDaily) {
  const fixed = rate ? '$' + rate.toFixed(4) + ' / SOL' : T('Sin referencia', 'No price available');
  dialog(`<div class="kicker">Strategy Analysis · PAPER</div>
    <h2>${T('¿Qué moneda elijo?', 'Which unit should I use?')}</h2>
    <p><b>SOL</b> · ${T('Muestra cuánto ganaste o perdiste en SOL con los cierres seleccionados.', 'See the net SOL gained or lost on the selected closes.')}</p>
    <p><b>${T('USD fijo', 'Fixed USD')}</b> · ${T('Aplica un solo precio a todos los días para comparar estrategias sin el efecto de los movimientos de SOL.', 'Uses a single price across all dates to compare strategies without changes in the price of SOL.')} <strong>${fixed}</strong></p>
    <p><b>${T('USD diario', 'Daily USD')}</b> · ${T('Convierte el resultado de cada fecha con su precio de SOL y suma los importes en dólares.', 'Converts each date at its own SOL price and adds the dollar amounts.')} ${hasDaily ? '' : T('Faltan precios diarios.', 'Some prices are missing.')}</p>
    <h3>${T('Ejemplo con un precio fijo de $100', 'Example using a fixed price of $100')}</h3>
    <table class="valuations"><thead><tr><th>${T('Fecha', 'Date')}</th><th>SOL</th><th>${T('USD fijo', 'Fixed USD')}</th><th>${T('USD diario', 'Daily USD')}</th></tr></thead>
    <tbody><tr><td>${T('Día 1 a $100', 'Day 1 at $100')}</td><td>+1</td><td>+$100</td><td>+$100</td></tr>
    <tr><td>${T('Día 2 a $120', 'Day 2 at $120')}</td><td>−1</td><td>−$100</td><td>−$120</td></tr>
    <tr><td>Total</td><td>0</td><td>$0</td><td class="down">−$20</td></tr></tbody></table>
    <p>${T('Ambas conversiones son estimaciones. El rendimiento siempre divide el PnL entre el costo total en SOL y puede tener un signo distinto del USD diario.', 'Both conversions are estimates. Return is net PnL divided by total cost in SOL. Its sign can differ from the Daily USD result.')}</p>`);
}
function spanishGuide() {
  return `<div class="kicker">Strategy Analysis by VTCRYPTO</div><h2>Cómo leer los resultados</h2>
    <p>Solo cierres PAPER. Fechas en hora central de EE. UU. El asterisco marca el día del corte, que puede estar incompleto.</p>
    <h3>Registro y resultados</h3>
    <p>El registro muestra todas las estrategias. Solo se calculan resultados para las que tienen cierres en el período seleccionado. Un guion indica que falta información.</p>
    <p>El balance de días verdes refleja cuántas estrategias ganaron frente a las que perdieron. El PnL neto suma los importes. Puede haber mayoría verde y pérdida neta.</p>
    <p>El acierto es la proporción de cierres positivos. El rendimiento divide el PnL neto entre el costo en SOL. Pulsa el signo de interrogación para comparar las conversiones.</p>
    <h3>Mantén tu historial al día</h3>
    <p>En Importar datos, copia el prompt para el MCP de HOTBOT. Pide el historial completo la primera vez. Guarda un Respaldo JSON después de cada importación. Al volver, abre ese respaldo antes de elegir Actualizar desde mi respaldo. Combina el archivo nuevo, revisa los cierres añadidos y guarda otro respaldo. Si faltan fechas anteriores, solicita de nuevo el historial completo y combínalo.</p>
    <h3>Tabla</h3>
    <p>El PnL del período incluye todos los cierres que cumplen los filtros. El PnL visible cubre solo las fechas que ves. Las columnas fijas, el acierto, el rendimiento y la cantidad de cierres corresponden al período completo. Pulsa «Solo estas fechas» para limitar el análisis al bloque visible.</p>
    <p>3D, 5D, 7D y 10D cuentan hacia atrás desde el final del período. Semana agrupa de lunes a domingo. El primer o último bloque puede ser más corto. Usa las flechas para cambiar de bloque.</p>
    <p>Pulsa un nombre para ver su historial y una celda para consultar los cierres. H indica una estrategia archivada. El número de fila es visual. El registro muestra el identificador de origen.</p>
    <h3>Comparar</h3><p>Elige A para buscar hasta tres estrategias similares. Cambia, añade o quita B, C y D. Días comunes exige cierres de todas las seleccionadas. Mismas monedas exige además la misma dirección en la misma fecha. Todo el período incluye también los días que no coinciden.</p>
    <p>El mapa de calor usa el PnL diario. La caída mide la diferencia entre el PnL acumulado y su máximo hasta esa fecha, partiendo de cero. Los días sin cierres no suman resultados. Pulsa la gráfica para ver las operaciones.</p>
    <h3>Calendario y ranking</h3><p>Las rachas se interrumpen con un día en cero, una pérdida o un día sin cierres. Tabla y ranking comparten filtros de días.</p>
    <h3>Impacto</h3><p>Cada fila representa una estrategia en una fecha. Prueba a quitar su mayor pérdida, su mayor ganancia o ambas. Si hay empate, se excluye un solo cierre por extremo. Los cambios de signo excluyen empates en cero. En Todos los resultados, una raya indica que falta un extremo o no quedarían cierres. Los dos totales usan solo filas comparables. Tus resultados originales se conservan.</p>
    <button id="learnImport" class="plainbtn">Importar datos</button>`;
}
