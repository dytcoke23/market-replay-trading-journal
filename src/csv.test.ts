import { describe, expect, it } from 'vitest'
import { importDataset, tradesCsv } from './csv'
import type { Trade } from './model'

const info = { symbol: 'ACME', timeframe: '1 min', id: 'csv' }
const header = 'timestamp,open,high,low,close,volume\n'
const first = '2025-06-12T09:30:00Z,100,102,99,101,20'
const second = '2025-06-12T09:31:00Z,101,105,100,104,25'

describe('CSV data', () => {
  it('sorts valid candles and supports spreadsheet UTF-8 BOMs', () => {
    const data = importDataset('\uFEFF' + header + second + '\n' + first, info)
    expect(data.candles.map(c => c.open)).toEqual([100, 101])
    expect(data.synthetic).toBe(false)
  })

  it('rejects duplicates, impossible dates, invalid prices, and empty volume', () => {
    expect(() => importDataset(header + first + '\n' + first, info)).toThrow('record 3: Duplicate')
    expect(() => importDataset(header + first.replace('06-12', '02-30') + '\n' + second, info)).toThrow('valid UTC')
    expect(() => importDataset(header + first.replace(',102,', ',98,') + '\n' + second, info)).toThrow('High and low')
    expect(() => importDataset(header + first.replace(/20$/, '') + '\n' + second, info)).toThrow('nonnegative volume')
  })

  it('exports journal data and quotes formula-like text fields', () => {
    const trade: Trade = { id: 't', sessionId: 's', side: 'short', quantity: 2, entryTime: 1720000000,
      entryPrice: 102, entryFee: 0, exitTime: 1720000100, exitPrice: 100, exitFee: 0, net: 4,
      notes: '=1+2', tags: ['review'], snapshot: null,
    }
    const csv = tradesCsv([{ trade, symbol: 'ACME' }])
    expect(csv).toContain('net_pnl,tags,notes')
    expect(csv).toContain('ACME,short,2')
    expect(csv).toContain('review,"\'=1+2"')
  })
})
