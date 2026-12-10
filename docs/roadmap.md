# 12-week roadmap

The roadmap records the build sequence and the acceptance criteria for v1.

| Week | Milestone | Acceptance |
| --- | --- | --- |
| 1 | Foundation | A fresh install starts the TypeScript app, and CI runs lint and type checks. |
| 2 | Market data | The demo works offline after loading, and the CSV importer identifies malformed rows. |
| 3 | Chart and cursor | The chart shows only candles at or before the cursor, with volume and UTC timestamps. |
| 4 | Replay controls | Play, pause, step, speed selection, and session resume work. |
| 5 | Simulation | Long and short entries and exits fill at the next candle’s open, and net P&L accounts for both fees. |
| 6 | Order ticket | The ticket distinguishes queued orders, open positions, and the end of a replay. |
| 7 | Journal | Closing a trade creates an entry with editable notes and tags and a place for a chart snapshot. |
| 8 | Review | Filters update trade lists, CSV export, win rate, and the cumulative P&L chart. |
| 9 | Persistence | Reload preserves sessions and pending orders. A versioned JSON backup can restore the complete workspace. |
| 10 | Usability | Keyboard controls and form errors work. Replay, journal, and review are usable on desktop and mobile. |
| 11 | Release checks | Automated checks pass, and the demo and CSV walkthroughs are tested in a browser. |
| 12 | Public release | Source is public under MIT, the repository is tagged `v1.0.0`, and the static demo is deployed. |
