import Decimal from 'decimal.js'
import type { UTCTimestamp } from 'lightweight-charts'
import type { State, Trade } from './model'

export type Filters = { symbol: string; from: string; to: string; side: string; tag: string }
export const emptyFilters: Filters = { symbol: '', from: '', to: '', side: '', tag: '' }
export type JournalRow = { trade: Trade; symbol: string }

export function journalRows(state: State, filters: Filters): JournalRow[] {
  const symbols = new Map(state.datasets.map(d => [d.id, d.symbol]))
  const sessions = new Map(state.sessions.map(s => [s.id, symbols.get(s.datasetId)!]))
  return state.trades.map(trade => ({ trade, symbol: sessions.get(trade.sessionId)! })).filter(({ trade, symbol }) => {
    const date = new Date(trade.exitTime * 1000).toISOString().slice(0, 10)
    return (!filters.symbol || filters.symbol === symbol)
      && (!filters.side || filters.side === trade.side)
      && (!filters.from || date >= filters.from)
      && (!filters.to || date <= filters.to)
      && (!filters.tag || trade.tags.includes(filters.tag))
  }).sort((a, b) => b.trade.exitTime - a.trade.exitTime)
}

export function performance(rows: JournalRow[]) {
  let net = new Decimal(0)
  let winTotal = new Decimal(0)
  let lossTotal = new Decimal(0)
  let wins = 0
  let losses = 0
  const points = new Map<UTCTimestamp, number>()
  const chronological = [...rows].sort((a, b) => a.trade.exitTime - b.trade.exitTime)
  if (chronological.length) points.set((chronological[0].trade.exitTime - 1) as UTCTimestamp, 0)
  for (const { trade } of chronological) {
    net = net.plus(trade.net)
    if (trade.net > 0) {
      wins++
      winTotal = winTotal.plus(trade.net)
    }
    if (trade.net < 0) {
      losses++
      lossTotal = lossTotal.plus(trade.net)
    }
    points.set(trade.exitTime as UTCTimestamp, net.toNumber())
  }
  return {
    net: net.toNumber(), winRate: rows.length ? wins / rows.length * 100 : null,
    avgWin: wins ? winTotal.div(wins).toNumber() : null, avgLoss: losses ? lossTotal.div(losses).toNumber() : null,
    points: Array.from(points, ([time, value]) => ({ time, value })),
  }
}

export const price = (n: number) => new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2, maximumFractionDigits: 8, notation: Math.abs(n) >= 1e9 || (n !== 0 && Math.abs(n) < 1e-8) ? 'scientific' : 'standard',
}).format(n)
export const pnl = (n: number) => (n > 0 ? '+' : '') + price(n)
export const utcTime = (time: number) => new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
}).format(time * 1000)
