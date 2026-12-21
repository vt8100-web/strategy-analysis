# Strategy Analysis by VTCRYPTO

*An independent, open-source analytics tool for the HOTBOT community.*

Review paper trades locally. Explore daily results, compare two strategies on shared days or tokens, inspect the calendar, sort rankings and see how individual losses affect the totals. English and Spanish, light and dark themes.

This free community project is developed independently by VTCRYPTO. It has no official affiliation with HOTBOT. The demo and sample files are fictional. No wallet, login, API key or live account is required. The dashboard cannot place trades.

## Quick start

Clone the repository with Git or GitHub Desktop.

```sh
git clone https://github.com/vt8100-web/strategy-analysis.git
```

1. Open the **strategy-analysis** folder and double-click **index.html**. The demo runs in a modern browser. No installation, account connection or server is required.
2. Open **Import data**. Try [the example JSON](examples/portfolio.json) or [the CSV](examples/trades.csv). Select **All strategies**, **All history** and **SOL**. Either example should give 8 closes, 5 wins and +0.09 SOL.
3. For your own data, choose **Copy instructions** in the import dialog. Give those instructions and the exports you choose to share to your preferred AI. A coding assistant working in this folder can follow [AGENTS.md](AGENTS.md). Check its output against [DATA_FORMAT.md](DATA_FORMAT.md) and your original reports.
4. Import the resulting JSON. Check the strategy registry, close count, dates and net PnL. JSON supports the entire catalog. CSV only describes closed trades.

**Keep your history.** Use **Merge with my data** for later batches. Stable strategy and close IDs keep old records and let new or archived strategies appear automatically on import. Use **Backup JSON** before closing, reloading or replacing a tab. Manual imports live in that tab. Reopening a prepared HTML restores its embedded snapshot.

## Preview

**Back** returns one step at a time, including nested day and strategy details. **×** closes the whole dialog. In the calendar, **Filtered view** identifies a particular strategy or a group of winners. **Clear selection** removes that selection. Green cells for a group mean that more strategies gained than lost. Check **Net PnL** for the total amount.

Navigation is local to the open dashboard. Changing language preserves it. Reloading the page or switching datasets starts a new history.

In **Ranking**, set **Min. days** and **Min. trades** to compare strategies with enough closed trades for your review. Daily averages use only days with closes. Profit factor divides gross gains by absolute gross losses. The symbol ∞ means gains without losses. A dash indicates no gains or losses. Select **Days & streaks** or **All columns** for more detail.

Gold, silver and bronze follow positive net PnL in the filtered group. Ties share a place. Row numbers follow the current sort order. Select a medal card to inspect its trades. The PNG export uses the visible columns and the current selection.

In **Loss Impact**, click a heading to sort and click again to reverse the order. **Worst loss** shows the largest loss first, **Without loss** shows the highest hypothetical profit first, and **Wins** sorts by win rate. **Save image** keeps that order. **Ranking** has its own sort order.

The screenshots below use fictional strategies and prices. Click a daily cell to inspect its closes. In **Charts**, select **Shared days** to compare only the dates on which both strategies recorded closes.

| Daily results | Strategy comparison |
| --- | --- |
| [![Daily results on seven days of fictional data](docs/daily-results.jpg)](docs/daily-results.jpg) | [![Cumulative results on shared days](docs/comparison.jpg)](docs/comparison.jpg) |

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

Es un proyecto gratuito de VTCRYPTO, sin afiliación oficial con HOTBOT. La demo y los ejemplos son ficticios. No se solicita una wallet, acceso a tu cuenta ni credenciales.

Abre **index.html** y pulsa **ES**. En **Importar datos**, copia las instrucciones para tu IA y adjunta únicamente los archivos que quieras compartir. Pídele un JSON con el catálogo completo y los cierres. Importa el resultado y revisa **Todas las estrategias → Todo el historial → SOL**. Las estrategias sin cierres quedan en el registro y se excluyen del rendimiento.

Para actualizar, usa **Combinar con mis datos** y descarga **Respaldo JSON** antes de cerrar la pestaña. Para abrir directamente tu historial, guarda el JSON completo en `private/portfolio.json`, ejecuta `python tools/prepare.py private/portfolio.json` y abre `private/index.html`. Ese HTML contiene tus datos privados.

**USD fijo** usa el mismo precio de SOL para todos los días. **USD diario** usa el precio de cada fecha de cierre. El rendimiento porcentual se calcula siempre en SOL.

El **PnL del período** abarca el rango elegido. El **PnL visible** corresponde a las fechas que estás viendo. En la tabla, **7D** cuenta siete días desde el final del rango y **Semana** agrupa de lunes a domingo. Las flechas recorren el período y **Solo estas fechas** ajusta todo el análisis al bloque visible. Si eliges una vista más amplia que un período de últimos días, el período se amplía. Los meses y rangos personalizados se respetan.

**Volver** retrocede un paso y **×** cierra todo el detalle. En el calendario, **Vista filtrada** indica que estás viendo una estrategia o las ganadoras de una fecha. Usa **Quitar filtros** para salir de esa selección. El color de un grupo indica la mayoría de estrategias. Consulta **PnL neto** para saber cuánto ganó o perdió el grupo.

## Contributing

Fork the project, create a branch and test your changes with synthetic data. Open a pull request describing what changed and how you verified it. Use fictional examples and screenshots in issues and pull requests. Keep private exports, personal trading rules and generated dashboards out of Git.

## Development

The entry point loads plain CSS and JavaScript from `src/`. Data validation and merges live in `data.js`, calculations in `analytics.js`, the import dialog in `workspace.js`, and the strategy registry in `registry.js`. The dashboard views and localized labels live in `app.js` and `language.js`. Synthetic data comes from `demo.js`.

Run the tests with Node.js 20+ and Python 3.10+ from the project root. No third-party packages are required.

```sh
node --test tests/data.test.js tests/analytics.test.js
python -B -m unittest discover -s tests -v
```
