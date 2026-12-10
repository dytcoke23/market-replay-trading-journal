# Market Replay Trading Journal

Replay OHLCV candles, place simulated trades, and keep a journal in your browser.

[Open the demo](https://dytcoke23.github.io/market-replay-trading-journal/) · [Sample CSV](public/sample-ohlcv.csv) · [12-week roadmap](docs/roadmap.md)

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open the address Vite prints. Before submitting a change, run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.

## Make a practice trade

1. Start with the synthetic demo. Choose **Long** or **Short**, set the quantity and fee, then select **Queue market order**.
2. Select **Next candle** to fill the entry. Select **Close position**, then advance another candle to fill the exit.
3. In **Session trades**, optionally attach the current chart to the latest trade. Select **Open entry** to add a note or tag, then use **Review** to see the result.

**Space** toggles playback and **Right Arrow** advances one candle when focus is outside the controls.

![Paused synthetic replay with the order ticket and session trade log](docs/replay.png)

## Import OHLCV data

Select **New replay → Import CSV** and enter the symbol and timeframe. Validate the file, pick a starting candle, and start the replay. Use candle 1 with the sample CSV to leave room for both fills.

| Column | Format |
| --- | --- |
| `timestamp` | UTC ISO 8601, such as `2025-06-12T09:30:00Z` |
| `open,high,low,close` | Positive prices. The high and low must contain both the open and close. |
| `volume` | Zero or a positive number |

Use one instrument and timeframe per file, all six headers, and at least two distinct timestamps. The importer sorts the rows. The sample CSV is synthetic.

## Fills, P&L, and backups

- Market orders fill at the next candle’s open. Each session supports one pending order and one open position. The exit closes the full position. Positions still open when the data ends stay out of realized P&L.
- The fee applies to each fill. Net P&L uses the signed price change times quantity, less both fees. Filter by instrument if trades use different quote currencies.
- Review uses UTC exit dates. Win rate includes all closed trades in the denominator. Break-even trades are excluded from average wins and losses. The CSV export uses the active filters.
- IndexedDB stores your data in this browser. Use **Backup & restore** to export a JSON copy with your charts and notes. Restoring replaces the saved workspace. Clearing site data removes it.

## License

[MIT](LICENSE). Charts use TradingView Lightweight Charts under Apache 2.0. See the [TradingView notice](public/NOTICE) and the [published third-party licenses](https://dytcoke23.github.io/market-replay-trading-journal/THIRD-PARTY-LICENSES.md).
