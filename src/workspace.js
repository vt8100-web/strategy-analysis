'use strict';
// Only the language preference persists. The portfolio stays in this tab.
const StrategyWorkspace = (() => {
  const csvHeader =
    'trade_id,strategy_id,strategy_name,date,time,pnl_sol,cost_sol,token,token_address,sol_usd,fg,archived';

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
        <p>${t('Your files stay in this tab, separate from the demo. JSON includes the strategy catalog. CSV imports closes only.', 'Tus archivos quedan en esta pestaña, separados de la demo. El JSON incluye el catálogo de estrategias. El CSV solo importa cierres.')}</p>
        <div class="sourceTabs">
          <button class="plainbtn" id="showDemo" aria-pressed="${demo}">Demo</button>
          <button class="plainbtn" id="showMine" aria-pressed="${!demo}">${t('My data', 'Mis datos')}${personal ? ' · ' + closes(personal.trades.length) : ''}</button>
        </div>
        <section class="promptBox" aria-labelledby="promptTitle">
          <h3 id="promptTitle">${t('Get my PAPER history with AI', 'Obtener mi historial PAPER con IA')}</h3>
          <div class="promptActions">
            <select id="promptSource" aria-label="${t('Data source for my AI', 'Origen de datos para mi IA')}">
              <option value="hotbot">${t('HOTBOT MCP · Full history', 'MCP de HOTBOT · Historial completo')}</option>
              <option value="update" ${personal ? '' : 'disabled'}>${t('Update from my backup', 'Actualizar desde mi respaldo')}</option>
              <option value="files">${t('My exported files', 'Mis archivos exportados')}</option>
            </select>
            <button id="copyPrompt" class="plainbtn">${t('Copy AI prompt', 'Copiar prompt para IA')}</button>
            <span role="status" id="copyStatus"></span>
          </div>
          <p id="promptHint"></p>
          <details class="facts" id="updateGuide">
            <summary>${t('How do I update my history?', '¿Cómo actualizo mi historial?')}</summary>
            <ol>
              <li>${t('Save Backup JSON. If you reopened the app, choose the last backup and open it first. Make sure it is from the same PAPER portfolio.', 'Guarda un Respaldo JSON. Si reabriste el programa, elige el último respaldo y ábrelo primero. Comprueba que sea del mismo portafolio PAPER.')}</li>
              <li>${t('Return to Import data, select Update from my backup, then copy the prompt into your HOTBOT agent. Only the cutoff date is added to the prompt.', 'Regresa a Importar datos, selecciona Actualizar desde mi respaldo y copia el prompt en tu agente de HOTBOT. Solo se añade al prompt la fecha del corte.')}</li>
              <li>${t('Choose update.json, select Merge with my data and check the new closes and cutoff. The app counts repeated IDs only once. If the agent reports a gap, request Full history and merge it.', 'Elige update.json, selecciona Combinar con mis datos y revisa los cierres nuevos y el corte. Los ID repetidos cuentan una sola vez. Si el agente indica que faltan datos, solicita Historial completo y combínalo.')}</li>
              <li>${t('Select Merge and open. Check All strategies → All history → SOL and save a new Backup JSON before closing. Keep the previous backup.', 'Pulsa Combinar y abrir. Revisa Todas las estrategias → Todo el historial → SOL y guarda un nuevo Respaldo JSON antes de cerrar. Conserva el anterior.')}</li>
            </ol>
          </details>
          <details class="facts" id="connectGuide">
            <summary>${t('How do I connect my agent?', '¿Cómo conecto a mi agente?')}</summary>
            <p>${t('Add the official HOTBOT server in the MCP settings of a compatible agent. Choose a read-only key in HOTBOT and authorize it in your client’s secure connection settings. Never paste a key into chat or this page.', 'Agrega el servidor oficial de HOTBOT en los ajustes MCP de un agente compatible. Elige una clave de solo lectura en HOTBOT y autorízala en la configuración segura del cliente. Nunca pegues una clave en el chat ni en esta página.')}</p>
            <code dir="ltr">https://api.usehotbot.com/mcp</code>
          </details>
          <details class="facts" id="promptPreview"><summary>${t('Read the prompt', 'Leer el prompt')}</summary>
            <textarea id="aiPrompt" aria-label="${t('AI instructions', 'Instrucciones para la IA')}" readonly spellcheck="false"></textarea>
          </details>
        </section>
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
      </section>`);
      const prompt = $('aiPrompt'),
        source = $('promptSource'),
        copy = $('copyPrompt'),
        copied = $('copyStatus'),
        promptPreview = $('promptPreview');
      function setPrompt() {
        const online = source.value !== 'files';
        const day = personal?.cutoff.slice(0, 10);
        prompt.value = StrategyPrompts.get(t('en', 'es'), source.value, day);
        $('connectGuide').hidden = !online;
        const hint = $('promptHint');
        if (source.value === 'update') {
          hint.textContent = t(
            'This prompt includes your cutoff date (' + day + '). Use your read-only HOTBOT agent. Choose update.json below and merge it with your backup.',
            'Este prompt incluye la fecha de corte (' + day + '). Usa tu agente de HOTBOT en modo de solo lectura. Elige update.json abajo y combínalo con tu respaldo.',
          );
        } else if (online) {
          hint.textContent = t(
            'Paste the prompt into your agent connected to HOTBOT in read-only mode. Save the portfolio.json it returns and choose that file below.',
            'Pega el prompt en tu agente conectado a HOTBOT en modo de solo lectura. Guarda el portfolio.json que te entregue y elígelo abajo.',
          );
        } else {
          hint.textContent = t(
            'Paste the prompt into your assistant and attach only the PAPER exports you want it to see. Choose the resulting portfolio.json below.',
            'Pega el prompt en tu asistente y adjunta solo las exportaciones PAPER que quieras compartir. Elige abajo el portfolio.json que te entregue.',
          );
        }
        copied.textContent = '';
      }
      source.onchange = setPrompt;
      setPrompt();
      copy.onclick = async () => {
        const value = prompt.value;
        try {
          await navigator.clipboard.writeText(value);
          if (value === prompt.value) copied.textContent = t('Copied', 'Copiado');
        } catch {
          if (value !== prompt.value || !prompt.isConnected) return;
          promptPreview.open = true;
          prompt.focus();
          prompt.select();
          copied.textContent = t('Copy the selected text (Ctrl+C or ⌘C)', 'Copia el texto seleccionado (Ctrl+C o ⌘C)');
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
