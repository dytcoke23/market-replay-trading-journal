import { BookOpen, Download, SlidersHorizontal } from 'lucide-react'
import { useMemo } from 'react'
import { EquityChart } from './Chart'
import { downloadFile, tradesCsv } from './csv'
import { emptyFilters, journalRows, performance, pnl, price, utcTime, type Filters, type JournalRow } from './journal'
import type { State } from './model'

export function TradeTable({ rows, select, empty }: { rows: JournalRow[]; select: (id: string) => void; empty: string }) {
  if (!rows.length) return <div className="empty-state"><BookOpen size={21} /><p>{empty}</p></div>
  return <div className="table-scroll"><table>
    <thead><tr><th scope="col">Instrument</th><th scope="col">Side</th><th scope="col">Qty</th><th scope="col">Exit (UTC)</th><th scope="col">Net P&L</th><th scope="col">Tags</th><th scope="col"><span className="sr-only">Entry</span></th></tr></thead>
    <tbody>{rows.map(({ trade, symbol }) => <tr key={trade.id}>
      <td><strong>{symbol}</strong></td><td><span className={`side-pill ${trade.side}`}>{trade.side}</span></td><td>{trade.quantity}</td>
      <td className="nowrap">{utcTime(trade.exitTime)}</td>
      <td className={trade.net < 0 ? 'loss' : 'gain'}>{pnl(trade.net)}</td>
      <td>{trade.tags.length ? trade.tags.join(', ') : '—'}</td>
      <td><button className="text-link" onClick={() => select(trade.id)}>Open entry</button></td>
    </tr>)}</tbody>
  </table></div>
}

export function Journal({ state, view, filters, setFilters, select }: {
  state: State; view: 'journal' | 'review'; filters: Filters; setFilters: (filters: Filters) => void; select: (id: string) => void
}) {
  const rows = useMemo(() => journalRows(state, filters), [state, filters])
  const metrics = useMemo(() => performance(rows), [rows])
  const symbols = [...new Set(state.datasets.map(d => d.symbol))].sort()
  const tags = [...new Set(state.trades.flatMap(t => t.tags))].sort()
  const update = (key: keyof Filters, value: string) => setFilters({ ...filters, [key]: value })
  const selected = Object.values(filters).some(Boolean)
  const rangesInvalid = Boolean(filters.from && filters.to && filters.from > filters.to)

  return <div className="journal-view">
    <section className="card filters" aria-label="Trade filters">
      <div className="filter-title"><SlidersHorizontal size={17} /><h2>Filters</h2>{selected && <button className="text-link" onClick={() => setFilters(emptyFilters)}>Clear</button>}</div>
      <div className="filter-fields">
        <label>Instrument<select value={filters.symbol} onChange={e => update('symbol', e.target.value)}><option value="">All instruments</option>{symbols.map(symbol => <option key={symbol}>{symbol}</option>)}</select></label>
        <label>Side<select value={filters.side} onChange={e => update('side', e.target.value)}><option value="">Both sides</option><option value="long">Long</option><option value="short">Short</option></select></label>
        <label>Tag<select value={filters.tag} onChange={e => update('tag', e.target.value)}><option value="">All tags</option>{tags.map(tag => <option key={tag}>{tag}</option>)}</select></label>
        <label>From (UTC)<input type="date" value={filters.from} onChange={e => update('from', e.target.value)} /></label>
        <label>To (UTC)<input type="date" value={filters.to} onChange={e => update('to', e.target.value)} /></label>
      </div>
      {rangesInvalid && <p className="form-error" role="alert">The end date must be on or after the start date.</p>}
    </section>
    {view === 'review' && <>
      <div className="metrics">
        <div className="card metric"><span>Closed trades</span><strong>{rows.length}</strong></div>
        <div className="card metric"><span>Net P&L</span><strong className={metrics.net < 0 ? 'loss' : 'gain'}>{pnl(metrics.net)}</strong></div>
        <div className="card metric"><span>Win rate</span><strong>{metrics.winRate === null ? '—' : metrics.winRate.toFixed(1) + '%'}</strong></div>
        <div className="card metric"><span>Average win</span><strong>{metrics.avgWin === null ? '—' : price(metrics.avgWin)}</strong></div>
        <div className="card metric"><span>Average loss</span><strong>{metrics.avgLoss === null ? '—' : price(metrics.avgLoss)}</strong></div>
      </div>
      <section className="card"><div className="section-heading"><h2>Cumulative net P&L</h2><span>Realized · UTC</span></div>
        {metrics.points.length ? <EquityChart points={metrics.points} /> : <div className="empty-state"><p>Close a trade that matches these filters to populate the chart.</p></div>}
      </section>
    </>}
    <section className="card"><div className="section-heading"><h2>Closed trades <span className="count">{rows.length}</span></h2><button className="button secondary compact" disabled={rangesInvalid} onClick={() => downloadFile('journal-trades.csv', tradesCsv(rows), 'text/csv;charset=utf-8')}><Download size={16} /> Export CSV</button></div>
      <TradeTable rows={rows} select={select} empty={selected ? 'No trades match these filters.' : 'Close a position in Replay to create your first journal entry.'} />
    </section>
  </div>
}
