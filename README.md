# Strategy Analysis by VTCRYPTO

*An independent, open-source analytics tool for the HOTBOT community.*

[**Download ZIP**](https://github.com/vt8100-web/strategy-analysis/archive/refs/heads/main.zip) · [**Copy the AI prompt**](docs/PROMPT_EN.md) · [**En español**](#en-español) · [**Prompt en español**](docs/PROMPT_ES.md) · [MIT](LICENSE)

Review paper trades locally. Explore daily results, compare up to four strategies on shared days or tokens, inspect the calendar, sort rankings and see how individual losses affect the totals. English and Spanish, light and dark themes.

This free community project is developed independently by VTCRYPTO. It has no official affiliation with HOTBOT. The demo and sample files are fictional. No wallet, login, API key or live account is required. The dashboard cannot place trades.

## Quick start

1. [Download the ZIP](https://github.com/vt8100-web/strategy-analysis/archive/refs/heads/main.zip), extract the whole folder and double-click **index.html**. Keep the `src` folder next to it. The demo runs locally in a modern browser without installation.
2. Try **Import data → Choose file** with [the sample JSON](examples/portfolio.json) or [CSV](examples/trades.csv). In **All strategies → All history → SOL**, either example gives 8 closes, 5 wins and +0.09 SOL. **Reload the tab to clear the sample before using your own history.**
3. For your own data, follow the steps below. Use JSON to include the full catalog. CSV covers closes only.

### Get your HOTBOT history

1. Add the [official HOTBOT MCP server](https://usehotbot.com/) to your compatible AI agent at `https://api.usehotbot.com/mcp`. Authorize a **read-only key** in your client's secure connection settings. Never paste any key into a chat, this dashboard or GitHub.
2. Open **Import data → HOTBOT MCP · Full history → Copy AI prompt** or [copy it here](docs/PROMPT_EN.md). Paste it into a private chat with your connected agent. The agent needs tool access and file output. Your AI provider can see the records it reads. The dashboard stays offline.
3. Save **portfolio.json** and review the agent's coverage report. Use **Choose file → Open my data**. Verify the strategy registry, dates, close counts and net SOL per strategy. Save **Backup JSON** before closing or reloading.

**Without MCP**, select **My exported files** and share only authorized PAPER exports with your assistant. You can also [prepare the JSON yourself](DATA_FORMAT.md). Coding assistants can use [the local converter](AGENTS.md#read-hotbot-through-mcp).

Archived strategies appear in the registry when the source provides them. The dashboard can show only the closes returned by HOTBOT or preserved in a previous export. Missing closes are unknown. A zero result requires an actual break-even close.

### Update your history

1. Use the same PAPER portfolio. After reopening the app, import your last **Backup JSON** first. If your history is already open, save a backup now.
2. Go to **Import data → Update from my backup → Copy AI prompt**. Only your cutoff date is added. Ask the connected agent for **update.json**. The request starts at UTC midnight on the last Chicago date so it deliberately overlaps your previous import.
3. Choose **update.json → Merge with my data**. Review new closes and the cutoff, then select **Merge and open**. Matching strategy and close IDs count once. Different strategies can have identical names. If you see an ID conflict, check the original records before proceeding.
4. Verify **All strategies → All history → SOL**, then save a **new Backup JSON**. Retain the previous backup. Manual changes live only in this tab. Reopening a prepared HTML restores the snapshot it was built with.

If the previous download was partial or older trades were added late, request **Full history** and merge it. Keep different accounts and reset portfolios separate. Use **Replace** only for a verified complete snapshot. Updating the app is separate from updating your data. Download a fresh ZIP in another folder and import your backup there.

**Take profit** groups strategies by exit style and target. Selecting **Ladder** and **TP 30%** requires both. Use optional JSON [tags](DATA_FORMAT.md#take-profit) only for verified styles and targets. A 2x target means a 100% gain. To limit the search to imported tags and plans, turn off **Include name suggestions** when it appears. A name alone cannot confirm historical settings.

## Preview

**Back** returns one step at a time, including nested day and strategy details. **×** closes the whole dialog. In the calendar, **Filtered view** identifies a particular strategy or a group of winners. **Clear selection** removes that selection. Green cells for a group mean that more strategies gained than lost. Check **Net PnL** for the total amount.

Navigation is local to the open dashboard. Changing language preserves it. Reloading the page or switching datasets starts a new history.

In **Ranking**, set **Min. days** and **Min. trades** to compare strategies with enough closed trades for your review. Daily averages use only days with closes. Profit factor divides gross gains by absolute gross losses. The symbol ∞ means gains without losses. A dash indicates no gains or losses. Select **Days & streaks** or **All columns** for more detail.

Gold, silver and bronze follow positive net PnL in the filtered group. Ties share a place. Row numbers follow the current sort order. Select a medal card to inspect its trades. The PNG export uses the visible columns and the current selection.

In **Trade Impact**, select a heading to sort and select it again to reverse the order. **Save image** keeps that order. **Ranking** has its own sort order.

The screenshots below use fictional strategies and prices. Click a daily cell to inspect its closes.

| Daily results | Strategy comparison |
| --- | --- |
| [![Daily results on seven days of fictional data](docs/daily-results.jpg)](docs/daily-results.jpg) | [![Compare strategies on fictional data](docs/comparison.jpg)](docs/comparison.jpg) |

## Compare

1. Choose the period and open **Compare**. Pick **A** to get up to three suggestions, **B–D**. Add or change strategies manually, remove the others to review A alone, or use **Find similar** to restore suggestions.
2. Check the dates. **Shared days** is the default when all selections have closes on at least one common date. **Full period** uses all closes in the range for each strategy. **Same tokens** keeps every close whose date in Chicago and full token address appear in all selected strategies. Missing addresses cannot match.
3. Choose a view. **Cumulative PnL** tracks net gains and losses from zero. **Daily PnL** shows bars and **Heatmap** colors each date by net result. **Drawdown** shows how far cumulative PnL is below its highest daily closing value, starting at zero, in SOL or USD. **Win rate** and **Return (SOL)** show percentages.

Awards highlight the highest positive net PnL, highest win rate, smallest maximum drawdown and longest green streak among the strategies shown. Check the number of shared dates and closes before drawing conclusions. A lead on a few dates may disappear over a longer period.

### Trade Impact

Each row represents one strategy on one day. Choose **Without worst loss**, **Without best win** or **Without both**. Only one close is removed per extreme, even if amounts tie. Select the strategy to inspect the excluded closes. This simulation leaves the original trades intact.

**Only reversals** shows switches between profit and loss. A break-even result never counts as a reversal. **All results** includes every day with closes. A dash in the simulated column means a required win or loss is missing or no closes would remain. Both PnL totals include only comparable rows.

Search the excluded trades by token symbol or address. **More filters** lets you require a minimum number of closes before the simulation or a minimum absolute value per excluded close. With **Without both**, each excluded amount must meet the minimum. Changing currency clears the amount. Changing the scenario clears the token and amount.

## Read the numbers

- **Period PnL** covers all matching closes in the chosen date range. **Visible PnL** covers the days currently shown in the table. The other summary metrics and fixed columns use the full range. Choose **Use these dates** to recalculate everything for just the visible days.
- **3D / 5D / 7D / 10D** show consecutive groups ending at the end of the range. **Week** follows Monday through Sunday. Partial weeks stay within the selected range. The arrows move between groups. A larger view can extend a shorter rolling preset. Explicit dates and months stay fixed. The browser remembers your preferred view when local storage is available.

- SOL shows net realized results. Return is total net SOL divided by the allocated cost in SOL.
- Fixed USD values every day at one reference price. Daily USD uses each close day's supplied price. For +1 SOL on Monday and −1 SOL on Tuesday, a fixed rate gives $0. Daily rates of $100 and $120 give −$20. These are display conversions. Neither mode changes the SOL return.
- The registry includes strategies with recovered closes, traded strategies with unavailable closes, those confirmed never traded, and unknown activity if needed. Only recorded closes contribute to performance. A dash means no observations. A real break-even close counts.
- Dates use America/Chicago. The app has no fixed strategy count. Each input file can be up to 64 MiB. Larger portfolios depend on available browser memory.

## Optional standalone files

Python 3 and its standard library can package a complete portfolio or a synthetic demo. From the project root run one of the following commands.

```sh
python tools/prepare.py private/portfolio.json
python tools/prepare.py --demo
```

Open `private/index.html` for your data or `dist/Strategy-Analysis.html` for the demo. Regenerate the private page after updating the complete JSON. The browser validates the data when it opens the file.

**Privacy.** The dashboard reads local files and makes no account requests. Keep your exports, backups and prepared HTML in the ignored `private/` directory. A private HTML contains the data and can be read by anyone who receives it. Review staged files and screenshots before sharing. An external AI provider receives whatever you send to it.

## En español

*Herramienta de análisis independiente y de código abierto para la comunidad de HOTBOT.*

Es un proyecto gratuito de VTCRYPTO, sin afiliación oficial con HOTBOT. La demo y los ejemplos usan datos ficticios. El programa se ejecuta en tu navegador, sin instalar nada. No necesita tu wallet ni puede operar.

1. [Descarga el ZIP](https://github.com/vt8100-web/strategy-analysis/archive/refs/heads/main.zip), extrae la carpeta completa y abre **index.html**. Deja la carpeta `src` a su lado. Pulsa **ES**.
2. Para probarlo, ve a **Importar datos → Elegir archivo** y abre [el JSON de ejemplo](examples/portfolio.json). Selecciona **Todas las estrategias → Todo el historial → SOL**. Deben aparecer 8 cierres, 5 aciertos y +0.09 SOL. Recarga la pestaña para descartar el ejemplo antes de cargar tus datos.
3. Para usar tu historial, añade el [servidor MCP oficial de HOTBOT](https://usehotbot.com/) a tu agente compatible en `https://api.usehotbot.com/mcp`. Autoriza una **clave de solo lectura** en sus ajustes seguros. Nunca la pegues en el chat, el programa ni GitHub.
4. En **Importar datos → MCP de HOTBOT · Historial completo → Copiar prompt para IA**, copia las instrucciones o [ábrelas aquí](docs/PROMPT_ES.md). Pégalas en una conversación privada con el agente conectado. El agente debe poder consultar las herramientas y crear archivos. Tu proveedor de IA podrá ver los registros que consulte.
5. Guarda **portfolio.json** y revisa el informe de cobertura. Pulsa **Elegir archivo → Abrir mis datos**. Verifica el registro de estrategias, las fechas, los cierres y el resultado en SOL de cada estrategia. Descarga un **Respaldo JSON** antes de cerrar o recargar.

**Sin MCP**, elige **Mis archivos exportados** y comparte con tu asistente solo las exportaciones PAPER que autorices. También puedes [preparar el JSON](DATA_FORMAT.md) por tu cuenta. Las archivadas que entregue la fuente aparecerán en el registro. Solo se pueden recuperar los cierres que HOTBOT devuelva o que hayas guardado antes. La ausencia de cierres no significa ganancia cero.

### Actualizar tu historial

1. Si reabriste el programa, importa primero tu último **Respaldo JSON**. Si tus datos ya están abiertos, guarda una copia. Trabaja siempre con el mismo portafolio PAPER.
2. Vuelve a **Importar datos → Actualizar desde mi respaldo → Copiar prompt para IA**. Solo se añade la fecha de corte al prompt. Solicita **update.json** a tu agente. La consulta empieza a medianoche UTC de la fecha de corte en Chicago e incluye intencionalmente algunos cierres anteriores.
3. Elige **update.json → Combinar con mis datos**. Revisa cuántos cierres se agregan y hasta qué fecha. Pulsa **Combinar y abrir**. Los ID de cierre repetidos en una misma estrategia cuentan una vez. Las estrategias con el mismo nombre y distinto ID se mantienen separadas. Si hay un conflicto, revisa los registros originales.
4. Comprueba **Todas las estrategias → Todo el historial → SOL** y descarga un **nuevo Respaldo JSON**. Conserva el anterior. Los cambios manuales quedan en la pestaña actual. Al reabrir un HTML preparado se recupera su corte original.

Si hubo una descarga incompleta o se agregaron cierres antiguos, solicita de nuevo **Historial completo** y combínalo. Separa cuentas y portafolios reiniciados. Usa **Reemplazar** únicamente con un histórico completo verificado. Para actualizar el programa, extrae el ZIP nuevo en otra carpeta e importa tu respaldo.

Si prefieres abrir tu historial directamente, guarda el JSON completo en `private/portfolio.json`, ejecuta `python tools/prepare.py private/portfolio.json` y abre `private/index.html`. Este HTML contiene tus datos privados.

**Toma de ganancias** agrupa las estrategias por forma y objetivo de salida. Si eliges **Escalera** y **TP 30%**, solo verás estrategias que cumplan ambas condiciones. Reserva el campo opcional [tags](DATA_FORMAT.md#take-profit) para estilos y objetivos verificados. Un objetivo de 2x equivale a un 100% de ganancia. Cuando aparezca **Incluir sugerencias por nombre**, desmárcalo para usar solo los planes y las etiquetas importadas. El nombre por sí solo no confirma la configuración histórica.

**USD fijo** usa el mismo precio de SOL para todos los días. **USD diario** usa el precio de cada fecha de cierre. El rendimiento porcentual se calcula siempre en SOL.

El **PnL del período** abarca el rango elegido. El **PnL visible** corresponde a las fechas que estás viendo. En la tabla, **7D** cuenta siete días desde el final del rango y **Semana** agrupa de lunes a domingo. Las flechas recorren el período y **Solo estas fechas** ajusta todo el análisis al bloque visible. Si eliges una vista más amplia que un período de últimos días, el período se amplía. Los meses y rangos personalizados se respetan.

**Volver** retrocede un paso y **×** cierra todo el detalle. En el calendario, **Vista filtrada** indica que estás viendo una estrategia o las ganadoras de una fecha. Usa **Quitar filtros** para salir de esa selección. El color de un grupo indica la mayoría de estrategias. Consulta **PnL neto** para saber cuánto ganó o perdió el grupo.

### Comparar

1. Elige el período y abre **Comparar**. Al elegir **A** verás hasta tres sugerencias **B–D**. Puedes añadirlas o cambiarlas a mano, quitarlas para revisar A sola o usar **Buscar similares** para recuperar las sugerencias.
2. Si hay **Días comunes**, la comparación comienza con las fechas en que todas tuvieron cierres. **Todo el período** incluye los cierres de cada estrategia dentro del rango. **Mismas monedas** exige que todas coincidan en la fecha de cierre de Chicago y en la dirección completa del activo.
3. Consulta el **PnL acumulado** desde cero, las barras de **PnL diario** o el **Mapa de calor** del resultado neto por fecha. **Caída** mide en SOL o USD la distancia al máximo del PnL acumulado al cierre de cada día, partiendo de cero. También puedes comparar el acierto y el rendimiento en SOL.

Los premios destacan el mayor PnL positivo, el mejor porcentaje de aciertos, la menor caída máxima y la racha verde más larga entre las estrategias visibles. Revisa cuántas fechas y cierres sustentan la comparación. Evita extrapolar una ventaja de pocos días.

### Impacto

Cada fila representa una estrategia en una fecha. Elige **Sin la mayor pérdida**, **Sin la mayor ganancia** o **Sin ambas**. Si hay empates, se excluye un solo cierre por extremo. Pulsa la estrategia para identificar los cierres excluidos. La simulación conserva el historial original.

**Solo cambios de signo** muestra los casos que pasan de ganancia a pérdida o viceversa. Los empates a cero quedan fuera. **Todos los resultados** incluye cada día con cierres. Una raya en el PnL simulado indica que falta una ganancia o una pérdida necesaria, o que no quedarían cierres. Los dos totales suman únicamente filas comparables.

Busca por símbolo o dirección de los cierres excluidos. En **Más filtros** puedes exigir un mínimo de cierres antes de simular o un importe mínimo por cierre excluido. En **Sin ambas**, la pérdida y la ganancia deben alcanzar ese importe por separado. Al cambiar de unidad se borra el importe. Al cambiar de escenario se borran la búsqueda de moneda y el importe.

## Contributing

Fork the project, create a branch and test your changes with synthetic data. Open a pull request describing what changed and how you verified it. Use fictional examples and screenshots in issues and pull requests. Keep private exports, personal trading rules and generated dashboards out of Git.

### Add your own exit style

For a custom filter, add a label such as `"tags": ["Timed exit"]` to the relevant strategies in your private JSON. Import the file and look under **Take profit → Custom tags**. To recognize an alias across portfolios, extend `styles` in `src/data.js` and add a case to `tests/data.test.js`.

Para añadir un filtro propio, escribe, por ejemplo, `"tags": ["Salida por tiempo"]` en las estrategias correspondientes de tu JSON privado. Al importarlo, encontrarás el filtro en **Toma de ganancias → Etiquetas personalizadas**. Para reconocer otro nombre automáticamente, amplía `styles` en `src/data.js` y añade un caso en `tests/data.test.js`.

## Development

The entry point loads plain CSS and JavaScript from `src/`. Data validation and merges live in `data.js`, calculations in `analytics.js`, the import dialog in `workspace.js`, and the strategy registry in `registry.js`. The dashboard views and localized labels live in `app.js` and `language.js`. Synthetic data comes from `demo.js`.

Run the tests with Node.js 20+ and Python 3.10+ from the project root. No third-party packages are required.

```sh
node --test tests/data.test.js tests/analytics.test.js tests/hotbot.test.js
python -B -m unittest discover -s tests -v
```

## License / Licencia

Copyright (c) 2026 VTCRYPTO · [MIT License](LICENSE)

You can use, modify and redistribute the software, including commercially, with the copyright and license notice. Keep personal portfolios private.

Puedes usar, modificar y redistribuir el programa, incluso comercialmente, conservando el aviso de autoría y la licencia. Mantén privados los portafolios personales.
