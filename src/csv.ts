import Papa from 'papaparse'
import type { Candle, Dataset, Trade } from './model'

const columns = ['timestamp', 'open', 'high', 'low', 'close', 'volume'] as const
const utc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.000)?Z$/

export function importDataset(text: string, info: Pick<Dataset, 'id' | 'symbol' | 'timeframe'>): Dataset {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: 'greedy' })
  if (parsed.errors.length) throw new Error(`CSV record ${(parsed.errors[0].row ?? 0) + 1}: ${parsed.errors[0].message}`)
  const [header, ...rows] = parsed.data
  const fields = header?.map(value => value.trim().toLowerCase())
  if (fields?.length !== columns.length || !columns.every(field => fields.includes(field))) {
    throw new Error('Use timestamp, open, high, low, close, and volume as the six column headers.')
  }
  if (rows.length < 2) throw new Error('Include at least two candles.')
  const indices = columns.map(column => fields.indexOf(column))
  const seen = new Set<number>()
  const candles: Candle[] = rows.map((row, index) => {
    const fail = (message: string): never => { throw new Error(`CSV record ${index + 2}: ${message}`) }
    const [date, ...values] = indices.map(i => row[i]?.trim() ?? '')
    if (row.length !== columns.length) fail('Expected six values.')
    const ms = Date.parse(date)
    if (!utc.test(date) || !Number.isFinite(ms) || ms < 0 || new Date(ms).toISOString() !== date.replace(/(?:\.000)?Z$/, '.000Z')) {
      fail('Use a valid UTC timestamp such as 2025-06-12T09:30:00Z.')
    }
    const time = ms / 1000
    if (seen.has(time)) fail('Duplicate timestamp.')
    seen.add(time)
    const [open, high, low, close, volume] = values.map(Number)
    if (values.some(value => !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) ||
      ![open, high, low, close, volume].every(Number.isFinite) ||
      Math.min(open, high, low, close) <= 0 || volume < 0) fail('Enter positive prices and nonnegative volume.')
    if (low > Math.min(open, close) || high < Math.max(open, close)) fail('High and low must enclose both open and close.')
    return { time, open, high, low, close, volume }
  })
  return { ...info, synthetic: false, candles: candles.sort((a, b) => a.time - b.time) }
}

export function tradesCsv(trades: { trade: Trade; symbol: string }[]) {
  return Papa.unparse({
    fields: ['symbol', 'side', 'quantity', 'entry_utc', 'entry_price', 'entry_fee', 'exit_utc', 'exit_price', 'exit_fee', 'net_pnl', 'tags', 'notes'],
    data: trades.map(({ trade: t, symbol }) => [
      symbol, t.side, t.quantity, new Date(t.entryTime * 1000).toISOString(), t.entryPrice, t.entryFee,
      new Date(t.exitTime * 1000).toISOString(), t.exitPrice, t.exitFee, t.net, t.tags.join(', '), t.notes,
    ]),
  }, { escapeFormulae: /^[\s]*[=+\-@]|^[\t\r\n]/ })
}

export function downloadFile(name: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
