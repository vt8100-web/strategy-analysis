# Portfolio format · version 1

Choose [JSON](examples/portfolio.json) for a complete portfolio or [CSV](examples/trades.csv) for a flat export. The examples describe the same eight fictional closes. Both files use UTF-8.

The importer accepts files up to 64 MiB. There is no fixed count limit for strategies or closes. Keep each ID, name, family, ticker and address within 256 characters.

## Mapping the source

Each record represents one realized close. A partial sale needs its own close ID and its share of the original cost. Preserve the source's net PnL, including fees exactly once. Use decimal SOL amounts and keep full precision until display.

| Source field, when available | JSON trade | Meaning |
| --- | --- | --- |
| `id` | `id` | Stable close ID, unique within a strategy |
| `strategyId` | `strategy_id` | ID from the strategy list |
| `closedAt` | `date`, `time` | Local close in `America/Chicago`, formatted `YYYY-MM-DD` and `HH:MM:SS` |
| `pnlSol` | `pnl_sol` | Signed realized net profit or loss in SOL. Zero is allowed |
| `inSol` | `cost_sol` | Positive cost in SOL allocated to this close |
| Symbol | `token` | Optional display label |
| Mint or contract address | `token_address` | Optional full case-sensitive address |

Check the source field meanings before mapping them. Convert close timestamps and cutoff to `America/Chicago` with a time-zone-aware tool so daylight saving and midnight rollovers are handled correctly. Preserve the original close ID even when two timestamps round to the same second. Use an empty string for an unknown token or address.

In **Compare**, **Shared days** requires a close from every selected strategy on that local date. **Same tokens** also requires the same full `token_address` on that date across all selected strategies. Every matching close counts once, including partial sales. A ticker alone cannot establish a match. Closes missing an address still count in **Full period** and on shared dates.

### HOTBOT MCP input

This optional input is for [the agent helper](AGENTS.md#local-helper-for-agents). The dashboard itself imports only v1 JSON or CSV. It never stores a connection key.

| Decoded source | Keep for conversion |
| --- | --- |
| `get_team` | `workspace.mode` = `paper`, `strategies` and `archived` arrays, optional positive `money.solUsd` as one fixed reference rate |
| Both team arrays | Stable string `id`, `name`, `mode` = `paper`, optional `traded`, `sold`, `wins`, `realizedPnlSol`, `startedAt` and `archivedAt` (Unix milliseconds or ISO UTC with Z). Keep hidden archived records. |
| Current team strategies | Optional verified `settings.exits.takeProfits` entries with `gainPct` and `sellPct`. The helper takes tags from the gain target. It can map an optional current plan when all required fields are available. |
| `get_stats` | `portfolio` = `paper`, `strategies` and `archived` arrays with `id` and available `portfolio`, `sold`, `won` and `realizedPnlSol` for checks |
| `get_trades` | All pages with the fields in the mapping above. `closedAt` is UTC, `untrusted.symbol` is optional display text and `address` is the asset mint. Never include wallet addresses. |

Use ISO timestamps with Z (seconds or milliseconds) for `until`, optional `since` and `closedAt`. The converter uses the original timestamps to check the range before deriving local seconds. It keeps the net `pnlSol` and positive `inSol` reported for each close. Budget and maximum buy size cannot establish actual cost. Leave daily prices and Fear & Greed absent unless independently verified by date.

The converter rejects ambiguous scope, broken cursor chains and conflicting IDs. Its separate checks report distinguishes `MATCHES_AVAILABLE_CONTROLS`, `INDETERMINATE` and `UPDATE_ONLY`. Even matching controls cannot prove that HOTBOT retained every historical close. Check portfolio resets, gaps and differences in timing. Some archived entries have no independent count. Compare each strategy separately. The app can merge earlier backups from the same portfolio.

## JSON structure

Use actual JSON numbers for amounts and booleans for status. IDs and names are strings. Each file must define every strategy used by its trades.

| Field | Contents |
| --- | --- |
| `version` | Required number `1` |
| `strategies` | Nonempty array. Each strategy needs `id` and `name`. Optional fields include `activity`, `archived` (boolean), `start` and `archived_on` (dates), `tags` (array of strings), `family` (string) and `plan` (current rules) |
| `trades` | Array of closes using the fields above. An empty array requires an explicit `cutoff` |
| `cutoff` | Local snapshot time, `YYYY-MM-DD HH:MM:SS`. Must cover the last close. Defaults to the latest close when available |
| `fixed_usd` | Optional positive USD price per SOL. The latest dated SOL price is used if omitted or null. With no prices, work in SOL |
| `daily` | Optional object keyed by local date. Each day may include `sol_usd` (positive USD per SOL) and `fg` (integer Fear & Greed index from 0 to 100) |

Use stable source IDs across imports, even after a rename. Never use a row number as a strategy ID. Provide `archived_on` only when `archived` is true.

Optional `family` strings remain compatible with advanced matching in **Compare**. They have no role in take-profit grouping. Manual comparison works without `family` or `plan`.

### Take profit

Use the optional strategy field `tags` exclusively for take-profit styles such as `Ladder`, `Runner` or `Quick flip` and gain targets verified by the source or user. Omit unknown labels. Exclude families and entry filters. Never infer a target from realized gains, a name, an isolated number or the percentage sold. Selecting multiple labels requires all of them. The app can suggest additional matches from a name. Turn off **Include name suggestions** to exclude them. These suggestions stay out of exported data. A gain target supplied via tags or a plan suppresses target guesses from the name. Omitted tags are preserved on merge. An explicit list replaces the previous list, including `[]` to clear it.

For example, a verified `plan.tp` of `[[30,40],[50,35],[100,25]]` sells 40%, 35% and 25% of the original position at gains of 30%, 50% and 100%. A 100% gain doubles the entry price (2x). Set `"tags": ["Ladder", "TP 30%", "TP 50%", "2x"]` on the strategy itself.

### Strategies without closes

JSON preserves the entire strategy catalog. A strategy with closes is recognized automatically. For other strategies, `activity` describes what the source confirms about their lifetime. Archiving and trading activity are independent.

| Value | Evidence |
| --- | --- |
| `"traded"` | Trading is confirmed but no closes are available |
| `"never"` | The source confirms that the strategy has never traded |
| `"unknown"` | Insufficient evidence. This is the default when no closes or explicit status are supplied |

Missing history does not imply zero PnL. Keep such strategies in the catalog without generating placeholder trades. A strategy marked `"never"` cannot have closes in that file. New closes in a later batch establish trading, while `"unknown"` preserves existing evidence. A catalog-only file can look like this.

```json
{
  "version": 1,
  "cutoff": "2026-01-07 09:00:00",
  "strategies": [
    { "id": "east-a", "name": "East A", "activity": "never" },
    { "id": "east-b", "name": "East B", "activity": "traded", "archived": true },
    { "id": "east-c", "name": "East C", "activity": "unknown" }
  ],
  "trades": []
}
```

### Optional strategy plan

Only include `plan` for a non-archived strategy with verified current rules. These describe its present configuration. They cannot establish which settings produced historical closes. Omit the entire object if any required field is unknown. Use nonnegative numbers and represent percentages in points, so 5 means 5%.

- `stage` is `bonding` or `graduated`. `size` is the positive buy limit in SOL. `dip` is the entry dip percentage.
- `cap` is the USD market cap range [low, high], with high ≥ low. `liquidity` and `volume` are minimum USD liquidity and 24-hour volume. `top` and `dev` are the top-ten concentration limit and developer holding threshold in percent.
- `tp` contains [gain %, initial position sold %] pairs. `trail` contains [trigger gain %, trailing distance %] pairs. Each list accepts up to 100 pairs. Use an empty list when the rule is disabled.

Optional rules include `age` [min, max] in minutes with max ≥ min, `hard` (stop %), `be` (minutes), `dead` (one-minute drop %), a `stall` object with `minutes` and `armAtGainPct`, and a `drain` object with `minutes` and `dropPct`.

The HOTBOT helper reads the single `streams` stage, `tradeSol`, `minMarketCapUsd`, `maxMarketCapUsd`, `dipPct`, `minLiquidityUsd`, `minVolume24hUsd`, `maxTop10Percent`, `maxDevPercent`, and `exits.takeProfits` and `exits.stopLosses`. It omits the plan when a required field is missing or a rule cannot be expressed faithfully, such as a time-delayed trail. The model confidence field `deadBuyCut` is different from a price drop. A plan is a current summary and cannot reproduce the trading engine.

## CSV structure

Use this exact header and one row per close.

```csv
trade_id,strategy_id,strategy_name,date,time,pnl_sol,cost_sol,token,token_address,sol_usd,fg,archived
```

Use a decimal point. Quote names containing commas and escape a double quote by doubling it. Keep all 12 columns. The last five may be empty. Use `true` or `false` for an explicit archive status. A blank archive flag preserves the previous status on merge and defaults to active for a new strategy. Repeat consistent strategy names and market values throughout the file. The CSV importer derives the cutoff and fixed rate from the data.

## Updates and checks

Rows can arrive in any order. A merge matches strategies by ID, keeps strategies and trades omitted from the update, and can update names and explicit archive status. It preserves the existing fixed rate. Matching `strategy_id` and close ID pairs with identical data count once. A conflicting trade or two different prices or index values for the same day cause the import to fail. Resolve conflicts at the source before retrying.

**Check the examples** using all dates and both strategies. Five of eight closes are profitable. Total net PnL is +0.09 SOL on 1.40 SOL of allocated cost. Return is +6.43% (total PnL divided by total cost). Fixed USD gives +$10.80 at $120 per SOL. Daily USD gives +$10.00 using each day's rate.

### Provisional identifiers

Keep the source's stable close IDs whenever available. The format `src-<24 lowercase hex digits>-<sequence number>` is reserved for reproducible provisional IDs from incomplete exports. A merge that encounters a new native ID in the same strategy and second as a provisional close requires review. Reconcile the identities before retrying. Distinct closes can occur within a single second.
