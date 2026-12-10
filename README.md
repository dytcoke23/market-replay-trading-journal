# Market Replay Trading Journal

Practice trading one candle at a time. Place a simulated order, then log the trade and review your P&L.

![Replay chart, order ticket, and session trades](docs/replay.png)

## Run locally

With Node.js 24 installed, run:

```sh
npm ci
npm run dev
```

Open the local address Vite prints. Run `npm test` to check the replay and CSV logic.

## Try a trade

The app opens on a synthetic dataset. Queue a long or short order and click **Next candle** to fill it. Click **Close position**, then advance one more candle to fill the exit. From **Session trades**, you can attach the current chart or open the entry to add notes and tags.

Orders fill at the next candle’s open. Each fill incurs the fee you set in the order ticket. **Review** shows realized P&L for closed trades, and its CSV export uses the active filters.

## Bring your own candles

Choose **New replay → Import CSV**. Use the header `timestamp,open,high,low,close,volume` and UTC timestamps such as `2025-06-12T09:30:00Z`. Each file should cover one instrument and timeframe and contain at least two candles with distinct timestamps. The synthetic example is in `public/sample-ohlcv.csv`. Start at candle 1 if you want to try a full trade with that file.

Sessions, trades, and notes are stored in the browser. Use **Backup & restore** to save a copy before clearing site data or moving to another browser. Restoring a backup replaces the workspace saved there.

## License

[MIT](LICENSE). Charts use TradingView Lightweight Charts under Apache 2.0. See the [TradingView notice](public/NOTICE) and the [published third-party licenses](https://dytcoke23.github.io/market-replay-trading-journal/THIRD-PARTY-LICENSES.md).
