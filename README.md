# Market Replay Trading Journal

Practice trading on historical candles, then review the decisions behind each trade. The free browser app starts with a synthetic market and also accepts your own OHLCV CSV. It uses simulated orders and keeps your datasets, sessions, and journal entries in this browser.

**[Live demo](https://dytcoke23.github.io/market-replay-trading-journal/)** · **[12-week roadmap](docs/roadmap.md)** · **[Sample CSV](public/sample-ohlcv.csv)**

![Market Replay workspace with the synthetic demo chart paused and the order ticket ready](docs/replay.png)

## Run locally

Requires Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To validate a change, run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. GitHub Actions runs the same checks and publishes the production build to GitHub Pages from `main`.

## First replay

1. Use the synthetic dataset that opens by default, or use **New replay** to pick an instrument and starting candle. Use **Next candle** to step manually. **Space** toggles playback and **Right Arrow** steps forward when focus is outside form controls.
2. Choose **Long** or **Short**, set quantity and fee, and select **Queue market order**. Advance one candle to fill the entry. Select **Close position** and advance again to record the exit.
3. In **Session trades**, use **Attach chart to latest trade** to save the current revealed chart. Open the resulting journal entry to add notes and tags.
4. Open **Review** to filter closed trades and inspect cumulative P&L. Use **Backup & restore** to download a full JSON backup or restore it in another browser.

## Import a dataset

Use **New replay → Import CSV**, enter a symbol and timeframe, choose the file, and select **Validate CSV**. Choose a starting candle and select **Start replay**. For the short sample CSV, start at candle 1 so you have room for both fills.

| Column | Format |
| --- | --- |
| `timestamp` | UTC ISO 8601, for example `2025-06-12T09:30:00Z` |
| `open,high,low,close` | Positive prices, with low and high enclosing open and close |
| `volume` | A nonnegative number |

Each file represents one instrument and timeframe. Include the six headers and at least two candles. The importer sorts candles by timestamp and rejects duplicates. The bundled demo and sample CSV are synthetic.

## Simulation and review

- The starting candle and its history are visible immediately. Playback reveals one additional candle per step.
- Each order fills at the next candle’s opening price. A session supports one pending market order and one open position. An exit closes the full position. An open position at the end of the dataset stays open and is excluded from realized metrics.
- Fees apply to both fills as a percentage of trade value. Net realized P&L is the signed price change times quantity minus both fees, expressed in the instrument’s price units. If you combine instruments with different quote currencies, filter by instrument to interpret P&L in its own units.
- Win rate uses all closed trades as its denominator. Average win and average loss exclude break-even trades. Date filters use the UTC exit date. Journal CSV export uses the active filters.
- Backups include the versioned workspace and chart snapshots. A validated restore replaces the browser workspace in one transaction. Clearing site data removes saved sessions and journal entries.

## Architecture

React and TypeScript render the workspace. A deterministic replay engine advances the cursor and records fills before the chart receives the newly revealed candles. IndexedDB saves the entire workspace atomically on each change. A revision check protects against one browser tab overwriting another tab’s newer data. Vite builds a static app with no server or API keys.

## License

MIT. Candlestick and performance charts use [TradingView Lightweight Charts™](https://www.tradingview.com/) under Apache 2.0. See [NOTICE](public/NOTICE).
