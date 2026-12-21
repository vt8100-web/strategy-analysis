'use strict';
// Only the language preference persists. The portfolio stays in this tab.
const StrategyWorkspace = (() => {
  const csvHeader =
    'trade_id,strategy_id,strategy_name,date,time,pnl_sol,cost_sol,token,token_address,sol_usd,fg,archived';
  const instructions = {
    en: `Prepare a downloadable UTF-8 portfolio.json for Strategy Analysis by VTCRYPTO using only my authorized exports. Include the COMPLETE strategy catalog and all realized PAPER closes. Use JSON version 1 with these fields.

• version is the number 1. cutoff is the snapshot time in America/Chicago (YYYY-MM-DD HH:MM:SS). Convert all timestamps with daylight saving rules.
• strategies is an array. Keep every active and archived strategy, including those without closes. Each needs the original stable string id and name. Never use its row number as the ID. Include archived as true or false when known. If there are no closes, set activity to "traded" for confirmed trading, "never" for confirmed lifetime inactivity or "unknown" if evidence is missing.
• trades is an array. Each close needs a stable string id unique within the strategy, strategy_id matching its id, local date (YYYY-MM-DD), time (HH:MM:SS), signed net pnl_sol after fees and positive cost_sol allocated to that close. Use numbers for SOL. Give each partial sale its own ID and cost share. Include token and full token_address when known. If no closes are available, use an empty array and provide cutoff. Never create a zero trade.
• Optional daily is an object keyed by local date. Each entry may have sol_usd (one positive price per day) and fg (integer 0–100). Optional fixed_usd is a positive reference price per SOL. Omit missing prices and addresses.

Ask if required data is missing. Never invent IDs or results. Report excluded rows, strategy counts by activity, closes, wins, allocated cost and net SOL separately from the file. Never request wallet access, wallet addresses, private keys, recovery phrases or credentials. No account connections or publication. For updates, preserve stable IDs and merge by strategy and close ID.
If you have the clone, follow AGENTS.md and DATA_FORMAT.md. Back up existing data, save the complete file as private/portfolio.json, run python tools/prepare.py private/portfolio.json and open private/index.html locally. Keep the private files out of Git. Otherwise return the JSON for manual import.`,
    es: `Prepara un archivo descargable portfolio.json en UTF-8 para Strategy Analysis by VTCRYPTO. Usa solo las exportaciones que autoricé. Incluye el catálogo COMPLETO de estrategias y todos los cierres de operaciones PAPER. Usa JSON versión 1 con estos campos.

• version es el número 1. cutoff es la fecha y hora del corte en America/Chicago (YYYY-MM-DD HH:MM:SS). Convierte las horas teniendo en cuenta el horario de verano.
• strategies es una lista. Incluye todas las estrategias activas y archivadas, incluso las que no tienen cierres. Usa el id original estable como texto y el nombre en name. Nunca uses el número de fila como ID. Incluye archived como true o false cuando se conozca. Sin cierres, usa activity con "traded" si se confirmó que operó, "never" si se confirmó que nunca operó o "unknown" si faltan pruebas.
• trades es una lista. Cada cierre requiere un id estable de texto único dentro de la estrategia, strategy_id igual al id de esa estrategia, fecha local date (YYYY-MM-DD), hora time (HH:MM:SS), resultado neto con signo pnl_sol después de comisiones y costo positivo cost_sol asignado a ese cierre. Los importes en SOL son números. Cada venta parcial requiere su propio ID y su parte del costo. Incluye token y la dirección completa token_address cuando se conozcan. Sin cierres disponibles, usa una lista vacía y proporciona cutoff. Nunca inventes una operación en cero.
• daily es un objeto opcional con la fecha local como clave. Cada fecha admite sol_usd (un precio positivo por día) y fg (entero de 0 a 100). fixed_usd es un precio de referencia positivo opcional por SOL. Omite precios y direcciones que desconozcas.

Pregunta si faltan datos obligatorios. Nunca inventes identificadores ni resultados. Informa por separado de las filas excluidas, estrategias por actividad, cierres, aciertos, costo asignado y resultado neto en SOL. Nunca pidas acceso a una wallet, direcciones de wallet, claves privadas, frases de recuperación ni credenciales. Sin conexiones a cuentas ni publicaciones. En las actualizaciones conserva los ID y combina por ID de estrategia y de cierre.
Si tienes el proyecto clonado, sigue AGENTS.md y DATA_FORMAT.md. Respalda los datos anteriores, guarda el archivo completo en private/portfolio.json, ejecuta python tools/prepare.py private/portfolio.json y abre private/index.html localmente. Mantén los archivos privados fuera de Git. En otro caso, devuelve el JSON para importarlo manualmente.`,
  };

  // Keep the original field and row details for diagnostics from the data engine.
  function spanishError(message) {
    if (message.startsWith('Overlapping provisional'))
      return 'Hay cierres con identificadores provisionales y originales en el mismo segundo. Verifica los identificadores antes de combinar o reemplaza los datos con el histórico completo verificado.';
    if (message.startsWith('Invalid JSON'))
      return 'JSON inválido. Revisa las comillas, las llaves, los corchetes y las comas.';
    if (message.startsWith('Use the v1 CSV header'))
      return 'Usa la plantilla CSV v1 y conserva el orden de sus 12 columnas.';
    if (message.includes('64 MiB')) return 'El tamaño máximo del archivo es de 64 MiB.';
    if (message.includes('nonempty CSV')) return 'Elige un archivo JSON o CSV con datos.';
    if (message.includes('version 1'))
      return 'El archivo JSON debe incluir el campo "version" con el número 1.';
    if (message.includes('at least one strategy'))
      return 'Incluye al menos una estrategia en la lista strategies.';
    if (message.includes('trades array'))
      return 'Incluye la lista trades. Si no hay cierres usa una lista vacía y proporciona cutoff.';
    if (message.includes('Provide a cutoff'))
      return 'Sin cierres registrados, indica el corte en cutoff con el formato YYYY-MM-DD HH:MM:SS.';
    if (message.includes('Cutoff precedes')) return 'El corte no puede ser anterior al último cierre.';
    if (message.includes('previously traded'))
      return 'Una estrategia que ya operó no puede marcarse como "never".';
    if (message.includes('utf-8') || message.includes('UTF-8'))
      return 'No se pudo leer el archivo. Guárdalo en UTF-8.';
    const hints = [
      [
        /conflicting sol_usd|conflicting fg/,
        'Revisa los precios de SOL y el índice de cada fecha. Los valores deben coincidir con el historial.',
      ],
      [
        /conflicts with an existing trade ID/,
        'El ID de cierre ya existe en esa estrategia con datos distintos. Revisa el registro original.',
      ],
      [/unknown strategy_id/, 'La estrategia del cierre debe aparecer en el catálogo del mismo archivo.'],
      [/Duplicate strategy ID/, 'Usa un solo registro por ID de estrategia en el catálogo.'],
      [/activity|marked never/, 'Revisa la actividad de la estrategia y sus cierres.'],
      [/CSV|columns/, 'Revisa la fila indicada, las comillas y el orden de las columnas del CSV.'],
      [
        /cutoff|date|time|HH:MM:SS/i,
        'Revisa la fecha y la hora del centro de EE. UU. (YYYY-MM-DD HH:MM:SS).',
      ],
      [/greater than zero/, 'El importe indicado debe ser mayor que cero.'],
      [/256 characters/, 'El campo debe contener texto de hasta 256 caracteres.'],
      [/finite number/, 'Usa un número válido sin comillas y con punto decimal.'],
    ];
    const hint = hints.find(([pattern]) => pattern.test(message));
    return (hint ? hint[1] : 'Revisa los datos y el formato del archivo.') + ' ' + message;
  }

  function start(mount) {
    let en = true;
    try {
      en = localStorage.getItem('sa-v1-lang') !== 'es';
    } catch {}
    const t = (english, spanish) => (en ? english : spanish);
    const shell = document.getElementById('dashboard').cloneNode(true);
    const embedded = document.getElementById('localData');
    const $ = (id) => document.getElementById(id);
    const fmt = (n) => n.toLocaleString(en ? 'en-US' : 'es-MX');
    const count = (n, one, many) => fmt(n) + ' ' + (n === 1 ? one : many);
    const closes = (n) => count(n, t('close', 'cierre'), t('closes', 'cierres'));
    let personal = null,
      demo = true,
      cleanup = [],
      initialError = '';
    function download(filename, content, mime) {
      const link = document.createElement('a');
      link.download = filename;
      link.href = URL.createObjectURL(new Blob([content], { type: mime }));
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
    function switchLanguage(restore) {
      en = !en;
      try {
        localStorage.setItem('sa-v1-lang', en ? 'en' : 'es');
      } catch {}
      switchTo(demo ? null : personal, restore);
    }
    function switchTo(next, restore) {
      const snapshot = next ? StrategyData.toBase(next) : makeDemo();
      for (const remove of cleanup) remove();
      cleanup = [];
      const listen = (target, event, callback) => {
        target.addEventListener(event, callback);
        cleanup.push(() => target.removeEventListener(event, callback));
      };
      if (next) {
        personal = next;
        initialError = '';
      }
      demo = !next;
      document.documentElement.lang = t('en', 'es');
      document.body.classList.remove('expanded');
      $('dashboard').replaceWith(shell.cloneNode(true));
      document.title = 'Strategy Analysis by VTCRYPTO · ' + (demo ? 'Demo' : t('My data', 'Mis datos'));
      mount(snapshot, { demo, open, en, switchLanguage, restore }, listen);
      if (initialError) {
        const alert = document.createElement('div');
        alert.setAttribute('role', 'alert');
        alert.className = 'dataError';
        alert.textContent = en
          ? 'Personal data could not be loaded. Showing the demo. ' + initialError
          : 'No se pudieron cargar tus datos. Se muestra la demo. ' + spanishError(initialError);
        $('dashboard').prepend(alert);
      }
      if (!restore) window.scrollTo(0, 0);
    }

    function open(dialog) {
      const openLabel = t('Open my data', 'Abrir mis datos');
      dialog(`<section class="dataPanel">
        <div class="kicker">Strategy Analysis · ${t('Local workspace', 'Espacio local')}</div><h2>${t('Import data', 'Importar datos')}</h2>
        <p>${t('Use JSON for the complete strategy catalog, including strategies without closes. CSV imports closed trades only. Files stay on this device, separate from the demo.', 'Usa JSON para el catálogo completo, incluidas las estrategias sin cierres. CSV solo importa operaciones cerradas. Los archivos permanecen en este dispositivo, separados de la demo.')}</p>
        <div class="sourceTabs">
          <button class="plainbtn" id="showDemo" aria-pressed="${demo}">Demo</button>
          <button class="plainbtn" id="showMine" aria-pressed="${!demo}">${t('My data', 'Mis datos')}${personal ? ' · ' + closes(personal.trades.length) : ''}</button>
        </div>
        <div class="fileZone">
          <input type="file" id="infile" hidden accept=".csv,.json,text/csv,application/json">
          <button id="chooseData" class="primaryAction">${t('Choose file', 'Elegir archivo')}</button>
          <button class="plainbtn" id="csvTemplate">${t('CSV template', 'Plantilla CSV')}</button>
          ${personal ? '<button id="backup" class="plainbtn">' + t('Backup JSON', 'Respaldo JSON') + '</button>' : ''}
          <p id="fileLabel">${t('CSV or JSON · Up to 64 MiB', 'CSV o JSON · Hasta 64 MiB')}</p>
          <div id="previewArea" hidden>
            <label id="choiceLabel">${t('Import mode', 'Modo de importación')} <select id="importMode"><option value="merge">${t('Merge with my data', 'Combinar con mis datos')}</option><option value="replace">${t('Replace my data in this tab', 'Reemplazar mis datos en esta pestaña')}</option></select></label>
            <div id="previewStats"></div>
            <button id="commitData" class="primaryAction">${openLabel}</button>
          </div>
          <div role="status" id="fileStatus" aria-live="polite"></div>
        </div>
        <p>${t('Save a JSON backup before closing or reloading this tab. Reopening a prepared HTML restores its original snapshot.', 'Guarda un respaldo JSON antes de cerrar o recargar esta pestaña. Al abrir de nuevo un HTML preparado se recupera su corte original.')}</p>
        <details class="facts"><summary>${t('Prepare my file with any AI', 'Preparar mi archivo con cualquier IA')}</summary>
          <p>${t('Copy this request into your preferred assistant. Share only the records you want it to process.', 'Copia esta solicitud en tu asistente favorito. Comparte solo los registros que quieras que procese.')}</p>
          <textarea id="aiPrompt" aria-label="${t('AI instructions', 'Instrucciones para la IA')}" readonly></textarea>
          <button id="copyPrompt" class="plainbtn">${t('Copy instructions', 'Copiar instrucciones')}</button>
        </details>
      </section>`);
      const prompt = $('aiPrompt'),
        copy = $('copyPrompt');
      prompt.value = en ? instructions.en : instructions.es;
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(prompt.value);
          copy.textContent = t('Copied', 'Copiado');
        } catch {
          prompt.select();
          copy.textContent = t('Press Ctrl+C or ⌘C to copy', 'Pulsa Ctrl+C o ⌘C para copiar');
        }
      };
      $('showDemo').onclick = () => (demo ? $('detail').close() : switchTo(null));
      $('showMine').onclick = () =>
        personal ? (demo ? switchTo(personal) : $('detail').close()) : $('infile').click();
      $('chooseData').onclick = () => $('infile').click();
      $('csvTemplate').onclick = () => download('trades.csv', csvHeader + '\r\n', 'text/csv;charset=utf-8');
      if (personal)
        $('backup').onclick = () => download('portfolio.json', JSON.stringify(personal), 'application/json');
      let incoming,
        candidate,
        sequence = 0;
      const status = $('fileStatus');
      const error = (message) => {
        status.textContent = en ? message : spanishError(message);
        status.className = 'down';
        $('commitData').disabled = true;
      };
      function preview() {
        $('previewStats').replaceChildren();
        status.textContent = '';
        $('previewArea').hidden = false;
        $('choiceLabel').hidden = !personal;
        const merging = personal && $('importMode').value === 'merge';
        try {
          candidate = merging ? StrategyData.merge(personal, incoming) : incoming;
          const { strategies, trades, daily, cutoff } = candidate;
          const contracts = trades.filter((t) => t.token_address).length;
          const net = trades.length ? trades.reduce((sum, t) => sum + t.pnl_sol, 0).toFixed(6) + ' SOL' : '—';
          const missing = new Set(trades.filter((t) => !daily[t.date]?.sol_usd).map((t) => t.date)).size;
          const added = trades.length - (merging ? personal.trades.length : 0);
          const catalog = count(
            strategies.length,
            t('strategy', 'estrategia'),
            t('strategies', 'estrategias'),
          );
          $('previewStats').textContent =
            `${catalog} · ${closes(trades.length)} · ${net}\n${fmt(contracts)} ${t('with token IDs', 'con ID de token')} · ${t('Through', 'Corte')} ${cutoff} CT`;
          status.className = '';
          status.textContent = [
            merging
              ? count(added, t('new close', 'cierre nuevo'), t('new closes', 'cierres nuevos')) +
                t('. Matching IDs count once.', '. Los ID que coinciden se cuentan una sola vez.')
              : personal
                ? t(
                    'This replaces your current session. Save a backup first.',
                    'Se reemplazarán los datos de esta sesión. Guarda primero un respaldo.',
                  )
                : '',
            missing
              ? t('Trading dates missing a SOL price', 'Fechas de operación sin precio de SOL') +
                ' · ' +
                fmt(missing) +
                t('. Daily USD will be unavailable.', '. La conversión diaria a USD no estará disponible.')
              : '',
          ]
            .filter(Boolean)
            .join(' ');
          $('commitData').disabled = false;
          $('commitData').textContent = merging
            ? t('Merge and open', 'Combinar y abrir')
            : personal
              ? t('Replace and open', 'Reemplazar y abrir')
              : openLabel;
        } catch (e) {
          candidate = null;
          error(e.message);
        }
      }
      $('importMode').onchange = preview;
      $('infile').onchange = async (event) => {
        const file = event.target.files[0];
        event.target.value = '';
        if (!file) return;
        const id = ++sequence;
        $('fileLabel').textContent = file.name;
        $('previewArea').hidden = true;
        $('importMode').value = 'merge';
        candidate = null;
        status.className = '';
        status.textContent = t('Validating…', 'Validando…');
        try {
          if (file.size > 64 * 1024 * 1024) throw Error('Maximum file size is 64 MiB.');
          const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
          if (id !== sequence || status !== $('fileStatus')) return;
          incoming = StrategyData.parse(raw);
          preview();
        } catch (e) {
          if (id === sequence && status === $('fileStatus')) error(e.message);
        }
      };
      $('commitData').onclick = () => {
        if (candidate) switchTo(candidate);
      };
    }
    if (embedded) {
      try {
        const bin = atob(embedded.textContent.trim());
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        personal = StrategyData.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      } catch (e) {
        initialError = e.message;
      }
      embedded.remove();
    }
    switchTo(personal);
  }
  return { start };
})();
